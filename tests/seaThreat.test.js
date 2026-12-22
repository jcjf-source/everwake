import test from 'node:test';
import assert from 'node:assert/strict';
import { engageFleet, maxHull, issue, incoming, lanes, orders } from '../src/systems/naval.js';
import { armour, enemyHull, enemyGunnery } from '../src/systems/seaThreat.js';
import { breakerText } from '../src/systems/breakers.js';
import { SYSTEMS, crewOf } from '../src/data/shipyard.js';

function ready(rank=4,boss=true) {
  const s={wake:40,damage:[false,false,false],slots:['salt','mist','ink','reload'],hullId:6,
    ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,4]))};
  s.hull=maxHull(s);
  const b=engageFleet(s,'corsair',239,rank,boss);
  b.enemy=b.pos;
  b.weak=lanes(b)[2];
  return s;
}
const choice=(s,id)=>orders(s).find(o=>o.id===id);

test('the waters determine enemy scaling, with a gradual increase for later tides',()=>{
  const base=22;
  assert.equal(enemyHull(base,0),base);
  for(const rank of [0,1,2,3,4,5,6,7,8,10]) {
    const s=ready(rank,false);
    assert.equal(s.battle.hp,enemyHull(base,rank));
    assert.equal(s.battle.bonus,enemyGunnery(rank));
    assert.ok(enemyHull(base,rank+1)>s.battle.hp);
    assert.ok(enemyHull(base,rank,true)>s.battle.hp);
    assert.ok(enemyGunnery(rank+1)>=s.battle.bonus);
    s.ranks.guns=0;
    s.ranks.keel=0;
    assert.equal(engageFleet(s,'corsair',239,rank).maxHp,enemyHull(base,rank));
  }
  assert.equal(armour(ready(0).battle),0);
  assert.equal(armour(ready(1,false).battle),0);
});

test('a precise harpoon ignores plating and creates a gap for later weapons this round',()=>{
  const s=ready();
  const b=s.battle;
  assert.equal(armour(b),4);
  assert.equal(choice(s,'spear').hit,10);
  assert.equal(choice(s,'spear').shatters,true);
  const guns=choice(s,'guns').hit;
  const before=b.hp;
  issue(s,'spear');
  assert.equal(b.hp,before-10);
  assert.equal(armour(b),0);
  assert.equal(choice(s,'guns').hit,guns+4);
  assert.equal(choice(s,'chain').hit,7);
  assert.deepEqual(orders(JSON.parse(JSON.stringify(s))),orders(s));
  issue(s,'end');
  assert.equal(armour(b),4);
});

test('a three-lane broadside breaks the armour after absorbing its share of the first hit',()=>{
  const s=ready();
  const b=s.battle;
  b.weak=b.pos;
  assert.equal(choice(s,'guns').hit,18);
  assert.equal(choice(s,'spear').hit,3);
  issue(s,'guns');
  assert.ok(b.shattered);
  assert.equal(choice(s,'spear').hit,7);
  issue(s,'reload');
  assert.equal(choice(s,'guns').hit,22);
  const other=ready();
  other.battle.enemy++;
  other.battle.weak++;
  assert.equal(choice(other,'guns').shatters,undefined);
  issue(other,'spear');
  issue(other,'guns');
  assert.equal(armour(other.battle),4);
});

test('the current reaches beyond the crest, consumes remaining guard and cannot damage a station',()=>{
  const s=ready();
  const b=s.battle;
  b.breaker.lane=lanes(b)[0];
  issue(s,'ink');
  issue(s,'right');
  const {wave,loss,harm,drag}=incoming(s);
  assert.equal(wave.station,-1);
  assert.equal(loss,2);
  assert.equal(drag,loss);
  assert.match(breakerText(wave),/Brace for drag/);
  assert.deepEqual(harm,[0,0,0]);
  const protectedShip=structuredClone(s);
  issue(protectedShip,'guard');
  assert.equal(incoming(protectedShip).loss,0);
  const hull=s.hull;
  issue(s,'end');
  assert.equal(s.hull,hull-loss);
  assert.deepEqual(s.damage,[false,false,false]);
});

test('the bow earns one crew and quiets the water only if still riding at round end',()=>{
  const s=ready();
  const b=s.battle;
  b.breaker.lane=lanes(b)[2];
  issue(s,'mist');
  assert.equal(incoming(s).drag,0);
  const turned=structuredClone(s);
  issue(turned,'turn');
  issue(turned,'end');
  assert.equal(turned.wake,40);
  assert.equal(turned.battle.crew,crewOf(turned));
  issue(s,'end');
  assert.equal(b.crew,crewOf(s)+1);
  assert.equal(b.startCrew,b.crew);
  assert.equal(s.wake,32);
  b.breaker.lane=b.pos;
  b.interrupted=true; // No boarding penalty in this comparison.
  issue(s,'end');
  assert.equal(b.crew,crewOf(s));
});
