/**
 * Text for the weather (systems/weather.js): the line under the Wake bar and
 * the readout when it changes. Pure; unit tested.
 */
import { WEATHER } from '../data/weather.js';

/** What each kind does, in a few words (none for weather that changes nothing). */
const EFFECT = Object.freeze({
  clear: '',
  drizzle: '',
  rain: 'shorter sight; your steps are harder to hear',
  fog: 'much shorter sight; far sites are hidden',
  storm: 'shorter sight; the wind covers your steps',
});

/** The weather line: `{ kind, name, effect, text }`, `text` "Rain · shorter sight; …" (just the name if it changes nothing). */
export function weatherLine(kind) {
  const def = WEATHER[kind] ?? WEATHER.clear;
  const effect = EFFECT[kind] ?? '';
  return { kind, name: def.name, effect, text: effect ? `${def.name} · ${effect}` : def.name };
}

/** How a change from one kind to another is told. */
const ARRIVES = Object.freeze({
  clear: 'The sky clears',
  drizzle: 'A fine drizzle starts',
  rain: 'Rain sets in',
  fog: 'Fog rolls in',
  storm: 'A storm breaks',
});

function changeText(from, to) {
  if (from === 'storm' && to === 'rain') return 'The storm passes; rain goes on';
  if (from === 'rain' && to === 'drizzle') return 'The rain eases to a drizzle';
  if (from === 'drizzle' && to === 'rain') return 'The drizzle thickens into rain';
  if (from === 'fog' && to === 'clear') return 'The fog lifts';
  return ARRIVES[to] ?? `The weather turns: ${to}`;
}

/** A weather event as a short sentence, or null for any other event. */
export function describeWeatherEvent(e) {
  if (e.type !== 'weatherChanged') return null;
  return changeText(e.from, e.to);
}
