/**
 * Browser check of walking into a cave (systems/interior.js), in the game
 * itself: beside a cave nobody holds, the place card says Enter; pressing
 * it goes dark, names the cave and turns the map to its inside
 * (ui/caveVeil.js); a reload comes back inside; taps
 * on the floor walk to the first chamber, whose scene opens; a reload
 * comes back to that scene; and from the mouth, Leave goes back to the land.
 * Check the insight shown after a scene and the supplies picked up on the floor.
 *
 * The same moves are made on a twin game in Node, which is how the script
 * knows where the wanderer stands inside and what has been seen.
 *
 * A ruin is walked the same way (stage 2): `ruins` for a small one, `great` for a great one (its guard put down first).
 *
 * Usage: node tools/browser/cave-walk.mjs [screenshotDir] [desktop|phone] [cave|ruins|great]
 * Starts its own dev server (port 8137) and headless Chrome; see cdp.mjs.
 * Exits non-zero on any failure.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO } from './cdp.mjs';

const shotDir = process.argv[2] ?? null;
const phone = process.argv[3] === 'phone';
const place = ['ruins', 'great'].includes(process.argv[4]) ? process.argv[4] : 'cave';
const siteType = place === 'cave' ? 'cave' : 'ruins';
const word = siteType; // (the button's word for it: "Enter cave", "Enter ruins")
const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const C = await imp('src/render/camera.js');
const T = await imp('src/render/tiltView.js');
const { hexToScreen } = await imp('src/render/gridView.js');
const { createWorld } = await imp('src/world/world.js');
const { hexDistance, hexEquals, hexNeighbors } = await imp('src/world/hex.js');
const { createGame, createTurnSystem } = await imp('src/core/game.js');
const { createCombatReactions } = await imp('src/systems/battleFlow.js');
const { siteGuards } = await imp('src/systems/enemies.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const { insideLayout, interiorLayout, standInside } = await imp('src/systems/interior.js');
const { itemDef } = await imp('src/data/items.js');
const { findPath } = await imp('src/world/pathfinding.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const SLOT = await imp('src/systems/saveSlot.js');
const { WORLD } = await imp('src/data/expeditionTuning.js');

const SEED = 'everwake';
const world = createWorld(SEED, WORLD.radius);
const vp = phone ? { w: 390, h: 844, dpr: 3, mobile: true } : { w: 1280, h: 800, dpr: 1, mobile: false };

const s = await startSession();
const { ev, frame, tap, logs } = s;
let failures = 0;
const check = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else { failures++; console.log('  FAIL ' + msg); } };
const text = (id) => ev(`document.getElementById('${id}').textContent`);
const isOpen = (id) => ev(`document.getElementById('${id}').open`);
const shot = async (name) => { if (shotDir) await s.screenshot(join(shotDir, `${place}-${phone ? 'phone' : 'desktop'}-${name}.png`)); };
const url = `${s.appUrl}?seed=${SEED}&all=1`;
/** The HUD's boxes, padded by `pad` px: a touch within about 24 px of a button is snapped onto it, a mouse click is not. */
const hudBoxes = (pad) => ev(`[...document.querySelectorAll('button, #selection-readout, #player-status, #clock-status, #inventory-status, .hud-bottom')].map(b => { const r = b.getBoundingClientRect(); return r.width ? [r.left - ${pad}, r.top - ${pad}, r.right + ${pad}, r.bottom + ${pad}] : null; }).filter(Boolean)`);

/** The crossing's veil (ui/caveVeil.js): whether it is up, and waiting for it to have gone. */
const veilUp = () => ev(`!document.getElementById('cave-veil').hidden`);
const veilGone = (ms = 6000) => s.until(async () => !(await veilUp()), ms);

/** A twin game beside a cave nobody holds, its ground mapped. */
function twinAtCave(nookKind = null) {
  const game = createGame(world);
  const cave = world.pois.find((p) => p.type === siteType && (place === 'cave' || !!p.great === (place === 'great')) && (place === 'great' || !siteGuards(game, p).length)
    && hexNeighbors(p).some((h) => world.isWalkable(h) && !game.enemies.at(h))
    && (!nookKind || interiorLayout(game, p).nooks.some((n) => n.kind === nookKind)));
  for (const e of siteGuards(game, cave)) game.enemies.kill(e);
  const stand = hexNeighbors(cave).find((h) => world.isWalkable(h) && !game.enemies.at(h));
  game.player.position = { q: stand.q, r: stand.r };
  game.memory.observe(stand, SIGHT_RADIUS);
  game.memory.markWalked(stand);
  return { game, cave, turns: createTurnSystem({ reactions: createCombatReactions() }) };
}

/**
 * The page's view inside, once Recentre has been pressed: composed as main.js composes it (render/camera.js
 * insideCamera), from the twin's own place and memory, and from what only the page knows, which it leaves on the
 * canvas at Recentre (`data-inside`): the part of the screen its HUD leaves, and its zoom, slant and turn.
 */
async function insideView(game) {
  const layout = insideLayout(game);
  const { free, foot, zoom, squash, angle } = JSON.parse(await ev(`document.getElementById('world-canvas').dataset.inside`));
  const heightAt = T.makeHeightAt(layout.has, layout.tileAt, game.interior.memory, T.INSIDE_UNKNOWN_HEIGHT);
  const at = game.interior.position;
  const made = C.createCamera({ zoom, squash, angle, bounds: C.gridWorldBounds(layout.radius) });
  const points = C.insideInterest({ layout, memory: game.interior.memory, at, opened: game.interior.opened, distance: hexDistance, neighbors: hexNeighbors });
  const cam = C.insideCamera(T, made, vp.w, vp.h, { at, radius: layout.radius, points, free, foot, heightAt });
  return T.createTiltView(cam, vp.w, vp.h, heightAt, layout.has);
}

/** Load one step from a real find, walk onto it and compare the notice with what reached the pack. */
async function checkFind(kind) {
  const { game, cave, turns } = twinAtCave(kind);
  if (kind === 'seam') game.progress.research.picks = 1;
  turns.perform(game, { type: 'interact', at: { q: cave.q, r: cave.r } });
  const layout = insideLayout(game);
  const { at } = layout.nooks.find((n) => n.kind === kind);
  const beside = hexNeighbors(at).find((h) => layout.isWalkable(h) && layout.chamberAt(h) < 0);
  standInside(game, beside);
  await s.openSave(SLOT.SAVE_KEY, serializeGame(game), { url });
  await s.until(() => ev("!document.getElementById('start-dialog').getClientRects().length"));
  await s.click('#recenter');
  const p = hexToScreen(await insideView(game), at);
  const step = turns.perform(game, { type: 'interiorMove', to: at });
  const got = step.events.find((e) => e.type === 'nookFound').found;
  const expected = Object.entries(got).map(([id, n]) => `+${n} ${itemDef(id).name}`);
  check(Object.entries(got).every(([id, n]) => game.expedition.tally.found[id] === n), 'the expedition’s finds include the pickup');
  check(expected.length > 0 && !(await text('pickups')), 'a load shows no earlier pickups');
  await tap(p.x, p.y, vp.mobile);
  check(await s.until(async () => {
    const notice = await text('pickups');
    return expected.every((line) => notice.includes(line));
  }, 3000), `${kind} shows ${expected.join(' and ')} on the map`);
  await s.wait(400);
  await shot('6-' + kind);
  check(await ev(`[...document.querySelectorAll('#pickups .chip')].length === ${expected.length}
    && [...document.querySelectorAll('#pickups .chip')].every(c => {
      const r = c.getBoundingClientRect();
      return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight
        && getComputedStyle(c).pointerEvents === 'none' && Number(getComputedStyle(c).opacity) > 0.9;
    })`), 'each find is visible and leaves the floor tappable');
  check(await s.until(async () => !(await text('pickups')), 3500), 'finds clear without a tap');
}

try {
  await s.setViewport(vp);
  const { game, cave, turns } = twinAtCave();
  await s.openSave(SLOT.SAVE_KEY, serializeGame(game), { url });
  await frame();
  await shot('1-outside');
  const button = await ev(`document.querySelector('#place-action button')?.textContent ?? ''`);
  check(new RegExp(`Enter ${word}`).test(button), `beside the ${word} the place card says Enter ("${button.trim()}")`);

  // In.
  await s.click('#place-action button');
  const entry = turns.perform(game, { type: 'interact', at: { q: cave.q, r: cave.r } });
  check(entry.ok && !!game.interior, 'the twin goes in');
  check(await veilUp(), 'the screen goes dark first');
  check(await s.until(async () => (await text('player-status')).startsWith('Inside '), 3000), `the map turns to the inside: "${await text('player-status')}"`);
  check(await s.until(async () => (await ev(`document.getElementById('cave-veil').dataset.phase`)) === 'card', 2000)
    && (await ev(`document.querySelector('.cave-veil__title').textContent`)) === cave.name, `the dark names the cave: "${await ev(`document.querySelector('.cave-veil__title').textContent`)} · ${await ev(`document.querySelector('.cave-veil__line').textContent`)}"`);
  await s.wait(300);
  await shot('2a-crossing');
  check(await veilGone(), 'and the dark opens on the inside');
  await s.wait(900);
  await shot('2-inside-mouth');
  const earned = entry.events.find((e) => e.type === 'insightEarned');
  if (earned) check((await text('pickups')).includes(`+${earned.insight} Insight`), 'insight earned on entry shows after the crossing');
  check(new RegExp(`Leave ${word}`).test(await ev(`document.querySelector('#place-action button')?.textContent ?? ''`)), 'at the mouth the place card offers Leave');

  // A reload comes back inside.
  await s.send('Page.navigate', { url });
  await s.passMenu();
  check(await s.until(async () => (await text('player-status')).startsWith('Inside '), 5000), 'a reload comes back inside the cave');
  await s.wait(500);
  await shot('3-inside-reloaded');

  // Walk to the first chamber, a leg at a time: the furthest hex of the way that is seen and clear of the HUD.
  const layout = insideLayout(game);
  const costOf = (h) => (layout.isWalkable(h) ? 1 : Infinity);
  let insight = 0;
  for (let leg = 0; leg < 14 && !game.scene; leg++) {
    await s.click('#recenter');
    await frame();
    const view = await insideView(game);
    // (Where the HUD crowds the cave on a phone, the tap is a mouse's, which may land nearer a button.)
    const far = await hudBoxes(26);
    const near = await hudBoxes(5);
    let hud = far;
    const clear = (x) => { const p = hexToScreen(view, x); return p.x > 30 && p.x < vp.w - 30 && p.y > 30 && p.y < vp.h - 30 && !hud.some(([l, t, r, b]) => p.x >= l && p.x <= r && p.y >= t && p.y <= b); };
    // The seen floor that can be tapped and is nearest the chamber by the way there (the page walks to it over
    // seen floor, by the same pathfinding, so the twin's way is the page's).
    const seenFloor = (h) => (layout.isWalkable(h) && game.interior.memory.isKnown(h) ? 1 : Infinity);
    // (A barred cell is seen, and not walked to: systems/mechanisms.js.)
    const left = (h) => findPath(h, layout.chambers[0].at, { costOf }).path?.length ?? Infinity;
    // (The first leg stops in the passage, short of the chamber, so there is a picture of the cave with nothing over it.)
    const pick = () => layout.floor.filter((h) => game.interior.memory.isKnown(h) && clear(h) && !hexEquals(h, game.interior.position)
      && left(h) < left(game.interior.position) && (leg > 0 || layout.chamberAt(h) < 0) && findPath(game.interior.position, h, { costOf: seenFloor }).found)
      .sort((x, y) => left(x) - left(y))[0];
    let to = pick();
    const byMouse = !to;
    if (!to) { hud = near; to = pick(); }
    if (!to) { check(false, `no seen floor nearer the chamber can be tapped on leg ${leg}`); break; }
    const p = hexToScreen(view, to);
    await tap(p.x, p.y, vp.mobile && !byMouse);
    // The twin walks the same way, stopping where a chamber opens.
    for (const h of findPath(game.interior.position, to, { costOf: seenFloor }).path.slice(1)) {
      const step = turns.perform(game, { type: 'interiorMove', to: h });
      if (!step.ok) check(false, 'a twin step was refused');
      insight += step.events?.find((e) => e.type === 'insightEarned')?.insight ?? 0;
      if (game.scene) break;
    }
    // (A step inside is not a turn, so the clock says nothing: the page's own save says where it stands.)
    const want = JSON.stringify([game.interior.position.q, game.interior.position.r]);
    const turn = String(game.clock.turn);
    const there = () => ev(`JSON.stringify(JSON.parse(localStorage.getItem(${JSON.stringify(SLOT.SAVE_KEY)}) || '{}').interior?.position ?? null)`);
    check(await s.until(async () => (await there()) === want, 8000), `leg ${leg + 1}: the walk arrives (${want}: ${await there()})`);
    check((await text('clock-status')).endsWith(`turn ${turn}`), `leg ${leg + 1}: the walk took no turn (turn ${turn}: "${await text('clock-status')}")`);
    await s.wait(500);
    if (leg === 0) await shot('3b-in-the-passage');
  }
  check(!!game.scene, 'the twin reaches the first chamber, and its scene opens');
  check(await s.until(() => isOpen('event-dialog'), 5000), `the chamber's scene opens in the game: "${await text('event-title')}"`);
  await s.wait(800);
  await shot('4-first-chamber-scene');

  // Keep the game's own save from the chamber for the reload check.
  const chamberSave = await ev(`localStorage.getItem(${JSON.stringify(SLOT.SAVE_KEY)})`);
  if (place !== 'great') {
    check(insight > 0 && !(await text('pickups')), 'the first room earns insight and holds the notice while its scene is open');
    await s.until(() => ev("!document.getElementById('event-dialog').hasAttribute('data-intro')"), 12000);
    await s.click('#event-options button[data-nature="leave"]');
    await s.until(() => ev("document.getElementById('event-dialog').dataset.stage === 'outcome'"), 2000);
    await s.click('#event-next');
    check(await s.until(async () => !(await isOpen('event-dialog')) && (await text('pickups')).includes(`+${insight} Insight`), 3000),
      `+${insight} Insight shows after the scene closes`);
    await s.wait(700);
    await shot('4b-insight');
  }
  // A reload comes back to the scene, inside.
  await s.openSave(SLOT.SAVE_KEY, chamberSave, { url });
  check(await s.until(() => isOpen('event-dialog'), 6000), 'a reload comes back to the chamber’s scene');
  check((await text('player-status')).startsWith('Inside '), 'and still inside');

  // Out: a fresh twin, in, and Leave at once.
  const b = twinAtCave();
  await s.openSave(SLOT.SAVE_KEY, serializeGame(b.game), { url });
  await s.click('#place-action button');
  await s.until(async () => (await text('player-status')).startsWith('Inside '), 3000);
  // (A tap moves the name card on.)
  await s.until(async () => (await ev(`document.getElementById('cave-veil').dataset.phase`)) === 'card', 2000);
  await tap(vp.w / 2, vp.h / 2, vp.mobile);
  check(await veilGone(3000), 'a tap moves the name card on');
  await s.click('#place-action button');
  check(await s.until(async () => (await text('player-status')).startsWith('You'), 3000), `Leave goes back to the land: "${await text('player-status')}" · "${await text('selection-readout')}"`);
  check(await veilGone(3000), 'and the way out clears');
  await s.wait(500);
  await shot('5-outside-again');
  check(new RegExp(`Enter ${word}`).test(await ev(`document.querySelector('#place-action button')?.textContent ?? ''`)), 'a place left untouched can be entered again');

  if (place !== 'great') await checkFind(place === 'cave' ? 'cache' : 'seam');

  const errors = logs.filter((l) => /^EXC|^error|LOG error/i.test(String(l)));
  check(errors.length === 0, `no errors in the console${errors.length ? `: ${errors.slice(0, 5).join(' | ')}` : ''}`);
} finally {
  await s.close();
}
console.log(failures ? `${failures} failure(s)` : 'All cave checks passed.');
process.exitCode = failures ? 1 : 0;
