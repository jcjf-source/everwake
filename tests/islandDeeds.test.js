/** The deed that does instead of the first sentry on the nineteen plain islands. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, flagship } from '../src/data/archipelago.js';
import { DEEDS, deedRules } from '../src/data/islandDeeds.js';
import { CLOSINGS } from '../src/data/islandClosings.js';
import { CONDITIONS, STORIES } from '../src/data/islandStories.js';
import { landfall } from '../src/data/landfalls.js';
import { OFFICERS, landingRules } from '../src/data/company.js';
import { BATTLE_RULE_DEFAULTS } from '../src/data/relics.js';
import { serializeGame } from '../src/systems/persistence.js';
import { createTurnSystem } from '../src/core/game.js';
import { fleetOrders, siteOrders } from '../src/systems/fleet.js';
import { deedTask } from '../src/systems/deeds.js';
import { sentriesToGo } from '../src/systems/firstChain.js';
import { chartWorld, mooring } from '../src/world/seaChart.js';
import { islandPage } from '../src/ui/island.js';
import { reachStep } from '../src/ui/reachTask.js';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';

const {shipyard,resume,world}=launchFixture();
const turns=createTurnSystem();
const can=(g,id)=>fleetOrders(g).some(o=>o.id===id && !o.disabled);
const clone=g=>resume(serializeGame(g));
const page=g=>islandPage(g,siteOrders(g),null,fleetOrders(g),rows=>rows.map(o=>o.label).join(),false);

/** Landed on `id` with the blockade broken, a dock already won, and standing at its site `index`. */
function land(id,index=1) {
  const sea=REGIONS.findIndex(row=>row.includes(id)),g=shipyard(sea),s=g.ship;
  const other=REGIONS[sea].find(p=>p!==id);
  for(const p of [other,id]) { s.taken.push(p);s.visits.push(p); }
  s.sites.push(other+'.1',other+'.3');
  s.shore=id;
  s.at=mooring(world,id);
  g.player.position={...world.chart.sites[id][index].at};
  g.memory.observe(g.player.position,g.memory.sight);
  return g;
}

test('the nineteen islands with nothing else on them have a deed, and nobody else does',()=>{
  const plain=REGIONS.flat().filter(id=>!flagship(id) && !landfall(id) && !Object.values(OFFICERS).some(o=>o.port===id));
  assert.deepEqual(Object.keys(DEEDS).sort(),plain.sort());
  assert.equal(plain.length,19);
  for(const [id,d] of Object.entries(DEEDS)) {
    assert.ok(STORIES[id].deed);
    assert.ok(CONDITIONS.some(c=>c.name===STORIES[id].oath),'the oath there is named for what it does');
    assert.ok(Object.keys(deedRules(d)).every(k=>Object.hasOwn(BATTLE_RULE_DEFAULTS,k)));
    for(const text of [d.ask,d.line]) {
      assert.ok(text.length<170,id+' '+text.length);
      assert.notEqual(text,CLOSINGS[id]);
    }
  }
});

test('the task card names the deed while it can be done, and the last guard after it',()=>{
  const g=land('slag');
  g.ship.sites.push('slag.0');
  assert.deepEqual([reachStep(g).label,reachStep(g).note],['Beat sentry 1','Or do the deed there']);
  issueOrder(g,'deed');
  assert.equal(reachStep(g).label,'Beat the last guard');
});

test('each deed says its cost and its gain first, then does exactly that and opens the way to the last guard',()=>{
  for(const [id,d] of Object.entries(DEEDS)) {
    let g=land(id);
    const html=page(g);
    for(const part of [STORIES[id].deed,d.ask,'Cost','Gain','instead of fighting']) assert.ok(html.includes(part),id+' '+part);
    assert.doesNotMatch(html,/undefined|NaN/);
    assert.ok(can(g,'deed') && can(g,'site.1'),'the fight is still there to choose');
    const {bank,cargo,pearls=0}=g.ship,health=g.player.health,before=landingRules({...g.ship,raid:id+'.3'});
    issueOrder(g,'deed');
    g=clone(g);
    const s=g.ship;
    assert.deepEqual([s.bank,s.cargo,s.pearls??0,g.player.health],
      [bank+(d.gift.silver??0),cargo,pearls+(d.gift.pearls??0),health-(d.cost.health??0)],id);
    assert.equal(s.note,d.line);
    assert.equal(sentriesToGo(s),0);
    assert.equal(siteOrders(g)[1].hint,'Deed done');
    assert.ok(!can(g,'deed') && !can(g,'site.1') && !deedTask(g));
    // The terms hold for the last guard here and nowhere else.
    const rules=deedRules(d);
    for(const [k,n] of Object.entries(rules)) {
      assert.equal(landingRules({...s,raid:id+'.3'})[k]??0,(before[k]??0)+n);
      assert.equal(landingRules({...s,raid:id+'.2'})[k]??0,before[k]??0);
    }
    g.player.position={...world.chart.sites[id][3].at};
    issueOrder(g,'site.3');
    assert.equal(clone(g).ship.raid,id+'.3');
  }
});

test('a deed waits for the first dock, is not offered under an oath, and needs the health it costs',()=>{
  const first=land('gulls');
  first.ship.sites=[];
  assert.equal(deedTask(first),null);
  const sworn=land('slag');
  sworn.ship.sites.push('slag.0');
  sworn.ship.sworn=['slag'];
  assert.equal(deedTask(sworn),null);
  const done=land('slag');
  done.ship.sites.push('slag.2','slag.3');
  assert.equal(deedTask(done),null);
  const hurt=land('slag');
  hurt.player.health=DEEDS.slag.cost.health;
  assert.ok(!can(hurt,'deed'));
  assert.match(page(hurt),/You need more than 8 health/);
  assert.equal(turns.perform(hurt,{type:'fleet',id:'deed'}).ok,false);
  const away=land('slag',3);
  assert.ok(!can(away,'deed'));
  assert.match(page(away),/data-walk="1">Walk to Ash ladders/);
});

test('older charts have no deeds, and a save cannot claim one it has not done',()=>{
  const g=land('slag');
  const old=chartWorld(world.seed,world.radius,3);
  assert.equal(deedTask({...g,world:old}),null);
  g.ship.deeds=['slag'];
  assert.throws(()=>clone(g));
  g.ship.sites.push('slag.1');
  assert.ok(clone(g));
  g.ship.deeds=['slag','slag'];
  assert.throws(()=>clone(g));
  g.ship.deeds=['anvil'];
  assert.throws(()=>clone(g));
});
