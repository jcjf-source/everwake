/**
 * Text for the world clock, the turn log, and action outcomes that are not
 * movement. Pure; unit tested, and mirrored by the browser check
 * (tools/browser/check-world.mjs).
 */
import { NODE_KINDS } from '../data/resources.js';
import { describeGathered } from './gatherText.js';
import { describeDiscovered, describeInteracted } from './poiText.js';
import { describeEnemyEvent } from './enemyText.js';
import { describeCombatEvent } from './combatText.js';
import { describeItemEvent } from './itemText.js';
import { describeExpeditionEvent } from './expeditionText.js';
import { describeNightEvent } from './campText.js';
import { describeBattleEvent } from './battleText.js';
import { describePouchEvent } from './pouchText.js';
import { describeCraftEvent } from './craftText.js';
import { describeSceneEvent } from './eventText.js';
import { describeRelicEvent } from './relicText.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * Clock display: "Morning · day 1 · turn 0". `clock` is the expedition's
 * day clock (G05, systems/night.js dayClockOf); the turn is the internal step.
 */
export function describeClock(clock, turn) {
  return `${cap(clock.part)} · day ${clock.day} · turn ${turn}`;
}

/** One game event (see game.js) as a short sentence. */
export function describeEvent(e) {
  if (e.type === 'dayPart') {
    switch (e.part) {
      case 'morning': return `Day ${e.day} dawns`;
      case 'afternoon': return 'The sun passes noon';
      case 'evening': return 'Evening draws in';
      case 'night': return 'Night falls';
    }
  }
  if (e.type === 'gathered') return describeGathered(e, NODE_KINDS[e.kind]);
  if (e.type === 'discovered') return describeDiscovered(e);
  if (e.type === 'interacted') return describeInteracted(e);
  const scene = describeSceneEvent(e);
  if (scene !== null) return scene;
  const relic = describeRelicEvent(e);
  if (relic !== null) return relic;
  const battle = describeBattleEvent(e);
  if (battle !== null) return battle;
  const pouch = describePouchEvent(e);
  if (pouch !== null) return pouch;
  const craft = describeCraftEvent(e);
  if (craft !== null) return craft;
  const night = describeNightEvent(e);
  if (night !== undefined) return night ?? '';
  const trip = describeExpeditionEvent(e);
  if (trip !== null) return trip;
  const item = describeItemEvent(e);
  if (item !== null) return item;
  const combat = describeCombatEvent(e);
  if (combat !== null) return combat;
  if (e.type.startsWith('enemy')) return describeEnemyEvent(e);
  return String(e.type);
}

/** Append this turn's events to a readout line (events with nothing to say, such as threat before G09, are left out). */
export function withEvents(text, events) {
  if (!events || events.length === 0) return text;
  return [text, ...events.map(describeEvent).filter(Boolean)].join(' · ');
}

/** A turn's events as one readout line (the first is usually the action's own). */
export const describeEvents = (events) => events.map(describeEvent).filter(Boolean).join(' · ');

export const WAITED = 'You wait a turn';
