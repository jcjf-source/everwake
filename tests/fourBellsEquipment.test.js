import test from 'node:test';
import assert from 'node:assert/strict';
import { HULLS } from '../src/data/hulls.js';
import { start, plot } from '../tools/browser/mockups/four-bells/battle.js';
import { INDEX, ALL, isPrize } from '../tools/browser/mockups/four-bells/catalogue.js';
import { aboard, fittings, initial, pick } from '../tools/browser/mockups/four-bells/cards.js';
import { STARTER, kind, endTurn } from '../tools/browser/mockups/four-bells/deck.js';
import { WEAPONS, FITTINGS, SOURCES, SUPPLIED, changeGear, equipment, gearOf, sourceFor } from '../tools/browser/mockups/four-bells/equipment.js';
import { CORE, CAPTAIN, PRESETS, pickHull, useBuild, baseCards, kitCards, equip, favourite, canUse, savedOrders, sizeOf } from '../tools/browser/mockups/four-bells/loadouts.js';
import { blankLog, known, exportLog, importLog, readLog } from '../tools/browser/mockups/four-bells/rewards.js';
import { firstLeg, nextLeg, restore } from '../tools/browser/mockups/four-bells/voyage.js';

const skiff=pickHull(firstLeg(),0);
const trial={...skiff,voyage:false};
const checkpoint=setup=>restore(JSON.stringify({setup,rig:fittings()}))?.setup;
const attached=cards=>cards.filter(k=>sourceFor(INDEX[kind(k)]));

test('Each hull, weapon and fitting owns exactly two exclusive designs',()=>{
  assert.equal(SOURCES.length,13);
  assert.equal(SUPPLIED.length,26);
  assert.equal(new Set(SUPPLIED.map(c=>c.id)).size,26);
  for(const part of SOURCES) {
    assert.equal(part.cards.length,2);
    for(const c of part.cards) {
      assert.equal(sourceFor(INDEX[c.id]),part);
      assert.equal(isPrize(c.id),false);
      assert.equal(canUse(trial,blankLog(),c.id),false);
      assert.equal(equip(trial,blankLog(),c.id,1),null);
      assert.equal(useBuild(trial,blankLog(),{cards:[c.id,...baseCards(trial).slice(1)]}),null);
    }
  }
  assert.equal(ALL.length-SUPPLIED.length,96);
  assert.deepEqual(start().deck.cards,STARTER);
});

test('All 63 combinations deal their own kit and keep it through a reshuffle',()=>{
  const openings=new Set();
  for(const {id:hullId} of HULLS) for(const w of WEAPONS) for(const f of FITTINGS) {
    const hull=pickHull(trial,hullId);
    const ship=changeGear(changeGear(hull,'weapon',w.id),'fitting',f.id);
    const [part,weapon,fitting]=equipment(ship);
    assert.equal(part.id,hullId);
    assert.equal(weapon,w);
    assert.equal(fitting,f);
    const s=start(ship);
    assert.equal(s.deck.cards.length,sizeOf(ship));
    assert.equal(s.deck.cards.length,CORE+7);
    assert.deepEqual(attached(s.deck.cards),kitCards(ship));
    assert.deepEqual(s.deck.hand,[ship.signature,part.cards[0].id,w.cards[0].id,f.cards[0].id,CAPTAIN[0]]);
    openings.add(s.deck.hand.join('/'));
    assert.equal(plot(s,initial(),fittings()).reason,'');
    let deck=s.deck;
    for(let i=0;i<9;i++) deck=endTurn(deck,initial());
    assert.deepEqual([...deck.hand,...deck.discard,...deck.draw].sort(),s.deck.cards.slice().sort());
  }
  assert.equal(openings.size,63);
});

test('The Whaler and Storm Brig can play the two guide openings from their stock hands',()=>{
  const pass=(hull,slots)=>plot(start(pickHull(trial,hull)),{slots,keep:null},fittings());
  const quiet=pass(2,[aboard('left'),pick('towline'),aboard('iron'),pick('haul')]);
  const loud=pass(3,[pick('stormPump'),pick('port'),pick('roundShot'),null]);
  for(const p of [quiet,loud]) {
    assert.equal(p.reason,'');
    assert.equal(p.taken,0);
    assert.deepEqual(p.state.faults,['guns']);
  }
  assert.deepEqual([quiet.dealt,quiet.next.wake,quiet.next.faults],[27,8,['guns']]);
  assert.deepEqual([loud.dealt,loud.next.wake,loud.next.faults],[23,71,[]]);
});

test('Changing hull or gear affects only its own cards and never loses the captain’s choices',()=>{
  const log=blankLog();
  const mine=equip(equip(skiff,log,'needle',2),log,'fog',4);
  const ship=changeGear(mine,'weapon','cannon');
  const other=pickHull(ship,1);
  assert.deepEqual(baseCards(other),baseCards(mine));
  assert.equal(gearOf(other).weapon,'cannon');
  assert.equal(gearOf(other).fitting,gearOf(pickHull(trial,1)).fitting);
  const deck=start(other).deck;
  assert.ok(deck.cards.includes('needle') && deck.cards.includes('fog') && deck.cards.includes('roundShot'));
  for(const id of [...kitCards(skiff),skiff.signature]) assert.ok(!deck.cards.includes(id),id);
  const selected=useBuild(other,log,PRESETS[0]);
  assert.deepEqual(gearOf(selected),gearOf(pickHull(trial,1)));
  assert.deepEqual(start({...other,lead:'orders'}).deck.hand,[other.signature,...other.cards.slice(0,4)]);
  assert.deepEqual(start(mine).deck.cards.filter(k=>!deck.cards.includes(k)).sort(),
    [...kitCards(skiff),skiff.signature].sort());
});

test('Restoring one slot follows each hull again and preserves the rest of the build',()=>{
  const custom={...equip(skiff,blankLog(),'needle',2),weapon:'cannon',fitting:'sails',lead:'orders'};
  const reset=changeGear(custom,'weapon',null);
  assert.deepEqual(gearOf(reset),{weapon:'ballista',fitting:'sails'});
  const cutter=pickHull(checkpoint(reset),1);
  assert.deepEqual(gearOf(cutter),{weapon:'swivels',fitting:'sails'});
  assert.deepEqual(baseCards(cutter),baseCards(custom));
  assert.equal(cutter.lead,'orders');
  assert.equal(favourite(cutter).weapon,undefined);
  assert.deepEqual(gearOf(changeGear(cutter,'fitting',null)),gearOf(pickHull(skiff,1)));
  assert.equal(changeGear(custom,'hull',null),null);
});

test('Loaned cards never follow a prize into the next hold, retry, favourite or backup',()=>{
  const ship={...skiff,weapon:'swivels',fitting:'sails',lead:'orders'};
  const won={...start(ship),outcome:'won'};
  const leg=nextLeg(won,'ghost');
  assert.equal(leg.cards.length,7);
  assert.deepEqual(attached(leg.cards),[]);
  assert.deepEqual(checkpoint(leg),leg);
  const log=blankLog();
  log.favourites[0]=favourite(leg);
  assert.deepEqual(log.favourites[0].cards,baseCards(ship));
  const backup=importLog(blankLog(),exportLog(log));
  const fresh=useBuild(skiff,backup,backup.favourites[0]);
  assert.deepEqual(gearOf(fresh),gearOf(ship));
  assert.deepEqual(start(fresh).deck.cards,won.deck.cards);
  const changed=changeGear(pickHull(leg,1),'weapon','ballista');
  const deck=start(checkpoint(changed)).deck;
  assert.equal(deck.hand[0],'ghost');
  assert.deepEqual(attached(deck.cards),kitCards(changed));
  assert.equal(deck.cards.length,14);
  assert.ok(!deck.cards.includes('grape') && !deck.cards.includes('bullseye'));
});

test('Older favourites keep both halves and old voyages preserve prizes and unlocks',()=>{
  const original=STARTER.map(kind);
  const old=readLog(JSON.stringify({learned:['ghost'],favourites:[{cards:original,signature:'wick'}]}));
  assert.ok(known(old,'ghost'));
  const halves=savedOrders(old.favourites[0]);
  assert.equal(halves.length,2);
  assert.deepEqual(halves.flatMap(h=>baseCards(useBuild(skiff,old,h))),original);
  const cards=[...STARTER.slice(0,-1),'ghost','ghost:2'];
  const resumed=checkpoint({...skiff,sea:1,cards,opening:['ghost:2']});
  assert.equal(resumed.cards.length,7);
  assert.equal(resumed.opening[0],'ghost');
  assert.equal(start(resumed).deck.hand[0],'ghost');
  assert.deepEqual(checkpoint(resumed),resumed);
});

test('A borrowed card or nonexistent mount cannot be smuggled in through a save or loadout',()=>{
  const log=blankLog();
  for(const bad of [{weapon:'sails'},{fitting:'swivels'},{lead:'no'},{weapon:['cannon']},{fitting:'constructor'},
    {cards:['steelBolt',...CAPTAIN.slice(1)]}]) {
    const draft={...skiff,...bad};
    assert.equal(checkpoint(draft),undefined);
    assert.throws(()=>start(draft),/Incompatible/);
    const saved={...favourite(skiff),...bad};
    assert.equal(readLog(JSON.stringify({favourites:[saved]})).favourites[0],null);
    assert.equal(useBuild(skiff,log,saved),null);
  }
  assert.equal(changeGear(trial,'hull',2),null);
  assert.equal(changeGear(trial,'weapon','winches'),null);
  assert.throws(()=>start({cards:[...STARTER,'crossfire']}),/Incompatible/);
});
