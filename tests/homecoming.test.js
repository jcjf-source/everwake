// What a voyage pays the character: once each, however it is saved, loaded or sailed again.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { createTurnSystem } from '../src/core/game.js';
import { parseSave, restoreGame, serializeGame } from '../src/systems/persistence.js';
import { settleOnLoad, settleUp } from '../src/systems/homecoming.js';
import { heldTrophies, TROPHIES } from '../src/data/trophies.js';
import { trophiesOf } from '../src/systems/lords.js';
import { playerStats } from '../src/systems/combat.js';
import { trophyRows } from '../src/ui/spoils.js';
import { trophyIcon } from '../src/ui/trophyArt.js';
import { maxHull } from '../src/systems/naval.js';

const {world,shipyard:settled,resume}=launchFixture('everwake');
const shipyard=sea=>{ const g=settled(sea); delete g.progress.reach; return g; };
const turns=createTurnSystem();
/** Win the fight under way by leaving the enemy one hit from the end. */
function win(g) {
  const s=g.ship;
  for(let n=0;s.battle && n<40;n++) {
    s.hull=maxHull(s);
    s.battle.hp=1;
    s.battle.phase=3;
    for(const id of ['spear','guns','left','right','end']) if(s.battle && turns.perform(g,{type:'fleet',id}).ok) s.battle && (s.battle.hp=Math.min(1,s.battle.hp));
  }
  assert.equal(s.battle,null);
}
function meet(g,id,chains) {
  const s=g.ship;
  s.surfaced='dived';
  issueOrder(g,'cast');
  const mark=world.chart.marks.find(m=>m.id===id || m.type==='boss' && m.sea===chains);
  s.at={...mark.at};
  g.player.position={...mark.at};
  issueOrder(g,'mark.'+mark.id);
  win(g);
}

test('the Leviathan and the chains before it are paid at once, and the trophy works at once',()=>{
  const g=shipyard(6),was=g.progress.insight,armour=playerStats(g.player).defense;
  meet(g,'abyss');
  assert.ok(g.ship.finished);
  assert.equal(g.progress.insight-was,390);
  assert.deepEqual(g.progress.reach,{chains:6,leviathan:true});
  assert.equal(playerStats(g.player).defense,armour+1);
  assert.match(g.ship.note,/\+390 insight, banked\. A Black Scale is yours to keep\./);
  // Reloaded, loaded as an old save would be, and settled again by hand: never twice.
  const text=JSON.stringify(serializeGame(g));
  const r=parseSave(text,{mend:true});
  assert.ok(r.ok,r.error);
  assert.equal(r.mended,undefined);
  for(const game of [r.game,resume(JSON.parse(text))]) {
    assert.equal(game.progress.insight,g.progress.insight);
    assert.equal(playerStats(game.player).defense,armour+1);
    assert.equal(settleUp(game),null);
  }
  g.ship.shore='harbour';
  Object.assign(g.ship,{season:1,chains:0,finished:false});
  assert.equal(settleUp(g),null,'nor on the next tide');
  g.ship.chains=2;
  assert.equal(settleUp(g),null);
});

test('each chain pays forty as it breaks',()=>{
  const g=shipyard(2);
  settleUp(g);
  const was=g.progress.insight;
  g.ship.chains=3;
  assert.deepEqual(settleUp(g),{insight:40,chains:1,leviathan:false});
  assert.equal(g.progress.insight,was+40);
  assert.deepEqual(heldTrophies(g.progress),[]);
  // A second captain of the same character starts behind what is already paid.
  g.ship.chains=1;
  assert.equal(settleUp(g),null);
  g.ship.chains=4;
  assert.equal(settleUp(g).insight,40);
});

test('a voyage from before is paid once on loading, and says so',()=>{
  const cases=[[{chains:2},80,/2 broken chains/],[{chains:6,finished:true,victories:1},390,/the Leviathan/],
    [{chains:1,season:1},390,/6 broken chains and the Leviathan/],[{chains:0},0,null]];
  for(const [state,insight,says] of cases) {
    const g=shipyard(state.chains);
    Object.assign(g.ship,state);
    const was=g.progress.insight,line=settleOnLoad(g);
    assert.equal(g.progress.insight-was,insight);
    if(says) assert.match(line,says);
    else assert.equal(line,null);
    assert.equal(settleOnLoad(g),null);
  }
});

test('the frozen voyages are paid on a real load only, and a check before writing changes nothing',()=>{
  const folder=new URL('./fixtures/reach/',import.meta.url);
  for(const file of readdirSync(folder)) {
    const data=JSON.parse(gunzipSync(readFileSync(new URL(file,folder))));
    const {ship}=data.zones.drownedReach,was=data.progress.insight;
    const strict=restoreGame(data);
    if(strict.ok) assert.equal(strict.game.progress.insight,was,file);
    const r=restoreGame(data,{mend:true});
    assert.ok(r.ok,file+' '+r.error);
    const due=data.battle?0:(ship.season?6:ship.chains)*40+(ship.season || ship.finished?150:0);
    assert.equal(r.game.progress.insight-was,due,file);
    assert.equal(!!r.mended?.some(l=>/insight/.test(l)),due>0,file);
    const again=restoreGame(serializeGame(r.game),{mend:true});
    assert.ok(again.ok,file+' '+again.error);
    assert.equal(again.game.progress.insight,r.game.progress.insight,file);
  }
});

test('a record nobody can read is never paid again, and a fight on land is left alone',()=>{
  const g=shipyard(4),was=g.progress.insight;
  g.progress.reach={chains:'six'};
  assert.equal(settleUp(g),null);
  assert.deepEqual(g.progress.reach,{chains:4,leviathan:false});
  assert.equal(g.progress.insight,was);
  const h=shipyard(4);
  h.battle={};
  assert.equal(settleOnLoad(h),null);
  assert.equal(h.progress.reach,undefined);
});

test('the scale stands apart from the lords: no count of theirs moves, and the Pack shows it',()=>{
  const g=shipyard(6);
  g.ship.finished=true;
  settleUp(g);
  assert.deepEqual(trophiesOf(g),[]);
  assert.ok(!Object.hasOwn(TROPHIES,'blackScale'));
  const rows=trophyRows(heldTrophies({...g.progress,trophies:['greymane']}));
  assert.deepEqual(rows.map(r=>r.name),['Greymane’s Pelt','A Black Scale']);
  assert.match(trophyIcon('blackScale'),/polygon/);
});
