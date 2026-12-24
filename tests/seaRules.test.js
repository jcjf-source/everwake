import test from 'node:test';
import assert from 'node:assert/strict';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { serializeGame } from '../src/systems/persistence.js';
import { crewOf } from '../src/data/shipyard.js';
import { REGIONS, SEAS } from '../src/data/archipelago.js';
import { SEA_RULES, ECHO, TOLL } from '../src/data/seaRules.js';
import { engageFleet, orders, issue, incoming, fittingPreview, helmPreview, maxNoise, minNoise } from '../src/systems/naval.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { lastWatch } from '../src/systems/lastWatch.js';
import { causeOf } from '../src/ui/lastWatch.js';
import { arrivalAdvice, regionalSignal, seaBrief } from '../src/ui/seaRules.js';
import { cardForecast } from '../src/ui/fittingHand.js';
import { mooring, nextLeg } from '../src/world/seaChart.js';
import { weatherStep } from '../src/world/seaWeather.js';
import { waterAt } from '../src/world/seaRegions.js';
import { plan } from '../src/ui/sailing.js';

const {world:w,shipyard,shore,resume}=launchFixture('local-waters');
const option=(s,id)=>orders(s).find(o=>o.id===id);
const reload=g=>resume(serializeGame(g));
function watch(sea,options={}) {
  const g=shipyard(6);
  issueOrder(g,'hull.6');
  issueOrder(g,'cast');
  const s=g.ship;
  const mark=w.chart.marks.find(m=>m.type==='hunt' && m.sea===sea);
  const at={...mark.at};
  Object.assign(s,{at,quarry:mark.id,...options});
  g.player.position=at;
  g.memory.observe(at,g.memory.sight);
  const b=engageFleet(s,mark.kind,102,sea,false,sea);
  // Lock the same alignment for damage and order comparisons.
  Object.assign(b,{weak:4,enemy:3});
  return g;
}

test('region follows a real patrol, guardian or older sea revisited during a later tide',()=>{
  assert.equal(SEA_RULES.length,SEAS.length);
  assert.equal(crewOf({}),4);
  for(const [sea,rule] of SEA_RULES.entries()) {
    const g=shipyard(6),s=g.ship;
    s.season=1;
    issueOrder(g,'cast');
    const mark=w.chart.marks.find(m=>m.type==='hunt' && m.sea===sea);
    g.player.position=s.at=mark.at;
    g.memory.observe(mark.at,g.memory.sight);
    issueOrder(g,'mark.'+mark.id);
    assert.equal(s.battle.rank,sea+2);
    assert.equal(s.battle.sea,sea);
    assert.ok(seaBrief(sea).includes(rule.name));
    assert.ok(regionalSignal(s,incoming(s)).includes(rule.name));
    assert.deepEqual(reload(g).ship.battle,s.battle);
    s.battle.sea=(sea+1)%6;
    assert.equal(fleetFits(s,w,s.at),false);
    const fort=shore(sea,3,0),v=fort.ship;
    v.sites.push(v.shore+'.3');
    fort.player.position=w.islands.find(p=>p.id===v.shore).landing.land;
    fort.memory.observe(fort.player.position,fort.memory.sight);
    issueOrder(fort,'boss');
    assert.equal(reload(fort).ship.battle.sea,sea);
    assert.equal(v.battle.boss,true);
    if(sea===0) assert.equal(v.battle.breaker.drag,4);
  }
});

test('Shattered Coast cover rewards one real shift per round and a quiet approach',()=>{
  for(const quiet of [true,false]) {
    const g=watch(0,{quiet}),s=g.ship,b=s.battle;
    const before=structuredClone(s);
    const f=helmPreview(s,'left');
    assert.deepEqual(s,before);
    issueOrder(g,'left');
    const expected=before.battle.guard+(quiet?5:3);
    assert.equal(b.guard,expected);
    assert.equal(f.loss,incoming(s).loss);
    issueOrder(g,'right');
    assert.equal(b.guard,expected);
    issueOrder(g,'end');
    assert.equal(b.guard,0);
    const wrong=structuredClone(s);
    issue(wrong,'left');
    assert.equal(wrong.battle.guard,0);
    issue(wrong,'right');
    assert.equal(wrong.battle.guard,0);
    issueOrder(g,'right');
    assert.equal(b.guard,quiet?5:3);
  }
});

test('Driftwood rafts only tax the first damaging order, even after reload, with a quiet opening exemption',()=>{
  const g=watch(1),s=g.ship;
  const quiet=watch(1,{quiet:true}).ship;
  assert.equal(option(s,'spear').hit,option(quiet,'spear').hit-4);
  assert.equal(option(s,'chain').hit,1);
  assert.equal(option(quiet,'spear').absorbed,undefined);
  issueOrder(g,'guard');
  assert.equal(option(s,'spear').absorbed,4);
  const before=s.battle.hp;
  const strike=option(s,'spear');
  issueOrder(g,'spear');
  assert.equal(s.battle.hp,before-strike.hit);
  const again=reload(g);
  assert.ok(again.ship.battle.raftBroken);
  assert.equal(option(again.ship,'guns').absorbed,undefined);
  issueOrder(again,'end');
  assert.equal(again.ship.battle.raftBroken,false);
  issue(quiet,'end');
  assert.match(regionalSignal(quiet,incoming(quiet)),/First hit/);
});

test('Glass Sound uses public noise bounds, keeps the silencing hit through reload and accepts maximum breaches',()=>{
  const g=watch(2,{wake:42}),s=g.ship;
  const high=maxNoise(s,'guns'),low=minNoise(s,'guns');
  assert.equal(high,45+ECHO);
  assert.equal(low,27+ECHO);
  assert.ok(option(s,'guns').risk);
  issueOrder(g,'spear');
  const copy=reload(g);
  assert.equal(maxNoise(copy.ship,'guns'),high-ECHO);
  assert.ok(!option(copy.ship,'guns').risk);
  issueOrder(copy,'end');
  assert.equal(maxNoise(copy.ship,'guns'),high);
  const loud=watch(2,{storm:true,wake:99});
  for(let seed=0;seed<150;seed++) {
    const trial=structuredClone(loud.ship);
    trial.battle.seed=seed;
    issue(trial,'guns');
    if(trial.wake!==168) continue;
    assert.ok(trial.battle.breach);
    assert.ok(fleetFits(trial,w,trial.at));
    trial.wake++;
    assert.ok(!fleetFits(trial,w,trial.at));
    return;
  }
  assert.fail('Expected a maximum powder roll');
});

test('Cinder adds damage and floods Guns after firing, except under a squall',()=>{
  for(const storm of [false,true]) {
    const g=watch(3,{storm}),s=g.ship;
    const normal=structuredClone(s);
    delete normal.battle.sea;
    const hit=option(s,'guns').hit;
    assert.equal(hit,option(normal,'guns').hit+5);
    const hp=s.battle.hp;
    issueOrder(g,'guns');
    assert.equal(s.battle.hp,hp-hit);
    assert.equal(s.damage[1],!storm);
    assert.equal(incoming(s).flood,Number(!storm));
    if(!storm) {
      assert.equal(option(s,'chain').disabled,true);
      issueOrder(g,'fix1');
      assert.equal(option(s,'chain').disabled,false);
    }
    assert.deepEqual(reload(g).ship.damage,s.damage);
  }
});

test('Verdigris vines count faults before impact, cap at missing health and respect repairs',()=>{
  const s=watch(4).ship;
  const b=s.battle;
  s.damage=[true,false,true];
  b.hp-=5;
  assert.equal(incoming(s).growth,5);
  b.hp-=10;
  assert.equal(incoming(s).growth,8);
  issue(s,'fix0');
  assert.equal(incoming(s).growth,4);
  const clear=structuredClone(s);
  issue(clear,'fix2');
  assert.equal(incoming(clear).growth,0);
  const hp=b.hp;
  b.interrupted=true;
  issue(s,'end');
  assert.equal(b.hp,hp+4);
});

test('the last bell can kill through guard, obeys the crew reserve and reports the cause of loss',()=>{
  const g=watch(5,{wake:69}),s=g.ship,b=s.battle;
  Object.assign(b,{crew:0,guard:100,interrupted:true});
  assert.equal(incoming(s).toll,0);
  s.wake=70;
  assert.equal(incoming(s).toll,TOLL);
  b.crew=1;
  assert.equal(incoming(s).toll,0);
  s.wake=0;
  b.round=2;
  issueOrder(g,'guard');
  assert.equal(incoming(s).loss,TOLL);
  s.hull=5;
  const log=lastWatch(w,s,'end');
  assert.match(causeOf(log)[1],/one crew free/);
  issueOrder(g,'end');
  assert.equal(s.losses,1);
  assert.equal(reload(g).ship.lastWatch.hits.toll,TOLL);
});

test('a forecast shows both possible bell costs without using the powder roll',()=>{
  const s=watch(5,{wake:35}).ship;
  s.slots=['mortar'];
  Object.assign(s.battle,{crew:2,charges:{mortar:1},guard:100,interrupted:true});
  const before=structuredClone(s);
  const range=fittingPreview(s,'mortar');
  assert.equal(range.quiet.pending.toll,0);
  assert.equal(range.loud.pending.toll,TOLL);
  assert.match(cardForecast(s,'mortar'),/0–6/);
  assert.deepEqual(s,before);
});

test('the route and actual waters agree on Glass Wake, kelp risk and the opening conditions',()=>{
  const g=shipyard(6),s=g.ship;
  issueOrder(g,'cast');
  for(const [i,region] of REGIONS.entries()) {
    const to=mooring(w,region[0]);
    assert.equal(waterAt(w,s,to),i);
    const route=plan(g,to);
    const step=nextLeg(w,s,[s.at,...route.path],route.path.length).at(-1);
    assert.equal(route.arrival.wake,step.wake);
    assert.equal(route.arrival.storm,step.storm);
    assert.ok(arrivalAdvice(i,route.arrival));
  }
  const sound=mooring(w,REGIONS[2][0]);
  assert.equal(weatherStep(w,s,sound,2,20).wake,21);
  assert.equal(weatherStep(w,s,sound,3,20).wake,20);
  const kelp=w.cells.find(h=>w.tileAt(h)?.sea==='kelp' && waterAt(w,s,h)===4);
  assert.ok(kelp);
  assert.equal(weatherStep(w,s,kelp,1,20).wake,20);
  s.damage[0]=true;
  assert.equal(weatherStep(w,s,kelp,1,20).wake,22);
  s.quiet=true;
  assert.equal(weatherStep(w,s,kelp,1,20).wake,19);
  assert.equal(weatherStep(w,s,sound,3,20).wake,19);
});
