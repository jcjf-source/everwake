import test from 'node:test';
import assert from 'node:assert/strict';
import { engageFleet, issue, maxHull, orders, incoming, lanes, FOES, maxNoise } from '../src/systems/naval.js';
import { intentOf, submerged, boundary } from '../src/systems/navalIntents.js';
import { SYSTEMS, PARTS, HULLS } from '../src/data/shipyard.js';
import { shipAtBerth, refit } from '../src/systems/shipyard.js';
import { REGIONS } from '../src/data/archipelago.js';
import { chartWorld } from '../src/world/seaChart.js';
import { floodWalkable } from '../src/world/world.js';
import { hexKey } from '../src/world/hex.js';

test('every mooring and sea marker is reachable by water and every island site on foot',()=>{
  assert.equal(new Set(REGIONS.flat()).size,42);
  for (const seed of ['tides','coves','everwake','a'.repeat(32)]) {
    const world = chartWorld(seed,100);
    const sea = new Set(floodWalkable(world.islands[0].landing.water,world.isSailable).map(hexKey));
    const original=world.chart.marks.filter(m=>m.type!=='signal');
    assert.equal(original.length,259);
    assert.equal(new Set(original.map(m=>hexKey(m.at))).size,259);
    assert.equal(world.chart.marks.length,277);
    assert.equal(new Set(world.chart.marks.map(m=>hexKey(m.at))).size,277);
    for (const m of world.chart.marks) assert.ok(sea.has(hexKey(m.at)),m.id);
    for (const i of world.islands.slice(1)) {
      const land=new Set(floodWalkable(i.landing.land,h=>world.isWalkable(h) && world.tileAt(h).island===i.id).map(hexKey));
      for(const t of world.chart.sites[i.id]) assert.ok(land.has(hexKey(t.at)),t.id);
    }
  }
});

function ready(hullId,slots) {
  const s = { hullId, slots, cargo:3, wake:0, damage:[false,false,false],
    ranks:Object.fromEntries(Object.keys(SYSTEMS).map(k=>[k,0])) };
  s.hull = maxHull(s);
  engageFleet(s,'reef',17,0);
  return s;
}
test('shipwright previews copy the same fittings as first commissions and returning hulls',()=>{
  const s={...ready(1,['oak','mist','double']),battle:null,bank:130,fleet:[1,2],
    berths:[null,null,['barb','double']]};
  const before=structuredClone(s);
  const preview=shipAtBerth(s,0);
  assert.deepEqual(preview.slots,['oak','mist']);
  assert.equal(preview.hull,HULLS[0].health+6);
  const whaler=shipAtBerth(s,2);
  assert.deepEqual(whaler.slots,['barb','double']);
  whaler.slots.pop();
  assert.deepEqual(before,s);
  refit(s,'hull.0');
  assert.deepEqual(s.slots,preview.slots);
  assert.equal(s.hull,preview.hull);
  refit(s,'hull.2');
  assert.deepEqual(s.slots,['barb','double']);
  assert.equal(s.hull,whaler.hull);
  refit(s,'hull.1');
  assert.deepEqual(s.slots,before.slots);
});
test('hull, crew and limited use cards change the round and resume cleanly',()=>{
  const s = ready(1,['oak','mist','double']);
  assert.equal(s.hull,HULLS[1].health+6);
  issue(s,'left');
  assert.equal(s.battle.crew,4);
  issue(s,'right');
  assert.equal(s.battle.crew,3);
  issue(s,'mist');
  assert.deepEqual(s.battle.targets,[]);
  issue(s,'end');
  assert.equal(issue(s,'mist'),null);
  s.battle.enemy = 3;
  issue(s,'spear');
  assert.ok(issue(s,'double'));
  assert.equal(s.battle.crew,2);
  assert.ok(issue(s,'spear'));
  assert.deepEqual(orders(s),orders(JSON.parse(JSON.stringify(s))));
});

test('every active fitting has a legal activation and spends its charge',()=>{
  for(const p of Object.values(PARTS).filter(p=>p.uses)) {
    const s = ready(6,[p.id]);
    const b = s.battle;
    Object.assign(b,{hp:9,enemy:3,weak:2,used:['guns','spear']});
    s.wake = 12;
    assert.ok(issue(s,p.id),p.id);
    assert.equal(b.charges[p.id],p.uses-1);
  }
});

test('precise harpoons interrupt special attacks independently of red fire',()=>{
  const s=ready(5,['mist']);
  const b=engageFleet(s,'eel',4,1);
  assert.equal(intentOf(b).name,'Live water');
  issue(s,'mist');
  assert.equal(incoming(s).loss,3);
  const station=lanes(b).indexOf(b.mark);
  const held=structuredClone(s);
  issue(held,'end');
  assert.ok(held.damage[station]);
  assert.equal(held.hull,s.hull-3);
  b.weak=lanes(b)[2];
  b.enemy=3;
  issue(s,'spear');
  assert.equal(incoming(s).loss,0);
  assert.equal(intentOf(b),null);
  assert.equal(s.wake,0);
});

test('armour, the two-card limit and guardian transitions all update previews',()=>{
  const s=ready(6,['patch','ward','ink']);
  const b=engageFleet(s,'ironclad',9,2,true);
  const shot=()=>orders(s).find(o=>o.id==='guns').hit;
  const armoured=shot();
  b.weak=lanes(b)[2];
  issue(s,'spear');
  assert.ok(shot()>armoured);
  issue(s,'patch');
  issue(s,'ward');
  assert.equal(issue(s,'ink'),null);
  b.hp=Math.floor(b.maxHp/2);
  issue(s,'end');
  assert.equal(b.phase,1);
  assert.ok(issue(s,'ink'));
  b.hp=1;
  issue(s,'end');
  assert.equal(b.phase,2);
});

test('every fleet hazard shows the same total loss as end of watch',()=>{
  // A heavy crest can sink an unreinforced hull in a single round.
  // Check lethal forecasts too, then run the full sequence in an Ark.
  for(const kind of Object.keys(FOES)) for(let seed=0;seed<4;seed++) for(const hullId of [5,6]) {
    const s=ready(hullId,[]);
    if (hullId===6) s.ranks.keel=6;
    engageFleet(s,kind,seed,3,true);
    for(let i=0;i<8;i++) {
      s.hull=maxHull(s);
      if (i%2) issue(s,'guard');
      const {loss}=incoming(s);
      const before=s.hull;
      const result=issue(s,'end');
      assert.equal(s.hull,Math.max(0,before-loss),kind+' round '+i);
      assert.equal(result.outcome==='sunk',loss>=before);
      if (hullId===6) assert.ok(s.battle);
      if (!s.battle) break;
    }
  }
});

test('the Leviathan submerges between all four stages and exposes its heart',()=>{
  const s=ready(6,['sun','spark','ward']);
  const b=engageFleet(s,'leviathan',7,6,true);
  for (let phase=0;phase<3;phase++) {
    assert.equal(b.phase,phase);
    b.hp=boundary(b)+1;
    b.weak=lanes(b)[2];
    b.enemy=b.pos;
    assert.equal(orders(s).find(o=>o.id==='spear').hit,1);
    issue(s,'spear');
    assert.ok(submerged(b));
    assert.equal(incoming(s).loss,0);
    for (const id of ['sun','spark','guns']) assert.equal(issue(s,id),null);
    if (phase===0) assert.ok(issue(s,'ward'));
    b.fire=1;
    const at=b.hp;
    issue(s,'end');
    assert.equal(b.hp,at);
    assert.equal(b.targets.length,3);
    assert.equal(submerged(b),false);
  }
  assert.equal(b.phase,3);
  b.weak=lanes(b)[2];
  b.enemy=b.pos;
  assert.equal(orders(s).find(o=>o.id==='spear').hit,18);
  assert.ok(b.pierced);
});

test('powder previews the worst possible Wake and a lethal backlash beats a killing blow',()=>{
  const s=ready(6,['echo','mortar','relic']);
  const b=engageFleet(s,'leviathan',73,6,true);
  b.hp=1;
  b.phase=3;
  s.wake=54;
  assert.equal(maxNoise(s,'guns'),45);
  assert.equal(maxNoise(s,'echo'),21);
  assert.equal(orders(s).some(o=>o.risk),false);
  s.wake++;
  assert.deepEqual(orders(s).filter(o=>o.risk).map(o=>o.id),['guns','mortar']);
  s.wake=99;
  const safe=structuredClone(s);
  safe.hull=11;
  assert.equal(issue(safe,'guns').outcome,'won');
  assert.equal(safe.hull,1);
  assert.equal(safe.wake,58);
  s.hull=10;
  assert.equal(issue(s,'guns').outcome,'sunk');
  assert.equal(s.cargo,0);
});
