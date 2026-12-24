/**
 * Text for the expedition line, the turn log, and action outcomes that are
 * not movement. Pure; unit tested, and mirrored by the browser check
 * (tools/browser/check-world.mjs).
 */
import { describeHuntEvent } from './huntText.js';
import { NODE_KINDS } from '../data/resources.js';
import { DROWNED_REACH } from '../data/zones.js';
import { describeGathered } from './gatherText.js';
import { describeDiscovered, describeInteracted, describePassOpened, describeSealBroken, describeGuardianFailing } from './poiText.js';
import { describeEnemyEvent } from './enemyText.js';
import { describeCombatEvent } from './combatText.js';
import { describeItemEvent } from './itemText.js';
import { describeExpeditionEvent } from './expeditionText.js';
import { describeWakeEvent } from './wakeText.js';
import { describeBattleEvent } from './battleText.js';
import { describePouchEvent } from './pouchText.js';
import { describeCraftEvent } from './craftText.js';
import { describeSceneEvent } from './eventText.js';
import { describeScriptEvent } from './scriptText.js';
import { describeCarried } from './saveText.js';
import { describeRelicEvent } from './relicText.js';
import { describeAnomalyEvent } from './anomalyText.js';
import { describeLeadEvent } from './leadText.js';
import { describeWeatherEvent } from './weatherText.js';
import { describeWakestormEvent } from './wakestormText.js';
import { describeInteriorEvent } from './interiorText.js';
import { describeCollapseEvent } from './collapseText.js';
import { describeMechanismEvent } from './mechanismText.js';
import { describeSongEvent } from './wildsongText.js';

/**
 * The expedition line: "Expedition 2 · turn 14" (W06: no days or day parts;
 * the Wake bar is the expedition's clock). Between expeditions: "At the sanctuary · turn 47".
 * `country`: the one the wanderer stands in, told first ("The Drownmoor · Expedition 2 · turn 14"): where you are is what the panel shows.
 */
export function describeClock(expedition, turn, country = null) {
  return expedition.status === 'active' ? `${country ? `${country} · ` : ''}Expedition ${expedition.number} · turn ${turn}` : `At the sanctuary · turn ${turn}`;
}

/**
 * What the turn display in the middle of the screen says as the player moves (ui/hud.js showTurnBanner):
 * the turn, and under it how many turns this walk has taken so far ("+6 turns"), once it is more than one.
 */
export function turnBannerText(turn, passed) {
  return { turn: String(turn), passed: passed > 1 ? `+${passed} turns` : '' };
}

/** One game event (see game.js) as a short sentence. */
export function describeEvent(e) {
  if (e.type === 'zoneEntered') return e.zone === DROWNED_REACH.id
    ? 'The Shattered Coast · Lantern Isle is safe to explore.'
    : 'Back at the pass. The cliff stair stays open.';
  const song = describeSongEvent(e);
  if (song !== null) return song;
  const wake = describeWakeEvent(e);
  if (wake !== null) return wake;
  if (e.type === 'gathered') return describeGathered(e, NODE_KINDS[e.kind]);
  if (e.type === 'discovered') return describeDiscovered(e);
  if (e.type === 'interacted') return describeInteracted(e);
  if (e.type === 'passOpened') return describePassOpened(e);
  if (e.type === 'saveCarried') return describeCarried(e); // an older save carried over (systems/saveCarry.js)
  if (e.type === 'sealBroken') return describeSealBroken(e);
  const hunt = describeHuntEvent(e); // a country entered, a lord slain (systems/lords.js)
  if (hunt !== null) return hunt;
  if (e.type === 'islandSecured') return `${e.name} secured. ${e.line}`; // (the Drowned Reach: systems/fleet.js)
  if (e.type === 'landingLost') return `Landing lost at ${e.name}. ${e.line}`;
  if (e.type === 'guardianFailing') return describeGuardianFailing(e);
  if (e.type === 'guardChallenged') return describeEnemyEvent(e);
  const fall = describeCollapseEvent(e); // a place coming down (systems/collapse.js)
  if (fall !== null) return fall;
  const works = describeMechanismEvent(e); // gates, a winch, a sleeper (systems/mechanisms.js)
  if (works !== null) return works;
  const cave = describeInteriorEvent(e); // inside a cave (systems/interior.js)
  if (cave !== null) return cave;
  const scene = describeSceneEvent(e);
  if (scene !== null) return scene;
  const script = describeScriptEvent(e); // the wardens' marks, the camp, the land turning over
  if (script !== null) return script;
  const relic = describeRelicEvent(e);
  if (relic !== null) return relic;
  const anomaly = describeAnomalyEvent(e); // W11
  if (anomaly !== null) return anomaly;
  const lead = describeLeadEvent(e); // W12
  if (lead !== null) return lead;
  const wakestorm = describeWakestormEvent(e);
  if (wakestorm !== null) return wakestorm;
  const weather = describeWeatherEvent(e);
  if (weather !== null) return weather;
  const battle = describeBattleEvent(e);
  if (battle !== null) return battle;
  const pouch = describePouchEvent(e);
  if (pouch !== null) return pouch;
  const craft = describeCraftEvent(e);
  if (craft !== null) return craft;
  const trip = describeExpeditionEvent(e);
  if (trip !== null) return trip;
  const item = describeItemEvent(e);
  if (item !== null) return item;
  const combat = describeCombatEvent(e);
  if (combat !== null) return combat;
  if (e.type.startsWith('enemy')) return describeEnemyEvent(e);
  return String(e.type);
}

/** Append this turn's events to a readout line (events with nothing to say are left out). */
export function withEvents(text, events) {
  if (!events || events.length === 0) return text;
  return [text, ...events.map(describeEvent).filter(Boolean)].join(' · ');
}

/** A turn's events as one readout line (the first is usually the action's own). */
export const describeEvents = (events) => events.map(describeEvent).filter(Boolean).join(' · ');

export const WAITED = 'You wait a turn';
