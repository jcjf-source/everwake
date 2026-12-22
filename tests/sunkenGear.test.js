import assert from 'node:assert/strict';
import test from 'node:test';
import { hashInts } from '../src/core/rng.js';
import { REGIONS } from '../src/data/archipelago.js';
import { SUNKEN, REBUILD_PEARLS, LIFT_AIR, LIFT_WAKE } from '../src/data/sunkenGear.js';
import { PARTS } from '../src/data/shipyard.js';
import { airSupply, bellStatus, diveField, liftStatus, wreckSeals } from '../src/systems/diving.js';
import { engageFleet, issue, orders, incoming, lanes, maxHull, maxNoise, helmPreview } from '../src/systems/naval.js';
import { fleetCheck, fleetOrders } from '../src/systems/fleet.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { serializeGame } from '../src/systems/persistence.js';
import { prizeOrders } from '../src/systems/seaPrizes.js';
import { diveFixture } from '../tools/sim/diveFixtures.mjs';
import { issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { unnecessaryRepair } from '../tools/sim/fleetPilot.mjs';
import { firePlan } from '../src/render/firing.js';

const {world,wrecks,lower,descend,shipyard,resume}=diveFixture();
const can=(g,id)=>fleetCheck(g,{id});
const combat=(slots)=>{
  const s=shipyard(6).ship;
  s.slots=slots;
  s.hull=maxHull(s);
  engageFleet(s,'ironclad',23,5,true);
  return s;
};

test('each of 42 wrecks has a sealed route at the local rating, survives reload and pays only on surfacing',()=>{
  let pumps=0;
  assert.equal(wrecks.length,42);
  for(const mark of wrecks) {
    const part=SUNKEN[mark.sea];
    const g=lower(mark,part.bell);
    const s=g.ship;
    const silver=s.bank;
    assert.ok(!can(g,'dive.lift'));
    const stats=bellStatus(world,s);
    assert.equal(stats.seals.filter(n=>n!==null).length,2);
    assert.ok(stats.reserve[0][1]<=airSupply(s)+5);
    descend(g);
    const last=bellStatus(world,s);
    assert.ok(last.air>=last.level+LIFT_AIR);
    assert.ok(liftStatus(s,last).ready);
    assert.equal(s.bank,silver);
    assert.equal(s.pearls,0);
    assert.ok(!s.parts.includes(part.id));
    if(s.dive.pumped) pumps++;
    const saved=resume(serializeGame(g));
    assert.deepEqual(bellStatus(world,saved.ship),last);
    assert.ok(can(saved,'dive.lift'));
    issueOrder(saved,'dive.lift');
    const haul=resume(serializeGame(saved)).ship;
    assert.equal(haul.pearls,last.pearls);
    assert.equal(haul.bank,silver+last.silver);
    assert.equal(haul.wake,Math.min(99,last.noise+LIFT_WAKE));
    assert.equal(haul.dive,null);
    assert.ok(haul.parts.includes(part.id) && haul.taken.includes(mark.id));
    assert.ok(!haul.slots.includes(part.id));
    assert.ok(!can(saved,'dive.lift') && !can(saved,'mark.'+mark.id));
  }
  assert.ok(pumps>0 && pumps<42);
});

test('minimum air is the real cheapest legal route with both seals, including the rare wall of nets',()=>{
  function best(rows,seals,i=0,from=1,used=0,highest=0) {
    if(i===rows.length) return Math.max(highest,used+i+LIFT_AIR);
    let result=Infinity;
    for(const t of rows[i]) {
      if(Math.abs(t.lane-from)>1 || (seals[i]!=null && t.lane!==seals[i])) continue;
      const cost=used+1+Math.abs(t.lane-from)+(t.cost??0);
      result=Math.min(result,best(rows,seals,i+1,t.lane,cost,Math.max(highest,cost)));
    }
    return result;
  }
  const i=1063,sea=3;
  const nets={sea,at:{q:i%160-80,r:i%23-11}};
  for(const m of [...wrecks,nets]) {
    const w=m===nets?{seedNumber:hashInts(i,sea,92)}:world;
    const rows=diveField(w,m);
    if(m===nets) assert.equal(rows[0][1].key,'valve');
    const {seals,reserve}=wreckSeals(w,m,rows);
    assert.equal(reserve[0][1],best(rows,seals));
    assert.ok(reserve[0][1]<=airSupply(SUNKEN[m.sea])+5);
  }
});

test('missing a seal or the bell rating leaves the ordinary haul and the cut line available',()=>{
  const mark=wrecks.find(m=>m.sea===5);
  const g=lower(mark);
  const s=g.ship;
  issueOrder(g,'dive.pump');
  issueOrder(g,'dive.1');
  const {seals}=bellStatus(world,s);
  issueOrder(g,'dive.'+(seals[1]===1?0:1));
  assert.ok(liftStatus(s,bellStatus(world,s)).missed);
  issueOrder(g,'dive.cut');
  assert.equal(s.pearls,0);
  assert.ok(!s.taken.includes(mark.id));
  issueOrder(g,'mark.'+mark.id);
  descend(g);
  assert.ok(can(g,'dive.lift'));
  s.bell--;
  assert.ok(!can(g,'dive.lift'));
  s.bell++;
  issueOrder(g,'dive.rise');
  assert.ok(!s.parts.includes('knell'));
  assert.ok(s.taken.includes(mark.id) && s.pearls>=4);
});

test('no yard sale or prize grants sunken gear, but seven recovered sites allow a rebuild',()=>{
  const g=shipyard(6);
  const s=g.ship;
  s.pearls=REBUILD_PEARLS;
  for(const p of SUNKEN) {
    assert.ok(!can(g,'part.'+p.id));
    assert.ok(!can(g,'rebuild.'+p.id));
    assert.equal(prizeOrders(s).some(o=>o.id.split('.')[2]===p.id),false);
    s.parts.push(p.id);
    assert.ok(!fleetFits(s,world,g.player.position));
    s.parts.pop();
  }
  s.taken.push(...REGIONS[5].map(id=>'dive-'+id));
  assert.ok(!can(g,'rebuild.knell'));
  for(let i=0;i<4;i++) issueOrder(g,'bell');
  assert.ok(fleetOrders(g).some(o=>o.id==='rebuild.knell' && !o.disabled));
  issueOrder(g,'rebuild.knell');
  assert.equal(s.pearls,0);
  assert.ok(!can(g,'rebuild.knell'));
  issueOrder(g,'swap.mist.knell');
  assert.ok(resume(serializeGame(g)).ship.slots.includes('knell'));
});

test('the lead line frees a snare and its preview never spends a real charge',()=>{
  for(let weak=0;weak<=6;weak++) {
    const s=combat(['leadline']);
    s.battle.weak=weak;
    s.battle.enemy=Math.max(1,Math.min(5,weak));
    s.damage[0]=true;
    const before=structuredClone(s);
    const aim=helmPreview(s,'leadline');
    assert.deepEqual(s,before);
    assert.ok(aim.direct);
    assert.ok(issue(s,'leadline'));
    assert.equal(s.damage[0],false);
    assert.equal(s.battle.charges.leadline,0);
    assert.equal(lanes(s.battle)[2],weak);
    assert.equal(aim.loss,incoming(s).loss);
  }
});

test('needle before maul hits intact armour, both obey charges, the two-card cap and breach forecasts',()=>{
  const s=combat(['maul','needle','ballast']);
  const hit=id=>orders(s).find(o=>o.id===id).hit;
  assert.equal(hit('needle'),16);
  const b=s.battle, hp=b.hp;
  assert.equal(maxNoise(s,'needle'),0);
  assert.ok(firePlan(s,'maul',0).shatters);
  issue(s,'maul');
  assert.ok(b.shattered && s.wake>0);
  assert.equal(hit('needle'),9);
  issue(s,'needle');
  assert.equal(hp-b.hp,21);
  assert.equal(issue(s,'ballast'),null);
  const b2=combat(['maul','needle']);
  issue(b2,'needle');
  assert.equal(b2.wake,0);
  b2.wake=99;
  assert.ok(orders(b2).find(o=>o.id==='maul').risk);
  issue(b2,'maul');
  assert.ok(b2.battle.breach);
  assert.equal(hp-b2.battle.hp,28);
});

test('ballast rewards faults, knell spends all guard, coral needs Wake and refunds its crew',()=>{
  const s=combat(['ballast','knell']);
  s.damage.fill(true);
  const b=s.battle, hp=b.hp;
  const guard=b.guard;
  issue(s,'ballast');
  assert.equal(b.guard,guard+15);
  assert.ok(s.damage.every(Boolean));
  issue(s,'knell');
  assert.equal(b.guard,0);
  assert.equal(hp-b.hp,12+Math.min(18,guard+15));
  const c=combat(['bloodcoral']);
  c.hull-=12;
  const old=c.hull,crew=c.battle.crew;
  assert.equal(issue(c,'bloodcoral'),null);
  c.wake=12;
  assert.ok(issue(c,'bloodcoral'));
  assert.equal(c.hull,old+9);
  assert.equal(c.wake,0);
  assert.equal(c.battle.crew,crew);
  const full=combat(['bloodcoral']);
  full.wake=24;
  assert.ok(issue(full,'bloodcoral'));
  assert.equal(full.hull,maxHull(full));
  assert.ok(SUNKEN.every(part=>PARTS[part.id]===part));
});

test('a quieter roll can skip the planned coral repair without skipping the next order',()=>{
  const s=combat(['bloodcoral']);
  s.hull-=10;
  s.wake=11;
  assert.ok(unnecessaryRepair(s,'bloodcoral'));
  assert.ok(!unnecessaryRepair(s,'repair'));
  s.wake++;
  assert.ok(!unnecessaryRepair(s,'bloodcoral'));
  assert.ok(issue(s,'bloodcoral'));
  assert.equal(s.wake,0);
});
