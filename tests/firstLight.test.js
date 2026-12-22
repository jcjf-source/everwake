import test from 'node:test';
import assert from 'node:assert/strict';
import { reachWeather } from '../src/audio/seaBed.js';
import { issueOrder, launchFixture } from '../tools/sim/shoreFixtures.mjs';
import { serializeGame } from '../src/systems/persistence.js';
import { engageFleet, issue, orders, wakeWord } from '../src/systems/naval.js';
import { nextLeg } from '../src/world/seaChart.js';
import { squallAt, weatherStep } from '../src/world/seaWeather.js';

const {world,shipyard,resume}=launchFixture('iron');
const abyss=world.chart.marks.find(m=>m.id==='abyss');
function lastBlow() {
  const g=shipyard(6), s=g.ship;
  issueOrder(g,'cast');
  s.at=g.player.position={...abyss.at};
  g.memory.reveal(s.at,4);
  issueOrder(g,'mark.abyss');
  const b=s.battle;
  b.hp=1;
  b.phase=3;
  b.enemy=b.pos;
  b.weak=b.pos+b.facing;
  s.wake=93;
  s.storm=true;
  issueOrder(g,'spear');
  return g;
}

test('the last blow stills the deep for one tide and the saved game remembers it',()=>{
  const g=lastBlow(),s=g.ship;
  assert.equal(s.finished,true);
  assert.equal(s.storm,false);
  assert.equal(s.wake,0);
  assert.equal(s.crossing,0);
  assert.equal(s.bank,770);
  assert.equal(s.victories,1);
  const restored=resume(serializeGame(g));
  const ship=restored.ship;
  assert.equal(ship.finished,true);
  assert.equal(ship.battle,null);
  assert.equal(ship.taken.filter(k=>k==='abyss').length,1);
  const mile=Array.from({length:500},(_,i)=>i).find(m=>squallAt(world,abyss.at,m));
  assert.ok(Number.isInteger(mile));
  assert.equal(squallAt(world,abyss.at,mile,ship),false);
  assert.deepEqual(weatherStep(world,ship,abyss.at,mile,91),{storm:false,wake:88});
  assert.deepEqual(weatherStep(world,ship,abyss.at,mile,2),{storm:false,wake:0});
  assert.equal(reachWeather({...ship,wake:91}),'ocean');
  issueOrder(restored,'tow');
  issueOrder(restored,'season');
  assert.equal(restored.ship.finished,false);
  assert.equal(squallAt(world,abyss.at,mile,restored.ship),true);
  assert.equal(restored.ship.victories,1);
});

test('the cruising route can cross the abyss at high Wake but marked patrols keep their reach',()=>{
  const s=lastBlow().ship;
  s.crossing=20;
  s.wake=91;
  const route=[s.at,{q:-13,r:14}];
  assert.equal(nextLeg(world,s,route)[0].chase,false);
  assert.equal(nextLeg(world,{...s,finished:false},route)[0].chase,true);
  const hunt=world.chart.marks.find(m=>m.type==='hunt');
  assert.equal(nextLeg(world,s,[s.at,hunt.at])[0].contact.id,hunt.id);
});

test('gunfire cannot call a dead Leviathan, including on a killing blow',()=>{
  const s=lastBlow().ship;
  s.wake=97;
  engageFleet(s,'reef',42,3);
  assert.ok(orders(s).every(o=>!o.risk));
  assert.equal(wakeWord(s.wake,s.finished),'High');
  s.battle.hp=1;
  assert.equal(issue(s,'guns').outcome,'won');
  assert.equal(s.wake,99);
});
