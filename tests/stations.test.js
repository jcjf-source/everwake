import test from 'node:test';
import assert from 'node:assert/strict';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { mooring } from '../src/world/seaChart.js';
import { refit } from '../src/systems/shipyard.js';
import { fleetOrders } from '../src/systems/fleet.js';
import { stationOrders, stationsFit } from '../src/systems/stations.js';
import { STATION_SKILLS, techniques, watchOf, stationPower } from '../src/data/stations.js';
import { orders, engageFleet, maxHull, maxNoise, minNoise, helmPreview, issue, incoming, lanes, cardsUsed } from '../src/systems/naval.js';
import { intentOf } from '../src/systems/navalIntents.js';
import { SYSTEMS } from '../src/data/shipyard.js';
import { stationBrief } from '../src/ui/stations.js';
import { deck } from '../src/ui/navalDeck.js';
import { shipFit } from '../src/bells/shipFit.js';

const turns=createTurnSystem();
const step=(game,id,to)=>turns.perform(game,{type:'fleet',id,to}).ok;
const find=(s,id)=>orders(s).find(o=>o.id===id);
function armed(ids) {
  const s={fleet:[6],hullId:6,bank:5000,cargo:0,wake:0,damage:[false,false,false],
    ranks:Object.fromEntries(Object.keys(SYSTEMS).map(id=>[id,4])),slots:['mist','reload','ward']};
  s.hull=maxHull(s);
  for(const id of ids) refit(s,'train.'+id);
  const b=engageFleet(s,'kraken',13,4,true);
  b.pos=b.enemy=3;
  b.facing=1;
  b.weak=2;
  b.targets=[2,3,4];
  return s;
}
function rejected(s,id) {
  const before=structuredClone(s);
  assert.equal(issue(s,id),null);
  assert.deepEqual(s,before);
}

test('training is bought at a secure dock, assigned per hull and retained on save',()=>{
  const g=startAtHarbour('everwake');
  assert.ok(step(g,'commission'));
  const s=g.ship;
  assert.equal(stationPower(s,'grape'),12);
  assert.equal(stationPower(s,'lance'),10);
  assert.equal(step(g,'train.wheel'),false);
  assert.ok(step(g,'raise.silks'));
  assert.equal(step(g,'train.wheel'),false);
  assert.match(stationOrders(s).find(o=>o.id==='train.wheel').hint,/short/);
  s.bank=200;
  assert.equal(step(g,'train.surf'),false);
  assert.ok(step(g,'train.wheel'));
  assert.equal(s.bank,164);
  assert.equal(step(g,'train.wheel'),false);
  assert.ok(step(g,'hull.1'));
  assert.deepEqual(watchOf(s),['wheel',null,null]);
  for (const id of ['raise.point','raise.point','train.lines']) assert.ok(step(g,id),id);
  assert.deepEqual(watchOf(s),['wheel',null,'lines']);
  assert.ok(step(g,'hull.0'));
  assert.deepEqual(watchOf(s),['wheel',null,null]);
  const bank=s.bank;
  assert.ok(step(g,'train.lines'));
  assert.equal(s.bank,bank);
  assert.ok(step(g,'cast'));
  assert.ok(!fleetOrders(g).some(o=>o.id.startsWith('train.')));
  for (let i=0;i<10 && !s.battle;i++) assert.ok(step(g,'sail',mooring(g.world,'gulls')));
  assert.ok(s.battle);
  if (find(s,'station.wheel').disabled) assert.ok(step(g,'turn'));
  assert.ok(step(g,'station.wheel'));
  const copy=restoreGame(serializeGame(g),{makeWorld:()=>g.world,inactiveZone:g.inactiveZone});
  assert.ok(copy.ok,copy.error);
  assert.deepEqual(copy.game.ship.stations,s.stations);
  assert.deepEqual(copy.game.ship.battle,s.battle);
  assert.equal(step(copy.game,'station.wheel'),false);
});

test('a card campaign learns each technique with its system rank, and keeps them all',()=>{
  const g=startAtHarbour('everwake');
  assert.ok(step(g,'commission'));
  const s=g.ship;
  s.bank=900;
  for(const id of ['raise.silks','raise.point','raise.point']) assert.ok(step(g,id),id);
  for(const id of ['train.wheel','train.lines']) assert.ok(step(g,id),id);
  const bank=s.bank;
  assert.ok(step(g,'bells.join'));
  assert.equal(s.stations,undefined);
  assert.equal(s.bank,bank+STATION_SKILLS.wheel.price+STATION_SKILLS.lines.price,'the training is paid back');
  assert.match(s.note,/\+90 silver/);
  assert.deepEqual(techniques(s),['wheel','lines']);
  assert.deepEqual(Object.keys(shipFit(s).skills),['wheel','lines']);
  assert.ok(!fleetOrders(g).some(o=>o.id.startsWith('train.')));
  assert.equal(step(g,'train.wheel'),false);
  s.chains=5;
  for(const k of Object.values(STATION_SKILLS)) s.ranks[k.system]=4;
  assert.deepEqual(techniques(s),Object.keys(STATION_SKILLS),'two at each station work side by side');
});

test('every reachable lane can be sighted and previewed without side effects',()=>{
  for(let lane=0;lane<7;lane++) for (const key of ['wheel','surf']) {
    const s=armed([key]);
    const b=s.battle;
    b.weak=b.breaker.lane=lane;
    b.enemy=Math.max(1,Math.min(lane,5));
    if (lane===4) b.facing=-1;
    const id='station.'+key;
    const original=structuredClone(s);
    const estimate=helmPreview(s,id);
    assert.match(stationBrief(s,find(s,id)),new RegExp('Bow to lane '+(lane+1)));
    assert.deepEqual(s,original);
    assert.ok(issue(s,id));
    assert.equal(lanes(b)[2],lane);
    assert.equal(estimate.loss,incoming(s).loss);
    assert.ok(estimate.riding && estimate.direct);
    assert.equal(incoming(s).drag,0);
    assert.equal(b.crew,original.battle.crew-Number(key==='wheel'));
    assert.ok(stationsFit(s));
    rejected(s,id);
  }
});

test('muffling lasts for the next broadside, including when the guns are reloaded',()=>{
  const s=armed(['wheel','felt','lines']);
  const b=s.battle;
  s.wake=45;
  const high=maxNoise(s,'guns');
  assert.ok(issue(s,'station.felt'));
  assert.ok(stationsFit(s));
  assert.equal(maxNoise(s,'guns'),0);
  assert.equal(minNoise(s,'guns'),0);
  assert.ok(maxNoise(s,'chain')>0);
  assert.match(find(s,'guns').hint,/Quiet/);
  assert.equal(cardsUsed(b),0);
  rejected(s,'station.wheel');
  assert.ok(issue(s,'guns'));
  assert.equal(s.wake,45);
  assert.equal(maxNoise(s,'guns'),high);
  assert.ok(issue(s,'reload'));
  assert.ok(issue(s,'mist'));
  assert.equal(cardsUsed(b),2);
  rejected(s,'ward');
  assert.ok(issue(s,'guns'));
  assert.ok(s.wake>45);
  assert.ok(issue(s,'end'));
  assert.ok(stationsFit(s));
  rejected(s,'station.felt');
  assert.deepEqual(b.called,['felt']);
  engageFleet(s,'reef',41,2);
  if(s.damage[1]) assert.ok(issue(s,'fix1'));
  assert.ok(issue(s,'station.felt'));
  assert.ok(issue(s,'end'));
  assert.equal(maxNoise(s,'guns'),high);
});

test('faults take priority over calls, repairing a station restores the choice',()=>{
  const s=armed(['wheel','felt','lines']);
  s.damage[2]=true;
  assert.match(deck(s),/data-order="fix2"/);
  assert.doesNotMatch(deck(s),/data-post="station.lines"/);
  rejected(s,'station.wheel');
  rejected(s,'station.lines');
  assert.ok(issue(s,'fix2'));
  assert.match(deck(s),/data-post="station.lines"/);
  assert.ok(intentOf(s.battle));
  assert.ok(issue(s,'station.lines'));
  assert.equal(intentOf(s.battle),null);
  assert.deepEqual(s.battle.targets,[2,3,4]);
  rejected(s,'station.felt');
  for(const id of ['station.wheel','station.felt','station.lines']) {
    const t=armed(['wheel','felt','lines']);
    t.damage[find(t,id).station]=true;
    rejected(t,id);
  }
});

test('a pike needs the weak point and pierces, grapeshot respects armour, noise and range',()=>{
  const s=armed(['grape','lance']);
  const b=s.battle;
  b.intent='shell';
  rejected(s,'station.lance');
  issue(s,'turn');
  const hp=b.hp;
  assert.ok(issue(s,'station.lance'));
  assert.equal(hp-b.hp,stationPower(s,'lance'));
  assert.equal(s.wake,0);
  assert.ok(intentOf(b));
  assert.ok(issue(s,'spear'));
  assert.equal(intentOf(b),null);
  const t=armed(['grape']);
  t.battle.pos=1;
  t.battle.enemy=5;
  rejected(t,'station.grape');
  t.battle.pos=4;
  t.battle.intent='shell';
  t.wake=99;
  const shot=find(t,'station.grape');
  assert.ok(shot.risk && shot.hit<stationPower(t,'grape'));
  assert.match(stationBrief(t,shot),/breach/);
  const before=t.battle.hp;
  assert.ok(issue(t,'station.grape'));
  assert.equal(before-t.battle.hp,shot.hit);
  assert.ok(t.battle.breach);
});

test('invalid rosters and cooldowns cannot be smuggled onto a ship',()=>{
  const s=armed(['wheel','felt','lines']);
  assert.ok(issue(s,'station.felt'));
  assert.ok(stationsFit(s));
  for (const change of [
    x=>x.stations.known.push('wheel'),x=>x.stations.known.push('constructor'),
    x=>x.stations.berths[0]=['wheel',null,null],x=>x.stations.berths[6]=['felt',null,null],
    x=>x.ranks.felt=0,x=>x.battle.called=null,x=>x.battle.called=['lance'],
    x=>x.battle.called=['wheel','felt'],x=>x.battle.muffled='true',
    x=>x.battle.used=[],x=>x.battle.used.push('station.lines'),x=>delete x.stations,
  ]) {
    const fake=structuredClone(s);
    change(fake);
    assert.equal(stationsFit(fake),false,String(change));
  }
  const legacy=armed([]);
  assert.equal(legacy.stations,undefined);
  assert.ok(stationsFit(legacy));
});
