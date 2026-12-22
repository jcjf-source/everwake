import test from 'node:test';
import assert from 'node:assert/strict';
import { HULLS, TIERS, tierHulls, tierOf } from '../src/data/hulls.js';
import { capacity, crewOf, knots, refitCost } from '../src/data/shipyard.js';
import { commission, refit, yardOrders } from '../src/systems/shipyard.js';
import { engageFleet, maxNoise, minNoise, orders, issue } from '../src/systems/naval.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { chartWorld } from '../src/world/seaChart.js';
import { REGIONS } from '../src/data/archipelago.js';
import { dockHulls } from '../src/ui/shipwright.js';

const w=chartWorld('tier-trials',100);
function dock(chains=0) {
  const s=commission(w);
  s.bank=1000;
  s.chains=chains;
  for(const region of REGIONS.slice(0,chains)) {
    for(const id of region) {
      s.visits.push(id);
      s.taken.push(id);
      for(const site of w.chart.sites[id]) s.sites.push(site.id);
    }
  }
  return s;
}
const valid=s=>fleetFits(s,w,w.harbour);
const available=(s,id)=>!yardOrders(s).find(o=>o.id==='hull.'+id).disabled;
const use=(s,id)=>{assert.ok(available(s,id));refit(s,'hull.'+id);};

test('the opening pair can switch for free, each tier unlocks together and peers cost the same',()=>{
  assert.deepEqual(TIERS.map(t=>tierHulls(t.tier).length),[2,2,3]);
  const s=commission(w);
  s.bank=0;
  for(const h of tierHulls(1)) assert.ok(dockHulls(s,yardOrders(s)).includes(h.name));
  use(s,1);
  use(s,0);
  assert.equal(s.bank,0);
  assert.deepEqual(s.fleet,[0,1]);
  assert.ok(valid(s));
  for(const t of TIERS.slice(1)) {
    for(const h of tierHulls(t.tier)) {
      assert.ok(!available(dock(t.chains-1),h.id));
      const ship=dock(t.chains);
      ship.bank=t.price-1;
      assert.ok(!available(ship,h.id));
      ship.bank++;
      use(ship,h.id);
      assert.equal(ship.bank,0);
      assert.equal(tierOf(ship.hullId),t);
      assert.ok(valid(ship));
      const cost=refitCost(ship);
      use(ship,0);
      use(ship,h.id);
      assert.equal(ship.bank,0);
      assert.equal(cost,refitCost(ship));
      assert.ok(valid(ship));
    }
  }
});

test('pre-tier early commissions survive with their berth, without unlocking the rest of the tier',()=>{
  for(const id of [2,4]) {
    const s=dock(tierOf(id).chains-1);
    refit(s,'hull.'+id);
    assert.equal(valid(s),false);
    s.version=1;
    assert.equal(valid(s),true);
    const second=id+1;
    assert.ok(!available(s,second));
    use(s,0);
    assert.ok(valid(s));
    use(s,id);
    assert.ok(valid(s));
    s.fleet.push(second);
    assert.equal(valid(s),false);
    s.fleet.pop();
    s.version=3;
    assert.equal(valid(s),false);
  }
});

function watch(id,storm=false) {
  const s=dock(4);
  if(id) use(s,id);
  s.wake=42;
  s.storm=storm;
  s.mate='edda';
  const b=engageFleet(s,'corsair',191,3);
  b.weak=4;
  b.enemy=3;
  return s;
}
const option=(s,id)=>orders(s).find(o=>o.id===id);
test('the Skiff gets its bow around and hits harder on the mark, the Cutter shifts through a snare',()=>{
  const skiff=watch(0),cutter=watch(1);
  assert.equal(option(skiff,'spear').hit,option(cutter,'spear').hit+2);
  skiff.battle.weak=cutter.battle.weak=2;
  assert.equal(option(skiff,'spear').hit,option(cutter,'spear').hit);
  assert.equal(option(skiff,'turn').cost,0);
  issue(skiff,'turn');
  assert.equal(option(skiff,'turn').cost,1);
  cutter.damage[0]=true;
  assert.equal(option(cutter,'right').cost,0);
  issue(cutter,'right');
  assert.equal(option(cutter,'left').cost,2);
  assert.ok(knots(cutter)>knots(skiff));
});

test('the Whaler drains Wake on hit and the Storm Brig capitalises on bad weather and overlap',()=>{
  const hunter=watch(2),brig=watch(3);
  assert.equal(option(hunter,'spear').hit,option(brig,'spear').hit+3);
  assert.equal(option(brig,'guns').hit,option(hunter,'guns').hit+3);
  assert.ok(issue(hunter,'spear'));
  assert.equal(hunter.wake,36);
  assert.equal(crewOf(brig),4);
  assert.equal(watch(3,true).battle.crew,5);
  assert.equal(watch(2,true).battle.crew,4);
  assert.ok(hunter.hull>brig.hull && knots(brig)>knots(hunter));
});

test('three flagships offer protection, low noise or the widest set of fitting and helm options',()=>{
  const iron=watch(4),light=watch(5),ark=watch(6);
  assert.equal(iron.battle.guard,4);
  assert.ok(issue(iron,'end'));
  assert.equal(iron.battle.guard,4);
  assert.equal(crewOf(iron),4);
  assert.equal(crewOf(light),5);
  assert.equal(crewOf(ark),5);
  assert.equal(maxNoise(light,'guns'),maxNoise(ark,'guns')-10);
  assert.equal(minNoise(light,'chain'),3);
  assert.equal(option(light,'turn').cost,1);
  assert.equal(option(ark,'turn').cost,0);
  assert.ok(knots(light)>knots(ark) && capacity(light)>capacity(ark));
  assert.ok(HULLS[4].health>HULLS[6].health && HULLS[6].slots>HULLS[5].slots);
});
