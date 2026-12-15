/**
 * Save fuzzer: the sim bots (tools/sim/policy.mjs) play the real turn
 * pipeline, and at every turn the game is saved and restored. It fails when
 *  - a save is refused by restoreGame (the player would land on the
 *    recovery screen on the next reload),
 *  - save → restore → save does not give the same save back,
 *  - every `forkEvery` turns, the restored copy and the original, given the
 *    same action, end up in different states (restoring lost something),
 *  - a battle, scene or cave action the bot chose is refused (the bot is stuck).
 *
 * Caves are walked (systems/interior.js): the bot goes into each it uses, to
 * its chambers and out again, through the pipeline like any turn. `inside`
 * counts what that checked (caves gone into, saves made inside one, forks
 * played on from inside one), so a pass shows that saves were made inside
 * and loaded.
 *
 * `npm test` runs a short pass (tests/saveFuzz.test.js); `npm run fuzz`
 * runs a longer one before a pull request:
 *   node tools/sim/fuzz.mjs [--seeds 6] [--expeditions 4] [--strategies cautious,greedy,rusher] [--fork 7]
 */
import { pathToFileURL } from 'node:url';
import { createWorld } from '../../src/world/world.js';
import { WORLD } from '../../src/data/expeditionTuning.js';
import { createGame, createTurnSystem, setOut } from '../../src/core/game.js';
import { createCombatReactions } from '../../src/systems/battleFlow.js';
import { serializeGame, restoreGame } from '../../src/systems/persistence.js';
import { STRATEGIES, battleChoice, createExplorer, prepare, sceneChoice, setOutFrom } from './policy.mjs';

const TURN_LIMIT = 6000;

const saveOf = (game) => serializeGame(game, { savedAt: 'fuzz' });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Play and check. Returns how much was checked and the failures (the first
 * of each kind, with where it happened).
 * @param {{ seeds: string[], strategies?: string[], expeditions?: number, forkEvery?: number, radius?: number }} opts
 */
export function fuzz({ seeds, strategies = Object.keys(STRATEGIES), expeditions = 4, forkEvery = 7, radius = WORLD.radius }) {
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
  // What was checked inside caves: caves gone into, saves made inside one (with a scene up, and in a fight), forks played on from inside one.
  // (`caves`: every place gone into, caves and ruins; `ruins`: how many of them were ruins.)
  const inside = { caves: 0, ruins: 0, saves: 0, scenes: 0, battles: 0, forks: 0 };
  // Places that came down behind the bot (systems/collapse.js): falls begun, saves made while one fell, outrun, caught.
  const falls = { begun: 0, saves: 0, escaped: 0, caught: 0 };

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
        let n = 0;
        while (game.expedition.status === 'active') {
          const where = { seed, strategy: name, expedition: x, turn: n };
          if (++n > TURN_LIMIT) { fail('an expedition never ended', where); break run; }
          const scene = !game.battle && game.scene;
          const wasInside = !!game.interior;
          const action = game.battle ? battleChoice(game, {}) : scene ? sceneChoice(game, { strategy }) : explorer.next(game);

          const saved = saveOf(game);
          const restored = restoreGame(JSON.parse(JSON.stringify(saved)), { radius, makeWorld });
          checks += 1;
          if (!restored.ok) {
            fail(`a save was refused: ${restored.error}`, where, { action });
          } else if (!same(saved, saveOf(restored.game))) {
            fail('save → restore → save differs', where);
          }
          if (wasInside) {
            inside.saves += 1;
            if (game.interior?.collapse) falls.saves += 1;
            if (game.battle) inside.battles += 1;
            else if (scene) inside.scenes += 1;
          }

          if (game.battle) {
            const k = action.type === 'battlePlay' ? (action.pouch ? 'pouch' : 'card') : action.kind;
            if (k in pressed) pressed[k] += 1;
            if (action.kind === 'endTurn') pressed.kept += action.keep?.length ?? 0;
          }
          const r = turns.perform(game, action);
          for (const e of r.events ?? []) {
            if (e.type === 'collapseBegins') falls.begun += 1;
            else if (e.type === 'collapseEscaped') falls.escaped += 1;
            else if (e.type === 'collapseCaught') falls.caught += 1;
          }
          if (!wasInside && game.interior) { inside.caves += 1; if (game.world.poiAt(game.interior.at)?.type === 'ruins') inside.ruins += 1; }
          if (restored.ok && n % forkEvery === 0) {
            forks += 1;
            if (wasInside) inside.forks += 1;
            const twin = createTurnSystem({ reactions: createCombatReactions() }).perform(restored.game, JSON.parse(JSON.stringify(action)));
            if (twin.ok !== r.ok || !same(saveOf(game), saveOf(restored.game))) {
              const a = saveOf(game);
              const b = saveOf(restored.game);
              fail('a restored game played on differently', where, { action, parts: Object.keys(a).filter((k) => !same(a[k], b[k])) });
            }
          }
          if (!r.ok && (game.battle || scene || wasInside)) { fail(`a ${game.battle ? 'battle' : scene ? 'scene' : 'cave'} action was refused: ${r.reason}`, where, { action }); break run; }
          if (!game.battle && !scene) explorer.note(game, action, r);
        }
      }
    }
  }
  return { checks, forks, pressed, inside, falls, failures: [...failures.values()] };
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
  const { checks, forks, pressed, inside, falls, failures } = fuzz({ seeds, strategies, expeditions, forkEvery });
  console.log(`${seeds.length} seeds × ${strategies.join('/')} × ${expeditions} expeditions: ${checks} saves restored, ${forks} forks played on (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  console.log(`battle actions taken: ${Object.entries(pressed).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  console.log(`inside caves and ruins: ${inside.caves} gone into (${inside.ruins} of them ruins), ${inside.saves} saves restored (${inside.scenes} with a scene up, ${inside.battles} in a fight), ${inside.forks} forks played on`);
  console.log(`places come down: ${falls.begun} begun, ${falls.saves} saves restored while one fell, ${falls.escaped} outrun, ${falls.caught} caught`);
  if (!failures.length) console.log('No failures.');
  for (const f of failures) console.log(`FAIL ×${f.count}: ${JSON.stringify(f)}`);
  process.exitCode = failures.length ? 1 : 0;
}
