/**
 * A picture tour of the game as it is played: the sim's bots (tools/sim/policy.mjs)
 * play a world through the real turn pipeline, the game is saved at the moments
 * worth looking at (on the map mid-expedition, a scene's options, a reward pick,
 * a fight against several enemies, the Wake high, back at the sanctuary), and each
 * save is opened in headless Chrome and photographed once it has settled.
 *
 * The smoke check's own screenshots are taken as things open; these wait for them.
 * Nothing is checked: it is for looking at the game, before and after a change.
 *
 *   node tools/browser/tour.mjs <outDir> [--seed everwake] [--strategy greedy] [--expeditions 3]
 *   VIEWPORT=phone-390 node tools/browser/tour.mjs shots     one viewport (a name fragment, as the checks)
 *   ONLY=battle,pick node tools/browser/tour.mjs shots       some moments only
 *
 * Starts its own dev server and headless Chrome (see cdp.mjs).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startSession, REPO, VIEWPORTS } from './cdp.mjs';

const imp = (p) => import(pathToFileURL(join(REPO, p)).href);
const { createWorld } = await imp('src/world/world.js');
const { WORLD } = await imp('src/data/expeditionTuning.js');
const { createGame, createTurnSystem, setOut } = await imp('src/core/game.js');
const { createCombatReactions } = await imp('src/systems/battleFlow.js');
const { serializeGame } = await imp('src/systems/persistence.js');
const { sceneEvent, scenePick } = await imp('src/systems/sites.js');
const { bandIndexOf } = await imp('src/systems/wake.js');
const SLOT = await imp('src/systems/saveSlot.js');
const { STRATEGIES, createExplorer, battleChoice, sceneChoice, prepare, setOutFrom } = await imp('tools/sim/policy.mjs');

const argv = process.argv.slice(2);
const outDir = argv.find((a) => !a.startsWith('--') && argv[argv.indexOf(a) - 1]?.startsWith('--') !== true) ?? null;
const arg = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback; };
if (!outDir) { console.error('usage: node tools/browser/tour.mjs <outDir> [--seed s] [--strategy greedy] [--expeditions 3]'); process.exit(2); }
const SEED = arg('seed', 'everwake');
const STRATEGY = arg('strategy', 'greedy');
const EXPEDITIONS = Number(arg('expeditions', 3));
if (!STRATEGIES[STRATEGY]) { console.error(`unknown strategy ${STRATEGY}`); process.exit(2); }
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;

/**
 * Play, and keep a save for each moment the first time it comes up. Later
 * expeditions are preferred for the map (more of it is known by then).
 * @returns {Record<string, object>} moment → save
 */
function collectMoments() {
  const game = createGame(createWorld(SEED, WORLD.radius));
  const turns = createTurnSystem({ reactions: createCombatReactions() });
  const strategy = STRATEGIES[STRATEGY];
  const saves = {};
  const keep = (name, when = true) => { if (when && !saves[name]) saves[name] = serializeGame(game, { savedAt: 'tour' }); };
  keep('start');
  for (let x = 1; x <= EXPEDITIONS; x++) {
    if (x > 1) {
      keep('sanctuary');
      if (x === EXPEDITIONS) saves.sanctuaryLate = serializeGame(game, { savedAt: 'tour' });
      prepare(game);
      const v = setOut(game, { from: setOutFrom(game) });
      if (!v.ok) throw new Error(`could not set out: ${v.reason}`);
    }
    const explorer = createExplorer(strategy);
    let n = 0;
    while (game.expedition.status === 'active' && ++n < 6000) {
      const scene = !game.battle && game.scene;
      const pick = scene ? scenePick(game) : null;
      if (game.battle) {
        const foes = game.battle.enemies().filter((e) => e.health > 0).length;
        keep('battle', foes === 1);
        keep('battlePack', foes >= 2);
      } else if (pick) {
        keep(`pick-${pick.pool ?? 'reward'}`);
      } else if (scene) {
        keep('scene', (sceneEvent(game)?.options.length ?? 0) >= 3);
      } else {
        const seen = game.enemies.list.some((e) => e.health > 0 && game.memory.isVisible(e.position));
        keep('map', x >= 2 && n > 40);
        keep('mapEnemy', seen && n > 10);
        keep('mapRestless', bandIndexOf(game) >= 2);
        keep('mapBreaking', bandIndexOf(game) >= 4);
      }
      const action = game.battle ? battleChoice(game, {}) : scene ? sceneChoice(game, { strategy }) : explorer.next(game);
      const r = turns.perform(game, action);
      if (!r.ok && (game.battle || scene)) throw new Error(`the bot is stuck: ${r.reason}`);
      if (!game.battle && !scene) explorer.note(game, action, r);
    }
  }
  saves.sanctuaryLast = serializeGame(game, { savedAt: 'tour' });
  return saves;
}

console.log(`playing ${EXPEDITIONS} expeditions on "${SEED}" (${STRATEGY})…`);
const saves = collectMoments();
console.log(`moments: ${Object.keys(saves).join(', ')}`);
mkdirSync(outDir, { recursive: true });

const s = await startSession();
const { ev, frame, until, click: clickEl } = s;
const isOpen = (id) => ev(`!!document.getElementById('${id}')?.open`);
async function pressEscape() {
  await s.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await s.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await frame();
}
/** Every animation that ends has ended (entrances, the deal of a hand), and a moment more. */
async function settle(ms = 500) {
  await ev(`Promise.race([Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished)).then(() => 1, () => 1), new Promise((r) => setTimeout(r, 4000))])`);
  await s.wait(ms);
  await frame();
}

async function open(save) {
  await s.openSave(SLOT.SAVE_KEY, save, { url: `${s.appUrl}?seed=${encodeURIComponent(SEED)}` });
  await settle(300);
}

const shot = async (vp, name) => { await s.screenshot(join(outDir, `${vp}-${name}.png`)); console.log(`  ${vp}-${name}.png`); };
const wants = (name) => !only || only.some((o) => name.startsWith(o));

try {
  const vps = VIEWPORTS.filter((v) => (process.env.VIEWPORT ? v.name.includes(process.env.VIEWPORT) : v.name.startsWith('desktop-1280') || v.name.startsWith('phone-390')));
  for (const cfg of vps) {
    const vp = cfg.name.split('-').slice(0, 2).join('-');
    console.log(`== ${cfg.name}`);
    await s.setViewport(cfg);
    for (const [name, save] of Object.entries(saves)) {
      if (!wants(name)) continue;
      await open(save);
      if (name === 'start') {
        // The save of a new world opens straight on the map (the picker belongs to a world with no save).
        await settle(600);
        await shot(vp, 'start');
        continue;
      }
      if (name.startsWith('map')) {
        await settle(900);
        await shot(vp, name);
        if (name === 'map') {
          for (const [button, dialog] of [['#map-button', 'map-dialog'], ['#journal-button', 'journal-dialog'], ['#pack-button', 'pack-dialog'], ['#seed-button', 'world-dialog']]) {
            if (!(await clickEl(button))) continue;
            await until(() => isOpen(dialog), 2000);
            await settle(500);
            await shot(vp, `map-${dialog.replace('-dialog', '')}`);
            await pressEscape();
            await until(async () => !(await isOpen(dialog)), 2000);
            await settle(200);
          }
        }
        continue;
      }
      if (name === 'scene' || name.startsWith('pick')) {
        await until(() => isOpen('event-dialog'), 4000);
        await s.wait(1400);
        await shot(vp, `${name}-arriving`);
        if (await ev(`!!document.getElementById('event-dialog').dataset.intro`)) { await clickEl('#event-title'); await s.wait(500); }
        await settle(700);
        await shot(vp, name);
        continue;
      }
      if (name.startsWith('battle')) {
        await until(() => isOpen('battle-dialog'), 4000);
        await settle(1300);
        await shot(vp, name);
        // FRAMES=1: sweep the pointer over the hand for 3 s and time the frames (lifts, peeks, the scene).
        if (process.env.FRAMES) {
          const start = ev(`new Promise((done) => { const d = []; let last = performance.now(); const t0 = last; const f = (t) => { d.push(t - last); last = t; if (t - t0 < 3000) requestAnimationFrame(f); else { d.sort((a, b) => a - b); done({ n: d.length, median: d[Math.floor(d.length / 2)].toFixed(1), p95: d[Math.floor(d.length * 0.95)].toFixed(1), slow: d.filter((x) => x > 34).length }); } }; requestAnimationFrame(f); })`);
          const W = vp.w; const H = vp.h;
          for (let i = 0; i < 60; i++) {
            const x = Math.round(W * (0.2 + 0.6 * ((i % 20) / 19)));
            await s.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: Math.round(H * 0.85) });
            await s.wait(45);
          }
          console.log(`  frames ${vp.name} ${name}: ${JSON.stringify(await start)}`);
        }
        continue;
      }
      if (name.startsWith('sanctuary')) {
        await until(() => isOpen('sanctuary-dialog'), 4000);
        await settle(900);
        await shot(vp, `${name}-stones`);
        for (const station of ['hearth', 'stone', 'workbench', 'armoury', 'tent', 'gate']) {
          if (!(await clickEl(`#station-${station}`))) continue;
          await settle(600);
          await shot(vp, `${name}-${station}`);
          await clickEl('#station-back');
          await settle(200);
        }
        continue;
      }
    }
    const errs = s.logs.filter((l) => /EXC|error|warn/i.test(l));
    if (errs.length) console.log(`  console: ${errs.slice(0, 8).join(' | ')}`);
    s.logs.length = 0;
  }
} finally {
  await s.close();
}
