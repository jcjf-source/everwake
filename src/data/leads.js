/**
 * Leads (W12; design: docs/EXPLORATION_REWORK.md §9.1). Gameplay data
 * only: what each lead is, where its site lies and what it holds. Placing
 * a lead, revealing and searching its site are systems/leads.js.
 *
 * A lead is a note, a reading or a rumour that points at a place. An
 * event's `lead` effect gives one: its hidden site is placed in the
 * lead's `tier`, LEAD.distance hexes from where the lead was found, and a
 * search circle of LEAD.radius around a point near it is marked on the
 * map. The site is revealed when the player comes within LEAD.reveal of
 * it, and searching it opens its `event` (data/events/lead.js: never drawn
 * for a site, only reached here). Leads are kept through death.
 *
 * A lead has an `id`, a `name` (the site's, once found), a `clue` (the
 * line the journal and the sanctuary show), its `tier` and its `event`.
 */

export const LEAD = Object.freeze({
  /** Radius of the search circle marked on the map. */
  radius: 3,
  /** How far from the spot it was found a lead's site lies: [min, max] hexes. */
  distance: Object.freeze([6, 16]),
  /** The site shows when the player is this close. */
  reveal: 1,
});

export const LEADS = Object.freeze([
  {
    id: 'tornPage',
    name: 'The torn page',
    clue: 'Wren Hale’s last page was torn out and carried off. A scrap of it is caught on a thorn, pointing the way.',
    tier: 'mid',
    event: 'leadTornPage',
  },
  {
    id: 'companyCache',
    name: 'The company cache',
    clue: 'The ledger marks a cache “under the second cairn past the dead water”.',
    tier: 'deep',
    event: 'leadCompanyCache',
  },
  {
    id: 'captainsWreck',
    name: 'The captain’s wreck',
    clue: 'The manifest says the company took to barges for the last stretch. One of them will have gone aground.',
    tier: 'deep',
    event: 'leadCaptainsWreck',
  },
  {
    id: 'wrensLastCamp',
    name: 'Wren Hale’s last camp',
    clue: 'The captain wrote that Hale went on alone, towards the centre. He would have made one more camp.',
    tier: 'deep',
    event: 'leadWrensLastCamp',
  },
].map((d) => Object.freeze(d)));

export const LEAD_IDS = Object.freeze(LEADS.map((d) => d.id));
const BY_ID = Object.freeze(Object.fromEntries(LEADS.map((d) => [d.id, d])));

/** The lead `id`, or null. */
export const leadDef = (id) => (typeof id === 'string' && Object.hasOwn(BY_ID, id) ? BY_ID[id] : null);
