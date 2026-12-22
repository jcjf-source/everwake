import test from 'node:test';
import assert from 'node:assert/strict';
import { activeTime, createVoyageClock, playtimeFits } from '../src/systems/voyageTime.js';
import { timeLog } from '../src/ui/seaLog.js';

const skiff=()=>({season:0, trip:1, shore:'harbour', sites:[], miles:0, chains:0, finished:false});

test('time belongs to the previous activity, including the final action of a fight',()=>{
  const s=skiff(), clock=createVoyageClock();
  clock.turn(s,1000);
  s.shore=null;
  clock.turn(s,2000);
  s.battle={};
  clock.turn(s,5000);
  s.battle=null;
  clock.turn(s,13000);
  s.dive={};
  clock.turn(s,14000);
  s.dive=null;
  s.shore='gulls';
  clock.turn(s,19000);
  s.raid='gulls.3';
  clock.turn(s,20000);
  s.raid=null;
  s.sites.push('gulls.3');
  clock.turn(s,30000);
  assert.deepEqual(s.playtime,{sailing:4000,naval:8000,ashore:2000,land:10000,diving:5000,
    partial:false,splits:[29000,null,null,null,null,null,null,null]});
  for (let i=1;i<=6;i++) {
    s.chains=i;
    clock.turn(s,30000+i*1000);
  }
  s.finished=true;
  clock.turn(s,38000);
  clock.turn(s,40000);
  assert.deepEqual(s.playtime.splits,[29000,30000,31000,32000,33000,34000,35000,37000]);
  assert.ok(playtimeFits(s));
  assert.match(timeLog(s),/Leviathan · 0m 37s/);
  assert.match(timeLog(s),/Active time · 0m 39s/);
});

test('gaps, hidden tabs and other campaigns cannot add hours to a voyage',()=>{
  const s=skiff(), clock=createVoyageClock();
  clock.turn(s,0);
  clock.turn(s,120000);
  clock.turn(s,240001);
  clock.begin(null,250000);
  clock.turn(null,260000);
  clock.begin(s,300000);
  clock.turn(s,302000);
  assert.equal(activeTime(s.playtime),122000);
  const other={...skiff(),miles:1,trip:2};
  clock.turn(other,303000);
  assert.equal(activeTime(other.playtime),0);
  assert.ok(other.playtime.partial);
  assert.ok(other.playtime.splits.every(v=>v===null));
  const resumed=structuredClone(s);
  clock.begin(resumed,0);
  clock.turn(resumed,3000);
  assert.equal(activeTime(resumed.playtime),125000);
  resumed.playtime.sailing=12*3600000;
  assert.match(timeLog(resumed),/Active time · 12h 2m 5s/);
});

test('a new tide keeps distance sailed and starts a full timing record',()=>{
  const s={...skiff(),trip:50,miles:9983,chains:6,finished:true};
  const clock=createVoyageClock();
  clock.turn(s,0);
  assert.ok(s.playtime.partial);
  Object.assign(s,skiff(),{miles:s.miles,season:1});
  delete s.playtime;
  clock.turn(s,1000);
  assert.equal(activeTime(s.playtime),0);
  assert.equal(s.playtime.partial,false);
});

test('time is optional on old saves and milestones must be earned, ordered and in range',()=>{
  const s=skiff();
  assert.ok(playtimeFits(s));
  assert.equal(timeLog(s),'');
  createVoyageClock().turn(s,0);
  const t=s.playtime;
  for (const bad of [null,[],{...t,naval:-1},{...t,land:1.5},{...t,splits:[]},
    {...t,splits:t.splits.with(0,0)}, {...t,splits:t.splits.with(2,0)},
    {...t,splits:t.splits.with(7,0)}]) {
    assert.equal(playtimeFits({...s,playtime:bad}),false);
  }
  s.sites.push('gulls.3');
  s.chains=1;
  t.splits[0]=2;
  assert.equal(playtimeFits(s),false);
  t.naval=100;
  t.splits[1]=1;
  assert.equal(playtimeFits(s),false);
  t.splits[1]=10;
  assert.ok(playtimeFits(s));
});
