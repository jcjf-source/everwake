/**
 * What a battle action looks and sounds like: the battle's events
 * (systems/battle.js) as a short timeline of floating numbers, flashes and
 * sounds. Pure: the panel (ui/battlePanel.js) plays it, the canvas
 * (render/battleArt.js) draws it and the synth (audio/sfx.js) sounds it.
 *
 * The rules have already been applied when this runs; nothing here changes
 * the game. It only spreads what happened over a moment so it can be read:
 * your own card lands at once (after a short **hit pause** when it draws
 * blood), then each enemy's act follows a beat after the last.
 *
 * An item is `{ at, kind, … }` (`at` in ms from the start):
 *  - `float`: `who` (an enemy id, or 'player'), `text`, `tone` ('damage',
 *    'block', 'heal', 'status', 'miss'): a number that rises and fades;
 *  - `flash`: `who`: the figure struck, lit for a moment;
 *  - `sound`: `name` (audio/sfx.js SOUND_NAMES).
 */

/** Timing, in ms. */
export const FX = Object.freeze({
  /** Between one enemy's act and the next. */
  step: 180, // was 260: early fights read as slow (2026-12-01)
  /** How long a number floats. */
  float: 800,
  /** How long a struck figure stays lit. */
  flash: 160,
  /** The hold after your own blow lands; a heavy one (HEAVY damage or more) holds longer. */
  pause: 80,
  heavyPause: 140,
});

/** Damage from one card that counts as a heavy blow. */
export const HEAVY = 8;

/** What each status is called on a floating label. */
const STATUS = Object.freeze({ bleed: 'Bleed', exposed: 'Exposed', staggered: 'Staggered', burn: 'Burn', lulled: 'Asleep' });
const BUFF = Object.freeze({ might: 'Might', focus: 'Focus', ward: 'Ward' });

const ENEMY_ACTS = new Set(['battleEnemyAttack', 'battleEnemyMissed', 'battleEnemyWait', 'battleEnemyDefend', 'battleEnemyWard', 'battleEnemyRoar', 'battleEnemyBroken']);

/**
 * The timeline for one action's `events`: `{ items, pause, duration }`.
 * `pause` is the hit pause at the start (0 when your action drew no
 * blood); `duration` is when the last thing has finished.
 */
export function battleFx(events) {
  const items = [];
  // The hit pause: your own strikes come first in the events, before any enemy acts.
  let own = 0;
  for (const e of events) {
    if (ENEMY_ACTS.has(e.type) || e.type === 'battleTurn') break;
    if (e.type === 'battleStrike' || e.type === 'battleSplash') own += e.damage;
  }
  const pause = own >= HEAVY ? FX.heavyPause : own > 0 ? FX.pause : 0;
  let t = 0;
  let enemyPhase = false;
  const float = (who, text, tone, at = t + pause) => items.push({ at, kind: 'float', who, text, tone });
  const sound = (name, at = t) => items.push({ at, kind: 'sound', name });
  const flash = (who, at = t) => items.push({ at, kind: 'flash', who });
  /** An enemy begins its act: a beat after whatever came before. */
  const beat = () => {
    t = enemyPhase ? t + FX.step : t + pause + FX.step / 2;
    enemyPhase = true;
  };

  for (const e of events) {
    switch (e.type) {
      case 'battleStrike':
        flash(e.id);
        if (e.damage > 0) float(e.id, `−${e.damage}`, 'damage');
        else float(e.id, e.blocked ? 'Blocked' : '0', 'block');
        sound(e.damage >= HEAVY ? 'heavy' : e.damage > 0 ? 'strike' : 'guarded');
        break;
      case 'battleSplash': case 'battleThorns':
        flash(e.id);
        float(e.id, `−${e.damage}`, 'damage');
        break;
      case 'battleStatus':
        float(e.id, `${STATUS[e.status] ?? e.status} ${e.total}`, 'status');
        sound('status');
        break;
      case 'battleBleed':
        if (e.player) { float('player', `−${e.damage}`, 'damage'); sound('bleed'); } else {
          if (!enemyPhase) beat();
          float(e.id, `−${e.damage}`, 'damage', t);
          sound('bleed');
        }
        break;
      case 'battleBlock': float('player', `+${e.block} block`, 'block', t); sound('block'); break;
      case 'battleBuff': float('player', `${BUFF[e.buff]} +${e.amount}`, e.buff === 'ward' ? 'block' : 'status', t); sound(e.buff === 'ward' ? 'block' : 'energy'); break;
      case 'battlePain': if (e.damage > 0) { flash('player'); float('player', `−${e.damage}`, 'damage', t); sound('bleed'); } break;
      case 'battleMend': float('player', 'Bleeding stopped', 'heal', t); sound('heal'); break;
      case 'battleLater': float('player', 'Next turn', 'status', t); sound('status'); break;
      case 'battleBurst': flash(e.id); float(e.id, `−${e.damage}`, 'damage'); sound(e.damage >= HEAVY ? 'heavy' : 'strike'); break;
      case 'battleResisted': float(e.id, e.status === 'staggered' ? 'Unshaken' : 'Won’t sleep', 'miss'); break;
      case 'battleBurn':
        if (!enemyPhase) beat();
        float(e.id, `−${e.damage}`, 'damage', t);
        sound('bleed');
        break;
      case 'battleDodge': float('player', 'Dodge', 'block', t); sound('dodge'); break;
      case 'battleHeal':
        if (e.healed > 0) float('player', `+${e.healed}`, 'heal', t);
        sound('heal');
        break;
      case 'battleUsed': float('player', `+${e.healed}`, 'heal', t); sound('heal'); break;
      case 'battleEnergy': float('player', `+${e.energy} energy`, 'status', t); sound('energy'); break;
      case 'battleDraw': if (e.drawn) sound('draw', t + 60); break;
      case 'battleCardSpent': sound('spent', t + 90); break;
      case 'battleEnemyAttack':
        beat();
        flash('player');
        if (e.damage > 0) { float('player', `−${e.damage}`, 'damage', t); sound(e.damage >= HEAVY ? 'heavyHurt' : 'hurt'); } else { float('player', 'Blocked', 'block', t); sound('guarded'); }
        if (e.bleed) float('player', `Bleed ${e.bleed}`, 'status', t + 120);
        break;
      case 'battleEnemyMissed': beat(); float('player', 'Miss', 'miss', t); sound('dodge'); break;
      case 'battleEnemyWait': beat(); if (e.block) { float(e.id, `+${e.block} block`, 'block', t); sound('block'); } break;
      case 'battleEnemyBroken': beat(); float(e.id, 'Ward broken', 'miss', t); sound('guarded'); break;
      case 'battleEnemyPhase': float(e.id, 'Hurt: it stands harder', 'status', t + 160); sound('roar', t + 160); break;
      case 'battleEnemyDefend':
        beat(); float(e.id, `+${e.block} block`, 'block', t); sound('block');
        if (e.staunched) float(e.id, 'Wounds close', 'status', t + 120);
        if (e.rage) { float(e.id, `+${e.rage} attack`, 'status', t + 240); sound('roar', t + 240); }
        break;
      case 'battleEnemyWard': beat(); float(e.id, `Ward +${e.block}`, 'block', t); sound('block'); break;
      case 'battleEnemyRoar': beat(); float(e.id, `+${e.rage} attack`, 'status', t); sound('roar'); break;
      case 'battleEnemyDown': sound('down', (enemyPhase ? t : t + pause) + 60); break;
      case 'battleArrived': sound('arrive', t + FX.step / 2); break;
      case 'battleTurn': sound('turn', t + FX.step / 2); break;
      case 'battleWon': sound('win', (enemyPhase ? t : t + pause) + 220); break;
      case 'battleDefeated': sound('lose', t + 200); break;
      case 'battleFled': sound('flee', t + (enemyPhase ? FX.step / 2 : 0)); break;
      default: break;
    }
  }
  const visual = items.filter((x) => x.kind !== 'sound');
  const duration = visual.length ? Math.max(...visual.map((x) => x.at + (x.kind === 'float' ? FX.float : FX.flash))) : 0;
  return { items, pause, duration };
}

/** The sounds of a timeline, in order: `[{ at, name }]`. */
export const soundsOf = (fx) => fx.items.filter((x) => x.kind === 'sound').map((x) => ({ at: x.at, name: x.name })).sort((a, b) => a.at - b.at);

/**
 * The visuals of a timeline that are showing `now` ms after it began:
 * floats with `p` (0 at the start, 1 when gone) and `n` (which of the
 * floats on the same figure it is, so they don't overlap), and flashes.
 */
export function visualsAt(fx, now) {
  const floats = [];
  const flashes = [];
  const seen = new Map();
  for (const x of fx.items) {
    if (x.kind === 'float') {
      const n = seen.get(x.who) ?? 0;
      seen.set(x.who, n + 1);
      if (now >= x.at && now < x.at + FX.float) floats.push({ who: x.who, text: x.text, tone: x.tone, p: (now - x.at) / FX.float, n });
    } else if (x.kind === 'flash' && now >= x.at && now < x.at + FX.flash) flashes.push({ who: x.who, p: (now - x.at) / FX.flash });
  }
  return { floats, flashes };
}
