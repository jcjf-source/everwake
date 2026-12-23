import test from 'node:test';
import assert from 'node:assert/strict';
import { startAtHarbour } from '../tools/previewReach.js?orders';
import { createTurnSystem } from '../src/core/game.js';
import { fittedDeck, setupFor, canSetDeck } from '../src/bells/armoury.js';
import { opening } from '../src/bells/encounter.js';
import { commands } from '../src/bells/cards.js';
import { trialResult, trialShip } from '../src/bells/shipTrial.js';
import { ROLES } from '../src/bells/roles.js';
import { nextUnownedTier } from '../src/bells/progression.js';
import { HULL_CARDS } from '../src/bells/equipment.js';
import { HULLS } from '../src/data/hulls.js';
import { plot } from '../src/bells/battle.js';
import { example } from '../src/bells/example.js';
import { kind, trade } from '../src/bells/deck.js';
import { deckChoice } from '../tools/browser/mockups/four-bells/workshop.js';
import { rolesPanel, forecastBuild, trialKey, withRole } from '../tools/browser/mockups/four-bells/rolesPanel.js';
import { vignette } from '../tools/browser/mockups/four-bells/illustrations.js';
import { lostGearBook } from '../src/ui/legendBook.js';

const g=startAtHarbour('everwake');
assert.ok(createTurnSystem().perform(g,{type:'fleet',id:'commission'}).ok);
function atYard(hullId=0) {
  const s=structuredClone(g.ship);
  s.hullId=hullId;
  s.fleet=HULLS.map(h=>h.id);
  s.hullWins=HULLS.map(()=>5);
  s.sites.push('pines.3');
  s.bank=0;
  s.chains=HULLS[hullId].tier*2-1;
  const build={...fittedDeck(s),tuned:HULL_CARDS[hullId].cards[1].id};
  const draft={...setupFor(s,s.chains,undefined,build),mods:build.mods};
  return {s,build,draft};
}

test('all 84 tuned card, role and post combinations match the live trial, even with an empty purse',()=>{
  const prints=new Set();
  for(const h of HULLS) {
    const {s,draft}=atYard(h.id);
    const before=structuredClone(s);
    for(const role of ROLES[h.id]) {
      prints.add(vignette(role.card.id));
      for(const tune of HULL_CARDS[h.id].cards) for(const post of [role.post,role.veteran]) {
        const choice={...withRole(draft,role),tuned:tune.id,post};
        const build=deckChoice(choice);
        assert.equal(canSetDeck(s,build),false);
        const {free,cards,total}=forecastBuild(s,choice);
        const {state,rig}=opening(trialShip(s,build));
        const actual=commands(rig,state);
        assert.equal(free,HULLS[h.id].crew-1);
        assert.equal(total,state.deck.cards.length);
        assert.deepEqual(state.deck.hand.map(key=>actual[kind(key)]),cards);
        assert.equal(actual[tune.id].tuned,true);
        assert.equal(state.fit.post,post);
        const page=rolesPanel(s,choice,draft,null);
        assert.doesNotMatch(page,/undefined|NaN|\{power\}|\{heal\}/);
        assert.match(page,/more silver needed/);
        assert.match(page,/Free sea trial/);
        assert.ok(page.includes('data-role="'+role.id+'"'));
      }
    }
    assert.deepEqual(before,s);
  }
  assert.equal(prints.size,21);
});

test('preview, trial and victory share no mutable progress, replay or reward with the campaign',()=>{
  const {s,draft}=atYard();
  const before=structuredClone(s);
  const first=withRole(draft,ROLES[0][0]),second=withRole(draft,ROLES[0][2]);
  const skipper=trialShip(s,deckChoice(first));
  const {state,rig}=opening(skipper);
  const comparison=opening(trialShip(s,deckChoice(second)));
  assert.deepEqual(state.player,comparison.state.player);
  assert.deepEqual(state.enemy,comparison.state.enemy);
  assert.equal(state.deck.seed,comparison.state.deck.seed);
  assert.notDeepEqual(state.deck.hand,comparison.state.deck.hand);
  assert.notEqual(trialKey(s,first),trialKey(s,second));
  assert.notEqual(trialKey(s,first),trialKey(s,{...first,post:'deck'}));
  assert.notEqual(trialKey(s,first),trialKey({...s,bells:{...s.bells,levels:{winches:1}}},first));
  skipper.bells.builds[0].cards.shift();
  skipper.bells.mods.push('eye');
  const history=[];
  assert.equal(trialResult(history),null);
  let next=state;
  while(!next.outcome && history.length<20) {
    const p=plot(next,example(next,rig),rig);
    assert.equal(p.reason,'');
    history.push(p);
    next=p.next;
  }
  const result=trialResult(history);
  assert.equal(result.outcome,'won');
  assert.equal(result.dealt,state.foe);
  assert.equal(result.rounds,history.length);
  assert.equal(result.hull,next.hp);
  assert.ok(result.saved>0);
  assert.deepEqual(opening(trialShip(s,deckChoice(first))).state,state);
  const trials=new Map([[trialKey(s,first),result]]);
  const page=rolesPanel(s,second,draft,first,trials);
  assert.match(page,/Victory · Hook brig/);
  assert.equal(page.match(/trial-result/g).length,1);
  assert.deepEqual(before,s);
});

test('a breached run keeps the warning in the comparison after Wake drops',()=>{
  const {s,draft}=atYard();
  s.wake=96;
  const runner=withRole(draft,ROLES[0][2]);
  const {state,rig}=opening(trialShip(s,deckChoice(runner)));
  const pass=plot(state,{slots:[{id:'redFuse',card:'redFuse'},null,null,null],keep:null},rig);
  assert.equal(pass.reason,'');
  const result=trialResult([pass]);
  assert.equal(result.breaches,1);
  assert.equal(result.wake,28);
  assert.ok(result.taken>=9);
  const summary=new Map([[trialKey(s,runner),result]]);
  assert.match(rolesPanel(s,runner,draft,null,summary),/28 Wake · 1 breach/);
  assert.equal(s.wake,96);
});

test('the role budget deducts the quote and skips tiers where a ship is already berthed',()=>{
  const {s,draft}=atYard();
  const hunter=withRole(draft,ROLES[0][0]);
  s.fleet=[0,1];
  s.bank=120;
  const page=()=>rolesPanel(s,hunter,draft,null);
  assert.equal(nextUnownedTier(s).price,110);
  assert.match(page(),/96 silver left after saving.*110 \(14 short\)/);
  s.fleet.push(2);
  assert.equal(nextUnownedTier(s).price,260);
  assert.match(page(),/260 \(164 short\)/);
  s.bells.roles=['hunter'];
  assert.match(page(),/260 \(140 short\)/);
  s.fleet.push(5);
  assert.equal(nextUnownedTier(s),undefined);
  assert.doesNotMatch(page(),/260 \(/);
  assert.equal(s.bank,120);
});

test('a trial respects training, prize copies and the secure-dock flow',()=>{
  const {s,draft}=atYard();
  const choice=withRole(draft,ROLES[0][1]);
  const build=deckChoice(choice);
  assert.equal(trialShip({...s,shore:null},build),null);
  assert.equal(trialShip({...s,battle:{}},build),null);
  assert.equal(trialShip({...s,dive:{}},build),null);
  assert.equal(trialShip(s,{...build,post:'guns'}),null);
  assert.equal(trialShip({...s,hullWins:[1]},build),null);
  s.bells.learned.push('ghost');
  s.bells.bonus='ghost';
  const {state}=opening(trialShip(s,build));
  assert.ok(state.deck.hand.includes('ghost'));
  assert.ok(state.deck.hand.includes('boardingRun'));
  assert.ok(trade(state.deck,{slots:[],keep:null},'ghost'));
  assert.equal(s.bells.bonus,'ghost');
  assert.equal(s.bells.builds[0],null);
});

test('a chart can be followed before either find, after one and after a prior tide',()=>{
  const {s}=atYard();
  const page=()=>lostGearBook({...g,ship:s});
  assert.match(page(),/data-lead="steps\.0"/);
  assert.match(page(),/data-lead="moss-3"/);
  assert.doesNotMatch(page(),/data-lead="vigil\.0"/);
  s.sites.push('steps.0');
  assert.doesNotMatch(page(),/data-lead="steps\.0"/);
  assert.match(page(),/Drowned grapnel · 1\/2/);
  s.taken.push('moss-3');
  assert.match(page(),/Drowned grapnel · Recovered/);
  s.season=1;
  s.taken=[];
  s.sites=[];
  s.bells.mods.push('grapple');
  assert.doesNotMatch(page(),/data-lead="moss-3"/);
});
