import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, closestWindow, orders, plot, resolve, windows } from '../tools/browser/mockups/sea-duel/duel.js';
import { angle, CROSS, DEG, distance, helm, makeCourse, MODES, RADII, SAILS, turnTowards } from '../tools/browser/mockups/sea-duel/courses.js';
import { alternatives, framing, lens, survey } from '../tools/browser/mockups/sea-duel/layout.js';
import { message, pass, roll, shotPath } from '../tools/browser/mockups/sea-duel/pass.js';
import { cues } from '../tools/browser/mockups/sea-duel/sound.js';

const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,a+' differs from '+b);
const round=(mode,patch={})=>plot(begin(mode),{...orders(mode),...patch});

test('all three studies open on the same moving adversary',()=>{
  const a=round('rings');
  for(const mode of MODES) {
    const p=round(mode);
    assert.deepEqual(p.state.player,a.state.player);
    assert.deepEqual(p.state.enemy,a.state.enemy);
    assert.deepEqual(p.incoming.at,a.incoming.at);
    assert.equal(p.danger,true);
    assert.equal(p.taken,9);
    assert.ok(distance(p.sail(0),p.sail(1))>100);
    assert.ok(distance(p.enemy(0),p.enemy(1))>100);
  }
});

test('taking the inside gains angle and has a quiet mid-turn shot',()=>{
  const courses=RADII.map((r,course)=>round('rings',{course,weapon:'iron',fire:60}));
  for(const [i,p] of courses.entries()) {
    near(Math.hypot(p.end.x,p.end.z),RADII[i]);
    near(angle(p.end.h-Math.atan2(p.end.z,p.end.x)+Math.PI/2),0);
  }
  assert.ok(courses[0].end.h<courses[1].end.h && courses[1].end.h<courses[2].end.h);
  assert.equal(courses[0].dealt,8);
  assert.equal(courses[0].taken,0);
  assert.equal(courses[0].next.wake,33);
  assert.deepEqual(windows(courses[0],'iron'),[{from:49,to:72,damage:8}]);
  assert.equal(closestWindow(courses[0],'iron',84),72);
  assert.equal(round('rings',{course:0,weapon:'iron',fire:85}).dealt,0);
  assert.deepEqual(courses[0].incoming,courses[2].incoming);
});

test('rudder drag is the inverse of a continuous arc and reefing changes distance',()=>{
  const {player}=begin('helm');
  for(const n of [-117,-89,-1,0,1,58,117]) {
    for(const run of SAILS) {
      const path=helm(player,n,run);
      assert.deepEqual(path(0),player);
      assert.equal(turnTowards(player,path(1)),n);
      near(angle(path(1).h-player.h),n*DEG);
      const arcLength=Array.from({length:200},(_,i)=>distance(path(i/200),path((i+1)/200))).reduce((a,b)=>a+b);
      near(arcLength,run,.002);
    }
  }
});

test('the current takes the same tangent through each gate and crest shot must follow the crossing',()=>{
  for(const course of [0,1,2]){
    const p=round('gates',{course});
    const from=p.sail(CROSS-1e-8),to=p.sail(CROSS+1e-8);
    near(distance(from,to),0,.00001);
    near(angle(to.h-from.h),0);
    near(angle(makeCourse('gates',p.next.player,orders('gates'))(0).h-p.end.h),0);
  }
  assert.equal(round('gates',{course:0,weapon:'iron'}).next.wake,13);
  assert.equal(round('gates',{course:1,fire:45}).dealt,9);
  assert.equal(round('gates',{course:1,fire:46}).dealt,13);
  assert.equal(round('gates',{course:2}).guard,6);
});

test('forecasting is free. A shot in the red strip can still finish clear',()=>{
  for(const mode of MODES) {
    const state=begin(mode),before=structuredClone(state);
    for(const weapon of ['guns','iron','brace']) {
      for(const fire of [15,36,50,70,95]) {
        const order={...orders(mode),weapon,fire};
        const p=plot(state,order);
        const hit=windows(p,weapon).some(w=>w.from<=fire && fire<=w.to);
        assert.equal(hit,p.shot.hits);
        assert.deepEqual(resolve(state,order),p.next);
        assert.deepEqual(state,before);
      }
    }
    for(const patch of [{course:NaN},{fire:96},{fire:.5},{sail:5},{weapon:'mast'}]) {
      assert.equal(resolve(state,{...orders(mode),...patch}),null);
    }
  }
});

test('brace, a noisy breach and stopping a return volley use the previewed values',()=>{
  const s=begin('rings'),o=orders('rings');
  const braced=plot({...s,hp:30},{...o,weapon:'brace'});
  assert.equal(braced.next.hp,33);
  assert.equal(braced.next.wake,23);
  const loud=plot({...s,wake:75},o);
  assert.equal(loud.taken,18);
  assert.equal(loud.next.wake,28);
  const kill=plot({...s,foe:9},o);
  assert.equal(kill.next.outcome,'won');
  assert.equal(kill.blast,0);
  assert.equal(resolve(kill.next,o),null);
});

test('refuse collisions and a gate that would leave no room to turn next round',()=>{
  for(const [mode,line,key] of [['rings',[1,1,0,0,0,0,0],'collision'],['gates',[0,0,1,0,2,1,1],'trapped']]) {
    const o={...orders(mode),weapon:'brace'};
    const s=line.reduce((s,course)=>resolve(s,{...o,course}),begin(mode));
    const bad=plot(s,{...o,course:0});
    assert.ok(bad[key]);
    assert.equal(resolve(s,bad.order),null);
    assert.ok(resolve(s,{...o,course:1}));
  }
});

test('the whole opening plot fits above the helm at desktop, portrait and landscape sizes',()=>{
  for(const mode of MODES) {
    const p=round(mode);
    const box=framing(p);
    for(const [w,h] of [[1440,662],[1280,528],[844,276],[390,617],[320,402]]) {
      const pose=survey(box,w,h);
      const {tilt,fov,far}=pose;
      const f=h/(2*Math.tan(fov*DEG/2));
      for(const {end} of alternatives(p)) {
        const d=end.z-pose.z;
        const scale=f/(far-d*Math.cos(tilt));
        const x=w/2+(end.x-pose.x)*scale;
        const y=h/2+d*Math.sin(tilt)*scale;
        assert.ok(x>17 && x<w-17,mode+' x='+x+' at '+w);
        assert.ok(y>25 && y<h-36,mode+' y='+y+' at '+w);
      }
    }
  }
});

test('both ships share the selected firing instant even for a very early or late shot',()=>{
  for(const mode of MODES) {
    for(const fire of [15,50,95]) {
      const p=round(mode,{fire});
      const b=pass(p,0);
      let t=0;
      for(let j=0;j<=160;j++) {
        const step=pass(p,b.length*j/160);
        assert.ok(step.t>=t && step.t<=1);
        if(step.salvo>=0) assert.equal(step.t,1);
        t=step.t;
      }
      const trigger=pass(p,-b.shot);
      near(trigger.t,fire/100);
      assert.equal(trigger.fired,true);
      assert.equal(trigger.landed,false);
      near(distance(p.shot.at,p.sail(trigger.t)),0);
      near(distance(p.shot.target,p.enemy(trigger.t)),0);
      near(p.shot.at.h,p.sail(trigger.t).h);
      near(p.shot.target.h,p.enemy(trigger.t).h);
      const impact=pass(p,-b.impact+.01);
      assert.ok(impact.landed && !impact.struck);
      assert.equal(pass(p,b.length).done,true);
      assert.equal(pass(p,b.length).struck,true);
    }
  }
});

test('ordnance travels to the predicted impact or splashes into the abandoned band',()=>{
  const p=round('rings');
  assert.deepEqual(shotPath(p,false).target,p.shot.target);
  assert.deepEqual(shotPath(p,true).target,p.end);
  const safe=round('rings',{course:0,weapon:'iron',fire:60});
  const hit=shotPath(safe,false);
  assert.ok(hit.iron && hit.hit);
  const miss=shotPath(safe,true);
  const {at,near:inner,far:outer}=safe.incoming;
  assert.ok(!miss.hit && distance(miss.target,safe.end)>20);
  near(distance(miss.target,at),(inner+outer)/2);
  const end=pass(safe,pass(safe,0).length);
  assert.equal(message(safe,end),'Clear of the salvo');
  assert.equal(roll(safe,end,false).hit,0);
  assert.equal(shotPath(round('rings',{weapon:'brace'}),true).guarded,true);
});

test('a fatal late broadside or breach only sinks its victim after the impact',()=>{
  const start=begin('rings');
  const p=plot({...start,foe:2},{...orders('rings'),fire:95});
  assert.equal(pass(p,0).sink,0);
  const impact=pass(p,-pass(p,0).impact+.05);
  assert.ok(roll(p,impact,true).hit>0);
  assert.equal(pass(p,pass(p,0).length).sink,1);
  const loud=plot({...start,wake:95,hp:8},{...orders('rings'),course:2});
  assert.ok(loud.breach && !loud.blast);
  const first=pass(loud,0);
  assert.equal(pass(loud,-first.strike).founder,0);
  assert.equal(pass(loud,first.length).founder,1);
});

test('quiet shot, gate, dodged salvo and breach each sound once, independent of frame rate',()=>{
  function sequence(p,dt) {
    const result=[];
    let b=pass(p,0);
    while(!b.done) {
      const n=pass(p,b.elapsed+dt);
      for(const [name] of cues(p,b,n)) result.push(name);
      b=n;
    }
    return result;
  }
  for(const dt of [1/60,.14]) {
    const quiet=round('rings',{course:0,weapon:'iron',fire:60});
    assert.deepEqual(sequence(quiet,dt),['seaBolt','seaWood','seaGuns','seaCrest']);
    assert.deepEqual(sequence(round('gates'),dt),['seaBell','seaGuns','seaWood','seaGuns','seaWood']);
    const kill=plot({...begin('rings'),foe:4,wake:81},orders('rings'));
    assert.deepEqual(sequence(kill,dt),['seaGuns','seaWood','seaBelow']);
    const brace=round('rings',{weapon:'brace'});
    assert.deepEqual(sequence(brace,dt),['seaGuns','seaWood']);
  }
});

test('a full circle carries the brig through a close stern rake and a quiet finish',()=>{
  let state=begin('helm');
  const start=state.player;
  for(const [course,weapon,sail,fire,dealt] of [
    [-91,'guns',1,50,9],[-117,'iron',2,85,10],[-90,'guns',2,70,16],[-117,'iron',1,50,8],
  ]) {
    const order={course,weapon,sail,fire};
    const p=plot(state,order);
    assert.deepEqual(p.sail(0),state.player);
    for(const [w,h] of [[1440,662],[1100,482],[844,276],[320,407]]) {
      const high=survey(framing(p),w,h);
      let last;
      for(let i=0;i<=50;i++) {
        const t=i/50,ship=p.sail(t),foe=p.enemy(t),moving=Math.sin(Math.PI*t);
        const top=lens(w/h,high,ship,foe,0,moving);
        for(const [at,rise] of [[ship,49],[foe,43]]) {
          const y=top.y-rise,z=top.z-at.z;
          const altitude=Math.atan2(y,z)-top.tilt;
          const pixel=h*.5*(1+Math.tan(altitude)/Math.tan(top.fov*DEG*.5));
          assert.ok(pixel>20 && pixel<h-20,'mast outside the plot on turn '+state.round);
        }
        const half=lens(w/h,high,ship,foe,.5,moving,last?.astern);
        if(last) assert.ok(Math.abs(half.angle-last.angle)<.2,'camera jumped at the west bearing');
        last=half;
      }
    }
    assert.equal(p.dealt,dealt);
    assert.equal(p.taken,0);
    if(state.round===3) {
      assert.ok(p.shot.rake && p.shot.range<142);
      assert.equal(plot(state,{...order,fire:67}).dealt,0);
    }
    state=resolve(state,order);
  }
  near((start.h-state.player.h)/DEG,415);
  assert.ok(distance(start,state.player)<35);
  assert.equal(state.outcome,'won');
  assert.equal(state.wake,78);
});
