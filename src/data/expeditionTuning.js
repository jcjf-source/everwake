/**
 * Expedition tuning: the Wake (W06, docs/EXPLORATION_REWORK.md §5), distance
 * tiers, the battle pouch and blueprints. Every tuning number lives here so
 * playtest passes change them in one place. The Wake values are the design
 * drafts; W14 tunes them with the expedition simulation (`npm run sim`).
 */

/**
 * The Wake (W06): the one clock of an expedition. It only rises while you
 * are out and is 0 again when you extract (systems/wake.js).
 */
export const WAKE = Object.freeze({
  /** Travel: +1 Wake per this much move-cost onto ground never walked… */
  newGroundCost: 4,
  /** …and per this much onto walked ground (tracked in units of a Wake, systems/wake.js WAKE_UNITS, so short hops count). */
  walkedCost: 8,
  /** Searching, opening or reading a site (the interact that opens its scene or its finds). */
  site: 3,
  /** A battle won, and a battle fled. */
  battleWon: 2,
  battleFled: 4,
  /** A Gather (none with Scavenger, data/upgrades.js). */
  gather: 1,
  /**
   * What the player can do about it (systems/wake.js settleWake): each beast the Wake brought (a transient
   * enemy, never the Hound) slain in a fight won takes this much off, the fight's own Wake counted first…
   */
  slainSettle: 4,
  /** …and leaving a site be (its first choice, forgoing what it holds) this much, its opening counted first. */
  leaveSettle: 6,
  /** Neither takes it below this share of the expedition's peak: the land settles, but it remembers. */
  settleFloor: 2 / 3,
  /** Past Breaking, travel costs 1 health per this much move-cost… */
  hurtCost: 4,
  /** …and 1 more per this much Wake above Breaking (systems/wake.js hurtRate). */
  hurtStep: 10,
});

/**
 * The Hound (W10; docs/EXPLORATION_REWORK.md §5.3): once per expedition,
 * when the Wake reaches `at` (the Still Hourglass's catch brings it earlier,
 * data/relics.js `houndAt`), a Hound is placed at the edge of the player's
 * sight. Killing it gives a relic and sets the Wake back to `setBack`.
 */
export const HOUND = Object.freeze({ at: 100, setBack: 85 });

/**
 * Mastery (systems/deck.js): `most` techniques mastered at once (second-nature
 * ones, rank III, take no place). Each starts with 0 to `maxCopies` cards.
 * `discipline`: the points in a build tag
 * that hold its discipline (each mastered technique counts 1 towards each
 * of its tags, rank III 2); `disciplines`: the battle rule each one adds
 * (systems/battleFlow.js battleRulesOf; data/relics.js BATTLE_RULE_DEFAULTS).
 */
export const MASTERY = Object.freeze({
  most: 8,
  maxCopies: 3,
  returnLimit: 2, // distinct unmastered techniques a safe return can bring on the next trip
  proofInsight: 10, // a guard's alternative to proving a technique again
  // What it costs, in insight at the sanctuary, to master a technique proven against a guard (systems/deck.js
  // `masterProven`), by its rarity: the rarer it is, the more of what you came home with it takes.
  cost: Object.freeze({ common: 20, uncommon: 35, rare: 60, epic: 100, legendary: 140 }),
  discipline: 3,
  disciplines: Object.freeze({
    bleed: Object.freeze({ bleedPlus: 1 }), // the Bleed you deal is 1 deeper
    burn: Object.freeze({ burnPlus: 2 }), // the Burn you deal is 2 deeper
    expose: Object.freeze({ exposePlus: 1 }), // Exposed adds 1 more
    guard: Object.freeze({ blockPlus: 1 }), // every block card blocks 1 more
    flurry: Object.freeze({ firstQuick: 1 }), // the first card of each fight doesn't count towards the turn's two
    spell: Object.freeze({ startFocus: 2 }), // 2 more Focus from the start
    control: Object.freeze({ startWard: 3 }), // 3 Ward from the start
    followUp: Object.freeze({ followUpDraw: 1 }), // first follow-up each turn draws a card
  }),
});

/**
 * Guardians (docs/THE_CENTRE.md §4.1; data/enemies.js `guardian`): the one
 * fight that opens a pass. Each Wake band above Quiet gives a guardian
 * `attackPerBand` more attack, so how much to gather before going up is a
 * choice. `reward`: the plainest rarity the technique offered for beating
 * one can be. `clearing`: no enemy lives within this many hexes of a pass,
 * and no other site within `siteClearing`. `waystoneWithin`: a waystone
 * stands within this many hexes of a pass, at least `waystoneFrom` from it
 * (one is added if the tiers' own put none there), so the fight can be
 * come to fresh on a later expedition.
 */
export const GUARDIAN = Object.freeze({ attackPerBand: 2, reward: 'epic', clearing: 6, siteClearing: 4, waystoneWithin: 8, waystoneFrom: 3 });

/**
 * The keepers of the stair's seals (data/enemies.js `keeper`): three lesser
 * wardens, each holding a fallen keep (a great ruin), that stand between a
 * wanderer and the Stair-warden. The stair can't be gone down until
 * `needed` of them have fallen (or all there are, in a world with fewer:
 * systems/keepers.js). A keeper that falls stays fallen, so the seals are
 * broken for good, one expedition at a time.
 *  - `from`: no keeper's keep stands nearer the sanctuary than this (the Mid
 *    Wilds on), and they are kept `spacing` hexes apart where the land
 *    allows, so the three are three journeys;
 *  - `reward`: the plainest rarity the technique offered for beating one can be;
 *  - `gear`: the piece one leaves, rolled as a champion's is (data/elites.js);
 *  - `ragePerSeal`: starting Rage for each seal already broken when a keeper is challenged;
 *  - `gates`: what the two keeps after the first stand behind, one each, whichever suits the land
 *    (world/keepMoats.js); only its tool crosses it (data/research.js TOOL_TERRAIN);
 *  - `wardenHurt`: with every keeper fallen the Stair-warden comes to its
 *    fight short of this share of its health: the third seal is not needed,
 *    and is worth having.
 */
export const KEEPERS = Object.freeze({
  needed: 2, from: 35, spacing: 30, reward: 'epic', wardenHurt: 0.2, ragePerSeal: 1,
  gates: Object.freeze(['deepWater', 'mountains']),
  gear: Object.freeze({ tier: 'deep', atLeast: 2, grade: 'link' }),
});

/**
 * Sealed ground (systems/keepers.js `sealedCountries`): while the keepers
 * stand, their seals hold the land beyond the first keep. Not shut: harder.
 * One keep stands in each Mid Wilds country (world/enemyPlacement.js
 * `keeperSites`), and the seed picks which is first and which keeper holds
 * each. The first keep's country is open from the start. The other two
 * are sealed until `mid` seals are broken, and the Deep Frontier until
 * `deep`.
 *  - A beast whose home lies in sealed ground hits `damage` harder. It
 *    starts each fight with `block` and takes up `block` again after each
 *    of its turns, as a warded elite does (data/elites.js), but it is not
 *    made an elite by it.
 *  - Not changed: a keeper, a country's lord, the Stair-warden and the
 *    Hound.
 */
export const SEALED = Object.freeze({ mid: 1, deep: 2, damage: 2, block: 4 });

/**
 * The Wakestorm (systems/wakestorm.js): once an expedition the land lets out
 * its breath. It comes when the Wake reaches `at` (Surging), or, `early` in
 * 100 expeditions, at a Wake between `earlyFrom` and `earlyTo` (Restless).
 * Then `warn` world turns of warning (battle turns don't count), and it
 * strikes: out in the open you lose `harm` of your maximum health (rounded
 * up), and it can kill; on sanctuary ground or at a found site of a kind in
 * `shelters` you are safe. The beasts the Wake brought die in it, and the
 * Wake falls by `settle`.
 */
export const WAKESTORM = Object.freeze({
  at: 75, early: 30, earlyFrom: 55, earlyTo: 74, warn: 12, shake: 5, harm: 0.6, settle: 25,
  shelters: Object.freeze(['cave', 'ruins', 'waystone']),
});

/**
 * Waystones and the hold (W09; docs/EXPLORATION_REWORK.md §8). Draft values,
 * for W14 to tune. Activating a waystone starts a hold: a battle on its hex
 * that lasts `turns` battle turns, with `wavesByBand[band]` waves of
 * `waveSize` enemies (Quiet and Stirring 1, Restless and Surging 2,
 * Breaking 3; it was one more a band, Breaking 5, and the enemies pile up,
 * so a hold past Restless was all but lost: `node tools/sim/holds.mjs`);
 * the first wave is there at the start and the rest arrive spread over the hold. Lived
 * through, the waystone opens and returns you to the sanctuary with
 * everything you carry. An expedition set out from an attuned waystone
 * starts at Wake `setOutWake`. Activating adds no Wake of its own.
 * Waystones are placed `perTier` to each distance tier (1, 4 and 6: the road from the sanctuary to the pass
 * runs the whole breadth of the land, and waystones are how its far end is come to fresh), at least
 * `innerFrom` hexes from the sanctuary and `spacing` apart.
 */
export const HOLD = Object.freeze({
  turns: 6,
  wavesByBand: Object.freeze([1, 1, 2, 2, 3]),
  waveSize: 1,
  setOutWake: 10,
  perTier: Object.freeze({ inner: 1, mid: 4, deep: 6 }),
  innerFrom: 8,
  spacing: 10,
  /** The enemies a wave is drawn from, by the waystone's distance tier. */
  foes: Object.freeze({ inner: Object.freeze(['wolf', 'boar', 'adder', 'crows']), mid: Object.freeze(['wolf', 'boar', 'skeleton', 'crows', 'bear']), deep: Object.freeze(['skeleton', 'wolf', 'boar', 'bear']) }),
});

/**
 * Insight out in the wild (playtest, 2026-12-12: expeditions either turned
 * back early or went far and fell).
 *  - `boostByBand`: what insight is worth by the Wake band it is earned in,
 *    as percent on top (Quiet none … Breaking +150%): the longer you stay
 *    out, the more a find pays. Counted when the thing is found
 *    (systems/expedition.js recordTurn), so going home never takes it back,
 *    and it starts from nothing again with the next expedition's Wake;
 *  - `secureRate`: the share of the insight not yet safe that touching an
 *    attuned waystone makes safe from a fall (systems/waystones.js
 *    secureInsight). 1: all of it. A fall leaves every point that is not
 *    safe with your remains; a return banks everything either way.
 */
export const INSIGHT_RULES = Object.freeze({
  boostByBand: Object.freeze([0, 25, 50, 100, 150]),
  secureRate: 1,
});

/**
 * Spoils (systems/sites.js): what a fight won pays.
 *  - `techniqueEvery`, by distance tier: a lone plain beast pays supplies (a
 *    pick from the `satchel` pool); every this-many-th such win pays a
 *    technique pick instead. Further out it is sooner, and in the Deep
 *    Frontier every one of them does: a beast there is worth the fight. Guards, elites, fights a site's scene started and fights
 *    with more than one enemy always pay a technique;
 *  - `rarityStep`: how many distance tiers further out a technique pick
 *    reads as, by Wake band (0 below Restless): rarer techniques for
 *    pushing on, and from Restless the one not yet known may be of the
 *    next tier (never a legendary short of the Deep Frontier);
 *  - `pity`: after this many technique picks running with nothing rare or
 *    better in them, the next holds one.
 */
export const SPOILS = Object.freeze({ techniqueEvery: Object.freeze({ inner: 3, mid: 2, deep: 1 }), rarityStep: Object.freeze({ restless: 1, surging: 2 }), pity: 3 });

/**
 * Going deeper (systems/sites.js): ruins and caves have more than one room.
 * After a room is done the way on is offered: up to `choices` rooms to pick
 * between, each `wake` more Wake, until the site's rooms (data/pois.js
 * `rooms`, by distance tier) are done. From room `richFrom` on, a room's
 * finds are a tier richer.
 */
export const DELVE = Object.freeze({ choices: 3, wake: 3, richFrom: 2 });

/**
 * The camp (systems/camp.js): once an expedition, a fire. It costs `wake`
 * Wake at once, and its rest heals `heal`.
 */
export const CAMP = Object.freeze({ wake: 5, heal: 8 });

/**
 * The land turns over between expeditions (systems/landShift.js): each
 * spent site has `chance` in 100 of being changed when the next expedition
 * sets out (a new scene, as if never searched). Sites opened `familiar`
 * times teach the player to read that kind from afar (ui/poiText.js).
 */
export const SHIFT = Object.freeze({ chance: 25, familiar: 2 });

/**
 * Travel events (W07, §5.6): a short scene on the way. Checked every
 * `newGroundEvery` move-cost walked onto new ground (every `walkedEvery` on
 * walked ground; tracked as a fraction, so short hops count), none on
 * sanctuary ground. Each check has a `chance` in 100, +1 per `wakePerPoint`
 * Wake (systems/travelEvents.js): 8 in 100 in the Quiet, 16 at Wake 50,
 * 24 at Wake 100. A third fewer than before (12 + 1 per 5), with sites
 * standing closer (POI layout 7): a walk is the way between choices, not
 * a string of interruptions.
 */
export const TRAVEL_EVENTS = Object.freeze({
  newGroundEvery: 6,
  walkedEvery: 12,
  chance: 8,
  wakePerPoint: 6,
});

/**
 * The Wake bands (W06, §5.2), lowest first; `from` is the first Wake in the
 * band. What each does to the wild is in systems/bands.js.
 */
export const WAKE_BANDS = Object.freeze([
  Object.freeze({ id: 'quiet', name: 'Quiet', from: 0 }),
  Object.freeze({ id: 'stirring', name: 'Stirring', from: 25 }),
  Object.freeze({ id: 'restless', name: 'Restless', from: 50 }),
  Object.freeze({ id: 'surging', name: 'Surging', from: 75 }),
  Object.freeze({ id: 'breaking', name: 'Breaking', from: 100 }),
]);

/** What the bands do (systems/bands.js; built on G09's threat table). */
export const BAND_EFFECTS = Object.freeze({
  /** Stirring+: enemies notice you from this many hexes further (capped at sight). */
  detectBonus: 1,
  /** Restless+: extra spawns beyond sight after each site, and how many. */
  spawnsPerSite: 1,
  /** Restless+: wolves come in pairs, boars charge this many hexes further. */
  boarChargeBonus: 1,
  /** How much more damage every enemy deals at Restless, and from Surging on (instead of Restless's, not on top): the push to turn for home. */
  damage: Object.freeze({ restless: 1, surging: 3 }),
  /** Extra spawns appear this many hexes beyond your sight, at most (at least 1 beyond). */
  spawnBeyondSight: 4,
  /** Hexes sampled for each extra spawn (none placed if every one is unsuitable). */
  spawnTries: 12,
  /** Restless+: a skeleton keeps watch beside any ruin within this many hexes of its home. */
  skeletonRoamRange: 10,
  /** Breaking: `items` from site scenes and finds are multiplied by this. */
  breakingRewards: 2,
});

/**
 * Distance tiers (G10): by hex distance from the
 * sanctuary, innermost first. `from`: the first distance in the tier.
 * `health` / `damage`: what an enemy whose home is in the tier adds to its
 * type's health and attack. The sanctuary stands by the south-west wall
 * (world/world.js sanctuaryAnchor), so a tier is a band across the land,
 * not a ring round its middle: the Mid Wilds begin 35 hexes out and the
 * Deep Frontier 80, which keeps each tier about the share of the map it had
 * when the sanctuary stood in the middle (an eighth, a third, and the rest;
 * the far wall is some 157 hexes off).
 */
export const TIERS = Object.freeze([
  Object.freeze({ id: 'inner', name: 'Inner Wilds', from: 0, health: 0, damage: 0 }),
  Object.freeze({ id: 'mid', name: 'Mid Wilds', from: 35, health: 8, damage: 1 }),
  Object.freeze({ id: 'deep', name: 'Deep Frontier', from: 80, health: 22, damage: 4 }),
]);

/**
 * The world's size (larger-world pass): the map is a hexagon of `radius`
 * hexes round (0,0). The sanctuary stands by its south-west wall and the
 * pass in its north-east one, some 157 hexes apart. At the draft Wake rates
 * (about 0.46 Wake per new hex, half that on walked ground), the first
 * walk across costs about 70 Wake one way, so the far side is for
 * waystones and for ground already walked. The
 * outermost `rimMin`–`rimMax` rings are the world's natural edge (sea, or
 * cliffs where the land is high; world/world.js), so the void is never in reach.
 */
export const WORLD = Object.freeze({ radius: 85, rimMin: 3, rimMax: 6 });

/**
 * The battle pouch (G11): how many charged
 * cards it holds (cards, not charges; G14's Bandolier adds to it), and the
 * cards a `?debug=pouch` new game starts with (a testing aid beside the
 * real sources, G12 loot and G13 crafting; at most `capacity` of them are
 * taken). G15: capacity 2 (was 3), so charges are scarce and Bandolier matters.
 */
export const POUCH = Object.freeze({
  capacity: 2,
  debugCards: Object.freeze(['fireFlask', 'whirlwind', 'herbalSurge', 'piercingThrust', 'smokeBomb']),
});

/**
 * Blueprints (G12, standing decision 19 in docs/TECHNICAL.md): the
 * charged cards a new game knows how to make, and the chance that reading a
 * shrine teaches one you don't know yet (seeded per shrine). G15: kept as drafted.
 */
export const BLUEPRINTS = Object.freeze({
  start: Object.freeze(['herbalSurge', 'piercingThrust']),
  shrineChance: 1 / 3,
});
