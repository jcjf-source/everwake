import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeGame } from '../src/systems/persistence.js';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { squallAt, weatherStep, beaconAt, beacons, BEACON_RANGE } from '../src/world/seaWeather.js';
import { hexDistance, hexRing } from '../src/world/hex.js';
import { nextLeg } from '../src/world/seaChart.js';
import { plan } from '../src/ui/sailing.js';
import { reachWeather } from '../src/audio/seaBed.js';
import { escortVictory } from '../src/systems/convoys.js';
import { CONVOYS } from '../src/data/convoys.js';
import { inText } from '../src/data/archipelago.js';
import { lightTower } from '../src/render/beaconArt.js';

const {world:w,shipyard,resume}=launchFixture('iron');
const shore=w.chart.beacons.lights;
const bell=shore[0];

test('18 different end ports, indexed by delivery and independent of carving purchases',()=>{
  const g=shipyard(6),s=g.ship;
  assert.equal(shore.length,18);
  assert.equal(new Set(shore.map(b=>b.id)).size,18);
  assert.deepEqual(beacons(w,s),[]);
  for(const [n,b] of shore.entries()) {
    const route=CONVOYS[b.sea][b.rank][2];
    assert.equal(b.id,route.at(-1));
    assert.ok(w.isSailable(b.at));
    assert.equal(hexDistance(b.land,b.at),1);
    s.convoy={sea:b.sea,rank:b.rank,hp:0,stage:route.length-1};
    escortVictory(s);
    assert.equal(beacons(w,s).length,n);
    s.convoy={sea:b.sea,rank:b.rank,hp:1,stage:route.length-1};
    s.storm=true;
    escortVictory(s);
    assert.equal(s.storm,false);
    assert.ok(s.note.includes(inText(b.name)));
    assert.equal(beacons(w,s).length,n+1);
    assert.ok(beaconAt(w,s,b.at));
    assert.equal(s.carvings[b.sea],1);
  }
  assert.equal(beacons(w,resume(serializeGame(g)).ship).length,18);
  assert.deepEqual(beacons(w,{}),[]);
});

test('the exact boundary blocks a squall and subtracts Wake at either rig setting',()=>{
  const s=shipyard(1).ship;
  const edge=hexRing(bell.at,BEACON_RANGE).find(w.isSailable);
  const beyond=hexRing(bell.at,BEACON_RANGE+1).find(w.isSailable);
  const mile=Array.from({length:1000},(_,i)=>i).find(m=>squallAt(w,edge,m,s));
  assert.ok(Number.isInteger(mile));
  s.delivered[0]=1;
  assert.equal(squallAt(w,edge,mile,s),false);
  assert.equal(beaconAt(w,s,beyond),null);
  assert.equal(beaconAt(w,s,edge),bell);
  assert.deepEqual(weatherStep(w,s,edge,mile,97),{storm:false,wake:95,beacon:bell.name});
  assert.equal(weatherStep(w,s,beyond,mile,97).storm,true);
  assert.equal(weatherStep(w,s,bell.at,mile,1).wake,0);
  assert.equal(weatherStep(w,{...s,quiet:true},bell.at,mile,33).wake,31);
});

test('a lit approach prevents pursuit, permits patrol contact and keeps the forecast through reload',()=>{
  const g=shipyard(1),s=g.ship;
  issueOrder(g,'cast');
  s.at=g.player.position={q:-23,r:28};
  s.wake=94;
  s.crossing=28;
  const before=plan(g,bell.at);
  assert.equal(before.warning,'Pursuit');
  s.delivered[0]=s.carvings[0]=1;
  assert.equal(reachWeather(s,w),'ocean');
  const route=plan(g,bell.at);
  assert.equal(route.intercept,null);
  assert.match(route.detail,/Beacon shelter/);
  assert.equal(route.stopIn,6);
  const ship=resume(serializeGame(g)).ship;
  assert.equal(nextLeg(w,ship,[ship.at,...route.path],6).at(-1).wake,82);
  // A hostile ship within three miles still sees a noisy arrival.
  const patrol=w.chart.marks.find(m=>m.id==='bell-2');
  const risk=hexRing(patrol.at,3).find(h=>w.isSailable(h) && beaconAt(w,ship,h));
  const [step]=nextLeg(w,ship,[ship.at,risk]);
  assert.equal(step.contact.id,patrol.id);
  assert.equal(step.chase,false);
});

test('the beacon mesh is shared by the passage skyline and quay',()=>{
  const geo=lightTower();
  geo.computeBoundingBox();
  assert.ok(geo.attributes.position.array.every(Number.isFinite));
  assert.ok(geo.boundingBox.max.y>2.8);
  geo.dispose();
});
