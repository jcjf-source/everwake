import test from 'node:test';
import assert from 'node:assert/strict';
import { engagement, readiness, guardian } from '../src/systems/seaReadiness.js';
import { SEA_REPORTS } from '../src/data/seaReports.js';
import { LEGENDS } from '../src/data/legends.js';
import { SEAS } from '../src/data/archipelago.js';
import { armour } from '../src/systems/seaThreat.js';
import { FOES, engageFleet } from '../src/systems/naval.js';
import { commission } from '../src/systems/shipyard.js';
import { chartWorld, mooring, nextLeg } from '../src/world/seaChart.js';
import { plan, actions } from '../src/ui/sailing.js';
import { contactsBook, studyTarget } from '../src/ui/lookout.js';

const world=chartWorld('everwake',100);

test('the lookout knows current waters and reveals legendary enemies only after their clues',()=>{
  const s=commission(world);
  const first=contactsBook(s,guardian(0));
  assert.equal(first.entries.length,4);
  assert.equal(first.entries[first.index].kind,SEAS[0].guardian);
  assert.equal(first.entries.some(m=>m.kind==='leviathan'),false);
  for (const [key] of LEGENDS[0].steps) (key.includes('.')?s.sites:s.taken).push(key);
  const entries=contactsBook(s,guardian(0)).entries;
  assert.equal(entries.filter(m=>m.type==='legend').length,1);
  s.chains=6;
  const full=contactsBook(s,guardian(6));
  assert.equal(full.entries[full.index].kind,'leviathan');
  for (const name of Object.keys(FOES)) {
    assert.ok(full.entries.some(m=>m.kind===name),name);
    assert.equal(SEA_REPORTS[name].length,2);
  }
});
test('reported health, armour and red lanes match actual patrols, legends, escorts and guardians',()=>{
  const s=commission(world);
  const marks=world.chart.marks.filter(m=>['hunt','guard','abyss','legend'].includes(m.type));
  for (const season of [0,1]) for (const mate of ['bryn','venn']) {
    const start={...s,season,mate,convoy:{rank:2,sea:5,stage:3}};
    for (const m of [...marks,...SEAS.map((_,i)=>guardian(i)),{type:'convoy',kind:'admiral',sea:5}]) {
      const ship=structuredClone(start);
      const a=readiness(ship,m);
      assert.deepEqual(ship,start);
      const {rank,boss}=engagement(ship,m);
      const b=engageFleet(ship,m.kind,238,rank,boss);
      assert.equal(a.health,b.hp);
      assert.equal(a.armour,armour(b));
      assert.equal(a.power,b.power);
      assert.deepEqual(a.targets,b.targets);
    }
  }
});
test('a course scouts the first interception and keeps the ship, destination and forecast intact',()=>{
  const ship=commission(world);
  ship.shore=null;
  const game={world,ship};
  const before=structuredClone(ship);
  const route=plan(game,mooring(world,'gulls'));
  const actual=nextLeg(world,ship,[ship.at,...route.path],route.path.length).at(-1);
  assert.equal(studyTarget(ship,route),actual.contact);
  assert.equal(route.lookout.kind,actual.contact.kind);
  assert.deepEqual(ship,before);
  assert.ok(actions(game,route,false).some(a=>a.id==='go'));
  assert.ok(actions(game,route,false).some(a=>a.id==='lookout'));
  const warning=readiness(ship,guardian(6));
  assert.equal(warning.over,true);
  assert.ok(warning.issues.length);
  assert.ok(readiness(ship,guardian(0)).issues.includes('Bow weapons rank 2'));
});
