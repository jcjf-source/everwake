/** Check both the ordinary game and the private launcher in a throwaway browser. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTurnSystem } from '../../src/core/game.js';
import { parseSave, serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';

const { game } = parseSave(readFileSync(new URL('../../tests/fixtures/save-v52.json', import.meta.url), 'utf8'));
const turns = createTurnSystem();
for (let i = 0; i < 2; i++) assert.ok(turns.perform(game, { type: 'stairStep' }).ok);
const ordinary = JSON.stringify(serializeGame(game));
const s = await startSession();
const { server, url } = await startReachPreview();
const save = () => s.ev(`JSON.parse(sessionStorage.getItem('${SAVE_KEY}'))`);
const normal = () => s.ev(`localStorage.getItem('${SAVE_KEY}')`);
const visit = url => s.send('Page.navigate', { url });
const wait = async (expr, message) => assert.ok(await s.until(() => s.ev(expr), 25000), message);
const ready = async () => {
  await wait(`document.getElementById('home-estimate')?.textContent === 'Back to the pass'
    && !document.querySelector('dialog[open]')`, 'went straight to the harbour');
  await s.settleDialog('#start-dialog');
  assert.match(await s.ev('document.title'), /Local playtest/);
  assert.equal((await save()).activeZone, 'drownedReach');
  assert.equal(await normal(), ordinary);
};

try {
  await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await s.setViewport(VIEWPORTS[0]);
  // Even a regular save on the very same origin must be left untouched.
  const { result } = await s.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `if (location.origin === '${new URL(url).origin}') localStorage.setItem('${SAVE_KEY}', ${JSON.stringify(ordinary)})`,
  });
  await visit(url);
  await ready();
  await s.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: result.identifier });
  const first = await save();
  assert.equal(first.seed, 'everwake');
  assert.deepEqual(first.zones.drownedReach.position, first.zones.drownedReach.world.sanctuary);
  if (process.argv[2]) await s.screenshot(join(process.argv[2], 'private-desktop.png'));
  assert.ok(await s.click('.hud-button--gather'));
  const gathered = await save();
  assert.ok(gathered.player.inventory.items.wood > 0);
  assert.equal(gathered.zones.drownedReach.changes.gathered.length, 1);
  await visit('about:blank');
  await s.setViewport(VIEWPORTS[2]);
  await visit(url);
  await ready();
  assert.deepEqual((await save()).zones, gathered.zones);
  if (process.argv[2]) await s.screenshot(join(process.argv[2], 'private-phone.png'));
  assert.ok(await s.click('#home-estimate'));
  assert.ok(await s.until(async () => (await save()).activeZone === 'firstLand', 18000));
  assert.equal(await normal(), ordinary);
  const returned = await save();
  assert.deepEqual(returned.zones.drownedReach, gathered.zones.drownedReach);
  console.log('Direct play, gathering, phone reload and return passed. Regular save unchanged.');

  // Pages ships neither the playtest entry points nor the island generator.
  await s.send('Network.enable');
  const blocked = await s.send('Network.setBlockedURLs', {
    urls: ['*/tools/*', '*/src/world/reach.js*', '*/src/world/harbour.js*'],
  });
  assert.ok(!blocked.error, blocked.error?.message);
  // An ordinary page still ends at the overlook, even with a guessed debug flag.
  const publicUrl = s.appUrl + '?debug=reach&debug=drownedReach&reach=1&all=1';
  await s.openSave(SAVE_KEY, ordinary, { url: publicUrl });
  await wait(`document.querySelector('#descent[open][data-end]') !== null`, 'public overlook');
  assert.ok(await s.ev('document.getElementById("descent-harbour").hidden'));
  await s.ev('document.getElementById("descent-harbour").click()');
  await s.frame();
  assert.equal(JSON.parse(await normal()).activeZone, 'firstLand');
  assert.equal(await s.ev('document.querySelector("#crossing-veil").open'), false);
  assert.ok(await s.click('#descent-back'));
  await wait('!document.getElementById("descent").open', 'public return to pass');
  for (const data of [gathered, returned]) {
    // A voyage it can't open is kept as it is, and the first land is played on.
    const result = await s.ev(`import('./src/systems/persistence.js').then(m => {
      const r = m.parseSave(${JSON.stringify(JSON.stringify(data))});
      return r.ok ? { zone: r.game.world.zoneId, ship: !!r.game.ship, reach: m.serializeGame(r.game).zones.drownedReach } : r;
    })`);
    assert.deepEqual(result, { zone: 'firstLand', ship: false, reach: data.zones.drownedReach });
  }
  assert.deepEqual(s.logs.filter(l => /EXC |LOG error|THREE.WebGLProgram/.test(l)), []);
  console.log('Ordinary game keeps the harbour locked and the cliff stair usable.');
} finally {
  server.close();
  await s.close();
}
