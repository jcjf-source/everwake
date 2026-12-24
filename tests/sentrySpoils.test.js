/** What a sentry of the Reach pays a captain whose land deck is already full. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { launchFixture, issueOrder } from '../tools/sim/shoreFixtures.mjs';
import { createTurnSystem } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { battleChoice } from '../tools/sim/policy.mjs';
import { serializeGame } from '../src/systems/persistence.js';
import { scenePick, sceneProblem } from '../src/systems/sites.js';
import { pickContextOf } from '../src/systems/rewards.js';
import { FULL_DECK, deckCards, deckSize, isHoned } from '../src/systems/deck.js';
import { TECHNIQUE_IDS } from '../src/data/battleCards.js';
import { pickView, pickedLines } from '../src/ui/eventText.js';

const {shore,resume}=launchFixture();
const turns=createTurnSystem({reactions:createCombatReactions()});
const clone=g=>resume(serializeGame(g));

function win(index,cards) {
  const g=shore(1,index);
  g.player.deck={techniques:TECHNIQUE_IDS.slice(0,Math.max(0,cards-deckSize(g))),honed:[],cut:{}};
  g.progress.techniques=[...new Set([...g.progress.techniques,...TECHNIQUE_IDS.slice(0,30)])];
  g.player.maxHealth=g.player.health=400;
  issueOrder(g,'site.'+index);
  for(let i=0;i<400 && g.battle;i++) assert.ok(turns.perform(g,battleChoice(g,{spend:'free'})).ok);
  assert.equal(g.battle,null);
  assert.ok(g.scene,'the fight pays something');
  return g;
}
const take=(g,choice)=>{
  const r=turns.perform(g,{type:'eventPick',choice});
  assert.ok(r.ok,r.reason);
  return r.events.find(e=>e.type==='rewardPicked');
};

test('a sentry offers a full deck a swap, a hone or silver, and each does just what it says',()=>{
  for(const index of [1,2]) {
    const won=win(index,FULL_DECK);
    const {pool,choices}=scenePick(won);
    assert.equal(pool,'sentry');
    assert.deepEqual(choices.map(c=>Object.keys(c)[0]),['swap','hone','silver']);
    const [{swap,for:out},{hone},{silver}]=choices;

    const v=pickView(scenePick(won),pickContextOf(won));
    assert.match(v.choices[0].text,/ for /);
    assert.match(v.choices[0].detail,/leaves your deck/);
    assert.equal(v.choices[2].text,'+'+silver+' silver');
    assert.doesNotMatch(JSON.stringify(v),/undefined|NaN/);

    const swapped=clone(won),had=deckCards(swapped)[out];
    assert.equal(pickedLines(take(swapped,0)).length,1);
    assert.equal(deckSize(swapped),deckSize(won));
    assert.equal(deckCards(swapped)[out]??0,had-1);
    assert.ok(deckCards(swapped)[swap]>0);
    assert.equal(swapped.scene,null);

    const honed=clone(won);
    take(honed,1);
    assert.ok(isHoned(honed,hone));
    assert.equal(deckSize(honed),deckSize(won));

    const paid=clone(won);
    take(paid,2);
    assert.equal(paid.ship.bank,won.ship.bank+silver);
    assert.ok(clone(paid));

    const none=clone(won);
    take(none,null);
    assert.equal(none.ship.bank,won.ship.bank);
  }
});

test('a smaller deck is paid as before, and a last guard or captain always teaches',()=>{
  assert.notEqual(scenePick(win(2,FULL_DECK-1)).pool,'sentry');
  assert.equal(scenePick(win(3,FULL_DECK+4)).pool,'technique');
});

test('a save cannot claim silver no sentry pays, or a swap for a card that is not there',()=>{
  const g=win(1,FULL_DECK);
  assert.equal(sceneProblem(g.scene,g),null);
  const bad=change=>{const s=structuredClone(g.scene);change(s.pick);return sceneProblem(s,g);};
  assert.match(bad(p=>{p.choices[2].silver=5000;}),/silver/);
  assert.match(bad(p=>{p.choices[0].for='nothing';}),/not in the deck/);
  assert.ok(bad(p=>{p.choices[0].for=p.choices[0].swap;}));
  assert.ok(bad(p=>{p.pool='technique';}));
});
