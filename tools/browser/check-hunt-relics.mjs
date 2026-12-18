/**
 * Run with node tools/browser/check-hunt-relics.mjs [--shots <dir>].
 * Start at a freshly cleared lair. Choose the reward through the real event
 * panel, read the popup, then compare the Pack to the equipped list.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { createGame, createTurnSystem } from '../../src/core/game.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { RELICS } from '../../src/data/relics.js';
import { createCombatReactions, startBattle } from '../../src/systems/battleFlow.js';
import { siteGuards } from '../../src/systems/enemies.js';
import { createHoundReaction, houndOf } from '../../src/systems/hound.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { gainRelic, revealRelic } from '../../src/systems/relics.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { hexDistance, hexNeighbors } from '../../src/world/hex.js';
import { createWorld } from '../../src/world/world.js';
import { winBattle } from '../../tests/helpers/battle.js';

const shots = process.argv.includes('--shots') && process.argv[process.argv.indexOf('--shots') + 1];
if (shots) mkdirSync(shots, { recursive: true });
const world = createWorld('everwake', WORLD.radius);
function lairSave(country, held, known) {
  const game = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const lair = world.lairs.find((l) => l.country === country);
  const [lord] = siteGuards(game, lair);
  for (const e of game.enemies.list) {
    if (e !== lord && e.health > 0 && hexDistance(e.position, lair) < 7) game.enemies.kill(e);
  }
  const stand = hexNeighbors(lair).find((p) => world.isWalkable(p) && !game.enemies.at(p) && !world.poiAt(p));
  game.player.position = stand;
  game.memory.observe(stand, 4);
  lord.health = 1;
  startBattle(game, [lord]);
  winBattle(turns, game, { sturdy: false });
  if (held.length > 2) {
    for (const id of held) revealRelic(game, id);
    game.progress.research.relicCase = held.length - 2;
  }
  if (known) revealRelic(game, known);
  for (const id of held) assert.ok(gainRelic(game, id).slotted);
  const result = turns.perform(game, { type: 'interact', at: { q: lair.q, r: lair.r } });
  assert.ok(result.ok, result.reason);
  return serializeGame(game);
}

const s = await startSession({ serverPort: 8147 });
const shown = (selector) => s.ev(`!!document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`);
const waitFor = async (selector) => assert.ok(await s.until(() => shown(selector), 15000), `Missing ${selector}`);
const shot = async (name) => { if (shots) await s.screenshot(join(shots, name + '.png')); };
const text = (selector) => s.ev(`document.querySelector(${JSON.stringify(selector)})?.innerText`);
const option = (n) => `#event-options button[data-option="${n}"]`;
async function press(selector) {
  const point = await s.ev(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    el.scrollIntoView({ block: 'nearest' });
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, touch: navigator.maxTouchPoints > 0 };
  })()`);
  assert.ok(point, selector);
  await s.tap(point.x, point.y, point.touch);
}

async function checkHound() {
  const game = createGame(world);
  const beside = (h) => hexNeighbors(h).find((p) => world.isWalkable(p) && !game.enemies.at(p) && !world.poiAt(p));
  game.expedition.wake = 100;
  game.player.position = beside(world.lairs[0]);
  createHoundReaction()(game);
  const hound = houndOf(game);
  game.player.position = beside(hound.position);
  game.memory.observe(game.player.position, 4);
  hound.health = 1;
  startBattle(game, [hound]);
  await s.setViewport(VIEWPORTS[0]);
  await s.openSave(SAVE_KEY, serializeGame(game));
  const attack = '#battle-bar .battle-act--attack';
  await waitFor(attack);
  await press(attack);
  await waitFor('#spoils-dialog[open][data-kind="relic"]');
  assert.equal(await text('.spoils__kicker'), 'THE HOUND IS DEAD');
  const name = await text('#spoils-title');
  const id = Object.keys(RELICS).find((r) => RELICS[r].name === name);
  assert.ok(id, name);
  await checkPickup('hound', id, [], false, true);
}

async function check(country, choice, id, held, viewport, known = false) {
  const tag = `${country}-${viewport.w}`;
  console.log('Checking', tag);
  await s.setViewport(viewport);
  await s.openSave(SAVE_KEY, lairSave(country, held, known && id));
  await waitFor('#event-dialog[open][data-stage="choose"]:not([data-intro])');
  if (country === 'greenwood') {
    assert.equal(await text('#event-title'), 'Greymane’s collar');
    assert.deepEqual(await s.ev(`[...document.querySelectorAll('#event-options .event-option__label')].map(el => el.textContent)`), ['Take the teeth']);
    assert.ok((await text(option(0))).includes('Twin Fang'));
    await waitFor('#event-banner');
    assert.ok(await s.until(() => s.ev(`performance.getEntriesByType('resource').some(e =>
      e.name.endsWith('/assets/banners/lairWolfStones.webp') && e.decodedBodySize > 0)`)), 'Collar illustration loaded');
    await s.ev(`Promise.all(document.querySelector('#event-options li').getAnimations().map(a => a.finished)).then(() => true)`);
    await s.frame();
    assert.ok(await s.ev(`(() => {
      const take = document.querySelector('#event-options button'), b = take.getBoundingClientRect();
      return b.top > 0 && b.bottom <= innerHeight && take.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    })()`), 'Take the teeth is visible without scrolling');
  }
  await shot(tag + '-choice');
  await press(option(choice));
  if (country === 'greenwood') {
    await waitFor('#spoils-dialog[open][data-kind="relic"]');
    assert.match(await s.ev(`document.querySelector('.spoils__more').textContent`), /joined at the root.*\+2 food/);
  } else if (id) {
    await waitFor('#event-dialog[data-stage="outcome"] #event-next');
    await shot(tag + '-outcome');
    await press('#event-next');
  } else {
    // The King's court offers a sealed reliquary, followed by a separate cache.
    await waitFor(option('open'));
    await press(option('open'));
    const relic = '#event-options button[data-kind="relic"]';
    await waitFor(relic);
    const label = await text(relic + ' .event-option__label');
    id = Object.keys(RELICS).find((r) => label.includes(RELICS[r].name));
    assert.ok(id, label);
    await press(relic);
    await waitFor(option('open'));
    await press(option('open'));
    await press(option('skip'));
  }
  await checkPickup(tag, id, held, known);
}

async function checkPickup(tag, id, held, known, battle = false) {
  await waitFor('#spoils-dialog[open][data-kind="relic"][data-state="ready"]');
  await s.ev(`Promise.all(document.querySelector('#spoils-take').getAnimations().map(a => a.finished)).then(() => true)`);
  assert.ok(!(await shown('#spoils-dialog .hint')), 'Hints wait until the reward closes');
  await shot(tag + '-relic');
  const active = held.length < 2;
  const equipped = active ? [...held, id] : held;
  assert.equal(await text('#spoils-title'), RELICS[id].name);
  assert.equal(await text('#spoils-line'), RELICS[id].upside + ' Catch: ' + (known ? RELICS[id].catch : '???'));
  const status = await text('.spoils__also');
  assert.match(status, active ? /^Automatically equipped and active/ : /^Inactive. All slots full/);
  assert.ok(status.endsWith(equipped.map((r) => RELICS[r].name).join(' + ')), status);
  assert.equal(await text('#spoils-take'), 'Continue');
  assert.ok(await s.ev(`['#spoils-title', '#spoils-line', '.spoils__also', '#spoils-take'].every(sel => {
    const el = document.querySelector(sel), b = el.getBoundingClientRect();
    return b.width && b.height && b.left >= 0 && b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth &&
      el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
  })`), 'Popup fits and can be read');
  await press('#spoils-take');
  if (battle) {
    await waitFor(option('skip'));
    await press(option('skip'));
  }
  assert.ok(await s.until(async () => !(await shown('dialog[open]'))), 'Reward closed');
  await press('#pack-button');
  await waitFor('#pack-dialog[open] #pack-relics [data-relic]');
  const rows = await s.ev(`[...document.querySelectorAll('#pack-relics [data-relic]')].map(el =>
    [el.dataset.relic, el.querySelector('.pack-tile__status').textContent])`);
  assert.deepEqual(rows, [...held, id].map((r) => [r, equipped.includes(r) ? 'Equipped' : 'Inactive']));
  await s.ev(`document.querySelector('#pack-relics [data-relic="${id}"]').scrollIntoView({block:'center'})`);
  await s.frame();
  await shot(tag + '-pack');
  await press(`#pack-relics [data-relic="${id}"] .pack-relic__inspect`);
  await waitFor('.pack-item-pop__effect');
  assert.ok((await text('.pack-item-pop__effect')).includes(RELICS[id].upside));
  assert.equal((await text('.pack-item-pop__labels')).toLowerCase().includes(active ? 'equipped' : 'inactive'), true);
  console.log('Passed', tag, RELICS[id].name, status);
}

try {
  await s.send('Page.addScriptToEvaluateOnNewDocument', { source: 'performance.setResourceTimingBufferSize(4096);' });
  await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await check('greenwood', 0, 'twinFang', ['standingStone', 'stillHourglass', 'whettedShard', 'crowFeather'], VIEWPORTS[3], true);
  await checkHound();
  await check('barrowdowns', 0, null, [], VIEWPORTS[0]);
  await check('emberwood', 1, 'cinderGlass', ['twinFang'], VIEWPORTS[0]);
  await check('drownmoor', 1, 'weepingStone', [], VIEWPORTS[0]);
  await check('ashlands', 0, 'coalHeart', [], VIEWPORTS[0]);
  await check('palereach', 0, 'stillHourglass', [], VIEWPORTS[0]);
  await check('gloamwood', 1, 'glassMoth', [], VIEWPORTS[0]);
  await check('greenwood', 0, 'twinFang', ['hollowCoin', 'emberTooth'], VIEWPORTS[2]);
  await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await check('greenwood', 0, 'twinFang', [], VIEWPORTS[0]);
  assert.deepEqual(s.logs.filter((line) => line.startsWith('EXC ')), []);
} catch (error) {
  console.error(await text('dialog[open]'), s.logs.slice(-5));
  await shot('failure');
  throw error;
} finally {
  await s.close();
}
