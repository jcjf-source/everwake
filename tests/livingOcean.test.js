import test from 'node:test';
import assert from 'node:assert/strict';
import { createTurnSystem } from '../src/core/game.js';
import { startAtHarbour } from '../tools/previewReach.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { hexDistance, hexEquals, hexesInRange, hexNeighbors } from '../src/world/hex.js';
import { mooring, nextLeg } from '../src/world/seaChart.js';
import { currentAt, drift, openSea } from '../src/world/seaLanes.js';
import { dangerAt, seaStep, thunderAt } from '../src/world/seaHazards.js';
import { weatherStep } from '../src/world/seaWeather.js';
import { actions, changeCourse, pace, plan, tap } from '../src/ui/sailing.js';
import { courseLabel, dangerText } from '../src/ui/seaOutlook.js';

const home=startAtHarbour('everwake'), w=home.world, turns=createTurnSystem();
const {centres,tracks}=w.chart.lanes;
const eye=centres[0], offset=dx=>({q:eye.at.q+dx,r:eye.at.r});
const snapshot=g=>serializeGame(g,{savedAt:'2026-12-23T00:00:00.000Z'});
const load=g=>restoreGame(snapshot(g),{makeWorld:()=>w,inactiveZone:home.inactiveZone});
function reload(g) {
  const r=load(g);
  assert.ok(r.ok,r.error);
  return r.game;
}
const tryOrder=(g,id,to,destination)=>turns.perform(g,{type:'fleet',id,to,destination});
const order=(...args)=>assert.ok(tryOrder(...args).ok,args[1]);
function ship(at=offset(-2),passed=true) {
  const g=reload(home);
  order(g,'commission');
  order(g,'cast');
  const s=g.ship;
  if(passed) {
    s.taken.push('gulls');
    s.visits.push('gulls');
    s.sites.push('gulls.1','gulls.2','gulls.3');
  }
  g.player.position=s.at=at;
  return g;
}

test('six pairs of opposing whirlpools, with open rims and continuous tracks past reefs and harbours',()=>{
  assert.equal(centres.length,12);
  assert.equal(tracks.length,6);
  for(const {sea,path} of tracks) {
    assert.deepEqual(centres.filter(e=>e.sea===sea).map(e=>e.spin),[1,-1]);
    assert.ok(path.length>40);
    for(const [i,h] of path.entries()) {
      assert.equal(hexDistance(h,path.at(i-1)),1);
      assert.ok(w.isSailable(h));
      assert.ok(!w.chart.marks.some(m=>hexEquals(h,m.at)));
      assert.ok(w.islands.every(p=>hexDistance(h,p.landing.water)>2));
    }
  }
  for(const e of centres) {
    assert.ok(hexDistance(e.at,{q:0,r:0})>17);
    assert.ok(hexesInRange(e.at,3).every(w.isSailable));
  }
});

test('the first voyage stays gentle and harbours always have room to manoeuvre',()=>{
  const g=ship(offset(-2),false),s=g.ship;
  assert.equal(plan(g,offset(2)).water.harm,0);
  assert.equal(currentAt(w,s,eye.at),null);
  s.season=1;
  assert.equal(plan(g,offset(2)).water.harm,6);
  for(const h of hexesInRange(mooring(w,'gulls'),2)) assert.equal(openSea(w,s,h),false);
  assert.equal(currentAt(w,s,centres[2].at),null);
});

test('the throat takes hull once, forecasts the loss and gives the helm a real choice',()=>{
  const g=ship(),s=g.ship,before=snapshot(g);
  const p=plan(g,offset(2));
  assert.equal(p.water.hazards.length,1);
  assert.equal(p.water.harm,6);
  assert.equal(p.water.hazards[0].kind,'pool');
  assert.ok(dangerText(p).includes('next mile'));
  assert.equal(courseLabel(p),'Risk −6 hull');
  assert.equal(tap(g,offset(-1),null,null).kind,'preview');
  assert.equal(tap(g,p.destination,p,null).kind,'travel');
  assert.equal(actions(g,p,false).find(a=>a.id==='detour').text,'Bypass');
  const alternate=changeCourse(g,p);
  assert.ok(alternate.path.length>p.path.length);
  assert.equal(alternate.water.harm,0);
  assert.deepEqual(changeCourse(g,alternate).path,p.path);
  assert.deepEqual(snapshot(g),before);
  const hp=s.hull,other=reload(g);
  order(g,'sail',p.destination);
  for(const h of p.path) order(other,'sailStep',h,p.destination);
  for(const key of ['at','hull','wake','miles','course','storm','reports'])
    assert.deepEqual(s[key],other.ship[key],key);
  assert.equal(s.hull,hp-6);
  assert.ok(s.wake>=8);
  assert.ok(reload(g).ship.reports.some(r=>r.includes(eye.name)));
});

test('a saved bypass keeps its destination, safe water and current bonus after resuming',()=>{
  const g=ship(),p=changeCourse(g,plan(g,offset(2))),hp=g.ship.hull;
  const first=p.path[0];
  const speed=pace(g.ship,6,w);
  g.ship.wake=22;
  order(g,'sailStep',first,p.destination);
  assert.ok(pace(g.ship,6,w)<speed);
  assert.equal(g.ship.wake,20);
  const resumed=reload(g);
  assert.deepEqual(resumed.ship.course,{...offset(2),skirt:true});
  const after=plan(resumed,resumed.ship.course);
  assert.ok(after.water.skirt);
  assert.equal(after.water.harm,0);
  for(const at of after.path) order(resumed,'sailStep',at,after.destination);
  assert.equal(resumed.ship.hull,hp);
  assert.equal(resumed.ship.course,null);
  assert.deepEqual(resumed.ship.at,offset(2));
});

test('when the destination itself churns, break away and keep the original bearing',()=>{
  const g=ship(),p=plan(g,eye.at),alt=changeCourse(g,p);
  assert.equal(p.water.other.label,'Break away');
  assert.equal(courseLabel(alt),'Sail clear');
  assert.deepEqual(alt.escape,eye.at);
  assert.equal(alt.water.harm,0);
  for(const at of alt.path) order(g,'sailStep',at,alt.escape);
  assert.deepEqual(reload(g).ship.course,eye.at);
  assert.ok(hexDistance(g.ship.at,eye.at)>1);
});

test('storm entry, movement, lowering the sail, stronger keels and sustained lightning',()=>{
  const g=ship({q:-38,r:13}),s=g.ship,to={q:-37,r:12};
  assert.ok(thunderAt(w,s,to,1));
  assert.ok(!thunderAt(w,s,to,100));
  const p=plan(g,to);
  assert.equal(p.water.hazards[0].kind,'storm');
  assert.equal(p.water.harm,4);
  assert.equal(dangerText(p),'Lightning · −4 hull next mile');
  const hp=s.hull;
  order(g,'rig');
  assert.equal(plan(g,to).water.harm,2);
  s.ranks.keel=3;
  assert.equal(plan(g,to).water.harm,1);
  order(g,'sailStep',to);
  assert.equal(s.hull,hp-1);
  const next=hexNeighbors(to).find(h=>w.isSailable(h) && thunderAt(w,s,h,6) && thunderAt(w,s,to,5));
  assert.ok(next);
  assert.equal(dangerAt(w,s,to,next,6),null);
  s.quiet=false;
  assert.equal(dangerAt(w,s,to,next,6).harm,3);
});

test('flow changes wake only by heading and never carries the ship off course',()=>{
  const s=ship().ship;
  const to=offset(-2),flow=currentAt(w,s,to);
  for(const direction of [1,-1,0]) {
    const from=hexNeighbors(to).find(h=>drift(h,to,flow)===direction);
    assert.ok(from);
    const step=seaStep(w,s,from,to,1,30);
    assert.equal(step.wake,weatherStep(w,s,to,1,30).wake-direction*2);
    assert.deepEqual(nextLeg(w,{...s,at:from},[from,to])[0].at,to);
  }
});

test('lethal water interrupts the course, tows the crew home and leaves one recoverable wreck',()=>{
  const g=ship(),s=g.ship;
  s.hull=6;
  s.cargo=9;
  const p=plan(g,offset(2));
  assert.equal(p.foundered,true);
  assert.equal(p.stopIn,1);
  assert.equal(courseLabel(p),'Risk sinking');
  order(g,'sail',p.destination);
  assert.equal(s.shore,'harbour');
  assert.equal(s.miles,1);
  assert.equal(s.losses,1);
  assert.equal(s.battle,null);
  assert.equal(s.course,null);
  assert.equal(s.cargo,0);
  assert.deepEqual(reload(g).ship.flotsam,{at:offset(-1),cargo:5});
});

test('invalid routing flags cost no turn and cannot enter a save',()=>{
  const g=ship(),bad={...offset(2),skirt:'yes'},before=snapshot(g);
  assert.equal(tryOrder(g,'course',bad).ok,false);
  assert.equal(tryOrder(g,'sailStep',offset(-1),bad).ok,false);
  assert.deepEqual(snapshot(g),before);
  g.ship.course=bad;
  assert.equal(load(g).ok,false);
});
