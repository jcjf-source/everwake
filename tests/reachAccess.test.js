import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createTurnSystem, setOut } from '../src/core/game.js';
import { DROWNED_REACH } from '../src/data/zones.js';
import { createWorld } from '../src/world/world.js';
import { createZoneWorld, reachAccess } from '../src/world/zones.js';
import { gameSummary, parseSave, restoreGame, serializeGame } from '../src/systems/persistence.js';
import { finishExpedition } from '../src/systems/expedition.js';
import { crossStair } from '../src/systems/zoneTravel.js';
import { SAVE_KEY, exportText, readSave, writeSave } from '../src/systems/saveSlot.js';
import { voyageNews } from '../src/ui/saveText.js';
import { startReachPreview } from '../tools/serve.mjs';
import { isPublicAsset, isleIn, privateAmong, stylesheetsOf } from '../tools/site-parts.mjs';

const fixture = name => readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8');
const turns = createTurnSystem();

test('the ordinary game stops at the overlook, including a previously cleared pass', () => {
  assert.equal(reachAccess(), undefined);
  assert.throws(() => createZoneWorld('everwake', DROWNED_REACH.id), /unavailable zone/);
  const { game } = parseSave(fixture('save-v52.json'));
  for (let i = 0; i < 2; i++) assert.ok(turns.perform(game, { type: 'stairStep' }).ok);
  const before = serializeGame(game);
  assert.equal(turns.perform(game, { type: 'enterHarbour' }).ok, false);
  assert.equal(crossStair(game).ok, false);
  assert.deepEqual(serializeGame(game, { savedAt: before.savedAt }), before);
  for (const option of [0, 1]) {
    const saved = restoreGame(before);
    assert.ok(saved.ok, saved.error);
    assert.ok(turns.perform(saved.game, { type: 'eventChoose', option }).ok);
    assert.equal(saved.game.expedition.status, option === 0 ? 'active' : 'ended');
  }
});

/** A campaign the playtest made, with its captain below or back on land. */
const voyage = name => JSON.parse(gunzipSync(readFileSync(new URL(`./fixtures/reach/${name}`, import.meta.url))));
const slotWith = text => {
  const held = new Map([[SAVE_KEY, text]]);
  return { held, getItem: k => held.get(k) ?? null, setItem: (k, v) => held.set(k, String(v)) };
};
// Each first land is made once.
const lands = new Map();
const opts = { makeWorld: (seed, radius) => lands.get(seed) ?? lands.set(seed, createWorld(seed, radius)).get(seed) };
const act = (game, type, args = {}) => {
  const r = turns.perform(game, { type, ...args });
  assert.ok(r.ok, r.error ?? r.reason);
};

const REPO = new URL('../', import.meta.url);
const textOf = path => readFileSync(new URL(path, REPO), 'utf8');
/** Every module `entry` leads to, by `import`, `export … from` or `import()`: the paths from the root. (With no esbuild.) */
function modulesFrom(entry) {
  const found = new Set([entry]);
  for (const path of found) {
    // (A specifier begins with a dot. One in a comment is followed too, which can only find more.)
    for (const [, to] of textOf(path).matchAll(/\b(?:from|import)\s*\(?\s*['"](\.[^'"?]+\.m?js)/g)) {
      const at = new URL(to, new URL(path, REPO));
      if (existsSync(at)) found.add(at.href.slice(REPO.href.length));
    }
  }
  return [...found];
}

test('Lantern Isle in 3D is the campaign’s: nothing in the public game leads to it', () => {
  const isle = ['src/ui/isleHome.js', 'src/render/isle/controller.js', 'src/render/isle/visit.js', 'src/render/isle/plan.js',
    'src/ui/isleAudio.js', 'src/audio/isleBed.js'];
  const campaign = modulesFrom('tools/previewReach.js');
  for (const path of isle) assert.ok(campaign.includes(path), path + ' is found from the playtest’s entry');
  assert.deepEqual(privateAmong(isle), isle);
  const open = [...modulesFrom('src/main.js'), ...modulesFrom('src/render/landmarkWorker.js')];
  assert.ok(open.length > 300 && open.includes('src/render/cairn/controller.js'), 'the public game’s own modules are followed');
  assert.deepEqual(privateAmong(open), []);
  for (const path of open) assert.deepEqual(isleIn(textOf(path)), [], path);

  const page = textOf('index.html'), sheets = stylesheetsOf(page);
  assert.deepEqual(privateAmong(sheets), []);
  for (const path of ['index.html', ...sheets]) assert.deepEqual(isleIn(textOf(path)), [], path);
  // Its styles come with the campaign's own sheet, and its art stays off the public site whatever asks for it.
  assert.match(textOf('css/reach.css'), /@import url\('\.\/isle\.css'\)/);
  assert.ok(isleIn(textOf('css/isle.css')).length && isleIn(textOf('src/ui/isleHome.js')).length);
  const art = readdirSync(new URL('assets/harbour/', REPO)).map(name => 'assets/harbour/' + name);
  assert.ok(art.includes('assets/harbour/isle.glb.gz') && art.includes('assets/harbour/horizon.webp'));
  for (const path of ['assets/harbour', ...art]) assert.ok(!isPublicAsset(path, 'url(../' + path + ')'), path);
});

test('a public game that meets a voyage plays on in the first land and keeps the voyage as it is', () => {
  const { game: walker } = parseSave(fixture('save-v52.json'));
  const onLand = serializeGame(walker);
  onLand.zones.drownedReach = JSON.parse(fixture('harbour-v1.json'));
  const folder = readdirSync(new URL('./fixtures/reach/', import.meta.url));
  for (const data of [onLand, ...folder.map(voyage)]) {
    const below = data.activeZone === 'drownedReach';
    const reach = JSON.stringify(data.zones.drownedReach);
    const storage = slotWith(JSON.stringify(data));
    const slot = readSave(storage, opts);
    assert.equal(slot.status, 'ok', slot.error);
    const { game } = slot;
    assert.equal(game.world.zoneId, 'firstLand');
    assert.equal(slot.surfaced, below || undefined);
    assert.equal(slot.aside, undefined);
    assert.ok(!game.ship && !game.inactiveZone);
    if (below) {
      assert.ok(!game.battle && !game.scene && !game.interior);
      assert.deepEqual(game.player.position, data.zones.firstLand.position, 'back at the pass');
      assert.equal(game.player.health, data.player.health);
      assert.deepEqual(game.player.deck.techniques, data.player.deck.techniques);
      assert.match(voyageNews(slot).title, /not open/);
      assert.equal(crossStair(game).ok, false);
    }
    // Every later save, a reload between them, and an expedition ended: the voyage is the same text.
    if (below) act(game, 'wait');
    assert.ok(writeSave(storage, game).ok);
    const again = readSave(storage, opts);
    assert.equal(again.surfaced, undefined, 'told once');
    if (below) act(again.game, 'wait');
    assert.ok(writeSave(storage, again.game).ok);
    assert.equal(JSON.stringify(JSON.parse(storage.held.get(SAVE_KEY)).zones.drownedReach), reach);
    assert.equal(JSON.stringify(JSON.parse(exportText(again.game)).zones.drownedReach), reach);
    assert.equal(gameSummary(again.game).voyage?.chains, data.zones.drownedReach.ship?.chains);
  }
});

test('the voyage outlasts the expedition that was on it', () => {
  const data = voyage(readdirSync(new URL('./fixtures/reach/', import.meta.url))[0]);
  const reach = JSON.stringify(data.zones.drownedReach);
  const { game } = restoreGame(data, opts);
  finishExpedition(game, { type: 'defeated', wake: true });
  const r = restoreGame(serializeGame(game), opts);
  assert.ok(r.ok, r.error);
  assert.ok(setOut(r.game, {}).ok);
  assert.equal(JSON.stringify(serializeGame(r.game).zones.drownedReach), reach);
  assert.ok(restoreGame(serializeGame(r.game), opts).ok);
});

test('a public game still refuses a voyage with no first land to go back to', () => {
  const data = voyage(readdirSync(new URL('./fixtures/reach/', import.meta.url))[0]);
  delete data.zones.firstLand;
  const result = restoreGame(data);
  assert.equal(result.ok, false);
  assert.match(result.error, /Drowned Reach/);
  data.zones.drownedReach = null;
  assert.equal(restoreGame(data).ok, false);
});

test('the private server binds to loopback and only serves the game under its per-launch link', async t => {
  const first = await startReachPreview();
  t.after(() => first.server.close());
  const second = await startReachPreview({ stations: true });
  t.after(() => second.server.close());
  const combat = await startReachPreview({ combat: true });
  t.after(() => combat.server.close());
  const taught = await startReachPreview({ teach: true });
  t.after(() => taught.server.close());
  assert.equal(first.server.address().address, '127.0.0.1');
  const link = new URL(first.url);
  assert.notEqual(link.pathname, new URL(second.url).pathname);
  const page = await fetch(link);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  // The checks see everything from the start. A person is taught, first-time notes and all.
  assert.match(await page.text(), /import '.\/tools\/previewReach.js\?orders&all'; import\('.\/src\/main.js'\)/, 'the game starts once the Reach is registered');
  assert.match(await (await fetch(taught.url)).text(), /tools\/previewReach.js\?orders'/);
  assert.match(await (await fetch(combat.url)).text(), /tools\/previewReach.js\?orders&combat&all'/);
  assert.doesNotMatch(await (await fetch(second.url)).text(), /previewReach.js\?orders/);
  const crew = await fetch(new URL('tools/crew-orders.html', link));
  assert.equal(crew.status, 200);
  assert.equal(crew.headers.get('x-frame-options'), 'SAMEORIGIN');
  const bundle = await crew.text();
  assert.match(bundle, /<script type="importmap">/);
  assert.match(bundle, /#library \.role-card/);
  assert.doesNotMatch(bundle, /<link rel="stylesheet"/);
  for (const path of ['src/main.js', 'tools/previewReach.js', 'src/world/reach.js', 'css/main.css',
    'src/ui/isleHome.js', 'src/render/isle/controller.js', 'css/isle.css', 'assets/harbour/isle.glb.gz']) {
    const file = await fetch(new URL(path, link));
    assert.equal(file.status, 200, path);
    await file.body.cancel();
  }
  for (const path of ['/', '/?debug=reach', '/tools/previewReach.js', 'docs/ROADMAP.md', 'package.json',
    'tools/coast.html', '/tools/crew-orders.html', 'tools/browser/mockups/four-bells/lab.js', 'src/%2e%2e%2fpackage.json', new URL(second.url).pathname]) {
    assert.equal((await fetch(new URL(path, link))).status, 404, path);
  }
});
