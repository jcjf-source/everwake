/**
 * `--set`: play a sim with a tuning value changed, without editing the data.
 * Loaded before a sim starts (`node --import ./tools/sim/overrides.mjs …`, as
 * the `sim` scripts in package.json do), so it works for every lab:
 *
 *   npm run sim -- --set WAKE_BANDS.4.from=110
 *   npm run sim:battles -- --keepers --set ENEMY_TYPES.thornKeeper.health=120 --set KEEPERS.wardenHurt=0.3
 *   npm run sim -- --set ?                       list what can be set
 *
 * A value is named by the exported constant that holds it in src/data
 * (`WAKE`, `HOLD`, `ENEMY_TYPES`, …) and the path inside it; the value is
 * JSON (a number, true, "text", [1,2]). It must already be there, and be
 * of the same kind. The change is made as the module loads (overrideHooks.mjs),
 * so modules that read it while loading see it too. Two limits: a value
 * the same file works out from another as it loads keeps the old one, and
 * a constant two files export under one name must be given with its file
 * (`enemies/types:ENEMY_TYPES.wolf.health=20`).
 *
 * What was set is printed first, so a table always says what it was played with.
 * Needs Node 20.6 or newer (module.register).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread } from 'node:worker_threads';

const ENV = 'EVERWAKE_SIM_SET';
const DATA = fileURLToPath(new URL('../../src/data/', import.meta.url));

/** Every `export const NAME` in src/data: `Map<name, [file path]>`. */
function exported() {
  const names = new Map();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const at = join(dir, e.name);
      if (e.isDirectory()) walk(at);
      else if (e.name.endsWith('.js')) {
        for (const m of readFileSync(at, 'utf8').matchAll(/^export const ([A-Za-z_$][\w$]*)\s*=/gm)) {
          if (!names.has(m[1])) names.set(m[1], []);
          names.get(m[1]).push(at);
        }
      }
    }
  };
  walk(DATA);
  return names;
}

/** `[file:]NAME.path.to.value=json` as `{ url, name, path, value, raw }`. */
function parse(raw, names) {
  const eq = raw.indexOf('=');
  if (eq < 0) throw new Error(`--set ${raw}: write NAME.path=value`);
  let key = raw.slice(0, eq);
  let file = null;
  if (key.includes(':')) { file = join(DATA, `${key.slice(0, key.indexOf(':'))}.js`); key = key.slice(key.indexOf(':') + 1); }
  const [name, ...path] = key.split('.');
  if (!path.length) throw new Error(`--set ${raw}: say which value inside ${name} (NAME.path=value)`);
  let value;
  try { value = JSON.parse(raw.slice(eq + 1)); } catch { throw new Error(`--set ${raw}: the value must be JSON (a number, true, "text", [1,2])`); }
  const files = file ? [file] : names.get(name) ?? [];
  if (!files.length) throw new Error(`--set ${raw}: no constant ${name} is exported in src/data (\`--set ?\` lists them)`);
  if (files.length > 1) throw new Error(`--set ${raw}: ${name} is exported by ${files.map((f) => f.slice(DATA.length).replace(/\\/g, '/').replace(/\.js$/, '')).join(' and ')}: name the file, as file:${key}=…`);
  return { url: pathToFileURL(files[0]).href, name, path, value, raw };
}

let sets = [];
if (isMainThread) {
  const raws = [];
  for (let i = process.argv.indexOf('--set'); i >= 0; i = process.argv.indexOf('--set')) {
    const [, raw] = process.argv.splice(i, 2);
    if (raw === undefined) throw new Error('--set needs NAME.path=value');
    raws.push(raw);
  }
  if (raws.length) {
    const names = exported();
    if (raws.includes('?')) {
      const rel = (f) => f.slice(DATA.length).replace(/\\/g, '/');
      console.log([...names].sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, fs]) => `${n}  (${fs.map(rel).join(', ')})`).join('\n'));
      process.exit(0);
    }
    sets = raws.map((raw) => parse(raw, names));
    console.log(`set for this run: ${raws.join(' · ')}`);
  }
  // Worker threads (tools/sim/pool.mjs, expeditions.mjs) play with the same values.
  process.env[ENV] = JSON.stringify(sets);
} else {
  sets = JSON.parse(process.env[ENV] ?? '[]');
}
if (sets.length) register('./overrideHooks.mjs', { parentURL: import.meta.url, data: { sets } });

/** What this run was played with: the `--set` arguments as given. */
export const overridesGiven = () => sets.map((s) => s.raw);
