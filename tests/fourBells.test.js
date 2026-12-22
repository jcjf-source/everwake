import test from 'node:test';
import assert from 'node:assert/strict';
import { plot, resolve, start, suggest } from '../tools/browser/mockups/four-bells/battle.js';
import { aboard, blank, fittings, initial, nextOpen, pick, place, put, swap } from '../tools/browser/mockups/four-bells/cards.js';
import { OPENING, STARTER, SPOILS, deal, endTurn, inHand, recruit, trade, unplayed } from '../tools/browser/mockups/four-bells/deck.js';
import { example } from '../tools/browser/mockups/four-bells/example.js';
import { frameAt, sequence, sounds } from '../tools/browser/mockups/four-bells/playback.js';
import { labelSpot, landing } from '../tools/browser/mockups/four-bells/courseGuide.js';
import { describeBell, previewTime } from '../tools/browser/mockups/four-bells/rehearsal.js';
import { bounds, fit } from '../tools/browser/mockups/four-bells/water.js';
import { locateBells, tip } from '../tools/browser/mockups/four-bells/hud.js';
import { angle, distance } from '../tools/browser/mockups/sea-duel/courses.js';

const standard=fittings(),advanced=fittings(true);
const pump=pick('pump'),port=pick('port'),charge=pick('charge');
const guns=pick('guns'),iron=aboard('iron'),brace=pick('brace');
const left=aboard('left'),right=aboard('right'),patch=aboard('patch');
const order=items=>({keep:null,slots:blank().map((_,i)=>items[i]??null)});
const opening=(items,rig=standard)=>plot(start(),order(items),rig);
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
  assert.equal(plot(s,{...initial(),course:1},standard),null);
  assert.equal(opening([{id:'iron'}]),null);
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
    const p=plot(s,order([patch,pick(s.deck.hand[0])]),standard);
    assert.equal(p.reason,'');
    assert.equal(p.events[1].id,prize);
    assert.equal(p.used,prize==='ghost'?1:2);
  }
  assert.equal(STARTER.length,12);
});

test('one enemy forecast supports loud and quiet openings through cards alone',()=>{
  const loud=opening([pump,port,guns]);
  const quiet=opening([left,charge,iron,brace]);
  const exposed=opening([left,charge,iron,pump]);
  for(const p of [loud,quiet,exposed]) {
    assert.equal(p.reason,'');
    assert.deepEqual(p.incoming,loud.incoming);
    assert.deepEqual(p.enemy(.5),loud.enemy(.5));
    assert.deepEqual(resolve(p.state,p.order,p.rig),p.next);
    assert.equal(p.used,4);
  }
  assert.deepEqual([loud.dealt,loud.taken,loud.next.wake,loud.next.faults],[17,0,69,[]]);
  assert.deepEqual([quiet.dealt,quiet.taken,quiet.next.wake,quiet.next.faults],[14,0,33,['guns']]);
  assert.deepEqual([exposed.dealt,exposed.taken,exposed.next.faults],[14,6,[]]);
  assert.deepEqual(loud.events.map(e=>e.crew),['A','B','CD','']);
  assert.equal(loud.shots[0].shot.rake,true);
  assert.equal(loud.shots[0].before,3);
  assert.equal(loud.shots[0].shot.arc.label,'Port');
  assert.equal(quiet.shots[0].shot.arc.label,'Bow');
});

test('the firing instant, earlier repairs and the four-sailor limit are binding',()=>{
  const tooMany=order([pump,port,guns,brace]);
  const s=start();
  const copy=structuredClone(s);
  assert.match(plot(s,tooMany,standard).reason,/crew/);
  assert.equal(resolve(s,tooMany,standard),null);
  assert.equal(resolve(s,order([guns,pump]),standard),null);
  assert.match(opening([guns,pump]).reason,/Flooded/);
  assert.equal(opening([patch,guns]).reason,'');
  assert.match(opening([pump,patch]).reason,/repaired/);
  const p=plot(s,tooMany,{...standard,drill:true});
  assert.deepEqual(p.events.map(e=>e.crew),['A','B','C','D']);
  assert.deepEqual([p.dealt,p.taken,p.heal],[20,0,2]);
  assert.deepEqual(resolve(s,tooMany,p.rig),p.next);
  assert.deepEqual(s,copy);
  const hit=opening([pump,guns,port]).next;
  assert.match(plot(hit,order([right,patch]),standard).reason,/Jammed/);
  assert.equal(plot(hit,initial(),standard).turn,0);
  assert.equal(plot(hit,order([patch,right]),standard).turn,90);
});

test('the four card paths carry both headings into the next pass',()=>{
  const p=opening([pump,port,guns]);
  for(const course of [p.sail,p.enemy]) {
    for(const t of [.25,.5,.75]) {
      assert.ok(distance(course(t-1e-8),course(t+1e-8))<.00001);
      close(angle(course(t-1e-8).h-course(t+1e-8).h),0);
    }
  }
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
  const timely=opening([pump,port,guns]);
  const late=opening([pump,guns,port]);
  assert.equal(drift.turn,0);
  assert.equal(drift.taken,9);
  close(distance(drift.sail(.25),timely.sail(.25)),0);
  close(distance(drift.sail(.5),late.sail(.5)),0);
  assert.equal(timely.turn,-54);
  assert.equal(late.turn,-54);
  assert.deepEqual([timely.dealt,timely.taken],[17,0]);
  assert.deepEqual([late.dealt,late.taken],[0,9]);
  assert.match(tip(late),/fire before you turn/);
  assert.deepEqual(example(s,standard),timely.order);
  const next=plot(timely.next,initial(),standard);
  close(next.end.h,timely.end.h);
  close(next.sail(0).h,timely.end.h);
});

test('the finish badge distinguishes dodging, guard, bow fire, breaches and impossible orders',()=>{
  assert.deepEqual(landing(opening([pump,port,guns])),{tone:'clear',label:'Clear'});
  assert.equal(landing(opening([left])).label,'Bow −6');
  assert.equal(landing(opening([pump,guns,port])).label,'Salvo −9');
  assert.equal(landing(opening([brace])).label,'Blocked');
  const breach=plot({...start(),wake:90},order([pump,port,guns]),standard);
  assert.equal(landing(breach).label,'−9 hull');
  assert.equal(landing(opening([guns])).label,'Revise');
});

test('preview reaches the actual four positions, holds the finish and leaves the battle untouched',()=>{
  const p=opening([pump,port,guns]);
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
  assert.match(describeBell(p,2),/17 damage/);
  assert.match(describeBell(p,3),/Clear/);
  assert.deepEqual({state:p.state,order:p.order,next:p.next},before);
});

test('the bow faces up, helm directions stay on screen and cards never move the camera',()=>{
  const s=start();
  const choices=[opening([left]),opening([]),opening([right])];
  for(const [w,h] of [[390,421],[1366,380],[844,181]]) {
    const base=fit(bounds(choices[1]),w,h);
    for(const p of [...choices,opening([pump,port,guns])]) assert.deepEqual(fit(bounds(p),w,h),base);
    const x=p=>Math.cos(base.yaw)*p.x+Math.sin(base.yaw)*p.z;
    close(x(s.player),x(choices[1].end));
    assert.ok(x(choices[0].end)<x(s.player));
    assert.ok(x(choices[2].end)>x(s.player));
    const later=opening([pump,port,guns]).next;
    const nextView=fit(bounds(plot(later,initial(),standard)),w,h);
    close(angle(nextView.yaw-later.player.h),Math.PI/2);
  }
});

test('a breach happens once, bypasses guard and can sink the brig',()=>{
  const p=plot({...start(),hp:7,wake:73},order([patch,guns,brace]),standard);
  assert.equal(p.breach,true);
  assert.equal(p.next.wake,28);
  assert.equal(p.hurt,0);
  assert.equal(p.taken,9);
  assert.equal(p.next.outcome,'lost');
  const quiet=plot({...start(),wake:99},order([left,iron]),standard);
  assert.equal(quiet.breach,false);
  assert.equal(quiet.next.wake,90);
});

test('two volleys share a monotone pass clock, sound once each and hit different targets in time',()=>{
  const p=opening([pump,left,iron,guns],advanced);
  assert.deepEqual(p.shots.map(e=>e.dealt),[13,17]);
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
  const p=plot({...start(),foe:1},order([pump,left,iron,guns]),advanced);
  assert.equal(p.next.outcome,'won');
  assert.equal(p.events[3].cancelled,true);
  assert.equal(p.shots.length,1);
  assert.equal(p.taken,0);
  assert.equal(p.next.wake,33);
  const seq=sequence(p);
  const last=frameAt(p,seq,seq.duration);
  assert.equal(last.beat.sink,1);
  assert.equal(last.beat.done,true);
});

test('all four ship cards can be used once per pass and cost crew without consuming the draw',()=>{
  const s=start({opening:['charge','brace','mend','screen','pump']});
  assert.deepEqual(initial(),{slots:blank(),keep:null});
  for(const item of [left,right,iron,patch]) {
    assert.equal(plot(s,order([item,item]),standard),null);
    assert.equal(plot(s,{...order([]),keep:item.id},standard),null);
    assert.equal(trade(s.deck,initial(),item.id),null);
    assert.equal(plot(s,order([{...item,card:'charge'}]),standard),null);
    assert.equal(plot(s,order([{...item,id:'guns'}]),standard),null);
    assert.equal(plot(s,order([item]),standard).used,1);
  }
  const p=plot(s,order([patch,left,iron,right]),standard);
  assert.equal(p.reason,'');
  assert.equal(p.turn,0);
  assert.equal(p.used,4);
  assert.deepEqual(p.events.map(e=>e.crew),['A','B','C','D']);
  assert.deepEqual(p.next.deck.discard,s.deck.hand);
  assert.equal(plot(p.next,order([patch]),standard),null);
  assert.equal(plot(p.next,order([right,iron,left]),standard).reason,'');
});

test('tapping a weapon finds the first open hit and a deliberate drop can pick another bell',()=>{
  const s=opening([pump,port,guns]).next;
  const p=plot(s,order([left]),standard);
  const before=structuredClone({order:p.order,deck:s.deck});
  const tap=suggest(p,iron);
  assert.equal(tap.index,3);
  assert.equal(tap.focus,1);
  assert.equal(tap.trial.dealt,5);
  assert.deepEqual(tap.trial.next,resolve(s,tap.order,standard));
  assert.equal(suggest(p,iron,1).trial.dealt,0);
  assert.deepEqual({order:p.order,deck:s.deck},before);
  const rush=suggest({...tap.trial,focus:tap.focus},pick('run'));
  assert.equal(rush.index,1);
  assert.equal(rush.trial.guard,6);
  assert.equal(rush.trial.dealt,5);
  assert.deepEqual([tap.trial.taken,rush.trial.taken],[6,0]);
  const full=opening([left,charge,iron,brace]);
  assert.equal(suggest(full,right),null);
  assert.equal(suggest(full,right,3).order.slots[3],right);
});

test('a repair before the manoeuvre is sufficient after a hit even with a hand of guns',()=>{
  const s={...start({opening:['guns','guns:2','snap','charge','brace']}),faults:['bow','helm','guns']};
  const p=plot(s,order([patch,left,brace]),standard);
  assert.equal(p.reason,'');
  assert.deepEqual(p.events[0].fixed,['helm']);
  assert.deepEqual(p.next.faults,['guns','bow']);
  assert.equal(p.turn,-90);
  assert.equal(plot(s,order([left,patch]),standard).turn,0);
  assert.match(plot(s,order([patch,iron]),standard).reason,/Snared/);
});

test('speed, guard and turn refits all respond to the actual bell order',()=>{
  const s=start({opening:['run','slip']});
  const pass=(slots,kit=standard)=>plot(s,order(slots),kit);
  const fast=pass([pick('run')]);
  const late=pass([null,null,null,pick('run')]);
  const slow=pass([pick('slip')]);
  assert.deepEqual(fast.events.map(e=>e.guard),[2,4,6,8]);
  assert.deepEqual(late.events.map(e=>e.guard),[0,0,0,2]);
  assert.ok(fast.length>late.length && late.length>pass([]).length && slow.length<pass([]).length);
  assert.equal(slow.next.wake,27);
  assert.equal(pass([left]).taken,6);
  assert.equal(pass([left],advanced).taken,3);
  const shot=suggest(opening([pump,left]),guns);
  assert.equal(shot.index,3);
  assert.equal(shot.trial.dealt,14);
  assert.equal(shot.trial.taken,6);
});

test('an example with no available shot can hold a card and close the distance',()=>{
  let state=start({opening:[],seed:2});
  for(let round=1;round<=4;round++) {
    const plan=example(state,standard);
    const p=plot(state,plan,standard);
    assert.equal(p.reason,'');
    assert.ok(p.shots.every(e=>e.shot.hits));
    if(round===4) {
      assert.equal(p.dealt,0);
      assert.equal(plan.keep,'port');
      assert.equal(p.next.deck.hand[0],plan.keep);
      const coast=plot(state,initial(),standard);
      assert.ok(distance(p.end,p.next.enemy)<distance(coast.end,coast.next.enemy));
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
  const s=opening([pump,port,guns]).next;
  const plain=plot(s,initial(),standard);
  const fast=plot(s,order([pick('run')]),standard);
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

test('the view includes a Tack, Hook and Full sail that double back past the stern',()=>{
  const s=start({opening:['run','port','star']});
  const wide=plot(s,order([left,port,pick('run')]),standard);
  const box=bounds(wide);
  const astern=(wide.end.x-s.player.x)*Math.cos(s.player.h)+(wide.end.z-s.player.z)*Math.sin(s.player.h);
  assert.ok(astern < -80);
  assert.deepEqual(box,bounds(plot(s,initial(),standard)));
  for(const [w,h] of [[320,210],[844,179],[1366,378]]) {
    const view=fit(box,w,h);
    const z=(wide.end.z-view.z)*Math.cos(view.yaw)-(wide.end.x-view.x)*Math.sin(view.yaw);
    const scale=h/(2*Math.tan(view.fov*Math.PI/360)*(view.far-z*Math.cos(view.tilt)));
    const y=h/2+z*Math.sin(view.tilt)*scale;
    assert.ok(y<h-45,'clear of the order rail at '+w+' × '+h);
  }
});

test('simple taps can win with either opening, without setting a bearing or choosing a bell',()=>{
  const lines=[
    [[pump,port,guns],[left,iron,pick('run')],[pick('screen'),guns,right],[iron,pick('slip'),pump]],
    [[left,charge,iron,brace],[patch,pick('guns:2'),left],[pick('screen'),pick('snap'),right,pick('mend')],[pick('slip'),iron]],
  ];
  for(const passes of lines) {
    let s=start();
    for(const cards of passes) {
      let p=plot(s,initial(),standard);
      for(const item of cards) {
        const choice=suggest(p,item);
        assert.ok(choice);
        assert.equal(choice.trial.reason,'');
        p={...choice.trial,focus:choice.focus};
      }
      assert.ok(p.dealt>0);
      assert.ok(p.shots.every(e=>e.shot.hits));
      s=resolve(s,p.order,standard);
      assert.deepEqual(s,p.next);
    }
    assert.equal(s.outcome,'won');
  }
});
