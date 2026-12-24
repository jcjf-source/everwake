import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js';
import { voyage } from '../tools/sim/seaFuzz.mjs';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetOrders } from '../src/systems/fleet.js';
import { meetWanderer } from '../src/ui/island.js';
import { LEGENDS, legendId } from '../src/data/legends.js';
import { capacity } from '../src/data/shipyard.js';

const harbour=startAtHarbour('everwake'),snapshot=serializeGame(harbour);
const turns=createTurnSystem();
function enter(bells=true) {
  const r=restoreGame(snapshot,{makeWorld:()=>harbour.world,inactiveZone:harbour.inactiveZone});
  assert.ok(r.ok,r.error);
  const order=(id,detail)=>{
    const result=turns.perform(r.game,{type:'fleet',id,detail});
    assert.ok(result.ok,id+' '+(result.error??result.reason));
  };
  order('commission');
  if(bells) order('bells.join');
  return {game:r.game,s:r.game.ship,order};
}
const hint=(game,id)=>fleetOrders(game).find(o=>o.id===id)?.hint;

test('a wreck and a shelter quote what the ship will actually gain',()=>{
  for(const [spare,wake,hull] of [[20,60,3],[2,95,12],[0,0,20],[20,20,16]]) for(const type of ['wreck','spring']) {
    const {game,s,order}=enter();
    order('cast');
    const m=game.world.chart.marks.find(m=>m.type===type && m.sea===0);
    s.at={...m.at};
    game.player.position={...m.at};
    s.cargo=Math.max(0,capacity(s)-spare);
    s.wake=wake;
    s.hull=hull;
    const before=structuredClone(s),quote=hint(game,'mark.'+m.id);
    order('mark.'+m.id);
    const gain=/\+(\d+) (cargo|hull)/.exec(quote)?.[1]??0;
    if(type==='wreck') {
      assert.equal(s.cargo-before.cargo,Number(gain),quote);
      assert.equal(/Hold full/.test(quote),s.cargo===capacity(s) && Number(gain)<6,quote);
    } else {
      assert.equal(s.hull-before.hull,Number(gain),quote);
      assert.equal(before.wake-s.wake,Number(/−(\d+) Wake/.exec(quote)?.[1]??0),quote);
    }
  }
});

test('appointing a first mate explains the rules in play',()=>{
  for(const [bells,words] of [[true,/Boosted hits deal 3 more/],[false,/Weak-point harpoons deal 3 more/]]) {
    const {s,order}=enter(bells);
    order('mate.edda');
    assert.match(s.note,words);
  }
  // Tamsin waits on Mossback.
  for(const [bells,words] of [[true,/Repairs restore 4 more hull/],[false,/Damage control restores 4 more hull/]])
    assert.match(meetWanderer({...enter(bells).s,shore:'moss'},{nearby:true}),words);
});

test('a legend beaten again says that it paid silver',()=>{
  for(const again of [false,true]) {
    const {game,s,order}=enter(false),{reward,steps}=LEGENDS[0];
    if(again) {s.parts.push(reward);s.season=1;}
    for(const [id] of steps) (id.includes('.')?s.sites:s.taken).push(id);
    order('cast');
    const m=game.world.chart.marks.find(m=>m.id===legendId(0));
    s.at=game.player.position={...m.at};
    order('mark.'+m.id);
    Object.assign(s.battle,{hp:1,phase:1,enemy:3,pos:3,weak:3+s.battle.facing});
    const bank=s.bank;
    order('spear');
    assert.equal(s.battle,null);
    assert.equal(s.bank-bank,again?100:0);
    assert.match(s.note,again?/\+100 silver/:/in the locker/);
    assert.equal(s.parts.filter(id=>id===reward).length,1);
  }
});

test('a new tide leaves a captain on the station rules until they switch',()=>{
  for(const bells of [false,true]) {
    const {game,s,order}=enter(bells);
    // The phone build and local preview both offer cards.
    game.world={...game.world,shipping:{...game.world.shipping,bells:true}};
    Object.assign(s,{finished:true,chains:6});
    order('season');
    assert.equal(s.season,1);
    assert.equal(!!s.bells,bells);
    if(!bells) order('bells.join');
    assert.ok(s.bells);
  }
});

test('random orders never break a save, a forecast or a purse',()=>{
  for(const seed of ['a','b']) {
    const {game}=enter();
    const {checks}=voyage(game,{steps:60,seed});
    assert.ok(checks>20);
  }
});

test('each fuzz seed plays a voyage of its own',()=>{
  const trail=seed=>JSON.stringify(voyage(enter().game,{steps:25,seed}).seen);
  assert.equal(trail('a'),trail('a'));
  assert.notEqual(trail('a'),trail('b'));
});
