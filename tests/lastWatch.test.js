import test from 'node:test';
import assert from 'node:assert/strict';
import { lastWatch, lastWatchFits } from '../src/systems/lastWatch.js';
import { causeOf, recoveryPlan, lastWatchPanel } from '../src/ui/lastWatch.js';
import { commission } from '../src/systems/shipyard.js';
import { engageFleet, lanes, incoming } from '../src/systems/naval.js';
import { startAtHarbour } from '../tools/previewReach.js';

const w=startAtHarbour('lost-watch').world;
function wreck() {
  const s=commission(w);
  Object.assign(s,{chains:6,quarry:'abyss',cargo:9,hull:2,wake:72});
  const b=engageFleet(s,'leviathan',182,6,true);
  b.breaker.lane=lanes(b)[0];
  b.targets=lanes(b);
  s.damage[1]=true;
  return s;
}

test('all sources of a killing blow add up after guard, including drag and leaks',()=>{
  const s=wreck();
  for (let guard=0;guard<50;guard++) {
    s.battle.guard=guard;
    const log=lastWatch(w,s,'end');
    const prediction=incoming(s);
    assert.equal(Object.values(log.hits).reduce((a,b)=>a+b),prediction.loss);
    assert.equal(log.hits.flood,1);
    assert.equal(log.hits.drag,prediction.drag);
    if(guard<s.battle.power) assert.equal(log.hits.crest,prediction.wave.hit);
    assert.equal(causeOf(log)[0],prediction.loss+' damage against 2 hull');
  }
});

test('rescue shows actionable leads only on return, keeps a copy for the log and handles breach or withdrawal',()=>{
  const s=wreck();
  const log=s.lastWatch={...lastWatch(w,s,'end'),sank:true};
  s.losses++;
  s.flotsam={cargo:5};
  s.damage.fill(false);
  assert.equal(lastWatchFits(s),true);
  assert.ok(log.damage[1]);
  assert.match(lastWatchPanel(s,true),/Cast off for wreck · 5 cargo/);
  assert.match(lastWatchPanel(s,true),/Planking 1 · 8 silver/);
  s.bank=0;
  assert.match(lastWatchPanel(s,true),/data-tale="0"/);
  s.trip++;
  assert.equal(lastWatchPanel(s,true),'');
  assert.match(lastWatchPanel(s),/Leviathan/);
  assert.doesNotMatch(lastWatchPanel(s),/data-wreck/);
  assert.equal(causeOf(lastWatch(w,s,'flee'))[0],'Broke contact');
  assert.match(causeOf(lastWatch(w,s,'guns'))[0],/Undertow/);
  s.battle.breach=true;
  s.ranks.felt=2;
  assert.equal(recoveryPlan(s,lastWatch(w,s,'cut'))[0].tab,'stations');
  assert.match(causeOf(lastWatch(w,s,'cut'))[0],/Breach/);
});

test('malformed reports cannot name a fake enemy, hide damage or claim future rescues',()=>{
  const s=wreck();
  const log={...lastWatch(w,s,'end'),sank:true};
  s.losses++;
  assert.ok(lastWatchFits(s));
  for(const bad of [{hits:null},{hits:{...log.hits,fire:-1}},{cause:'withdraw'},{phase:4},
    {hull:2000},{rescue:2},{sank:1},{enemy:{...log.enemy,kind:'toString'}},{enemy:{...log.enemy,type:'boss'}}]) {
    s.lastWatch={...log,...bad};
    assert.equal(lastWatchFits(s),false,JSON.stringify(bad));
  }
});
