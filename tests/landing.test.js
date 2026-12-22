import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, SEAS } from '../src/data/archipelago.js';
import { COMPANIES } from '../src/data/enemies/shoreTypes.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame } from '../src/systems/persistence.js';
import { islandGuard, prepareParty } from '../src/systems/landing.js';
import { fleetOrders, siteOrders } from '../src/systems/fleet.js';
import { port } from '../src/world/seaChart.js';
import '../src/render/shoreFigures.js';
import { buildModel } from '../src/render/figureModels.js';
import { shorePortrait } from '../src/render/shoreSight.js';
import { islandPage, islandSight } from '../src/ui/island.js';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';

const {resume,shore,world}=launchFixture();
const turns=createTurnSystem();
const tryOrder=(game,id)=>turns.perform(game,{type:'fleet',id}).ok;

test('inspect every island company without taking a turn, with the stats used in the actual fight',()=>{
  for(const [i,ports] of REGIONS.entries()) for(const id of ports) {
    const g=shore(i,1);
    const s=g.ship;
    s.shore=id;
    s.sites=s.sites.filter(k=>!k.startsWith(id+'.'));
    const sites=siteOrders(g);
    const last=sites.at(-1);
    g.player.position={...last.at};
    s.sites.push(id+'.1',id+'.2');
    const before=structuredClone(s);
    const visits=[];
    for(const [j,type] of last.foes.entries()) {
      const list=siteOrders(g);
      const guard=islandGuard(g,list,visits.at(-1)?.next);
      assert.equal(guard.portrait,type);
      assert.equal(guard.guard,j+1);
      assert.equal(guard.count,last.foes.length);
      assert.ok(islandSight(guard).includes(guard.d.name));
      const page=islandPage(g,list,guard,fleetOrders(g),()=>'',true);
      assert.doesNotMatch(page,/undefined|NaN/);
      visits.push(guard);
    }
    assert.equal(visits.at(-1).next,visits[0].key);
    assert.deepEqual(s,before);
    issueOrder(g,'site.3');
    for(const [j,e] of g.battle.enemies().entries()) {
      assert.equal(visits[j].health,e.maxHealth,id);
      assert.equal(visits[j].attack,e.attack,id);
    }
  }
});

test('a new party can come off the launch at the beach but cannot follow the hero inland unaided',()=>{
  const g=shore(5,1,3),s=g.ship;
  const beach=port(world,s.shore).landing.land;
  assert.equal(tryOrder(g,'party.hooks'),false);
  g.player.position={...beach};
  g.memory.observe(g.player.position,g.memory.sight);
  assert.equal(tryOrder(g,'launch'),false);
  assert.equal(tryOrder(g,'mate.edda'),false);
  const bank=s.bank;
  issueOrder(g,'party.hooks');
  assert.equal(s.bank,bank);
  assert.equal(tryOrder(g,'party.hooks'),false);
  assert.equal(resume(serializeGame(g)).ship.party,'hooks');
  g.player.position={...world.chart.sites[s.shore][1].at};
  issueOrder(g,'site.1');
  assert.equal(tryOrder(g,'party.lamps'),false);
  assert.equal(s.party,'hooks');
});

test('rank and launch recommendations are advisory and distinguish missing crew from missing benches',()=>{
  const g=shore(5,3,2);
  const chief=islandGuard(g,siteOrders(g));
  const s=g.ship;
  assert.equal(chief.captain,true);
  assert.match(prepareParty(s,chief).advice,/launch 6/);
  s.launch=6;
  assert.equal(prepareParty(s,chief).low,false);
  s.kills=s.priorPorts=0;
  s.sites=s.sites.filter(k=>!k.endsWith('.3'));
  assert.match(prepareParty(s,chief).advice,/company rank/);
  s.sites.push(s.shore+'.3');
  assert.equal(islandGuard(g,siteOrders(g)),null);
});

test('all local wildlife and company portraits fit the same surf stage',()=>{
  const kinds=[...COMPANIES.flat().map(e=>e.id),...new Set(SEAS.flatMap(sea=>sea.land))];
  for(const type of kinds) {
    const actor=buildModel(type);
    const pose=actor.attributes.position.array.slice();
    const g=shorePortrait(type);
    const {min,max}=g.boundingBox;
    assert.ok(Math.abs(min.y)<.001 && max.y<195.01 && max.y>1,type);
    assert.ok(Math.hypot(max.x-min.x,max.z-min.z)<315.01);
    assert.deepEqual(actor.attributes.position.array,pose);
    actor.dispose();
    g.dispose();
  }
});
