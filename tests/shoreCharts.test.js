/** What a new chart of the Reach changes, and that the older ones stay exactly as they were drawn. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { REGIONS, SEAS, flagship } from '../src/data/archipelago.js';
import { COMPANIES } from '../src/data/enemies/shoreTypes.js';
import { LAUNCH } from '../src/data/launch.js';
import { ENEMY_TYPES } from '../src/data/enemies.js';
import { CHART, chartWorld, mooring, seaFoes, shoreGuard, unlocked } from '../src/world/seaChart.js';
import { roamer } from '../src/world/seaLife.js';
import { momentOf } from '../src/ui/worldFx.js';
import { settleShore, siteOrders } from '../src/systems/fleet.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { deckSize } from '../src/systems/deck.js';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { startAtHarbour, startWithDeck } from '../tools/previewReach.js';

const {shore,resume,world}=launchFixture();
const companies=new Set(COMPANIES.flat().map(d=>d.id));

test('the older charts are drawn as they always were',()=>{
  // Digests taken from the build before chart 4 (2026-12-24): marks, sites, story spots and lanes.
  const was={2:{everwake:'166bc8f7f31061f5',rimward:'e95888b4cc451e1d'},3:{everwake:'e03e1d515872caac',rimward:'16596d26a8932f7a'}};
  for(const [version,seeds] of Object.entries(was)) for(const [seed,digest] of Object.entries(seeds)) {
    const w=chartWorld(seed,100,Number(version)),c=w.chart;
    assert.equal(w.generatorVersion,Number(version));
    assert.equal(w.companies,undefined);
    assert.equal(createHash('sha256').update(JSON.stringify([c.marks,c.sites,c.inland,c.lanes])).digest('hex').slice(0,16),digest,version+' '+seed);
  }
});

test('a fight ashore saved on an older chart goes on against the same soldier, at the same strength',()=>{
  const text=gunzipSync(readFileSync(new URL('fixtures/reach/2026-12-24-ashore.json.gz',import.meta.url))).toString();
  const r=restoreGame(JSON.parse(text));
  assert.ok(r.ok,r.error);
  const g=r.game,[foe]=g.battle.enemies();
  assert.equal(g.world.generatorVersion,3);
  assert.equal(g.ship.raid,'kiln.3');
  assert.deepEqual([foe.type,foe.health,foe.maxHealth,foe.attack],['provost',234,252,19]);
  assert.equal(g.battle.turn(),2);
  assert.ok(restoreGame(serializeGame(g)).ok);
});

test('the first dock\'s single guard changes nothing on an older chart: no pair stood in the only sea open before it',()=>{
  const s={season:0,chains:0,sites:[]};
  for(const version of [2,3]) for(const seed of ['everwake','rimward','dawn']) {
    const {sites}=chartWorld(seed,100,version).chart;
    for(const id of REGIONS.flat().filter(id=>unlocked(s,id))) for(const site of sites[id]) assert.equal(shoreGuard(s,site),site.foes,id);
  }
});

test('an ordinary island is a beast, then a soldier, then the pair; a fortress has its captain',()=>{
  for(const seed of ['everwake','rimward']) {
    const w=chartWorld(seed,100);
    assert.equal(w.generatorVersion,CHART);
    for(const [sea,row] of REGIONS.entries()) for(const id of row) {
      const [lead,back,chief]=COMPANIES[sea].map(d=>d.id);
      const [none,first,second,last]=w.chart.sites[id].map(site=>site.foes);
      assert.deepEqual(none,[]);
      assert.equal(first.length,1);
      if(flagship(id)) assert.deepEqual([first,second,last],[[back],[lead],[chief]]);
      else {
        assert.ok(!companies.has(first[0]),id+' starts with a beast');
        // Neighbouring islands take turns over which soldier is met alone.
        const other=second[0]===lead?back:lead;
        assert.deepEqual(last,[second[0],other]);
        assert.ok([lead,back].includes(second[0]));
      }
    }
  }
});

test('the first dock ever won has one last guard, wherever it is, and the pair stands from the second on',()=>{
  const g=shore(0,1),s=g.ship;
  s.sites=[];
  s.shore='bell';
  const last=()=>siteOrders(g)[3].foes;
  assert.deepEqual(last(),['saltHook']);
  assert.notDeepEqual(last(),siteOrders(g)[2].foes);
  const site=world.chart.sites.bell[3];
  assert.equal(shoreGuard({...s,sites:['gulls.1','gulls.3']},site).length,2);
  assert.equal(shoreGuard({...s,season:1},site).length,2);
  // The fight itself has the one the page shows, and is still a save that loads.
  const h=shore(0,3);
  h.ship.shore='bell';
  h.ship.visits=['harbour','bell'];
  h.ship.taken=['bell'];
  h.ship.sites=['bell.1'];
  h.ship.at=mooring(world,'bell');
  h.player.position={...site.at};
  issueOrder(h,'site.3');
  assert.deepEqual(h.battle.enemies().map(e=>e.type),['saltHook']);
  assert.equal(resume(serializeGame(h)).battle.enemies().length,1);
});

test('a pair of last guards that has beaten a captain leaves one behind, and the note says who',()=>{
  const at=(g,sites,index=3)=>{
    Object.assign(g.ship,{shore:'bell',visits:['harbour','gulls','bell'],taken:['gulls','bell'],sites:['gulls.1','gulls.3',...sites],at:mooring(world,'bell')});
    g.player.position={...world.chart.sites.bell[index].at};
    return g;
  };
  const lose=(g,site)=>{issueOrder(g,site);g.battle=null;return settleShore(g,'defeated');};
  const g=at(shore(0,2),['bell.1']),s=g.ship;
  // Losing to a sentry changes nothing about the last guards. The note points at the drills instead.
  const h=at(shore(0,2),['bell.1'],2);
  const told=lose(h,'site.2');
  assert.match(momentOf(told).line,/^Your crew pulled you off\. Hone your cards/);
  assert.equal(h.ship.routed,undefined);
  assert.match(h.ship.note,/: hone your cards with \d+ crew drills before you go back\.$/);
  assert.equal(siteOrders(g)[3].foes.length,2);
  const event=lose(g,'site.3');
  assert.deepEqual([momentOf(event).kicker,momentOf(event).line],['Landing lost','Your crew pulled you off. Only one last guard is left there: Salt hook.']);
  assert.deepEqual([s.shore,s.routed,s.raid,s.losses],['harbour',['bell'],null,1]);
  assert.match(s.note,/: only one last guard is left there: Salt hook\.$/);
  assert.deepEqual(resume(serializeGame(g)).ship.routed,['bell']);
  // Back ashore the page shows one, the fight has one, and its save loads.
  at(g,['bell.1']);
  assert.deepEqual(siteOrders(g)[3].foes,['saltHook']);
  issueOrder(g,'site.3');
  assert.deepEqual(g.battle.enemies().map(e=>e.type),['saltHook']);
  assert.equal(resume(serializeGame(g)).battle.enemies().length,1);
  // With a launch bench in reach the line names it, ahead of the drills. Short of silver, it says how much. A chain away, it names the drills.
  const f=at(shore(0,2,0),['bell.1'],2),price=LAUNCH[0].silver;
  f.ship.bank=price;
  assert.equal(lose(f,'site.2')[0].line,'Your crew pulled you off. Fit your launch first: Sheeted bow, 12 silver.');
  for(const [bank,launch,line] of [[price-5,0,/Earn 5 more silver for your launch: Sheeted bow\.$/],[520,1,/Hone your cards with/]]) {
    const t=at(shore(0,2,launch),['bell.1'],2);
    t.ship.bank=bank;
    assert.match(lose(t,'site.2')[0].line,line);
  }
  // A second loss is not counted twice. The win clears it.
  g.battle=null;
  settleShore(g,'defeated');
  assert.deepEqual(s.routed,['bell']);
  assert.doesNotMatch(s.note,/only one last guard/);
  at(g,['bell.1']);
  issueOrder(g,'site.3');
  g.battle=null;
  settleShore(g,'won');
  assert.equal(s.routed,undefined);
  // An oath asks for the pair until it is released.
  const site=world.chart.sites.bell[3],ship={...s,sites:['gulls.1','gulls.3'],routed:['bell']};
  assert.equal(shoreGuard(ship,site).length,1);
  assert.equal(shoreGuard({...ship,sworn:['bell']},site).length,2);
  const o=at(shore(0,3),['bell.1','bell.2']);
  o.ship.sworn=['bell'];
  assert.match(lose(o,'site.3')[0].line,/Release the oath there/);
  assert.equal(o.ship.routed,undefined);
  assert.equal(shoreGuard(ship,world.chart.sites.moss[3]).length,2);
});

test('a save cannot thin out a landing that is won, single or unknown',()=>{
  const g=shore(0,2);
  const open='bell',won='gulls';
  g.ship.sites=g.ship.sites.filter(id=>!id.startsWith('bell.'));
  const load=routed=>{const data=serializeGame(g);data.zones.drownedReach.ship.routed=routed;
    return restoreGame(data,{makeWorld:()=>world,inactiveZone:g.inactiveZone}).ok;};
  assert.ok(load([open]));
  for(const bad of [[won],[REGIONS[0].at(-1)],['harbour'],['toString'],[open,open],'bell',[3]]) assert.ok(!load(bad),String(bad));
});

test('no blockade, patrol, hunt, roamer or pursuit shows a guardian’s kind before the guardian',()=>{
  for(const seed of ['everwake','rimward','dawn']) {
    const w=chartWorld(seed,100);
    for(const m of w.chart.marks) if(m.sea<6 && ['guard','patrol','hunt'].includes(m.type))
      assert.notEqual(m.kind,SEAS[m.sea].guardian,seed+' '+m.id);
    for(const t of w.chart.lanes.tracks) assert.notEqual(roamer(t,{miles:0}).kind,SEAS[t.sea].guardian);
  }
  for(const [sea,row] of SEAS.entries()) {
    assert.ok(seaFoes(world,sea).length>=2 && !seaFoes(world,sea).includes(row.guardian));
    assert.deepEqual(seaFoes(world,sea,true),row.foes);
    assert.deepEqual(seaFoes(chartWorld('everwake',100,3),sea),row.foes);
  }
});

test('the lost companies are as strong as their chart says, on the page, in the fight and in a save',()=>{
  for(const d of COMPANIES.flat()) {
    const own=world.companies[d.id];
    assert.ok(own.health>=ENEMY_TYPES[d.id].health && own.attack>=ENEMY_TYPES[d.id].attack,d.id);
  }
  const g=shore(3,3,4);
  issueOrder(g,'site.3');
  const [foe]=resume(serializeGame(g)).battle.enemies();
  assert.deepEqual([foe.maxHealth,foe.attack],[world.companies.provost.health,world.companies.provost.attack]);
});

test('the preview starts with the deck the shore was tuned against, and it is a save that loads',()=>{
  const g=startWithDeck('everwake'),p=g.player;
  assert.equal(p.maxHealth,36);
  assert.equal(deckSize(g),23);
  const r=restoreGame(serializeGame(g));
  assert.ok(r.ok,r.error);
  assert.deepEqual(r.game.player.deck,p.deck);
  // The bare start stays what it was, for every fixture that counts on it.
  assert.equal(startAtHarbour('everwake').player.maxHealth,28);
});
