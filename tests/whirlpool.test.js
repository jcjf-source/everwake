import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/vendor/three.module.min.js';
import { startAtHarbour } from '../tools/previewReach.js?oldCoast';
import { createTurnSystem } from '../src/core/game.js';
import { ANCHORS } from '../src/render/reachSky.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import { createBoatView, seaProjection } from '../src/render/boatView.js';
import { createGlWhirlpools } from '../src/render/glWhirlpools.js';
import { createTiltView } from '../src/render/tiltView.js';
import { ABYSS, POOLS, REEL, RIM, RUSH, SLOW, STILL, hollow, hollowAt, poolAt, poolShape, poolStream, rideOn } from '../src/render/whirlpool.js';
import { MILE } from '../src/render/keelMotion.js';
import { poolLevel } from '../src/render/livingWater.js';
import { PILLARS } from '../src/data/anchors.js';
import { hexEquals, hexesInRange } from '../src/world/hex.js';

const near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<by,`${what}: ${a} and ${b}`);

/** One function of a shader, to be called from here. (Only what these use: numbers, vec2 and a few built-ins.) */
function glsl(source,name,others={}) {
  const [,args,body]=source.match(new RegExp(`(?:float|vec2) ${name}\\(([^)]*)\\) \\{([\\s\\S]*?)\\n\\}`));
  const script=body.replace(/\b(?:float|vec2) (?=\w+\s*=)/g,'let ');
  const own={...others,
    smoothstep:(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);},
    vec2:(x,y)=>({x,y}),length:v=>Math.hypot(v.x,v.y),atan:Math.atan2,log:Math.log,max:Math.max,fwidth:()=>0,
  };
  return new Function(...Object.keys(own),...args.split(',').map(a=>a.trim().split(' ')[1]),script).bind(null,...Object.values(own));
}

test('a whirlpool is a hollow in the sea, deep in the middle and level at its rim',()=>{
  let last=Infinity;
  for(let r=0;r<RIM-.03;r+=.05) {
    const down=hollow(r);
    assert.ok(down<last && down>0,`${r}: ${down}`);
    last=down;
  }
  assert.ok(hollow(0)>1.2);
  assert.equal(hollow(RIM),0);
  assert.equal(hollow(RIM+3),0);
  assert.ok(last<1e-4,'it ends in a step');
  // The great one is the same, so many times over.
  for(const r of [0,1,2.5,4,5.5]) near(hollow(r*ABYSS,ABYSS),ABYSS*hollow(r),1e-9,'size');
  // Its rim takes in the feet of the pillars.
  for(const [i,{x,z,height}] of PILLARS.entries())
    assert.ok(Math.hypot(x,z)+height/ANCHORS[i].height*ANCHORS[i].radius<RIM*ABYSS);
});

test('the water, and what is drawn on it by script, go down by the same hollow',()=>{
  const drawn=glsl(poolShape,'poolHollow');
  for(let r=0;r<=RIM;r+=.21) near(drawn(r),hollow(r),2e-3,`at ${r}`);
});

test('foam is carried in the lane it is in, faster the nearer the middle, and never winds up',()=>{
  const stream=glsl(poolStream,'poolStream',{wholeTurn:glsl(poolStream,'wholeTurn')});
  for(const rush of [RUSH,SLOW]) for(const spin of [1,-1]) {
    // A drop, moved on by hand as the water runs: round at rush/r, and in at 1/REEL of that.
    let r=5,a=.3;
    const read=()=>stream({x:Math.cos(a)*r,y:Math.sin(a)*r},spin,rush);
    const first=read(),step=1e-4;
    let time=0,round=0;
    for(;r>2.5;time+=step) {
      const turn=rush/(r*r)*step;
      a+=spin*turn;
      round+=turn;
      r-=rush/(REEL*r)*step;
    }
    const now=read(),lanes=now.x-first.x;
    assert.ok(round>2 && time>8);
    near(lanes,Math.round(lanes),1e-3,'lane');
    near(now.y+time,first.y,1e-2,'age');
  }
});

test('a hull goes down with the water and leans in towards the middle, whichever way it lies',()=>{
  const pools=[{x:40,z:-7}],at=(x,z,turn)=>rideOn(pools,40+x,-7+z,turn);
  assert.equal(at(RIM+1,0,0),null);
  assert.equal(rideOn([],0,0,0),null);
  // (Turned 0 it points along +x, with its left side towards −z.)
  const west=at(-2,0,0),east=at(2,0,0),south=at(0,2,0),north=at(0,-2,0);
  assert.ok(west.pitch<-.1 && east.pitch>.1,'the bow goes down on the way in and up on the way out');
  assert.ok(Math.abs(west.heel)<1e-9 && Math.abs(south.pitch)<1e-9);
  assert.ok(Math.abs(south.heel)>.1 && Math.abs(south.heel+north.heel)<1e-9);
  for(const ride of [west,east,south,north]) assert.ok(ride.y<-.2 && ride.y>-1.5);
  assert.ok(at(0,0,1).y<west.y);
  // The same water under it, turned round.
  const about=at(0,2,-Math.PI/2);
  near(about.pitch,east.pitch,1e-9,'pitch');
  near(about.y,east.y,1e-9,'depth');
});

test('a tap in a whirlpool lands on the water where it is seen',()=>{
  const game=startAtHarbour('everwake'),turns=createTurnSystem();
  for(const id of ['commission','cast']) assert.ok(turns.perform(game,{type:'fleet',id}).ok);
  const eye=game.world.chart.lanes.centres[0];
  game.ship={...game.ship,at:{q:eye.at.q-9,r:eye.at.r},miles:287,chains:1,taken:['gulls','bell']};
  const pen=new Proxy({},{get:(o,k)=>k==='measureText'?()=>({width:20}):k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{},set:()=>true});
  globalThis.Path2D??=class {rect(){}ellipse(){}};
  globalThis.document??={createElement:()=>({getContext:()=>pen})};
  const middle=poolAt(eye.at),ship=poolAt(game.ship.at);
  for(const angle of [0,.7,2.6]) {
    const view=createTiltView({x:(middle.x+2)*BASE_HEX_SIZE,y:middle.z*BASE_HEX_SIZE,zoom:.45,angle},900,600);
    const boat=createBoatView();
    boat.scan(game);
    const frame={view,width:900,height:600,boat:{...ship,aboard:true,scale:1,turn:0}};
    const show=gl=>boat.draw(pen,frame,game,null,{},0,false,gl);
    const at=seaProjection(view);
    show(true);
    let wrong=0;
    for(const h of hexesInRange(eye.at,3)) {
      const {x,z}=poolAt(h),seen=at(x,z,-hollowAt([middle],x,z));
      assert.ok(hexEquals(boat.pick(seen),h),`${angle}: ${JSON.stringify(h)}`);
      wrong+=!hexEquals(view.toHex(seen.x,seen.y),h);
    }
    assert.ok(wrong>0,'the level sea would have done');
    // Out on the level sea, and where the map is drawn flat, the tap is the map's own to place.
    const {x,z}=poolAt({q:eye.at.q+6,r:eye.at.r-1});
    assert.equal(boat.pick(at(x,z)),undefined);
    show(false);
    assert.equal(boat.pick(at(middle.x,middle.z)),undefined);
  }
});

test('the map is told of the whirlpools in view, the nearest first, and of the abyss',()=>{
  const scene=new T.Scene();
  scene.add(new T.DirectionalLight(),new T.DirectionalLight(),new T.HemisphereLight());
  const U=new Proxy({uPools:{value:Array.from({length:POOLS},()=>new T.Vector4())}},{get:(o,k)=>o[k]??={value:null}});
  const fill=createGlWhirlpools(scene,U);
  const told=()=>U.uPools.value.filter(v=>v.z).map(v=>v.toArray());
  const view={cam:{x:0,y:0},zoom:1,size:BASE_HEX_SIZE};
  const frame={view,width:900,height:600,boat:{released:false},pools:[]};
  const mesh=()=>scene.children.find(o=>o.isMesh);

  fill({...frame,boat:null});
  assert.equal(mesh(),undefined);
  assert.deepEqual(told(),[]);

  fill(frame);
  assert.deepEqual(told(),[[0,0,1,ABYSS]]);
  assert.equal(mesh().geometry.instanceCount,1);

  // After the ending the abyss lies flat. It is still there, to calm the swell under it.
  fill({...frame,boat:{released:true}});
  assert.deepEqual(told(),[[0,0,STILL,ABYSS]]);
  assert.equal(Math.floor(Math.abs(STILL)),0);

  // Far from it, those in view and no more.
  const cam={x:100*BASE_HEX_SIZE,y:0},away=[0,3,-6,9,-12,15,-18,400].map((x,i)=>({x:100+x,z:0,spin:i%2?1:-1}));
  fill({...frame,view:{...view,cam},pools:away});
  assert.deepEqual(told().map(v=>v[0]),[100,103,94,109,88]);
  assert.equal(mesh().geometry.instanceCount,POOLS);
  assert.ok(mesh().visible);
  fill({...frame,view:{...view,cam:{x:-300*BASE_HEX_SIZE,y:0}},pools:away});
  assert.deepEqual(told(),[]);
  assert.equal(mesh().visible,false);
  mesh().geometry.dispose();
  mesh().material.dispose();
});

test('seen from the ship, its ridges run in to the throat down the same spiral as the foam',()=>{
  // Along one lane the ridge keeps its height, but for the hollow, and the pattern turns the way the water does.
  const ridge=(turn,r,spin,time)=>poolLevel(Math.cos(turn*spin)*r,Math.sin(turn*spin)*r,spin,time);
  const top=(r,spin,time)=>{
    let best=0,high=-Infinity;
    for(let a=0;a<2*Math.PI/3;a+=.002) {const y=ridge(a,r,spin,time);if(y>high) {high=y;best=a;}}
    return best;
  };
  const third=2*Math.PI/3,apart=(a,b)=>((a-b+third/2)%third+third)%third-third/2;
  for(const spin of [1,-1]) {
    const inner=1.6*MILE,outer=2*MILE;
    near(apart(top(inner,spin,0),top(outer,spin,0)+REEL*Math.log(outer/inner)),0,.01,'lane');
    assert.ok(apart(top(outer,spin,.2),top(outer,spin,0))>.02);
  }
});
