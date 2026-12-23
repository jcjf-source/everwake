import assert from 'node:assert/strict';
import test from 'node:test';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { fleetFits } from '../src/systems/fleetSave.js';
import { mooring } from '../src/world/seaChart.js';
import { commands, pick, initial, put, SHIP, aboard } from '../src/bells/cards.js';
import { fittedDeck, setupFor, rigOf, validBuild } from '../src/bells/armoury.js';
import { shipFit } from '../src/bells/shipFit.js';
import { pack } from '../src/bells/loadouts.js';
import { HULL_CARDS } from '../src/bells/equipment.js';
import { canTune, tuningNote } from '../src/bells/tuning.js';
import { deal } from '../src/bells/deck.js';
import { example } from '../src/bells/example.js';
import { makeContact, resume } from '../src/bells/encounter.js';
import { plot } from '../src/bells/battle.js';
import { comboTracker } from '../src/bells/combos.js';
import { deckButton } from '../src/ui/crewOrders.js';
import { tuningPanel } from '../tools/browser/mockups/four-bells/outfit.js';

const start=startAtHarbour('everwake');
const turns=createTurnSystem();
function reload(g) {
  const r=restoreGame(serializeGame(g),{makeWorld:()=>start.world,inactiveZone:start.inactiveZone});
  assert.ok(r.ok,r.error);
  return r.game;
}
function order(g,id,detail,valid=true) {
  const before=!valid && structuredClone(g.ship);
  const r=turns.perform(g,{type:'fleet',id,detail});
  assert.equal(r.ok,valid,id);
  if(!valid) assert.deepEqual(g.ship,before);
}
function secure(g) {
  g.ship.taken.push('pines');
  g.ship.visits.push('pines');
  g.ship.sites.push('pines.1','pines.2','pines.3');
}
function make() {
  const g=reload(start);
  order(g,'commission');
  return g;
}
const fit=(g,tuned,valid)=>order(g,'bells.outfit',{...fittedDeck(g.ship),tuned},valid);
const kit=(s,build)=>commands(rigOf(build),{...setupFor(s,0,88,build),fit:shipFit(s,build)});

test('the shipwright unlocks at the first secure outpost and cannot fit a foreign card or spend silver',()=>{
  const g=make(),s=g.ship;
  const before=fittedDeck(s);
  assert.equal(canTune(s),false);
  assert.doesNotMatch(deckButton(s),/data-crew-deck="tune"/);
  fit(g,'bullseye',false);
  assert.equal(validBuild(s,{...before,tuned:'bullseye'}),false);
  secure(g);
  assert.match(deckButton(s),/data-crew-deck="tune"/);
  for(const id of ['reefSkip','toString','port',true,{},['veilTurn','bullseye']]) fit(g,id,false);
  fit(g,'bullseye');
  assert.match(deckButton(s),/Deadeye tuned/);
  assert.equal(s.bank,12);
  assert.deepEqual(fittedDeck(s),{...before,tuned:'bullseye'});
  order(g,'hull.1');
  assert.equal(fittedDeck(s).tuned,undefined);
  fit(g,'reefSkip');
  order(g,'hull.0');
  assert.equal(fittedDeck(reload(g).ship).tuned,'bullseye');
  assert.equal(fittedDeck(s,1).tuned,'reefSkip');
  const bad=structuredClone(s);
  bad.bells.builds[1].tuned='bullseye';
  assert.equal(fleetFits(bad,g.world,g.player.position),false);
  fit(g,null);
  assert.deepEqual(fittedDeck(s),before);
  assert.deepEqual(reload(g).ship.bells,s.bells);
});

test('all fourteen variants upgrade just their own physical card with no change to the pool or copy count',()=>{
  const g=make(),s=g.ship;
  secure(g);
  const defaults=structuredClone(HULL_CARDS);
  for(const hull of HULL_CARDS) {
    const ship={...s,hullId:hull.id};
    const build=fittedDeck(ship),base=kit(ship,build);
    for(const card of hull.cards) {
      const draft={...build,tuned:card.id};
      assert.equal(validBuild(ship,draft),true,card.id);
      const setup=setupFor(ship,0,123,draft);
      const cards=pack(setup);
      assert.deepEqual(cards.cards,pack(setupFor(ship,0,123,build)).cards);
      const hand=deal(cards).hand;
      assert.equal(hand[1],card.id);
      assert.ok(hull.cards.every(c=>hand.includes(c.id)));
      assert.equal(new Set(hand).size,5);
      const leader=deal(pack({...setup,lead:'orders'})).hand[1];
      assert.equal(leader,draft.cards[0]);
      const aboard=kit(ship,draft);
      assert.deepEqual(Object.values(aboard).filter(c=>c.tuned).map(c=>c.id),[card.id]);
      assert.ok(tuningNote(card.id));
      assert.doesNotMatch(aboard[card.id].text,/\{|undefined/);
      assert.notDeepEqual(aboard[card.id],base[card.id]);
      const other=hull.cards.find(c=>c!==card).id;
      assert.deepEqual(aboard[other],base[other]);
      const panel=tuningPanel(ship,{...setup,mods:[]});
      assert.match(panel,new RegExp('data-tune="'+card.id+'" aria-pressed="true"'));
      assert.equal(panel.match(/>Preview</g).length,1);
    }
    assert.deepEqual(base,kit(ship,build));
  }
  assert.deepEqual(HULL_CARDS,defaults);
});

test('tuned Tack really costs zero and adds guard, including after a committed hand and a reload',()=>{
  const g=make(),s=g.ship;
  secure(g);
  fit(g,'veilTurn');
  order(g,'cast');
  fit(g,'bullseye',false);
  const to=mooring(g.world,'gulls');
  for(let i=0;i<20 && !s.battle;i++) assert.ok(turns.perform(g,{type:'fleet',id:'sail',to}).ok);
  assert.equal(s.quarry,'gulls');
  fit(g,'bullseye',false);
  const {state,rig}=resume(s);
  const lesson=example(state,rig);
  assert.ok(lesson.slots.some(slot=>slot?.id==='veilTurn'));
  assert.ok(lesson.slots.some(slot=>slot?.ship==='left' || slot?.ship==='right'));
  assert.equal(plot(state,lesson,rig).reason,'');
  const turn=put(initial(),0,pick('veilTurn'));
  const tuned=plot(state,turn,rig);
  const base=plot({...state,fit:{...state.fit,tuned:null}},turn,rig);
  assert.equal(tuned.reason,'');
  assert.equal(tuned.used,0);
  assert.equal(base.used,1);
  assert.equal(tuned.events[0].cmd.guard,4);
  assert.equal(tuned.cover,3);
  assert.equal(tuned.events[0].guard,base.events[0].guard+7);
  assert.ok(!tuned.calls.includes('mist') && base.calls.includes('mist'));
  order(g,'bells.play',{round:s.battle.round,seed:s.battle.seed,slots:['veilTurn',null,null,null],keep:null});
  const after=resume(reload(g).ship);
  assert.deepEqual(after.state.deck,tuned.next.deck);
  assert.equal(after.history[0].used,0);
  assert.equal(after.history[0].guard,tuned.guard);
});

test('the Cutter chooses between a crew assist on hit and a silenced volley',()=>{
  const g=make();
  secure(g);
  order(g,'hull.1');
  const s=g.ship;
  for(const id of ['reefSkip','crossfire']) {
    fit(g,id);
    const cards=kit(s,fittedDeck(s));
    const tracker=comboTracker(setupFor(s,0,1));
    tracker.after({cmd:cards[id],shot:{hits:true},fixed:[]});
    const gun=tracker.before(cards.guns,1,5,0);
    assert.equal(gun.cost,id==='crossfire'?1:2);
    assert.equal(gun.noise,id==='reefSkip'?0:27);
  }
});

test('every tuned card delivers its advertised effect during a real opening pass',()=>{
  const g=make();
  secure(g);
  const mark=g.world.chart.marks.find(m=>m.id==='gulls');
  const checked=new Set();
  function run(id,...keys) {
    checked.add(id);
    const hullId=HULL_CARDS.find(h=>h.cards.some(c=>c.id===id)).id;
    const ship={...g.ship,hullId,bells:structuredClone(g.ship.bells),quarry:mark.id};
    ship.bells.builds[hullId]={...fittedDeck(ship),tuned:id};
    if(id==='stormPump') ship.damage=[false,true,true];
    ship.battle=makeContact(ship,mark,123);
    const {state,rig}=resume(ship);
    const turn=(keys.length?keys:[id]).reduce((o,key,i)=>put(o,i,SHIP.includes(key)?aboard(key):pick(key)),initial());
    const tuned=plot(state,turn,rig);
    const base=plot({...state,fit:{...state.fit,tuned:null}},turn,rig);
    assert.equal(tuned?.reason,'',id);
    assert.equal(base?.reason,'',id);
    const {events,used,next}=tuned;
    const cardGuard=p=>p.events[3].guard-p.cover;
    return {events,used,carry:next.carry,extra:tuned.dealt-base.dealt,guard:cardGuard(tuned)-cardGuard(base),saved:base.used-used};
  }

  const tack=run('veilTurn');
  assert.deepEqual([tack.used,tack.guard],[0,4]);
  const deadeye=run('bullseye','right','bullseye');
  assert.deepEqual([deadeye.extra,deadeye.events[1].shot.rake,deadeye.events[1].cmd.half],[3,true,undefined]);
  const cross=run('crossfire','crossfire','iron');
  assert.deepEqual([cross.extra,cross.saved],[3,1]);
  const skip=run('reefSkip','reefSkip','grape');
  assert.deepEqual([skip.guard,skip.events[1].cmd.silent],[4,true]);
  const tow=run('towline','left','towline','iron');
  assert.deepEqual([tow.extra,tow.events[2].before],[7,10]);
  const dive=run('dive');
  assert.deepEqual([dive.used,dive.guard,dive.events[0].cmd.guard,dive.events[0].bonus],[0,2,5,7]);
  const pump=run('stormPump');
  assert.deepEqual([pump.used,pump.events[0].fixed],[0,['guns','bow']]);
  const volley=run('aftershock','roundShot','aftershock');
  assert.deepEqual([volley.extra,volley.carry.assist],[5,1]);
  const wall=run('ironWall');
  assert.deepEqual([wall.used,wall.carry.guard],[0,6]);
  const teeth=run('ironTeeth');
  assert.deepEqual([teeth.used,teeth.extra],[1,3]);
  const veil=run('smokeVeil','smokeVeil','grape','lanternRaid');
  assert.deepEqual(veil.events.slice(1,3).map(e=>[e.cmd.silent,e.wake]),[[true,0],[true,0]]);
  const raid=run('lanternRaid');
  assert.deepEqual([raid.extra,raid.events[0].cmd.range,raid.events[0].shot.hits],[4,undefined,true]);
  const signal=run('fleetSignal');
  assert.deepEqual([signal.events[0].bonus,signal.carry.assist],[6,2]);
  const march=run('countermarch');
  assert.deepEqual([march.used,march.carry.guard],[0,10]);
  assert.deepEqual(checked,new Set(HULL_CARDS.flatMap(h=>h.cards.map(c=>c.id))));
});
