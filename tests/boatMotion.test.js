import assert from 'node:assert/strict';
import test from 'node:test';
import { HULLS, knots } from '../src/data/shipyard.js';
import { pace } from '../src/ui/sailing.js';
import { makeCrossing, crossingAt, dropSail, restTurn, vessel } from '../src/render/boatMotion.js';
import { coastFeature } from '../src/render/coastStyle.js';
import { DIRECTIONS, hexAdd, hexEquals, hexRound } from '../src/world/hex.js';

const origin={q:-64,r:33};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} ≠ ${b}`);
const samePoint=(a,b)=>{ close(a.q,b.q);close(a.r,b.r); };
const sameTurn=(a,b)=>close(Math.cos(a-b),1);
const boat={at:origin,hullId:0,shore:null,hull:24,quiet:false,ranks:{silks:0}};

test('all bearings round bends inside the two traversed cells and settle on the correct heading',()=>{
  for (const [bow,dir] of DIRECTIONS.entries()) {
    const dest=hexAdd(origin,dir);
    for (const next of DIRECTIONS.map(d=>hexAdd(dest,d))) {
      const arc=makeCrossing(origin,dest,next,null,restTurn(boat));
      for (let t=0;t<=100;t++) {
        const {point,turn}=crossingAt(arc,t/100);
        const cell=hexRound(point.q,point.r);
        assert.ok(hexEquals(cell,origin) || hexEquals(cell,dest));
        assert.ok(Number.isFinite(turn));
      }
      for (const t of [0,.3,.81,1]) {
        const mid=crossingAt(arc,t);
        const stop=dropSail(arc,t);
        samePoint(crossingAt(stop,0).point,mid.point);
        sameTurn(crossingAt(stop,0).turn,mid.turn);
        const finish=crossingAt(stop,1);
        samePoint(finish.point,dest);
        sameTurn(finish.turn,restTurn({...boat,bow}));
        assert.equal(finish.flow,0);
      }
    }
  }
});

test('taking over a glide preserves the current pose, including when a new order reverses course',()=>{
  for (const dir of DIRECTIONS) {
    const dest=hexAdd(origin,dir);
    const arc=makeCrossing(origin,dest,hexAdd(dest,dir),null,2.7);
    for(const t of [.26,.5,.86,1]) {
      const before=crossingAt(arc,t);
      for (const d of DIRECTIONS) {
        const next=hexAdd(dest,d);
        const after=makeCrossing(dest,next,null,before);
        samePoint(crossingAt(after,0).point,before.point);
        sameTurn(crossingAt(after,0).turn,before.turn);
        samePoint(crossingAt(after,1).point,next);
      }
    }
  }
  sameTurn(restTurn({heading:-1}),Math.PI);
});

test('alternating adjacent headings follow a straight track through the bends',()=>{
  const path=[origin];
  for(let i=0;i<12;i++) path.push(hexAdd(path.at(-1),DIRECTIONS[i%2]));
  let last;
  for(let i=1;i<path.length;i++) {
    const arc=makeCrossing(path[i-1],path[i],path[i+1],last);
    last=crossingAt(arc,1);
    if (i>1 && i<path.length-1) {
      sameTurn(last.turn,Math.PI/6);
      sameTurn(crossingAt(arc,.5).turn,Math.PI/6);
    }
  }
});

test('all seven hulls show their refits, settle when docked, and show less wake under quiet sail',()=>{
  const glide={point:{q:22.25,r:-21},turn:Math.PI/3};
  for (let i=0;i<HULLS.length;i++) {
    const s={...boat,hullId:i};
    const v=vessel(s,glide,30);
    assert.equal(v.key,'coast:boat'+i);
    assert.ok(v.aboard && v.thrust && !v.damaged);
    assert.equal(v.turn,glide.turn);
    const quiet=vessel({...s,quiet:true,hull:5,refits:{[i]:1}},glide,30);
    assert.ok(quiet.thrust<v.thrust && quiet.damaged && quiet.scale>v.scale);
    const moored=vessel({...s,shore:'harbour'},glide,30);
    assert.ok(!moored.thrust && !moored.aboard && moored.scale<v.scale);
    samePoint(moored.point,s.at);
    assert.equal(coastFeature({...s.at,feature:'pier'},moored),null);
    assert.equal(coastFeature({...s.at,q:1,feature:'pier'},moored),'pier');
    assert.equal(coastFeature({feature:'skiff'},moored),null);
    assert.equal(coastFeature({feature:'skiff'}),'skiff');
  }
});

test('each sail upgrade affects full and quiet cruising speed even on a fast late hull',()=>{
  for (const quiet of [false,true]) {
    let previous=Infinity;
    for(let silks=0;silks<=6;silks++) {
      const ark={...boat,quiet,hullId:6,ranks:{silks}};
      const time=pace(ark,8);
      assert.ok(time<previous);
      assert.ok(time>pace({...ark,refits:{6:1}},8));
      assert.ok(pace(ark,0)>time);
      previous=time;
    }
  }
  close(knots({...boat,quiet:true})/knots(boat),.6);
});
