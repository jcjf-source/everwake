/**
 * Research and tools (W13; design: docs/EXPLORATION_REWORK.md §10). Data
 * only: the rules are in systems/research.js (the Workshop) and
 * systems/tools.js (what the tools do in the field).
 *
 * **Tools** are kept for good once researched (`game.progress.research`,
 * kept through death). Each opens terrain or event options:
 *  - rope:    "climb" options in events;
 *  - lantern: "in the dark" options (deep cave rooms);
 *  - mask:    Mirefog no longer hurts (systems/anomalies.js), and enemies notice you from RESEARCH.maskHush closer (systems/bands.js);
 *  - raft:    deep water can be crossed (TOOL_TERRAIN);
 *  - picks:   mountains can be crossed, slowly (TOOL_TERRAIN).
 * Events name a tool with `requires: { tool: id }` (data/events.js checks
 * the id against TOOL_IDS).
 *
 * **Projects** each have one or more `levels`, done in order. A level needs:
 *  - `items`: taken from the pack when it is done (materials and samples);
 *  - `lore`: at least this many lore fragments read (kept, not spent);
 *  - `research`: projects already done (kept);
 *  - `knownRelics`: at least this many relics known in this world (kept).
 * What a project gives: its `tool`, or an `effect` per level:
 *  - `ward`:       Wake from travel −RESEARCH.wardPerLevel % per level (systems/wake.js);
 *  - `relicSlots`: one more relic slot per level (systems/relics.js).
 * A project marked `building` gives the `yields` of its level (not of
 * those below it too) once on each qualifying return to the sanctuary
 * (systems/expedition.js).
 *
 * **Studies** are not listed here: any relic carried whose catch isn't known
 * can be studied (it becomes known, and stays carried), and any anomaly
 * sample in the pack can be studied (the sample is used up and its kind is
 * studied, as at a field's heart). systems/research.js lists them.
 *
 * Draft values, for W14 to tune.
 */

/** The tools, in display order. */
export const TOOLS = Object.freeze({
  rope: Object.freeze({ id: 'rope', name: 'Climbing rope', short: 'Rope', about: 'Climb down, climb up: cliffs, shafts and towers.' }),
  lantern: Object.freeze({ id: 'lantern', name: 'Lantern', short: 'Lantern', about: 'A shuttered flame for places the daylight never reaches.' }),
  mask: Object.freeze({ id: 'mask', name: 'Filter mask', short: 'Filter mask', about: 'Mirefog no longer eats at you, and enemies notice you from 1 hex closer.' }),
  raft: Object.freeze({ id: 'raft', name: 'Raft', short: 'Raft', about: 'Cross deep water.' }),
  picks: Object.freeze({ id: 'picks', name: 'Climbing picks', short: 'Picks', about: 'Cross mountains, slowly.' }),
});

export const TOOL_IDS = Object.freeze(Object.keys(TOOLS));

/** The tool with `id`, or null. */
export const toolDef = (id) => (typeof id === 'string' && Object.hasOwn(TOOLS, id) ? TOOLS[id] : null);

/**
 * Terrain a tool opens, and what it costs to enter with it (a route
 * weight and a share of the Wake, as any terrain's moveCost; data/terrain.js).
 */
export const TOOL_TERRAIN = Object.freeze({
  deepWater: Object.freeze({ tool: 'raft', moveCost: 3 }),
  mountains: Object.freeze({ tool: 'picks', moveCost: 4 }),
});

/** Research tuning. */
export const RESEARCH = Object.freeze({
  /** Ward Charm: the Wake from travel goes down by this many percent per level. */
  wardPerLevel: 15,
  /** Still flask: opening a site adds this much less Wake per level. */
  stillPerLevel: 2,
  /** Filter mask: enemies notice you from this many hexes closer. */
  maskHush: 1,
});

/** A bearing on the nearest anomaly field of a kind (systems/fieldBearings.js): its price in insight, and the search circle's radius. */
export const BEARING = Object.freeze({ cost: 10, radius: 5 });

/**
 * Gated sites (design §6.4, §10.2; world/poiPlacement.js placeGated): places
 * set out in deep water or among mountains, at least `fromHome` hexes from
 * any ground reachable without tools, so only the Raft or the Picks gets
 * the player beside them. Per tier: none in the Inner Wilds (everything
 * there is reachable with no tools). `types`: the place each gate holds.
 * Their rewards are one tier richer (systems/sites.js).
 */
export const GATED = Object.freeze({
  perTier: Object.freeze({ inner: 0, mid: 2, deep: 3 }), // larger world: was 0/1/2
  fromHome: 2,
  types: Object.freeze({ deepWater: 'shrine', mountains: 'cave' }),
});

const level = (needs) => Object.freeze({
  items: Object.freeze({ ...(needs.items ?? {}) }),
  lore: needs.lore ?? 0,
  research: Object.freeze([...(needs.research ?? [])]),
  knownRelics: needs.knownRelics ?? 0,
});

const defs = [
  {
    id: 'rope', name: 'Climbing rope', tool: 'rope',
    about: 'Twisted from good wood fibre, the way the company’s notes describe.',
    levels: [level({ items: { wood: 6 }, lore: 1 })],
  },
  {
    id: 'lantern', name: 'Lantern', tool: 'lantern',
    about: 'A shell of stone round a flame that burns like the hollow light.',
    levels: [level({ items: { stone: 4, hollowLightSample: 1 } })],
  },
  {
    id: 'mask', name: 'Filter mask', tool: 'mask',
    about: 'Herbs packed round a breath of the fog, so the fog doesn’t know you.',
    levels: [level({ items: { herbs: 6, mirefogSample: 1 } })],
  },
  {
    id: 'raft', name: 'Raft', tool: 'raft',
    about: 'Lashed logs, and a drift sample in the keel to find the current.',
    levels: [level({ items: { wood: 6, driftSample: 1 } })],
  },
  {
    id: 'picks', name: 'Climbing picks', tool: 'picks',
    about: 'Stone-headed picks and the rope to go with them.',
    levels: [level({ items: { stone: 8 }, research: ['rope'], lore: 2 })],
  },
  {
    id: 'wardCharm', name: 'Ward charm', effect: 'ward',
    about: 'A charm cut to the shrines’ pattern: the land stirs less as you pass.',
    levels: [level({ items: { wood: 6, stone: 4 } }), level({ items: { stone: 8, herbs: 4 }, lore: 3 })],
  },
  {
    id: 'relicCase', name: 'Relic case', effect: 'relicSlots',
    about: 'A case lined to keep relics from each other: one more relic slot.',
    levels: [level({ knownRelics: 2 }), level({ knownRelics: 4 })],
  },
  {
    id: 'stillFlask', name: 'Still flask', effect: 'stillSite',
    about: 'A sealed flask of water that never ripples: searching a site stirs the land less.',
    levels: [level({ items: { stone: 4, stillwaterSample: 1 } })],
  },
  {
    id: 'herbGarden', name: 'Herb garden', effect: 'herbGarden', building: true,
    about: 'The roots you bring back take hold in the shelter of the stones.',
    levels: [level({ items: { wood: 4, herbs: 2 } }), level({ items: { wood: 8, herbs: 6 } })],
    yields: [{ herbs: 3 }, { herbs: 5, healingPotion: 1 }],
  },
  {
    id: 'stoneYard', name: 'Stone yard', effect: 'stoneYard', building: true,
    about: 'The masons sort the spoils of a hard fight into timber and stone.',
    levels: [level({ items: { stone: 5, wood: 3 } }), level({ items: { stone: 10, wood: 8 } })],
    yields: [{ stone: 2, wood: 1 }, { stone: 4, wood: 3 }],
  },
  {
    id: 'scribeDesk', name: 'Scribe’s desk', effect: 'scribeDesk', building: true,
    about: 'By the hearth, a scribe pieces your field notes into a record of the land.',
    levels: [level({ items: { wood: 6, stone: 3 }, lore: 2 }), level({ items: { wood: 10, stone: 6 }, lore: 4 })],
    yields: [{ insight: 8 }, { insight: 14 }],
  },
];
for (const d of defs) {
  Object.freeze(d.levels);
  if (d.yields) for (const y of [...d.yields, d.yields]) Object.freeze(y);
  Object.freeze(d);
}

/** The projects keyed by id, in Workshop order. */
export const PROJECTS = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

export const PROJECT_IDS = Object.freeze(defs.map((d) => d.id));

/** The project with `id`, or null. */
export const projectDef = (id) => (typeof id === 'string' && Object.hasOwn(PROJECTS, id) ? PROJECTS[id] : null);

/** The project that gives tool `id`. */
export const projectForTool = (id) => defs.find((d) => d.tool === id) ?? null;

/** Anomaly samples (data/items.js, kind 'sample'): the item for each kind (data/anomalies.js). */
export const SAMPLES = Object.freeze({
  stillwater: 'stillwaterSample',
  drift: 'driftSample',
  hollowLight: 'hollowLightSample',
  mirefog: 'mirefogSample',
});

/** The anomaly kind a sample item is of, or null. */
export const sampleKindOf = (item) => Object.keys(SAMPLES).find((k) => SAMPLES[k] === item) ?? null;
