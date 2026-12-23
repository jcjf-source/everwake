import test from 'node:test';
import assert from 'node:assert/strict';
import { CINDER } from '../src/data/seaRules.js';
import { commands, fittings, REFITS, shipCards } from '../src/bells/cards.js';
import { deal } from '../src/bells/deck.js';
import { FITTINGS, HULL_CARDS, SOURCES, WEAPONS } from '../src/bells/equipment.js';
import { CAPTAIN, pack, pickHull } from '../src/bells/loadouts.js';
import { orderRefit, orderStyle, orderWork } from '../src/bells/orderCards.js';
import { ROLES } from '../src/bells/roles.js';
import { tuningNote } from '../src/bells/tuning.js';

const rig=fittings();
const stock=id=>pickHull({cardOrders:true,campaign:true,voyage:true,sea:0},id);
const fit={levels:{},gear:{},bow:0,guns:0};
const geometry=/°|\d+ m\b|\b(left|right|range|radius|arc|stern|angle|speed|aim|turning)\b|undefined|NaN|\{/i;

test('Campaign and sailing commands have separate caches and keep the same ship card IDs',()=>{
  for(const ship of [undefined,fit]) {
    const state={...stock(0),fit:ship};
    const sailing={...state,cardOrders:false};
    const old=commands(rig,sailing),kit=commands(rig,state);
    assert.strictEqual(commands(rig,sailing),old);
    assert.strictEqual(commands(rig,state),kit);
    assert.notStrictEqual(old,kit);
    assert.deepEqual(Object.keys(kit),Object.keys(old));
    assert.equal(old.left.name,'Tack left');
    assert.equal(old.left.cost,0);
    assert.equal(old.steelBolt.range,380);
    assert.equal(old.wick.stern,9);
    assert.equal(kit.left.cost,1);
    assert.equal(kit.right.cost,0);
    assert.equal(kit.left.guard,6);
    assert.equal(kit.right.bonus,4);
    assert.equal(kit.iron.power,5);
    assert.equal(kit.patch.fix,1);
    assert.equal(kit.charge.bonus,7);
    assert.match(kit.steelBolt.effect,/Boosted \+4/);
    assert.match(kit.wick.effect,/Boosted \+8/);
    assert.deepEqual(shipCards({...state,faults:['helm']}),['left','right','iron','patch']);
  }
  const cutter=commands(fittings(true),stock(1));
  assert.equal(cutter.right.cost,1);
  assert.equal(cutter.left.guard,9);
  assert.equal(cutter.iron.power,8);
  assert.match(cutter.crossfire.effect,/After guard \+8/);
  assert.match(commands(rig,{...stock(1),sea:CINDER}).guns.text,/Floods/);
  assert.doesNotMatch(commands(rig,{...stock(1),sea:CINDER,approach:'storm'}).guns.text,/Floods/);
});

test('All 63 stock combinations lead with ship gear and offer attack, guard and boost',()=>{
  for(const hull of HULL_CARDS) for(const w of WEAPONS) for(const f of FITTINGS) {
    const s={...stock(hull.id),weapon:w.id,fitting:f.id};
    const kit=commands(rig,s);
    const {hand,cards}=deal(pack(s));
    assert.deepEqual(hand.slice(0,4),[s.signature,hull.cards[0].id,w.cards[0].id,f.cards[0].id]);
    for(const stat of ['power','guard','bonus']) assert.ok(hand.some(id=>kit[id][stat]),hand+' '+stat);
    assert.deepEqual(cards,pack({...s,cardOrders:false}).cards);
  }
  assert.deepEqual(pack(stock(0)).opening,['wick','veilTurn','steelBolt','haul','brace']);
  assert.deepEqual(pack(stock(1)).opening,['reefRun','crossfire','grape','bail','charge']);
});

test('Custom, tuned, posted, prize and orders-first opening choices still take priority',()=>{
  const s=stock(0);
  for(const choice of [{cards:['pump','port',...CAPTAIN.slice(2)]},{lead:'orders'},{tuned:'bullseye'},
    {tuned:'veilTurn',role:'corsair'},{cards:[...CAPTAIN,'ghost'],opening:['ghost']}]) {
    const setup={...s,...choice};
    assert.deepEqual(deal(pack(setup)),deal(pack({...setup,cardOrders:false})));
  }
});

test('Every card, role and refit explains its effects without distances or aiming',()=>{
  const defaults=structuredClone(SOURCES);
  for(const part of [...SOURCES,...ROLES.flat()]) assert.doesNotMatch(orderStyle(part),geometry);
  for(const refit of REFITS) assert.doesNotMatch(orderRefit(refit).effect,geometry);
  assert.equal(orderWork('deck'),'helm cards and boarding');
  for(const hull of HULL_CARDS) for(const {id:tuned} of hull.cards) {
    assert.doesNotMatch(tuningNote(tuned,true),geometry);
    for(const role of ROLES[hull.id]) {
      const stats={...fit,tuned,role:role.id,post:'deck',levels:{sails:2,ballista:1}};
      const kit=commands(rig,{...stock(hull.id),fit:stats});
      assert.ok(kit[tuned].tuned);
      assert.ok(kit[role.card.id]);
      const posted=commands(rig,{...stock(hull.id),fit:{...stats,post:role.post}});
      assert.equal(posted[role.card.id].cost,role.card.cost-1,role.id);
      assert.match(kit.redTack.text,/7 damage/);
      assert.match(kit.backwind.effect,/12 guard/);
      for(const card of Object.values(kit)) {
        assert.doesNotMatch(card.name+' '+card.effect+' '+card.text,geometry,card.id);
        for(const field of ['range','half','extra']) assert.ok(!(field in card),card.id);
        assert.equal(!!card.bend,card.station==='helm',card.id);
        if(card.bend) {
          assert.ok(card.guard || card.bonus,card.id);
          assert.equal(card.cost,0,card.id);
        }
        if(card.power) assert.ok(card.text.includes(String(card.power)),card.id);
      }
    }
  }
  assert.deepEqual(SOURCES,defaults);
});
