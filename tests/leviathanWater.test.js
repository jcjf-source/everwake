import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/vendor/three.module.min.js';
import { startAtHarbour } from '../tools/previewReach.js?oldCoast';
import { createTurnSystem } from '../src/core/game.js';
import { createBoatView } from '../src/render/boatView.js';
import { createLeviathanWater } from '../src/render/leviathanWater.js';
import { BASE_HEX_SIZE } from '../src/render/camera.js';
import { poolAt } from '../src/render/whirlpool.js';
import { leviathan, washOf } from '../src/world/seaLife.js';

const near=(a,b,by=1e-6)=>assert.ok(Math.abs(a-b)<by,`${a} and ${b}`);
const water=()=>{
  const U={uBeast:{value:new T.Vector4()},uWash:{value:new T.Vector2()},uWaterTime:{value:0}};
  return {U,fill:createLeviathanWater(null,U)};
};

test('the water shows the Leviathan where the rules have it, with a wash as wide as the one that does harm',()=>{
  const game=startAtHarbour('everwake'),turns=createTurnSystem();
  for(const id of ['commission','cast']) assert.ok(turns.perform(game,{type:'fleet',id}).ok);
  const eye=game.world.chart.lanes.centres[0];
  game.ship={...game.ship,at:{q:eye.at.q-5,r:eye.at.r},miles:287,chains:1,taken:['gulls','bell']};
  const view=createBoatView(),told=()=>{
    view.scan(game);
    const frame={view:{kind:'tilt',size:BASE_HEX_SIZE,ca:1,sa:0,zoom:1,cam:{x:0,y:0},cx:0,cy:0,P:2000},figures:[],boat:{x:0,z:0,turn:0}};
    view.models(frame);
    return frame.beast;
  };
  const beast=told(),at=poolAt(leviathan(game.world,game.ship).at);
  near(beast.x,at.x);near(beast.z,at.z);
  assert.equal(beast.wash,washOf(game.ship));
  const {U,fill}=water();
  fill({beast});
  near(U.uBeast.value.x,at.x);
  near(Math.hypot(U.uBeast.value.z,U.uBeast.value.w),1);
  near(U.uWash.value.x,Math.sqrt(3)*washOf(game.ship));
  assert.equal(U.uWash.value.y,0);
  game.ship.quiet=true;
  fill({beast:told()});
  assert.equal(U.uWash.value.y,1);
  // Far off it is not shown, and after the ending there is none.
  game.ship={...game.ship,finished:true};
  assert.equal(told(),null);
  fill({beast:null});
  assert.equal(U.uWash.value.x,0);
});

test('it glides from mile to mile and turns the short way, but is simply there without motion',()=>{
  const {U,fill}=water(),a={x:0,z:0,turn:3,wash:3},b={x:2,z:0,turn:-3,wash:3};
  U.uWaterTime.value=5;
  fill({beast:a});
  U.uWaterTime.value=5.1;
  fill({beast:b});
  assert.ok(U.uBeast.value.x>.1 && U.uBeast.value.x<1);
  assert.ok(U.uBeast.value.z<Math.cos(3),'through π and not through 0');
  U.uWaterTime.value=15;
  fill({beast:b});
  near(U.uBeast.value.x,2,1e-3);
  // A new tide puts it somewhere else.
  U.uWaterTime.value=15.01;
  fill({beast:{...b,x:60}});
  assert.equal(U.uBeast.value.x,60);
  const still=water();
  still.fill({beast:a});still.fill({beast:b});
  assert.equal(still.U.uBeast.value.x,2);
});
