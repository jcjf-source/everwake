/**
 * Browser smoke check of the current build, on each viewport in cdp.mjs:
 * the page loads clean and its HUD fits, the core flows work (a step, a
 * route walked, Wait, a site's scene opened and answered, a battle opened
 * and played, the Pack, Map and Log dialogs, a return to the sanctuary
 * and setting out again), and a reload resumes the saved game.
 *
 * It checks that things *happen* (the turn moves, the player moves, a
 * dialog opens and closes), not the exact text the page shows: the text
 * comes from pure modules that the unit tests cover. Games that need a
 * particular situation (beside a site, in a battle) are prepared in Node
 * with the real game modules, saved into the page's storage, and continued.
 *
 * Usage: node tools/browser/check-world.mjs [screenshotDir]
 * Set VIEWPORT=<name fragment> (e.g. phone-390) to run a single viewport, PARTS=beast,home to run only those parts.
 * Starts its own dev server (port 8137) and headless Chrome; see cdp.mjs.
 * Exits non-zero on any failure. Screenshots are written only if a
 * directory is given.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO, VIEWPORTS } from './cdp.mjs';

const shotDir = process.argv[2] ?? null;
const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const C = await imp('src/render/camera.js');
const T = await imp('src/render/tiltView.js');
/** The main view to check: the tilted view drawn with WebGL (the default), `EVERWAKE_VIEW=tilt` (on 2D canvases) or `EVERWAKE_VIEW=flat`. */
const VIEW = ['flat', 'tilt'].includes(process.env.EVERWAKE_VIEW) ? process.env.EVERWAKE_VIEW : 'gl';
/** The page's main view of `cam` for a Node game's fog (`memory`): tilted or flat, as VIEW. */
const mainView = (cam, w, h, memory = null) => (VIEW === 'flat'
  ? C.cameraToView(cam, w, h)
  : T.createTiltView(cam, w, h, T.makeHeightAt(world.has, world.tileAt, memory), world.has));
const { hexToScreen } = await imp('src/render/gridView.js');
const { createZoneWorld } = await imp('src/world/zones.js');
const { hexDistance, hexEquals, hexNeighbors } = await imp('src/world/hex.js');
const { createGame, createTurnSystem } = await imp('src/core/game.js');
const { createCombatReactions } = await imp('src/systems/battleFlow.js');
const { fillDebugPouch } = await imp('src/systems/pouch.js');
const { inSanctuaryWard } = await imp('src/systems/enemies.js');
const { planRoute, planTowards } = await imp('src/systems/movement.js');
const { planningCost, WAKE_UNITS } = await imp('src/systems/wake.js');
const { SIGHT_RADIUS } = await imp('src/world/mapMemory.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const { openTravelScene } = await imp('src/systems/sites.js');
const { sightIn } = await imp('src/systems/pois.js');
const { keepersOf } = await imp('src/systems/keepers.js');
const SLOT = await imp('src/systems/saveSlot.js');

const { HOLD } = await imp('src/data/expeditionTuning.js');
/** What a bar button says once the bar is used: the move done, or the others resting (ui/battlePanel.js usedWord). */
const usedWhy = (why) => why === 'done' || why === 'rests';
const SEED = 'everwake';
const world = createZoneWorld(SEED);

const s = await startSession();
const { ev, frame, mouse, tap, logs } = s;
let failures = 0;
const fail = (msg) => { failures++; console.log('  FAIL ' + msg); };
const check = (cond, msg) => { if (cond) console.log('  ok   ' + msg); else fail(msg); };
// (A line's dots are held to the words before them with a no-break space: ui/hud.js keepDots.)
const text = (id) => ev(`document.getElementById('${id}').textContent.replaceAll('\\u00a0', ' ')`);
const isOpen = (id) => ev(`document.getElementById('${id}').open`);
const shot = async (name) => { if (shotDir) await s.screenshot(join(shotDir, `${name}.png`)); };
const num = (x) => Number(x.replace('−', '-'));

async function clickEl(sel) {
  if (!(await s.click(sel))) throw new Error(`no element ${sel}`);
}
async function pressEscape() {
  await s.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await s.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await frame();
}
const until = (fn, ms = 8000) => s.until(fn, ms);

/** Player position (status line) and turn (clock line). */
async function playerState() {
  const m = (await text('player-status')).match(/^You · q (−?\d+), r (−?\d+)$/);
  const c = (await text('clock-status')).match(/ · turn (\d+)$/);
  return m && c ? { pos: { q: num(m[1]), r: num(m[2]) }, turn: Number(c[1]) } : null;
}
const travelling = async () => (await text('selection-readout')).startsWith('Travelling');

/**
 * Open the app on SEED. Storage is cleared first. With `game` (prepared in
 * Node), that game is saved and the start screen's Continue is pressed;
 * with `keepSave`, storage is left as it is (a reload).
 */
async function load({ game = null, keepSave = false } = {}) {
  // `all=1`: everything on screen from the start and no first-time hints (ui/firstTime.js), so the checks
  // see every control; the newcomer's view is the tour's (tools/browser/tour.mjs).
  const url = `${s.appUrl}?seed=${SEED}&view=${VIEW}&all=1`;
  if (game && !keepSave) await s.openSave(SLOT.SAVE_KEY, serializeGame(game), { url });
  else {
    if (!keepSave) await s.send('Storage.clearDataForOrigin', { origin: new URL(s.appUrl).origin, storageTypes: 'local_storage' });
    await s.send('Page.navigate', { url });
    await until(() => ev(`!!document.getElementById('seed-text') && document.getElementById('seed-text').textContent.length > 0`));
    await frame();
    await s.passMenu();
  }
  // A new world opens on the sanctuary (core/game.js isWaiting): set out as they are, and wait out the crossing.
  if (await isOpen('sanctuary-dialog')) await setOutAndCross();
  await frame();
}

/** Press Set out and wait until the crossing (ui/crossingVeil.js) has faded in on the map. */
async function setOutAndCross() {
  await clickEl('#set-out');
  await until(() => ev(`!document.getElementById('crossing-veil').open && !document.getElementById('sanctuary-dialog').open`), 8000);
  // Closed, but drawn until its exit animation ends (css/motion.css): wait until it is gone.
  await until(() => ev(`document.getElementById('sanctuary-dialog').getBoundingClientRect().width === 0`));
}

/** The camera the page starts with, centred on `h`. */
const cameraOn = (h, w, hh) => C.centerOnHex(C.createCamera({ zoom: C.initialZoom(w, hh), bounds: C.gridWorldBounds(world.radius) }), h);
/**
 * HUD boxes a tap must avoid, padded, with room for a row of action buttons above the bottom stack. A phone on its side
 * has no such room to spare (the painted frames, cdf9e22, left 155px of map): there the boxes are the HUD as it stands,
 * and `onMap` asks the page whether the spot is the map's.
 */
const hudBoxes = () => ev(`[...document.querySelectorAll('button, #selection-readout, #player-status, #clock-status, #inventory-status, .hud-bottom')].map(b => { const r = b.getBoundingClientRect(); return r.width ? [r.left - 24, r.top - (innerHeight <= 500 ? 24 : 80), r.right + 24, r.bottom + 24] : null; }).filter(Boolean)`);
/** Is the map what a finger at `p` touches, with no part of the HUD over it? */
const onMap = (p) => ev(`!!document.elementFromPoint(${p.x}, ${p.y})?.matches('canvas')`);

/** A Node game standing on `at`, its ground mapped and walked, as if walked there. */
function standOn(game, at) {
  game.player.position = { q: at.q, r: at.r };
  game.memory.observe(at, SIGHT_RADIUS);
  game.memory.markWalked(at);
  return game;
}

// ---------------------------------------------------------------- the checks

/** The page loads clean and the HUD fits the viewport. */
async function verifyLayout(name, w) {
  await load();
  const st = await playerState();
  check(st && hexEquals(st.pos, world.sanctuary) && st.turn === 0, 'a new game starts on the sanctuary at turn 0');
  const box = await ev(`(() => {
    const vis = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; };
    const ids = ['seed-button', 'health-status', 'clock-status', 'wait-button', 'pack-button', 'wake-bar', 'selection-readout', 'zoom-in', 'zoom-out', 'recenter'];
    const bad = ids.filter((id) => !vis(id));
    const bs = [...document.querySelectorAll('#wake-bar, #selection-readout')].map(e => e.getBoundingClientRect());
    const covered = [...document.querySelectorAll('.hud-zoom button, .hud-info button, .hud-pack button')].filter(c => { const r = c.getBoundingClientRect(); return bs.some(b => !(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom)); }).map(c => c.id);
    return { bad, covered, sw: document.scrollingElement.scrollWidth };
  })()`);
  check(box.bad.length === 0, `the HUD is on screen ${box.bad.join(', ')}`);
  check(box.covered.length === 0, `the bottom stack covers no control ${box.covered.join(', ')}`);
  check(box.sw <= w, `no horizontal scroll (${box.sw} ≤ ${w})`);
  await shot(`${name}-start`);
}

/** A step, Wait, and a route walked each take turns; a reload resumes the game. */
async function verifyMovement(w, h, isTouch) {
  await load();
  const view = mainView(cameraOn(world.sanctuary, w, h), w, h, createGame(world).memory);
  let hud = await hudBoxes();
  const clear = (x) => { const p = hexToScreen(view, x); return p.x > 30 && p.x < w - 30 && p.y > 30 && p.y < h - 30 && !hud.some(([l, t, r, b]) => p.x >= l && p.x <= r && p.y >= t && p.y <= b); };
  const tapHex = async (x) => { const p = hexToScreen(view, x); await tap(p.x, p.y, isTouch); };
  const step = hexNeighbors(world.sanctuary).find((x) => world.isWalkable(x) && clear(x));
  if (!step) { fail('no clear neighbour to step to'); return; }
  check(await onMap(hexToScreen(view, step)), 'the hex beside the player is the map\'s to tap, with nothing over it');
  await tapHex(step);
  let st = await playerState();
  check(hexEquals(st.pos, step) && st.turn === 1, `a tap beside the player steps there (turn ${st.turn})`);

  await clickEl('#wait-button');
  st = await playerState();
  check(hexEquals(st.pos, step) && st.turn === 2, `Wait takes a turn and stays put (turn ${st.turn})`);

  hud = await hudBoxes(); // (a step may bring actions, or a taller stack)
  const g = standOn(createGame(world), step);
  const far = g.memory.knownHexes()
    .filter((x) => hexDistance(x, step) >= 3 && clear(x) && !world.poiAt(x) && world.isWalkable(x))
    .map((x) => ({ x, r: planRoute(world, step, x, { knows: g.memory.isKnown, stepCost: planningCost(g) }) }))
    .find(({ r }) => r.status === 'ok' && r.path.length <= 5);
  if (!far) { fail('no clear route target'); return; }
  await tapHex(far.x);
  check((await playerState()).turn === 2, 'the first tap only previews the route');
  await tapHex(far.x);
  await until(async () => !(await travelling()), 15000);
  st = await playerState();
  check(st.turn > 2 && !hexEquals(st.pos, step), `the second tap walks the route, a turn a step (turn ${st.turn})`);
  // The Wake is told in words: its band, never a number (ui/wakeText.js).
  check(/^(Quiet|Stirring|Restless|Surging|Breaking)/.test(await text('wake-text')) && !/\d/.test(await text('wake-text')), `the Wake bar shows the Wake's band: "${await text('wake-text')}"`);

  await load({ keepSave: true });
  const back = await playerState();
  check(back && hexEquals(back.pos, st.pos) && back.turn === st.turn, `a reload resumes at turn ${back?.turn}`);
}

/**
 * W07: auto-walk. Tapping a site sighted from afar twice walks towards it, and the walk goes on
 * past the edge of the map it started from until the site is in reach. A travel event on the way
 * is answered and the site tapped again.
 */
async function verifyAutoWalk(w, h, isTouch) {
  await load();
  const hud = await hudBoxes();
  // A spot a few hexes out with a site sighted from it whose first leg ends short of it,
  // so reaching it takes more than one leg.
  let g = null, view = null, site = null, from = null;
  const spots = [...world.cells].filter((x) => hexDistance(x, world.sanctuary) >= 4 && hexDistance(x, world.sanctuary) <= 10 && world.isWalkable(x) && !world.poiAt(x));
  for (const spot of spots) {
    const t = standOn(createGame(world), spot);
    sightIn(t);
    const v = mainView(cameraOn(spot, w, h), w, h, t.memory);
    const clear = (x) => { const p = hexToScreen(v, x); return p.x > 30 && p.x < w - 30 && p.y > 30 && p.y < h - 30 && !hud.some(([l, tp, r, b]) => p.x >= l && p.x <= r && p.y >= tp && p.y <= b); };
    const found = t.memory.sightedHexes().filter((x) => !t.memory.isKnown(x) && clear(x)).find((x) => {
      const way = planTowards(world, spot, x, { knows: t.memory.isKnown, stepCost: planningCost(t) });
      return way.status === 'ok' && hexDistance(way.destination, x) >= 2;
    });
    if (found) { g = t; view = v; site = found; from = spot; break; }
  }
  if (!site) { console.log('  skip no sighted site on screen'); return; }
  for (const e of g.enemies.list) if (hexDistance(e.position, from) <= 14) g.enemies.kill(e);
  await load({ game: g });
  const towards = (x) => planTowards(world, from, x, { knows: g.memory.isKnown, stepCost: planningCost(g) });
  const first = towards(site);
  const tapHex = async (x) => { const p = hexToScreen(view, x); await tap(p.x, p.y, isTouch); };
  for (let round = 0; round < 4; round++) {
    // The first tap previews; after a stop the route is still planned, and one tap walks on.
    await tapHex(site);
    if (!(await travelling())) await tapHex(site);
    await until(async () => !(await travelling()), 20000);
    if (await isOpen('event-dialog')) await answerScene();
    if (await isOpen('battle-dialog')) break;
    const st = await playerState();
    if (hexDistance(st.pos, site) <= 1) break;
  }
  const st = await playerState();
  const d = hexDistance(st.pos, site);
  check(d <= 1 && hexDistance(first.destination, site) >= 2, `the walk goes on past the edge of the map until the site is in reach (${d} from it)`);
}

/**
 * A moment with a line to read (a lord's fall, a country's first sight) goes right under the status strip on a phone,
 * where the compass and the heals are too: its words are clear of them, and with the heals up the compass is as well.
 * (Laid out by hand with the words of a lord's fall: the real one takes a hunt.)
 */
async function verifyLongMoment(name) {
  const seen = await ev(`(async () => {
    const el = document.getElementById('moment'), trail = document.getElementById('trail'), heal = document.getElementById('heal-actions');
    const was = { trail: trail.hidden, heal: heal.hidden, heals: heal.innerHTML }; // (put back as they were)
    const box = (e) => e.getBoundingClientRect(), hit = (a, b) => a.width > 0 && b.width > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    trail.hidden = false; heal.hidden = false;
    heal.innerHTML = '<button class="hud-button hud-button--heal hud-button--use has-icon">+3</button>'.repeat(3);
    const crossed = [...heal.children].some((b) => hit(box(b), box(trail)));
    heal.innerHTML = was.heals; heal.hidden = was.heal;
    for (const [part, words] of Object.entries({ kicker: 'The Old Boar has fallen', title: 'The Greenwood grows calm', line: 'Steps here stir the land 25% less from now on.' })) el.querySelector('.moment__' + part).textContent = words;
    el.dataset.long = ''; el.hidden = false;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const words = [...el.children].map(box).filter((r) => r.width > 0);
    const under = [...document.querySelectorAll('#app button, .hud-info, .hud-bottom')].filter((e) => words.some((r) => hit(box(e), r))).map((e) => e.id || e.className);
    trail.hidden = was.trail;
    return { crossed, under, on: words.length > 1 && words.every((r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight) };
  })()`);
  await shot(`${name}-moment-long`);
  await ev(`(() => { const el = document.getElementById('moment'); el.hidden = true; delete el.dataset.long; })()`);
  check(seen.on && seen.under.length === 0, `one with a line to read is on screen and covers no control ${seen.under.join(', ')}`);
  check(!seen.crossed, 'the compass and the heals are clear of each other');
}

/**
 * A moment's title (ui/momentCard.js): the step that takes the Wake into Restless is told over the map,
 * on screen and clear of every control, and passes by itself.
 */
async function verifyMoment(name, w, h, isTouch) {
  await load();
  const hud = await hudBoxes();
  // A spot out past the sanctuary's ward (a step there adds Wake), with a clear neighbour to step to.
  let g = null, to = null, view = null;
  const spots = [...world.cells].filter((x) => hexDistance(x, world.sanctuary) >= 5 && hexDistance(x, world.sanctuary) <= 9
    && world.isWalkable(x) && !world.poiAt(x) && !inSanctuaryWard(world, x));
  for (const spot of spots) {
    const t = standOn(createGame(world), spot);
    const v = mainView(cameraOn(spot, w, h), w, h, t.memory);
    const clear = (x) => { const p = hexToScreen(v, x); return p.x > 30 && p.x < w - 30 && p.y > 30 && p.y < h - 30 && !hud.some(([l, tp, r, b]) => p.x >= l && p.x <= r && p.y >= tp && p.y <= b); };
    const next = hexNeighbors(spot).find((x) => world.isWalkable(x) && !world.poiAt(x) && !world.resourceAt(x) && !inSanctuaryWard(world, x) && clear(x));
    if (next) { g = t; to = next; view = v; break; }
  }
  if (!g) { console.log('  skip no clear step past the ward'); return; }
  for (const e of g.enemies.list) if (hexDistance(e.position, g.player.position) <= 14) g.enemies.kill(e);
  // One unit short of Restless: any step past the ward crosses into it.
  Object.assign(g.expedition, { wake: 49, wakeCarry: WAKE_UNITS - 1 });
  g.expedition.tally.peakWake = 49;
  g.progress.research = { herbGarden: 1 };
  g.expedition.tally.gathered.herbs = 1;
  await load({ game: g });
  const p = hexToScreen(view, to);
  await tap(p.x, p.y, isTouch);
  const title = () => ev(`document.getElementById('moment').hidden ? null : document.querySelector('#moment .moment__title').textContent`);
  check(await until(async () => (await title()) === 'The land grows restless', 4000), `crossing into Restless is told over the map: "${await title()}" (${await text('wake-text')})`);
  await s.wait(700); // its entrance is over
  await shot(`${name}-moment`);
  const box = await ev(`(() => {
    const words = [...document.querySelectorAll('#moment .moment__kicker, #moment .moment__title')].map((el) => el.getBoundingClientRect());
    const m = { left: Math.min(...words.map((r) => r.left)), top: Math.min(...words.map((r) => r.top)), right: Math.max(...words.map((r) => r.right)), bottom: Math.max(...words.map((r) => r.bottom)) };
    const hit = (r) => r.width > 0 && r.left < m.right && r.right > m.left && r.top < m.bottom && r.bottom > m.top;
    const under = [...document.querySelectorAll('#app button, .hud-info, .hud-bottom, .hud-title')].filter((el) => hit(el.getBoundingClientRect())).map((el) => el.id || el.className);
    return { m, under, taps: getComputedStyle(document.getElementById('moment')).pointerEvents };
  })()`);
  check(box.m.left >= 0 && box.m.right <= w && box.m.top >= 0 && box.m.bottom <= h, `its words are on screen (${Math.round(box.m.left)}–${Math.round(box.m.right)} of ${w})`);
  check(box.under.length === 0, `its words cover no control ${box.under.join(', ')}`);
  check(box.taps === 'none', 'it takes no taps');
  check(await until(() => ev(`document.getElementById('moment').hidden`), 6000), 'it passes by itself');
  await verifyLongMoment(name);

  // The Home line (the Wake bar) plans the walk home from out here: a press shows the route, a second walks it.
  const before = (await playerState()).turn;
  check(await ev(`!document.getElementById('home-estimate').disabled`), `away from the sanctuary the Home line can be pressed: "${await text('home-estimate')}"`);
  if (isTouch) {
    const strip = await ev(`(() => {
      const rect = id => document.getElementById(id).getBoundingClientRect();
      const bar = rect('wake-bar'), meter = rect('wake-meter'), home = rect('home-estimate'), turn = rect('turn-chip');
      const weather = document.getElementById('weather-line');
      const row = document.querySelector('.wake-bar__row').getBoundingClientRect();
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return {
        oneRow: meter.left >= bar.left && meter.right <= home.left && home.right <= turn.left && turn.right <= bar.right
          && row.height <= 2.75 * rem + 1 && meter.height <= 1.65 * rem,
        compact: weather.hidden ? bar.height <= row.height + 2 : rect('weather-line').height > 0,
        tappable: home.height >= 44 && document.elementFromPoint(home.x + home.width / 2, home.y + home.height / 2)?.id === 'home-estimate',
      };
    })()`);
    check(strip.oneRow, 'the Wake meter, Home and the turn fit side by side in one touch row');
    check(strip.compact, 'the strip makes room for weather only when there is a message');
    check(strip.tappable, 'Home keeps a clear tap target at least 44 px tall');
  }
  await clickEl('#home-estimate');
  const planned = await text('selection-readout');
  check(/^Route to Sanctuary · \d+ steps?/.test(planned) && (await playerState()).turn === before, `the first press plans the way home: "${planned}"`);
  check(await ev(`document.getElementById('home-bonus').getBoundingClientRect().height > 0`)
    && (await text('home-bonus')).includes('+3 herbs'), 'planning the way home reveals the pending garden reward');
  await shot(`${name}-home-preview`);
  await clickEl('#home-estimate');
  check(await until(async () => (await playerState())?.turn > before, 4000), 'the second press walks it');
  await until(async () => !(await travelling()), 20000);
}

/** A site's scene: the site's button opens it, Escape doesn't leave it, an option is taken, and it closes. (A shrine: caves and ruins are walked into since interiors, stages 1 and 2; npm run check:cave and check:ruin walk them.) */
async function verifyScene(name) {
  const ruins = world.pois
    .filter((p) => p.type === 'shrine') // the nearest shrine, however far
    .sort((a, b) => hexDistance(a, world.sanctuary) - hexDistance(b, world.sanctuary))[0];
  const beside = ruins && hexNeighbors(ruins).find((x) => world.isWalkable(x) && !inSanctuaryWard(world, x));
  if (!beside) { fail('no shrine with a walkable neighbour'); return; }
  const g = standOn(createGame(world), beside);
  if (!g.changes.siteEvent(ruins)) g.changes.recordSiteEvent(ruins, 'shrineMossStele', 1);
  for (const e of g.enemies.list) if (hexDistance(e.position, beside) <= 8) g.enemies.kill(e);
  await load({ game: g });
  const btn = await ev(`[...document.querySelectorAll('button[data-index]')].find(b => b.dataset.poi === 'shrine')?.dataset.index ?? null`);
  if (btn === null) { fail('no button for the shrine beside the player'); return; }
  await clickEl(`#place-card button[data-index="${btn}"]`);
  check(await isOpen('event-dialog'), `the shrine's button opens its scene: "${await text('event-title')}"`);
  await shot(`${name}-scene`);
  await pressEscape();
  check(await isOpen('event-dialog'), 'Escape does not leave an unanswered scene');
  await answerScene();
}

/** W07: a travel event under way on the road (no site) reopens on load and can be answered. */
async function verifyTravelScene() {
  const at = hexNeighbors(world.sanctuary).flatMap((x) => hexNeighbors(x)).find((x) => world.isWalkable(x) && !inSanctuaryWard(world, x));
  const g = standOn(createGame(world), at);
  for (const e of g.enemies.list) if (hexDistance(e.position, at) <= 8) g.enemies.kill(e);
  openTravelScene(g, 'travelCairn', 7);
  await load({ game: g });
  check(await isOpen('event-dialog') && (await text('event-title')) === 'The cairn', 'a travel event on the road reopens on load');
  await answerScene();
}

/** Answer the open scene: an option, then a pick (take nothing) or the outcome's button, until it closes or a fight starts. */
async function answerScene() {
  for (let i = 0; i < 8 && (await isOpen('event-dialog')) && !(await isOpen('battle-dialog')); i++) {
    // A scene arrives in steps (ui/eventPanel.js): a click on its title skips to the options, and takes nothing.
    if (await ev(`!!document.getElementById('event-dialog').dataset.intro`)) { await clickEl('#event-title'); await s.wait(450); }
    if (await ev(`!document.getElementById('event-outcome').hidden`)) await clickEl('#event-next');
    // A find that comes shut (ui/lootOpening.js) is opened first; its opening is waited out.
    else if (await ev(`document.getElementById('event-dialog').dataset.loot === 'sealed'`)) {
      await clickEl('#event-options button[data-option="open"]');
      await until(async () => !(await ev(`document.getElementById('event-dialog').dataset.loot ?? ''`)) && (await ev(`document.getElementById('event-options').dataset.reveal ?? 'done'`)) === 'done', 8000);
    }
    else if (await ev(`!!document.querySelector('#event-options button[data-option="skip"]')`)) {
      await clickEl('#event-options button[data-option="skip"]');
      // A pick goes straight on after a moment (ui/eventPanel.js TAKEN_HOLD).
      await until(async () => (await ev(`document.getElementById('event-dialog').dataset.stage`)) !== 'taken' || !(await isOpen('event-dialog')), 3000);
    }
    else {
      const opt = await ev(`[...document.querySelectorAll('#event-options button[data-option]')].find(b => b.getAttribute('aria-disabled') !== 'true')?.dataset.option ?? null`);
      if (opt === null) break;
      await clickEl(`#event-options button[data-option="${opt}"]`);
    }
  }
  check(!(await isOpen('event-dialog')) || (await isOpen('battle-dialog')), 'answering the scene closes it (or starts its fight)');
}

/** An upright phone with little height left after the browser bars. */
const SHORT_PHONE = { w: 320, h: 402, mobile: true, dpr: 2 };

async function verifyPhoneFan(cfg) {
  await s.setViewport(SHORT_PHONE);
  await frame();
  const clear = await until(() => ev(`(() => {
    const boxes = (sel) => [...document.querySelectorAll(sel)].map(b => b.getBoundingClientRect());
    const cards = boxes('#battle-hand [data-key]');
    const buttons = boxes('#battle-draw, #battle-discard, #battle-keep, .battle-basic--end, #battle-pouch button');
    const bars = boxes('.battle-plate:not([hidden]) .battle-bar').sort((a, b) => a.left - b.left);
    const top = Math.min(...cards.map(r => r.top));
    return cards.length === 4 && top > innerHeight / 2
      && cards.every(r => r.left >= 0 && r.right <= innerWidth && r.top < innerHeight - 60)
      && bars.length > 1 && bars.every((r, i) => (!i || bars[i - 1].right < r.left) && r.bottom <= Math.min(...buttons.map(b => b.top)))
      && buttons.length === 6 && buttons.every(r => r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth && r.bottom <= top);
  })()`));
  check(clear, 'on a short phone the fan sits below the piles, pouch, Keep and End turn, each at least 44px');
  await shot(`${cfg.name}-battle-short`);
  if (!clear) {
    await s.setViewport(cfg);
    await frame();
    return;
  }
  const corner = await ev(`(() => { const r = document.querySelector('#battle-hand [data-key]').getBoundingClientRect();
    return { x: r.left + r.width * 0.17, y: r.top + r.height * 0.2 }; })()`);
  const before = await text('battle-status');
  const at = Date.now() / 1000;
  await s.touch('touchStart', [corner], { timestamp: at });
  const raised = await until(() => ev(`(() => { const r = document.querySelector('#battle-hand [data-key="card0"].is-up')?.getBoundingClientRect();
    return r && r.width > 140 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
      && (r.left > ${corner.x} + 16 || r.bottom < ${corner.y} - 16); })()`));
  check(raised, 'pressing the turned corner lifts the whole card clear of the finger');
  await s.touch('touchEnd', [], { timestamp: at + 0.6 });
  await frame();
  check((await text('battle-status')) === before && await ev(`document.querySelectorAll('#battle-hand [data-key]').length === 4 && !document.querySelector('#battle-hand .is-up')`),
    'releasing a long press leaves the hand and energy alone');
  await s.setViewport(cfg);
  await frame();
}

/** Firefox can aim the click following touch-up at the Menu now under Flee.
 * Reproduce that sequence even in Chrome, where the target normally stays put. */
async function verifyFleeTap() {
  const blocked = await ev(`(() => {
    const b = document.querySelector('#battle-basics [data-kind="flee"]');
    const r = b.getBoundingClientRect();
    const p = { bubbles: true, pointerType: 'touch', pointerId: 11, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    b.dispatchEvent(new PointerEvent('pointerdown', p));
    b.dispatchEvent(new PointerEvent('pointerup', p));
    return !document.getElementById('seed-button').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  })()`);
  check(blocked && await until(async () => !(await isOpen('battle-dialog'))) && !(await isOpen('world-dialog')), 'Flee does not tap through to the Menu');
  await clickEl('#seed-button');
  check(await isOpen('world-dialog'), 'the next press opens the Menu');
  await clickEl('#world-close');
}

/**
 * Tapping a beast (ui/moveIntent.js enemyTap): the first tap shows its card (ui/enemyText.js enemyCard); from
 * farther off its Move to and attack walks up to it and starts the fight; beside you, a second tap starts it at once.
 */
async function verifyHuntTap(name, w, h, isTouch) {
  await load({ game: createGame(world) }); // (out on the map, for the HUD to be measured)
  const hud = await hudBoxes();
  // (The beast's long readout lifts the bottom stack: on a short screen it would come over a beast low down.)
  const bottom = await ev(`document.querySelector('.hud-bottom').getBoundingClientRect().top`) - (h <= 500 ? 24 : 140); // (on its side a phone has only what is in sight, and the taps below show that it is enough)
  // (Two away: a walk of one step, which always arrives; a longer one may be interrupted by what it comes upon.)
  for (const reach of [2, 1]) {
    let g = null, view = null, wolf = null;
    for (const cand of createGame(world).enemies.list.filter((e) => e.type === 'wolf' && !e.site)) {
      const t = createGame(world);
      const foe = t.enemies.list.find((e) => e.id === cand.id);
      const spot = [...world.cells].find((x) => hexDistance(x, foe.position) === reach && world.isWalkable(x) && !world.poiAt(x) && !t.enemies.at(x) && !inSanctuaryWard(world, x));
      if (!spot) continue;
      standOn(t, spot);
      if (!t.memory.isVisible(foe.position)) continue;
      const v = mainView(cameraOn(spot, w, h), w, h, t.memory);
      const p = hexToScreen(v, foe.position);
      if (p.x < 30 || p.x > w - 30 || p.y < 30 || p.y > bottom || hud.some(([l, tp, r, b]) => p.x >= l && p.x <= r && p.y >= tp && p.y <= b)) continue;
      for (const e of t.enemies.list) if (e !== foe && hexDistance(e.position, spot) <= 14) t.enemies.kill(e);
      foe.mode = 'idle';
      g = t; view = v; wolf = foe; break;
    }
    if (!g) { console.log(`  skip no wolf on screen ${reach} from a spot`); continue; }
    await load({ game: g });
    // (The menu fades out over the map: wait until it is gone, or it takes the selection with it.)
    await until(() => ev(`document.getElementById('start-dialog').getBoundingClientRect().width === 0`));
    await frame();
    const p = hexToScreen(view, wolf.position);
    const turn0 = (await playerState())?.turn;
    await tap(p.x, p.y, isTouch);
    const said = await text('selection-readout');
    const hint = reach === 1 ? /tap it again or the sword to attack/ : /tap it again or the sword to walk up and attack/;
    check(hint.test(said) && (await playerState())?.turn === turn0, `a tap on a wolf ${reach} away tells it and what a second tap does ("${said.slice(-60)}")`);
    // Its card, kept small: its name, and a sword (its words its label) to press.
    const card = await ev(`(() => { const c = document.getElementById('place-card'); const b = c.querySelector('.hud-button--main'); const r = c.getBoundingClientRect();
      return c.hidden ? null : { title: document.getElementById('place-title').textContent, button: b?.getAttribute('aria-label') ?? '', sword: !!b?.querySelector('.hud-button__icon :is(svg, img)'), w: Math.round(r.width), h: Math.round(r.height) }; })()`);
    const want = reach === 1 ? /^Attack the wolf/ : /^Move to the wolf .* and attack it$/;
    check(!!card && card.title === 'Wolf' && want.test(card.button) && card.sword && card.h <= 110, `its card shows, small, with a sword: ${JSON.stringify(card)}`);
    await shot(`${name}-beast-card-${reach}`);
    // From two away, its button walks up to it; beside it, a second tap on it sets on it.
    if (reach === 1) await tap(p.x, p.y, isTouch);
    else await clickEl('#place-card .hud-button--main');
    const fought = await until(() => isOpen('battle-dialog'), 15000);
    check(fought, `${reach === 1 ? 'a second tap sets on it' : 'Move to and attack walks up to it and the fight starts'}${fought ? '' : ` ("${await text('selection-readout')}")`}`);
  }
  await verifyLordTap(name, w, h, isTouch, hud, bottom);
}

/** A hunt's lord holds its lair as a guard holds a site: its card's sword walks into reach of the lair and starts that fight. */
async function verifyLordTap(name, w, h, isTouch, hud, bottom) {
  let g = null, view = null, lord = null;
  for (const reach of [3, 4, 2]) {
    const t = createGame(world);
    // (The lord nearest the sanctuary: the green country's.)
    const foe = t.enemies.list.filter((e) => e.site && world.lairs?.some((l) => hexEquals(l, e.site)))
      .sort((a, b) => hexDistance(a.position, world.sanctuary) - hexDistance(b.position, world.sanctuary))[0];
    if (!foe) break;
    const spot = [...world.cells].find((x) => hexDistance(x, foe.position) === reach && hexDistance(x, foe.site) > 1 && world.isWalkable(x) && !world.poiAt(x) && !t.enemies.at(x) && !inSanctuaryWard(world, x)
      && (() => { const u = standOn(createGame(world), x); const v = mainView(cameraOn(x, w, h), w, h, u.memory); const p = hexToScreen(v, foe.position);
        return u.memory.isVisible(foe.position) && p.x > 30 && p.x < w - 30 && p.y > 30 && p.y < bottom && !hud.some(([l, tp, r, b]) => p.x >= l && p.x <= r && p.y >= tp && p.y <= b); })());
    if (!spot) continue;
    standOn(t, spot);
    for (const e of t.enemies.list) if (e !== foe && hexDistance(e.position, spot) <= 14) t.enemies.kill(e);
    g = t; lord = foe; view = mainView(cameraOn(spot, w, h), w, h, t.memory); break;
  }
  if (!g) { console.log('  skip no lord on screen'); return; }
  await load({ game: g });
  await until(() => ev(`document.getElementById('start-dialog').getBoundingClientRect().width === 0`));
  await frame();
  const p = hexToScreen(view, lord.position);
  await tap(p.x, p.y, isTouch);
  const card = await ev(`(() => { const c = document.getElementById('place-card'); const b = c.querySelector('.hud-button--main');
    return c.hidden ? null : { title: document.getElementById('place-title').textContent, button: b?.getAttribute('aria-label') ?? '', poi: c.dataset.poi }; })()`);
  check(!!card && card.poi === 'enemy' && /^(Move to the .* and fight it|Fight the )/.test(card.button), `a tap on a hunt's lord shows its card with a sword: ${JSON.stringify(card)} ("${(await text('selection-readout')).slice(-70)}")`);
  await shot(`${name}-lord-card`);
  if (!card) return;
  await clickEl('#place-card .hud-button--main');
  const opened = await until(() => ev(`['battle-dialog', 'event-dialog', 'keeper-hall'].some((id) => document.getElementById(id)?.open || document.getElementById(id)?.dataset.open !== undefined)`), 20000);
  check(opened, `its sword walks into reach of the lair and starts the fight${opened ? '' : ` ("${await text('selection-readout')}")`}`);
}

/**
 * A battle: a hunting wolf (a roaming one: a site's guard never attacks) beside the player opens the scene on load.
 * A card dragged onto it is played; the Attack button shows, then does; the turn ends only by End turn.
 */
async function verifyBattle(cfg) {
  const { name, mobile, w, h } = cfg;
  const phone = mobile && w < 700 && w < h;
  const g = createGame(world);
  if (phone) {
    // Escapes leave the spent-turn check intact. The potion becomes
    // available after the wolves hit you at the end of the first turn.
    fillDebugPouch(g, ['smokeBomb', 'smokeBomb']);
    g.player.inventory.items.healingPotion = 1;
  }
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const wolf = g.enemies.list.find((e) => e.type === 'wolf' && !e.site && hexNeighbors(e.position).some((x) => world.isWalkable(x) && !g.enemies.at(x) && !inSanctuaryWard(world, x)));
  const at = hexNeighbors(wolf.position).find((x) => world.isWalkable(x) && !g.enemies.at(x) && !inSanctuaryWard(world, x));
  standOn(g, at);
  wolf.mode = 'hunting';
  turns.perform(g, { type: 'wait' });
  if (!g.battle) { fail('the wolf did not start a battle'); return; }
  await load({ game: g });
  if (mobile && w > h) {
    await verifyFleeTap();
    await load({ game: g });
  }
  check(await isOpen('battle-dialog'), 'a battle under way opens its scene');
  const fits = await ev(`(() => { const r = document.getElementById('battle-dialog').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && document.scrollingElement.scrollWidth <= innerWidth; })()`);
  check(fits, 'the battle scene fits the viewport');
  // What each figure will do (and what is coming at you) is never under the hand or the bar.
  const under = await ev(`(() => {
    const tops = [...document.querySelectorAll('#battle-hand .battle-card[data-key], #battle-bar .battle-act:not([hidden]), #battle-plays, #battle-glow, #battle-pouch button')].map((b) => b.getBoundingClientRect());
    const out = [];
    for (const p of document.querySelectorAll('.battle-plate:not([hidden])')) {
      for (const s of p.querySelectorAll('.battle-enemy__intent, .battle-enemy__intent > span')) {
        const r = s.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || s.children.length) continue;
        if (tops.some((t) => t.left < r.right && t.right > r.left && t.top < r.bottom - 1 && t.bottom > r.top)) out.push(p.querySelector('.battle-plate__name')?.textContent + ' ' + Math.round(r.bottom));
      }
    }
    return out;
  })()`);
  check(under.length === 0, `each plate's intent is clear of the hand, the bar, the Glow and card pips and the belt${under.length ? ` (under: ${under.join(', ')})` : ''}`);
  await shot(`${name}-battle`);
  // Drag a card that strikes onto the wolf: over it the card is ready, and letting go plays it.
  // The hand is a fan of overlapping cards, dealt one by one: wait for it, then take a card by its left edge (the part that shows).
  await s.wait(900);
  check(await ev(`(() => {
    const cards = [...document.querySelectorAll('#battle-hand [data-key]')];
    return cards.length > 0 && !document.querySelector('.battle-card__cost, .battle-card__number, .battle-card__numbers, .battle-card .glyph, .battle-act__num .glyph')
      && cards.every(c => {
        const art = c.querySelector('.battle-card__art');
        const price = c.querySelector('.battle-card__energy');
        return art.children.length === 1 && art.firstElementChild.matches('img, svg')
          && (price.offsetHeight || c.matches('[data-narrow] > :not(:last-child)'))
          && /energy|Free/.test(price.textContent);
      }) && !!document.querySelector('#battle-hand .battle-card__line b');
  })()`), 'cards show costs and effects in words and leave the artwork clear of number icons');
  if (phone) await verifyPhoneFan(cfg);
  const card = await ev(`(() => { const b = [...document.querySelectorAll('#battle-hand .battle-card[data-key]:not([data-disabled])')].find((x) => ['slash', 'lunge'].includes(x.dataset.card));
    if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width * 0.25, y: r.top + r.height * 0.4 }; })()`);
  if (card) {
    const box = await ev(`(() => { const r = document.getElementById('battle-canvas').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()`);
    // The figures stand over their plates (the arena runs under the hand, so its middle is lower than they are).
    const aimY = await ev(`(() => { const p = document.querySelector('.battle-enemy'); return p ? p.getBoundingClientRect().top - 24 : null; })()`) ?? box.top + box.height / 2;
    const energy = () => ev(`Number((document.getElementById('battle-status').textContent.match(/Energy ([0-9]+)/) ?? [])[1])`);
    // A finger on phones, the mouse elsewhere.
    const press = (x, y) => (mobile ? s.touch('touchStart', [{ x, y }]) : mouse('mousePressed', x, y, { clickCount: 1 }));
    const move = (x, y) => (mobile ? s.touch('touchMove', [{ x, y }]) : mouse('mouseMoved', x, y, { buttons: 1 }));
    const release = (x, y) => (mobile ? s.touch('touchEnd', []) : mouse('mouseReleased', x, y, { clickCount: 1 }));
    const had = await energy();
    await press(card.x, card.y);
    await move(card.x, card.y - 30);
    let over = null;
    for (let i = 1; i < 30 && over === null; i++) {
      const x = box.left + (box.width * i) / 30;
      await move(x, aimY);
      await frame();
      if (await ev(`!!document.querySelector('.battle-card.is-ready')`)) over = x;
    }
    check(over !== null, 'a card dragged over the enemy is ready to play');
    await shot(`${name}-battle-drag`);
    await release(over ?? card.x, aimY);
    await frame();
    check(over === null || (await energy()) === had - 1, `letting go plays it (energy ${had} to ${await energy()})`);
    check(!(await ev(`!!document.querySelector('.battle-card[data-key].is-held')`)), 'the dragged card is put away');
    await s.wait(140);
    await shot(`${name}-battle-hit`);
    await s.wait(900);
  }
  // The Attack button (the bar): tall enough for a thumb, with what it would deal. Shown (the mouse over it, or a
  // finger pressed on it), the enemy's plate says what it would be left with; a click (the finger let go) does it.
  const attack = await ev(`(() => { const b = document.querySelector('#battle-bar .battle-act--attack'); if (!b) return null; const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, name: b.querySelector('.battle-act__name').textContent, num: b.querySelector('.battle-act__num').textContent }; })()`);
  check(!!attack && attack.h >= 44 && attack.name.length > 0 && /^[0-9]+$/.test(attack.num), `the Attack button is at least 44px tall, named, with its number${attack ? ` (${attack.name} ${attack.num}, ${Math.round(attack.h)}px)` : ''}`);
  if (!attack) return;
  const energyNow = () => ev(`Number((document.getElementById('battle-status').textContent.match(/Energy ([0-9]+)/) ?? [])[1])`);
  const bturn = () => ev(`Number((document.getElementById('battle-status').textContent.match(/Turn ([0-9]+)/) ?? [])[1])`);
  const plate = () => ev(`document.querySelector('.battle-enemy .battle-bar b')?.textContent ?? ''`);
  // The lantern's Glow: five pips over the bar, labelled; a tap on them says the rule.
  const glow = () => ev(`(() => { const p = document.getElementById('battle-glow'); if (!p) return null; const r = p.getBoundingClientRect(); const up = document.elementFromPoint(r.left + r.width / 2, r.bottom - 40);
    const n = (c) => p.querySelectorAll('.battle-glow__pip' + c).length; const m = (p.getAttribute('aria-label') ?? '').match(/^Glow ([0-5]) of 5/);
    return { label: p.getAttribute('aria-label'), now: m ? Number(m[1]) : null, pips: n(''), lit: n('.is-lit'), coming: n('.is-coming'), going: n('.is-going'), reach: !!up && p.contains(up) }; })()`);
  const toastNow = () => ev(`document.getElementById('battle-message').hasAttribute('data-shown') ? document.getElementById('battle-message').textContent : ''`);
  const g0 = await glow();
  check(!!g0 && g0.pips === 5 && g0.now !== null && g0.lit === g0.now && g0.coming === 0 && g0.going === 0, `the Glow is five pips, lit for what you hold${g0 ? ` ("${g0.label}", ${g0.lit} lit)` : ''}`);
  check(!!g0 && g0.reach, 'the Glow pips take a tap over the full 44px');
  await clickEl('#battle-glow');
  check(/^Glow [0-5] of 5\. Attack, Guard or ending a turn with energy left gives 1\./.test(await toastNow()), `a tap on them says the rule ("${await toastNow()}")`);
  const before = (await playerState()).turn;
  const e0 = await energyNow();
  if (mobile) await s.touch('touchStart', [{ x: attack.x, y: attack.y }]);
  else await mouse('mouseMoved', attack.x, attack.y);
  await frame();
  check(/^→ [0-9]+$/.test(await plate()), `shown, the Attack button previews on the enemy's plate ("${await plate()}")`);
  const gShown = await glow();
  check(gShown.coming === (g0.now < 5 ? 1 : 0) && gShown.going === 0 && /\+1 Glow/.test(await ev(`document.querySelector('#battle-bar .battle-act--attack .battle-act__glow').textContent`)) === g0.now < 5,
    `and marks the Glow pip it would give (${gShown.coming} coming; "${gShown.label}")`);
  await shot(`${name}-battle-shown`);
  if (mobile) await s.touch('touchEnd', []);
  else { await mouse('mousePressed', attack.x, attack.y, { clickCount: 1 }); await mouse('mouseReleased', attack.x, attack.y, { clickCount: 1 }); }
  check(await until(async () => (await playerState())?.turn > before || !(await isOpen('battle-dialog'))), 'the Attack button takes a turn');
  if (!(await isOpen('battle-dialog'))) { fail('the fight ended before the bar, the two cards and Keep could be checked'); return; }
  check((await energyNow()) === e0, `and is free (energy ${e0} to ${await energyNow()})`);
  const g1 = await glow();
  check(g1.now === Math.min(5, g0.now + 1) && g1.lit === g1.now && g1.coming === 0, `and gives 1 Glow ("${g0.label}" to "${g1.label}")`);

  // The bar is used once a turn: the move done says so ("done"), the others rest, and a tap on either says why not.
  const t0 = await bturn();
  const toast = () => ev(`document.getElementById('battle-message').hasAttribute('data-shown') ? document.getElementById('battle-message').textContent : ''`);
  const bar = () => ev(`[...document.querySelectorAll('#battle-bar .battle-act:not([hidden])')].map((b) => ({ kind: b.dataset.key, glow: b.querySelector('.battle-act__glow').textContent, name: b.querySelector('.battle-act__name').textContent, off: b.getAttribute('aria-disabled') === 'true', why: b.querySelector('.battle-act__why').textContent, num: b.querySelector('.battle-act__num').textContent, h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width, label: b.getAttribute('aria-label') }))`);
  let acts = await bar();
  check(acts.length === 3 && acts[0].kind === 'attack' && acts[1].kind === 'guard' && acts[2].kind === 'skill' && acts.every((a) => a.h >= 44 && a.w >= 44), `the bar holds Attack, Guard and the weapon's skill, each at least 44px (${acts.map((a) => `${Math.round(a.w)}×${Math.round(a.h)}`).join(', ')}px)`);
  check(acts.every((a) => a.off && usedWhy(a.why) && a.glow === '') && acts.filter((a) => a.why === 'done').length === 1, `once the bar is used one reads "done" and the others rest (${acts.map((a) => a.why).join(', ')})`);
  await s.wait(700); // (input is ignored for the moment the blow holds: the hit pause)
  await clickEl('#battle-bar .battle-act--guard');
  check(/Guard: used this turn/.test(await toast()), `a tap on Guard says why not ("${await toast()}")`);
  await clickEl('#battle-bar .battle-act--attack');
  check(/: used this turn/.test(await toast()), `and a tap on the Attack button ("${await toast()}")`);
  check((await bturn()) === t0 && (await energyNow()) === e0, 'and neither does anything');

  // Two cards a turn: the pips count them, a tap on them says the rule, and a third card is refused, saying why.
  const plays = () => ev(`(() => { const p = document.getElementById('battle-plays'); const r = p.getBoundingClientRect(); const up = document.elementFromPoint(r.left + r.width / 2, r.bottom - 40);
    return { label: p.getAttribute('aria-label'), pips: p.querySelectorAll('.battle-plays__pip').length, spent: p.querySelectorAll('.battle-plays__pip.is-spent').length, reach: !!up && p.contains(up) }; })()`);
  let pl = await plays();
  check(pl.pips === 2 && new RegExp(`^Cards: ${pl.spent} of 2 played`).test(pl.label), `two pips for the cards played ("${pl.label}", ${pl.spent} spent)`);
  check(pl.reach, 'the pips take a tap over the full 44px');
  await clickEl('#battle-plays');
  check(/^Up to 2 cards a turn: [0-2] played\. Quick cards, pouch cards and items don’t count\./.test(await toast()), `a tap on them says the rule ("${await toast()}")`);
  for (let i = 0; i < 3 && (await isOpen('battle-dialog')) && (await plays()).spent < 2; i++) {
    // (A block card first, where there is one: the wolf should live to see the next turn.)
    const played = await ev(`(() => { const all = [...document.querySelectorAll('#battle-hand .battle-card[data-key]:not([data-disabled])')];
      const b = all.find((x) => x.dataset.card === 'brace') ?? all[0]; if (!b) return false; b.click(); return true; })()`);
    if (!played) break;
    await s.wait(900);
  }
  if (!(await isOpen('battle-dialog'))) { fail('the fight ended before the two cards and Keep could be checked'); return; }
  pl = await plays();
  check(pl.spent === 2 && pl.label === 'Cards: 2 of 2 played', `two cards played fill both pips ("${pl.label}")`);
  const hand = () => ev(`[...document.querySelectorAll('#battle-hand .battle-card[data-key]')].map((b) => { const r = b.getBoundingClientRect(); return { card: b.dataset.card, off: b.getAttribute('aria-disabled') === 'true', label: b.getAttribute('aria-label'), kept: b.classList.contains('is-kept'), x: r.left + r.width * 0.2, y: r.top + r.height * 0.4 }; })`);
  let cards = await hand();
  check(cards.length > 0 && cards.every((c) => c.off && /\(the turn’s cards are played\)$/.test(c.label)), `a third card is refused, and says "the turn’s cards are played" (${cards.length} left in hand)`);
  await s.wait(1200);
  check((await bturn()) === t0, 'with the bar used and two cards played the turn waits for End turn');
  check(await ev(`!!document.querySelector('#battle-basics .battle-basic--end.is-due')`), 'End turn is lit');

  // Keep: on by itself now. A tap on a card left in hand marks it, End turn names it, and it opens the next hand.
  const keep = () => ev(`(() => { const b = document.getElementById('battle-keep'); if (!b) return null; const r = b.getBoundingClientRect(); return { on: b.getAttribute('aria-pressed') === 'true', h: r.height, w: r.width, label: b.getAttribute('aria-label') }; })()`);
  const k = await keep();
  check(!!k && k.on && k.h >= 44 && k.w >= 44, `Keep stands beside End turn, at least 44px, and is on by itself after two cards${k ? ` (${Math.round(k.w)}×${Math.round(k.h)}px)` : ''}`);
  if (cards.length > 0) {
    await s.tap(cards[0].x, cards[0].y, mobile);
    await s.wait(300);
    cards = await hand();
    const keptCard = cards.find((c) => c.kept)?.card ?? null;
    check(keptCard !== null && /\(kept for next turn\)/.test(cards.find((c) => c.kept).label), `a tap on a card left in hand marks it kept (${keptCard})`);
    const end = await ev(`(() => { const b = document.querySelector('#battle-basics button[data-kind="endTurn"]'); return { text: b.textContent, label: b.getAttribute('aria-label') }; })()`);
    check(/^End turn · keep \S/.test(end.text) && /^End turn, keeping \S/.test(end.label), `End turn names it ("${end.text}")`);
    // Energy left when the turn ends is 1 Glow (unless the lantern is full): End turn says so, and only then.
    const spare = (await energyNow()) > 0 && (await glow()).now < 5;
    check(/ · \+1 Glow$/.test(end.text) === spare, `and says "+1 Glow" while energy is left (${spare ? 'it is' : 'none is, or the lantern is full'}: "${end.text}")`);
    await shot(`${name}-battle-keep`);
    await clickEl('#battle-basics button[data-kind="endTurn"]');
    const ended = await until(async () => (await bturn()) > t0 || !(await isOpen('battle-dialog')));
    check(ended, `End turn ends the turn${ended ? '' : ` (${await ev(`document.getElementById('battle-status').textContent`)})`}`);
    if (!(await isOpen('battle-dialog'))) { fail('the fight ended before the kept card and Guard could be checked'); return; }
    await until(async () => (await hand()).length === 4, 4000);
    cards = await hand();
    check(cards.length === 4 && cards[0].card === keptCard && !cards[0].kept, `the new hand is four cards, the kept one first (${cards.map((c) => c.card).join(', ')})`);
  }

  // Guard, by the keyboard: G focuses it, so it is shown (under you: what would then still be coming); Enter does it, free.
  await s.wait(1200);
  const key = async (k, code, vk, text) => {
    await s.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) });
    await s.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
    await frame();
  };
  const you = () => ev(`(() => { const p = document.getElementById('battle-you'); return { coming: p.dataset.coming ?? '', block: Number(([...p.querySelectorAll('.battle-tag')].map((t) => t.dataset.full).find((t) => /^Block /.test(t)) ?? 'Block 0').slice(6)) }; })()`);
  acts = await bar();
  const guard = acts.find((a) => a.kind === 'guard');
  const gives = Number((guard.label.match(/^Guard: \+([0-9]+) block/) ?? [])[1]);
  check(acts.every((a) => !a.off) && gives >= 1 && guard.num === `+${gives}`, `a new turn has the bar again, and Guard says what it gives ("${guard.label}")`);
  const was = await you();
  const e1 = await energyNow();
  await key('g', 'KeyG', 71);
  check(await ev(`document.activeElement?.dataset.key === 'guard'`), 'G focuses Guard');
  const shownYou = await you();
  check(!/^[0-9]+ coming/.test(was.coming) || /^[0-9]+ coming → [0-9]+/.test(shownYou.coming), `shown, Guard changes what would then be coming at you ("${was.coming}" to "${shownYou.coming}")`);
  await shot(`${name}-battle-guard`);
  await key('Enter', 'Enter', 13, '\r');
  await s.wait(400);
  const now = await you();
  check(now.block === was.block + gives && (await energyNow()) === e1, `Enter does it: ${gives} block, free (block ${was.block} to ${now.block}, energy ${e1} to ${await energyNow()})`);
  check((await bar()).every((a) => a.off && usedWhy(a.why)), 'and the bar is used for the turn');
  await key('k', 'KeyK', 75);
  check(await ev(`document.activeElement?.id === 'battle-keep'`), 'K focuses Keep');

  // On a narrow phone the discard pile moves under the finger as Use
  // item disappears. The same touch must never do both things.
  if (phone) {
    await s.setViewport(SHORT_PHONE);
    await frame();
    const use = await ev(`(() => { const r = document.querySelector('#battle-basics [data-kind="use"]')?.getBoundingClientRect();
      return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (use) await s.tap(use.x, use.y, true);
    check(use && await energyNow() === e1 - 1 && await ev(`!document.querySelector('#battle-basics [data-kind="use"]') && document.getElementById('battle-pile-view').hidden`),
      'drinking the last potion spends one energy and leaves the piles closed');
    await s.setViewport(cfg);
    await frame();
  }

  // The weapon's skill, on the next turn: it says its name, its number and the Glow it costs; S focuses it, so it is shown
  // (the pips it would spend, the enemy's plate); Enter does it, for Glow and no energy.
  const t2 = await bturn();
  await clickEl('#battle-basics button[data-kind="endTurn"]');
  check(await until(async () => (await bturn()) > t2 || !(await isOpen('battle-dialog'))), 'End turn again');
  if (!(await isOpen('battle-dialog'))) { fail('the fight ended before the skill could be checked'); return; }
  await s.wait(1400);
  const skill = (await bar()).find((a) => a.kind === 'skill');
  const cost = Number((skill.label.match(/, your weapon’s skill, ([0-9]) Glow: /) ?? [])[1]);
  const g2 = await glow();
  check(skill.name.length > 0 && cost >= 2 && /^[0-9]+$/.test(skill.num), `the skill says its name and its number ("${skill.label}")`);
  check(g2.now >= cost ? !skill.off && skill.glow === `${cost} Glow` : skill.off && skill.glow === `needs ${cost} Glow`, `and the Glow it costs, or needs ("${skill.glow}" with ${g2.label})`);
  if (g2.now < cost) { fail(`the skill could not be paid for on this turn (${g2.label}), so pressing it was not checked`); return; }
  const e2 = await energyNow();
  await key('s', 'KeyS', 83);
  check(await ev(`document.activeElement?.dataset.key === 'skill'`), 'S focuses the skill');
  const gS = await glow();
  check(gS.going === cost && gS.coming === 0 && /^→ [0-9]+$/.test(await plate()), `shown, it marks the ${cost} pips it would spend, and previews on the enemy's plate (${gS.going} going, "${await plate()}")`);
  await shot(`${name}-battle-skill`);
  await key('Enter', 'Enter', 13, '\r');
  await until(async () => !(await isOpen('battle-dialog')) || (await glow()).now === g2.now - cost, 3000);
  if (!(await isOpen('battle-dialog'))) { check(true, 'Enter does it (and the skill ended the fight)'); return; }
  const g3 = await glow();
  check(g3.now === g2.now - cost && g3.going === 0 && (await energyNow()) === e2, `Enter does it: ${cost} Glow, no energy ("${g2.label}" to "${g3.label}", energy ${e2} to ${await energyNow()})`);
  check((await bar()).every((a) => a.off && usedWhy(a.why)), 'and the bar is used for the turn');
}

/**
 * A new world: with no save the menu's way in is New world, which opens the new-world screen (the wanderer, and
 * the seed locked until Edit). A cloak and a background are chosen there, and Set out tells the opening and crosses
 * straight into the Outer Wilds (black, the words, the map; not the sanctuary), and the pack shows the gift.
 */
async function verifyWanderer(name) {
  await s.send('Storage.clearDataForOrigin', { origin: new URL(s.appUrl).origin, storageTypes: 'local_storage' });
  await s.send('Page.navigate', { url: `${s.appUrl}?seed=${SEED}&view=${VIEW}` });
  check(await until(() => ev(`document.getElementById('start-dialog').open && document.getElementById('start-dialog').hasAttribute('data-waking') && !document.getElementById('start-dialog').hasAttribute('data-loading')`), 15000), 'the page opens on the main menu, which is the wake screen once the game is ready');
  check(await ev(`(() => { const cs = (id) => getComputedStyle(document.getElementById(id)).visibility; return cs('start-wake') === 'visible' && cs('start-new') === 'hidden' && document.activeElement?.id === 'start-wake'; })()`),
    'waiting to be woken: "Tap or press any key", which has the focus, and no choices yet');
  await shot(`${name}-wake`);
  await clickEl('#start-wake');
  check(await until(() => ev(`!document.getElementById('start-dialog').hasAttribute('data-waking')`), 2000), 'a tap wakes it');
  check(await ev(`getComputedStyle(document.getElementById('start-continue')).display === 'none' && !document.getElementById('start-new').hidden && document.getElementById('start-new').classList.contains('title-item--lead') && document.activeElement?.id === 'start-new'`),
    'no save: no Continue, and New world leads, with the focus');
  await ev(`Promise.all(document.getElementById('start-dialog').getAnimations({ subtree: true }).filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished)).then(() => true, () => true)`);
  await shot(`${name}-menu`);
  await clickEl('#start-new');
  check(await until(() => ev(`document.getElementById('newworld-dialog').open`)), 'New world opens the new-world screen');
  await s.wait(500); // it slides in (css/motion.css): click once it has stopped
  const seedBox = await ev(`(() => { const i = document.getElementById('newworld-seed'); return { value: i.value, locked: i.readOnly, random: document.getElementById('newworld-random').hidden }; })()`);
  check(seedBox.value === SEED && seedBox.locked && seedBox.random, `the seed of the link is shown, locked, with no Random until Edit (${JSON.stringify(seedBox)})`);
  await shot(`${name}-newworld`);
  await clickEl('#newworld-edit');
  check(await ev(`(() => { const i = document.getElementById('newworld-seed'); return !i.readOnly && document.activeElement === i && !document.getElementById('newworld-random').hidden && document.getElementById('newworld-edit').hidden; })()`),
    'Edit unlocks the seed for typing, with Random and Today’s world beside it');
  const swatch = '#newworld-wanderer .wanderer__swatch[data-value="russet"]';
  const hunter = '#newworld-wanderer button[data-value="hunter"]';
  await clickEl(swatch);
  await clickEl(hunter);
  check(await ev(`document.querySelector('${swatch}').getAttribute('aria-checked') === 'true' && document.querySelector('${hunter}').getAttribute('aria-checked') === 'true'`),
    'a cloak and a background are chosen on the new-world screen');
  await shot(`${name}-wanderer`);
  await clickEl('#newworld-go');
  // The first world a player begins opens with a few lines over the sanctuary at night (ui/prologue.js): a tap
  // moves on, Skip ends it, and the crossing comes down over it.
  const line = () => text('prologue-line');
  check(await until(async () => (await isOpen('prologue')) && (await line()) === 'The land sleeps. It has slept since before anyone kept count.', 3000), `the first new world opens with the opening: "${await line()}"`);
  check(await ev(`document.activeElement?.id !== 'prologue-skip' && !document.getElementById('crossing-veil').open`), 'nothing is focused with a ring, and the dark has not come down yet');
  await s.wait(900);
  await shot(`${name}-opening`);
  const mid = await ev(`({ x: innerWidth / 2, y: innerHeight / 2 })`);
  await s.tap(mid.x, mid.y, false);
  check(await until(async () => (await line()).startsWith('Now it stirs.'), 2000), `a tap moves it on: "${await line()}"`);
  await clickEl('#prologue-skip');
  check(await until(() => ev(`document.getElementById('crossing-veil').open && document.getElementById('crossing-veil').dataset.phase === 'words'`), 4000)
    && (await text('crossing-words')) === 'Entering the Outer Wilds', `Set out fades to black and says where: "${await text('crossing-words')}"`);
  await shot(`${name}-crossing`);
  check(await ev(`!document.getElementById('newworld-dialog').open && !document.getElementById('start-dialog').open && !document.getElementById('prologue').open`), 'the new-world screen, the menu and the opening are gone behind the black');
  check((await ev(`document.querySelector('#crossing-veil .crossing__kicker').textContent`)) === 'Expedition 1', 'and the dark says which expedition this is');
  check(await until(() => ev(`!document.getElementById('crossing-veil').open`), 6000), 'and it fades in on the map');
  check(!(await isOpen('sanctuary-dialog')) && (await text('seed-text')) === SEED, `out in the world, not at the sanctuary, in world "${await text('seed-text')}"`);
  check((await playerState())?.turn === 0, 'no time has passed');
  // A new world's goal (ui/worldFx.js GOAL_MOMENT) above the map, with the first action in the readout.
  // (The opening was skipped before it said so, so the map says it.)
  const goal = () => ev(`document.getElementById('moment').hidden ? null : document.querySelector('#moment .moment__title').textContent`);
  check(await until(async () => (await goal()) === 'Find the way down', 3000), `a new world is told its goal over the map: "${await goal()}"`);
  check((await text('selection-readout')) === 'Tap a neighbouring hex to step, or a farther hex to plan a route.', `the readout teaches movement: "${await text('selection-readout')}"`);
  await s.wait(700); // its entrance is over
  await shot(`${name}-goal`);
  const words = await ev(`(() => {
    const m = document.querySelector('#moment .moment__title').getBoundingClientRect();
    const hit = (r) => r.width > 0 && r.left < m.right && r.right > m.left && r.top < m.bottom && r.bottom > m.top;
    const under = [...document.querySelectorAll('#app button, .hud-info, .hud-bottom, .hud-title')].filter((el) => hit(el.getBoundingClientRect())).map((el) => el.id || el.className);
    return { left: m.left, right: m.right, top: m.top, bottom: m.bottom, under, vw: innerWidth, vh: innerHeight };
  })()`);
  check(words.left >= 0 && words.right <= words.vw && words.top >= 0 && words.bottom <= words.vh && words.under.length === 0,
    `its words are on screen and cover no control (${Math.round(words.left)}–${Math.round(words.right)} of ${words.vw}) ${words.under.join(', ')}`);
  check(await ev(`!document.getElementById('quests') && document.getElementById('log-button').hasAttribute('data-badge')`), 'the status panel has no quests, and the Log is marked');
  await clickEl('#log-button');
  check(await ev(`!document.getElementById('log-quests').hidden && document.getElementById('log-journal').hidden && document.querySelectorAll('#log-quests .log-quest[data-done="false"]').length === 5`), 'the Log opens on the quests, none of the five done');
  await clickEl('#log-tab-journal');
  check(await ev(`document.getElementById('log-quests').hidden && !document.getElementById('log-journal').hidden && document.querySelectorAll('#journal-list .journal-entry').length > 0 && !document.getElementById('log-button').hasAttribute('data-badge')`), 'its Journal tab shows the places found, and the mark is gone');
  if (shotDir) await s.wait(700); // its entrance is over
  await shot(`${name}-log`);
  await pressEscape();
  await clickEl('#pack-button');
  const stats = await text('pack-stats');
  check(/Attack 7 · Defence 1 · Focus 3/.test(stats), `the pack shows a Hunter's attack: "${stats}"`);
  await pressEscape();
}

/** The Pack, Map and Log dialogs open and close. */
async function verifyDialogs() {
  await load();
  for (const [button, dialog] of [['#pack-button', 'pack-dialog'], ['#map-button', 'map-dialog'], ['#log-button', 'log-dialog']]) {
    await clickEl(button);
    const opened = await isOpen(dialog);
    await pressEscape();
    check(opened && !(await isOpen(dialog)), `${dialog} opens and closes`);
  }
}

/** Live through the last turn of a hold. The expedition is saved before the report appears. */
async function verifyWaystone({ name, mobile, w, h }) {
  const distance = (p) => hexDistance(p, world.sanctuary);
  const stone = world.pois.filter((p) => p.type === 'waystone').sort((a, b) => distance(a) - distance(b))[0];
  const g = standOn(createGame(world), stone);
  g.clock.turn = distance(stone);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const touch = () => turns.perform(g, { type: 'interact', at: stone });
  touch(); // attune
  touch(); // hold
  for (let i = 1; i <= HOLD.turns && g.battle; i++) {
    turns.perform(g, { type: 'battleBasic', kind: 'guard' });
    if (i < HOLD.turns) turns.perform(g, { type: 'battleBasic', kind: 'endTurn' });
  }
  if (g.battle?.hold()?.left !== 1) { fail('could not reach the last turn of the hold'); return; }
  await load({ game: g });
  // clickEl waits for two painted frames, which can outlast the crossing on a software renderer.
  await ev(`document.querySelector('#battle-basics button[data-kind="endTurn"]').click()`);
  const crossing = await until(() => ev(`!!document.querySelector('#crossing-veil[open][data-phase="waystone"]')`));
  check(crossing && !(await isOpen('battle-dialog')) && !(await isOpen('sanctuary-dialog')), 'the waystone opens between the battle and the report');
  if (!crossing) return;
  check((await text('crossing-words')).includes('sanctuary'), 'the crossing names the destination');
  check(await ev(`document.querySelector('#crossing-veil img').naturalWidth > 0 && document.querySelector('#crossing-veil svg').clientHeight > 0`), 'the waystone painting and its lights are on screen');
  check(await ev(`JSON.parse(localStorage.getItem('${SLOT.SAVE_KEY}')).expedition.status === 'ended'`), 'the expedition is saved before the crossing finishes');
  if (shotDir) {
    await s.wait(1200);
    await shot(`${name}-waystone`);
  } else if (mobile) await tap(w / 2, h / 2, true);
  check(await until(() => isOpen('sanctuary-dialog')) && !(await isOpen('crossing-veil'))
    && await ev(`document.getElementById('sanctuary-dialog').dataset.stage === 'arrival'`),
    mobile && !shotDir ? 'a tap skips just the crossing' : 'the crossing ends on the arrival card by itself');
}

/**
 * A defeat (render/fall.js): a battle at 1 health is lost; the map shows the fall (the veil up,
 * nothing else open) before the sanctuary screen opens with the report, and the veil goes.
 */
async function verifyFall(name) {
  const g = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const wolf = g.enemies.list.find((e) => e.type === 'wolf' && !e.site && hexNeighbors(e.position).some((x) => world.isWalkable(x) && !g.enemies.at(x) && !inSanctuaryWard(world, x)));
  const at = hexNeighbors(wolf.position).find((x) => world.isWalkable(x) && !g.enemies.at(x) && !inSanctuaryWard(world, x));
  standOn(g, at);
  wolf.mode = 'hunting';
  g.player.health = 1; // (the battle takes it as it starts)
  turns.perform(g, { type: 'wait' });
  if (!g.battle) { fail('the wolf did not start a battle'); return; }
  await load({ game: g });
  // End the turn until the wolf's blow lands.
  for (let i = 0; i < 24 && (await isOpen('battle-dialog')); i++) {
    if (await ev(`!!document.querySelector('#battle-basics button[data-kind="endTurn"]')`)) await clickEl('#battle-basics button[data-kind="endTurn"]');
    await s.wait(250);
  }
  const veiled = await until(() => ev(`!document.getElementById('fall-veil').hidden`), 6000);
  check(veiled, `a lost battle shows the fall on the map${veiled ? '' : ` (battle open: ${await isOpen('battle-dialog')}, ${await text('battle-status')}, ${await text('clock-status')})`}`);
  check(!(await isOpen('sanctuary-dialog')), 'the sanctuary screen waits for the fall');
  await s.wait(250);
  await shot(`${name}-fall-a`);
  await s.wait(1000);
  await shot(`${name}-fall-b`);
  check(await until(() => isOpen('sanctuary-dialog'), 6000), 'after the fall the sanctuary screen opens with the report');
  check(await until(() => ev(`document.getElementById('fall-veil').hidden`), 3000), 'the dark lifts');
}

/** The painted scene can extend past the screen. The controls on it must stay apart. */
async function verifyClearingLayout() {
  const conflicts = await ev(`(() => {
    const controls = [...document.querySelectorAll('.sanctuary__layout .station, .sanctuary__top, #sanctuary-arrival, .sanctuary__layout > .hint-dock, #set-out')]
      .filter(el => el.offsetWidth && el.offsetHeight);
    const id = el => el.id || el.className;
    const issues = [];
    const bounds = el => {
      const rect = el.getBoundingClientRect();
      if (!el.matches('.station[data-badge]')) return rect;
      const extra = getComputedStyle(el, '::after');
      rect.width += Math.max(0, -parseFloat(extra.right) || 0);
      return rect;
    };
    for (const [i, el] of controls.entries()) {
      const a = bounds(el);
      if (a.left < -1 || a.right > innerWidth + 1) issues.push(id(el) + ' off screen');
      for (const other of controls.slice(i + 1)) {
        const b = bounds(other);
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
            && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) issues.push(id(el) + ' over ' + id(other));
      }
    }
    return issues;
  })()`);
  check(!conflicts.length, `the return card and clearing controls stay separate ${conflicts.join(', ')}`);
}

/** Return on sanctuary ground ends the expedition (the sanctuary screen opens), and Set out starts the next. */
async function verifyReturn(name) {
  const g = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const step = hexNeighbors(world.sanctuary).find((x) => world.isWalkable(x));
  turns.perform(g, { type: 'move', to: step });
  // Enough for the Climbing rope and a temper afterwards.
  g.player.inventory.items.wood = 22;
  g.player.inventory.items.stone = 12;
  g.player.inventory.items.herbs = 3;
  // This return checks permanent honing at the stone, unlocked by the first Keeper.
  g.enemies.kill(keepersOf(g)[0]);
  g.progress.mastered = ['rend', 'findGap'];
  // A technique proven against a guard, waiting at the Insight stone to be mastered (20 insight for a common one).
  g.progress.proven = ['pressOn'];
  g.player.inventory.items.shortSword = 1;
  g.progress.insight = 100;
  g.progress.lore = ['wrenJournal', 'companyLedger'];
  await load({ game: g });
  check(await ev(`document.getElementById('moment').hidden`), 'a game that is continued is not told the goal again');
  const btn = await ev(`[...document.querySelectorAll('#context-actions button.hud-button--return')][0]?.dataset.index ?? null`);
  if (btn === null) { fail('no Return button on sanctuary ground'); return; }
  await clickEl(`#context-actions button[data-index="${btn}"]`);
  check(!(await isOpen('crossing-veil')), 'returning on foot needs no waystone crossing');
  check(await until(() => isOpen('sanctuary-dialog')), 'Return opens the sanctuary screen with the report');
  if (VIEW === 'gl') check(await until(() => ev(`!!document.querySelector('#sanctuary-dialog[data-cairn] #sanctuary-model')?.clientWidth`)), 'the Cairn is drawn for a WebGL return');
  await shot(`${name}-sanctuary`);
  // W13: the Workshop lists its projects; researching the rope makes it a tool at once.
  const projects = await ev(`document.querySelectorAll('#research-list button[data-key^="research:"]').length`);
  check(projects === 8, `the Workshop lists 8 projects (${projects})`);
  // Let the screen's entrance finish first: a tap mid-animation lands where the tab is not yet.
  await ev(`Promise.all(document.getElementById('sanctuary-dialog').getAnimations({ subtree: true }).filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished)).then(() => true, () => true)`);
  check(await ev(`document.getElementById('sanctuary-dialog').dataset.view === 'stones' && !document.getElementById('sanctuary-arrival').hidden && document.getElementById('sanctuary-dialog').dataset.stage === 'arrival'`), 'the sanctuary opens on the stones, with the arrival card');
  await verifyClearingLayout();
  await clickEl('#station-workbench');
  check(await ev(`document.getElementById('sanctuary-dialog').dataset.stage === 'home'`), 'opening a station settles the arrival at once: nothing is waited for');
  check(await ev(`!document.getElementById('panel-workshop').hidden && document.getElementById('panel-report').hidden && !document.getElementById('sanctuary-station').hidden`), 'the workbench opens the workshop at the side');
  // A project short of a sample says where it is found, and a bearing on it is a circle on the map.
  const raftRow = `document.querySelector('#research-list button[data-key="research:raft"]').closest('li')`;
  check((await ev(`${raftRow}.textContent`)).includes('Drift sample: found where the air runs like a river'), 'the Raft says where its sample is found');
  if (await ev(`!!document.querySelector('#research-list button[data-key="bearing:drift"]:enabled')`)) {
    await ev(`${raftRow}.scrollIntoView({ block: 'center' })`);
    await shot(`${name}-bearing-offer`);
    check(await ev(`(() => { const r = ${raftRow}.getBoundingClientRect(); return [...${raftRow}.querySelectorAll('button')].every((b) => { const x = b.getBoundingClientRect(); return x.left >= r.left - 1 && x.right <= r.right + 1 && b.scrollWidth <= b.clientWidth + 1; }); })()`), 'both buttons fit in the Raft’s row');
    await clickEl('#research-list button[data-key="bearing:drift"]');
    check(await until(() => ev(`${raftRow}.textContent.includes('look inside the circle on your map') && !document.querySelector('[data-key="bearing:drift"]')`)), 'taking the bearing puts a circle on the map');
    check(await ev(`(() => { const r = ${raftRow}.getBoundingClientRect(); const p = document.getElementById('research-list').closest('.station-panel__part').getBoundingClientRect(); return document.activeElement === ${raftRow} && r.bottom > p.top && r.top < innerHeight; })()`), 'and the Raft’s row stays in view');
    await shot(`${name}-bearing-taken`);
  } else fail('no bearing to take at the Workbench');
  await clickEl('#research-list button[data-key="research:rope"]');
  check(await until(async () => (await text('workshop-tools')) === 'Tools: Climbing rope'), `researching the rope makes it a tool: "${await text('workshop-tools')}"`);
  await ev(`document.getElementById('workshop-heading').scrollIntoView()`);
  await shot(`${name}-workshop`);
  check(await ev(`!!document.querySelector('#sanctuary-scene [data-tool="rope"]')`), 'the rope, once built, stands in the scene');
  await clickEl('[aria-controls="workshop-build"]');
  await shot(`${name}-build`);
  for (const id of ['herbGarden', 'stoneYard', 'scribeDesk']) {
    if (VIEW === 'gl') {
      await clickEl(`#cairn-sites [data-site="${id}"]`);
      check(await ev(`!!document.querySelector('#build-list [data-plot="${id}"][data-preview][data-state="ready"]')
        && !document.querySelector('#sanctuary-scene [data-building="${id}"]')`), `previewing ${id} at the bench spends nothing`);
    }
    await clickEl(`#build-list button[data-key="research:${id}"]`);
    check(await ev(`!!document.querySelector('#sanctuary-scene [data-building="${id}"]')`), `${id} stands at the sanctuary`);
  }
  await clickEl('[aria-controls="workshop-research"]');
  await clickEl('[data-shortcut="tent"]');
  await clickEl('#sanctuary-wanderer button[data-value="moon"]');
  check(await ev(`document.querySelector('#sanctuary-wanderer-lantern .wanderer__colour').textContent === 'Moonlight'`), 'the selected lantern is named');
  await shot(`${name}-tent`);
  await clickEl('[data-shortcut="stone"]');
  // Proven on the road, mastered at home: the stone opens on Mastery, with the proven technique first and its price.
  check(await ev(`!document.getElementById('prepare-mastery').hidden && document.querySelector('#mastery-list li:first-child .mastery-actions button')?.dataset.key === 'master:pressOn'`), 'the stone opens on Mastery, the proven technique first');
  check((await text('mastery-heading')).includes('1 proven, waiting'), `the heading counts it: "${await text('mastery-heading')}"`);
  check((await text('insight-bought')).includes('2 techniques mastered'), `the stone says what insight holds: "${await text('insight-bought')}"`);
  await shot(`${name}-stone-proven`);
  await clickEl('#mastery-list button[data-key="master:pressOn"]');
  check(await ev(`!document.querySelector('[data-key="master:pressOn"]') && !!document.querySelector('[data-key="hone:pressOn"]')`), 'mastering moves it among the mastered, to be honed');
  check((await text('insight-bought')).includes('3 techniques mastered') && (await text('mastery-heading')).includes('3 of 8') && !(await text('mastery-heading')).includes('proven'), `it is mastered for its insight: "${await text('mastery-heading')}"`);
  await clickEl('[aria-controls="insight-upgrades"]');
  await clickEl('#upgrade-list button[data-upgrade="survivor"]');
  check(await ev(`document.querySelectorAll('#upgrade-list .rank-marks .earned').length === 1`), 'learning fills the first rank');
  await shot(`${name}-insight`);
  await clickEl('[aria-controls="insight-requisitions"]');
  check(await ev(`!document.getElementById('insight-requisitions').hidden`), 'repeatable purchases are accessible separately');
  await clickEl('[data-shortcut="armoury"]');
  const temper = '#armory-list button[data-key="temper:weapon"]';
  const before = await ev(`document.querySelector('${temper}').closest('li').querySelector('.gear-preview').textContent`);
  await clickEl(temper);
  check(await ev(`document.querySelector('${temper}').closest('li').querySelector('.pack-row__detail').textContent.includes(${JSON.stringify(before.split(' · ')[1])})`), 'tempering grants the previewed bonus');
  await shot(`${name}-armoury`);
  const salvage = '#armory-list button[data-key="salvage:shortSword"]';
  await clickEl(salvage);
  check(await ev(`document.querySelector('${salvage}').textContent === 'Confirm salvage'`), 'salvage requires confirmation');
  await clickEl('[aria-controls="prepare-pouch"]');
  await clickEl('[aria-controls="prepare-gear"]');
  check(await ev(`document.querySelector('${salvage}').textContent === 'Salvage'`), 'changing section cancels salvage');
  // (Mastery is the Insight stone's since 2026-12-18.)
  await clickEl('[data-shortcut="stone"]');
  await clickEl('[aria-controls="prepare-mastery"]');
  await shot(`${name}-mastery`);
  await clickEl('#mastery-list button[data-key="hone:findGap"]');
  check(await ev(`!!document.querySelector('[data-key="hone:rend"]') && !document.querySelector('[data-key="hone:findGap"]')`), 'only the chosen technique was honed');
  await clickEl('[data-shortcut="workbench"]');
  await ev(`document.getElementById('sanctuary-dialog').dispatchEvent(new Event('cancel', { cancelable: true }))`);
  check(await ev(`document.getElementById('sanctuary-station').hidden && document.activeElement?.id === 'station-workbench'`), 'Escape goes back to the stones, focus on the workbench');
  await shot(`${name}-built`);
  await clickEl('#set-out');
  check(await until(async () => !(await isOpen('sanctuary-dialog'))), 'Set out starts the next expedition');
  check(await until(async () => !(await isOpen('crossing-veil')), 8000), 'and crosses into the Outer Wilds');
  check((await text('clock-status')).includes('Expedition 2'), `expedition 2 is under way: "${await text('clock-status')}"`);
  const told = await ev(`document.getElementById('moment').hidden ? null : document.querySelector('#moment .moment__title').textContent`);
  check(told === 'Expedition 2', `setting out is given its title over the map: "${told}"`);
}

/** Coming home to a built sanctuary. Test an actual saved game, including
 * its opening painting, before checking the preview against the payout. */
async function verifyBuiltHome(name) {
  const g = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  turns.perform(g, { type: 'move', to: hexNeighbors(world.sanctuary).find((x) => world.isWalkable(x)) });
  g.progress.research = { herbGarden: 1, stoneYard: 1, scribeDesk: 1, rope: 1, lantern: 1 };
  g.progress.quests = ['home', 'guard'];
  g.enemies.kill(keepersOf(g)[0]); // Both permanent hones are available on this visit.
  g.progress.mastered = ['rend', 'findGap'];
  g.progress.insight = 40;
  Object.assign(g.expedition.tally, { gathered: { herbs: 1 }, battlesWon: 1, explored: 1 });
  const url = `${s.appUrl}?seed=${SEED}&view=${VIEW}&all=1`;
  await ev(`localStorage.setItem(${JSON.stringify(SLOT.SAVE_KEY)}, ${JSON.stringify(JSON.stringify(serializeGame(g)))})`);
  await s.send('Page.navigate', { url });
  check(await until(() => ev(`!!document.querySelector('#start-dialog[data-waking] #start-scene .ss-root')`), 15000), 'the title wakes on a saved world');
  check(await ev(`document.querySelectorAll('#start-scene [data-building]').length === 3
    && document.querySelectorAll('#start-scene [data-tool]').length === 2
    && document.querySelectorAll('#start-scene .ss-stone-mark.is-lit').length === 3
    && !document.querySelector('#start-scene .ss-mark-hit')`), 'the menu shows this world’s buildings, tools and lit stones');
  await clickEl('#start-wake');
  await until(() => ev(`!document.querySelector('#start-dialog[data-waking]')`));
  await s.wait(2300);
  await shot(`${name}-continue`);
  await clickEl('#start-continue');
  await until(() => ev(`!document.getElementById('start-dialog').getBoundingClientRect().width`));
  const bonus = '+3 herbs · +2 stone · +1 wood · +8 insight';
  const selector = '#context-actions .hud-button--return';
  const before = await ev(`document.querySelector('${selector}')?.getAttribute('aria-label')`);
  check(before?.includes(bonus) && await ev(`document.querySelectorAll('.return-yield .chip').length === 4`), 'the Return button previews all four rewards');
  await shot(`${name}-return-preview`);
  await clickEl(selector);
  await until(() => isOpen('sanctuary-dialog'));
  check((await text('arrival-yield')).includes(bonus), 'the arrival pays what was promised');
  await s.wait(650);
  await verifyClearingLayout();
  await shot(`${name}-return-bonus`);
  await clickEl('#station-hearth');
  check((await text('report-rows')).includes(bonus), 'the full report records the same payout');
  check((await text('report-insight')).includes('8 from the scribe’s desk'), 'the scribe’s contribution is explained');
  await clickEl('[data-shortcut="stone"]');
  // (The stone opens on Mastery only when a proven technique can be mastered; here there are hones, counted on its tab.)
  check(await ev(`document.querySelector('[aria-controls="prepare-mastery"] span')?.textContent === '2'`), 'the stone counts both hones on its Mastery tab');
  await clickEl('[aria-controls="prepare-mastery"]');
  check(await ev(`!document.getElementById('prepare-mastery').hidden && !!document.getElementById('insight-bought').textContent.includes('mastered')`), 'Mastery opens at the stone, under the line for what insight holds');
  await shot(`${name}-stone-mastery`);
  await clickEl('#mastery-list button[data-key="forget:rend"]');
  await clickEl('#mastery-list button[data-key="forget:rend"]');
  check(await ev(`document.activeElement.dataset.key === 'forget:findGap'`), 'forgetting keeps keyboard focus away from purchases');
  await clickEl('#station-back');
  check(await until(() => ev(`document.getElementById('sanctuary-station').hidden`)), 'Back leaves the stone before picking a building');
  if (VIEW === 'gl') {
    // Hit the actual pile of stones in the foreground after the camera pulls
    // back. Its projection is near 58% across, 61% down the fitted model.
    const { x, y, touch } = await ev(`(() => {
      const b = document.getElementById('sanctuary-model').getBoundingClientRect();
      const w = Math.min(b.width, b.height * 1.54);
      return { x: b.x + b.width / 2 + .084 * w, y: b.y + b.height / 2 + .075 * w, touch: navigator.maxTouchPoints > 0 };
    })()`);
    await s.wait(1150);
    await s.tap(x, y, touch);
    check(await until(() => ev(`document.getElementById('sanctuary-dialog').dataset.open === 'workbench'
      && !document.getElementById('workshop-build').hidden
      && document.querySelector('#cairn-sites [aria-pressed="true"]')?.dataset.site === 'stoneYard'`), 2000),
    'tapping the 3D yard opens its own building at the workbench');
  } else if (await ev('innerWidth > 1000')) {
    await s.wait(500);
    await clickEl('#sanctuary-scene [data-building="stoneYard"] .ss-prop-hit');
    check(await ev(`document.getElementById('sanctuary-dialog').dataset.open === 'workbench'
      && !document.getElementById('workshop-build').hidden`), 'the painted yard opens Build');
  }
}

/** A newcomer with enough materials can build on this visit, even if they skip the rite. */
async function verifyEarlyBench(name) {
  const g = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  turns.perform(g, { type: 'move', to: hexNeighbors(world.sanctuary).find((x) => world.isWalkable(x)) });
  Object.assign(g.player.inventory.items, { wood: 6, herbs: 2 });
  await s.openSave(SLOT.SAVE_KEY, serializeGame(g), { url: `${s.appUrl}?seed=${SEED}&view=${VIEW}&teach=1` });
  await clickEl('#context-actions button.hud-button--return');
  check(await until(() => isOpen('sanctuary-dialog')), 'a well supplied first trip ends at the stones');
  await clickEl('#station-stone');
  await clickEl('#station-back');
  check(await ev(`!document.getElementById('station-workbench').hidden
    && document.getElementById('station-armoury').hidden
    && document.getElementById('station-workbench').classList.contains('is-next')`), 'the first rite uncovers the workbench when a building is within reach');
  await verifyClearingLayout();
  await shot(`${name}-first-build-guide`);
  await clickEl('#arrival-go');
  check(await ev(`document.getElementById('sanctuary-dialog').dataset.open === 'workbench'
    && !document.getElementById('workshop-build').hidden`), 'the guide opens Build directly');
  await clickEl('#build-list button[data-key="research:herbGarden"]');
  check(await ev(`!!document.querySelector('#build-list [data-level="1"]')
    && !!document.querySelector('#sanctuary-scene [data-building="herbGarden"]')`), 'the garden is built on the very first visit');
  await s.wait(600);
  await shot(`${name}-first-built`);
}

/**
 * Coming home as a newcomer sees it (teaching on, `teach=1`: nothing seen yet): the arrival card with Continue,
 * the workbench and armoury still in shadow, then the rite (the Hearth-stone is lit; a tap moves it on), then
 * home, with the stones counted, a light on the one thing to do next, and the road ahead at the gate.
 */
async function verifyHomecoming(name) {
  const g = createGame(world);
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  turns.perform(g, { type: 'move', to: hexNeighbors(world.sanctuary).find((x) => world.isWalkable(x)) });
  g.player.inventory.items.wood = 6;
  await s.openSave(SLOT.SAVE_KEY, serializeGame(g), { url: `${s.appUrl}?seed=${SEED}&view=${VIEW}&teach=1` });
  const btn = await ev(`[...document.querySelectorAll('#context-actions button.hud-button--return')][0]?.dataset.index ?? null`);
  if (btn === null) { fail('no Return button on sanctuary ground (homecoming)'); return; }
  await clickEl(`#context-actions button[data-index="${btn}"]`);
  check(await until(() => isOpen('sanctuary-dialog')), 'Return opens the sanctuary screen');
  const stage = () => ev(`document.getElementById('sanctuary-dialog').dataset.stage`);
  const home = (await ev(`(() => {
    const d = document.getElementById('sanctuary-dialog');
    return { stage: d.dataset.stage, voice: document.getElementById('arrival-voice').textContent, bench: document.getElementById('station-workbench').hidden,
      armoury: document.getElementById('station-armoury').hidden, shade: !!d.querySelector('.ss-shade.is-down[data-shade="workbench"]'),
      lit: d.querySelectorAll('.ss-stone-mark.is-lit').length, marks: d.querySelectorAll('.ss-stone-mark').length };
  })()`));
  check(home.stage === 'arrival' && home.voice.startsWith('The fire is still burning'), `a first return arrives with the place’s own line: "${home.voice}" (${home.stage})`);
  check(home.bench && home.armoury && home.shade, 'the workbench and the armoury are not yet uncovered: no button, and in shadow');
  check((await text('arrival-yield')).includes('First safe return · +40 insight'), 'the first trip explains the Home quest award');
  check(home.marks >= 3 && home.lit === 0, `the ring’s stones are cut and dark until the rite (${home.lit} of ${home.marks} lit)`);
  await ev(`Promise.all(document.getElementById('sanctuary-dialog').getAnimations({ subtree: true }).filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished)).then(() => true, () => true)`);
  await verifyClearingLayout();
  await shot(`${name}-home-arrival`);
  // (Noted by the page as it happens: on software graphics the whole rite can be over between two questions asked from here.)
  await ev(`(() => { const d = document.getElementById('sanctuary-dialog'); const title = document.getElementById('rite-title');
    new MutationObserver((_, o) => { if (d.dataset.stage !== 'rite' || title.textContent !== 'The Hearth-stone') return; o.disconnect();
      requestAnimationFrame(() => { window.riteSeen = { lit: !!document.querySelector('.ss-stone-mark.is-lit[data-stone="home"]'), back: getComputedStyle(document.getElementById('sanctuary-stations')).visibility === 'hidden', stage: d.dataset.stage }; }); })
      .observe(d, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-stage'] }); })()`);
  await clickEl('#arrival-dismiss');
  check(await until(() => ev(`!!window.riteSeen`), 6000), `Continue starts the rite, and the Hearth-stone is lit: "${await text('rite-title')}" (${await stage()})`);
  check(await ev(`!!window.riteSeen?.lit && window.riteSeen.back`), `its mark burns in the scene, and the stations step back meanwhile ${JSON.stringify(await ev('window.riteSeen'))}`);
  await s.wait(700);
  await shot(`${name}-home-rite`);
  const mid = await ev(`({ x: innerWidth / 2, y: innerHeight / 2 })`);
  // A high-DPI screenshot on software graphics can outlast the whole rite.
  // A click after it ends would be a genuine click on the insight stone.
  const stillLit = (await stage()) === 'rite';
  if (stillLit) await s.tap(mid.x, mid.y, false);
  check(await until(async () => (await stage()) === 'home', 3000), stillLit ? 'a tap moves it on, and it is home' : 'the rite finishes at home');
  const after = await ev(`(() => ({ saga: document.getElementById('saga-text').textContent, go: document.getElementById('arrival-go-text').textContent,
    next: [...document.querySelectorAll('.station.is-next')].map((b) => b.id), title: document.getElementById('report-title').textContent,
    setOut: document.getElementById('set-out').classList.contains('is-next') }))()`);
  check(after.title === 'The sanctuary' && after.saga === '1 of 6 stones lit', `the card is the place, with the stones counted: "${after.title}", "${after.saga}"`);
  check(after.next.length === 1 && after.go.length > 0, `one station carries the light, and the card says why: ${after.next.join(', ')} "${after.go}"`);
  await shot(`${name}-home`);
  await clickEl('#station-stone');
  await clickEl('[aria-controls="insight-requisitions"]');
  await clickEl('#requisition-list button[data-key="req:materials"]');
  check(await ev(`!document.querySelector('[data-shortcut="workbench"]').hidden`), 'requisitioning the missing supplies opens the workbench on this visit');
  await clickEl('#station-back');
  await clickEl('#arrival-saga');
  const road = await ev(`[...document.querySelectorAll('#road-list .road-row')].map((li) => li.dataset.state).join(',')`);
  check(road === 'lit,next,dark,dark,dark,dark' && (await ev(`!document.getElementById('panel-gate').hidden`)), `the stones’ strip opens the gate’s road ahead: ${road}`);
  await shot(`${name}-home-road`);
  await clickEl('#gate-set-out');
  check(await until(() => ev(`document.getElementById('crossing-veil').open && document.getElementById('crossing-veil').dataset.phase === 'words'`), 4000)
    && /^The Blade-stone is dark\./.test(await ev(`document.querySelector('#crossing-veil .crossing__sub').textContent`)), 'setting out names the next stone to light');
  await until(async () => !(await isOpen('crossing-veil')), 8000);
}

try {
  const only = process.env.VIEWPORT;
  const parts = process.env.PARTS?.split(',') ?? null; // PARTS=beast,battle: those parts only
  for (const cfg of VIEWPORTS.filter((v) => !only || v.name.includes(only))) {
    console.log(`== ${cfg.name}`);
    await s.setViewport(cfg);
    const { w, h, mobile } = cfg;
    logs.length = 0;
    for (const [name, run] of [
      ['layout', () => verifyLayout(cfg.name, w)],
      ['movement', () => verifyMovement(w, h, mobile)],
      ['auto-walk', () => verifyAutoWalk(w, h, mobile)],
      ['a moment', () => verifyMoment(cfg.name, w, h, mobile)],
      ['a site scene', async () => { await verifyScene(cfg.name); await verifyTravelScene(); }],
      ['tapping a beast', () => verifyHuntTap(cfg.name, w, h, mobile)],
      ['a battle', () => verifyBattle(cfg)],
      ['holding a waystone', () => verifyWaystone(cfg)],
      ['a fall', () => verifyFall(cfg.name)],
      ['dialogs', () => verifyDialogs()],
      ['the wanderer', () => verifyWanderer(cfg.name)],
      ['return and set out', async () => { await verifyReturn(cfg.name); await verifyBuiltHome(cfg.name); }],
      ['coming home', async () => { await verifyHomecoming(cfg.name); await verifyEarlyBench(cfg.name); }],
    ]) {
      if (parts && !parts.some((x) => name.includes(x))) continue;
      console.log(`  -- ${name}`);
      await run();
    }
    const errs = logs.filter((l) => /EXC|error|warn/i.test(l) && !/GPU stall due to ReadPixels/.test(l)); // (software graphics says so of every picture taken)
    check(errs.length === 0, `console clean ${errs.join(' | ')}`);
    check(await ev(`document.getElementById('error-panel').hidden`), 'error panel hidden');
  }
} catch (err) {
  fail(`check crashed: ${err.stack ?? err}`);
} finally {
  await s.close();
}

console.log(failures ? `\n${failures} FAILURES` : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
