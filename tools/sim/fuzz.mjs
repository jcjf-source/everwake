/**
 * Save fuzzer: the sim bots (tools/sim/policy.mjs) play the real turn
 * pipeline, and at every turn the game is saved and restored. It fails when
 *  - a save is refused by restoreGame (the player would land on the
 *    recovery screen on the next reload),
 *  - save → restore → save does not give the same save back,
 *  - every `forkEvery` turns, the restored copy and the original, given the
 *    same action, end up in different states (restoring lost something),
 *  - a battle or scene action the bot chose is refused (the bot is stuck).
 *
 * With `interiors` (a prototype, docs/INTERIORS_IDEAS.md) the bot also walks every cave it
 * comes beside: in to each chamber and out again (systems/interior.js). Nothing in the game goes
 * into a cave yet, so those moves are made outside the turn pipeline and take no time; the save is
 * checked at each of them as at any turn, which is what the pass is for: saves made inside load.
 *
 * `npm test` runs a short pass (tests/saveFuzz.test.js); `npm run fuzz`
 * runs a longer one before a pull request:
 *   node tools/sim/fuzz.mjs [--seeds 6] [--expeditions 4] [--strategies cautious,greedy,rusher] [--fork 7] [--interiors]
 */
import { pathToFileURL } from 'node:url';
import { createWorld } from '../../src/world/world.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { createGame, createTurnSystem, setOut } from '../../src/core/game.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { serializeGame, restoreGame } from '../../src/systems/persistence.js';
import { enterInterior, interiorLayout, interiorStep, leaveInterior } from '../../src/systems/interior.js';
import { INTERACT_REACH } from '../../src/systems/pois.js';
import { findPath } from '../../src/world/pathfinding.js';
import { hexDistance, hexKey } from '../../src/world/hex.js';
import { STRATEGIES, battleChoice, createExplorer, prepare, sceneChoice, setOutFrom } from './policy.mjs';

const TURN_LIMIT = 6000;

const saveOf = (game) => serializeGame(game, { savedAt: 'fuzz' });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The bot's next move in or into a cave (`interiors`), or null: inside one, the next step of its way
 * (to each chamber in turn, then back to the mouth) and then out; on the map, into a cave in reach
 * that it has not walked on this expedition. `caves`: `{ walked: Set, way: hex[] }`, the bot's own notes.
 */
function caveMove(game, caves) {
  if (game.interior) return caves.way.length ? { kind: 'step', to: caves.way.shift() } : { kind: 'leave' };
  const at = game.world.pois.find((p) => p.type === 'cave' && hexDistance(p, game.player.position) <= INTERACT_REACH && !caves.walked.has(hexKey(p)));
  const layout = at && interiorLayout(game, at);
  if (!layout) return null;
  caves.walked.add(hexKey(at));
  const costOf = (h) => (layout.isWalkable(h) ? 1 : Infinity);
  const stops = [layout.mouth, ...layout.chambers.map((c) => c.at), layout.mouth];
  caves.way = stops.slice(1).flatMap((to, i) => findPath(stops[i], to, { costOf }).path.slice(1));
  return { kind: 'enter', at: { q: at.q, r: at.r } };
}

/** Make a cave move (systems/interior.js). */
const doCaveMove = (game, move) => (move.kind === 'enter' ? enterInterior(game, move.at) : move.kind === 'step' ? interiorStep(game, move.to) : leaveInterior(game));

/**
 * Play and check. Returns how much was checked and the failures (the first
 * of each kind, with where it happened).
 * @param {{ seeds: string[], strategies?: string[], expeditions?: number, forkEvery?: number, radius?: number, interiors?: boolean }} opts
 */
export function fuzz({ seeds, strategies = Object.keys(STRATEGIES), expeditions = 4, forkEvery = 7, radius = WORLD.radius, interiors = false }) {
  const worlds = new Map();
  const makeWorld = (seed, r) => {
    const key = `${seed}:${r}`;
    if (!worlds.has(key)) worlds.set(key, createWorld(seed, r));
    return worlds.get(key);
  };
  const failures = new Map();
  const fail = (kind, where, detail = {}) => {
    const f = failures.get(kind);
    if (f) f.count += 1;
    else failures.set(kind, { kind, ...where, ...detail, count: 1 });
  };
  let checks = 0;
  let forks = 0;
  // What the battles pressed (so a run shows the bar, the Skill and keep were all saved and restored mid-turn).
  const pressed = { attack: 0, guard: 0, skill: 0, card: 0, pouch: 0, kept: 0, endTurn: 0 };
  // What was checked inside caves (`interiors`): caves walked, saves made inside one, forks played on from inside one.
  const inside = { caves: 0, saves: 0, forks: 0 };

  for (const seed of seeds) {
    for (const name of strategies) {
      const strategy = STRATEGIES[name];
      const game = createGame(makeWorld(seed, radius));
      const turns = createTurnSystem({ reactions: createCombatReactions() });
      run: for (let x = 1; x <= expeditions; x++) {
        if (x > 1) {
          prepare(game);
          const v = setOut(game, { from: setOutFrom(game) });
          if (!v.ok) { fail('setting out was refused', { seed, strategy: name, expedition: x }, { reason: v.reason }); break; }
        }
        const explorer = createExplorer(strategy);
        const caves = { walked: new Set(), way: [] };
        let n = 0;
        while (game.expedition.status === 'active') {
          const where = { seed, strategy: name, expedition: x, turn: n };
          if (++n > TURN_LIMIT) { fail('an expedition never ended', where); break run; }
          const scene = !game.battle && game.scene;
          const cave = interiors && !game.battle && !scene ? caveMove(game, caves) : null;
          const action = cave ? null : game.battle ? battleChoice(game, {}) : scene ? sceneChoice(game, { strategy }) : explorer.next(game);

          const saved = saveOf(game);
          const restored = restoreGame(JSON.parse(JSON.stringify(saved)), { radius, makeWorld });
          checks += 1;
          if (!restored.ok) {
            fail(`a save was refused: ${restored.error}`, where, { action: action ?? cave });
          } else if (!same(saved, saveOf(restored.game))) {
            fail('save → restore → save differs', where);
          }

          if (game.interior) inside.saves += 1;
          if (cave) {
            // A cave move: made on the game and, on a fork, on its restored copy, which must then be the same.
            if (cave.kind === 'enter') inside.caves += 1;
            const r = doCaveMove(game, cave);
            if (!r.ok) { fail(`a cave move was refused: ${r.reason}`, where, { move: cave }); break run; }
            if (restored.ok && n % forkEvery === 0) {
              forks += 1;
              inside.forks += 1;
              const twin = doCaveMove(restored.game, JSON.parse(JSON.stringify(cave)));
              if (twin.ok !== r.ok || !same(saveOf(game), saveOf(restored.game))) fail('a restored game played on differently in a cave', where, { move: cave });
            }
            continue;
          }
          if (game.battle) {
            const k = action.type === 'battlePlay' ? (action.pouch ? 'pouch' : 'card') : action.kind;
            if (k in pressed) pressed[k] += 1;
            if (action.kind === 'endTurn') pressed.kept += action.keep?.length ?? 0;
          }
          const r = turns.perform(game, action);
          if (restored.ok && n % forkEvery === 0) {
            forks += 1;
            const twin = createTurnSystem({ reactions: createCombatReactions() }).perform(restored.game, JSON.parse(JSON.stringify(action)));
            if (twin.ok !== r.ok || !same(saveOf(game), saveOf(restored.game))) {
              const a = saveOf(game);
              const b = saveOf(restored.game);
              fail('a restored game played on differently', where, { action, parts: Object.keys(a).filter((k) => !same(a[k], b[k])) });
            }
          }
          if (!r.ok && (game.battle || scene)) { fail(`a ${game.battle ? 'battle' : 'scene'} action was refused: ${r.reason}`, where, { action }); break run; }
          if (!game.battle && !scene) explorer.note(game, action, r);
        }
      }
    }
  }
  return { checks, forks, pressed, inside, failures: [...failures.values()] };
}

/** `--name value` from argv, else `fallback`. */
function arg(argv, name, fallback) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  const count = Number(arg(argv, 'seeds', 6));
  const seeds = Array.from({ length: count }, (_, i) => `sim-${i + 1}`);
  const strategies = arg(argv, 'strategies', Object.keys(STRATEGIES).join(',')).split(',');
  const expeditions = Number(arg(argv, 'expeditions', 4));
  const forkEvery = Number(arg(argv, 'fork', 7));
  const started = Date.now();
  const interiors = argv.includes('--interiors');
  const { checks, forks, pressed, inside, failures } = fuzz({ seeds, strategies, expeditions, forkEvery, interiors });
  console.log(`${seeds.length} seeds × ${strategies.join('/')} × ${expeditions} expeditions: ${checks} saves restored, ${forks} forks played on (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  console.log(`battle actions taken: ${Object.entries(pressed).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  if (interiors) console.log(`inside caves: ${inside.caves} walked, ${inside.saves} saves restored, ${inside.forks} forks played on`);
  if (!failures.length) console.log('No failures.');
  for (const f of failures) console.log(`FAIL ×${f.count}: ${JSON.stringify(f)}`);
  process.exitCode = failures.length ? 1 : 0;
}
