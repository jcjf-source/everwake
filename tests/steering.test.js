import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/vendor/three.module.min.js';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { localOrder } from '../src/ui/passage.js';
import { actions, tap } from '../src/ui/sailing.js';
import { hexesInRange, hexEquals } from '../src/world/hex.js';
import { nearbyPins } from '../src/render/helmRose.js';
import { ROSE_RANGE, paintedAim, waterAim, relativeMiles, offsetMiles, roseAim } from '../src/render/steering.js';
import { createChase, underKeel, MILE } from '../src/render/keelMotion.js';
import { SEA } from '../src/render/reachSky.js';
import { vessel } from '../src/render/boatMotion.js';

const g=startAtHarbour('everwake');
const turns=createTurnSystem();
for(const id of ['commission','cast']) assert.ok(turns.perform(g,{type:'fleet',id}).ok);
const from=g.ship.at;

test('the dial converts bearings back to every underlying step, including negative coordinates',()=>{
  for(const to of hexesInRange(from,14)) {
    const {x,y}=relativeMiles(from,to);
    assert.deepEqual(offsetMiles(from,x,y),to);
    const d=Math.hypot(x,y);
    if(d>1.65 && d<=ROSE_RANGE) assert.deepEqual(roseAim(from,[],x/ROSE_RANGE,y/ROSE_RANGE),to);
  }
  assert.equal(roseAim(from,[],.06,.04),null);
  assert.deepEqual(roseAim(from,[],5,0),offsetMiles(from,12,0));
});

test('only remembered contacts appear, and a spring with a species is still shelter',()=>{
  const pins=nearbyPins(g);
  assert.ok(pins.some(p=>p.kind==='danger'));
  assert.ok(pins.some(p=>p.kind==='port'));
  assert.deepEqual(nearbyPins({...g,memory:{isKnown:()=>false,isVisible:()=>false}}),[]);
  const spring=pins.find(p=>p.kind==='cache');
  const to=roseAim(from,pins,(spring.x+.8)/ROSE_RANGE,spring.y/ROSE_RANGE);
  assert.deepEqual(to,spring.at);
  assert.equal(tap(g,to,null,null,true).preview.name,'Shelter');
});

test('Waterline can open before any course and cannot take over a fight',()=>{
  assert.equal(actions(g,null,false).filter(o=>o.id==='waterline').length,1);
  assert.ok(!actions({...g,ship:{...g.ship,battle:{}}},null,false).some(o=>o.id==='waterline'));
  const next=offsetMiles(from,1,0);
  const {kind,preview}=tap(g,next,null,null,true);
  assert.equal(kind,'preview');
  assert.equal(tap(g,next,null,offsetMiles(from,8,0),false).kind,'travel');
  assert.equal(tap(g,null,preview,null,true).kind,'clear');
  assert.equal(tap(g,null,null,preview.destination,false).kind,'stop');
  assert.equal(g.ship.miles,0);
});

test('a tap on water follows the live lens through yaw, viewport, pitch and position changes',()=>{
  const boat=vessel(g.ship,null,26);
  const at=underKeel(boat,0,18,8,{height:()=>2.1});
  for(const aspect of [.5,1,2]) for(const turn of [-2,0,.33,Math.PI]) for(const shot of [0,1,2]) {
    const pose=createChase()(at,turn,shot,aspect,1,1,false);
    const lens=new T.PerspectiveCamera(pose.fov,aspect,.8,16384);
    const {angle}=pose;
    lens.position.set(pose.x,SEA+pose.y,pose.z);
    lens.lookAt(pose.x+Math.sin(angle),SEA+pose.y+pose.pitch,pose.z-Math.cos(angle));
    lens.updateMatrixWorld();
    const to=offsetMiles(from,9*Math.sin(angle),-9*Math.cos(angle));
    const {x,y}=relativeMiles(from,to);
    const p=new T.Vector3(at.x+MILE*x,SEA,at.z+MILE*y).project(lens);
    const ray=new T.Raycaster();
    ray.setFromCamera(p,lens);
    assert.deepEqual(waterAim(ray.ray,at),to);
    ray.setFromCamera({x:.4,y:.95},lens);
    const capped=relativeMiles(from,waterAim(ray.ray,at));
    assert.ok(Math.hypot(capped.x,capped.y)<19);
  }
});

test('painted and reduced-motion lenses can steer by foreground and horizon',()=>{
  const north=paintedAim(from,0,0,0,.8);
  const right=paintedAim(from,0,0,.8,.8);
  assert.ok(north.r<from.r && right.q>north.q);
  assert.ok(paintedAim(from,0,1,0,.5).q>from.q);
  assert.ok(hexEquals(paintedAim(from,0,2,0,-.42),from));
});

test('land, take shelter and pick the next objective without leaving the lens to search for commands',()=>{
  assert.equal(localOrder(g).id,'land');
  const at=nearbyPins(g).find(p=>p.kind==='cache').at;
  const ship={...g.ship,at};
  const order=localOrder({...g,ship});
  assert.equal(order.label,'Take shelter');
  ship.taken=[...ship.taken,order.id.slice(5)];
  assert.equal(localOrder({...g,ship}),undefined);
});
