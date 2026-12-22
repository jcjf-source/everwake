import assert from 'node:assert/strict';
import test from 'node:test';
import { shipAtBerth, yardOrders, chainsForHull, refitProgress } from '../src/systems/shipyard.js';
import { HULLS, SYSTEMS } from '../src/data/shipyard.js';
import { comparison, shipwright } from '../src/ui/shipwright.js';
import { nextRank, shipSystems } from '../src/ui/shipSystems.js';
import { engageFleet, issue, maxNoise, orders } from '../src/systems/naval.js';

const start=()=>({
  bank:12,crew:4,hullId:0,hull:26,slots:['oak','mist'],parts:['oak','mist','barb'],fleet:[0],
  cargo:0,berths:HULLS.map(()=>null),chains:0,hullWins:HULLS.map(()=>0),refits:HULLS.map(()=>0),
  ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,0])),
});

test('comparing a fitted ship uses the actual hold, hull, weather and speed',()=>{
  const s=start();
  s.quiet=true;
  s.storm=true;
  s.ranks.keel=2;
  s.refits[0]=1;
  const ship=shipAtBerth(s,3);
  const before=structuredClone(s);
  const stats=comparison(s,ship);
  assert.deepEqual(stats.map(r=>r.value),[50,5,5,27,9]);
  assert.deepEqual(stats.map(r=>r.change),[11,1,2,11,3]);
  const panel=shipwright(s,yardOrders(s),3);
  assert.match(panel,/Inherited · 2\/5/);
  assert.match(panel,/Break 2 chains/);
  assert.deepEqual(s,before);
});

test('shipwright shows only checked purchases and honours the Ark lock',()=>{
  const s=start();
  s.bank=700;
  for(let chains=0;chains<=6;chains++) {
    s.chains=chains;
    const menu=yardOrders(s);
    HULLS.forEach((h,i)=>{
      const action=menu.find(o=>o.id==='hull.'+i);
      assert.equal(action.disabled,i===0||chains<chainsForHull(i));
      if(i>0) assert.equal(shipwright(s,menu,i).includes('data-order="hull.'+i+'" disabled'),action.disabled);
    });
  }
  assert.deepEqual(HULLS.map((_,i)=>chainsForHull(i)),[0,0,2,2,4,4,4]);
  s.refits[0]=6;
  assert.equal(refitProgress(s).goal,null);
  assert.ok(!yardOrders(s).some(o=>o.id==='refit'));
});

test('system previews agree with the next broadside, direct shot, brace and repair',()=>{
  const s={...start(),hullId:2,slots:['oak','barb','lens'],mate:'edda',storm:false};
  const before=structuredClone(s);
  assert.match(shipSystems(s,yardOrders(s)),/Three-lane hit/);
  const preview=Object.fromEntries(Object.keys(s.ranks).map(id=>[id,nextRank(s,id)]));
  assert.deepEqual(s,before);
  for(const id of Object.keys(s.ranks)) s.ranks[id]++;
  s.damage=[false,false,false];
  s.wake=0;
  const b=engageFleet(s,'reef',12,0);
  b.enemy=b.pos;
  b.weak=b.pos+1;
  const action=id=>orders(s).find(o=>o.id===id);
  assert.equal(action('spear').hit,preview.point.next);
  assert.equal(action('guns').hit,preview.guns.next);
  assert.equal(maxNoise(s,'guns'),preview.felt.next);
  const guard=b.guard;
  assert.ok(issue(s,'guard'));
  assert.equal(b.guard-guard,preview.struts.next);
  s.hull=7;
  assert.ok(issue(s,'repair'));
  assert.equal(s.hull-7,preview.pump.next);
});
