import test from 'node:test';
import assert from 'node:assert/strict';
import { createTurnSystem } from '../src/core/game.js';
// Reproduce the saved bearings and exact rescue clocks of the v2 coast.
import { startAtHarbour } from '../tools/previewReach.js?oldCoast';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { hexDistance, hexEquals, hexesInRange, hexNeighbors } from '../src/world/hex.js';
import { mooring, nextLeg } from '../src/world/seaChart.js';
import { currentAt, drift, openSea } from '../src/world/seaLanes.js';
import { dangerAt, seaStep, thunderAt } from '../src/world/seaHazards.js';
import { weatherStep } from '../src/world/seaWeather.js';
import { actions, changeCourse, pace, plan, plotIntercept, tap } from '../src/ui/sailing.js';
import { courseLabel, dangerText } from '../src/ui/seaOutlook.js';
import { activeTracks, leviathan, roamingContact, roamer, roamers, seaMark, washOf } from '../src/world/seaLife.js';
import { fleetOrders } from '../src/systems/fleet.js';
import { example } from '../src/bells/example.js';
import { resume } from '../src/bells/encounter.js';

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
function ship(at=offset(-2),passed=true,bells=false) {
  const g=reload(home);
  order(g,'commission');
  if(bells && !g.ship.bells) order(g,'bells.join');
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

function chase(quiet=false,bells=true) {
  const g=ship(offset(-5),true,bells);
  g.ship.miles=274;
  if(quiet) order(g,'rig');
  return g;
}
const hunt=tracks[0].id;
function closeIn(g) {
  const p=plotIntercept(g,hunt);
  for(const at of p.path) {
    order(g,'sailStep',at,p.destination);
    if(g.ship.battle) break;
  }
  return p;
}

test('only sailing moves a chase, with no jumps when cutter, creature or shadow round a bend',()=>{
  const g=chase(),s=g.ship;
  assert.equal(roamers(w,s).length,1);
  assert.deepEqual(roamers(w,ship(offset(-2),false).ship),[]);
  assert.equal(leviathan(w,s),null);
  const m=roamers(w,s)[0];
  const before=snapshot(g);
  const next=plotIntercept(g,m.id);
  assert.deepEqual(tap(g,m.cutter.at,null,null).preview.path,next.path);
  assert.ok(actions(g,null,false).some(a=>a.id==='intercept'));
  assert.ok(!hexEquals(next.destination,m.at));
  assert.deepEqual(snapshot(g),before);
  order(g,'rig');
  assert.deepEqual(roamers(w,reload(g).ship)[0],m);
  s.chains=6;
  assert.equal(activeTracks(w,s).length,6);
  for(const t of tracks) for(let i=0;i<t.path.length*2;i++) {
    const a=roamer(t,s,i),b=roamer(t,s,i+1);
    assert.ok(hexDistance(a.at,b.at)<=1);
    assert.ok(hexDistance(a.cutter.at,b.cutter.at)<=1);
    assert.ok(!hexEquals(a.cutter.at,a.at));
    assert.ok(!a.rescue || a.left>0 && a.left<=32);
  }
  for(let i=0;i<w.chart.lanes.migration.length;i++) {
    const a=leviathan(w,s,i);
    assert.equal(hexDistance(a.at,leviathan(w,s,i+1).at),1);
    assert.ok(w.isSailable(a.at));
    assert.ok(w.islands.every(p=>hexDistance(a.at,p.landing.water)>2));
  }
});

test('a late interception warns that the flare expires and starts a hunt without rescue pay',()=>{
  const g=chase();
  g.ship.miles=299;
  const live=seaMark(w,g.ship,hunt);
  assert.ok(live.rescue>0);
  const p=closeIn(g);
  assert.ok(p.stopIn>live.left);
  assert.match(p.rescue,/expires/);
  assert.equal(p.roaming.rescue,0);
  assert.equal(g.ship.quarry,hunt);
  assert.equal(seaMark(w,reload(g).ship,hunt).rescue,0);
});

test('a rescue bypass aims ahead through lightning, including after a pause and reload',()=>{
  const g=ship({q:-17,r:5},true,true);
  g.ship.miles=80;
  const p=plotIntercept(g,hunt),q=changeCourse(g,p);
  assert.equal(p.water.hazards[0].kind,'storm');
  assert.equal(p.water.harm,8);
  assert.ok(!hexEquals(p.destination,q.destination));
  assert.equal(q.destination.track,hunt);
  assert.equal(q.water.harm,0);
  assert.equal(q.roaming.rescue,8);
  assert.deepEqual(changeCourse(g,q).path,p.path);
  const hp=g.ship.hull;
  for(const at of q.path.slice(0,5)) order(g,'sailStep',at,q.destination);
  const resumed=reload(g);
  assert.deepEqual(resumed.ship.course,q.destination);
  const after=plan(resumed,resumed.ship.course);
  assert.equal(after.roaming.id,hunt);
  assert.equal(after.water.harm,0);
  for(const at of after.path) order(resumed,'sailStep',at,after.destination);
  const s=reload(resumed).ship;
  assert.equal(s.quarry,hunt);
  assert.equal(s.hull,hp);
  assert.equal(s.course,null);
  assert.equal(seaMark(w,s,hunt).rescue,8);
});

test('a blockade of the same species is distinct from the rescue and can be bypassed',()=>{
  const g=ship({q:-61,r:7});
  g.ship.miles=146;
  const p=plotIntercept(g,hunt);
  assert.equal(p.name,'Reefstalker');
  assert.deepEqual(p.intercept,mooring(w,'pines'));
  assert.match(p.detail,/Blockade · Reefstalker in 3 nm/);
  assert.equal(p.roaming,null);
  assert.equal(p.water.harm,0);
  const q=changeCourse(g,p);
  assert.match(q.rescue,/Little Tern/);
  assert.equal(q.roaming.id,hunt);
  assert.equal(q.stopIn,9);
  for(const at of q.path) order(g,'sailStep',at,q.destination);
  assert.equal(reload(g).ship.quarry,hunt);
});

test('the bypass price warns when avoiding the storm costs the rescue',()=>{
  const g=ship({q:-48,r:28});
  g.ship.miles=480;
  const p=plotIntercept(g,hunt);
  assert.equal(p.roaming.rescue,8);
  assert.match(p.water.other.cost,/Flare expires/);
  const q=changeCourse(g,p);
  assert.equal(q.water.harm,0);
  assert.equal(q.roaming.id,hunt);
  assert.match(q.rescue,/expires/);
  assert.equal(q.roaming.rescue,0);
});

test('only a live regional hunter can be tracked on orders and saved courses',()=>{
  const g=chase();
  const to=plotIntercept(g,hunt).destination;
  for(const track of ['abyss','roam-1','roam-00',null,42]) {
    const invalid={...to,track},before=snapshot(g);
    assert.equal(tryOrder(g,'course',invalid).ok,false);
    assert.equal(tryOrder(g,'sailStep',offset(-4),invalid).ok,false);
    assert.deepEqual(snapshot(g),before);
    g.ship.course=invalid;
    assert.equal(load(g).ok,false);
    g.ship.course=null;
  }
  order(g,'course',to);
  const changed=reload(g);
  assert.equal(changed.ship.course.track,hunt);
  order(changed,'rig');
  const quiet=plan(changed,changed.ship.course);
  assert.equal(quiet.roaming.id,hunt);
  assert.equal(quiet.intercept,null);
  changed.ship.taken.push(hunt);
  assert.equal(load(changed).ok,false);
});

test('an unexpected hunt shows the warning and keeps the intended destination after reload',()=>{
  const g=chase(),dest={q:-15,r:6};
  const p=plan(g,dest);
  assert.equal(p.warning,'Reefstalker');
  assert.notEqual(p.name,p.warning);
  assert.match(p.detail,/Reefstalker in 5 nm/);
  assert.match(p.rescue,/Little Tern/);
  for(const at of p.path.slice(0,p.stopIn)) order(g,'sailStep',at,p.destination);
  const s=reload(g).ship;
  assert.equal(s.quarry,hunt);
  assert.deepEqual(s.at,p.intercept);
  assert.deepEqual(s.course,dest);
});

test('plot the actual interception, restore a Four Bells fight and pay for a rescue once on victory',()=>{
  const g=chase(),p=closeIn(g);
  assert.equal(g.ship.quarry,hunt);
  assert.deepEqual(g.ship.at,p.intercept);
  assert.equal(g.ship.miles,274+p.stopIn);
  const award=seaMark(w,g.ship,hunt);
  assert.equal(award.rescue,8);
  const saved=reload(g),s=saved.ship;
  function bell(id,props) {
    const {seed,round}=s.battle;
    assert.ok(turns.perform(saved,{type:'fleet',id:'bells.'+id,detail:{seed,round,...props}}).ok);
  }
  for(let n=0;s.battle.hp && n<20;n++) {
    const {state,rig}=resume(s);
    const o=example(state,rig);
    bell('play',{slots:o.slots.map(card=>card?.card??card?.ship??null),keep:o.keep});
  }
  assert.equal(s.battle.hp,0);
  assert.equal(s.bank,g.ship.bank);
  assert.deepEqual(seaMark(w,s,hunt),award);
  bell('claim',{mode:'silver'});
  assert.ok(s.note.includes('Saved '+award.cutter.name));
  assert.equal(s.bank,g.ship.bank+award.rescue+5);
  assert.deepEqual(roamers(w,reload(saved).ship),[]);
  assert.equal(tryOrder(saved,'mark.'+hunt).ok,false);
  assert.equal(s.taken.filter(id=>id===hunt).length,1);
  assert.equal(w.chart.marks.length,277);
});

test('a quiet approach gives the choice to slip by, attack or miss the flare',()=>{
  const g=chase(true),s=g.ship;
  const p=closeIn(g);
  assert.equal(p.intercept,null);
  assert.equal(s.battle,null);
  const m=roamers(w,s)[0];
  assert.ok(fleetOrders(g).find(o=>o.id==='mark.'+hunt).label.includes(m.cutter.name));
  assert.equal(roamers(w,s,s.miles+m.left)[0].rescue,0);
  assert.equal(roamingContact(w,s,tracks,s.at,s.miles,0),undefined);
  assert.equal(roamingContact(w,s,tracks,s.at,s.miles,75).id,m.id);
  order(g,'mark.'+hunt);
  assert.equal(reload(g).ship.quarry,hunt);
});

test('old station captains can meet the same hunter, with no forged kills or distant battles',()=>{
  const g=chase(false,false);
  assert.equal(tryOrder(g,'mark.'+hunt).ok,false);
  for(const id of ['roam-1','roam-6','roam-00','roam-0.0']) {
    g.ship.taken.push(id);
    assert.equal(load(g).ok,false);
    g.ship.taken.pop();
  }
  closeIn(g);
  assert.equal(reload(g).ship.quarry,hunt);
  g.ship.miles+=12;
  assert.equal(load(g).ok,false);
});

test('the Leviathan crosses the route, hits on entry and leaves a quiet passage to the finale',()=>{
  const g=ship(),s=g.ship;
  s.chains=1;
  const WASH=washOf(s),mile=294,shadow=leviathan(w,s,mile);
  const from=hexesInRange(shadow.at,WASH+1).find(h=>w.isSailable(h) && hexDistance(h,shadow.at)>WASH &&
    hexDistance(h,leviathan(w,s,mile-1).at)>WASH && hexNeighbors(h).some(n=>hexDistance(n,shadow.at)===WASH && w.isSailable(n)));
  const to=hexNeighbors(from).find(h=>w.isSailable(h) && hexDistance(h,shadow.at)===WASH);
  s.at=from;
  s.miles=mile-1;
  const hit=plan(g,to).water.hazards[0];
  assert.equal(hit.kind,'wash');
  assert.equal(hit.harm,8);
  assert.ok(!fleetOrders(g).some(o=>o.id==='mark.abyss'));
  s.quiet=true;
  assert.ok(!plan(g,to).water.hazards.some(h=>h.kind==='wash'));
  s.finished=true;
  assert.equal(leviathan(w,s),null);
});
