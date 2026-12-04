/**
 * Text for the weather (systems/weather.js): the line under the Wake bar and
 * the readout when it changes. Pure; unit tested.
 */
import { WEATHER } from '../data/weather.js';

/** What each kind does, in a few words (none for weather that changes nothing). */
const EFFECT = Object.freeze({
  clear: '',
  drizzle: '',
  rain: 'shorter sight; quieter steps and campfires',
  fog: 'much shorter sight; far sites hidden; Hound slowed',
  storm: 'shorter sight; quiet steps; anomalies charged',
});

/** Format an upcoming weather shift: "rain in ~5 turns". */
export function forecastText(forecast) {
  if (!forecast) return '';
  const name = (WEATHER[forecast.kind]?.name ?? forecast.kind).toLowerCase();
  const n = forecast.inTurns;
  return `${name} in ~${n} ${n === 1 ? 'turn' : 'turns'}`;
}

/** The weather line: `{ kind, name, effect, text }`, optionally appending an incoming forecast. */
export function weatherLine(kind, forecast = null) {
  const def = WEATHER[kind] ?? WEATHER.clear;
  const effect = EFFECT[kind] ?? '';
  const next = forecast ? forecastText(forecast) : '';
  const parts = [def.name];
  if (effect) parts.push(effect);
  if (next) parts.push(next);
  return { kind, name: def.name, effect, text: parts.join(' · ') };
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
