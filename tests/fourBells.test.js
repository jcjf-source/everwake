import test from 'node:test';
import assert from 'node:assert/strict';
import { plot, resolve, start } from '../tools/browser/mockups/four-bells/battle.js';
import { blank, fittings, hand, initial, patch, pick, put, swap } from '../tools/browser/mockups/four-bells/cards.js';
import { example } from '../tools/browser/mockups/four-bells/example.js';
import { frameAt, sequence, sounds } from '../tools/browser/mockups/four-bells/playback.js';
import { locateBells } from '../tools/browser/mockups/four-bells/hud.js';
import { steerTo } from '../tools/browser/mockups/four-bells/navigation.js';
import { angle, distance } from '../tools/browser/mockups/sea-duel/courses.js';

const standard=fittings(),advanced=fittings(true);
const pump=pick('bilge',0),port=pick('powder',1),charge=pick('powder',0);
const guns=pick('broad',0),iron=pick('whaler',0),brace=pick('bulwark',0);
const order=(items,course=-24)=>({course,slots:blank().map((_,i)=>items[i]??null)});
const opening=(items,course,rig=standard)=>plot(start(),order(items,course),rig);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' differs from '+b);

test('one use per card, one deal per turn, no lost orders when two packs share a hand',()=>{
  const support=[];
  for(let i=1;i<=100;i++) {
    const cards=hand(i);
    assert.equal(new Set(cards).size,5);
    assert.deepEqual(cards.slice(2,4),['broad','whaler']);
    support.push(cards[0],cards[1],cards[4]);
  }
  for(let i=0;i<support.length;i+=10) assert.equal(new Set(support.slice(i,i+10)).size,10);
  assert.equal(opening([port,charge]),null);
  assert.equal(opening([pick('watch',0)]),null);
  assert.equal(opening([],43),null);
  assert.equal(opening([{card:'broad',id:'iron'}]),null);
  const a=order([pump,port,guns]);
  assert.deepEqual(put(a,3,charge).slots,[pump,null,guns,charge]);
  assert.deepEqual(swap(a,0,1).slots,[port,pump,guns,null]);
  assert.deepEqual(a.slots,[pump,port,guns,null]);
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
  const later=pick('lantern',1);
  assert.match(plot(hit,order([later,patch('helm')]),standard).reason,/Jammed/);
  assert.equal(plot(hit,order([],-42),standard).turn,-15);
  assert.equal(plot(hit,order([patch('helm'),later],-32),standard).turn,-86);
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
  const next=plot(p.next,initial(2),standard);
  for(const name of ['sail','enemy']) {
    close(distance(p[name](1),next[name](0)),0);
    close(p[name](1).h,next[name](0).h);
  }
  assert.ok(opening([pick('bilge',1)]).length>opening([null,null,pick('bilge',1)]).length);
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
