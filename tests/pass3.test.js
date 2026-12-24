/**
 * Pass 3 unit tests:
 *  - Side-belt Pouch (charged cards out of draw pile, playable via pouch action)
 *  - New battle rules (burnPlus, spellHush, followUpDraw), Discipline capstones, Background rules
 *  - Expanded gear affixes (ashen, hush, clarity), ashStaff loot filter, archetype relics
 *  - Sanctuary Armory, Forge (salvage/temper), repeatable Insight requisitions
 *  - Skip-technique compensation (+2 HP, +2 Insight) and campfire Cut option
 */
import { keepersOf } from '../src/systems/keepers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem, setOut } from '../src/core/game.js';
import { createBattle, restoreBattle, NO_RULES } from '../src/systems/battle.js';
import { battleRulesOf, createCombatReactions } from '../src/systems/battleFlow.js';
import { battlePouchButtons, turnIsSpent } from '../src/ui/battleText.js';
import { MASTERY } from '../src/data/expeditionTuning.js';
import { BACKGROUNDS, backgroundRulesOf } from '../src/data/wanderer.js';
import { GEAR_AFFIXES } from '../src/data/gearAffixes.js';
import { rollGear } from '../src/data/gearLoot.js';
import { RELICS, validateRelic } from '../src/data/relics.js';
import { relicIcon } from '../src/ui/iconArt.js';
import { itemDef, gearKey } from '../src/data/items.js';
import { addItem, countOf, equippedIn } from '../src/systems/inventory.js';
import { gainRelic, slottedRelics } from '../src/systems/relics.js';
import {
  equipAtSanctuary, unequipAtSanctuary, slotRelicAtSanctuary,
  salvageAtSanctuary, temperAtSanctuary, buyRequisition, armoryView, requisitionView,
} from '../src/systems/sanctuaryPrep.js';
import { offerSpoils, pickReward } from '../src/systems/sites.js';
import { pickView } from '../src/ui/eventText.js';
import { restoreGame, serializeGame } from '../src/systems/persistence.js';
import { finishExpedition } from '../src/systems/expedition.js';
import { hex } from '../src/world/hex.js';
import { asciiGame } from './helpers/asciiMap.js';

const SEED = 9001;
const O = hex(2, 2);
const wolf = (id = 1, over = {}) => ({ id, type: 'wolf', home: hex(3, 2), ...over });

test('side-belt Pouch keeps charged cards out of draw pile and plays cleanly via pouch action', () => {
  const b = createBattle({
    seedNumber: SEED,
    origin: O,
    player: {
      health: 14, maxHealth: 24, attack: 5, defense: 1,
      cards: { slash: 5 },
      pouch: [{ id: 'herbalSurge', charges: 2 }, { id: 'smokeBomb', charges: 1 }],
    },
    enemies: [wolf(1)],
  });
  assert.equal(b.hand().length, 4);
  assert.equal(b.drawCount(), 1);
  assert.ok(b.hand().every((id) => id === 'slash'), 'pouch cards do not dilute hand');
  assert.deepEqual(b.pouchCards().map((c) => [c.index, c.id, c.charges]), [[0, 'herbalSurge', 2], [1, 'smokeBomb', 1]]);

  const beltBtns = battlePouchButtons(b, null);
  assert.equal(beltBtns.length, 2);
  assert.equal(beltBtns[0].enabled, true);

  // Play Herbal Surge from the belt: heals 4, blocks 4, spends 1 energy & 1 charge.
  const r = b.act({ type: 'pouch', index: 0 });
  assert.equal(r.ok, true, r.reason);
  assert.equal(b.player().health, 18);
  assert.equal(b.player().block, 4);
  assert.equal(b.player().energy, 2);
  assert.deepEqual(b.charged(), [{ id: 'herbalSurge', charges: 1 }, { id: 'smokeBomb', charges: 1 }]);

  // Round-trip save/restore mid-battle preserves side-belt state identically.
  const saved = b.serialize();
  const back = restoreBattle(saved, SEED);
  assert.ok(back.ok, back.error);
  assert.deepEqual(back.battle.serialize(), saved);

  // Play Smoke Bomb from the belt: flees immediately and spends its last charge.
  const flee = back.battle.act({ type: 'pouch', index: 1 });
  assert.equal(flee.outcome, 'fled');
  assert.ok(flee.events.some((e) => e.type === 'battleCardSpent' && e.card === 'smokeBomb'));
  assert.deepEqual(back.battle.pouchCards().map((c) => c.id), ['herbalSurge']);
});

test('turnIsSpent: a 0-cost Smoke Bomb on the belt doesn’t keep End turn from being lit when the turn is used up', () => {
  const b = createBattle({
    seedNumber: SEED,
    origin: O,
    player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards: { slash: 3 }, pouch: [{ id: 'smokeBomb', charges: 1 }] },
    enemies: [wolf(1, { health: 40, maxHealth: 40 })],
  });
  // Two cards played, and a third in hand that can't be: the bar is still to use, so the turn is not spent.
  for (let i = 0; i < 2; i++) b.act({ type: 'card', index: 0, target: 1 });
  assert.equal(b.check({ type: 'card', index: 0, target: 1 }).reason, 'cardLimit');
  assert.equal(turnIsSpent(b), false, 'the bar is free');
  b.act({ type: 'guard' });
  assert.equal(turnIsSpent(b), true);
});

test('burnPlus, spellHush, followUpDraw rules, discipline capstones and background rules work', () => {
  // Discipline capstones: burn -> burnPlus: 2, followUp -> followUpDraw: 1.
  assert.deepEqual(MASTERY.disciplines.burn, { burnPlus: 2 });
  assert.deepEqual(MASTERY.disciplines.followUp, { followUpDraw: 1 });

  // Burn+ adds to applied Burn.
  const burnBattle = createBattle({
    seedNumber: SEED, origin: O,
    player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards: { brand: 5 } },
    enemies: [wolf(1, { health: 40, maxHealth: 40 })],
    rules: { ...NO_RULES, burnPlus: 2 },
  });
  const br = burnBattle.act({ type: 'card', index: 0, target: 1 });
  assert.equal(br.ok, true);
  assert.equal(burnBattle.enemies()[0].burn, 4, 'Brand (2) + burnPlus (2) = 4');

  // spellHush reduces Wake noise of loud spells (spark loud: 1 -> 0).
  const hushBattle = createBattle({
    seedNumber: SEED, origin: O,
    player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards: { spark: 5 } },
    enemies: [wolf(1, { health: 40, maxHealth: 40 })],
    rules: { ...NO_RULES, spellHush: 1 },
  });
  hushBattle.act({ type: 'card', index: 0, target: 1 });
  assert.equal(hushBattle.noise(), 0, 'spellHush 1 silences loud 1 Spark');

  // followUpDraw draws 1 card on the first Follow-up attack after the first strike.
  const fuBattle = createBattle({
    seedNumber: SEED, origin: O,
    player: { health: 24, maxHealth: 24, attack: 4, defense: 1, cards: { slash: 3, pressOn: 3 } },
    enemies: [wolf(1, { health: 60, maxHealth: 60 })],
    rules: { ...NO_RULES, followUpDraw: 1, firstQuick: 1 }, // (three cards in the turn: the first doesn't count)
  });
  const d = fuBattle.serialize();
  d.hand = ['slash', 'pressOn', 'pressOn'];
  d.draw = ['slash', 'slash'];
  d.discard = [];
  const fb = restoreBattle(d, SEED).battle;
  fb.act({ type: 'card', index: 0, target: 1 }); // slash -> struck = 1, hand len = 2
  assert.equal(fb.hand().length, 2);
  const fu1 = fb.act({ type: 'card', index: 0, target: 1 }); // pressOn -> first follow-up draws 1
  assert.ok(fu1.events.some((e) => e.type === 'battleDraw' && e.drawn === 1));
  assert.equal(fb.hand().length, 2, '1 played + 1 drawn = 2');
  const fu2 = fb.act({ type: 'card', index: 0, target: 1 }); // second pressOn -> struck was 2, no extra draw
  assert.ok(!fu2.events.some((e) => e.type === 'battleDraw'));

  // Every background defines signature rules (combat rules folded into battleRulesOf, or post-battle heal for Hardy).
  const { game } = asciiGame(['S . . .', '. . . .']);
  for (const bg of BACKGROUNDS) {
    assert.ok(Object.keys(backgroundRulesOf(bg.id)).length > 0, bg.id);
    game.player.background = bg.id;
    const rules = battleRulesOf(game);
    for (const [k, v] of Object.entries(bg.rules)) if (k in rules) assert.ok(rules[k] >= v, `${bg.id} ${k}`);
  }
});

test('expanded gear affixes, ashStaff loot filter, and new archetype relics are valid', () => {
  for (const id of ['ashen', 'hush', 'clarity']) assert.ok(GEAR_AFFIXES[id], id);
  const staff = itemDef(gearKey('ashStaff', ['ashen', 'hush']));
  assert.deepEqual(staff.rules, { burnPlus: 1, spellHush: 1 });

  // Random gear rolls for ashStaff never roll keen or serrated.
  for (let i = 0; i < 400; i++) {
    const piece = rollGear(i + 1, 'deep', { slot: 'weapon', atLeast: 2 });
    const def = itemDef(piece);
    if (def.base === 'ashStaff') {
      const ids = (def.affixes ?? []).map((a) => a.id);
      assert.ok(!ids.includes('keen') && !ids.includes('serrated'), `dead blade affix on ${piece}`);
    }
  }

  for (const id of ['cinderGlass', 'hushBell', 'windVane']) {
    assert.deepEqual(validateRelic(RELICS[id]), [], id);
    assert.ok(relicIcon(id).length > 20, `${id} has icon`);
  }
});

test('Sanctuary Armory, Forge (salvage/temper), and repeatable Insight requisitions work and round-trip', () => {
  const world = createWorld('everwake', 40);
  const game = createGame(world);
  // End expedition 1 by return so we are at Sanctuary.
  finishExpedition(game, { type: 'returned', number: 1 });
  game.progress.insight = 100;
  addItem(game.player.inventory, 'wood', 3);
  addItem(game.player.inventory, 'stone', 4);
  const spare = gearKey('shortSword', ['keen']);
  addItem(game.player.inventory, spare, 1);
  gainRelic(game, 'cinderGlass');
  gainRelic(game, 'hushBell');
  gainRelic(game, 'windVane'); // 3rd relic starts unslotted

  // Equip spare gear and swap relics at Sanctuary.
  assert.equal(equipAtSanctuary(game, spare).ok, true);
  assert.equal(equippedIn(game.player.inventory, 'weapon'), spare);
  assert.equal(slotRelicAtSanctuary(game, 0, 'cinderGlass', false).ok, true);
  assert.equal(slotRelicAtSanctuary(game, 2, 'windVane', true).ok, true);
  assert.deepEqual(slottedRelics(game), ['hushBell', 'windVane']);

  // Temper worn weapon: upgrades keen:1 -> keen:2!
  const beforeInsight = game.progress.insight;
  game.progress.insight = 0;
  const preview = armoryView(game).worn.find((w) => w.slot === 'weapon');
  assert.equal(preview.temper.reason, 'tooCostly');
  assert.equal(preview.preview, 'shortSword+keen:2');
  game.progress.insight = beforeInsight;
  const temp = temperAtSanctuary(game, 'weapon');
  assert.equal(temp.event.to, preview.preview);
  assert.equal(temp.ok, true, temp.reason);
  assert.equal(equippedIn(game.player.inventory, 'weapon'), 'shortSword+keen:2');
  assert.equal(game.progress.insight, beforeInsight - 20);

  // The starting kit is given again on every setting out, so it salvages for nothing at all.
  assert.equal(salvageAtSanctuary(game, 'huntingKnife').reason, 'startingKit');
  assert.equal(countOf(game.player.inventory, 'huntingKnife'), 1);
  assert.equal(armoryView(game).carried.find((c) => c.item === 'huntingKnife').salvage.reason, 'startingKit');

  // Salvage a spare sword into wood, stone, and insight.
  addItem(game.player.inventory, 'shortSword', 1);
  const prevWood = countOf(game.player.inventory, 'wood');
  const prevIns = game.progress.insight;
  const sal = salvageAtSanctuary(game, 'shortSword');
  assert.equal(sal.ok, true, sal.reason);
  assert.equal(countOf(game.player.inventory, 'shortSword'), 0);
  assert.equal(countOf(game.player.inventory, 'wood'), prevWood + 1);
  assert.equal(game.progress.insight, prevIns + 3);

  // Repeatable Insight requisitions: materials, smokeBomb onto belt, honeMastery.
  game.progress.mastered = ['rend'];
  assert.equal(buyRequisition(game, 'materials').ok, true);
  assert.equal(buyRequisition(game, 'smokeBomb').ok, true);
  assert.equal(game.player.pouch.some((c) => c.id === 'smokeBomb'), true);
  game.enemies.kill(keepersOf(game)[0]);
  assert.equal(buyRequisition(game, 'honeMastery').ok, true);
  assert.deepEqual(game.progress.honedMastery, ['rend']);

  // Views & save round-trip pass cleanly.
  assert.ok(armoryView(game).worn.length === 4);
  // The pouch's better cards are sold for insight too (2026-12-18).
  assert.deepEqual(requisitionView(game).map((r) => [r.id, r.cost]), [['materials', 15], ['smokeBomb', 10], ['herbalSurge', 15], ['wardStone', 25], ['keenOil', 30], ['sleepDust', 30], ['honeMastery', 35]]);
  const saved = serializeGame(game, { savedAt: 'test' });
  const restored = restoreGame(JSON.parse(JSON.stringify(saved)), { radius: 40, makeWorld: () => world });
  assert.ok(restored.ok, restored.error);

  // Requisitioned materials survive setOut even after a defeat.
  assert.equal(setOut(game).ok, true);
  finishExpedition(game, { type: 'defeated', at: world.sanctuary, number: 2 });
  game.progress.insight = 30;
  assert.equal(buyRequisition(game, 'materials').ok, true);
  assert.equal(setOut(game).ok, true);
  assert.equal(countOf(game.player.inventory, 'wood'), 3);
  assert.equal(countOf(game.player.inventory, 'stone'), 3);
  assert.equal(countOf(game.player.inventory, 'herbs'), 2);
});

test('skipping a post-fight technique pick grants +2 HP and +2 Insight', () => {
  const { game } = asciiGame(['S . . .', '. . . .']);
  game.player.health = 15;
  const beforeInsight = game.progress.insight;
  const offered = offerSpoils(game);
  assert.ok(offered.length > 0 && game.scene?.pick?.pool === 'technique');

  const view = pickView(game.scene.pick, { known: () => true, charges: () => 1, pouchFull: false });
  assert.match(view.skip.text, /\+2 health, \+2 insight/);

  const events = pickReward(game, null);
  assert.equal(game.player.health, 17);
  assert.equal(game.progress.insight, beforeInsight + 2);
  assert.deepEqual(events[0].applied, [{ kind: 'skipSpoils', heal: 2, insight: 2 }]);
  assert.equal(game.scene, null);
});
