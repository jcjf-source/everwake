import { test } from 'node:test';
import { singleWorldSave } from './helpers/saves.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld } from '../src/world/world.js';
import { hexEquals } from '../src/world/hex.js';
import { WORLD } from '../src/data/expeditionTuning.js';
import { createGame, setOut } from '../src/core/game.js';
import { finishExpedition } from '../src/systems/expedition.js';
import { serializeGame, restoreGame, parseSave, SAVE_VERSION } from '../src/systems/persistence.js';
import { CARRY_FROM } from '../src/systems/saveCarry.js';
import { keepersOf, sealsOf } from '../src/systems/keepers.js';
import { QUESTS } from '../src/systems/quests.js';
import { isPassOpen } from '../src/systems/relics.js';
import { readSave, SAVE_KEY, CARRIED_KEY } from '../src/systems/saveSlot.js';
import { describeEvent } from '../src/ui/clockText.js';
import { describeCarried } from '../src/ui/saveText.js';

const R = WORLD.radius;
const worlds = new Map();
const worldFor = (seed) => {
  if (!worlds.has(seed)) worlds.set(seed, createWorld(seed, R));
  return worlds.get(seed);
};
const opts = { radius: R, makeWorld: worldFor };
const fallen = (game) => keepersOf(game).filter((k) => k.health <= 0).map((k) => k.type).sort();

/** A game of this version that has finished an expedition, saved as if by version 50. */
function oldSave(mutate = () => {}) {
  const game = createGame(worldFor('everwake'));
  mutate(game);
  finishExpedition(game, { type: 'returned' });
  const data = JSON.parse(JSON.stringify(serializeGame(game, { savedAt: 'x' })));
  return { game, data: singleWorldSave(data, CARRY_FROM) };
}

test('a save from version 50 made in play carries over: its progress, pack and fallen keepers, between expeditions', () => {
  // (Made by the expedition sim on version 50: ten expeditions on sim-2, two keepers down and a lord, then set out on an eleventh.)
  const raw = readFileSync(new URL('./fixtures/save-v50.json', import.meta.url), 'utf8');
  const old = JSON.parse(raw);
  assert.equal(old.version, 50);
  const r = parseSave(raw, opts);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.carried, { from: 50, dropped: true, keepers: ['stoneKeeper', 'thornKeeper'] });
  const g = r.game;
  assert.deepEqual({ ...g.progress, ...g.zoneProgress }, {
    ...old.progress,
    quests: [...old.progress.quests, 'keeper', 'frontier'],
    insight: old.progress.insight + QUESTS.keeper.insight + QUESTS.frontier.insight,
  }, 'only the newly recognised keeper and frontier quests change progress');
  assert.deepEqual(g.player.inventory.items, old.player.inventory.items);
  assert.deepEqual(g.player.pouch.map((c) => c.id), old.player.pouch.map((c) => c.id));
  // The expedition under way is let go: between expeditions, at the sanctuary, whole.
  assert.equal(g.expedition.status, 'ended');
  assert.equal(g.expedition.number, old.progress.history.length);
  assert.ok(hexEquals(g.player.position, g.world.sanctuary));
  assert.equal(g.player.health, g.player.maxHealth);
  assert.equal(g.battle, null);
  assert.equal(g.scene, null);
  // The same two keepers lie fallen on the new layout, so the stair's seals are as they were; the lord too.
  assert.deepEqual(fallen(g), ['stoneKeeper', 'thornKeeper']);
  assert.deepEqual(sealsOf(g), { won: 2, of: 3, needed: 2 });
  assert.equal(g.enemies.list.find((e) => e.type === 'greymane').health, 0);
  assert.match(describeEvent(g.log.at(-1)), /older Everwake.*let go.*The 2 keepers you beat stay fallen\.$/);
  // Saved again it is a save of this version, and the next expedition sets out.
  const again = restoreGame(JSON.parse(JSON.stringify(serializeGame(g))), opts);
  assert.ok(again.ok, again.error);
  assert.equal(again.carried, undefined);
  assert.deepEqual(again.game.progress, g.progress, 'quest rewards are not paid again');
  assert.deepEqual(again.game.zoneProgress, g.zoneProgress);
  assert.ok(setOut(again.game).ok);
  assert.equal(again.game.expedition.number, old.progress.history.length + 1);
});

test('a carried save keeps the stair open, holds the lords it has the trophies of fallen, and is not dropped between expeditions', () => {
  let lord;
  const { game, data } = oldSave((g) => {
    lord = g.enemies.list.find((e) => e.type === 'greymane');
    g.progress.trophies = ['greymane'];
    lord.health = 0;
    g.changes.recordPoiUse(g.world.pass.at, 1);
  });
  assert.ok(isPassOpen(game));
  const r = restoreGame(data, opts);
  assert.ok(r.ok, r.error);
  assert.equal(r.carried.dropped, false);
  assert.ok(isPassOpen(r.game), 'the stair stays open');
  assert.equal(r.game.enemies.list.find((e) => e.id === lord.id).health, 0);
  assert.deepEqual(r.game.player.trophies, ['greymane']);
  assert.equal(r.game.expedition.number, 1);
  assert.equal(r.game.expedition.status, 'ended');
});

test('format 51 still carries over, preserving the open pass and map-specific progress', () => {
  const { data } = oldSave(g => {
    const { q, r } = g.world.pois.find(p => p.type === 'waystone');
    g.zoneProgress.attuned.push({ q, r });
    g.changes.recordPoiUse(g.world.pass.at, 1);
  });
  data.version = 51;
  const result = restoreGame(data, opts);
  assert.ok(result.ok, result.error);
  assert.equal(result.carried.from, 51);
  assert.ok(isPassOpen(result.game));
  assert.deepEqual(result.game.zoneProgress.attuned, data.progress.attuned);
  assert.ok(!('attuned' in result.game.progress));
});

test('a keeper is told fallen by its old keep: the journal says where each keep was, the old roster whether its keeper fell', () => {
  // Make the old save's layout differ: its thorn-keeper's keep was where another guard stands now, and that one fell.
  const base = oldSave();
  const thorn = keepersOf(base.game).find((k) => k.type === 'thornKeeper');
  const other = base.game.world.enemySpawns.find((s) => s.site && !keepersOf(base.game).some((k) => k.id === s.id));
  const moved = (data, dead) => {
    const keep = data.journal.entries.find((e) => e.type === 'discovered' && e.keep === 'thornKeeper');
    keep.at = { q: other.site.q, r: other.site.r };
    data.enemies.list.find(([id]) => id === other.id)[3] = dead ? 0 : 20;
    data.enemies.list.find(([id]) => id === thorn.id)[3] = 0; // (where the keep is now, the old one's guard fell: not a keeper there)
    return data;
  };
  const yes = restoreGame(moved(oldSave().data, true), opts);
  assert.ok(yes.ok, yes.error);
  assert.deepEqual(yes.carried.keepers, ['thornKeeper']);
  assert.deepEqual(fallen(yes.game), ['thornKeeper']);
  const no = restoreGame(moved(oldSave().data, false), opts);
  assert.ok(no.ok, no.error);
  assert.deepEqual(no.carried.keepers, []);
  assert.deepEqual(fallen(no.game), []);
});

test('where the old roster can’t be read by id, the seals’ quest stands for the seals it needs', () => {
  const quest = oldSave((g) => { g.progress.quests = [...g.progress.quests, 'seals']; }).data;
  quest.enemies.list.pop();
  const r = restoreGame(quest, opts);
  assert.ok(r.ok, r.error);
  assert.equal(r.carried.keepers.length, 2);
  assert.equal(sealsOf(r.game).won, 2);
  const none = oldSave().data;
  none.enemies.list.pop();
  assert.deepEqual(restoreGame(none, opts).carried.keepers, []);
});

test('a save older than CARRY_FROM, or one whose progress would not fit, is refused with why', () => {
  const { data } = oldSave();
  const older = { ...data, version: CARRY_FROM - 1 };
  assert.match(restoreGame(older, opts).error, /another version of Everwake.*start a new world$/);
  const bad = oldSave().data;
  bad.progress.upgrades = { nonsense: 1 };
  assert.match(restoreGame(bad, opts).error, /start a new world \(it could not be carried over: unknown upgrade nonsense\)$/);
  const moved = oldSave().data;
  moved.world.sanctuary = { q: moved.world.sanctuary.q + 1, r: moved.world.sanctuary.r };
  assert.match(restoreGame(moved, opts).error, /could not be carried over: its sanctuary has moved/);
  assert.ok(SAVE_VERSION > CARRY_FROM);
});

test('the save slot keeps a carried save’s old text aside before anything replaces it', () => {
  const { data } = oldSave();
  const raw = JSON.stringify(data);
  const m = new Map([[SAVE_KEY, raw]]);
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); } };
  const r = readSave(storage, opts);
  assert.equal(r.status, 'ok');
  assert.equal(r.carried.from, CARRY_FROM);
  assert.equal(m.get(CARRIED_KEY), raw);
  assert.equal(m.get(SAVE_KEY), raw, 'the slot itself is left for the next save to replace');
});

test('the words for a carried save', () => {
  assert.equal(describeCarried({ dropped: false, keepers: [] }), 'This save was made by an older Everwake. Your progress, pack and relics came with you, and the land has been laid out anew: you are back at the sanctuary.');
  assert.match(describeCarried({ dropped: true, keepers: ['ironKeeper'] }), /sanctuary\. The expedition you were on was let go\. The keeper you beat stays fallen\.$/);
  assert.match(describeCarried({ keepers: 3 }), /The 3 keepers you beat stay fallen\.$/);
});
