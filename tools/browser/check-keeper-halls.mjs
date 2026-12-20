/**
 * Play the four thresholds with real saves in a disposable Chrome profile.
 * node tools/browser/check-keeper-halls.mjs [screenshot-directory]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { startSession } from './cdp.mjs';
import { createGame } from '../../src/core/game.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { SIGHT_RADIUS } from '../../src/world/mapMemory.js';
import { createWorld } from '../../src/world/world.js';
import { keepersOf, woundedHealth } from '../../src/systems/keepers.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';

const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const world = createWorld('everwake', WORLD.radius);
const desktop = { w: 1280, h: 800, dpr: 1, mobile: false };
const phone = { w: 390, h: 844, dpr: 1, mobile: true };
const sideways = { w: 844, h: 390, dpr: 1, mobile: true };

function byDoor(id, seals = 0) {
  const game = createGame(world);
  const keepers = keepersOf(game);
  const guard = keepers.find(e => e.type === id + 'Keeper');
  const at = guard ? guard.site : world.pass.foot;
  if (!guard) for (const k of keepers.reverse().slice(0, seals)) game.enemies.kill(k);
  game.player.position = { ...at };
  game.memory.observe(at, SIGHT_RADIUS);
  game.memory.markWalked(at);
  game.clock.turn = 38;
  return serializeGame(game);
}

const s = await startSession({ serverPort: 8159 });
const shot = async name => { if (shots) await s.screenshot(join(shots, name + '.png')); };
const check = async expression => assert.ok(await s.until(() => s.ev(expression), 15000), expression);
const shown = selector => check(`!!document.querySelector(${JSON.stringify(selector)})?.offsetWidth`);
const text = selector => s.ev(`document.querySelector(${JSON.stringify(selector)})?.textContent`);
const save = field => s.ev(`JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})).${field}`);
const press = async (selector, touch = false) => {
  await shown(selector);
  const center = await s.ev(`(() => {
    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await s.tap(center.x, center.y, touch);
};
const key = async (key, code) => {
  for (const type of ['keyDown', 'keyUp']) await s.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code });
  await s.frame();
};

async function enter(id, count, motion, device) {
  await s.setViewport(device);
  await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion ? 'no-preference' : 'reduce' }] });
  await s.openSave(SAVE_KEY, byDoor(id, count), { url: s.appUrl + '?seed=everwake' });
  // On a narrow screen a first-time field hint occupies the place card's space.
  await check("!!document.querySelector('#place-action button')");
  if (await s.ev("!!document.querySelector('.hint button')?.offsetWidth")) await press('.hint button', device.mobile);
  await shown('#place-action button');
  if (shots) await s.wait(850); // let the title screen finish fading off the map
  await s.frame();
  const label = id === 'stair' ? id + '-' + count : id;
  await shot(label + '-map');
  await press('#place-action button', device.mobile);
  await shown('#keeper-hall[open][data-room="gate"] .gl-layer');
  await s.frame();
  await shot(label + '-gate');
  assert.match(await text('#hall-advance'), id === 'stair' ? /Watch/ : /Enter/);
  await press('#hall-advance', device.mobile);
  if (motion && shots) {
    await s.wait(295);
    await shot(label + '-crossing');
  }
  await shown('#keeper-hall[open][data-room="inside"]');
  if (motion) await s.wait(760);
  await s.frame();
  await shot(label + '-room');
  assert.equal(await save('battle'), null);
  if (id !== 'stair') assert.equal(await save('clock.turn'), 38, 'reading a keeper costs no turn');
  else assert.equal(await s.ev("document.querySelectorAll('#hall-seals .broken').length"), count);
}

async function challenge(name, device, motion) {
  await shown('#keeper-hall[open][data-room="inside"]');
  // A deliberate second tap, outside the phone's double-tap window.
  if (!motion) await s.wait(650);
  await press('#hall-advance', device.mobile);
  await shown('#battle-dialog[open] .gl-layer');
  if (motion && shots && name !== 'stone') {
    await s.wait(890);
    await shot(name + '-drop');
  }
  if (motion && name === 'stone') {
    await shown('#battle-dialog.is-boss-intro');
    await key('Enter', 13);
  }
  await shown('#battle-dialog[open]:not(.is-boss-intro) .battle-enemy');
  await s.wait(650);
  await s.frame();
  assert.equal(await save('battle.turn'), 1);
  await shot(name + '-battle');
  const hero = await s.ev(`(() => {
    const r = document.querySelector('.battle-plate--you').getBoundingClientRect();
    return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom < innerHeight;
  })()`);
  assert.ok(hero, name + ' player plate');
  // Tap the torso, well above the slot on the ground.
  const point = await s.ev(`(() => {
    const r = document.querySelector('.battle-enemy').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.top * 0.57 };
  })()`);
  await s.tap(point.x, point.y, device.mobile);
  await shown('#battle-message[data-shown]');
  await press('#battle-basics [data-kind="endTurn"]', device.mobile);
  await check(`JSON.parse(localStorage.getItem('${SAVE_KEY}')).battle?.turn === 2`);
  await s.wait(motion ? 1900 : 360);
  await shot(name + '-second-turn');
  await s.setViewport(sideways);
  await s.wait(550);
  await shot(name + '-sideways');
  await s.setViewport(device);
  await s.wait(500);
  await press('#battle-basics [data-kind="flee"]', device.mobile);
  await check("!document.querySelector('dialog[open]')");
  assert.equal(await save('battle'), null);
  console.log(name, 'entered, inspected, fought and fled');
}

try {
  await enter('stone', 0, true, desktop);
  await press('#hall-pack');
  await shown('#pack-dialog[open]');
  await key('Escape', 27);
  await shown('#keeper-hall[open][data-room="inside"]');
  await challenge('stone', desktop, true);
  await enter('thorn', 0, false, phone);
  await press('#hall-back', true);
  await check("!document.querySelector('dialog[open]')");
  // Late events after the hall has closed must be harmless, even before the next visit.
  await s.ev(`(() => {
    document.querySelector('#keeper-hall').dispatchEvent(new Event('cancel', { cancelable: true }));
    document.querySelector('#hall-back').click();
    document.querySelector('#hall-pack').click();
  })()`);
  await s.frame();
  assert.deepEqual(s.logs.filter(l => l.startsWith('EXC ')), []);
  assert.equal(await s.ev("!!document.querySelector('dialog[open]')"), false);
  assert.equal(await save('clock.turn'), 38);
  await press('#place-action button', true);
  await press('#hall-advance', true);
  await challenge('thorn', phone, false);
  await enter('iron', 0, true, desktop);
  await challenge('iron', desktop, true);
  await enter('stair', 1, false, phone);
  assert.ok(await s.ev("document.querySelector('#hall-advance').disabled"));
  await press('#hall-watch summary', true);
  assert.match(await text('#hall-watch p'), /hammer/);
  await key('Escape', 27);
  await check("!document.querySelector('dialog[open]')");
  assert.equal(await save('scene'), null);
  const fullHealth = ENEMY_TYPES.stairWarden.health;
  await enter('stair', 2, true, desktop);
  assert.match(await text('#hall-foe'), new RegExp(`\\b${fullHealth} HP\\b`));
  await challenge('stair', desktop, true);
  await enter('stair', 3, false, phone);
  assert.match(await text('#hall-foe'), new RegExp(`\\b${woundedHealth(fullHealth)} HP\\b`));
  await challenge('wounded', phone, false);
  assert.deepEqual(s.logs.filter(l => /^(EXC|error|LOG error)/.test(l)), []);
} catch (err) {
  await shot('failed');
  console.error(s.logs.slice(-6));
  throw err;
} finally {
  await s.close();
}
