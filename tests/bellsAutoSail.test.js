import test from 'node:test';
import assert from 'node:assert/strict';
import { autoSail, autoStart } from '../src/bells/autoSail.js';
import { PARTIES } from '../src/bells/boarding.js';
import { commands, fittings } from '../src/bells/cards.js';
import { angle, bearing, DEG, distance } from '../src/bells/geometry.js';
import { brig, corsair, RAILS } from '../src/bells/navigation.js';

const mirror=p=>({x:-p.x,z:p.z,h:Math.PI-p.h});
function opening(hullId=0,left=false) {
  const pose=left?mirror:p=>p;
  const start=autoStart({player:pose(brig()),enemy:pose(corsair())});
  return {...start,hullId,cardOrders:true,round:1};
}
const orders=(...cards)=>Array.from({length:4},(_,i)=>({cmd:cards[i],t:(i+1)/4}));
const kit=commands(fittings(),opening());

test('Guard stands off, guns pass abeam, the bow turns in and boarders close',()=>{
  function first(card) {
    const route=autoSail(opening(),orders(card));
    const ship=route.sail(.25),target=route.enemy(.25);
    return {gap:distance(ship,target),offBow:Math.abs(angle(bearing(ship,target)-ship.h))/DEG};
  }
  const guard=first(kit.left),guns=first(kit.guns),bow=first(kit.iron),party=first(PARTIES[0]);
  assert.ok(guard.gap>guns.gap && guns.gap>bow.gap && bow.gap>party.gap);
  assert.ok(Math.abs(guns.offBow-90)<15 && bow.offBow<55);
  assert.notDeepEqual(first(kit.right),first(kit.left));
});

test('Sampling a course in any order leaves combat untouched and mirrors the seeded approach',()=>{
  const state=opening(),events=orders(kit.right,kit.iron,kit.guns,kit.patch);
  events[2].error='Not enough crew';
  events[3].cancelled=true;
  const snapshot=structuredClone({state,events});
  const route=autoSail(state,events),repeat=autoSail(state,orders(kit.right,kit.iron));
  const reflected=autoSail(opening(0,true),events);
  for(const name of ['sail','enemy']) {
    for(const t of [1,.13,.65,.5,0,.25,1]) {
      const actual=route[name](t),other=mirror(reflected[name](t));
      assert.deepEqual(actual,repeat[name](t));
      assert.ok(distance(actual,other)<1e-8 && Math.abs(angle(actual.h-other.h))<1e-8);
    }
  }
  assert.deepEqual({state,events},snapshot);
});

test('Both ships carry their momentum through each bell and into the next pass',()=>{
  const state=opening(),first=autoSail(state,orders(kit.left,kit.right,kit.guns,kit.iron));
  const next={...state,player:first.sail(1),enemy:first.enemy(1),round:2};
  const second=autoSail(next,orders(PARTIES[0],kit.patch,kit.run,kit.guns));
  const dt=1e-6;
  for(const name of ['sail','enemy']) {
    for(const t of [.25,.5,.75,1]) {
      const before=first[name](t-dt),at=first[name](t);
      const after=t===1?second[name](dt):first[name](t+dt);
      const speedIn=distance(before,at)/dt,speedOut=distance(at,after)/dt;
      assert.ok(Math.abs(speedIn-speedOut)<.01);
      assert.ok(Math.abs(before.h-after.h)<.01*DEG);
    }
  }
});

test('Both starters hold a continuous course for thirty passes on either side',()=>{
  const centre={x:0,z:0},steps=192;
  for(const hullId of [0,1]) for(const left of [true,false]) {
    let state=opening(hullId,left);
    const c=commands(fittings(),state);
    const actions=[c.guns,c.iron,c.patch,c.left,c.right,c.run,c.brace,null,c.charge,c.slip,c.snap];
    for(let round=1;round<=30;round++) {
      const events=orders(...Array.from({length:4},(_,i)=>actions[(round*3+i*7)%actions.length]));
      if(round===9) events[1].cmd=PARTIES[0];
      const {sail,enemy}=autoSail(state,events);
      assert.deepEqual(sail(0),state.player);
      assert.deepEqual(enemy(0),state.enemy);
      for(let i=1;i<=steps;i++) {
        const t=i/steps;
        assert.ok(distance(sail(t),enemy(t))>2*RAILS);
        for(const path of [sail,enemy]) {
          const from=path((i-1)/steps),to=path(t);
          const speed=distance(from,to)*steps/4;
          assert.ok(speed>12 && speed<80);
          assert.ok(distance(centre,to)<100);
          assert.ok(Math.abs(to.h-from.h)<4*DEG);
          assert.ok(Math.abs(angle(bearing(from,to)-(from.h+to.h)/2))<.2*DEG);
        }
      }
      state={...state,round:round+1,player:sail(1),enemy:enemy(1)};
    }
  }
});
