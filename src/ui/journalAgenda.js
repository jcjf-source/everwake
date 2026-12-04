/**
 * The journal's agenda: the places known and not yet done with, nearest
 * first, each with the way to it from where the player stands ("Mountain
 * cleft (cave) · 12 hexes to the south-west"). The journal's list below it
 * is the past; this is what is left to go and see. Pure.
 */
import { hexDistance } from '../world/hex.js';
import { wayTo } from './bearings.js';
import { poiName } from './poiText.js';

/** How many places the agenda shows; the rest are counted. */
export const AGENDA_LIMIT = 5;

/**
 * @param {Array<object | null>} states each known place as it is now (systems/pois.js poiState), or null
 * @param {{ q: number, r: number }} position where the player stands
 * @param {number} [limit]
 * @returns {{ rows: Array<{ at: { q: number, r: number }, name: string, where: string, distance: number, note: string }>, more: number }}
 *   `note`: "guarded" when something holds it; `more`: how many further places are not shown.
 */
export function agendaOf(states, position, limit = AGENDA_LIMIT) {
  const rows = states
    // Done with: nothing left to take from it, or a waystone already attuned.
    .filter((s) => s && s.left > 0 && !s.attuned)
    .map((s) => ({
      at: { q: s.at.q, r: s.at.r },
      name: poiName(s.poi.type, s.poi.name),
      where: wayTo(position, s.at),
      distance: hexDistance(position, s.at),
      note: [s.guard || s.held ? 'guarded' : '', s.stirred ? 'stirred' : ''].filter(Boolean).join(' · '),
    }))
    .sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name));
  return { rows: rows.slice(0, limit), more: Math.max(0, rows.length - limit) };
}

/** The agenda's heading: "Still to search" and how many there are. */
export const agendaHeading = ({ rows, more }) => `Still to search · ${rows.length + more}`;

/** The line under a full agenda: "and 3 more, farther off", or ''. */
export const agendaMore = ({ more }) => (more > 0 ? `and ${more} more, farther off` : '');
