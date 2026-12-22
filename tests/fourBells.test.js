import test from 'node:test';
import assert from 'node:assert/strict';
import { plot, resolve, start } from '../tools/browser/mockups/four-bells/battle.js';
import { blank, fittings, initial, nextOpen, patch, pick, place, put, swap, weapon } from '../tools/browser/mockups/four-bells/cards.js';
import { OPENING, STARTER, SPOILS, deal, endTurn, inHand, recruit, trade, unplayed } from '../tools/browser/mockups/four-bells/deck.js';
import { example } from '../tools/browser/mockups/four-bells/example.js';
import { frameAt, sequence, sounds } from '../tools/browser/mockups/four-bells/playback.js';
import { labelSpot, landing } from '../tools/browser/mockups/four-bells/courseGuide.js';
import { describeBell, previewTime } from '../tools/browser/mockups/four-bells/rehearsal.js';
import { bounds, fit } from '../tools/browser/mockups/four-bells/water.js';
import { locateBells, tip } from '../tools/browser/mockups/four-bells/hud.js';
import { steerTo } from '../tools/browser/mockups/four-bells/navigation.js';
import { angle, distance } from '../tools/browser/mockups/sea-duel/courses.js';

const standard=fittings(),advanced=fittings(true);
const pump=pick('pump'),port=pick('port'),charge=pick('charge');
const guns=pick('guns'),iron=weapon(),brace=pick('brace');
const order=(items,course=-24)=>({course,keep:null,slots:blank().map((_,i)=>items[i]??null)});
const opening=(items,course,rig=standard)=>plot(start(),order(items,course),rig);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' differs from '+b);

test('one physical copy per order and one harpoon per turn',()=>{
  const s=start(),deck=s.deck;
  assert.deepEqual(deck.hand,OPENING);
  assert.equal(deck.draw.length,7);
  assert.deepEqual(deck.discard,[]);
  assert.ok(opening([port,charge]));
  assert.equal(opening([port,port]),null);
  assert.equal(opening([iron,iron]),null);
  assert.equal(opening([pick('guns:2')]),null);
  assert.equal(opening([],43),null);
  assert.equal(opening([{card:'guns',id:'iron'}]),null);
  const a=order([pump,port,guns]);
  assert.deepEqual(put(a,3,charge).slots,[pump,port,guns,charge]);
  assert.deepEqual(swap(a,0,1).slots,[port,pump,guns,null]);
  assert.deepEqual(inHand(deck,a),['charge','brace']);
  assert.deepEqual(a.slots,[pump,port,guns,null]);
  const twin=start({opening:['pump','guns','guns:2']});
  const two=plot(twin,order([pump,guns,pick('guns:2')]),advanced);
  assert.equal(two.reason,'');
  assert.equal(two.shots.length,2);
  assert.deepEqual(two.next.deck.discard.slice(0,3),['pump','guns','guns:2']);
});

test('clicking after a swap finds the next open bell without overwriting a card',()=>{
  const moved=swap(order([pump,port]),1,2);
  const i=nextOpen(moved,2);
  assert.equal(i,3);
  const placed=place(moved,i,guns);
  assert.deepEqual(placed.order.slots,[pump,null,port,guns]);
  assert.equal(placed.focus,1);
  const full=place(placed.order,placed.focus,brace);
  assert.equal(nextOpen(full.order,0),-1);
});

test('keep, trade and preview obey the same draw and discard rules',()=>{
  const s=start(),deck=s.deck,copy=structuredClone(deck);
  const plan={...order([pump,port,guns]),keep:'brace'};
  assert.equal(plot(s,{...plan,keep:'pump'},standard),null);
  assert.equal(plot(s,{...plan,keep:'run'},standard),null);
  assert.equal(put(plan,3,brace).keep,null);
  assert.deepEqual(unplayed(deck,plan),['charge']);
  for(const key of ['pump','brace','run']) assert.equal(trade(deck,plan,key),null);
  const fresh=trade(deck,plan,'charge');
  assert.deepEqual(inHand(fresh,plan),['brace',deck.draw[0]]);
  assert.deepEqual(fresh.discard,['charge']);
  assert.equal(trade(fresh,plan,deck.draw[0]),null);
  const before=structuredClone(fresh);
  const prior={...s,deck:fresh};
  const next=plot(prior,plan,standard).next;
  assert.deepEqual(next,resolve(prior,plan,standard));
  assert.deepEqual(next.deck.hand,['brace',...deck.draw.slice(1,5)]);
  assert.deepEqual(next.deck.discard,['charge','pump','port','guns',deck.draw[0]]);
  assert.equal(next.deck.traded,false);
  assert.deepEqual(fresh,before);
  assert.deepEqual(deck,copy);
});

test('discard reshuffles only on demand, keeping each copy exactly once across many hands',()=>{
  const pack=STARTER.slice(0,10);
  const second=endTurn(deal({cards:pack}),initial());
  assert.equal(second.draw.length,0);
  assert.equal(second.cycles,0);
  const swapOut=trade(second,initial(),second.hand[4]);
  assert.equal(swapOut.cycles,1);
  assert.deepEqual(swapOut.discard,[second.hand[4]]);
  assert.ok(OPENING.includes(swapOut.hand.at(-1)));
  const hands=new Set();
  for(let seed=1;seed<=24;seed++) {
    const opts={opening:[],seed};
    let deck=deal(opts);
    hands.add(deck.hand.join(','));
    assert.deepEqual(deck,deal(opts));
    for(let turn=0;turn<30;turn++) {
      const plan={...order([pick(deck.hand[0]),pick(deck.hand[2])]),keep:turn%2?deck.hand[1]:null};
      const before=deck;
      if(turn%3) deck=trade(deck,plan,deck.hand[4]);
      deck=endTurn(deck,plan);
      assert.equal(deck.hand.length,5);
      if(plan.keep) assert.equal(deck.hand[0],before.hand[1]);
      assert.deepEqual([...deck.hand,...deck.draw,...deck.discard].sort(),STARTER.slice().sort());
    }
    assert.ok(deck.cycles>7);
  }
  assert.ok(hands.size>20);
});

test('prizes enter the next opening hand even on repeat picks',()=>{
  assert.equal(recruit(STARTER,'iron'),null);
  assert.throws(()=>deal({cards:[...STARTER,'pump']}),/Invalid/);
  assert.throws(()=>deal({opening:['ghost']}),/Invalid/);
  for(const prize of SPOILS) {
    const acquired=recruit(STARTER,prize);
    const again=recruit(acquired.cards,prize);
    const s=start({...again,level:3});
    assert.equal(s.deck.cards.length,14);
    assert.equal(s.deck.hand[0],prize+':2');
    assert.equal(s.foe,start().foe+12);
    const p=plot(s,order([patch('guns'),pick(s.deck.hand[0])]),standard);
    assert.equal(p.reason,'');
    assert.equal(p.events[1].id,prize);
    assert.equal(p.used,prize==='ghost'?1:2);
  }
  assert.equal(STARTER.length,12);
});

test('same enemy, different costs for turning, charging and a quiet shot',()=>{
  const dodge=opening([pump,port,guns]);
  const boost=opening([pump,charge,guns]);
  const quiet=opening([port,iron,pump,brace],-42);
  for(const p of [dodge,boost,quiet]) {
    assert.equal(p.reason,'');
    assert.deepEqual(p.incoming,dodge.incoming);
    assert.deepEqual(p.enemy(.5),dodge.enemy(.5));
  }
  assert.deepEqual([dodge.dealt,dodge.taken,dodge.next.wake],[14,3,69]);
  assert.deepEqual([boost.dealt,boost.taken,boost.next.faults],[18,9,['helm']]);
  assert.deepEqual([quiet.dealt,quiet.taken,quiet.next.wake],[12,0,33]);
  assert.deepEqual(dodge.events.map(e=>e.crew),['A','B','CD','']);
  assert.equal(dodge.shots[0].shot.rake,true);
  assert.equal(dodge.shots[0].shot.arc.label,'Port');
  assert.equal(quiet.shots[0].shot.arc.label,'Bow');
  assert.equal(dodge.dealt,opening([pump,guns,port]).dealt);
  assert.equal(opening([pump,guns,port]).taken,0);
});

test('the firing instant, earlier repairs and the four-sailor limit are binding',()=>{
  const tooMany=order([pump,port,guns,brace]);
  const s=start();
  const copy=structuredClone(s);
  assert.match(plot(s,tooMany,standard).reason,/crew/);
  assert.equal(resolve(s,tooMany,standard),null);
  assert.equal(resolve(s,order([guns,pump]),standard),null);
  assert.match(opening([guns,pump]).reason,/Flooded/);
  assert.equal(opening([patch('guns'),guns]).reason,'');
  assert.match(opening([patch('helm')]).reason,/sound/);
  const p=plot(s,tooMany,{...standard,drill:true});
  assert.deepEqual(p.events.map(e=>e.crew),['A','B','C','D']);
  assert.deepEqual([p.dealt,p.taken,p.heal],[17,0,2]);
  assert.deepEqual(resolve(s,tooMany,p.rig),p.next);
  assert.deepEqual(s,copy);
  const hit=opening([pump,charge,guns]).next;
  const later=pick('star');
  assert.match(plot(hit,order([later,patch('helm')]),standard).reason,/Jammed/);
  assert.equal(plot(hit,order([],-42),standard).turn,-15);
  assert.equal(plot(hit,order([patch('helm'),later],-32),standard).turn,22);
});

test('a continuous rudder carries both headings into the next pass',()=>{
  const p=opening([pump,port,guns]);
  for(const course of [p.sail,p.enemy]) {
    for(const t of [.25,.5,.75]) {
      assert.ok(distance(course(t-1e-8),course(t+1e-8))<.00001);
      close(angle(course(t-1e-8).h-course(t+1e-8).h),0);
    }
  }
  assert.equal(steerTo(p,p.sail(1)),-24);
  const next=plot(p.next,initial(),standard);
  for(const name of ['sail','enemy']) {
    close(distance(p[name](1),next[name](0)),0);
    close(p[name](1).h,next[name](0).h);
  }
  const faster=items=>plot(start({opening:['run']}),order(items),standard).length;
  assert.ok(faster([pick('run')])>faster([null,null,pick('run')]));
});

test('a new course holds the previous heading until the actual manoeuvre',()=>{
  const s=start();
  const drift=plot(s,initial(),standard);
  const timely=opening([pump,port,guns],0);
  const late=opening([pump,guns,port],0);
  assert.equal(drift.turn,0);
  assert.equal(drift.taken,9);
  close(distance(drift.sail(.25),timely.sail(.25)),0);
  close(distance(drift.sail(.5),late.sail(.5)),0);
  assert.equal(timely.turn,-54);
  assert.equal(late.turn,-54);
  assert.deepEqual([timely.dealt,timely.taken],[14,0]);
  assert.deepEqual([late.dealt,late.taken],[0,9]);
  assert.match(tip(late),/fire before you turn/);
  assert.deepEqual(example(s,standard),timely.order);
  const next=plot(timely.next,initial(),standard);
  close(next.end.h,timely.end.h);
  close(next.sail(0).h,timely.end.h);
});

test('the finish badge distinguishes dodging, guard, bow fire, breaches and impossible orders',()=>{
  assert.deepEqual(landing(opening([pump,port,guns],0)),{tone:'clear',label:'Clear'});
  assert.equal(landing(opening([pump,port,guns],-24)).label,'Bow −3');
  assert.equal(landing(opening([pump,guns,port],0)).label,'Salvo −9');
  assert.equal(landing(opening([brace],0)).label,'Blocked');
  const breach=plot({...start(),wake:90},order([pump,port,guns],0),standard);
  assert.equal(landing(breach).label,'−9 hull');
  assert.equal(landing(opening([guns],0)).label,'Revise');
});

test('preview reaches the actual four positions, holds the finish and leaves the battle untouched',()=>{
  const p=opening([pump,port,guns],0);
  const before=structuredClone({state:p.state,order:p.order,next:p.next});
  for(const reduced of [true,false]) {
    let last=0;
    const stops=new Set();
    for(let n=0;n<630;n++) {
      const {t,index}=previewTime(n/100,reduced);
      assert.ok(t>=last && t<=1);
      const bell=p.events[index];
      if(t===bell.t) {
        stops.add(index);
        close(distance(p.sail(t),bell.at),0);
        close(distance(p.enemy(t),bell.target),0);
      } else assert.ok(!reduced);
      last=t;
    }
    assert.deepEqual([...stops],[0,1,2,3]);
    assert.ok(previewTime(7,reduced).done);
  }
  assert.match(describeBell(p,1),/turn left/);
  assert.match(describeBell(p,2),/14 damage/);
  assert.match(describeBell(p,3),/Clear/);
  assert.deepEqual({state:p.state,order:p.order,next:p.next},before);
});

test('the bow faces up, helm directions stay on screen and cards never move the camera',()=>{
  const s=start();
  const choices=[-42,0,42].map(n=>opening([],n));
  for(const [w,h] of [[390,421],[1366,380],[844,181]]) {
    const base=fit(bounds(choices[1]),w,h);
    for(const p of [...choices,opening([pump,port,guns],0)]) assert.deepEqual(fit(bounds(p),w,h),base);
    const x=p=>Math.cos(base.yaw)*p.x+Math.sin(base.yaw)*p.z;
    close(x(s.player),x(choices[1].end));
    assert.ok(x(choices[0].end)<x(s.player));
    assert.ok(x(choices[2].end)>x(s.player));
    const later=opening([pump,port,guns],0).next;
    const nextView=fit(bounds(plot(later,initial(),standard)),w,h);
    close(angle(nextView.yaw-later.player.h),Math.PI/2);
  }
});

test('a breach happens once, bypasses guard and can sink the brig',()=>{
  const p=plot({...start(),hp:7,wake:73},order([patch('guns'),guns,brace]),standard);
  assert.equal(p.breach,true);
  assert.equal(p.next.wake,28);
  assert.equal(p.hurt,0);
  assert.equal(p.taken,9);
  assert.equal(p.next.outcome,'lost');
  const quiet=plot({...start(),wake:99},order([port,iron],-42),standard);
  assert.equal(quiet.breach,false);
  assert.equal(quiet.next.wake,90);
});

test('two volleys share a monotone pass clock, sound once each and hit different targets in time',()=>{
  const p=opening([pump,guns,port,iron],-65,advanced);
  assert.deepEqual(p.shots.map(e=>e.dealt),[17,15]);
  assert.equal(p.next.wake,60);
  const seq=sequence(p);
  for(let i=0;i<4;i++) close(frameAt(p,seq,seq.bells[i]).beat.t,(i+1)/4);
  const tally=[];
  let b=frameAt(p,seq,0).beat;
  for(let n=1;n<=210;n++) {
    const after=frameAt(p,seq,seq.duration*n/210).beat;
    assert.ok(b.t<=after.t);
    tally.push(...sounds(p,b,after).map(s=>s[0]));
    b=after;
  }
  assert.equal(tally.filter(s=>s==='seaGuns').length,2);
  assert.equal(tally.filter(s=>s==='seaBolt').length,1);
  assert.equal(tally.filter(s=>s==='seaBell').length,4);
  assert.equal(b.done,true);
  close(b.t,1);
});

test('the first lethal hit holds the next shot and prevents the return volley',()=>{
  const p=plot({...start(),foe:1},order([pump,guns,port,iron],-65),advanced);
  assert.equal(p.next.outcome,'won');
  assert.equal(p.events[3].cancelled,true);
  assert.equal(p.shots.length,1);
  assert.equal(p.taken,0);
  assert.equal(p.next.wake,69);
  const seq=sequence(p);
  const last=frameAt(p,seq,seq.duration);
  assert.equal(last.beat.sink,1);
  assert.equal(last.beat.done,true);
});

test('an example without a shot banks a card and sails back into range',()=>{
  // This shuffle opens on Hard starboard with no guns. The corsair
  // pulls away, so retaining a Broadside for the third turn matters.
  let state=start({opening:[],seed:82383});
  for(let pass=1;pass<=3;pass++) {
    const plan=example(state,standard);
    const p=plot(state,plan,standard);
    assert.equal(p.reason,'');
    assert.ok(p.shots.every(e=>e.shot.hits));
    if(pass===2) {
      assert.equal(plan.keep,'guns');
      assert.equal(p.next.deck.hand[0],'guns');
      const coast=plot(state,order([],0),standard);
      assert.ok(distance(p.next.player,p.next.enemy)<distance(coast.end,coast.next.enemy));
    }
    if(pass===3) {
      assert.equal(p.shots[0].item.card,'guns');
      assert.ok(distance(p.next.player,p.next.enemy)<distance(state.player,state.enemy));
      assert.ok(p.dealt>0);
    }
    state=p.next;
  }
});

test('both loadouts have a complete replayable duel and unchanged forecasts',()=>{
  for(const rig of [standard,advanced]) {
    let s=start();
    while(!s.outcome && s.round<=10) {
      const plan=example(s,rig);
      assert.deepEqual(plan,example(s,rig));
      const p=plot(s,plan,rig);
      assert.equal(p.reason,'');
      const next=resolve(s,plan,rig);
      assert.deepEqual(next,p.next);
      s=next;
    }
    assert.equal(s.outcome,'won');
    assert.equal(plot(s,initial(),rig),null);
  }
});

test('closely projected bell markers keep their order on a narrow screen',()=>{
  const screen=[{x:150,y:187},{x:160,y:211},{x:183,y:227},{x:216,y:237}];
  const pins=locateBells(screen,390,374);
  assert.deepEqual(pins[3],screen[3]);
  for(let i=1;i<pins.length;i++) {
    assert.ok(pins[i].y>pins[i-1].y);
    assert.ok(Math.hypot(pins[i].x-pins[i-1].x,pins[i].y-pins[i-1].y)>=29.99);
  }
});

test('the planning view includes the full length of a first-bell Full sail',()=>{
  const s=opening([pump,port,guns],0).next;
  const plain=plot(s,initial(),standard);
  const fast=plot(s,order([pick('run')],0),standard);
  assert.ok(fast.length>plain.length);
  assert.deepEqual(bounds(fast),bounds(plain));
  for(const [w,h] of [[320,235],[390,421],[844,179],[1366,380],[1920,571]]) {
    const view=fit(bounds(plain),w,h);
    const {far,tilt,yaw,fov}=view;
    for(const q of [s.player,...fast.events.map(e=>e.at)]) {
      const dx=q.x-view.x,dz=q.z-view.z;
      const z=dz*Math.cos(yaw)-dx*Math.sin(yaw);
      const scale=h/(2*Math.tan(fov*Math.PI/360)*(far-z*Math.cos(tilt)));
      const y=h/2+z*Math.sin(tilt)*scale;
      assert.ok(y>18 && y<h-45,'usable water at '+w+' × '+h);
    }
  }
});

test('a tight turn on a short screen leaves touch targets and the forecast separate',()=>{
  const zone={edge:154,header:57,top:59,bottom:70,start:{x:181,y:112}};
  const pins=locateBells([{x:196,y:126},{x:198,y:118},{x:211,y:85},{x:236,y:73}],320,235,zone);
  const tag=labelSpot(pins,[zone.start,{x:50,y:112}],320,235,68,34,zone);
  assert.ok(tag.x>=0 && tag.x+68<=320);
  assert.ok(tag.y>=zone.header && tag.y+34<=235-zone.bottom);
  for(const [i,a] of pins.entries()) {
    const x=Math.max(tag.x-a.x,0,a.x-tag.x-68);
    const y=Math.max(tag.y-a.y,0,a.y-tag.y-34);
    assert.ok(Math.hypot(x,y)>=(i===3?16:11));
    assert.ok(Math.hypot(a.x-zone.start.x,a.y-zone.start.y)>=23);
    for(const b of pins.slice(i+1)) assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=29);
  }
});
