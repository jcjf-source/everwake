/**
 * Hold lab: waystone holds (systems/waystones.js), fought many times by the
 * reader bot (tools/sim/battleBots.mjs), for each distance tier and Wake band,
 * at full health and at the health a player usually reaches a stone with.
 *
 *   npm run sim:holds                     200 seeds a cell
 *   npm run sim:holds -- --seeds 50
 *
 * Each hold is made as startHold makes one: HOLD's waves for the band
 * (holdWaves), drawn from HOLD.foes for the tier, the first at once and the
 * rest on arrivalTurn; each foe has its tier's health and damage, Surging's
 * extra damage and Restless's longer charge (systems/bands.js). The builds
 * are the battle lab's (tools/sim/battles.mjs), one to a tier.
 *
 * The target (docs/EXPLORATION_REWORK.md §14): a hold at Restless is won by
 * a cautious build about 85% of the time.
 *
 * Node only. Repeatable: battles are seeded and the bot has no randomness.
 */
import { createBattle, NO_RULES } from '../../src/systems/battle.js';
import { HOLD, TIERS, WAKE_BANDS, BAND_EFFECTS } from '../../src/data/expeditionTuning.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { PLAYER_BASE } from '../../src/entities/player.js';
import { arrivalTurn } from '../../src/systems/waystones.js';
import { hashInts } from '../../src/core/rng.js';
import { BOTS } from './battleBots.mjs';

const MAX_ACTIONS = 600;

const KIT = Object.freeze({ healingPotion: 1 });
/** Ring mail's rule (data/items.js): its Guard gives 1 more block. */
const RING_MAIL = Object.freeze({ guardPlus: 1 });
/** As tools/sim/battles.mjs: a build for each tier a waystone stands in. */
const BUILDS = Object.freeze({
  inner: Object.freeze({
    name: 'seasoned', health: 24, attack: 6, defense: 1, weapon: 'huntingKnife', pack: KIT,
    cards: { slash: 3, lunge: 1, brace: 3, dodge: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1 },
  }),
  mid: Object.freeze({
    name: 'geared', health: 32, attack: 7, defense: 2, weapon: 'shortSword', rules: RING_MAIL, pack: { healingPotion: 2 },
    cards: { slash: 3, lunge: 1, brace: 3, holdFast: 1, dodge: 1, rend: 1, findGap: 1, steadyBreath: 1, riposte: 1, hamstring: 1, twistBlade: 1 },
  }),
  deep: Object.freeze({
    name: 'built', health: 36, attack: 7, defense: 2, weapon: 'shortSword', rules: RING_MAIL, honed: ['slash', 'brace', 'cinder'], pack: { healingPotion: 3 },
    cards: {
      slash: 3, lunge: 1, brace: 3, holdFast: 1, dodge: 1,
      rend: 1, findGap: 1, cinder: 2, stoneSign: 1, longReach: 1, guardBreak: 1, hollowLight: 1, siphon: 1, setTheEdge: 1, plantFeet: 1,
    },
  }),
});

function args(argv) {
  const out = { seeds: 200 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--seeds') out.seeds = Number(argv[++i]);
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  return out;
}

/** A hold in tier `tier` with the Wake in band `band` (0 Quiet … 4 Breaking), the player at `share` of their health. */
function startHold(build, tier, band, share, seed) {
  const t = TIERS.find((x) => x.id === tier);
  const waves = HOLD.wavesByBand[band];
  const foes = HOLD.foes[tier];
  const first = [];
  const reserve = [];
  for (let i = 0; i < waves * HOLD.waveSize; i++) {
    const wave = Math.floor(i / HOLD.waveSize);
    const type = foes[hashInts(seed, i, band, 7) % foes.length];
    const def = ENEMY_TYPES[type];
    const health = def.health + t.health;
    const spec = {
      id: i + 1, type, home: { q: i, r: seed % 13 }, health, maxHealth: health,
      attack: def.attack + t.damage + (band >= 3 ? BAND_EFFECTS.damage.surging : band >= 2 ? BAND_EFFECTS.damage.restless : 0),
      charge: def.charge ? def.charge + (band >= 2 ? BAND_EFFECTS.boarChargeBonus : 0) : 0,
    };
    if (wave === 0) first.push(spec);
    else reserve.push({ ...spec, arrive: arrivalTurn(wave, waves) });
  }
  return createBattle({
    seedNumber: seed, origin: { q: seed % 97, r: (seed * 7) % 89 },
    player: {
      health: Math.max(1, Math.round(build.health * share)), maxHealth: build.health, attack: build.attack, defense: build.defense,
      focus: PLAYER_BASE.focus, cards: { ...build.cards }, honed: [...(build.honed ?? [])], pack: { ...build.pack }, weapon: build.weapon,
    },
    rules: { ...NO_RULES, ...(build.rules ?? {}) },
    enemies: first,
    hold: { turns: HOLD.turns, reserve },
  });
}

function play(b) {
  for (let i = 0; i < MAX_ACTIONS && !b.outcome(); i++) {
    const r = b.act(BOTS.reader(b));
    if (!r.ok) throw new Error(`reader chose a refused action: ${r.reason}`);
  }
  return b.outcome() ?? 'stuck';
}

const { seeds } = args(process.argv.slice(2));
const t0 = Date.now();
console.log(`HOLD: ${HOLD.turns} turns, waves [${HOLD.wavesByBand}] by band of ${HOLD.waveSize}; reader bot, ${seeds} seeds a cell`);
console.log('won % (health lost, median, as a share of max)\n');
const shares = [1, 0.7];
console.log(['tier/build'.padEnd(16), ...WAKE_BANDS.flatMap((w) => shares.map((s) => `${w.name.slice(0, 5)}@${Math.round(s * 100)}`.padStart(16)))].join(''));
for (const tier of Object.keys(BUILDS)) {
  const build = BUILDS[tier];
  const cells = [];
  for (let band = 0; band < WAKE_BANDS.length; band++) {
    for (const share of shares) {
      let won = 0; const lost = [];
      for (let s = 1; s <= seeds; s++) {
        const b = startHold(build, tier, band, share, s * 7919 + band);
        const h0 = b.player().health;
        if (play(b) === 'won') { won++; lost.push((h0 - b.player().health) / build.health); }
      }
      lost.sort((x, y) => x - y);
      const med = lost.length ? lost[Math.floor(lost.length / 2)] : NaN;
      cells.push(`${Math.round((100 * won) / seeds)}% (${Number.isNaN(med) ? '-' : Math.round(med * 100)})`.padStart(16));
    }
  }
  console.log([`${tier}/${build.name}`.padEnd(16), ...cells].join(''));
}
console.error(`${((Date.now() - t0) / 1000).toFixed(1)}s`);
