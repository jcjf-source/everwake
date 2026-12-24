import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTurnSystem } from '../src/core/game.js';
import { DROWNED_REACH } from '../src/data/zones.js';
import { createZoneWorld, reachAccess } from '../src/world/zones.js';
import { parseSave, restoreGame, serializeGame } from '../src/systems/persistence.js';
import { crossStair } from '../src/systems/zoneTravel.js';
import { startReachPreview } from '../tools/serve.mjs';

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

test('a public import cannot open or silently discard a private map on either side of the stair', () => {
  const { game } = parseSave(fixture('save-v52.json'));
  const data = serializeGame(game);
  data.zones.drownedReach = JSON.parse(fixture('harbour-v1.json'));
  for (const activeZone of ['firstLand', 'drownedReach']) {
    data.activeZone = activeZone;
    const before = structuredClone(data);
    const result = restoreGame(data);
    assert.equal(result.ok, false);
    assert.match(result.error, /its playtest/);
    assert.deepEqual(data, before);
  }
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
  assert.match(await page.text(), /tools\/previewReach.js\?orders&all'/);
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
  for (const path of ['src/main.js', 'tools/previewReach.js', 'src/world/reach.js', 'css/main.css']) {
    const file = await fetch(new URL(path, link));
    assert.equal(file.status, 200, path);
    await file.body.cancel();
  }
  for (const path of ['/', '/?debug=reach', '/tools/previewReach.js', 'docs/ROADMAP.md', 'package.json',
    'tools/coast.html', '/tools/crew-orders.html', 'tools/browser/mockups/four-bells/lab.js', 'src/%2e%2e%2fpackage.json', new URL(second.url).pathname]) {
    assert.equal((await fetch(new URL(path, link))).status, 404, path);
  }
});
