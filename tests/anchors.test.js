import test from 'node:test';
import assert from 'node:assert/strict';
import { ANCHOR_NAMES, ANCHOR_RUNES, chainsHeld } from '../src/data/anchors.js';
import { SEAS } from '../src/data/archipelago.js';
import { skylineLayout, lightningAt } from '../src/render/seaSkyline.js';
import { ANCHORS } from '../src/render/reachSky.js';
import { HORIZON, buoyancy } from '../src/render/voyageSea.js';

test('each regional victory releases one link in the order shown from the overlook',()=>{
  assert.equal(ANCHOR_NAMES.length,ANCHORS.length);
  assert.equal(ANCHOR_RUNES.length,ANCHORS.length);
  for(let n=0;n<=SEAS.length;n++) {
    const held=ANCHORS.map((_,i)=>chainsHeld(n,i));
    assert.equal(held.reduce((a,b)=>a+b,0),SEAS.length-n);
    assert.ok(held.every((x,i)=>Number.isInteger(x) && x>=0 && x<=2 && (i===0 || held[i-1]<=x)));
    if(n) assert.equal(held[Math.floor((n-1)/2)],n%2);
  }
});

test('the three towers and their reflections share the same coast on phone, port and battle screens',()=>{
  for(const [w,h] of [[280,430],[390,362],[795,660],[1280,400],[1920,360]]) {
    const horizon=h*HORIZON;
    for(const approach of [0,.5,1]) {
      const {towers,lip,centre}=skylineLayout(w,horizon,approach);
      assert.equal(towers.length,3);
      assert.ok(lip>horizon && lip<h*.35 && centre>towers[0].x && centre<towers[2].x);
      towers.forEach(({x,base,r,lean,size},i)=>{
        assert.ok(x-r>w*.5 && x+r<w && base>=horizon && base<lip && r>0);
        assert.ok(i===0 || towers[i-1].x+towers[i-1].r<x-r);
        assert.equal(lean,ANCHORS[i].lean);
        assert.equal(r,size*ANCHORS[i].radius/ANCHORS[i].height);
      });
    }
    // Every hull and target remains on the visible side of the horizon.
    for (const v of [.398,.608,.76,.816]) for(let t=0;t<32;t+=.137) {
      const {dy,roll}=buoyancy(.5,v,w/h,t,1.61,12);
      assert.ok(v+dy>HORIZON && v+dy<1 && Number.isFinite(roll));
      assert.ok(lightningAt(t,1)<=1 && lightningAt(t,0)>=0);
    }
  }
});
