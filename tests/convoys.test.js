import test from 'node:test';
import assert from 'node:assert/strict';
import { CONVOYS, destination, convoyFoe } from '../src/data/convoys.js';
import { REGIONS } from '../src/data/archipelago.js';
import { FOES, engageFleet, incoming, issue, orders, maxHull } from '../src/systems/naval.js';
import { mooring, port } from '../src/world/seaChart.js';
import { startAtHarbour } from '../tools/previewReach.js';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { watch } from '../tools/sim/fleetPilot.mjs';

const g=startAtHarbour('convoys');
const turns=createTurnSystem();
function command(game,id) {
  const r=turns.perform(game,{type:'fleet',id});
  assert.ok(r.ok,id);
}
command(g,'commission');
const restore=data=>restoreGame(data,{makeWorld:()=>g.world,inactiveZone:g.inactiveZone});
function fresh() {
  const game=restore(serializeGame(g)).game;
  const s=game.ship;
  s.chains=1;
  s.bank=999;
  for (const id of REGIONS[0]) {
    s.taken.push(id);
    s.visits.push(id);
    s.sites.push(id+'.1',id+'.2',id+'.3');
  }
  return game;
}

test('each convoy has a regional route and a foe at every landing',()=>{
  let crossings=0;
  for (const [sea,rows] of CONVOYS.entries()) {
    assert.equal(rows.length,3);
    for (const [rank,[,,ports]] of rows.entries()) {
      assert.equal(ports.length,rank+2);
      for (const [stage,id] of ports.entries()) {
        assert.ok(REGIONS[sea].includes(id));
        assert.ok(FOES[convoyFoe({sea,rank,stage})]);
        crossings++;
      }
    }
  }
  assert.equal(crossings,54);
});

test('covering the lane, signalling and failing to cover are three distinct choices',()=>{
  const game=fresh();
  command(game,'escort.0');
  const s=game.ship;
  s.quarry='convoy';
  const b=engageFleet(s,'reef',46,0);
  b.escortLane=1;
  const exposed=structuredClone(s);
  issue(exposed,'end');
  assert.equal(exposed.convoy.hp,12);
  assert.equal(incoming(s).escortLoss,3);
  const signalled=structuredClone(s);
  issue(signalled,'signal');
  assert.equal(signalled.battle.crew,3);
  assert.equal(issue(signalled,'signal'),null);
  assert.equal(incoming(signalled).escortLoss,0);
  assert.equal(incoming(s).loss,incoming(signalled).loss);
  issue(s,'left');
  assert.equal(incoming(s).escortLoss,0);
  issue(s,'end');
  assert.equal(s.convoy.hp,15);
});

test('delivery survives save, unlocks a carving and does not allow free passage with a tender',()=>{
  let game=fresh();
  command(game,'escort.0');
  assert.equal(game.ship.shore,'crown');
  assert.equal(turns.perform(game,{type:'fleet',id:'passage.gulls'}).ok,false);
  command(game,'cast');
  assert.equal(turns.perform(game,{type:'fleet',id:'defend'}).ok,false);
  for (let i=0;i<2;i++) {
    const id=destination(game.ship.convoy);
    game.ship.at=game.player.position=mooring(game.world,id);
    command(game,'defend');
    const saved=serializeGame(game);
    const result=restore(saved);
    assert.ok(result.ok,result.error);
    game=result.game;
    saved.zones.drownedReach.ship.convoy.stage=10;
    assert.equal(restore(saved).ok,false);
    for (let j=0;j<20 && game.ship.battle;j++) {
      for (const order of watch(game.ship)) {
        command(game,order);
        if (!game.ship.battle) break;
      }
    }
    assert.ok(!game.ship.shore && !game.ship.battle);
    command(game,'land');
    assert.deepEqual(game.player.position,port(game.world,id).landing.land);
    if (!i) command(game,'cast');
  }
  const s=game.ship;
  assert.equal(s.convoy,null);
  assert.equal(s.delivered[0],1);
  assert.equal(s.prow,0);
  assert.equal(s.carvings[0],1);
  assert.equal(turns.perform(game,{type:'fleet',id:'carve.0'}).ok,false);
  s.delivered[0]=2;
  const before=s.bank;
  command(game,'carve.0');
  assert.equal(before-s.bank,60);
  assert.equal(restore(serializeGame(game)).game.ship.carvings[0],2);
  command(game,'escort.0');
  command(game,'abandon');
  assert.equal(s.convoy,null);
  assert.equal(s.delivered[0],2);
});

test('each mounted figurehead affects only its advertised order',()=>{
  const s=fresh().ship;
  s.carvings.fill(2);
  const fight=i=>{
    s.prow=i;
    s.hull=maxHull(s);
    s.damage.fill(false);
    return engageFleet(s,'reef',43,2);
  };
  let b=fight(0);
  const before=b.guard;
  b.enemy=3;b.weak=4;
  issue(s,'spear');
  assert.equal(b.guard,before+4);
  b=fight(1);
  s.damage[1]=true;
  issue(s,'fix1');
  assert.equal(b.guard,before+4);
  fight(2);
  s.wake=44;
  issue(s,'guard');
  assert.equal(s.wake,34);
  b=fight(3);
  b.enemy=3;
  const power=()=>orders(s).find(o=>o.id==='guns').hit;
  const initial=power();
  issue(s,'spear');
  assert.equal(power(),initial+6);
  fight(4);
  s.hull=7;
  issue(s,'left');
  issue(s,'right');
  assert.equal(s.hull,9);
  b=fight(5);
  s.hull=6;
  b.targets=[];
  issue(s,'end');
  assert.equal(b.crew,6);
});
