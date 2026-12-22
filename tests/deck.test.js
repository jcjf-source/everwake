/**
 * The run deck (systems/deck.js): techniques picked up, cards honed and cut,
 * the picks that offer them at sites, what is learned for good, and saves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hex } from '../src/world/hex.js';
import { BATTLE_CARDS, TECHNIQUE_IDS, TECHNIQUES_START, RARITIES, cardTags } from '../src/data/battleCards.js';
import { EVENTS } from '../src/data/events.js';
import {
  MIN_DECK, ASIDE_MAX, deckCards, deckList, deckSize, drawDeckPick, takeDeckChoice, honeable, cuttable, isHoned,
  knownTechniques, learnableTechniques, teachTechnique, deckProblem, techniquesProblem, deckChoiceProblem, deckBuilds, buildLean,
  asideList, asidePlace, checkSetAside, activeDeckBuilds,
} from '../src/systems/deck.js';
import { drawPick, choiceKind, takeChoice, pickContextOf } from '../src/systems/rewards.js';
import { scenePick, sceneProblem } from '../src/systems/sites.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createCombatReactions } from '../src/systems/battleFlow.js';
import { createWorld } from '../src/world/world.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { inventoryView } from '../src/systems/items.js';
import * as eventText from '../src/ui/eventText.js';
import { describeEvent } from '../src/ui/clockText.js';
import { asciiGame } from './helpers/asciiMap.js';
import { winBattle } from './helpers/battle.js';

const MAP = [
  'S . . . . . . . . . . .',
  '. . . . . . . . . . . .',
  '. . . . . . . . . . . .',
  '. . . . . . . . . . . .',
];
/** A shrine beside the player, holding event `id`. */
function setup(id, type = 'shrine') {
  const { game, world } = asciiGame(MAP);
  world.setPoi(hex(3, 1), type, 1, 'A place');
  game.player.position = hex(2, 1);
  game.memory.observe(game.player.position, 8);
  if (id) game.changes.recordSiteEvent(hex(3, 1), id, 1);
  return { game, world, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}
const enter = (turns, game) => turns.perform(game, { type: 'interact', at: hex(3, 1) });
const choose = (turns, game, option) => turns.perform(game, { type: 'eventChoose', option });
const take = (turns, game, choice) => turns.perform(game, { type: 'eventPick', choice });
const hash = (n) => (n * 2654435761) >>> 0;

test('the deck is the gear\'s cards, less the cut, plus the techniques; honing is by card', () => {
  const { game } = setup();
  assert.deepEqual(game.player.deck, { techniques: [], honed: [], cut: {} });
  assert.deepEqual(deckCards(game), { slash: 3, lunge: 1, brace: 3, dodge: 1 });
  assert.equal(deckSize(game), 8);
  game.progress.mastered = ['rend'];
  takeDeckChoice(game, { technique: 'rend' });
  takeDeckChoice(game, { technique: 'rend' });
  takeDeckChoice(game, { hone: 'slash' });
  takeDeckChoice(game, { cut: 'brace' });
  takeDeckChoice(game, { cut: 'rend' });
  assert.deepEqual(game.player.deck, { techniques: ['rend'], honed: ['slash'], cut: { brace: 1 } });
  assert.deepEqual(deckCards(game), { slash: 3, lunge: 1, brace: 2, dodge: 1, rend: 1 });
  assert.deepEqual(deckList(game).map((c) => [c.id, c.count, c.honed, c.kind]), [
    ['slash', 3, true, 'gear'], ['lunge', 1, false, 'gear'], ['brace', 2, false, 'gear'], ['dodge', 1, false, 'gear'], ['rend', 1, false, 'technique'],
  ]);
  assert.ok(isHoned(game, 'slash') && !honeable(game).includes('slash') && honeable(game).includes('rend'));
  // The Pack dialog's view carries it.
  const v = inventoryView(game);
  assert.deepEqual([v.deckSize, v.deck.length], [8, 5]);
  // A deck is never cut below MIN_DECK cards.
  for (const id of ['slash', 'slash', 'brace']) takeDeckChoice(game, { cut: id });
  assert.equal(deckSize(game), MIN_DECK);
  assert.equal(MIN_DECK, 5);
  assert.deepEqual(cuttable(game), []);
  assert.deepEqual(drawDeckPick(game, 'cut', hash), []);
});

test('picks are drawn by rarity: commons most, and the rare more the further out', () => {
  const { game } = setup();
  game.progress.techniques = [...TECHNIQUE_IDS];
  const count = (tier) => {
    const seen = Object.fromEntries(RARITIES.map((r) => [r, 0]));
    for (let s = 0; s < 600; s++) {
      const picks = drawDeckPick(game, 'technique', (i) => Math.imul(s * 31 + i + 1, 0x9e3779b1) >>> 0, 0, tier);
      assert.equal(new Set(picks.map((c) => c.technique)).size, 3, 'none twice');
      for (const c of picks) seen[BATTLE_CARDS[c.technique].rarity] += 1;
    }
    return seen;
  };
  const inner = count(0);
  const deep = count(2);
  const pool = (r) => TECHNIQUE_IDS.filter((id) => BATTLE_CARDS[id].rarity === r).length;
  // Card for card, a common is offered far more than a legendary.
  assert.ok(inner.common / pool('common') > 8 * (inner.legendary / pool('legendary')), JSON.stringify(inner));
  assert.ok(inner.common > inner.rare && inner.rare > inner.legendary);
  assert.ok(deep.legendary > inner.legendary && deep.epic > inner.epic && deep.common < inner.common, JSON.stringify([inner, deep]));
});

test('picks lean towards the build the deck already holds', () => {
  const { game } = setup();
  game.progress.techniques = [...TECHNIQUE_IDS];
  const share = (tag) => {
    let hits = 0; let all = 0;
    for (let s = 0; s < 800; s++) {
      for (const c of drawDeckPick(game, 'technique', (i) => Math.imul(s * 31 + i + 1, 0x9e3779b1) >>> 0, 0, 1)) {
        all += 1;
        if (cardTags(c.technique).includes(tag)) hits += 1;
      }
    }
    return hits / all;
  };
  // Keep the same eligible pool for both measurements, even after taking a copy.
  game.progress.mastered = ['rend', 'openVein'];
  const plain = share('bleed');
  assert.deepEqual(deckBuilds(game), {}, 'a new run deck holds no build');
  for (const id of ['rend', 'openVein']) takeDeckChoice(game, { technique: id });
  assert.deepEqual(deckBuilds(game), { bleed: 2 });
  assert.equal(buildLean('twistBlade', deckBuilds(game)), 2);
  assert.equal(buildLean('brace', deckBuilds(game)), 0);
  const leaning = share('bleed');
  assert.ok(leaning > plain * 1.4, `Bleed turns up more once the deck bleeds: ${plain.toFixed(2)} → ${leaning.toFixed(2)}`);
  assert.ok(leaning < 0.9, 'but the rest still turn up');
  assert.deepEqual(cardTags('twistBlade'), ['bleed']);
  assert.deepEqual(cardTags('slash'), []);
  assert.ok(cardTags('pressOn').includes('followUp'));
});

test('picks: three techniques from those known, up to three cards to hone or to cut, none twice', () => {
  const { game } = setup();
  const techniques = drawPick(game, 'technique', 'inner', hash);
  assert.equal(techniques.length, 3);
  assert.ok(techniques.every((c) => choiceKind(c) === 'technique'));
  assert.ok(techniques.slice(0, 2).every((c) => TECHNIQUES_START.includes(c.technique)), 'two that are known');
  // The last is one not met before, of a tier the ground allows; taking it learns it for good.
  const fresh = techniques[2].technique;
  assert.ok(!TECHNIQUES_START.includes(fresh) && BATTLE_CARDS[fresh].tier === 1, 'and one to find, of the first tier in the Inner Wilds');
  assert.ok(drawPick(game, 'technique', 'deep', hash).every((c) => BATTLE_CARDS[c.technique].tier <= 3));
  const before = knownTechniques(game).length;
  const probe = setup().game;
  assert.deepEqual(takeDeckChoice(probe, { technique: fresh }), { kind: 'technique', card: fresh, learned: true });
  assert.ok(knownTechniques(probe).includes(fresh) && knownTechniques(probe).length === before + 1);
  assert.throws(() => takeDeckChoice(probe, { technique: fresh }), /another copy/);
  takeDeckChoice(probe, { cut: fresh });
  assert.deepEqual(takeDeckChoice(probe, { technique: fresh }), { kind: 'technique', card: fresh }, 'known now: nothing more to learn');
  assert.equal(new Set(techniques.map((c) => c.technique)).size, 3);
  assert.deepEqual(drawPick(game, 'technique', 'inner', hash), techniques, 'seeded');
  const hone = drawPick(game, 'hone', 'inner', hash);
  assert.ok(hone.length === 3 && hone.every((c) => choiceKind(c) === 'hone' && game.player.deck && deckCards(game)[c.hone] > 0));
  const cut = drawPick(game, 'cut', 'inner', hash);
  assert.ok(cut.length === 3 && cut.every((c) => choiceKind(c) === 'cut'));
  // Taking one says what it did.
  assert.deepEqual(takeChoice(game, hone[0]), { applied: { kind: 'hone', card: hone[0].hone }, events: [], found: {} });
  assert.equal(eventText.describeApplied({ kind: 'hone', card: 'slash' }), 'Slash is honed for this expedition: Strike, +3 attack.');
  assert.equal(eventText.describeApplied({ kind: 'technique', card: 'rend' }), 'Rend joins your deck for this expedition');
  assert.equal(eventText.describeApplied({ kind: 'cut', card: 'brace' }), 'You put Brace out of your deck');
  // The pick panel says what each choice is.
  const ctx = pickContextOf(game);
  assert.deepEqual(eventText.choiceText({ technique: 'rend' }, ctx), { text: 'Rend · 1 energy', detail: 'Strike, and Bleed 3.' });
  // A hone says only what changes, in numbers (the card shows the rest).
  assert.deepEqual(eventText.choiceText({ hone: 'brace' }, ctx), { text: 'Hone Brace', detail: `Block ${BATTLE_CARDS.brace.block} → ${BATTLE_CARDS.brace.plus.block}` });
  assert.equal(eventText.choiceText({ cut: 'lunge' }, ctx).text, 'Cut Lunge');
  assert.match(eventText.pickView({ pool: 'technique', choices: techniques }, ctx).text, /technique/);
  // A choice in a saved pick must fit the deck.
  assert.equal(deckChoiceProblem({ hone: hone[0].hone }, game), 'a pick offers a card that can’t be honed', 'already honed');
  assert.equal(deckChoiceProblem({ cut: 'cleave' }, game), 'a pick names a card that is not in the deck');
  assert.equal(deckChoiceProblem({ technique: 'slash' }, game), 'a pick offers an unknown technique');
});

test('at a site: a shrine hones a card, teaches a technique for good, and a bare stone cuts one', () => {
  for (const id of ['shrineWardensForms', 'shrineBareStone', 'campPracticePost', 'campDrillBook', 'caveQuietLedge']) assert.ok(EVENTS.byId[id], id);
  let { game, turns } = setup('shrineWardensForms');
  enter(turns, game);
  let r = choose(turns, game, 0); // Work through the forms
  assert.ok(r.ok, r.reason);
  assert.deepEqual([scenePick(game).pool, scenePick(game).choices.length], ['hone', 3]);
  const honed = scenePick(game).choices[2].hone;
  r = take(turns, game, 2);
  assert.deepEqual(game.player.deck.honed, [honed]);
  assert.deepEqual(r.events[0].applied, [{ kind: 'hone', card: honed }]);
  assert.equal(game.scene, null);

  // Teach: one technique not yet known, kept for good; the readout says so.
  ({ game, turns } = setup('shrineWardensForms'));
  enter(turns, game);
  r = choose(turns, game, 1); // Study the last figure
  const learned = r.events.find((e) => e.type === 'techniqueLearned');
  assert.ok(learned && !TECHNIQUES_START.includes(learned.technique));
  assert.deepEqual(knownTechniques(game), [...TECHNIQUES_START, learned.technique]);
  assert.ok(BATTLE_CARDS[learned.technique].tier <= 2, 'the Inner Wilds teach up to the second tier');
  assert.deepEqual(r.events[0].applied.at(-1), { kind: 'teach', technique: learned.technique });
  assert.equal(describeEvent(learned), `You learn ${BATTLE_CARDS[learned.technique].name}: it can turn up after your fights from now on`);
  // What is learned survives the expedition's end and widens the pick; the run deck does not.
  takeDeckChoice(game, { technique: 'rend' });
  game.player.position = { ...game.world.sanctuary };
  assert.ok(turns.perform(game, { type: 'return' }).ok);
  setOut(game);
  assert.deepEqual(game.player.deck, { techniques: [], honed: [], cut: {} }, 'a new expedition starts with the gear\'s cards');
  assert.ok(knownTechniques(game).includes(learned.technique));
  // Farther out everything can be taught; with nothing left, nothing is.
  assert.equal(learnableTechniques(game, 2).length, TECHNIQUE_IDS.length - TECHNIQUES_START.length - 1);
  while (teachTechnique(game, 2, 7)) { /* learn the rest */ }
  assert.deepEqual([...knownTechniques(game)].sort(), [...TECHNIQUE_IDS].sort());
  assert.equal(teachTechnique(game, 2, 7), null);
  assert.equal(eventText.describeApplied({ kind: 'teach', technique: null }), 'There is nothing here you don’t already know');

  // Cut: the bare stone.
  ({ game, turns } = setup('shrineBareStone'));
  enter(turns, game);
  choose(turns, game, 0);
  assert.equal(scenePick(game).pool, 'cut');
  const before = deckSize(game);
  assert.ok(take(turns, game, 0).ok);
  assert.equal(deckSize(game), before - 1);
});

test('the techniques picked up are fought with, and the honed ones play better', () => {
  const { game, turns } = setup();
  takeDeckChoice(game, { technique: 'rend' });
  takeDeckChoice(game, { hone: 'slash' });
  const wolf = game.enemies.add('wolf', hex(3, 1));
  wolf.mode = 'hunting';
  turns.perform(game, { type: 'wait' });
  const b = game.battle;
  assert.ok(b);
  const all = [...b.serialize().draw, ...b.serialize().hand];
  assert.equal(all.length, 9);
  assert.equal(all.filter((id) => id === 'rend').length, 1);
  assert.deepEqual(b.honed(), ['slash']);
  assert.ok(b.handCards().filter((c) => c.id === 'slash').every((c) => c.name === 'Slash+' && c.honed));
  // A win offers a technique; with a Hollow Coin, one more choice.
  winBattle(turns, game, { spoils: 'leave' });
  assert.equal(scenePick(game).choices.length, 3);
  assert.equal(sceneProblem(game.scene, game), null);
});

test('saves: the run deck, the techniques known and a spoils pick under way all round-trip; bad ones are refused', () => {
  const R = 40;
  const world = createWorld('everwake', R);
  const opts = { radius: R, makeWorld: () => world };
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  takeDeckChoice(game, { technique: 'feint' });
  takeDeckChoice(game, { hone: 'brace' });
  takeDeckChoice(game, { cut: 'lunge' });
  teachTechnique(game, 0, 3);
  // A fight, won, leaves its spoils pick up.
  const wolf = game.enemies.list.find((e) => e.type === 'wolf' && !e.site);
  const beside = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([q, r]) => ({ q: wolf.position.q + q, r: wolf.position.r + r }))
    .find((h) => world.isWalkable(h) && !world.poiAt(h) && !game.enemies.at(h));
  game.player.position = beside;
  game.memory.observe(beside, 4);
  wolf.mode = 'hunting';
  turns.perform(game, { type: 'wait' });
  assert.ok(game.battle, 'the wolf engages');
  winBattle(turns, game, { spoils: 'leave' });
  assert.equal(game.scene?.spoils, true);
  const saved = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  assert.deepEqual(saved.player.deck, { techniques: ['feint'], honed: ['brace'], cut: { lunge: 1 } });
  const back = restoreGame(saved, opts);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.game.player.deck, game.player.deck);
  assert.deepEqual(back.game.progress.techniques, game.progress.techniques);
  assert.deepEqual(back.game.scene, game.scene);
  assert.equal(JSON.stringify(serializeGame(back.game, { savedAt: 'x' })), JSON.stringify(saved));
  // Refusals.
  const bad = (change, re) => {
    const data = JSON.parse(JSON.stringify(saved));
    change(data);
    const r = restoreGame(data, opts);
    assert.equal(r.ok, false, String(re));
    assert.match(r.error, re);
  };
  bad((d) => { d.player.deck.techniques = ['slash']; }, /techniques/);
  bad((d) => { d.player.deck.honed = ['fireFlask']; }, /honed/);
  bad((d) => { d.player.deck.cut = { rend: 1 }; }, /cut/);
  bad((d) => { delete d.player.deck; }, /deck/);
  bad((d) => { d.progress.techniques = ['rend']; }, /starting techniques/);
  bad((d) => { d.progress.techniques.push('slash'); }, /techniques/);
  bad((d) => { d.scene.pick.pool = 'cache'; }, /spoils/);
  bad((d) => { d.scene.pick.choices = [{ technique: 'slash' }]; }, /technique/);
  bad((d) => { d.scene.stage = 'choose'; }, /spoils/);
  assert.equal(deckProblem({ techniques: [], honed: [], cut: {} }), null);
  assert.equal(deckProblem({ techniques: [], honed: [], cut: {}, aside: ['slash'] }), null);
  assert.match(deckProblem({ techniques: [], honed: [], cut: {}, aside: ['slash', 'slash', 'slash', 'slash'] }), /set-aside/);
  assert.match(deckProblem({ techniques: [], honed: [], cut: {}, aside: ['fireFlask'] }), /set-aside/);
  assert.equal(techniquesProblem([...TECHNIQUES_START]), null);
});

test('set aside: allowed at camp, attuned waystone, sanctuary or keep; capped at 3 and MIN_DECK; undoable and saved', () => {
  const { game, world } = asciiGame([
    'S . . . . . .',
    '. . . . . . .',
    '. . . . . . .',
  ]);
  world.setPoi(hex(4, 0), 'camp', 1, 'Old camp');
  world.setPoi(hex(6, 0), 'waystone', 1, 'North stone');
  const turns = createTurnSystem({ reactions: createCombatReactions() });

  // Starting on sanctuary: allowed.
  assert.equal(asidePlace(game)?.kind, 'sanctuary');
  const startSize = deckSize(game);
  const startSlash = deckCards(game).slash;
  assert.ok(startSlash >= 2 && startSize >= MIN_DECK + 3);

  // Setting a card aside takes 0 turns and reduces the active deck.
  const turn0 = game.clock.turn;
  let r = turns.perform(game, { type: 'setAside', card: 'slash', aside: true });
  assert.equal(r.ok, true);
  assert.equal(game.clock.turn, turn0);
  assert.equal(deckSize(game), startSize - 1);
  assert.equal(deckCards(game).slash, startSlash - 1);
  assert.deepEqual(asideList(game), ['slash']);
  assert.match(describeEvent(r.events[0]), /set aside/i);

  // Save round-trip preserves set-aside cards (using a real seeded world).
  const rw = createWorld('everwake', 16);
  const rg = createGame(rw);
  assert.equal(turns.perform(rg, { type: 'setAside', card: 'slash', aside: true }).ok, true);
  const saved = serializeGame(rg);
  assert.deepEqual(saved.player.deck.aside, ['slash']);
  const restored = restoreGame(saved, { radius: 16, makeWorld: () => rw });
  assert.ok(restored.ok, restored.error);
  assert.deepEqual(asideList(restored.game), ['slash']);
  assert.equal(deckSize(restored.game), deckSize(rg));

  // Move onto open road: locked, but set-aside card stays out of the deck.
  game.player.position = hex(2, 0);
  assert.equal(asidePlace(game), null);
  assert.equal(checkSetAside(game, 'brace', true).reason, 'notHere');
  assert.equal(checkSetAside(game, 'slash', false).reason, 'notHere');
  assert.deepEqual(asideList(game), ['slash']);

  // Move to unattuned waystone: still locked; once attuned: unlocked.
  game.player.position = hex(6, 0);
  assert.equal(asidePlace(game), null);
  game.zoneProgress.attuned = [hex(6, 0)];
  assert.equal(asidePlace(game)?.kind, 'waystone');

  // Move to camp: unlocked. Add a technique so offer-lean vs in-play builds can be checked.
  game.player.position = hex(4, 0);
  assert.equal(asidePlace(game)?.kind, 'camp');
  takeDeckChoice(game, { technique: 'rend' });
  assert.equal(deckBuilds(game).bleed, 1);

  // Set aside Rend + Brace (reaches cap of 3); 4th is refused.
  assert.equal(turns.perform(game, { type: 'setAside', card: 'rend', aside: true }).ok, true);
  assert.equal(turns.perform(game, { type: 'setAside', card: 'brace', aside: true }).ok, true);
  assert.equal(asideList(game).length, ASIDE_MAX);
  takeDeckChoice(game, { master: 'rend' });
  assert.deepEqual(inventoryView(game).proven, ['rend'], 'the tray shows a proof even with no copy in play');
  assert.equal(turns.perform(game, { type: 'setAside', card: 'brace', aside: true }).reason, 'asideFull');

  // Offer lean still counts set-aside Rend; activeDeckBuilds shows bleed 0 of 1.
  assert.equal(deckBuilds(game).bleed, 1);
  const bleedRow = activeDeckBuilds(game).find((b) => b.tag === 'bleed');
  assert.deepEqual(bleedRow, { tag: 'bleed', active: 0, total: 1 });

  // Bringing Rend back restores it to the active deck.
  r = turns.perform(game, { type: 'setAside', card: 'rend', aside: false });
  assert.equal(r.ok, true);
  assert.equal(deckCards(game).rend, 1);
  assert.match(describeEvent(r.events[0]), /back in your deck/i);

  // inventoryView exposes aside state and active builds.
  const v = inventoryView(game);
  assert.equal(v.asideMax, ASIDE_MAX);
  assert.equal(v.asidePlace?.kind, 'camp');
  assert.deepEqual(v.aside, ['slash', 'brace']);

  // Cutting the last copy of a set-aside card prunes it from aside.
  takeDeckChoice(game, { cut: 'slash' });
  takeDeckChoice(game, { cut: 'slash' });
  takeDeckChoice(game, { cut: 'slash' });
  assert.equal(asideList(game).includes('slash'), false);
});
