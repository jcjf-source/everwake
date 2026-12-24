import test from 'node:test';
import assert from 'node:assert/strict';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { hexDistance, hexEquals, hexNeighbor, hexesInRange } from '../src/world/hex.js';
import { availableMarks, mooring, nextLeg } from '../src/world/seaChart.js';
import { hunterRange, patrolRange, squallAt, squallStrength, weatherStep } from '../src/world/seaWeather.js';
import { THUNDER, thunderAt } from '../src/world/seaHazards.js';
import { openSea } from '../src/world/seaLanes.js';
import { inSight } from '../src/world/seaLife.js';
import { waterAt } from '../src/world/seaRegions.js';
import { mastSight } from '../src/world/campaign.js';
import { REGIONS, SEAS } from '../src/data/archipelago.js';
import { COAST, DRIFTWOOD, GLASS, CINDER, VERDIGRIS, MOURNING } from '../src/data/seaRules.js';
import { capacity } from '../src/data/shipyard.js';
import { WATERS } from '../src/data/seaWaters.js';
import { actions, callBy, callCourse, changeCourse, chaseOrder, EASY, FLOOR, pace, plan, plotIntercept, replot } from '../src/ui/sailing.js';
import { courseLabel, sailingSpeed, seaWatch, watchPoint } from '../src/ui/seaOutlook.js';
import { headline } from '../src/ui/helm.js';
import { readingWater } from '../src/ui/seaGuide.js';
import { fleetOrders, patrolSpoils } from '../src/systems/fleet.js';
import { seaPrize } from '../src/systems/seaPrizes.js';
import { mapFxFromEvents } from '../src/render/mapFxArt.js';

const home=startAtHarbour('everwake'),w=home.world,turns=createTurnSystem();
const reload=g=>{
  const r=restoreGame(serializeGame(g),{makeWorld:()=>w,inactiveZone:home.inactiveZone});
  assert.ok(r.ok,r.error);
  return r.game;
};
const order=(g,id,props={})=>{
  const r=turns.perform(g,{type:'fleet',id,...props});
  assert.ok(r.ok,id);
  return r;
};
// A captain in the given sea, lying off its first port with nothing owed.
function at(sea=0,from=null,miles=0) {
  const g=reload(home),s=g.ship??(order(g,'commission'),g.ship);
  if(!s.bells) order(g,'bells.join');
  order(g,'cast');
  for(let i=0;i<sea;i++) for(const id of REGIONS[i]) {
    s.taken.push(id);
    s.visits.push(id);
    s.sites.push(id+'.0',id+'.1',id+'.2',id+'.3');
  }
  if(!sea) {
    s.taken.push('gulls');
    s.visits.push('gulls');
    s.sites.push('gulls.1','gulls.2','gulls.3');
  }
  s.chains=sea;
  s.miles=miles;
  g.player.position=s.at={...(from??mooring(w,sea?REGIONS[sea-1].at(-1):'gulls'))};
  return g;
}
// Every leg from the last fortress to each port of a sea, on a few clocks.
function* legs(seas=[0,1,2,3,4,5]) {
  for(const sea of seas) for(const miles of [0,37,90]) for(const id of REGIONS[sea].slice(0,6)) {
    const g=at(sea,null,sea*400+miles);
    const p=plan(g,mooring(w,id));
    if(p) yield {g,p,sea,id};
  }
}
const plotted=[...legs()];
// Each test sails its own copies.
const routesOf=()=>plotted.map(({g,...r})=>({...r,g:{...g,ship:structuredClone(g.ship),player:{...g.player}}}));
function follow(g,course) {
  const to=course.escape??course.destination;
  for(const h of course.path.slice(0,course.stopIn)) {
    order(g,'sailStep',{to:h,destination:to});
    if(g.ship.battle || g.ship.shore) break;
  }
}

test('a patrol across the course is named with its spoils and has a way round',()=>{
  const met=routesOf().filter(({p})=>p.fight && !p.water.hazards.length);
  assert.ok(met.length>8,'found '+met.length);
  let round=0;
  for(const {g,p} of met) {
    assert.equal(courseLabel(p),'Fight '+p.fight.name);
    const go=actions(g,p,false)[0];
    assert.equal(go.id,'go');
    assert.equal(go.label,'Fight '+p.fight.name+' · '+p.stopIn+' nm · '+p.fight.reward);
    assert.match(p.fight.reward,/\+\d+ cargo · a card/);
    if(p.water.other) {
      const safe=changeCourse(g,p);
      assert.equal(p.water.other.label,'Bypass');
      assert.equal(safe.water.harm,0);
      assert.ok(!safe.intercept || hexEquals(safe.intercept,safe.destination));
      round++;
    } else {
      const {harm,text}=p.water.quiet;
      assert.equal(text,'no fight'+(harm?' · −'+harm+' hull':''));
    }
  }
  assert.ok(round>=met.length*.85,round+'/'+met.length);
  const {g,p}=met[0];
  follow(g,p);
  assert.ok(g.ship.battle);
  assert.equal(g.ship.note,p.fight.name+' closes in. Four bells to answer.');
});

test('a patrol plotted on purpose is the destination, not something to avoid',()=>{
  const g=at(1,mooring(w,'oar')),s=g.ship;
  const marks=availableMarks(w,s).filter(m=>m.type==='hunt' && m.sea===1).sort((a,b)=>hexDistance(s.at,a.at)-hexDistance(s.at,b.at));
  const [p,mark]=marks.map(m=>[plan(g,m.at),m]).find(([p,m])=>p?.fight && hexEquals(p.path.at(-1),m.at) &&
    hexDistance(p.intercept,m.at)<=2 && !p.water.hazards.length);
  assert.equal(p.water.other,undefined);
  s.bounty=mark.id;
  assert.match(patrolSpoils(s,mark),/^\+13 silver · \+7 cargo · a card$/);
  s.cargo=capacity(s);
  assert.match(patrolSpoils(s,mark),/Hold full/);
});

test('the quiet order quotes exactly what the quiet course will cost',()=>{
  let n=0,clean=0;
  for(const {g,p} of routesOf()) {
    const first=p.water.hazards[0];
    if(!first) continue;
    follow(g,{...p,stopIn:first.in-1});
    if(g.ship.battle) continue;
    const now=plan(g,p.destination);
    if(now.water.hazards[0]?.in!==1) continue;
    const row=actions(g,now,false),offer=row.find(o=>o.id==='rig');
    assert.match(row[0].text,/^Risk/);
    if(!offer) continue;
    n++;
    order(g,'rig');
    const quiet=replot(g,now);
    assert.equal(offer.where,quiet.water.harm?'−'+quiet.water.harm+' hull':'no damage');
    assert.ok(quiet.water.harm<now.water.harm);
    if(!quiet.water.harm) clean++;
  }
  assert.ok(n>8 && clean,n+' '+clean);
});

test('four orders at most, the lit one first and the Waterline last, whatever is in reach',()=>{
  for(const {g,p} of routesOf()) {
    const s=g.ship;
    for(const patch of [{},{hull:3,damage:[true,false,false],wake:40},{quiet:true}]) {
      const game={...g,ship:{...s,...patch}};
      for(const course of [p,null]) {
        const row=actions(game,course,false);
        assert.ok(row.length<=4,row.map(o=>o.label).join(' | '));
        assert.equal(row.at(-1).id,'waterline');
        assert.equal(new Set(row.map(o=>o.id)).size,row.length);
        if(course) assert.equal(row[0].id,'go');
        if(course && course.water.other) assert.equal(row[patch.hull && s.repairs?2:1].id,'detour');
        // At half hull or less a kit is never crowded out.
        if(course && patch.hull && s.repairs) assert.equal(row[1].label,'Repair · +10 hull');
        // The berth has nothing left to do, so a plotted course hides it.
        assert.equal(row.some(o=>o.id==='land'),!course);
      }
    }
  }
  const g=at(0,mooring(w,'gulls'));
  g.ship.sites=[];
  assert.ok(actions(g,plan(g,mooring(w,'pines')),false).some(o=>o.id==='land'),'an island still held keeps its landing');
});

test('a stop on the way is clean, short, pays what it says and keeps the port',()=>{
  const kinds=new Set();
  let n=0,resumed=0;
  for(const {g,p} of routesOf()) {
    const s=g.ship;
    assert.equal(callBy(g,p),callBy(g,p));
    if(n%2) Object.assign(s,{hull:s.hull-9,wake:36});
    const fresh=plan(g,p.destination),call=callBy(g,fresh);
    if(!call) continue;
    n++;
    kinds.add(call.mark.type);
    const route=callCourse(g,fresh);
    assert.equal(route.water.harm,0);
    assert.equal(route.intercept,null);
    assert.ok(hexEquals(route.path.at(-1),call.mark.at));
    const back=plan({...g,ship:{...s,at:call.mark.at}},{q:p.destination.q,r:p.destination.r});
    const more=route.path.length+back.path.length-fresh.path.length;
    assert.ok(more<=6);
    assert.equal(call.cost,more>0?'+'+more+' nm':'on the way');
    assert.equal(courseLabel(route),'Sail');
    assert.ok(hexEquals(changeCourse(g,route).destination,p.destination));
    if(resumed>5 || !['wreck','spring'].includes(call.mark.type)) continue;
    resumed++;
    follow(g,route);
    assert.deepEqual(s.at,{q:call.mark.at.q,r:call.mark.at.r});
    const saved={...s.course};
    assert.ok(hexEquals(saved,p.destination),'the port is still the course');
    const offer=fleetOrders(g).find(o=>o.id==='mark.'+call.mark.id);
    assert.equal(offer.hint,call.hint);
    const lit=()=>actions(g,plan(g,s.course),false).filter(o=>o.lead).map(o=>o.id);
    assert.deepEqual(lit(),[offer.id],'the stop she called at is the lit order');
    order(g,offer.id);
    assert.deepEqual(s.course,saved);
    assert.deepEqual(lit(),[],'and then the course is');
  }
  assert.ok(n>30 && kinds.has('wreck') && kinds.has('spring'),n+' '+[...kinds]);
  // Nothing to gain, nothing offered.
  const {g,p}=routesOf().find(({g,p})=>callBy(g,p)?.mark.type==='wreck');
  g.ship.cargo=capacity(g.ship);
  assert.notEqual(callBy(g,plan(g,p.destination))?.mark.type,'wreck');
});

test('a stop on the way survives a change of sail, or gives way to the port',()=>{
  let kept=0;
  for(const {g,p} of routesOf()) {
    const route=callCourse(g,p);
    if(!route) continue;
    g.ship.quiet=true;
    const next=replot(g,route);
    if(next.by) {kept++;assert.ok(hexEquals(next.escape,p.destination));}
    else assert.ok(hexEquals(next.destination,p.destination));
  }
  assert.ok(kept);
});

test('stopped at a danger, the Waterline is offered by the name of what is there',()=>{
  const eye=w.chart.lanes.centres[0];
  const g=at(0,{q:eye.at.q-2,r:eye.at.r});
  const p=plan(g,{q:eye.at.q+2,r:eye.at.r});
  const row=actions(g,p,false);
  assert.deepEqual(row.map(o=>o.id),['go','detour','rig','waterline']);
  assert.equal(row.at(-1).label,'Watch · '+eye.name);
  assert.equal(row[2].label,'Run quiet · −3 hull');
  assert.equal(actions(g,p,true).at(1).label,'Waterline');
  // One more blow would sink her. A kit comes straight after the course, then the way round.
  g.ship.hull=6;
  assert.ok(g.ship.repairs>0);
  const last=plan(g,{q:eye.at.q+2,r:eye.at.r});
  assert.ok(last.foundered);
  assert.deepEqual(actions(g,last,false).map(o=>o.label.split(' · ')[0]),['Risk sinking','Repair','Bypass','Watch']);
});

test('the Waterline button names what the lens will turn to',()=>{
  let named=0;
  // From the quay, and again from half way along.
  for(const {g,p:quay} of routesOf()) for(const half of [false,true]) {
    if(half) follow(g,{...quay,stopIn:quay.stopIn>>1});
    const p=plan(g,quay.destination);
    const {id,where}=actions(g,p,false).at(-1);
    assert.equal(id,'waterline');
    if(!where) continue;
    named++;
    assert.equal(where,watchPoint(w,g.ship,p,0).name);
  }
  assert.ok(named>5,String(named));
});

test('a fitting won in a fight is offered before anything that can wait',()=>{
  let n=0;
  for(const {g,p} of routesOf()) {
    if(!seaPrize(g.ship)) continue;
    const row=actions(g,p,false),i=row.findIndex(o=>o.id==='prizes'),call=row.findIndex(o=>o.id==='call');
    if(call<0) continue;
    n++;
    assert.ok(i>0 && i<call,row.map(o=>o.label).join(' | '));
  }
  assert.ok(n,'no prize held on any course');
});

test('Save is only promised while the flare can be reached',()=>{
  let saved=0,late=0;
  for(const sea of [0,1,2]) for(let miles=0;miles<256;miles+=11) for(const id of REGIONS[sea].slice(0,6)) {
    const g=at(sea,mooring(w,id),sea*400+miles),{chase}=seaWatch(w,g.ship);
    if(!chase || chase.near || !chase.target.rescue) continue;
    const offer=chaseOrder(g,chase);
    if(!offer) {assert.equal(plotIntercept(g,chase.target.id),null);continue;}
    const direct=plotIntercept(g,chase.target.id);
    const routes=[direct,direct.water.other && changeCourse(g,direct)].filter(Boolean);
    const pays=routes.some(r=>r.roaming?.id===chase.target.id && r.roaming.rescue);
    assert.equal(offer.text,pays?'Save':'Hunt');
    if(pays) saved++;
    else {late++;assert.match(offer.where,/flare will be out/);}
  }
  assert.ok(saved && late,saved+' '+late);
});

test('empty water keeps its speed, and the ship eases off beside something to see',()=>{
  let empty=0,near=0;
  for(const {g,p,sea} of routesOf()) for(const silks of [0,6]) {
    const s={...g.ship,hullId:[0,1,2,3,3,5][sea],ranks:{...g.ship.ranks,silks},crossing:3,taken:[...g.ship.taken]};
    for(const [i,h] of p.path.entries()) {
      const from=i?p.path[i-1]:g.ship.at;
      s.bow=[0,1,2,3,4,5].find(d=>hexEquals(hexNeighbor(from,d),h));
      s.at=h;
      s.miles=g.ship.miles+i+1;
      const cruise=2700/sailingSpeed(s,w).speed,ms=pace(s,9,w);
      const sights=availableMarks(w,s).filter(m=>['signal','wreck','spring'].includes(m.type)).map(m=>hexDistance(m.at,h));
      const closest=Math.min(...sights);
      if(closest<=4) {
        near++;
        assert.ok(ms>=FLOOR && ms>=Math.floor(Math.min(cruise,EASY/1.38)));
        if(!sailingSpeed(s,w).flow) assert.equal(ms,Math.round(Math.max(cruise,EASY)));
      }
      if(ms===Math.round(cruise)) empty++;
      assert.ok(ms>=Math.round(cruise));
    }
  }
  assert.ok(empty>near/3 && near,empty+' '+near);
});

test('every rank of Sails clears one more mile from the mast',()=>{
  const sight=(silks,storm=false)=>mastSight({shore:null,storm,ranks:{silks}});
  for(let i=0;i<=6;i++) assert.deepEqual([sight(i),sight(i,true)],[12+i,8+i]);
  assert.equal(mastSight({shore:'gulls',ranks:{silks:6}}),null);
});

test('each sea keeps its own rule and says so on the chart',()=>{
  const s=at(5).ship,open=w.cells.filter((h,i)=>i%7===0 && w.isSailable(h) && openSea(w,s,h));
  const wet=[0,0,0,0,0,0],all=[0,0,0,0,0,0],bolts=[0,0,0,0,0,0];
  for(const h of open) for(const mile of [0,130,777]) {
    const sea=waterAt(w,s,h),power=squallStrength(w,h,mile);
    all[sea]++;
    wet[sea]+=squallAt(w,h,mile,s);
    bolts[sea]+=thunderAt(w,s,h,mile);
    assert.equal(squallAt(w,h,mile,s),power>WATERS[sea].squall);
    assert.equal(weatherStep(w,s,h,mile,20).storm,squallAt(w,h,mile,s));
    assert.equal(thunderAt(w,s,h,mile),power>THUNDER && ![GLASS,MOURNING].includes(sea));
  }
  assert.ok(all.every(n=>n>40),all.join());
  assert.equal(wet[MOURNING]+bolts[MOURNING]+bolts[GLASS],0);
  assert.ok(bolts[COAST] && bolts[CINDER]);
  assert.ok(wet[CINDER]/all[CINDER]>1.25*wet[COAST]/all[COAST]);
  for(const sea of [COAST,GLASS,CINDER,VERDIGRIS]) assert.equal(patrolRange(s,10,sea),1);
  for(const sea of [DRIFTWOOD,MOURNING]) assert.equal(patrolRange(s,10,sea),2);
  for(let sea=0;sea<6;sea++) {
    assert.equal(patrolRange(s,70,sea),3);
    assert.equal(patrolRange({...s,quiet:true},10,sea),0);
    assert.ok(readingWater().includes(WATERS[sea].line) && readingWater().includes(SEAS[sea].name));
  }
  assert.deepEqual([hunterRange(s,10),hunterRange(s,70),hunterRange({...s,quiet:true},10)],[1,2,0]);
});

test('a patrol of the Driftwood really does hear at two miles, and the plot already knew',()=>{
  const g=at(1),s=g.ship;
  let tried=0;
  for(const m of availableMarks(w,s).filter(m=>m.type==='hunt' && m.sea===1)) for(const h of hexesInRange(m.at,2)) {
    if(hexDistance(h,m.at)!==2 || !w.isSailable(h)) continue;
    const from=Array.from({length:6},(_,i)=>hexNeighbor(h,i)).find(n=>w.isSailable(n) && hexDistance(n,m.at)===3);
    if(!from) continue;
    const step=nextLeg(w,{...s,at:from},[from,h])[0];
    if(step.contact?.id!==m.id) continue;
    tried++;
    assert.notEqual(nextLeg(w,{...s,at:from,quiet:true},[from,h])[0].contact?.id,m.id);
  }
  assert.ok(tried>10);
});

test('six seas of passages end exactly where, and as, the plot said',()=>{
  for(const {g,p} of routesOf()) {
    const s=g.ship,hull=s.hull;
    follow(g,p);
    if(s.shore) {assert.ok(p.foundered);continue;}
    assert.equal(s.hull,hull-p.water.harm);
    assert.equal(s.wake,p.arrival.wake);
    assert.equal(s.storm,p.arrival.storm);
    assert.equal(!!s.battle,!!p.intercept);
  }
});

test('the line under way names a subject once and never counts miles',()=>{
  const words=new Set();
  for(const {g,p} of routesOf()) {
    let told='',said=0;
    for(const [i,h] of p.path.slice(0,p.stopIn-1).entries()) {
      order(g,'sailStep',{to:h,destination:p.destination});
      const {key,text}=headline(g,p,i+1);
      assert.doesNotMatch(text,/\d+ ?nm(?! *$)|in \d/,text);
      if(key!==told) {told=key;said++;words.add(text.split(' · ')[0]);}
    }
    assert.ok(said<=Math.max(4,p.stopIn/2),said+' lines in '+p.stopIn+' nm');
  }
  for(const text of ['Squall','Squall ahead','Lightning ahead']) assert.ok(words.has(text),text);
});

test('a hit on the water is an event the map can show',()=>{
  const {g,p}=routesOf().find(({p})=>p.water.hazards.length && !p.foundered);
  const hit=p.water.hazards[0];
  follow(g,{...p,stopIn:hit.in-1});
  const r=order(g,'sailStep',{to:p.path[hit.in-1],destination:p.destination});
  const blow=r.events.find(e=>e.type==='seaHurt');
  assert.deepEqual([blow.kind,blow.damage,blow.at],[hit.kind,hit.harm,g.ship.at]);
  const [chip]=mapFxFromEvents(r.events,5);
  assert.equal(chip.text,'−'+hit.harm+' hull');
});
