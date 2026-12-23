import assert from 'node:assert/strict';
import test from 'node:test';
// The publicised crossing at mile 287 uses the original hunt path.
import { startAtHarbour } from '../tools/previewReach.js?oldCoast';
import { createTurnSystem } from '../src/core/game.js';
import { MILE, createChase, underKeel } from '../src/render/keelMotion.js';
import { localUniforms, poolLevel, sounding } from '../src/render/livingWater.js';
import { oceanWeather } from '../src/render/oceanWeather.js';
import { sightings } from '../src/render/seaSights.js';
import { relativeMiles, paintedAim } from '../src/render/steering.js';
import { nearbyPins } from '../src/render/helmRose.js';
import { seaWatch, watchPoint } from '../src/ui/seaOutlook.js';
import { plan, plotIntercept } from '../src/ui/sailing.js';
import { mooring } from '../src/world/seaChart.js';
import { thunderAt } from '../src/world/seaHazards.js';
import { hexDistance, hexEquals } from '../src/world/hex.js';

const game=startAtHarbour('everwake');
const turns=createTurnSystem();
for(const id of ['commission','cast']) assert.ok(turns.perform(game,{type:'fleet',id}).ok);
const {world:w}=game;
const eye=w.chart.lanes.centres[0];
const start={q:eye.at.q-5,r:eye.at.r};
const g={...game,ship:{...game.ship,at:start,miles:287,chains:1,taken:['gulls','bell']}};

test('the watch points toward the next threat, changes to the chase on request and never consumes a mile',()=>{
  assert.equal(oceanWeather(game),null);
  const course=plan(g,mooring(w,'bell'));
  const first=watchPoint(w,g.ship,course,0);
  assert.equal(first.name,eye.name);
  assert.ok(first.high);
  assert.ok(hexEquals(first.at,eye.at));
  const wake=watchPoint(w,g.ship,course,4);
  assert.equal(wake.name,'Leviathan');
  const {chase,wash}=seaWatch(w,g.ship);
  assert.ok(chase.payout.includes('+8 silver'));
  assert.match(wash,/Run quiet/);
  const rescue=plotIntercept(g,chase.target.id);
  const focus=watchPoint(w,g.ship,rescue,0);
  assert.equal(focus.name,chase.name);
  assert.ok(hexDistance(focus.at,chase.target.at)<=4);
  assert.equal(g.ship.miles,287);
});

test('severe storm pins use the same moving cells as the damage forecast',()=>{
  const a={...g,ship:{...g.ship,at:{q:-38,r:13},miles:1}};
  const field=oceanWeather(a);
  assert.ok(field.storm.length && field.peaks.length);
  for(const m of field.storm) assert.ok(thunderAt(w,a.ship,m.at,1));
  for(const p of field.peaks) {
    assert.ok(w.isSailable(p.at));
    assert.ok(field.peaks.every(b=>p===b || hexDistance(b.at,p.at)>6));
  }
  const b=oceanWeather({...a,ship:{...a.ship,miles:145}});
  assert.notDeepEqual(b.storm,field.storm);
});

test('the horizon and compass include distant active models, then drop both after a kill',()=>{
  const models=sightings(g),pins=nearbyPins(g);
  const left=seaWatch(w,g.ship).chase.target.id;
  const pair=models.filter(m=>m.id===left || m.hunter===left);
  assert.equal(pair.length,2);
  assert.ok(pair.every(m=>m.visible && pins.some(p=>hexEquals(p.at,m.at))));
  assert.ok(pins.some(p=>p.kind==='pool' && hexEquals(p.at,eye.at)));
  assert.ok(pins.some(p=>p.kind==='shadow'));
  const gone=sightings({...g,ship:{...g.ship,taken:[...g.ship.taken,left]}});
  assert.ok(gone.every(m=>m.id!==left && m.hunter!==left));
});

test('the local water under the bow rises at the rim, drops at the throat and clears on leaving',()=>{
  const uniforms=localUniforms();
  const sea=sounding({height:()=>0},uniforms);
  const at=eye.at,x=(at.q+at.r/2)*MILE,z=188+at.r*Math.sqrt(3)*.5*MILE;
  assert.equal(sea.height(x,z,0),0);
  sea.set(oceanWeather(g),g.ship);
  assert.ok(Math.abs(sea.height(x,z,0)+16)<.001);
  assert.equal(sea.height(x+4*MILE,z,1),0);
  assert.notEqual(poolLevel(0,2*MILE,1,0),poolLevel(0,2*MILE,-1,0));
  assert.notEqual(sea.height(x+2*MILE,z,0),sea.height(x+2*MILE,z,1));
  const boat={x:Math.sqrt(3)*(at.q+.5*at.r),z:1.5*at.r,turn:0};
  const low=underKeel(boat,0,18,6,sea);
  assert.ok(low.level < -13 && Math.abs(low.pitch)<=.31 && Math.abs(low.roll)<=.28);
  sea.set(null,g.ship);
  assert.equal(sea.height(x,z,0),0);
  assert.ok(uniforms.runs.value.every(v=>!v.z && !v.w));
});

test('Watch turns the painted helm and the 3D camera toward the same water, including without motion',()=>{
  const shot={yaw:Math.PI/2,high:true},chase=createChase();
  for(const aspect of [320/640,844/390,1.6]) {
    const camera=chase({x:0,z:0,level:0},0,3,aspect,0,1,false,shot);
    const h=relativeMiles(start,paintedAim(start,0,3,0,-.24,shot));
    assert.equal(camera.angle,shot.yaw);
    assert.ok(camera.pitch<-.4 && camera.y>95);
    assert.ok(h.x>4 && Math.abs(h.y)<.1);
  }
});
