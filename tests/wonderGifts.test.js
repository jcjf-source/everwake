import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/world/world.js';
import { createGame, createTurnSystem } from '../src/core/game.js';
import { ITEMS, ITEM_IDS, LANDMADE_IDS, gearKey, rarityOf } from '../src/data/items.js';
import { GEAR_LOOT } from '../src/data/gearLoot.js';
import { WILDSONGS } from '../src/data/wildsongs.js';
import { serializeGame, restoreGame } from '../src/systems/persistence.js';
import { addItem, equip, countOf } from '../src/systems/inventory.js';
import { songBattleRules, songRulesOf, verseWorn } from '../src/systems/wildsongs.js';
import { wonderGift } from '../src/systems/wonders.js';
import { battleRulesOf } from '../src/systems/battleFlow.js';
import { nextTemperedId, salvageYieldOf } from '../src/systems/sanctuaryPrep.js';
import { bonusText, verseText } from '../src/ui/itemText.js';
import { spoilsOf } from '../src/ui/spoils.js';
import { battleSongPills, songbook } from '../src/ui/wildsongText.js';
import { nextWonderAction } from './helpers/wonders.js';

const world = createWorld('everwake', 85);
const at = (country, index = 0) => world.wonders.filter((w) => w.country === country)[index];
const plain = createTurnSystem();
const act = (game, action) => {
  const r = plain.perform(game, action);
  assert.ok(r.ok, JSON.stringify({ action, reason: r.reason }));
  return r.events;
};
const sing = (country) => ({ type: 'sing', country, recall: false });
function roundTrip(g) {
  const data = serializeGame(g, { savedAt: 'test' });
  const got = restoreGame(JSON.parse(JSON.stringify(data)), { radius: 85, makeWorld: () => world });
  assert.equal(got.ok, true, got.error);
  assert.deepEqual(serializeGame(got.game, { savedAt: 'test' }), data);
  return got.game;
}
function solve(g, w) {
  g.player.position = { ...w.at };
  g.memory.observe(w.at, 4);
  g.memory.markWalked(w.at);
  for (let i = 0; i < 14; i++) {
    const done = act(g, nextWonderAction(w, g.expedition.wonder, g.player.position)).find((e) => e.type === 'wonderAnswered');
    if (done) return done;
  }
  return assert.fail(w.country);
}
const wear = (g, id) => { addItem(g.player.inventory, id, 1); equip(g.player.inventory, id); };

test('a song is not added to the gear: the Gambler’s knuckle and Starfire are three cards a turn, not four', () => {
  const g = createGame(world);
  g.progress.wonders = [at('ashlands').id];
  wear(g, 'gamblersKnuckle');
  const before = battleRulesOf(g);
  act(g, sing('ashlands'));
  const rules = battleRulesOf(g);
  assert.equal(rules.cardsMore, before.cardsMore);
  assert.equal(rules.energy, before.energy);
  // Graveguard's Ward over a Bronze token: the higher, not the sum.
  const h = createGame(world);
  h.progress.wonders = [at('barrowdowns').id];
  wear(h, 'bronzeToken');
  act(h, sing('barrowdowns'));
  assert.equal(battleRulesOf(h).startWard, Math.max(ITEMS.bronzeToken.rules.startWard, WILDSONGS.barrowdowns.battle[0].startWard));
});

test('the pieces the land made: never rolled, no affixes, epic, not tempered, each valid and with its picture of words', () => {
  const made = ITEM_IDS.filter((id) => ITEMS[id].wonder);
  assert.deepEqual(Object.values(LANDMADE_IDS).flat().sort(), [...made].sort());
  for (const country of Object.keys(WILDSONGS)) assert.ok(LANDMADE_IDS[country].length >= 1, country);
  const rolled = new Set(Object.values(GEAR_LOOT).flatMap((t) => t.bases.map(([, id]) => id)));
  for (const id of made) {
    assert.equal(rarityOf(id), 'epic', id);
    assert.ok(!rolled.has(id), id);
    assert.throws(() => gearKey(id, ['keen']), /made by the land/);
    assert.equal(nextTemperedId(id), null, id);
    assert.ok(salvageYieldOf(id), id);
    assert.ok(bonusText(id), id);
    // Each bargain carries a cost (a piece with a verse is plain otherwise); a verse never lifts the card limit.
    const costs = ['slowStart', 'blockLess', 'enemyDamage', 'startBleed', 'loudMore', 'drawLess'];
    if (!ITEMS[id].verse) assert.ok(costs.some((k) => ITEMS[id].rules[k] > 0), `${id} has a cost`);
    if (ITEMS[id].verse) {
      assert.ok(!ITEMS[id].verse.ranks.some((r) => r.cardsMore), `${id} lifts no card limit`);
      assert.match(verseText(id), new RegExp(`^${WILDSONGS[ITEMS[id].verse.song].song}, sung while worn: .* in place of its own lines$`));
      assert.match(bonusText(id), /\. (Starfire|Graveguard), sung while worn/);
    }
  }
});

test('a wonder answered after its song is raised leaves its country’s next piece, then nothing; saved with the ground alone', () => {
  let g = createGame(world);
  const first = solve(g, at('barrowdowns'));
  const second = solve(g, at('barrowdowns', 1));
  assert.ok(!first.gift && !second.gift);
  assert.equal(wonderGift(g, 'barrowdowns'), LANDMADE_IDS.barrowdowns[0]);
  const third = solve(g, at('barrowdowns', 2));
  assert.equal(third.gift, 'creakingMail');
  assert.equal(countOf(g.player.inventory, 'creakingMail'), 1);
  g = roundTrip(g);
  const fourth = solve(g, at('barrowdowns', 3));
  assert.equal(fourth.gift, 'turnedPealToken');
  assert.equal(countOf(g.player.inventory, 'turnedPealToken'), 1);
  // A mid country has four grounds; a deep one six. Past its list, a wonder leaves nothing.
  const e = createGame(world);
  for (let i = 0; i < 3; i++) solve(e, at('emberwood', i));
  assert.equal(countOf(e.player.inventory, 'hindHairCord'), 1);
  assert.ok(!solve(e, at('emberwood', 3)).gift);
});

test('the gift is held up, named for its wonder, and not again as gear the turn brought', () => {
  const g = createGame(world);
  for (let i = 0; i < 2; i++) solve(g, at('emberwood', i));
  const done = solve(g, at('emberwood', 2));
  const gear = [{ id: 'hindHairCord', name: 'Hind-hair cord', rarity: 'epic', count: 1 }];
  const out = spoilsOf([done], { gear });
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, 'gear');
  assert.equal(out[0].tier, 'epic');
  assert.equal(out[0].kicker, 'The White Hind leaves something');
  assert.equal(out[0].title, 'Hind-hair cord');
  // Won in the same turn as a fight: still once.
  const won = spoilsOf([done, { type: 'battleEnded', outcome: 'won', loot: {} }], { gear });
  assert.equal(won.filter((s) => s.id === 'hindHairCord').length, 1);
});

test('a worn verse is sung in the song’s place: the ember verse takes away Starfire’s extra card', () => {
  let g = createGame(world);
  g.progress.wonders = [at('ashlands').id, at('ashlands', 1).id];
  const bare = battleRulesOf(g);
  wear(g, 'cinderShard');
  assert.equal(verseWorn(g, 'ashlands').id, 'cinderShard');
  assert.equal(verseWorn(g, 'barrowdowns'), null);
  act(g, sing('ashlands'));
  assert.deepEqual(songBattleRules(g), ITEMS.cinderShard.verse.ranks[1]);
  const rules = battleRulesOf(g);
  assert.equal(rules.cardsMore, bare.cardsMore);
  assert.equal(rules.energy, bare.energy);
  assert.equal(rules.startFocus, bare.startFocus + ITEMS.cinderShard.verse.ranks[1].startFocus);
  assert.match(battleSongPills(g)[0].note, /^Starfire II · This fight, start with Focus 5, spells wake the land 2 less\. Sung as the ember verse/);
  assert.match(battleSongPills(g)[0].note, /while you wear the cinder shard\.$/);
  g = roundTrip(g);
  assert.deepEqual(songBattleRules(g), ITEMS.cinderShard.verse.ranks[1]);
  // Graveguard with the turned verse: Ward on each Guard, none at the start.
  const h = createGame(world);
  h.progress.wonders = [at('barrowdowns').id];
  wear(h, 'turnedPealToken');
  assert.deepEqual(songRulesOf(h, 'barrowdowns', 1), { guardWard: 2 });
  const entry = songbook(h).entries.find((x) => x.country === 'barrowdowns');
  assert.match(entry.effect, /Guard also gives Ward 2/i);
  assert.match(entry.upgrade, /Ward 3/);
  // Without the piece, the song's own lines.
  const k = createGame(world);
  k.progress.wonders = [at('barrowdowns').id];
  assert.deepEqual(songRulesOf(k, 'barrowdowns', 1), WILDSONGS.barrowdowns.battle[0]);
});
