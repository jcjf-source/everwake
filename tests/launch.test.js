import test from 'node:test';
import assert from 'node:assert/strict';
import { LAUNCH, PARTIES, launchDrills } from '../src/data/launch.js';
import { renown, landingRank, drills, landingRules } from '../src/data/company.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame } from '../src/systems/persistence.js';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { launchPage } from '../src/ui/launch.js';
import { fleetOrders } from '../src/systems/fleet.js';

const {resume,shipyard}=launchFixture();
const turns=createTurnSystem();
const tryOrder=(game,id)=>turns.perform(game,{type:'fleet',id}).ok;
const clone=g=>resume(serializeGame(g));

test('a launch spends real drills and silver with a one-chain ceiling and a free change of party',()=>{
  const g=shipyard(0),s=g.ship;
  const start=drills(s);
  const cash=s.bank;
  assert.equal(renown(s),6);
  assert.equal(landingRank(s),1);
  assert.equal(tryOrder(g,'party.lamps'),false);
  s.kills=0;
  assert.equal(tryOrder(g,'launch'),false);
  s.kills=97;
  issueOrder(g,'launch');
  assert.equal(landingRank(s),2);
  assert.equal(drills(s),start-1);
  assert.equal(s.bank,cash-LAUNCH[0].silver);
  assert.equal(tryOrder(g,'launch'),false);
  assert.equal(launchDrills(s),1);
  issueOrder(g,'party.lamps');
  assert.equal(landingRules(s).guardGlow,1);
  assert.equal(tryOrder(g,'party.lamps'),false);
  assert.equal(tryOrder(g,'party.bad'),false);
  assert.equal(drills(s),start-1);
  assert.match(launchPage(s,fleetOrders(g)),/Break chain 1/);
  issueOrder(g,'cast');
  assert.equal(tryOrder(g,'party.hooks'),false);
  const restored=clone(g).ship;
  assert.equal(restored.launch,1);
  assert.equal(restored.party,'lamps');
  assert.equal(restored.bank,s.bank);
});

test('all three landing parties have distinct high-rank rules. No party replaces the carried deck',()=>{
  const g=shipyard(),s=g.ship;
  const old=structuredClone(g.player.deck);
  for (const part of LAUNCH) issueOrder(g,'launch');
  assert.equal(drills(s),Math.floor(s.kills/4)+35-15);
  assert.equal(tryOrder(g,'launch'),false);
  assert.match(launchPage(s,fleetOrders(g)),/Fully crewed/);
  assert.equal(landingRules(s).guardFree,1);
  for (const key of ['hooks','lamps','shields']) {
    issueOrder(g,'party.'+key);
    const rules=landingRules(clone(g).ship);
    assert.equal(rules.cardsMore,1);
    for(const [,buffs] of PARTIES[key].skills) {
      for(const [rule,n] of Object.entries(buffs)) assert.ok(rules[rule]>=n);
    }
    assert.deepEqual(g.player.deck,old);
  }
  assert.equal(landingRules(s).guardWard,4);
});

test('reject unearned upgrades, unknown parties and negative remaining drills on import',()=>{
  for (const patch of [{launch:2},{launch:1,kills:3},{launch:1.5},{launch:null},{party:'lamps'},
    {launch:1,party:'constructor'},{launch:1,party:['hooks']}]) {
    const g=shipyard(0);
    Object.assign(g.ship,patch);
    assert.throws(()=>clone(g),/invalid ship/);
  }
});

test('a legacy fight uses the renown it started with, the following landing takes the actual launch',()=>{
  const s={kills:90,trained:0,sites:[],raid:'gulls.1',mate:'bryn'};
  assert.equal(landingRank(s),6);
  assert.equal(landingRules(s).draw,1);
  s.raid=null;
  assert.equal(landingRank(s),1);
  assert.equal(landingRules(s).draw,0);
});
