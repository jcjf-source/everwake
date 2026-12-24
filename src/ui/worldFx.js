/**
 * What a turn out on the map sounds like, and whether it holds a moment
 * worth stopping for. Pure, like ui/battleFx.js for a fight: the rules have
 * already been applied when this runs, and nothing here changes the game.
 * main.js plays the sounds (audio/sfx.js) and shows the moment
 * (ui/momentCard.js).
 *
 * Sounds are `{ name, at, variant }` (`at` in ms from now, `variant` a small
 * whole number for the sounds that vary). A moment is `{ kind, kicker,
 * title, tone }`: the one thing about the turn that changes what the
 * expedition is from here on (a new tier, the Wake crossing into a band that
 * bites, a Wakestorm coming, the Hound, the pass), shown as a title over the
 * map for a few seconds. The readout still tells all of it in words; the
 * moment is the same news, given its weight. One moment is not a turn's: a
 * new world's goal (`GOAL_MOMENT`).
 */

import { battleCardDef } from '../data/battleCards.js';
import { GEAR_MOMENT_RARITIES } from './gearNews.js';
import { QUESTS } from '../systems/quests.js';
import { countryDef } from '../data/countries.js';
import { SEALED_LINE } from './huntText.js';
import { unsealedText } from './poiText.js';
import { KEEPERS } from '../data/expeditionTuning.js';
import { TROPHIES, CALM } from '../data/trophies.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { stingOf } from './lootOpening.js';
import { WILDSONGS } from '../data/wildsongs.js';
import { litCount } from '../systems/wonders.js';
import { songTitle } from './wildsongText.js';

const HARD_GROUND = new Set(['hills', 'rocky', 'mountains']);
const WET_GROUND = new Set(['shallowWater', 'deepWater']);

// Six small tunes in the score's D minor. Even on mute the three notes
// of a peal have names and a sequence in the field strip.
const SONGS = {
  emberwood: [0, 3, 5, 7], drownmoor: [4, 1, 3, 0], barrowdowns: [2, 0, 3, 1],
  ashlands: [0, 4, 3, 7, 8], palereach: [7, 5, 3, 5, 7], gloamwood: [3, 4, 5, 2, 7],
};
export const songSounds = (country, delay = 0) => SONGS[country].map((variant, i) => ({ name: 'wildNote', at: delay + i * 145, variant }));
export const pealSounds = (tune) => tune.map((variant, i) => ({ name: 'peal', at: i * 420, variant }));

/** The footfall for a step onto `terrain` (a terrain id, data/terrain.js). */
export function stepSound(terrain) {
  if (WET_GROUND.has(terrain)) return 'stepWet';
  return HARD_GROUND.has(terrain) ? 'stepHard' : 'stepSoft';
}

/** What a fight leaves to the map's sounds: the ones about the expedition, not the blow. */
const AFTER_A_FIGHT = new Set(['band', 'kept', 'relic', 'gear', 'hound', 'dread', 'houndDead', 'pass', 'lootRare', 'lootEpic', 'lootLegend']);

/**
 * The sounds of one turn.
 * @param {{ type: string } | null} action the action taken
 * @param {Array<{ type: string }>} events what it led to (the turn pipeline's events)
 * @param {{ terrain?: string | null, turn?: number, kept?: number, inBattle?: boolean }} [ctx]
 *   `terrain`: the ground stood on after it; `turn`: the clock's turn (which foot);
 *   `kept`: how many things it kept for good (systems/expedition.js keptOf);
 *   `inBattle`: it was an action in a fight, whose blows the battle scene sounds itself;
 *   `gear`: how many pieces of gear it brought (ui/gearNews.js), which have a sound of their own;
 *   `gearRarity`: the rarity of the best of them. A rare piece or better that came with no pick (a drop,
 *   a find) is told as an opened one is (ui/lootOpening.js stingOf); a pick has sounded its own already.
 *   `steps`: how many steps have been taken inside a cave (which foot, there); `inside`: the kind of place
 *   a step inside was taken in ('cave' or 'ruin': a ruin's paving sounds a hall, not a cavern).
 * @returns {Array<{ name: string, at: number, variant: number }>}
 */
export function worldSounds(action, events, { terrain = null, turn = 0, kept = 0, inBattle = false, gear = 0, gearRarity = null, steps = 0, inside = 'cave' } = {}) {
  const out = [];
  const add = (name, at = 0, variant = 0) => { if (!out.some((s) => s.name === name)) out.push({ name, at, variant }); };
  const fought = inBattle || events.some((e) => e.type === 'battleDefeated');
  if (action?.type === 'move') add(stepSound(terrain), 0, turn);
  // A step inside a cave (systems/interior.js) is on rock that gives it back. (`steps`: how many have been
  // taken, since a step inside is not a turn and the clock would give every one the same foot.)
  if (action?.type === 'interiorMove') add(inside === 'ruin' ? 'stepHall' : 'stepCave', 0, steps);
  for (const e of events) {
    switch (e.type) {
      case 'songHeard': if (e.first && !out.some((s) => s.name === 'wildNote')) out.push(...songSounds(e.country, 280).slice(0, 2)); break;
      case 'wonderBegan': out.push(...(e.tune ? pealSounds(e.tune) : songSounds(e.country))); break;
      case 'stoneRung': add('peal', 0, e.note); if (!e.right) add('sealCracked', 160, 2); break;
      case 'bellHauled': add('sealRattle'); if (e.slipped) add('stepWet', 180); if (e.damage) add('hurt', 120); break;
      case 'bellTolled': add('peal', 0, 0); add('stepWet', 150); break;
      case 'hindTurned': add('wildNote', 50, 7); break;
      case 'glassLit': add('wildNote', 0, e.count); break;
      case 'glassReset': add(e.broken ? 'sealCracked' : 'wildNote'); break;
      case 'capsChanged': add('wildNote', 50, litCount(e.caps)); break;
      case 'wonderAnswered':
        add('choir', 120);
        out.push(...songSounds(e.country, 250));
        if (e.choir) [0, 2, 3, 6, 7, 8].forEach((variant, i) => out.push({ name: 'wildNote', at: 1080 + i * 125, variant }));
        break;
      case 'songSung': out.push(...songSounds(e.country)); break;
      case 'gathered': add('gather'); break;
      case 'discovered': case 'leadRevealed': case 'bearingFound': add('sight', 140); break;
      case 'interacted': add('open'); break;
      case 'eventResolved': add('choose'); break;
      case 'rewardPicked': if (e.choice !== null && e.choice !== undefined) add('reward'); break;
      case 'cardFound': case 'cardSwapped': add('reward'); break;
      case 'relicFound': if (e.poi !== 'remains') add('relic'); break;
      case 'wakeBand': add('band', 200, e.index ?? 1); break;
      case 'tierEntered': case 'countryEntered': add('tier', 350); break;
      case 'lordSlain': add('pass', 300); break;
      case 'enemyDetected': add('noticed', 100); break;
      case 'wakeHurt': add('hurt', 60); break;
      case 'anomalyMire': if (e.damage > 0) add('hurt', 60); break;
      case 'heartfallCaught': add('hurt', 60); break;
      case 'heartLifted': add('hound', 200); break;
      case 'used': add('heal'); break;
      case 'campMade': add('camp'); break;
      case 'returned': add('home', 150); break;
      case 'probed': add('probe'); break;
      // The Hound has come (ui/houndBeat.js holds the news): the ground's low note, then its howl. Slain: the howl laid to rest.
      case 'houndCame': add('dread'); add('hound', 700); break;
      case 'houndSlain': add('houndDead', 300); break;
      case 'passOpened': add('pass', 300); break;
      case 'setOut': add('setOut'); break;
      // Coming out of a cave (going in is sounded in the dark of its crossing: ui/caveVeil.js).
      case 'interiorLeft': add('caveOut', 120); break;
      // Inside: a chamber opened (the heart's deeper), a nook searched or a light kindled in it.
      case 'chamberEntered': add('chamber', 0, e.heart ? 1 : 0); break;
      case 'nookFound':
        if (e.kind === 'light') add('kindle', 60);
        else add('nook', 80, Object.values(e.found ?? {}).some((n) => n > 0) ? 1 : 0);
        break;
      // A gate raised (systems/mechanisms.js): the chain, then the stone taking the weight. Something asleep, seen; a small scene stepped up to.
      case 'gateRaised': add('sealRattle'); add('chamber', 260, 1); break;
      case 'sleeperSeen': add('noticed', 80); break;
      case 'gateSeen': add('sight', 140); break;
      case 'nookOpened': add('nook', 60); break;
      // A fall on the road (the Wake's bite, a Wakestorm): a lost fight has sounded its own.
      case 'defeated': if (!fought) add('lose', 200); break;
      default:
    }
  }
  if (kept > 0 && !out.some((s) => s.name === 'choir')) add('kept', 260);
  if (gear > 0) add('gear', 40);
  const sting = gear > 0 && !events.some((e) => e.type === 'rewardPicked') ? stingOf(gearRarity) : null;
  if (sting) add(sting, 320);
  // A relic's own sound already has the reward's three notes in it; gear's stands in their place.
  let trimmed = out.some((s) => s.name === 'relic' || s.name === 'gear') ? out.filter((s) => s.name !== 'reward') : out;
  // A chamber's own sound has the stone giving in it: the site's "open" would say it twice.
  if (trimmed.some((s) => s.name === 'chamber')) trimmed = trimmed.filter((s) => s.name !== 'open');
  return inBattle ? trimmed.filter((s) => AFTER_A_FIGHT.has(s.name)).map((s) => ({ ...s, at: s.at + 500 })) : trimmed;
}

/** What crossing into each band is called on its title (the readout's line says what it does: ui/wakeText.js BAND_LINES). */
const BAND_MOMENTS = Object.freeze({
  restless: { kicker: 'The Wake', title: 'The land grows restless', tone: 'wake' },
  surging: { kicker: 'The Wake', title: 'The land surges', tone: 'wake' },
  breaking: { kicker: 'Every step now costs health', title: 'The Wake breaks', tone: 'danger' },
});

const turnsText = (n) => `${n} ${n === 1 ? 'turn' : 'turns'}`;

/** Each event's moment, or null. The first in MOMENT_ORDER that a turn holds is the one shown. */
function momentFor(e, { firstTier = false } = {}) {
  switch (e.type) {
    case 'songHeard': return e.first ? {
      kind: 'call', kicker: 'A Wildsong calls · open Songs to track it', title: e.name, tone: 'gold', line: WILDSONGS[e.country].sign,
    } : null;
    case 'wonderAnswered': return {
      kind: 'wonder', kicker: e.choir ? 'All six Wildsongs · a third voice' : e.gained ? 'A Wildsong kept for good' : 'A new Wakestorm shelter',
      title: e.gained ? songTitle(e.country, e.rank) : e.name, tone: 'gold',
      line: e.choir ? 'From every corner of the wilds, the other five sing back.' : WILDSONGS[e.country].answer,
    };
    case 'songSung': return {
      kind: 'song', kicker: e.recall ? 'The tracks come together' : 'A Wildsong rises', title: songTitle(e.country, e.rank), tone: 'gold',
    };
    // An island of the Drowned Reach taken (systems/fleet.js settleShore): its story closes over the map.
    case 'islandSecured': return { kind: 'island', kicker: 'Dock secure', title: e.name, tone: 'gold', line: e.line };
    case 'landingLost': return { kind: 'island', kicker: 'Landing lost', title: e.name, tone: 'danger', line: e.line };
    case 'passOpened': return { kind: 'pass', kicker: 'The way through the wall', title: 'The pass is open', tone: 'gold' };
    // A keeper of the stair's seals has fallen (systems/keepers.js).
    case 'sealBroken': {
      const who = e.of - e.won === 1 ? 'The last keeper deals' : 'The remaining keepers deal';
      const bonus = e.won < e.of ? `${who} ${e.won * KEEPERS.ragePerSeal} extra damage per hit.` : '';
      const line = [unsealedText(e.opened).trim(), bonus].filter(Boolean).join(' ');
      return { kind: 'seal', kicker: `${e.won} of ${e.of} · ${e.won >= e.needed ? 'the stair can be gone down' : `${e.needed} open the stair`}`, title: 'A seal of the stair is broken', tone: 'gold', ...(line ? { line } : {}) };
    }
    case 'questDone': return { kind: 'quest', kicker: `Quest done · +${e.insight} insight`, title: QUESTS[e.quest]?.title ?? e.quest, tone: 'gold' };
    case 'wakestormWarned': return { kind: 'wakestorm', kicker: `It strikes in ${turnsText(e.left)}`, title: 'A Wakestorm is coming', tone: 'danger' };
    case 'wakestormStruck': return e.shelter
      ? { kind: 'wakestorm', kicker: 'It passes over you', title: 'The Wakestorm breaks', tone: 'wake' }
      : { kind: 'wakestorm', kicker: `Caught in the open · −${e.damage} health`, title: 'The Wakestorm breaks', tone: 'danger' };
    case 'heartLifted': return { kind: 'heart', kicker: 'The field wakes behind you · run', title: `You carry the ${e.name}`, tone: 'danger' };
    case 'heartKept': return e.gained ? { kind: 'heart', kicker: 'A Heart, kept for good', title: `The ${e.name}${e.rank >= 2 ? ' II' : ''}`, tone: 'gold' } : null;
    // (The Hound's coming is not a title that passes: it is held over the map until it is put away, ui/houndBeat.js.)
    case 'houndSlain': return { kind: 'hound', kicker: 'The land falls back a step', title: 'The Hound is dead', tone: 'gold', line: 'Nothing hunts you now.' };
    case 'tierEntered': return {
      kind: 'tier', kicker: firstTier ? 'Farther than you have ever been' : 'You cross into', title: `The ${e.name}`, tone: firstTier ? 'gold' : 'plain',
    };
    // A country crossed into (systems/lords.js): its name, and what it is like the first time.
    case 'countryEntered': {
      const c = countryDef(e.country);
      // (Sealed ground says so, the first time and every time: SEALED_LINE.)
      const line = [e.first ? c.line : '', e.sealed ? SEALED_LINE : ''].filter(Boolean).join(' ');
      return { kind: 'country', kicker: e.first ? c.kicker : 'You come back into', title: c.name, tone: e.first ? 'gold' : 'plain', ...(line ? { line } : {}) };
    }
    // A lord has fallen (systems/lords.js). Its trophy has been held up and taken by now (ui/spoils.js): this is what its country gains.
    case 'lordSlain': {
      const c = countryDef(e.country);
      return { kind: 'lord', kicker: `${ENEMY_TYPES[e.enemy].name} has fallen`, title: c ? `${c.name} grows calm` : TROPHIES[e.enemy].name, tone: 'gold', line: `Steps here stir the land ${CALM}% less from now on.` };
    }
    case 'attuned': return { kind: 'waystone', kicker: 'Later expeditions can set out from here', title: `${e.name} attuned`, tone: 'gold' };
    case 'techniqueMastered': {
      const name = battleCardDef(e.technique)?.name ?? e.technique;
      return { kind: 'mastery', kicker: 'Mastered for good', title: name, tone: 'gold' };
    }
    case 'techniqueProven': {
      const name = battleCardDef(e.technique)?.name ?? e.technique;
      return { kind: 'mastery', kicker: 'Proven', title: name, line: `Master at the Insight stone${e.cost ? ` for ${e.cost} insight` : ''}.`, tone: 'gold' };
    }
    case 'masteryRanked': {
      const name = battleCardDef(e.technique)?.name ?? e.technique;
      const kicker = e.rank >= 3 ? 'Second nature · Rank III' : 'Starts honed · Rank II';
      return { kind: 'mastery', kicker, title: name, tone: 'gold' };
    }
    case 'wakeBand': return BAND_MOMENTS[e.band] ? { kind: 'band', ...BAND_MOMENTS[e.band] } : null;
    case 'setOut': return { kind: 'setOut', kicker: e.from ? 'From the waystone' : 'From the sanctuary', title: `Expedition ${e.number}`, tone: 'plain' };
    default: return null;
  }
}

/** The title for gear a turn brought (ui/gearNews.js gearGained, rarest first): a rare piece or better only, or null. Its `rarity` colours it (css/loot.css). */
export function gearMoment(gear = []) {
  const best = gear.find((g) => GEAR_MOMENT_RARITIES.includes(g.rarity));
  if (!best) return null;
  return { kind: 'gear', kicker: `${best.rarity[0].toUpperCase()}${best.rarity.slice(1)} gear · in your pack`, title: best.name, tone: 'gold', rarity: best.rarity };
}

/** Which kind of moment wins when a turn holds several (first wins). */
export const MOMENT_ORDER = Object.freeze(['pass', 'island', 'lord', 'seal', 'heart', 'wakestorm', 'hound', 'wonder', 'mastery', 'quest', 'gear', 'call', 'country', 'tier', 'waystone', 'band', 'song', 'setOut', 'goal']);

/**
 * What a new world's wanderer is there to do. It is told once, when the world is made and before
 * the first step (main.js `beginNewWorld`): as a title over the map and as the readout's
 * line. Later expeditions in the same world are not told it again, nor is a saved game
 * that is continued. It has no kicker (css/main.css hides an empty one).
 */
export const GOAL = 'Find the way down';
export const GOAL_MOMENT = Object.freeze({ kind: 'goal', kicker: '', title: GOAL, tone: 'gold' });

/**
 * The moment of a turn, or null (most turns have none).
 * @param {Array<{ type: string }>} events
 * @param {{ firstTier?: boolean, gear?: Array<{ name: string, rarity: string }> }} [ctx] `firstTier`: no expedition before this one reached the tier entered;
 *   `gear`: the gear the turn brought (ui/gearNews.js gearGained)
 * @returns {{ kind: string, kicker: string, title: string, tone: 'plain' | 'gold' | 'wake' | 'danger' } | null}
 */
export function momentOf(events, ctx = {}) {
  let best = gearMoment(ctx.gear);
  for (const e of events) {
    const m = momentFor(e, ctx);
    if (m && (!best || MOMENT_ORDER.indexOf(m.kind) < MOMENT_ORDER.indexOf(best.kind))) best = m;
  }
  return best;
}
