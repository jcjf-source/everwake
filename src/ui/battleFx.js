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
 *  - `hurt`: `strength` (0…1): the edges of the scene redden as a blow reaches you;
 *  - `sound`: `name` (audio/sfx.js SOUND_NAMES);
 *  - `phase`, `end`: the Stair-warden falls into a new phase, or falls (ui/bossStage.js plays them from there).
 *
 * A blow has a `size` (0…1, `sizeOf` its damage): its number, its burst and the jolt it gives grow with it.
 */

import { firstHushedNoise } from './battleText.js';
import { ENEMY_TYPES } from '../data/enemies.js';

/** Cards that strike or splash with fire. */
const FIRE_CARDS = new Set(['cinder', 'kindledCinder', 'wildfire', 'searingBrand', 'fireFlask', 'lampOil', 'brand', 'emberStorm', 'flare', 'douse']);
/** Cards that strike with lightning. */
const LIGHTNING_CARDS = new Set(['thunderstone']);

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
  /** Duration of attacker lunges, impact bursts, stage shake, and a fallen foe sinking. */
  lunge: 220,
  burst: 260,
  shake: 200,
  fall: 420,
  hurt: 340,
  /** Between the blows of one action that strikes more than once, so each is seen (only shown apart: nothing waits for them). */
  flurry: 70,
});

/** The damage that looks as large as a blow can. */
const FULL_BLOW = 24;
/** How large a blow of `damage` looks (0…1). */
export const sizeOf = (damage) => Math.max(0, Math.min(1, damage / FULL_BLOW));

/**
 * The Stair-warden's blows, by name (data/enemies.js): each with its own weight. `lead`: how long the hammer is on
 * its way before it lands (the hurt, the shake and the sound wait for it); `pace`: how quickly the model is
 * carried through (glFigures.js); `shake`; `burst`; `sound`: heard as it lands, over the hurt.
 */
const WARDEN_BLOWS = Object.freeze({
  hammer: { lead: 300, pace: 1.9, shake: 3.6, burst: 'quake', sound: 'hammerFall' },
  longBlow: { lead: 420, pace: 1.5, shake: 4.4, burst: 'quake', sound: 'hammerFall' },
  slam: { lead: 320, pace: 1.8, shake: 3.2, burst: 'quake', sound: 'hammerFall' },
  breakGuard: { lead: 240, pace: 2.2, shake: 3, burst: 'shatter', sound: 'shatter' },
  sweep: { lead: 170, pace: 2.6, shake: 1.6, burst: 'slash' },
  lash: { lead: 150, pace: 2.9, shake: 1.2, burst: 'slash', sound: 'lash' },
  plain: { lead: 200, pace: 2.3, shake: 2 },
});

/** What is said over one that watches you as it turns (data/enemies.js ANSWERS). */
const ANSWER_WORD = Object.freeze({ strike: 'Turns to your blow', guard: 'Turns to your guard' });

/** Counter-attack step names (systems/battle.js) that sound and flash as a parry. */
const COUNTER_NAMES = new Set(['counter', 'parry', 'coil', 'hackles', 'vengeance']);

/** What an affix says when it acts (data/elites.js), so the player sees which rule just bit. */
const AFFIX_WORD = Object.freeze({ enraged: 'Enraged', warded: 'Warded', vengeful: 'Vengeful', hushed: 'Hushed', sealed: 'Sealed' });

/** Damage from one card that counts as a heavy blow. */
export const HEAVY = 8;

/** What each status is called on a floating label. */
const STATUS = Object.freeze({ bleed: 'Bleed', exposed: 'Exposed', staggered: 'Staggered', burn: 'Burn', lulled: 'Asleep' });
const BUFF = Object.freeze({ might: 'Might', focus: 'Focus', ward: 'Ward' });

const ENEMY_ACTS = new Set(['battleEnemyAttack', 'battleEnemyMissed', 'battleEnemyWait', 'battleEnemyDefend', 'battleEnemyWard', 'battleEnemyRoar', 'battleEnemyBroken', 'battleEnemyBalked']);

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
  let quiet = null; // when the win is sounded (ms), if it waits for a quiet
  const float = (who, text, tone, at = t + pause, heavy = false, size = 0) => items.push({ at, kind: 'float', who, text, tone, ...(heavy ? { heavy: true } : {}), ...(size ? { size } : {}) });
  const sound = (name, at = t, variant = 0) => items.push({ at, kind: 'sound', name, ...(variant ? { variant } : {}) });
  const flash = (who, at = t) => items.push({ at, kind: 'flash', who });
  const lunge = (who, at = t, more = null) => items.push({ at, kind: 'lunge', who, ...more });
  const burst = (who, style, at = t, size = 0) => items.push({ at, kind: 'burst', who, style, size });
  /** A blow that reached you: the jolt of it (`jolt`, else as its size), and the scene's edges. */
  const hurt = (damage, at = t, jolt = null) => { const size = sizeOf(damage); shake(jolt ?? 0.8 + 2.2 * size, at); items.push({ at, kind: 'hurt', strength: 0.35 + 0.65 * size }); };
  /** The strikes shown so far of the action's own (a flurry lands one after another), and how late the last of them is. */
  let blows = 0;
  let late = 0;
  const shake = (strength, at = t) => items.push({ at, kind: 'shake', strength });
  const fall = (who, at = t) => items.push({ at, kind: 'fall', who });
  /** "Their turn" / "Your turn" across the scene as the turn passes (battlePanel shows it). */
  const ribbon = (side, at) => items.push({ at, kind: 'ribbon', side });
  /** An enemy begins its act: a beat after whatever came before. */
  const beat = () => {
    if (!enemyPhase) ribbon('enemy', t + pause);
    t = enemyPhase ? t + FX.step : t + pause + FX.step / 2;
    enemyPhase = true;
  };

  for (const e of events) {
    switch (e.type) {
      case 'battleStrike': {
        const big = e.damage >= HEAVY;
        const size = sizeOf(e.damage);
        late = enemyPhase ? 0 : Math.min(blows, 5) * FX.flurry;
        blows += 1;
        const at = t + late;
        if (!late) lunge('player', at);
        flash(e.id, at);
        if (e.damage > 0) {
          float(e.id, `−${e.damage}`, 'damage', at + pause, big, size);
          burst(e.id, e.blocked > 0 ? 'shatter' : big ? 'heavy' : 'slash', at, size);
          if (big) shake(1.2 + 2 * size, at);
          if (LIGHTNING_CARDS.has(e.card)) { if (!late) sound('lightning', at); }
          else if (FIRE_CARDS.has(e.card)) sound('fire', at, big ? 1 : 0);
          else if (e.sum?.spell) sound('arcane', at, big ? 1 : 0);
          else sound(big ? 'heavy' : 'strike', at);
          if (e.blocked > 0) sound('shatter', at + 30);
        } else {
          float(e.id, e.blocked ? 'Blocked' : '0', 'block', at + pause);
          if (e.blocked) burst(e.id, 'parry', at);
          sound('guarded', at);
        }
        break;
      }
      case 'battleSplash': case 'battleThorns':
        flash(e.id);
        burst(e.id, 'slash');
        float(e.id, `−${e.damage}`, 'damage');
        if (e.type === 'battleSplash' && FIRE_CARDS.has(e.card)) sound('burn', t + 45);
        break;
      case 'battleStatus':
        float(e.id, `${STATUS[e.status] ?? e.status} ${e.total}`, 'status');
        sound(e.status === 'lulled' ? 'sleep' : e.status === 'burn' ? 'burn' : 'status');
        break;
      case 'battleBleed':
        if (e.player) { float('player', `−${e.damage}`, 'damage'); sound('bleed'); } else {
          if (!enemyPhase) beat();
          float(e.id, `−${e.damage}`, 'damage', t);
          sound('bleed');
        }
        break;
      case 'battleBlock': burst('player', 'brace', t, sizeOf(e.block)); float('player', `+${e.block} block`, 'block', t); sound('block'); break;
      case 'battleBuff': if (e.buff === 'ward') burst('player', 'brace', t, sizeOf(e.amount)); float('player', `${BUFF[e.buff]} +${e.amount}`, e.buff === 'ward' ? 'block' : 'status', t); sound(e.buff === 'ward' ? 'block' : 'energy'); break;
      case 'battlePain': if (e.damage > 0) { flash('player'); float('player', `−${e.damage}`, 'damage', t); sound('bleed'); } break;
      case 'battleMend': float('player', 'Bleeding stopped', 'heal', t); sound('heal'); break;
      case 'battleLater': float('player', 'Next turn', 'status', t); sound('status'); break;
      case 'battleBurst': {
        const big = e.damage >= HEAVY;
        flash(e.id);
        burst(e.id, big ? 'heavy' : 'slash', t, sizeOf(e.damage));
        if (big) shake(1.2 + 2 * sizeOf(e.damage));
        float(e.id, `−${e.damage}`, 'damage', t + pause, big, sizeOf(e.damage));
        if (e.status === 'burn') sound('fire', t, big ? 1 : 0);
        else sound(big ? 'heavy' : 'strike');
        break;
      }
      case 'battleResisted': float(e.id, e.status === 'staggered' ? 'Unshaken' : e.status === 'bleed' ? 'No blood' : e.status === 'burn' ? 'Won’t burn' : 'Won’t sleep', 'miss'); break;
      case 'battleRegrow':
        if (!enemyPhase) beat();
        float(e.id, `+${e.heal}`, 'heal', t);
        sound('heal');
        break;
      case 'battleBurn':
        if (!enemyPhase) beat();
        float(e.id, `−${e.damage}`, 'damage', t);
        sound('burn');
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
      case 'battleEnemyAttack': {
        beat();
        const isCounter = COUNTER_NAMES.has(e.name);
        const blow = e.enemy === 'stairWarden' && !isCounter ? WARDEN_BLOWS[e.name] ?? WARDEN_BLOWS.plain : null;
        if (e.id !== undefined) lunge(e.id, t, blow && { ms: blow.lead + 120, pace: blow.pace });
        if (blow) t += blow.lead;
        flash('player');
        // A vengeful elite's answer is named, so the blow back isn't a mystery.
        if (e.name === 'vengeance' && e.id !== undefined) float(e.id, `${AFFIX_WORD.vengeful}: hits back`, 'affix', t);
        if (e.damage > 0) {
          const big = e.damage >= HEAVY;
          float('player', `−${e.damage}`, 'damage', t, big, sizeOf(e.damage));
          burst('player', isCounter ? 'parry' : blow?.burst ?? (big ? 'heavy' : 'slash'), t, sizeOf(e.damage));
          hurt(e.damage, t, blow?.shake);
          sound(isCounter ? 'parry' : big ? 'heavyHurt' : 'hurt');
        } else {
          float('player', 'Blocked', 'block', t);
          burst('player', 'parry', t);
          sound(isCounter ? 'parry' : 'guarded');
          if (blow) shake(blow.shake * 0.6, t);
        }
        if (blow?.sound) sound(blow.sound);
        if (e.past && e.damage > 0) float('player', e.pastWard ? 'Past block and Ward' : 'Past your block', 'status', t + 120);
        if (e.bleed) float('player', `Bleed ${e.bleed}`, 'status', t + 120);
        break;
      }
      case 'battleEnemyMissed': beat(); if (e.id !== undefined) lunge(e.id, t); float('player', 'Miss', 'miss', t); sound('dodge'); break;
      case 'battleEnemyWait':
        beat();
        if (e.block) { burst(e.id, 'brace', t, sizeOf(e.block)); float(e.id, `+${e.block} block`, 'block', t); sound('block'); }
        if (e.rage) { float(e.id, `+${e.rage} attack`, 'status', t); sound('wardenTurns'); }
        break;
      // It turns to the last thing you did (data/enemies.js `watch`). It may, several times a turn: a word, and a small sound under your own.
      case 'battleEnemyAnswers':
        if (ANSWER_WORD[e.answer]) { float(e.id, ANSWER_WORD[e.answer], 'status', t + pause + 180); sound('wardenTurns', t + pause + 180); }
        break;
      case 'battleEnemyBroken':
        beat();
        flash(e.id, t);
        burst(e.id, 'shatter', t);
        shake(1, t);
        float(e.id, 'Ward broken!', 'break', t, true);
        sound('shatter');
        break;
      case 'battleEnemyPhase':
        if (e.enemy === 'stairWarden') {
          const at = (enemyPhase ? t : t + pause + late) + 60;
          items.push({ at, kind: 'phase', phase: e.phase });
          shake(3, at);
          sound('wardenReels', at);
          if (e.phase > 1) sound('shieldDown', at + 620);
          if (e.reels) float(e.id, 'Reels', 'status', at + 160);
          break;
        }
        float(e.id, 'Hurt: it stands harder', 'status', t + 160); sound('roar', t + 160); break;
      case 'battleEnemyDefend':
        beat(); burst(e.id, 'brace', t, sizeOf(e.block)); float(e.id, e.affix ? `${AFFIX_WORD[e.affix] ?? ''} +${e.block} block`.trim() : `+${e.block} block`, e.affix ? 'affix' : 'block', t); sound('block');
        if (e.staunched) float(e.id, 'Wounds close', 'status', t + 120);
        if (e.rage) { float(e.id, `+${e.rage} attack`, 'status', t + 240); sound('roar', t + 240); }
        break;
      case 'battleEnemyWard': beat(); burst(e.id, 'brace', t, sizeOf(e.block)); float(e.id, `Ward +${e.block}`, 'block', t); sound('block'); break;
      case 'battleEnemyRoar': beat(); float(e.id, e.affix ? `${AFFIX_WORD[e.affix] ?? ''} +${e.rage} attack`.trim() : `+${e.rage} attack`, e.affix ? 'affix' : 'status', t); sound('roar'); break;
      // The "Loud ×2" badge stays on the enemy after the first explanation.
      case 'battleNoise':
        if (e.hushed === undefined) float('player', 'Loud', 'status', t + 140);
        else if (firstHushedNoise(e)) float(e.hushed, `${AFFIX_WORD.hushed}: twice as loud`, 'affix', t + 140);
        break;
      // What the far country lays on you, and how it goes (systems/battle.js).
      case 'battleAfflicted': float('player', e.status === 'grip' ? 'Held!' : `${e.status === 'chill' ? 'Chill' : 'Spores'} ${e.total}`, 'status', t + 120); sound('status', t + 120); break;
      case 'battleShaken': float('player', e.status === 'chill' ? 'Chill burned off' : `Spores −${e.amount}`, 'heal', t + 80); break;
      case 'battleNumbed': float('player', 'A card fewer', 'miss', t + FX.step); break;
      case 'battleBloom': {
        const at = t + FX.step;
        flash('player', at); float('player', `Spores bloom −${e.damage}`, 'damage', at, true); burst('player', 'heavy', at, sizeOf(e.damage)); hurt(e.damage, at); sound('heavyHurt', at);
        break;
      }
      case 'battleGripBroken': float(e.id, 'Lets go', 'break', (enemyPhase ? t : t + pause) + 100); break;
      case 'battleDrained': float(e.id, `+${e.heal}`, 'heal', t + 120); sound('heal', t + 120); break;
      case 'battleEnemyThrown': flash(e.id, t + 100); burst(e.id, 'shatter', t + 100); shake(2, t + 100); float(e.id, 'Thrown!', 'break', t + 100, true); sound('shatter', t + 100); break;
      case 'battleEnemyBalked': beat(); float(e.id, 'Stopped', 'break', t, true); sound('guarded'); break;
      case 'battleEnemyRises': { const at = (enemyPhase ? t : t + pause) + 160; float(e.id, 'Gets up again', 'status', at, true); sound('roar', at); break; }
      case 'battleEmbers': {
        const at = (enemyPhase ? t : t + pause) + 140;
        burst(e.id, 'heavy', at); flash('player', at); shake(2, at);
        float('player', e.damage > 0 ? `−${e.damage}` : 'Blocked', e.damage > 0 ? 'damage' : 'block', at); sound(e.damage > 0 ? 'heavyHurt' : 'guarded', at);
        break;
      }
      case 'battleScorched': { const at = (enemyPhase ? t : t + pause) + 140; flash(e.id, at); float(e.id, `−${e.damage}`, 'damage', at); break; }
      case 'battleEnemyDown': {
        const at = (enemyPhase ? t : t + pause + late) + 60;
        // (The Stair-warden does not sink away: it kneels, and the stair opens. The win waits for that.)
        if (e.enemy === 'stairWarden') {
          items.push({ at, kind: 'end' });
          shake(3, at);
          for (const [name, after] of [['wardenReels', 0], ['wardenFall', 1150], ['sealCracked', 1950], ['sealCracked', 2280], ['sealCracked', 2610], ['stairOpens', 3300]]) sound(name, at + after);
          quiet = at + 4700;
          break;
        }
        fall(e.id, at);
        const def = ENEMY_TYPES[e.enemy];
        sound(def?.lord ? 'lordFall' : def?.keeper ? 'keeperFall' : 'down', at);
        break;
      }
      case 'battleArrived': sound('arrive', t + FX.step / 2); break;
      case 'battleTurn': sound('turn', t + FX.step / 2); ribbon('player', t + FX.step / 2); break;
      case 'battleWon': sound('win', quiet ?? (enemyPhase ? t : t + pause) + 220); break;
      case 'battleDefeated': sound('lose', t + 200); break;
      case 'battleFled': sound('flee', t + (enemyPhase ? FX.step / 2 : 0)); break;
      default: break;
    }
  }
  const span = (x) => (x.kind === 'float' ? FX.float : x.kind === 'fall' ? FX.fall : x.kind === 'burst' ? FX.burst : x.kind === 'lunge' ? x.ms ?? FX.lunge : x.kind === 'shake' ? FX.shake : x.kind === 'hurt' ? FX.hurt : FX.flash);
  const visual = items.filter((x) => x.kind !== 'sound');
  const duration = visual.length ? Math.max(...visual.map((x) => x.at + span(x))) : 0;
  return { items, pause, duration };
}

/** The turn ribbons of a timeline, in order: `[{ at, side }]` (`side`: 'enemy' or 'player'). */
export const ribbonsOf = (fx) => fx.items.filter((x) => x.kind === 'ribbon').map((x) => ({ at: x.at, side: x.side })).sort((a, b) => a.at - b.at);

/**
 * How plainly what the enemies will do next is shown, `now` ms in (0…1): not at all while this turn's blows are still
 * landing (the next turn's marks over them read as these blows' own), then in as your turn comes round.
 */
export function marksAt(fx, now) {
  const turns = ribbonsOf(fx);
  if (!turns.some((x) => x.side === 'enemy')) return 1;
  const yours = turns.find((x) => x.side === 'player');
  return yours ? Math.max(0, Math.min(1, (now - yours.at) / FX.flash)) : 0;
}

/** The sounds of a timeline, in order: `[{ at, name, variant? }]`. */
export const soundsOf = (fx) => fx.items.filter((x) => x.kind === 'sound').map((x) => ({ at: x.at, name: x.name, ...(x.variant ? { variant: x.variant } : {}) })).sort((a, b) => a.at - b.at);

const KEEPER_RISE_SOUNDS = Object.freeze({
  stoneKeeper: 'stoneKeeperRise',
  thornKeeper: 'thornKeeperRise',
  ironKeeper: 'ironKeeperRise',
});

/** Entrance sound cues when a fresh Country Lord or Seal Keeper fight opens (Stair-warden is sounded by bossStage). */
export function openingSounds(battle) {
  if (!battle || (battle.turn?.() ?? 0) > 1) return [];
  const foes = battle.enemies?.() ?? [];
  const fresh = foes.filter((e) => e.health > 0 && e.health === e.maxHealth);
  if (fresh.some((e) => ENEMY_TYPES[e.type]?.lord)) return [{ at: 120, name: 'lordRise' }];
  const keeper = fresh.find((e) => ENEMY_TYPES[e.type]?.keeper);
  if (keeper) return [{ at: 120, name: KEEPER_RISE_SOUNDS[keeper.type] ?? 'keeperRise' }];
  return [];
}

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
      if (now >= x.at && now < x.at + FX.float) floats.push({ who: x.who, text: x.text, tone: x.tone, p: (now - x.at) / FX.float, n, ...(x.heavy ? { heavy: true } : {}), ...(x.size ? { size: x.size } : {}) });
    } else if (x.kind === 'flash' && now >= x.at && now < x.at + FX.flash) flashes.push({ who: x.who, p: (now - x.at) / FX.flash });
  }
  return { floats, flashes };
}

/** Motion & impact visuals active at `now` ms: lunges, canvas impact bursts, stage shake, the reddened edges, and fallen enemy sinks. */
export function effectsAt(fx, now) {
  const lunges = [];
  const bursts = [];
  const falls = [];
  let shake = 0;
  let hurt = 0;
  for (const x of fx.items) {
    if (x.kind === 'lunge' && now >= x.at && now < x.at + (x.ms ?? FX.lunge)) {
      lunges.push({ who: x.who, p: (now - x.at) / (x.ms ?? FX.lunge), ...(x.pace ? { pace: x.pace } : {}) });
    } else if (x.kind === 'burst' && now >= x.at && now < x.at + FX.burst) {
      bursts.push({ who: x.who, style: x.style, p: (now - x.at) / FX.burst, size: x.size ?? 0 });
    } else if (x.kind === 'hurt' && now >= x.at && now < x.at + FX.hurt) {
      hurt = Math.max(hurt, x.strength * (1 - (now - x.at) / FX.hurt));
    } else if (x.kind === 'fall' && now >= x.at) {
      falls.push({ who: x.who, p: Math.min(1, (now - x.at) / FX.fall) });
    } else if (x.kind === 'shake' && now >= x.at && now < x.at + FX.shake) {
      const p = (now - x.at) / FX.shake;
      shake = Math.max(shake, x.strength * (1 - p));
    }
  }
  return { lunges, bursts, falls, shake, hurt };
}
