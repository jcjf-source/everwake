/**
 * Battle rules. A pure, seeded, saveable battle: nothing here touches the
 * world, the turn pipeline or the DOM (systems/battleFlow.js connects it).
 *
 * **No positions.** A battle is you against a line of enemies. Nobody
 * moves and nothing is out of reach: every card can strike any enemy.
 *
 * **A turn.** You start each turn with BATTLE_ENERGY energy and draw
 * BATTLE_HAND cards from the battle deck (the gear's cards and the
 * techniques picked up this expedition, systems/deck.js, and the pouch's
 * charged cards: see below). In any order you take one **bar action** and
 * play up to CARD_LIMIT cards from the hand, as your energy pays for
 * them, then end the turn. Every living enemy then carries out the intent
 * it showed, shows a new one, and your next turn begins: unplayed cards
 * are discarded (Retain cards stay, and the one End turn was told to
 * keep), and an empty draw pile reshuffles the discard (seeded).
 *  - **The bar** (data/battleCards.js BAR) is always there, so a bad hand
 *    is never a dead end: Attack (a plain strike, +0, on any enemy) or
 *    Guard (block: BAR.guard.block and the rules' `guardPlus`, with what
 *    they do to block cards). One bar action a turn (`barUsed`: one of
 *    these two, or the skill below), free. A
 *    bar action is not a card: it isn't counted, and a Twin Fang passes it
 *    by. It does strike or block like one: Attack sets up a Follow-up, is
 *    countered and meets an enemy's trait; Guard provokes.
 *  - **Glow** (`player.glow`, 0 to GLOW_MAX; data/battleCards.js) is the
 *    lantern's light. A fight starts with GLOW_START and it carries over
 *    turns. Attack gives 1 and Guard gives 1; End turn gives 1 if any
 *    energy is left, before the enemies act. The first time each round an
 *    enemy's blow reaches your health (a counter's on your own turn
 *    included) it takes 1 and the lantern is `dimmed` until your next turn,
 *    so no later blow that round takes more; that holds with no Glow left
 *    to lose. Bleed and a card's own price in health don't dim it. Every
 *    change is a `battleGlow { change, total, why }` event (`why`: 'attack',
 *    'guard', 'energy', 'hit', or 'skill' with the `card`).
 *  - **The skill** (action `skill`) is the third bar action: the weapon's
 *    own card (data/items.js `skill: { card, glow }`), played for that much
 *    Glow and no energy (`noSkill` bare-handed, `noGlow` short of it). It is
 *    the turn's bar action and gives no Glow. It resolves as its card (its
 *    events carry the card's id, and `bar: 'skill'`), strikes and blocks as
 *    one, isn't counted, and like the Attack a Twin Fang passes it by.
 *  - **Two cards.** A hand card counts towards CARD_LIMIT (`cardLimit`
 *    once it is reached) unless it is `quick`, or one of the fight's first
 *    `rules.firstQuick` cards that would have counted. Pouch cards and Use
 *    item never count.
 *  - Use item (1 energy): a consumable from the battle's pack (heals; potions, not food: battlePackFor);
 *  - End turn. It may name unplayed cards to keep for the next turn
 *    (`keep: [index]`, KEEP at most, not Retain cards, which stay
 *    anyway): each takes the place of one card drawn;
 *  - Flee: ends the turn; the enemies carry out what they show, and then
 *    you are away (a blow that takes your last health is a defeat). A
 *    fleeing card (Smoke Bomb) gets you away at once.
 *
 * **Damage.** A blow deals `max(1, attack + bonus − defense)`; the
 * defender's **block** then soaks it up, point for point. Your block
 * lasts until your next turn; an enemy's until the enemies next act. A
 * **dodge** (Dodge) makes the next attack against you this turn miss
 * altogether. A piercing blow ignores defense and block. An attack with
 * several hits is that many blows, so armor counts against each and block
 * against the lot.
 *
 * **Statuses.**
 *  - **Bleed n**: its bearer takes n damage at the start of its turn
 *    (past block and defense), then it drops by 1. Enemies can make you bleed.
 *  - **Exposed n** (enemies): each card (or Attack) that strikes it deals
 *    EXPOSED_BONUS more, on its first hit only, for n of your turns,
 *    counting this one. (Once a card, not once a hit: a card that strikes
 *    five times is not five times as good on an Exposed enemy.)
 *  - **Staggered n** (enemies): its blows deal STAGGER_PENALTY less, for
 *    its next n turns.
 *  - **Burn n** (enemies): it takes n at the start of its turn, then the
 *    burn loses a third (rounded up): a hard start that dies away.
 *  - **Asleep** (enemies; `lulled`): it does nothing on its next turn (or
 *    turns), whatever it showed, and its pattern waits for it. A sleeping
 *    enemy shows that it is asleep, and a counter it held is dropped. The
 *    Hound can't be lulled.
 *  - **Might n** / **Focus n** (you): your strikes / your spells deal n
 *    more, for the rest of the fight. Might is your own strength, like your
 *    weapon's attack: it counts on every hit, before armor (which counts on
 *    every hit too).
 *  - **Ward n** (you): soaks damage like block, after it, and is not lost
 *    between turns.
 *
 *
 * **What the far country lays on you** (data/enemies.js `chill`, `spores`,
 * `grip`). Each is answered by one of the three bar actions, so it bends
 * the turn's first choice:
 *  - **Chill n** (you, CHILL_MOST at most): as your turn begins you draw 1
 *    card fewer, then it drops by 1. Any Glow you spend (the Skill, a
 *    kindled card) burns all of it off;
 *  - **Spores n** (you): at SPORES_FULL as your turn begins they bloom for
 *    SPORES_HARM damage, past block, and that many are gone. They don't
 *    fade. Guard brushes SPORES_BRUSHED of them off;
 *  - **Held** (an enemy's `grip`, the strength of its hold): while any
 *    enemy holds you, you begin each turn with HELD_ENERGY less energy and
 *    can't flee (a fleeing card still slips it). Each point of health the
 *    holder loses loosens its grip by 1; at 0, asleep or fallen, it lets go.
 * An enemy that breaks itself on your block (`breaks`) is **thrown**: it
 * shows THROWN, off balance, does nothing on its next turn, and its pattern
 * waits. So does one that **reels** (REELING): a `staged` enemy
 * (data/enemies.js) whose health has fallen into a new phase. What it showed
 * is off, its block is gone, and harm past the threshold is lost
 * (`floorOf`), so none of its phases can be skipped. What health an enemy has lost since your turn began (`hurt`) is
 * what a `balk` step is judged by; its bleeding and burning count.
 *
 * **Spells** (`attack.spell`) deal their own power plus your Focus, not
 * your weapon's attack. Every fight starts with the player's own Focus
 * (PLAYER_BASE.focus and their background, systems/combat.js playerStats)
 * plus what gear and relics add (`startFocus`), as strikes start from
 * their attack; armor doesn't turn them (block does) and a
 * countering enemy doesn't answer them. Most are **loud**: each adds to
 * the fight's `noise`, which the land hears when the fight is over
 * (systems/battleFlow.js adds it to the Wake).
 *
 * **Intents** follow each type's `pattern` (data/enemies.js), step by step,
 * round and round, by the count of intents it has carried out (`turns`):
 * attack (perhaps several hits, a charge, a bleeding bite), wait (the
 * warning before a heavy blow), guard, ward (block for every enemy) and
 * roar (more attack for the rest of the fight). Two intents are in force
 * *while they are shown*, during your turn, and so ask for a different
 * turn from you:
 *  - **counter** (a stance): each card or Attack of yours that strikes it
 *    and leaves it standing brings a blow straight back (its attack less
 *    the step's `less`), against your block and dodge as they stand, so
 *    the order you play in matters. Bleed and splash don't set it off. A
 *    counter can be the blow that defeats you, on your own turn;
 *  - **wait** with `open` (off balance): blows on it deal that much more.
 * An attack shown as struck from **behind its ward** (`behind`) only comes
 * if the enemy still holds some block when its turn comes: break the
 * block it raised (strike through it, or Sunder it) and the blow is lost
 * (`battleEnemyBroken`); a piercing blow goes past the block and leaves it
 * standing. A type with `phases` changes its pattern as its health falls
 * (`battleEnemyPhase` when it does; data/enemies.js patternOf); what it
 * already shows is still carried out. A type with `hurtGuard`
 * guards instead, below half health, on a seeded 1-in-3 roll. An intent
 * is carried out as shown. Each enemy brings its own `attack`,
 * `maxHealth` and `charge` (the Wake's bands and distance tiers raise
 * them: systems/bands.js); without them, its type's.
 *
 * **What answers you** (a `watch` step, data/enemies.js): it shows one of
 * three answers, and which one is judged again after everything you do
 * (`turnTo`): the last thing you did that reached it (a blow, a status, a
 * splash) is `strike`, the last that gave you block, Ward or a dodge is
 * `guard` (a card that does both is a strike), and until either, `still`.
 * Its `intent` is always the answer it would carry out now, with `answer`
 * (which) and `answers` (all three), so every preview of the turn's end is
 * right as you play; `battleEnemyAnswers` says when it changes, and
 * `previewAnswers` what each would come to.
 * A step with an `aspect` gives its enemy a keeper's trait while it is
 * shown (data/enemies.js ASPECTS, `traitNow`), and lighter numbers
 * (`crack`) if that seal is among the enemy's `cracked`.
 *
 * **Payoffs scale.** A card's `ifBleeding` / `ifBurning` is more attack for
 * each point of the enemy's Bleed / Burn, and `ifExposed` for each turn of
 * Exposed it has left, so stacking a status pays.
 *
 * **Follow-up** (`followUp`): a card played after you have already struck
 * this turn (`player.struck`, the cards and the bar's Attack that struck)
 * gets its follow-up too: more attack on its own strike, cards, energy or
 * block.
 *
 * **Cards** (data/battleCards.js) cost energy. A honed card (`honed`, the
 * ids honed this expedition) plays as its better form. An Exhaust card
 * is gone for the rest of the battle once played. Each pouch card
 * (`player.pouch: [{ id, charges }]`) is its own *instance*, `charged[i]`
 * for pouch card i, played from the side-belt (action `pouch`), never
 * drawn: the piles hold gear cards and techniques only, by id. Playing an
 * instance spends a charge; at 0 it is spent (`battleCardSpent`).
 * `charged()` is what the pouch gets back.
 *
 * **Rules** (`rules`, data/relics.js BATTLE_RULE_DEFAULTS) are what the
 * relics slotted change: more energy or cards, a first strike that lands
 * twice, block that stays, and their catches; and what the gear worn adds.
 *
 * **Riders, links and legendaries** (step 4; data/gearAffixes.js, each a
 * number rule, 0 when not worn):
 *  - the Attack: past block (damage above 0) it adds Bleed `attackBleed`
 *    to an enemy that wasn't bleeding and Burn `attackBurn`; it Exposes an
 *    enemy that held block before the blow for `attackExpose` turns (not
 *    boosting this blow); these go through `afflict` after any counter, so
 *    `bleedPlus` and `burnPlus` count. `attackReach`: it can't be countered.
 *    `attackStagger`: n more on its first hit, after armour, on a Staggered
 *    enemy. `spellAttack` (the Emberblade): it is a spell of that power;
 *  - Guard: `guardFirst` more block if you hold none, Ward `guardWard`,
 *    `guardGlow` more Glow; `glowStart`: more Glow to start the fight;
 *    `skillKillGlow`: a Skill that fells an enemy gives back that much Glow;
 *    `guardSpend` (Lamplit): Guard spends SPEND_GLOW Glow, if you have it,
 *    for that much more block; `attackSpend` (Flaring): the Attack spends
 *    SPEND_GLOW Glow, if you have it, to deal that much more; `skillWard`
 *    (Sigiled): the Skill also gives that much Ward; `guardCharge` (Rooted):
 *    Guard gives that much more block while an enemy shows a charge or a
 *    blow of HEAVY_BLOW or more; `skillCheap` (Trimmed): the Skill costs that
 *    much less Glow (never under 1); `skillEdge` (Bright): the Skill deals that
 *    much more on its first hit, if it strikes and isn't a spell;
 *    `skillDraw` (Echoing): the Skill draws that many;
 *    `secondEdge` (embers): the turn's second hand card that strikes, not a
 *    spell, deals that much more on its first hit; `guardSpare` (the vigil):
 *    after Guard the next card doesn't count towards the turn's two (it
 *    still costs);
 *  - links: Guard, Attack and the Skill set `player.free`, `edge` and
 *    `brace` (with `guardFree`, `attackEdge`, `skillBrace`; and `wick`,
 *    `skillWick`: the next striking card that isn't a spell deals that much
 *    more for each Glow you hold as it plays, up to WICK_MOST; and `parry`,
 *    `guardParry`: the next answer to a blow this turn, a counter or a
 *    vengeance, misses as a dodge makes it), cleared as a
 *    turn begins. Each is used by the next hand card that isn't quick and
 *    can use it: `free`, any (it costs `guardFree` less and doesn't count); `edge`,
 *    one that strikes and isn't a spell (`attackEdge` more on its first
 *    hit, after armour); `brace`, one that blocks (`skillBrace` more block).
 *    Never a pouch card or the Skill. `secondGlow`: the turn's second hand
 *    card gives that much Glow if it cost 2 energy or more;
 *  - `bothHands`: Attack and Guard may both be used in a turn, but neither
 *    gives Glow (from any rule), and the Skill still takes the whole bar;
 *    `steadyGlow`: a blow doesn't take Glow; `cardsMore`: that many more
 *    cards count in a turn; `keepMore`: End turn may keep that many more,
 *    and they don't take the place of a card drawn.
 *
 * **The terms of a fight inside** (data/battleModifiers.js; no relic or
 * gear gives them): `heldBack`, only the foremost standing enemy acts:
 * each one behind it shows "held back" (a wait named `heldBack`), does
 * nothing, and its pattern waits; `loudMore`, each loud card adds that
 * many times its noise again.
 *
 * **Kindled cards** (`kindled: { glow, …overrides }`, data/battleCards.js):
 * a hand card played with that much Glow spends it and plays with the
 * overrides (`battleGlow`, `why: 'kindle'`), unless the action says
 * `kindle: false`. Short of the Glow it plays as written.
 *
 * **Outcome:** `won` (every enemy down; loot from enemyPlacement.rollLoot
 * for each, by its home), `fled`, or `defeated` (you at 0). After that
 * every action is refused (`over`).
 *
 * **A hold** (W09, a waystone; `hold: { turns, reserve }`): enemies in
 * `reserve` arrive later, each on its `arrive` turn (`battleArrived`); when
 * no enemy is left standing the next group comes at the end of the turn.
 * The hold is `won` when you have lived through `turns` turns
 * (`battleHeld`), or when every enemy, the reserve included, is down.
 *
 * **Previews** (`preview`) run the real action on a copy of the battle
 * (its save form, restored), so what is shown is what is dealt; the battle
 * itself is never touched, and since every shuffle and roll is hashed from
 * the saved state, nothing random is used up.
 *
 * Bad arguments to `createBattle` throw (they are bugs); refused actions
 * return `{ ok: false, reason }` and change nothing. `serialize` /
 * `restoreBattle` are versioned; restore never throws or half-applies.
 */
import { createRng, hashInts } from '../core/rng.js';
import { ANSWERS, ASPECT_IDS, ENEMY_TYPES, PREY, ownNumbers, patternOf, phaseOf, stepProblem, traitNow } from '../data/enemies.js';
import { AFFIXES, affixesProblem, rankedHealth } from '../data/elites.js';
import { GUARD } from '../data/guards.js';
import { PACK } from '../data/encounters.js';
import { SEALED } from '../data/expeditionTuning.js';
import { ITEMS, itemDef, SLOTS, attackVerbOf, skillOf } from '../data/items.js';
import { BATTLE_CARDS, BAR, GLOW_START, GLOW_MAX, battleCardDef, cardAs, canHone, isChargedCard, isTechnique, kindledAs, needsTarget } from '../data/battleCards.js';
import { CHARGE_BONUS, damageOf, playerStats } from './combat.js';
import { rollLoot } from '../world/enemyPlacement.js';
import { MAX_TIER_HEALTH } from '../world/tiers.js';
import { BATTLE_RULE_DEFAULTS, MAX_EXTRA_CHARGE } from '../data/relics.js';

/** Cards drawn each turn. */
export const BATTLE_HAND = 4;
/** The most hand cards played in a turn (quick cards, pouch cards and items aren't counted). */
export const CARD_LIMIT = 2;
/** The most unplayed cards End turn may keep for the next turn. */
export const KEEP = 1;
/** Energy each turn. */
export const BATTLE_ENERGY = 3;
/** The most cards a hand holds (a draw past it is skipped). */
export const MAX_HAND = 10;
/** Energy to use an item. */
export const USE_COST = 1;
/** What a card that strikes an Exposed enemy adds (to its first hit). */
export const EXPOSED_BONUS = 2;
/** What a Staggered enemy's blow loses. */
export const STAGGER_PENALTY = 2;
/** The Glow that Lamplit's Guard and Flaring's Attack spend (`guardSpend`, `attackSpend`), if you have it. */
export const SPEND_GLOW = 2;
/** The most Glow the wick's card counts (`skillWick`). */
export const WICK_MOST = 4;
/** The blow, before block, that Rooted's Guard stands against as it does a charge (`guardCharge`). */
export const HEAVY_BLOW = 7;
/**
 * 6 (no arena): no tiles or positions.
 * 7 (energy and statuses): energy, the exhausted pile, honed cards, statuses, pattern intents, the wider rules.
 * 8 (stances): the counter intent, open waits, cards that strike with your block.
 * 9 (spells): Burn and sleep, Might, Focus and Ward, effects held for next turn, noise.
 * 10 (elites): an enemy's affix.
 * 11 (champions): an enemy's affixes, a list.
 * 12 (the bar): the player's `attacked`, `guarded`, `played`, `firstUsed` and `weapon`; the piles hold no pouch instances.
 * 13 (Glow): the player's `glow`, `dimmed` and `skilled`.
 * 14 (loot that changes what you do): the player's `free`, `edge`, `brace` and `handPlays`.
 * 16 (the countries' creatures): the player's `chill` and `spores`; an enemy's `grip`, `thrown`, `risen` and `hurt`.
 * 17 (the Stair-warden's phases): an enemy's `cracked`; an intent's `aspect`, `cracked`, `answer` and `answers`.
 * 18 (sealed ground): an enemy's `sealed`.
 */
export const BATTLE_SAVE_VERSION = 18;

/** The most Chill you can carry. */
export const CHILL_MOST = 3;
/** Spores bloom at this many as your turn begins, for SPORES_HARM past block; Guard brushes SPORES_BRUSHED off. */
export const SPORES_FULL = 6;
export const SPORES_HARM = 9;
export const SPORES_BRUSHED = 2;
/** The energy a turn begins without while an enemy holds you. */
export const HELD_ENERGY = 1;

/** Longest a hold may last, in battle turns. */
export const MAX_HOLD_TURNS = 20;

/** The rules a battle is fought under when no relic changes them. */
export const NO_RULES = BATTLE_RULE_DEFAULTS;
const RULE_KEYS = Object.keys(BATTLE_RULE_DEFAULTS).sort();
/** The most a number rule may be. */
export const MAX_RULE = 9;

/** Problem with battle rules, or null. */
export function rulesProblem(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'battle rules must be an object';
  if (Object.keys(r).some((k) => !RULE_KEYS.includes(k))) return `battle rules must be among { ${RULE_KEYS.join(', ')} }`;
  // A rule left out is as it is by default (a battle saved before the rule existed).
  for (const k of Object.keys(r)) {
    const d = BATTLE_RULE_DEFAULTS[k];
    if (typeof d === 'boolean') { if (typeof r[k] !== 'boolean') return `battle rule ${k} must be true or false`; }
    else if (typeof d === 'number') { if (!Number.isSafeInteger(r[k]) || r[k] < 0 || r[k] > MAX_RULE) return `battle rule ${k} is impossible`; }
  }
  if (r.halfHeal === undefined) return null;
  if (!Array.isArray(r.halfHeal) || r.halfHeal.some((id) => itemDef(id)?.kind !== 'consumable') || new Set(r.halfHeal).size !== r.halfHeal.length) return 'battle rule halfHeal must list consumables';
  return null;
}

const copyRules = (r) => ({ ...BATTLE_RULE_DEFAULTS, ...r, halfHeal: [...(r.halfHeal ?? [])] });

/** What `item` heals under `rules` (half, rounded up, if halved). */
export const healUnder = (rules, item) => {
  const heal = ITEMS[item].heal;
  return rules.halfHeal.includes(item) ? Math.ceil(heal / 2) : heal;
};

/**
 * What a charge adds to the blow: CHARGE_BONUS, and 1 more for each hex the
 * enemy's charge is longer than its type's (the Wake's bands lengthen a
 * boar's charge on the map, systems/bands.js; here that is a harder hit).
 */
export const chargeBonusOf = (e) => CHARGE_BONUS + Math.max(0, (e.charge ?? 0) - (ENEMY_TYPES[e.type].charge ?? 0));

/** The refusals that are a price not met (`preview` shows the action all the same, as `blocked`). */
const COST_GATES = Object.freeze(['noEnergy', 'cardLimit', 'barUsed', 'noGlow']);
// Keys for a battle's inner methods. (Symbol keys, not a WeakMap or a deleted
// property: a bot's search makes millions of copies and both are slow.)
/** Each battle's own `act` with its cost gates lifted: for `preview`'s copy only. */
const FREE_ACT = Symbol('freeAct');
/** Each battle's live state, uncopied: for cloneBattle only, which copies it once. */
const LIVE = Symbol('live');
/** The first turn: for createBattle only. */
const START = Symbol('start');

const SALT = 0x0ba771e5;
const MAX_TURNS = 100000;
const MAX_STATUS = 99;

/** @typedef {{ q: number, r: number }} Hex */

const copy = (h) => ({ q: h.q, r: h.r });
const isHex = (h) => !!h && typeof h === 'object' && Number.isSafeInteger(h.q) && Number.isSafeInteger(h.r);
const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const cap = (n) => Math.min(MAX_STATUS, n);

/** The cards the gear in `inventory` gives: `{ cardId: count }`. */
export function battleDeckFor(inventory) {
  const cards = {};
  for (const slot of SLOTS) {
    const id = inventory.equipped?.[slot];
    for (const [card, n] of Object.entries(itemDef(id)?.battleCards ?? {})) cards[card] = (cards[card] ?? 0) + n;
  }
  return cards;
}

/** The consumables in `inventory` a battle can use: `{ item: count }`. Not food or rations (`fieldOnly`): a potion is the heal in a fight. */
export function battlePackFor(inventory) {
  const pack = {};
  for (const [id, n] of Object.entries(inventory.items ?? {})) if (itemDef(id)?.kind === 'consumable' && !itemDef(id).fieldOnly && n > 0) pack[id] = n;
  return pack;
}

/**
 * The cards a player fights with, apart from the pouch: the gear's, less
 * what has been cut this expedition, plus the techniques picked up
 * (`player.deck: { techniques, honed, cut }`, systems/deck.js). `{ cardId: count }`.
 */
export function runCardsFor(player) {
  const cards = battleDeckFor(player.inventory);
  for (const [id, n] of Object.entries(player.deck?.cut ?? {})) {
    if (!cards[id]) continue;
    cards[id] = Math.max(0, cards[id] - n);
    if (cards[id] === 0) delete cards[id];
  }
  for (const id of player.deck?.techniques ?? []) cards[id] = (cards[id] ?? 0) + 1;
  for (const id of player.deck?.aside ?? []) {
    if (!cards[id]) continue;
    cards[id] -= 1;
    if (cards[id] <= 0) delete cards[id];
  }
  return cards;
}

/**
 * The player's side of a battle from a game player (battleFlow calls
 * this): real health, attack and defense from playerStats, the run's
 * cards and which are honed, the pack's consumables, the pouch, and the
 * weapon in hand (its id, or null: it names the bar's Attack).
 */
export function battlePlayerFrom(player) {
  const { attack, defense, focus } = playerStats(player);
  const weapon = player.inventory?.equipped?.weapon ?? null;
  return {
    health: player.health, maxHealth: player.maxHealth, attack, defense, focus,
    cards: runCardsFor(player), honed: [...(player.deck?.honed ?? [])], pack: battlePackFor(player.inventory),
    pouch: (player.pouch ?? []).map((c) => ({ id: c.id, charges: c.charges })),
    weapon: weaponProblem(weapon) ? null : weapon,
  };
}

/** Problem with the weapon a battle's player holds (an item id, or null for bare hands), or null. */
const weaponProblem = (id) => (id === null || (typeof id === 'string' && itemDef(id)?.kind === 'weapon') ? null : 'the weapon in hand must be a weapon, or null');

/** Problem with a list of charged instances `[{ id, charges }]` (`atLeast`: the fewest charges allowed), or null. */
function chargedProblem(list, atLeast) {
  if (!Array.isArray(list)) return 'charged cards must be a list';
  for (const c of list) {
    if (!c || typeof c !== 'object' || !isChargedCard(c.id)) return `unknown charged card ${c?.id}`;
    if (!Number.isSafeInteger(c.charges) || c.charges < atLeast || c.charges > BATTLE_CARDS[c.id].charges + MAX_EXTRA_CHARGE) return `charged card ${c.id} has impossible charges`;
  }
  return null;
}

/** Problem with a list of honed card ids, or null: cards that can be honed, each once. */
function honedProblem(list) {
  if (!Array.isArray(list) || list.some((id) => !canHone(id)) || new Set(list).size !== list.length) return 'honed cards must be cards that can be honed, each once';
  return null;
}

// ---------------------------------------------------------------- creating

/** An enemy's side of a battle from its spec (checked): its type's stats unless it brings its own. */
function foeFrom(e) {
  const def = ENEMY_TYPES[e.type];
  if (!def) throw new RangeError(`unknown enemy type ${e.type}`);
  if (!Number.isSafeInteger(e.id)) throw new RangeError('enemy id must be an integer');
  if (!isHex(e.home)) throw new TypeError('an enemy needs a home');
  const maxHealth = e.maxHealth ?? def.health;
  const attack = e.attack ?? def.attack;
  const charge = e.charge ?? def.charge ?? 0;
  for (const [k, v] of [['maxHealth', maxHealth], ['attack', attack], ['charge', charge]]) {
    if (!Number.isSafeInteger(v) || v < (k === 'charge' ? 0 : 1)) throw new RangeError(`enemy ${k} is invalid`);
  }
  const affixes = [...(e.affixes ?? [])];
  const problem = affixesProblem(affixes);
  if (problem) throw new RangeError(`enemy ${e.id}: ${problem}`);
  const cracked = [...(e.cracked ?? [])];
  if (crackedProblem(cracked)) throw new RangeError(`enemy ${e.id}: ${crackedProblem(cracked)}`);
  if (e.sealed !== undefined && typeof e.sealed !== 'boolean') throw new TypeError(`enemy ${e.id}: sealed must be true or false`);
  return { id: e.id, type: e.type, home: copy(e.home), health: e.health ?? maxHealth, maxHealth, attack, charge, affixes, cracked, sealed: !!e.sealed };
}

/** Problem with an enemy's list of cracked seals (data/enemies.js ASPECTS), or null. */
const crackedProblem = (list) => (Array.isArray(list) && list.every((id) => ASPECT_IDS.includes(id)) && new Set(list).size === list.length ? null : 'cracked must name seals, each once');

/** The block an enemy holds as a fight begins: a warded elite's, and sealed ground's (data/expeditionTuning.js SEALED). */
const startBlock = (e) => (e.affixes?.includes('warded') ? AFFIXES.warded.block : 0) + (e.sealed ? SEALED.block : 0);

/** A fresh enemy's battle state. */
/** Is an enemy of `type` never put to sleep (the Hound, a guardian, a keeper of the stair's seals, a country's lord)? */
const sleepless = (type) => !!ENEMY_TYPES[type].hunter || ownNumbers(type);

const fresh = () => ({ block: 0, turns: 0, rage: 0, bleed: 0, exposed: 0, staggered: 0, burn: 0, lulled: 0, fury: 0, struck: 0, grip: 0, thrown: 0, risen: false, hurt: 0, intent: null });
/** What an enemy shows while it sleeps. */
const ASLEEP = Object.freeze({ kind: 'wait', name: 'asleep' });
/** What an enemy behind the foremost shows in a narrow place (rule `heldBack`): it can't reach you, and its pattern waits. */
const HELD_BACK = Object.freeze({ kind: 'wait', name: 'heldBack' });
/** What an enemy that broke itself on your block shows for a turn (data/enemies.js `breaks`), and one getting up again (`unrested`). */
const THROWN = Object.freeze({ kind: 'wait', name: 'thrown', open: 4 });
const RISING = Object.freeze({ kind: 'wait', name: 'rising' });
/** What a `staged` enemy shows as it falls into a new phase. */
const REELING = Object.freeze({ kind: 'wait', name: 'reeling' });
/** The waits in which nothing happens and an enemy's pattern waits for it. */
const LOST_TURNS = Object.freeze([HELD_BACK.name, THROWN.name, RISING.name, REELING.name]);
/** The events that say something of yours has reached the enemy they name (`turnTo`): a blow, its splash, a status or what sets one off. */
const REACHES = Object.freeze(['battleStrike', 'battleSplash', 'battleStatus', 'battleResisted', 'battleBurst']);
/** Nothing held over for next turn. */
const noNext = () => ({ energy: 0, draw: 0, block: 0 });
const MAX_NOISE = 999;

/**
 * Start a battle.
 * @param {{ seedNumber: number, origin: Hex,
 *   player: { health: number, maxHealth: number, attack: number, defense: number, focus?: number,
 *     cards?: Record<string, number>, honed?: string[], pack?: Record<string, number>, pouch?: { id: string, charges: number }[], weapon?: string | null },
 *   enemies: { id: number, type: string, home: Hex, health?: number,
 *     maxHealth?: number, attack?: number, charge?: number, cracked?: string[], startingRage?: number }[] }} options
 *   `origin` is the world hex the battle is fought on (it seeds the shuffles). `home` is where
 *   an enemy lives on the map (its loot is rolled by it). The player's `focus` is their own spell
 *   power (systems/combat.js playerStats): the Focus they start the fight with, before what the rules add.
 *   The player's `weapon` is the item in hand (data/items.js), which names the bar's Attack (`verb`) and gives the skill; none is bare hands.
 *   `asleep`: every enemy that can be put to sleep is asleep for the first turn (a term of the place:
 *   data/battleModifiers.js); a wakeful elite, the Hound, a guardian and a keeper are not.
 */
export function createBattle({ seedNumber, origin, player, enemies, rules = NO_RULES, hold = null, asleep = false }) {
  const ruleErr = rulesProblem(rules);
  if (ruleErr) throw new RangeError(ruleErr);
  if (!Number.isInteger(seedNumber) || seedNumber < 0 || seedNumber > 0xffffffff) throw new RangeError(`seedNumber must be a uint32, got ${seedNumber}`);
  if (!isHex(origin)) throw new TypeError('origin must be a hex');
  if (!player || typeof player !== 'object') throw new TypeError('a battle needs a player');
  if (!Array.isArray(enemies) || enemies.length === 0) throw new RangeError('a battle needs at least one enemy');

  for (const k of ['health', 'maxHealth', 'attack', 'defense']) {
    if (!Number.isSafeInteger(player[k]) || player[k] < (k === 'health' || k === 'maxHealth' ? 1 : 0)) throw new RangeError(`player ${k} is invalid`);
  }
  const baseFocus = player.focus ?? 0;
  if (!Number.isSafeInteger(baseFocus) || baseFocus < 0) throw new RangeError('player focus is invalid');
  for (const [id, n] of Object.entries(player.pack ?? {})) {
    if (itemDef(id)?.kind !== 'consumable' || itemDef(id).fieldOnly || !Number.isSafeInteger(n) || n < 1) throw new RangeError(`the battle pack holds what heals in a fight only, not ${n} ${id}`);
  }
  const weapon = player.weapon ?? null;
  if (weaponProblem(weapon)) throw new RangeError(weaponProblem(weapon));
  const p = {
    health: player.health, maxHealth: player.maxHealth, attack: player.attack, defense: player.defense,
    block: 0, dodge: 0, bleed: 0, energy: 0, twinUsed: false, struck: 0, pack: { ...(player.pack ?? {}) },
    might: 0, focus: baseFocus, ward: 0, next: noNext(), // START adds what the rules give
    // This turn: the bar actions taken and the cards that counted. This fight: the cards `firstQuick` let pass.
    attacked: false, guarded: false, played: 0, firstUsed: 0, weapon,
    // The lantern: its Glow, whether a blow has dimmed it this round, and whether the turn's bar action was the skill.
    glow: GLOW_START, dimmed: false, skilled: false,
    // The links in force this turn (Guard's `free`, Attack's `edge`, the Skill's `brace`) and the hand cards played this turn.
    free: false, edge: false, brace: false, handPlays: 0,
    // The Skill's wick and Guard's riposte (`skillWick`, `guardParry`), in force this turn.
    wick: false, parry: false, spare: false,
    // What the far country lays on you (see the header).
    chill: 0, spores: 0,
  };
  // Each enemy after the first starts a step further along its pattern, so a pack doesn't all strike on the same turns.
  const foes = enemies.map((e, i) => {
    const rage = e.startingRage ?? 0;
    if (!smallCount(rage)) throw new RangeError('enemy starting Rage must be a small whole number');
    return { ...foeFrom(e), ...fresh(), turns: i % ENEMY_TYPES[e.type].pattern.length, block: startBlock(e), rage };
  });
  if (asleep) for (const e of foes) if (!e.affixes.includes('wakeful') && !sleepless(e.type)) e.lulled = 1;
  const ids = new Set(foes.map((e) => e.id));
  if (ids.size !== foes.length) throw new RangeError('enemy ids must be distinct');

  // W09: a hold's enemies still to come. They wait off the field until their turn (see the header).
  let holdState = null;
  if (hold !== null) {
    if (!hold || typeof hold !== 'object' || !Number.isInteger(hold.turns) || hold.turns < 1 || hold.turns > MAX_HOLD_TURNS) throw new RangeError('a hold needs 1-20 turns');
    if (!Array.isArray(hold.reserve)) throw new RangeError('a hold needs a reserve list');
    const reserve = hold.reserve.map((e) => {
      const foe = foeFrom(e);
      if (ids.has(foe.id)) throw new RangeError('reserve enemy ids must be distinct integers');
      ids.add(foe.id);
      if (!Number.isInteger(e.arrive) || e.arrive < 2 || e.arrive > hold.turns) throw new RangeError('a reserve enemy arrives on a turn of the hold after the first');
      return { ...foe, arrive: e.arrive };
    });
    holdState = { turns: hold.turns, reserve };
  }

  const honed = [...(player.honed ?? [])];
  const honedErr = honedProblem(honed);
  if (honedErr) throw new RangeError(honedErr);
  const draw = [];
  for (const [id, n] of Object.entries(player.cards ?? {})) {
    if (!battleCardDef(id) || isChargedCard(id)) throw new RangeError(`unknown deck card ${id}`);
    for (let i = 0; i < n; i++) draw.push(id);
  }
  const pouchErr = chargedProblem(player.pouch ?? [], 1);
  if (pouchErr) throw new RangeError(`the pouch is invalid: ${pouchErr}`);
  // Charged pouch cards sit on the side-belt rather than diluting the draw pile.
  const charged = (player.pouch ?? []).map((c) => ({ id: c.id, charges: c.charges }));
  const battle = buildBattle({
    seedNumber, origin: copy(origin), turn: 1, shuffles: 0, player: p, enemies: foes,
    draw, hand: [], discard: [], exhausted: [], outcome: null, loot: {}, used: {}, charged, honed, rules: copyRules(rules), hold: holdState, noise: 0,
  });
  battle[START]();
  return battle;
}

// ---------------------------------------------------------------- the battle

function buildBattle(state) {
  const { seedNumber, origin } = state;
  let { turn, shuffles, outcome } = state;
  let noise = state.noise ?? 0;
  const { player, enemies, loot, used, charged, honed, rules, exhausted } = state;
  const hold = state.hold ?? null;
  let { draw, hand, discard } = state;
  /** The card a pile entry (a card id) plays as: its honed form, if honed this expedition. */
  const defOf = (id) => cardAs(id, honed.includes(id));
  const seed = (seedNumber ^ SALT) >>> 0;

  const living = () => enemies.filter((e) => e.health > 0);
  const enemyById = (id) => living().find((e) => e.id === id) ?? null;
  /** Does any enemy hold you now (`grip`)? */
  const isHeld = () => living().some((e) => e.grip > 0);
  const energyFor = (t) => Math.max(0, BATTLE_ENERGY + rules.energy - (t === 1 ? rules.slowStart : 0) - (isHeld() ? HELD_ENERGY : 0));
  const handSize = () => Math.max(1, BATTLE_HAND + rules.draw - rules.drawLess);
  /** The most hand cards that may count this turn, and the most End turn may keep. */
  const cardLimit = () => CARD_LIMIT + rules.cardsMore;
  const keepLimit = () => KEEP + rules.keepMore;
  /** Has the bar been used this turn? */
  const barUsed = () => player.attacked || player.guarded || player.skilled;
  /** Is the bar used, for bar action `kind`? Under `bothHands` Attack and Guard each have their own; the Skill takes the whole bar. */
  const barTaken = (kind) => (rules.bothHands > 0 && kind !== 'skill' ? player.skilled || (kind === 'attack' ? player.attacked : player.guarded) : barUsed());
  /** Would hand card `c` use Guard's link now (`player.free`)? Not a quick one. It costs `guardFree` less and doesn't count. */
  const freeFor = (c) => player.free && !c.quick;
  /** What hand card `c` costs now: less with Guard's link (the vigil). */
  /** Would hand card `c` be the vigil's spare card now (`player.spare`)? Not a quick one. It doesn't count, and costs what it costs. */
  const spareFor = (c) => player.spare && !c.quick;
  const costNow = (c) => Math.max(0, c.cost - (freeFor(c) ? rules.guardFree : 0));
  /** Would hand card `c` count towards the turn's cards now? Not a quick one, nor one of the fight's first `firstQuick`, nor a free one. */
  const counts = (c) => !c.quick && !freeFor(c) && !spareFor(c) && player.firstUsed >= rules.firstQuick;
  /** The block Guard gives now (Bracing's more if you hold none). */
  const guardBlock = () => Math.max(1, BAR.guard.block + rules.guardPlus + rules.blockPlus - rules.blockLess) + (player.block === 0 ? rules.guardFirst : 0)
    + (rules.guardCharge > 0 && living().some((e) => e.intent?.kind === 'attack' && (e.intent.charge || attackOf(e, e.intent) >= HEAVY_BLOW)) ? rules.guardCharge : 0);
  /** Hand card `c` as it would play now: kindled, if it can be and `kindle` isn't false. */
  const kindleNow = (c, kindle = true) => !!c.kindled && kindle !== false && player.glow >= c.kindled.glow;
  const asPlayed = (c, kindle = true) => (kindleNow(c, kindle) ? kindledAs(c) : c);
  /** Would hand card `c` use Attack's link (`edge`) now? One that strikes and isn't a spell. */
  const edgeFor = (c) => player.edge && !c.quick && !!c.attack && !c.attack.spell;
  /** What embers (`secondEdge`) adds to hand card `c` now: the turn's second hand card, one that strikes and isn't a spell. */
  const secondFor = (c) => (rules.secondEdge > 0 && player.handPlays === 1 && !c.quick && !!c.attack && !c.attack.spell ? rules.secondEdge : 0);
  /** What the Skill's wick (`skillWick`) adds to hand card `c` now: one that strikes and isn't a spell, for each Glow held. */
  const wickFor = (c) => (player.wick && !c.quick && !!c.attack && !c.attack.spell ? rules.skillWick * Math.min(player.glow, WICK_MOST) : 0);
  /** Would hand card `c` use the Skill's link (`brace`) now? One that blocks. */
  const braceFor = (c) => player.brace && !c.quick && !!(c.block || (c.followUp?.block && player.struck > 0));
  /** The bar's Attack on `e`, as `blowsOn` takes it: a plain strike, or the Emberblade's spell; Heavy's more on a Staggered enemy. */
  const attackSpec = (e) => ({
    ...(rules.spellAttack > 0 ? { bonus: rules.spellAttack, spell: true } : { bonus: BAR.attack.bonus }),
    ...(rules.attackStagger > 0 && e.staggered > 0 ? { edge: rules.attackStagger } : {}),
  });
  /** What marks an event as the bar's, not a card's. */
  const barAttack = () => ({ bar: 'attack', verb: attackVerbOf(player.weapon) });
  const barGuard = () => ({ bar: 'guard', verb: BAR.guard.verb });
  const barSkill = () => ({ bar: 'skill' });
  /** The skill of the weapon in hand as it plays: `{ id, card, glow }` (the card's id and definition, the Glow it costs), or null bare-handed. */
  const skillNow = () => {
    const s = skillOf(player.weapon);
    return s ? { id: s.card, card: BATTLE_CARDS[s.card], glow: Math.max(1, s.glow - rules.skillCheap) } : null;
  };

  /** Glow changes by `change`, held to 0..GLOW_MAX: a `battleGlow` event (`why` it changed), or none if it could not change. */
  function glow(change, why, more = {}) {
    const total = Math.max(0, Math.min(GLOW_MAX, player.glow + change));
    if (total === player.glow) return [];
    const event = { type: 'battleGlow', change: total - player.glow, total, why, ...more };
    player.glow = total;
    // Light spent burns the Chill off you.
    if (change < 0 && why !== 'hit' && player.chill > 0) {
      const gone = player.chill;
      player.chill = 0;
      return [event, { type: 'battleShaken', status: 'chill', amount: gone, total: 0 }];
    }
    return [event];
  }

  function shuffle(pile) {
    const rng = createRng(hashInts(seed, origin.q, origin.r, shuffles));
    shuffles++;
    for (let i = pile.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [pile[i], pile[j]] = [pile[j], pile[i]];
    }
  }

  /** Draw up to `n` cards (fewer when the hand is full or the piles run out). Returns how many came. */
  function drawCards(n) {
    let came = 0;
    for (let i = 0; i < n && hand.length < MAX_HAND; i++) {
      if (draw.length === 0) {
        if (discard.length === 0) break;
        draw = discard;
        discard = [];
        shuffle(draw);
      }
      hand.push(draw.shift());
      came++;
    }
    return came;
  }

  // ---------------------------------------------------------------- intents

  /** What `e` will do next turn (shown now). Deterministic from the state and the seed. */
  function intentOf(e) {
    const def = ENEMY_TYPES[e.type];
    if (e.lulled > 0) return { ...ASLEEP };
    if (e.thrown > 0) return { ...THROWN };
    // In a narrow place (rule `heldBack`, data/battleModifiers.js) only the foremost standing enemy can reach you.
    if (rules.heldBack > 0 && living()[0] !== e) return { ...HELD_BACK };
    const pattern = patternOf(def, e.health, e.maxHealth, e.cracked);
    const step = pattern[e.turns % pattern.length];
    if (def.hurtGuard && e.health * 2 < e.maxHealth && hashInts(seed, turn, e.id, 9) % 3 === 0) return { kind: 'guard', block: def.hurtGuard };
    return asShown(e, step);
  }

  /** Pattern step `step` as `e` shows it: a watch by the answer it would give, a mark lighter if its seal is cracked. */
  function asShown(e, step) {
    if (step.kind === 'watch') return answering(step.answers, 'still');
    const { crack, ...shown } = step;
    return step.aspect && e.cracked.includes(step.aspect) ? { ...shown, ...crack, cracked: true } : shown;
  }

  /** The intent of one that watches you (`answers`) once your turn has come to `answer`. */
  const answering = (answers, answer) => ({ ...answers[answer], answer, answers });

  /** After something you did (`events`): each enemy that watches you turns to it. */
  function turnTo(events) {
    const out = [];
    for (const e of living()) {
      if (!e.intent?.answers) continue;
      const struck = events.some((ev) => ev.id === e.id && REACHES.includes(ev.type));
      const guarded = events.some((ev) => ev.type === 'battleBlock' || ev.type === 'battleDodge' || (ev.type === 'battleBuff' && ev.buff === 'ward'));
      const answer = struck ? 'strike' : guarded ? 'guard' : e.intent.answer;
      if (answer === e.intent.answer) continue;
      e.intent = answering(e.intent.answers, answer);
      out.push({ type: 'battleEnemyAnswers', id: e.id, enemy: e.type, answer, name: e.intent.name });
    }
    return out;
  }

  const showIntents = () => { for (const e of living()) e.intent = intentOf(e); };

  // ---------------------------------------------------------------- blows

  /** What a blow gains from the state you are in (data/enemies.js `on`, `by`): once, or for each Spore or Glow you have. */
  const preyOn = (e, it) => {
    if (!it.on) return 0;
    const has = it.on === 'hold' ? e.grip : player[it.on]; // (your block, for one that turns it on you)
    return it.by * (PREY[it.on] === 'each' ? has : has > 0 ? 1 : 0);
  };

  /** The attack one of `e`'s blows comes with under intent `it`. */
  const attackOf = (e, it) => {
    const full = Math.max(0, e.attack + e.rage * (it.vent ? 2 : 1) + preyOn(e, it) + (it.more ?? 0) + (it.charge ? chargeBonusOf(e) : 0) + rules.enemyDamage - (e.staggered > 0 ? STAGGER_PENALTY : 0) - (it.less ?? 0));
    // A vengeful elite's answer (`share`, data/elites.js) comes with a share of that.
    return it.share ? Math.ceil(full * it.share) : full;
  };

  /** What blows on `e` gain while it shows itself off balance (a wait with `open`). */
  const openOf = (e) => (e.intent?.kind === 'wait' ? e.intent.open ?? 0 : 0);

  /** Is a card's Follow-up in force now: have you already struck this turn? */
  const followsUp = (c) => !!c.followUp && player.struck > 0;

  /**
   * A card's strike as `blowsOn` takes it: a card that strikes with your block adds the block you have now, and a Follow-up its bonus.
   * `bonus`: the card's own, or what it strikes the others with (`attack.others`).
   */
  const specOf = (c, bonus = c.attack.bonus) => ({
    bonus: bonus + (c.attack.block ? player.block : 0) + (followsUp(c) ? c.followUp.bonus ?? 0 : 0), hits: c.attack.hits, pierce: !!c.pierce, spell: !!c.attack.spell, sunder: !!c.sunder, ignoreUnbowed: !!c.ignoreUnbowed,
    ifBleeding: c.ifBleeding, ifExposed: c.ifExposed, ifBurning: c.ifBurning,
  });

  /** How many cards had struck `e` this turn before the one being judged (`again`: that card has struck it already, as a Twin Fang's second strike does). */
  const priorCards = (e, again) => Math.max(0, (e.struck ?? 0) - (again ? 1 : 0));

  /** The block a thick hide (data/enemies.js `trait`) puts in the way of this card: the first to strike it this turn, unless it goes round (a spell, a piercing or sundering blow). */
  const hideOf = (e, spec, again = false) => {
    const t = ENEMY_TYPES[e.type].trait;
    return t?.id === 'thickHide' && !again && priorCards(e, again) === 0 && !spec.spell && !spec.pierce && !spec.sunder ? t.block : 0;
  };

  /**
   * What a strike from the player would do to `e`: `{ damage, blocked,
   * hits }` (`damage` gets through, `blocked` is soaked by its block).
   * `spec`: `{ bonus, hits?, pierce?, ifBleeding? }` (`ifBleeding`, `ifExposed`,
   * `ifBurning`: that much more for each stack of the status). Changes nothing.
   * Its trait (data/enemies.js) is counted: `hide` (a thick hide's block, in
   * `blocked`), `scattered` (what each hit lost to a flock that has scattered),
   * `shattered` (a brittle one took a heavy hit, half as much again; so does a
   * standing stone, from a strike), `dulled` (what each hit of a spell lost to a
   * standing stone: half of it).
   * `again`: this card has struck it already this play.
   * `sum` is every term behind `damage`: `power` (your attack, Might and the
   * card's, or a spell's and your Focus, each hit, before armour), `armour`
   * (taken from each hit), `scattered`, `dulled`, `floor` (a hit is at least 1, and this
   * one was held to it), `each` (so each hit comes to), `hits`, then what the
   * weaknesses added, as amounts (`exposed` and `open` on the first hit,
   * `shattered` over all), `blocked` (`hide` of it a thick hide's) and `over`
   * (what was left of the last hit when it fell), and `edge` (a rider's or a
   * link's more on the first hit, `spec.edge`). They add up:
   * `each × hits + exposed + open + edge + shattered − blocked − over = damage`.
   */
  function blowsOn(e, spec, again = false) {
    const def = ENEMY_TYPES[e.type];
    const trait = traitNow(e.type, e.intent);
    const scattered = trait?.id === 'scatter' && priorCards(e, again) > 0 ? trait.less : 0;
    const hide = hideOf(e, spec, again);
    let shattered = false;
    const found = (spec.ifBleeding ?? 0) * e.bleed + (spec.ifExposed ?? 0) * e.exposed + (spec.ifBurning ?? 0) * e.burn;
    const open = openOf(e);
    const more = (e.exposed > 0 ? EXPOSED_BONUS + rules.exposePlus : 0) + open;
    // A rider's or link's more on the first hit (`spec.edge`), after armour, like Exposed.
    const edge = spec.edge ?? 0;
    // A spell: its own power and your Focus, and armor doesn't turn it. A strike: your attack and your Might,
    // on every hit. Exposed and off balance are a weakness, not a strength of yours: they add to a card's first hit only.
    const plain = spec.spell
      ? Math.max(1, spec.bonus + player.focus + found)
      : damageOf(player.attack + player.might + spec.bonus + found, spec.pierce ? 0 : def.defense);
    // A standing stone (data/enemies.js `trait`): a spell does half as much on each hit, rounded up. So does one
    // on a shrouded enemy: an elite's affix (data/elites.js), or the turn a step shrouds it (data/enemies.js `shroud`).
    const stone = trait?.id === 'standingStone';
    const shrouded = trait?.id === 'shrouded' || e.affixes.includes('shrouded');
    const dulled = (stone || shrouded) && spec.spell ? Math.floor(plain / 2) : 0;
    const each = Math.max(1, plain - scattered - dulled);
    let block = spec.pierce || spec.sunder ? 0 : e.block + hide;
    // (No further than the phase it is in: `floorOf`.)
    let health = e.health - floorOf(e);
    let damage = 0; let blocked = 0; let hits = 0;
    let weak = 0; let broke = 0; let over = 0;
    for (let i = 0; i < (spec.hits ?? 1) && health > 0; i++) {
      let blow = each + (i === 0 ? more + edge : 0);
      if (i === 0) weak = more;
      // Brittle, and a standing stone under a strike that is not a spell: a heavy hit does half as much again.
      if ((trait?.id === 'brittle' || (stone && !spec.spell)) && blow >= trait.from) { broke += Math.floor(blow / 2); blow += Math.floor(blow / 2); shattered = true; }
      const soaked = Math.min(block, blow);
      block -= soaked;
      blocked += soaked;
      const through = Math.min(health, blow - soaked);
      over += blow - soaked - through;
      health -= through;
      damage += through;
      hits++;
    }
    // The terms behind the number (see above): read only, the blow is already worked out.
    const power = spec.spell ? spec.bonus + player.focus + found : player.attack + player.might + spec.bonus + found;
    const armour = spec.spell || spec.pierce ? 0 : def.defense;
    const sum = {
      power, armour, each, hits, blocked,
      ...(spec.spell ? { spell: true } : {}), ...(each > power - armour - scattered - dulled ? { floor: true } : {}), ...(scattered ? { scattered } : {}), ...(dulled ? { dulled, ...(stone ? {} : { shrouded: true }) } : {}),
      ...(weak > open ? { exposed: weak - open } : {}), ...(weak && open ? { open } : {}), ...(broke ? { shattered: broke } : {}),
      ...(hide ? { hide } : {}), ...(over ? { over } : {}), ...(edge && hits ? { edge } : {}),
    };
    return {
      damage, blocked, hits, ...(spec.pierce ? { pierce: true } : {}), ...(more > open ? { exposed: true } : {}), ...(open ? { open: true } : {}),
      ...(hide ? { hide } : {}), ...(scattered ? { scattered } : {}), ...(dulled ? { dulled } : {}), ...(shattered ? { shattered: true } : {}), sum,
    };
  }

  /** Does what felled an unrested one (data/enemies.js `trait`) keep it down: a spell, Burn, or a hit with enough to spare? */
  const laidToRest = (trait, how) => how.type === 'battleBurn' || (how.type === 'battleBurst' && how.status === 'burn')
    || (how.type === 'battleStrike' && (!!how.sum?.spell || (how.sum?.over ?? 0) >= trait.over));

  /** An enemy with `embers` has fallen: it bursts over you (block, then Ward, soak it) and every other enemy. */
  function burstEmbers(e, harm) {
    const soaked = Math.min(player.block, harm);
    player.block -= soaked;
    const warded = Math.min(player.ward, harm - soaked);
    player.ward -= warded;
    const damage = Math.min(player.health, harm - soaked - warded);
    player.health -= damage;
    const events = [{ type: 'battleEmbers', id: e.id, enemy: e.type, harm, damage, blocked: soaked + warded, health: player.health, maxHealth: player.maxHealth }];
    for (const x of living()) if (x.health > 0) events.push(...wound(x, Math.min(x.health, harm), { type: 'battleScorched', id: x.id, enemy: x.type, by: e.id, damage: Math.min(x.health, harm) }));
    return events;
  }

  /** The health harm can't take `e` below now: a `staged` enemy (data/enemies.js) stops at the start of its next phase. */
  function floorOf(e) {
    const def = ENEMY_TYPES[e.type];
    const next = def.staged ? def.phases[phaseOf(def, e.health, e.maxHealth)] : null;
    return next ? phaseTop(next, e) : 0;
  }
  /** The most health `e` can have in phase `ph` of its type. */
  const phaseTop = (ph, e) => Math.ceil(ph.below * e.maxHealth) - 1;
  /** The most health `e` can heal back to: never over a phase it has fallen out of. */
  const topOf = (e) => {
    const def = ENEMY_TYPES[e.type];
    const phase = phaseOf(def, e.health, e.maxHealth);
    return phase > 0 ? phaseTop(def.phases[phase - 1], e) : e.maxHealth;
  };

  /** `e` takes `damage`: the `first` event, then `battleEnemyDown` (with its loot) if it falls, or `battleEnemyRises` if it gets up again. */
  function wound(e, damage, first, { ignoreUnbowed = false } = {}) {
    // An earlier splash or Embers burst may already have killed this target.
    if (e.health <= 0) return [];
    const def = ENEMY_TYPES[e.type];
    const phase = phaseOf(def, e.health, e.maxHealth);
    const floor = floorOf(e);
    // An unbowed one (data/enemies.js `unbowed`) loses at most that much a round: what it has lost since your turn began counts.
    const room = !ignoreUnbowed && def.unbowed ? Math.max(0, def.unbowed - e.hurt) : Infinity;
    const lost = Math.min(e.health - floor, Math.max(0, damage), room);
    e.health -= lost;
    if (!ignoreUnbowed) e.hurt = cap(e.hurt + lost);
    const held = lost < damage && (floor > 0 || lost === room);
    const capped = lost === room && lost < damage;
    const events = [{
      ...first, ...(held ? { damage: lost } : {}), ...(capped ? { unbowed: true } : {}),
      ...(capped && first.sum ? { sum: { ...first.sum, capped: damage - lost } } : {}),
      health: e.health, maxHealth: e.maxHealth,
    }];
    // Reaching the cap exactly counts. Later hits have no room left, so cannot trigger Rage again.
    if (def.unbowedRage && lost > 0 && lost === room && e.health > 0) {
      e.rage = cap(e.rage + def.unbowedRage);
      events.push({ type: 'battleEnemyRoar', id: e.id, enemy: e.type, trait: 'unbowed', rage: def.unbowedRage, total: e.rage });
    }
    // Each point it loses loosens its hold on you.
    if (e.grip > 0 && lost > 0) {
      e.grip = Math.max(0, e.grip - lost);
      if (e.grip === 0 || e.health === 0) { e.grip = 0; events.push({ type: 'battleGripBroken', id: e.id, enemy: e.type }); }
    }
    if (e.health === 0 && def.trait?.id === 'unrested' && !e.risen && !laidToRest(def.trait, first)) {
      Object.assign(e, { risen: true, health: Math.min(e.maxHealth, def.trait.back), block: 0, bleed: 0, burn: 0, exposed: 0, staggered: 0, lulled: 0, thrown: 0, intent: { ...RISING } });
      events.push({ type: 'battleEnemyRises', id: e.id, enemy: e.type, health: e.health, maxHealth: e.maxHealth });
      return events;
    }
    // Its health has fallen into a new phase: from its next intent on it follows that pattern.
    const now = phaseOf(def, e.health, e.maxHealth);
    if (e.health > 0 && now > phase) {
      // (A staged one reels: what it showed is off, its block is gone, and the new pattern begins from its first step.)
      if (def.staged) Object.assign(e, { turns: 0, block: 0, intent: { ...REELING } });
      events.push({ type: 'battleEnemyPhase', id: e.id, enemy: e.type, phase: now, ...(def.staged ? { name: def.staged[now], reels: true } : {}) });
    }
    if (e.health === 0) {
      const l = rollLoot(seedNumber, e);
      for (const [id, n] of Object.entries(l)) loot[id] = (loot[id] ?? 0) + n;
      events.push({ type: 'battleEnemyDown', id: e.id, enemy: e.type, loot: l });
      if (def.trait?.id === 'embers') events.push(...burstEmbers(e, def.trait.harm + e.rage));
    }
    return events;
  }

  /**
   * A card (or the bar's Attack: `card` null, `bar` what marks it) strikes `e`. `again`: the same play has
   * struck it already (a Twin Fang's second strike), so it counts as one card to its trait.
   */
  function strike(e, spec, card, again = false, bar = null) {
    if (spec.sunder) e.block = 0;
    const blow = blowsOn(e, spec, again);
    // (A thick hide's block is taken up as the blow lands: what the blow doesn't use stays until its turn.)
    if (!spec.pierce) e.block = Math.max(0, e.block + (blow.hide ?? 0) - blow.blocked);
    if (!again) e.struck = cap((e.struck ?? 0) + 1);
    const events = wound(e, blow.damage, { type: 'battleStrike', card, ...bar, id: e.id, enemy: e.type, ...blow }, { ignoreUnbowed: spec.ignoreUnbowed });
    // One that drinks light (data/enemies.js `trait`): a spell that strikes it and leaves it standing feeds it, once a play.
    const t = ENEMY_TYPES[e.type].trait;
    if (spec.spell && !again && t?.id === 'drinksLight' && e.health > 0) {
      e.rage = cap(e.rage + t.rage);
      events.push({ type: 'battleEnemyRoar', id: e.id, enemy: e.type, trait: 'drinksLight', card, ...bar, rage: t.rage, total: e.rage });
    }
    return events;
  }

  /** You have taken up block (a card's, or Guard's: `card` null) while a provoked enemy (data/enemies.js `trait`) shows an attack: its attack grows for the rest of the fight. */
  function provoke(card, bar = null) {
    const events = [];
    for (const e of living()) {
      const t = ENEMY_TYPES[e.type].trait;
      if (t?.id !== 'provoked' || e.intent?.kind !== 'attack' || e.lulled > 0) continue;
      e.rage = cap(e.rage + t.rage);
      events.push({ type: 'battleEnemyRoar', id: e.id, enemy: e.type, trait: 'provoked', card, ...bar, rage: t.rage, total: e.rage });
    }
    return events;
  }

  /**
   * The blow `e` would send back at a card that strikes it, as an attack
   * intent, or null: the counter it shows, or a vengeful elite's answer
   * whatever it shows (data/elites.js; not while it sleeps).
   */
  function answerOf(e) {
    if (e.intent?.kind === 'counter') return { ...e.intent, kind: 'attack', name: e.intent.name ?? 'counter' };
    if (e.affixes.includes('vengeful') && !(e.lulled > 0)) return { kind: 'attack', name: 'vengeance', share: AFFIXES.vengeful.share };
    return null;
  }

  /**
   * The blow a countering enemy sends back when a card of yours strikes it
   * and leaves it standing: none unless it has an answer (and you live).
   */
  function counterOf(e) {
    const it = e.health > 0 && player.health > 0 ? answerOf(e) : null;
    if (!it) return [];
    // The riposte: after Guard, the first answer this turn misses, as a dodge makes it (and the dodge is spent on it).
    if (player.parry) { player.parry = false; player.dodge = cap(player.dodge + 1); }
    return enemyAttack(e, it, true);
  }

  /** What `e`'s affixes do after its own turn (data/elites.js): an enraged elite's attack grows, a warded one takes up its block. */
  function affixTurn(e) {
    const events = [];
    const head = { id: e.id, enemy: e.type };
    // (Counted by its own turns awake, so a roar of its own doesn't use the affix up.)
    if (e.affixes.includes('enraged') && e.fury < AFFIXES.enraged.most) {
      const more = Math.min(AFFIXES.enraged.rage, AFFIXES.enraged.most - e.fury);
      e.fury += more;
      e.rage = cap(e.rage + more);
      events.push({ type: 'battleEnemyRoar', ...head, affix: 'enraged', rage: more, total: e.rage });
    }
    if (e.affixes.includes('warded')) {
      e.block = cap(e.block + AFFIXES.warded.block);
      events.push({ type: 'battleEnemyDefend', ...head, affix: 'warded', block: AFFIXES.warded.block });
    }
    // Sealed ground's beasts take up their block as a warded elite does (data/expeditionTuning.js SEALED).
    if (e.sealed) {
      e.block = cap(e.block + SEALED.block);
      events.push({ type: 'battleEnemyDefend', ...head, affix: 'sealed', block: SEALED.block });
    }
    return events;
  }

  /** A card that sets off what an enemy already carries (`burst: 'bleed' | 'burn'`): it takes that much now, past block and armor; the status stays. */
  function burstOn(e, c, card) {
    if (!c.burst || e.health <= 0 || !(e[c.burst] > 0)) return [];
    return wound(e, e[c.burst], { type: 'battleBurst', card, id: e.id, enemy: e.type, status: c.burst, damage: e[c.burst] });
  }

  /** Splash: `damage` to every other living enemy, whatever its defense or block. */
  function splash(damage, card, except) {
    const events = [];
    for (const e of living()) {
      if (e.id === except) continue;
      events.push(...wound(e, damage, { type: 'battleSplash', card, id: e.id, enemy: e.type, damage }));
    }
    return events;
  }

  /** Give living enemy `e` the statuses card `c` carries: `battleStatus` events (`more`: added to each, as a rider's `bar` and `rider`). */
  function afflict(e, c, card, more = {}) {
    const events = [];
    const add = (status, amount) => {
      e[status] = cap(e[status] + amount);
      events.push({ type: 'battleStatus', card, ...more, id: e.id, enemy: e.type, status, amount, total: e[status] });
    };
    // A keeper's trait (data/enemies.js): empty mail has nothing to bleed, and a standing stone neither bleeds nor burns.
    const trait = traitNow(e.type, e.intent)?.id;
    const bloodless = trait === 'emptyMail' || trait === 'standingStone';
    const resist = (status) => events.push({ type: 'battleResisted', card, ...more, id: e.id, enemy: e.type, status });
    if (c.bleed) { if (bloodless) resist('bleed'); else add('bleed', c.bleed + rules.bleedPlus); }
    if (c.expose) add('exposed', c.expose);
    // A wakeful elite (data/elites.js) can't be Staggered or put to sleep; nor will the Hound sleep.
    const wakeful = e.affixes.includes('wakeful');
    if (c.stagger) {
      if (wakeful) events.push({ type: 'battleResisted', card, id: e.id, enemy: e.type, status: 'staggered' });
      else add('staggered', c.stagger);
    }
    // (A fireborn one, data/enemies.js: a thing of live coal has nothing left to burn.)
    if (c.burn) { if (trait === 'standingStone' || ENEMY_TYPES[e.type].fireborn) resist('burn'); else add('burn', c.burn + rules.burnPlus); }
    if (c.lull) {
      if (wakeful || sleepless(e.type)) events.push({ type: 'battleResisted', card, id: e.id, enemy: e.type, status: 'lulled' });
      else {
        // Asleep from now: whatever it showed is off, a counter with it.
        e.lulled = Math.max(e.lulled, c.lull);
        e.grip = 0; // (and it lets go of you)
        e.intent = { ...ASLEEP };
        events.push({ type: 'battleStatus', card, id: e.id, enemy: e.type, status: 'lulled', amount: c.lull, total: e.lulled });
      }
    }
    return events;
  }

  /**
   * `e` attacks the player as intent `it` says: a dodge makes it miss
   * (`battleEnemyMissed`); otherwise each hit lands on block, then health,
   * a bleeding bite takes hold if any of it gets through, and (Thornknot,
   * `rules.thorns`) the attacker takes the thorns. So does whatever else the
   * step carries (`lay`), it drains what it took (`drain`), and one that
   * broke itself on your block (`breaks`) is thrown.
   */
  function enemyAttack(e, it, counter = false) {
    const head = { id: e.id, enemy: e.type, ...(it.name ? { name: it.name } : {}), ...(it.charge ? { charge: true } : {}), ...(counter ? { counter: true } : {}) };
    if (player.dodge > 0) {
      player.dodge -= 1;
      if (it.vent) e.rage = 0;
      return [{ type: 'battleEnemyMissed', ...head }];
    }
    const each = damageOf(attackOf(e, it), player.defense);
    const hits = it.hits ?? 1;
    const met = !!it.breaks && player.block + player.ward >= it.breaks;
    let damage = 0; let blocked = 0;
    for (let i = 0; i < hits && player.health > 0; i++) {
      // (`past`: it goes past your block, and leaves it standing; `pastWard`: your Ward too.)
      const soaked = it.past ? 0 : Math.min(player.block, each);
      player.block -= soaked;
      const warded = it.pastWard ? 0 : Math.min(player.ward, each - soaked);
      player.ward -= warded;
      blocked += soaked + warded;
      const through = Math.min(player.health, each - soaked - warded);
      player.health -= through;
      damage += through;
    }
    const bleed = it.bleed && damage > 0 && player.health > 0 ? it.bleed : 0;
    if (bleed) player.bleed = cap(player.bleed + bleed);
    const events = [{ type: 'battleEnemyAttack', ...head, hits, damage, blocked, ...(it.past ? { past: true } : {}), ...(it.pastWard ? { pastWard: true } : {}), ...(bleed ? { bleed } : {}), health: player.health, maxHealth: player.maxHealth }];
    if (it.vent) e.rage = 0;
    if (damage > 0 && player.health > 0) events.push(...lay(e, it));
    if (it.drain && damage > 0) events.push(...drainFor(e, damage * it.drain));
    if (met) {
      e.thrown = 1;
      events.push({ type: 'battleEnemyThrown', id: e.id, enemy: e.type });
    }
    // The first blow of the round to reach your health dims the lantern: 1 Glow, once, and dimmed even with none left to lose.
    if (damage > 0 && !player.dimmed) {
      player.dimmed = true;
      // (The Storm lantern: the blow still dims it for the round, and takes nothing.)
      if (!rules.steadyGlow) events.push(...glow(-1, 'hit'));
    }
    if (rules.thorns > 0) events.push(...wound(e, rules.thorns, { type: 'battleThorns', id: e.id, enemy: e.type, damage: rules.thorns }));
    return events;
  }

  /** What step `it` of `e` lays on you (data/enemies.js `chill`, `spores`, `grip`): a `battleAfflicted` event each. */
  function lay(e, it) {
    const events = [];
    const head = { type: 'battleAfflicted', id: e.id, enemy: e.type };
    if (it.chill) {
      player.chill = Math.min(CHILL_MOST, player.chill + it.chill);
      events.push({ ...head, status: 'chill', amount: it.chill, total: player.chill });
    }
    if (it.spores) {
      player.spores = cap(player.spores + it.spores);
      events.push({ ...head, status: 'spores', amount: it.spores, total: player.spores });
    }
    if (it.grip) {
      e.grip = Math.max(e.grip, it.grip);
      events.push({ ...head, status: 'grip', amount: it.grip, total: e.grip });
    }
    return events;
  }

  /** `e` heals `amount` from what it took of you, but never back over a phase it has fallen out of. */
  function drainFor(e, amount) {
    if (e.health <= 0) return [];
    const heal = Math.max(0, Math.min(amount, topOf(e) - e.health));
    if (heal === 0) return [];
    e.health += heal;
    return [{ type: 'battleDrained', id: e.id, enemy: e.type, heal, health: e.health, maxHealth: e.maxHealth }];
  }

  /** Carry out `e`'s shown intent. `stood`: it still held some block as the enemies' turn began. */
  function carryOut(e, stood = true) {
    // Asleep: nothing happens, and its pattern waits for it.
    if (e.lulled > 0) {
      e.lulled -= 1;
      return [{ type: 'battleEnemyWait', id: e.id, enemy: e.type, name: 'asleep' }];
    }
    const it = e.intent;
    // Held back behind the foremost: nothing happens, and its pattern waits for it.
    // So with one thrown off its feet, or getting up again.
    if (it.kind === 'wait' && LOST_TURNS.includes(it.name)) {
      if (it.name === THROWN.name) e.thrown = Math.max(0, e.thrown - 1);
      return [{ type: 'battleEnemyWait', id: e.id, enemy: e.type, name: it.name }];
    }
    // (`stays`: its pattern waits, and the same step comes round again.)
    if (!it.stays) e.turns = Math.min(MAX_TURNS, e.turns + 1);
    const head = { id: e.id, enemy: e.type, ...(it.name ? { name: it.name } : {}) };
    // Hurt enough this turn, it never finishes what it was about (`balk`).
    if (it.balk && e.hurt >= it.balk) return [{ type: 'battleEnemyBalked', ...head }];
    switch (it.kind) {
      // A blow from behind its ward: with the ward broken, it never comes.
      case 'attack': return it.behind && !stood ? [{ type: 'battleEnemyBroken', ...head }] : enemyAttack(e, it);
      case 'wait':
        // `block`: it waits behind that much block, until it acts again (a wisp's veil as it draws in light).
        if (it.block) e.block = cap(e.block + it.block);
        // `rage`: and its attack grows, for the rest of the fight (data/enemies.js: the clock on a long fight).
        if (it.rage) e.rage = cap(e.rage + it.rage);
        // (What it lays on you as it waits, there is no blow to block: it takes hold.)
        return [{ type: 'battleEnemyWait', ...head, ...(it.block ? { block: it.block } : {}), ...(it.rage ? { rage: it.rage, total: e.rage } : {}) }, ...lay(e, it)];
      // A counter was in force during your turn; at the enemies' turn the stance simply ends.
      case 'counter':
        if (it.rage) e.rage = cap(e.rage + it.rage);
        return [{ type: 'battleEnemyWait', ...head, ...(it.rage ? { rage: it.rage, total: e.rage } : {}) }];
      case 'guard': {
        e.block = cap(e.block + it.block);
        // `staunch`: guarding, it closes that much of its bleeding; `rage`: and its attack grows, for the rest of the fight.
        const staunched = Math.min(e.bleed, it.staunch ?? 0);
        e.bleed -= staunched;
        if (it.rage) e.rage = cap(e.rage + it.rage);
        return [{ type: 'battleEnemyDefend', ...head, block: it.block, ...(staunched ? { staunched } : {}), ...(it.rage ? { rage: it.rage, total: e.rage } : {}) }];
      }
      case 'ward':
        for (const x of living()) x.block = cap(x.block + it.block);
        return [{ type: 'battleEnemyWard', ...head, block: it.block }];
      case 'roar':
        e.rage = cap(e.rage + it.rage);
        return [{ type: 'battleEnemyRoar', ...head, rage: it.rage, total: e.rage }];
      default:
        throw new Error(`unknown intent ${it.kind}`);
    }
  }

  /** The enemies' turn: block down, then each bleeds, acts, and shakes off a turn of stagger. */
  function enemyPhase() {
    const events = [];
    const stood = new Map(living().map((e) => [e.id, e.block > 0]));
    for (const e of living()) e.block = 0;
    for (const e of living()) {
      // (One before it fell in embers, over it or over you.)
      if (e.health <= 0) continue;
      if (player.health <= 0) break;
      const up = e.risen;
      // Regrowth (data/enemies.js `trait`): it grows back health as its turn begins, unless it is bleeding then.
      const dry = e.bleed === 0;
      if (e.bleed > 0) {
        events.push(...wound(e, e.bleed, { type: 'battleBleed', id: e.id, enemy: e.type, damage: e.bleed }));
        e.bleed = Math.max(0, e.bleed - 1);
        // (Bled out, or bled out and getting up again: that was its turn.)
        if (e.health <= 0 || e.risen !== up) continue;
      }
      if (e.burn > 0) {
        events.push(...wound(e, e.burn, { type: 'battleBurn', id: e.id, enemy: e.type, damage: e.burn }));
        e.burn -= Math.ceil(e.burn / 3);
        if (e.health <= 0) continue;
      }
      const trait = traitNow(e.type, e.intent);
      if (dry && trait?.id === 'regrowth' && e.health < topOf(e)) {
        const heal = Math.min(trait.heal, topOf(e) - e.health);
        e.health += heal;
        events.push({ type: 'battleRegrow', id: e.id, enemy: e.type, heal, health: e.health, maxHealth: e.maxHealth });
      }
      const asleep = e.lulled > 0;
      events.push(...carryOut(e, stood.get(e.id)));
      if ((e.affixes.length || e.sealed) && !asleep && e.health > 0 && player.health > 0) events.push(...affixTurn(e));
      if (e.staggered > 0) e.staggered -= 1;
      if (player.health <= 0) break;
    }
    for (const e of living()) if (e.exposed > 0) e.exposed -= 1;
    return events;
  }

  // ---------------------------------------------------------------- the player's actions

  /** W09: does a hold still have enemies to come? */
  const waiting = () => !!hold && hold.reserve.length > 0;

  /**
   * W09: bring in the reserve enemies due by now (`all`: the next group at
   * once, when nobody is left standing).
   * @returns {object[]} a `battleArrived` event, or none
   */
  function arrive(all) {
    if (!waiting()) return [];
    const next = Math.min(...hold.reserve.map((e) => e.arrive));
    const due = hold.reserve.filter((e) => e.arrive <= turn || (all && e.arrive === next));
    const came = [];
    for (const e of due) {
      hold.reserve.splice(hold.reserve.indexOf(e), 1);
      const { arrive: _, ...rest } = e;
      enemies.push({ ...rest, ...fresh(), block: startBlock(rest) });
      came.push({ id: e.id, enemy: e.type });
    }
    return came.length ? [{ type: 'battleArrived', turn, enemies: came, waiting: hold.reserve.length }] : [];
  }

  /**
   * Check an action: `{ type: 'card', index, target? }`, `{ type: 'pouch', index, target? }`,
   * `{ type: 'attack', target }`, `{ type: 'guard' }`, `{ type: 'skill', target? }`, `{ type: 'use', item }`,
   * `{ type: 'endTurn', keep?: [index] }` or `{ type: 'flee' }`.
   * Targets are enemy ids; `keep` lists hand indexes. Changes nothing. Refusals: `over`, `badAction`,
   * `unknownAction`, `noCard`, `noTarget`, `noFlee`, `held` (an enemy has hold of you), `notUsable`, `noItem`, `fullHealth`, `keepLimit`,
   * `noSkill` (no weapon in hand, so no skill), and the prices not met: `noEnergy`, `cardLimit` (the
   * turn's cards are played), `barUsed` (the bar is used this turn), `noGlow` (the skill costs more
   * Glow than there is). `free` (`preview` only): those (COST_GATES) are not asked.
   */
  function check(action, free = false) {
    if (outcome) return { ok: false, reason: 'over' };
    if (!action || typeof action !== 'object') return { ok: false, reason: 'badAction' };
    if (action.keep !== undefined && action.type !== 'endTurn') return { ok: false, reason: 'badAction' };
    if (action.kindle !== undefined && (action.type !== 'card' || action.kindle !== false)) return { ok: false, reason: 'badAction' };
    switch (action.type) {
      case 'card': {
        if (!Number.isInteger(action.index) || action.index < 0 || action.index >= hand.length) return { ok: false, reason: 'noCard' };
        const c = defOf(hand[action.index]);
        if (c.fleeAnywhere && rules.noFlee) return { ok: false, reason: 'noFlee' };
        if (!free && counts(c) && player.played >= cardLimit()) return { ok: false, reason: 'cardLimit' };
        if (!free && costNow(c) > player.energy) return { ok: false, reason: 'noEnergy' };
        if (needsTarget(c)) { if (!enemyById(action.target)) return { ok: false, reason: 'noTarget' }; }
        else if (action.target !== undefined) return { ok: false, reason: 'badAction' };
        else if (c.attack && living().length === 0) return { ok: false, reason: 'noTarget' };
        return { ok: true };
      }
      case 'pouch': {
        if (!Number.isInteger(action.index) || action.index < 0 || action.index >= charged.length) return { ok: false, reason: 'noCard' };
        const inst = charged[action.index];
        if (inst.charges <= 0) return { ok: false, reason: 'noCard' };
        const c = BATTLE_CARDS[inst.id];
        if (c.fleeAnywhere && rules.noFlee) return { ok: false, reason: 'noFlee' };
        if (!free && c.cost > player.energy) return { ok: false, reason: 'noEnergy' };
        if (needsTarget(c)) { if (!enemyById(action.target)) return { ok: false, reason: 'noTarget' }; }
        else if (action.target !== undefined) return { ok: false, reason: 'badAction' };
        else if (c.attack && living().length === 0) return { ok: false, reason: 'noTarget' };
        return { ok: true };
      }
      case 'attack':
        if (!free && barTaken('attack')) return { ok: false, reason: 'barUsed' };
        return enemyById(action.target) ? { ok: true } : { ok: false, reason: 'noTarget' };
      case 'guard':
        if (action.target !== undefined) return { ok: false, reason: 'badAction' };
        return free || !barTaken('guard') ? { ok: true } : { ok: false, reason: 'barUsed' };
      case 'skill': {
        const s = skillNow();
        if (!s) return { ok: false, reason: 'noSkill' };
        if (!free && barTaken('skill')) return { ok: false, reason: 'barUsed' };
        if (!free && player.glow < s.glow) return { ok: false, reason: 'noGlow' };
        if (needsTarget(s.card)) { if (!enemyById(action.target)) return { ok: false, reason: 'noTarget' }; }
        else if (action.target !== undefined) return { ok: false, reason: 'badAction' };
        else if (s.card.attack && living().length === 0) return { ok: false, reason: 'noTarget' };
        return { ok: true };
      }
      case 'use': {
        const def = itemDef(action.item);
        if (!def || def.kind !== 'consumable') return { ok: false, reason: 'notUsable' };
        if (!(player.pack[action.item] > 0)) return { ok: false, reason: 'noItem' };
        if (player.health >= player.maxHealth) return { ok: false, reason: 'fullHealth' };
        return free || player.energy >= USE_COST ? { ok: true } : { ok: false, reason: 'noEnergy' };
      }
      case 'endTurn': {
        const keep = action.keep;
        if (keep === undefined) return { ok: true };
        if (!Array.isArray(keep) || new Set(keep).size !== keep.length) return { ok: false, reason: 'badAction' };
        // (A Retain card stays anyway: it is not kept.)
        if (keep.some((i) => !Number.isInteger(i) || i < 0 || i >= hand.length || defOf(hand[i]).retain)) return { ok: false, reason: 'noCard' };
        return keep.length <= keepLimit() ? { ok: true } : { ok: false, reason: 'keepLimit' };
      }
      case 'flee':
        return rules.noFlee ? { ok: false, reason: 'noFlee' } : isHeld() ? { ok: false, reason: 'held' } : { ok: true };
      default:
        return { ok: false, reason: 'unknownAction' };
    }
  }

  /**
   * Resolve the effects of playing card `id` (`c`), once removed from hand or charged from the belt.
   * `bar`: it is the weapon's skill, played from the bar (what marks its events): it costs no energy,
   * and a Twin Fang passes it by. `link` (a hand card only): `{ free, edge, brace }`, the links it uses
   * (free: it costs no energy; edge: that much more on its first hit; brace: that much more block).
   */
  function resolveCardPlay(id, c, action, spent, bar = null, link = {}) {
    const events = [];
    // Follow-up: judged before this card's own strike counts.
    const chained = followsUp(c) ? c.followUp : null;
    const firstFollowUp = !!chained && player.struck === 1;
    if (chained) events.push({ type: 'battleFollowUp', card: id });
    if (!bar) player.energy -= Math.max(0, c.cost - (link.free ?? 0));
    if (c.pain) {
      // Paid in health; it never takes the last of it.
      const damage = Math.min(c.pain, player.health - 1);
      player.health -= damage;
      events.push({ type: 'battlePain', card: id, damage, health: player.health, maxHealth: player.maxHealth });
    }
    if (c.heal) {
      const healed = Math.min(c.heal, player.maxHealth - player.health);
      player.health += healed;
      events.push({ type: 'battleHeal', card: id, healed, health: player.health, maxHealth: player.maxHealth });
    }
    let braced = link.brace ?? 0;
    for (const more of [c.block, chained?.block]) {
      if (!more) continue;
      const block = Math.max(1, more + rules.blockPlus - rules.blockLess) + braced;
      braced = 0;
      player.block = cap(player.block + block);
      events.push({ type: 'battleBlock', card: id, ...bar, block, total: player.block });
    }
    if (c.block || chained?.block) events.push(...provoke(id, bar));
    if (c.doubleBlock && player.block > 0) {
      const block = cap(player.block * 2) - player.block;
      player.block += block;
      events.push({ type: 'battleBlock', card: id, block, total: player.block });
    }
    for (const buff of ['ward', 'might', 'focus']) {
      if (!c[buff]) continue;
      player[buff] = cap(player[buff] + c[buff]);
      events.push({ type: 'battleBuff', card: id, buff, amount: c[buff], total: player[buff] });
    }
    if (c.mend && player.bleed > 0) {
      events.push({ type: 'battleMend', card: id, bleed: player.bleed });
      player.bleed = 0;
    }
    if (c.dodge) {
      player.dodge = cap(player.dodge + c.dodge);
      events.push({ type: 'battleDodge', card: id, dodge: c.dodge });
    }
    for (const more of [c.energy, chained?.energy]) {
      if (!more) continue;
      player.energy = cap(player.energy + more);
      events.push({ type: 'battleEnergy', card: id, energy: more });
    }
    if (c.attack) {
      // Twin Fang (`twinStrike`): the first card that strikes each turn strikes twice. A spell is not a strike:
      // the fang passes it by, as it does the bar, and waits for the first card that is one.
      const fanged = !bar && rules.twinStrike && !c.attack.spell;
      const twice = fanged && !player.twinUsed;
      if (fanged) player.twinUsed = true;
      const spec = specOf(c);
      player.struck = cap(player.struck + 1);
      const struck = [];
      // Attack's link: its more on the card's first hit, the first strike only.
      let edge = link.edge ?? 0;
      for (let round = 0; round < (twice ? 2 : 1); round++) {
        // Check health as each strike lands. An earlier kill can set off Embers.
        const targets = c.attack.all ? enemies : [enemyById(action.target)].filter(Boolean);
        for (const e of targets) {
          if (e.health <= 0) continue;
          events.push(...strike(e, edge ? { ...spec, edge } : spec, id, struck.includes(e), bar));
          edge = 0;
          if (!struck.includes(e)) struck.push(e);
          if (c.splash) events.push(...splash(c.splash, id, e.id));
        }
        // `others`: then every other enemy, with that bonus in place of the card's.
        if (c.attack.others !== undefined) {
          for (const e of enemies) {
            if (e.id === action.target || e.health <= 0) continue;
            events.push(...strike(e, specOf(c, c.attack.others), id, struck.includes(e), bar));
            if (!struck.includes(e)) struck.push(e);
          }
        }
      }
      if (c.leech && player.health > 0) {
        const drawn = events.reduce((n, e) => n + (e.type === 'battleStrike' ? e.damage : 0), 0);
        const healed = Math.min(drawn, player.maxHealth - player.health);
        player.health += healed;
        if (healed > 0) events.push({ type: 'battleHeal', card: id, healed, health: player.health, maxHealth: player.maxHealth });
      }
      // A countering enemy answers a card that strikes it, once, however many times it struck. A spell is not answered, nor a blow with reach.
      if (!c.attack.spell && !c.reach) for (const e of struck) events.push(...counterOf(e));
      for (const e of c.attack.all ? living() : [enemyById(action.target)].filter(Boolean)) {
        events.push(...afflict(e, c, id));
        events.push(...burstOn(e, c, id));
      }
    } else if (c.aim) {
      const e = enemyById(action.target);
      events.push(...afflict(e, c, id));
      events.push(...burstOn(e, c, id));
    }
    if (c.later) {
      for (const k of ['energy', 'draw', 'block']) player.next[k] = cap(player.next[k] + (c.later[k] ?? 0));
      events.push({ type: 'battleLater', card: id, ...c.later });
    }
    if (c.loud) {
      // Spell hush reduces the Wake noise of magic cards (never below 0).
      const baseLoud = Math.max(0, c.loud - (c.attack?.spell || c.school === 'magic' ? rules.spellHush : 0));
      // A hushed elite (data/elites.js): while it stands, the land hears twice as much.
      const hush = living().find((e) => e.affixes.includes('hushed'));
      // Under a vault (rule `loudMore`, data/battleModifiers.js) each loud card is that many times louder again.
      const loud = baseLoud * (hush ? AFFIXES.hushed.noise : 1) * (1 + rules.loudMore);
      if (loud > 0) {
        noise = Math.min(MAX_NOISE, noise + loud);
        // (`hushed`: the enemy that made it louder, so the scene can say so.)
        events.push({ type: 'battleNoise', card: id, noise: loud, total: noise, ...(hush ? { hushed: hush.id } : {}) });
      }
    }
    const toDraw = (c.draw ?? 0) + (chained?.draw ?? 0) + (firstFollowUp && rules.followUpDraw > 0 ? rules.followUpDraw : 0);
    if (toDraw) {
      const came = drawCards(toDraw);
      events.push({ type: 'battleDraw', card: id, drawn: came });
    }
    if (c.fleeAnywhere) events.push({ type: 'battleFled', card: id });
    if (c.exhaust && !spent) events.push({ type: 'battleExhausted', card: id });
    if (spent) events.push(spent);
    return events;
  }

  /** Play the card at `index` in hand (checked): kindled if it can be, with the links it uses. */
  function playCard(action) {
    const id = hand.splice(action.index, 1)[0];
    const written = defOf(id);
    (written.exhaust ? exhausted : discard).push(id);
    const events = [];
    // Kindled: it spends its Glow first, and plays with the overrides.
    const kindle = kindleNow(written, action.kindle);
    if (kindle) events.push(...glow(-written.kindled.glow, 'kindle', { card: id }));
    const c = kindle ? kindledAs(written) : written;
    // The links it uses, each once (judged before it counts).
    const edge = (edgeFor(c) ? rules.attackEdge : 0) + wickFor(c) + secondFor(c);
    const off = (freeFor(c) ? rules.guardFree : 0);
    const link = {
      ...(off > 0 ? { free: off } : {}),
      ...(edge > 0 ? { edge } : {}),
      ...(braceFor(c) ? { brace: rules.skillBrace } : {}),
    };
    // It counts towards the turn's cards, unless it is quick, free (Guard's link), or one of the fight's first that don't.
    const uncounted = freeFor(c) || spareFor(c);
    if (spareFor(c) && !freeFor(c)) player.spare = false;
    if (!c.quick && !uncounted) {
      if (player.firstUsed < rules.firstQuick) player.firstUsed += 1;
      else player.played = cap(player.played + 1);
    }
    if (uncounted) player.free = false;
    if (edgeFor(c)) player.edge = false;
    if (player.wick && !c.quick && !!c.attack && !c.attack.spell) player.wick = false;
    if (link.brace) player.brace = false;
    player.handPlays = cap(player.handPlays + 1);
    const paid = Math.max(0, c.cost - (link.free ?? 0));
    events.push(...resolveCardPlay(id, c, action, null, null, link));
    // Embers: the turn's second hand card, if it cost 2 or more.
    if (rules.secondGlow > 0 && player.handPlays === 2 && paid >= 2) events.push(...glow(rules.secondGlow, 'second', { card: id }));
    return events;
  }

  /** Play the charged pouch card at `index` from the side-belt (checked). */
  function playPouch(action) {
    const inst = charged[action.index];
    const id = inst.id;
    const c = BATTLE_CARDS[id];
    inst.charges -= 1;
    const spent = inst.charges === 0 ? { type: 'battleCardSpent', card: id, instance: action.index } : null;
    return resolveCardPlay(id, c, action, spent);
  }

  /** The player's effect (checked), for the actions that don't end the turn. */
  function applyPlayer(action) {
    switch (action.type) {
      case 'card': return playCard(action);
      case 'pouch': return playPouch(action);
      case 'attack': {
        // Not a card: free, uncounted, and a Twin Fang passes it by. It does strike: a Follow-up's cue, and answered.
        player.attacked = true;
        const e = enemyById(action.target);
        // (Riders judge the enemy as it stood before the blow.)
        const bleeding = e.bleed > 0;
        // Flaring: the Attack spends Glow, if there is enough, to strike harder (before the blow gives its own).
        const flare = rules.attackSpend > 0 && player.glow >= SPEND_GLOW;
        const spent = flare ? glow(-SPEND_GLOW, 'flaring') : [];
        const spec = flare ? { ...attackSpec(e), bonus: attackSpec(e).bonus + rules.attackSpend } : attackSpec(e);
        player.struck = cap(player.struck + 1);
        const hit = strike(e, spec, null, false, barAttack());
        const through = hit.some((ev) => ev.type === 'battleStrike' && ev.damage > 0);
        // (The Glow comes with the blow, before any answer to it. A spell or a Reaching Attack isn't answered.)
        const events = [...spent, ...hit, ...(rules.bothHands ? [] : glow(1, 'attack')), ...(spec.spell || rules.attackReach ? [] : counterOf(e))];
        if (e.health > 0 && player.health > 0) {
          const rider = (rule, status) => afflict(e, { [status]: rules[rule] }, null, { ...barAttack(), rider: rule });
          if (through && rules.attackBleed > 0 && !bleeding) events.push(...rider('attackBleed', 'bleed'));
          if (through && rules.attackBurn > 0) events.push(...rider('attackBurn', 'burn'));
          // (Prying Exposed only an enemy that held block, and so almost never: since 2026-12-20, any.)
          if (rules.attackExpose > 0) events.push(...rider('attackExpose', 'expose'));
        }
        if (rules.attackEdge > 0) player.edge = true;
        return events;
      }
      case 'guard': {
        player.guarded = true;
        // Lamplit: Guard spends Glow, if there is enough, for more block (before Guard gives its own).
        const lamp = rules.guardSpend > 0 && player.glow >= SPEND_GLOW;
        const spent = lamp ? glow(-SPEND_GLOW, 'lamplit') : [];
        const block = guardBlock() + (lamp ? rules.guardSpend : 0);
        player.block = cap(player.block + block);
        const events = [...spent, { type: 'battleBlock', card: null, ...barGuard(), block, total: player.block }];
        if (rules.guardWard > 0) {
          player.ward = cap(player.ward + rules.guardWard);
          events.push({ type: 'battleBuff', card: null, ...barGuard(), buff: 'ward', amount: rules.guardWard, total: player.ward });
        }
        if (player.spores > 0) {
          const brushed = Math.min(player.spores, SPORES_BRUSHED);
          player.spores -= brushed;
          events.push({ type: 'battleShaken', status: 'spores', amount: brushed, total: player.spores });
        }
        if (!rules.bothHands) events.push(...glow(1 + rules.guardGlow, 'guard'));
        if (rules.guardFree > 0) player.free = true;
        if (rules.guardParry > 0) player.parry = true;
        if (rules.guardSpare > 0) player.spare = true;
        return [...events, ...provoke(null, barGuard())];
      }
      case 'skill': {
        // The weapon's card, for Glow and no energy: the turn's bar action, uncounted, and it gives no Glow.
        const s = skillNow();
        player.skilled = true;
        const standing = living().length;
        // Bright: a Skill that strikes, not a spell, deals more on its first hit.
        const bright = rules.skillEdge > 0 && !!s.card.attack && !s.card.attack.spell ? { edge: rules.skillEdge } : {};
        const events = [...glow(-s.glow, 'skill', { card: s.id }), ...resolveCardPlay(s.id, s.card, action, null, barSkill(), bright)];
        // A Skill that fells an enemy gives Glow back; Echoing's Skill draws.
        if (rules.skillKillGlow > 0 && living().length < standing) events.push(...glow(rules.skillKillGlow, 'kill', { card: s.id }));
        if (rules.skillDraw > 0 && living().length > 0 && player.health > 0) {
          const drawn = drawCards(rules.skillDraw);
          if (drawn) events.push({ type: 'battleDraw', card: s.id, drawn });
        }
        if (rules.skillBrace > 0) player.brace = true;
        if (rules.skillWick > 0) player.wick = true;
        // Sigiled: the Skill also gives Ward.
        if (rules.skillWard > 0) {
          player.ward = cap(player.ward + rules.skillWard);
          events.push({ type: 'battleBuff', card: null, ...barSkill(), buff: 'ward', amount: rules.skillWard, total: player.ward });
        }
        return events;
      }
      case 'use': {
        player.energy -= USE_COST;
        player.pack[action.item] -= 1;
        if (player.pack[action.item] === 0) delete player.pack[action.item];
        used[action.item] = (used[action.item] ?? 0) + 1;
        const halved = rules.halfHeal.includes(action.item);
        const healed = Math.min(healUnder(rules, action.item), player.maxHealth - player.health);
        player.health += healed;
        return [{ type: 'battleUsed', item: action.item, healed, health: player.health, maxHealth: player.maxHealth, ...(halved ? { halved: true } : {}) }];
      }
      default:
        throw new Error(`unknown action ${action.type}`);
    }
  }

  /** Your turn begins: block and dodge are gone, you bleed, then energy and a new hand (`keep`: the hand indexes End turn kept). Returns its events. */
  function beginTurn(keep = []) {
    const events = [];
    // (Block isn't kept against an unbowed one: data/enemies.js `unbowed`.)
    if (!rules.keepBlock || living().some((e) => ENEMY_TYPES[e.type].unbowed)) player.block = 0;
    player.dodge = 0;
    player.twinUsed = false;
    player.struck = 0;
    player.attacked = false;
    player.guarded = false;
    player.skilled = false;
    player.dimmed = false;
    player.played = 0;
    player.free = false;
    player.edge = false;
    player.brace = false;
    player.wick = false;
    player.parry = false;
    player.spare = false;
    player.handPlays = 0;
    for (const e of enemies) { e.struck = 0; e.hurt = 0; }
    if (player.bleed > 0) {
      const damage = Math.min(player.health, player.bleed);
      player.health -= damage;
      player.bleed -= 1;
      events.push({ type: 'battleBleed', player: true, damage, health: player.health, maxHealth: player.maxHealth });
    }
    // Spores enough on you bloom (and those past that many are the start of the next bloom).
    if (player.spores >= SPORES_FULL && player.health > 0) {
      const damage = Math.min(player.health, SPORES_HARM);
      player.health -= damage;
      player.spores -= SPORES_FULL;
      events.push({ type: 'battleBloom', damage, health: player.health, maxHealth: player.maxHealth });
    }
    const numb = player.chill > 0 ? 1 : 0;
    player.chill -= numb;
    if (numb) events.push({ type: 'battleNumbed', left: player.chill });
    // What was set by for this turn (cards with `later`).
    const held = player.next;
    player.next = noNext();
    if (held.block) player.block = cap(player.block + held.block);
    player.energy = cap(energyFor(turn) + held.energy);
    // Unplayed cards go to the discard; Retain cards stay, and the cards kept, each in place of one drawn.
    const stays = [];
    let chosen = 0;
    hand.forEach((id, i) => {
      if (defOf(id).retain) stays.push(id);
      else if (keep.includes(i)) {
        stays.push(id);
        chosen += 1;
        events.push({ type: 'battleKeptCard', card: id });
      } else discard.push(id);
    });
    hand = stays;
    // (Past KEEP, a card kept doesn't take the place of one drawn: the Knotted cord.)
    drawCards(Math.max(0, handSize() + held.draw - numb - Math.min(chosen, KEEP)));
    if (held.energy || held.draw || held.block) events.push({ type: 'battleKept', ...held });
    return events;
  }

  /**
   * The numbers card `c` comes to now, before any enemy's armor, block or weakness:
   * `{ damage?, hits?, spell?, block?, ward? }` (`damage` each hit, with your attack and Might,
   * or a spell's power and your Focus; `block` with the fight's rules), or null.
   */
  function numbersOf(c) {
    const out = {};
    if (c.attack) {
      const spec = specOf(c);
      out.damage = spec.spell ? Math.max(1, spec.bonus + player.focus) : damageOf(player.attack + player.might + spec.bonus, 0);
      out.hits = spec.hits ?? 1;
      if (spec.spell) out.spell = true;
    }
    if (c.block) out.block = Math.max(1, c.block + rules.blockPlus - rules.blockLess);
    if (c.ward) out.ward = c.ward;
    return Object.keys(out).length ? out : null;
  }

  /** `act` (see there). `free`: the cost gates are not asked (`preview`'s copy; the energy it spends may fall below 0 there). */
  function run(action, free) {
    const v = check(action, free);
    if (!v.ok) return v;
    const events = [];
    const done = (o, ...more) => {
      outcome = o;
      events.push(...more);
      return { ok: true, events, outcome };
    };
    const won = () => done('won', { type: 'battleWon', loot: { ...loot } });
    const allDown = () => living().length === 0 && !waiting();

    if (action.type !== 'endTurn' && action.type !== 'flee') {
      // A fleeing card (Smoke Bomb) gets you away at once.
      const slipping = (action.type === 'card' && !!defOf(hand[action.index]).fleeAnywhere)
        || (action.type === 'pouch' && !!BATTLE_CARDS[charged[action.index].id].fleeAnywhere);
      events.push(...applyPlayer(action));
      events.push(...turnTo(events));
      if (slipping) return done('fled');
      // A counter may be the blow that ends it, on your own turn.
      if (player.health <= 0) return done('defeated', { type: 'battleDefeated' });
      if (allDown()) return won();
      return { ok: true, events, outcome };
    }

    // Energy left as the turn ends is light for the lantern, before the enemies act.
    if (action.type === 'endTurn' && player.energy > 0) events.push(...glow(1, 'energy'));
    events.push(...enemyPhase());
    if (player.health <= 0) return done('defeated', { type: 'battleDefeated' });
    // Bleed or thorns may fell the last enemy.
    if (allDown()) return won();
    // Flee: away, once the enemies have had their turn.
    if (action.type === 'flee') return done('fled', { type: 'battleFled' });
    turn = Math.min(MAX_TURNS, turn + 1);
    // W09: a hold lived through is won, whoever is still standing.
    if (hold && turn > hold.turns) return done('won', { type: 'battleHeld', turns: hold.turns }, { type: 'battleWon', loot: { ...loot } });
    if (hold) events.push(...arrive(living().length === 0));
    events.push(...beginTurn(action.keep ?? []));
    if (player.health <= 0) {
      const bloomed = events.some((e) => e.type === 'battleBloom');
      return done('defeated', { type: 'battleDefeated', ...(bloomed ? { spores: true } : { bleed: true }) });
    }
    showIntents();
    events.push({ type: 'battleTurn', turn, hand: hand.slice(), energy: player.energy });
    return { ok: true, events, outcome };
  }

  /** The card (or the bar's Attack, as a card) `action` plays, or null. */
  const playedBy = (action) => (action.type === 'card' ? (api.cardAt(action.index) && asPlayed(api.cardAt(action.index), action.kindle)) : action.type === 'pouch' ? api.pouchCardAt(action.index)
    : action.type === 'attack' ? { attack: rules.spellAttack > 0 ? { bonus: rules.spellAttack, spell: true } : BAR.attack } : action.type === 'skill' ? skillNow()?.card ?? null : null);

  /** The enemies' blows in `events`, as `preview` tells them: `{ total, by: { id: damage } }`, what reached your health. */
  function blowsIn(events) {
    const by = {};
    for (const ev of events) if ((ev.type === 'battleEnemyAttack' && !ev.counter) || ev.type === 'battleEmbers') by[ev.id] = (by[ev.id] ?? 0) + ev.damage;
    const bloom = events.find((ev) => ev.type === 'battleBloom')?.damage ?? 0;
    return { total: Object.values(by).reduce((n, d) => n + d, 0), by, ...(bloom ? { bloom } : {}) };
  }

  /** A pile's card for its list: `{ id, name, honed, kind, charges }` (`charges` null: the piles hold no charged cards). */
  const pileCard = (id) => ({ id, name: defOf(id).name, honed: !!defOf(id).honed, kind: isTechnique(id) ? 'technique' : 'gear', charges: null });

  const api = {
    seedNumber,
    origin: () => copy(origin),
    turn: () => turn,
    outcome: () => outcome,
    player: () => ({ ...player, pack: { ...player.pack }, next: { ...player.next } }),
    /**
     * The turn's allowance: `{ bar, verb, guard, both, attacked, guarded, skilled, attackOpen, guardOpen, skillOpen,
     * links, skill, glow, glowMax, dimmed, played, limit, free, keep }`. `both`: Attack and Guard may both be used
     * (`bothHands`); `attackOpen`, `guardOpen`, `skillOpen`: that bar action is still to be had this turn;
     * `links`: `{ free, edge, brace }`, the links waiting for a card.
     * `bar`: the bar action taken ('attack', 'guard', 'skill' or null); `verb`: what the Attack is called
     * (the weapon's); `guard`: the block Guard gives now; `skill`: the weapon's skill, `{ card, name, about,
     * glow, target }` (its card's id, name and line, the Glow it costs, whether it needs a target), or null
     * bare-handed; `glow` of `glowMax`; `dimmed`: a blow has already taken Glow this round; `played` of
     * `limit` cards that count; `free`: how many more of the fight's first cards won't count
     * (`rules.firstQuick`); `keep`: how many cards End turn may keep.
     */
    turnState: () => {
      const s = skillNow();
      return {
        bar: player.attacked ? 'attack' : player.guarded ? 'guard' : player.skilled ? 'skill' : null, verb: attackVerbOf(player.weapon), guard: guardBlock(),
        both: rules.bothHands > 0, attacked: player.attacked, guarded: player.guarded, skilled: player.skilled,
        attackOpen: !barTaken('attack'), guardOpen: !barTaken('guard'), skillOpen: !barTaken('skill'),
        links: { free: player.free, edge: player.edge, brace: player.brace, wick: player.wick, parry: player.parry, spare: player.spare },
        skill: s && { card: s.id, name: s.card.name, about: s.card.about, glow: s.glow, target: needsTarget(s.card) },
        glow: player.glow, glowMax: GLOW_MAX, dimmed: player.dimmed,
        played: player.played, limit: cardLimit(), free: Math.max(0, rules.firstQuick - player.firstUsed), keep: keepLimit(),
      };
    },
    /** Does an enemy hold you now (its `grip`)? */
    held: () => isHeld(),
    /** What the fight's loud cards have added so far: the land hears it when the fight is over. */
    noise: () => noise,
    /** The rules the battle is fought under (data/relics.js BATTLE_RULE_DEFAULTS). */
    rules: () => copyRules(rules),
    /** The card ids honed this expedition. */
    honed: () => honed.slice(),
    /**
     * W09: a hold's state, or null: `{ turns, left, waiting, next }` (turns
     * still to live through, counting this one; enemies still to come; the
     * turn the next of them arrives, or null).
     */
    hold: () => (hold ? {
      turns: hold.turns, left: Math.max(0, hold.turns - turn + 1), waiting: hold.reserve.length,
      next: hold.reserve.length ? Math.min(...hold.reserve.map((e) => e.arrive)) : null,
    } : null),
    /** W09: the enemies still to arrive in a hold (`[]` otherwise), each with its `arrive` turn. */
    reserve: () => (hold ? hold.reserve.map((e) => ({ ...e, home: copy(e.home), cracked: [...e.cracked] })) : []),
    /** The charged instances, by pouch index: `[{ id, charges }]` (0: spent). */
    charged: () => charged.map((c) => ({ id: c.id, charges: c.charges })),
    /** Side-belt pouch cards currently ready to play: `[{ index, id, name, about, cost, charges, maxCharges, target }]`. */
    pouchCards: () => charged.map((inst, index) => {
      const c = BATTLE_CARDS[inst.id];
      return { index, id: inst.id, name: c.name, about: c.about, cost: c.cost, charges: inst.charges, maxCharges: c.charges, target: needsTarget(c) };
    }).filter((c) => c.charges > 0),
    /** The charged card at side-belt `index` if ready to play, or null. */
    pouchCardAt: (index) => (Number.isInteger(index) && index >= 0 && index < charged.length && charged[index].charges > 0
      ? BATTLE_CARDS[charged[index].id] : null),
    /**
     * The hand as it plays: `[{ id, name, about, cost, charges, maxCharges, honed, target, quick, counts, retain,
     * kindle, free, edge, brace }]` (`charges` and `maxCharges` null: no hand card has any; `target`: it needs one;
     * `counts`: playing it now would count towards the turn's cards; `retain`: it stays in hand, so it is not one to
     * keep; `kindle`: the Glow it would spend to play kindled now, 0 if none; `free`, `edge`, `brace`: the
     * link it would use now, as its number: true, or the more it gets).
     */
    handCards: () => hand.map((id) => {
      const c = defOf(id);
      const k = kindleNow(c) ? c.kindled.glow : 0;
      const as = k ? kindledAs(c) : c;
      return {
        id, name: c.name, about: c.about, cost: c.cost, honed: !!c.honed, target: needsTarget(c),
        charges: null, maxCharges: null, quick: !!c.quick, counts: counts(c), retain: !!c.retain,
        kindle: k, free: freeFor(as) ? rules.guardFree : 0, edge: (edgeFor(as) ? rules.attackEdge : 0) + wickFor(as) + secondFor(as), brace: braceFor(as) ? rules.skillBrace : 0,
      };
    }),
    /** The card at hand `index` as it plays (data/battleCards.js; honed if honed), or null. */
    cardAt: (index) => (Number.isInteger(index) && index >= 0 && index < hand.length ? defOf(hand[index]) : null),
    /** Every enemy (fallen ones with health 0), with its shown intent. */
    enemies: () => enemies.map((e) => ({ ...e, home: copy(e.home), affixes: [...e.affixes], cracked: [...e.cracked], intent: e.intent && { ...e.intent } })),
    /**
     * Set every enemy's strength (the reserve's too) to what `strengthOf(enemy)` says, `{ attack, charge }`: the
     * Wake may cross a band later on the very turn a battle begins (systems/battleFlow.js createStrengthReaction).
     */
    matchStrength(strengthOf) {
      for (const e of [...enemies, ...(hold?.reserve ?? [])]) {
        const { attack, charge } = strengthOf(e);
        e.attack = attack;
        e.charge = charge;
      }
    },
    hand: () => hand.slice(),
    /** Cards in the draw pile, sorted by name so draw order is never revealed. */
    drawCards: () => draw.map(pileCard).sort((a, b) => a.name.localeCompare(b.name)),
    /** Cards in the discard pile (most recently discarded first). */
    discardCards: () => [...discard].reverse().map(pileCard),
    /** Cards exhausted for the rest of this battle (most recently exhausted first). */
    exhaustedCards: () => [...exhausted].reverse().map(pileCard),
    drawCount: () => draw.length,
    discardCount: () => discard.length,
    exhaustedCount: () => exhausted.length,
    /** What a win took: `{ item: n }` (rollLoot per enemy, by its home). */
    loot: () => ({ ...loot }),
    /** Consumables used: `{ item: n }`. */
    used: () => ({ ...used }),
    /**
     * What `action` (a card, the bar's Attack or the skill) would do to enemy `id` now, were it aimed there:
     * `{ damage, blocked, hits }`, or null (no such enemy, or it doesn't
     * strike it). For previews: a Twin Fang's second strike isn't counted.
     */
    previewOn(action, id) {
      const e = enemyById(id);
      if (!e || !action) return null;
      if (action.type === 'attack') return blowsOn(e, rules.attackSpend > 0 && player.glow >= SPEND_GLOW ? { ...attackSpec(e), bonus: attackSpec(e).bonus + rules.attackSpend } : attackSpec(e));
      const written = action.type === 'card' ? api.cardAt(action.index) : action.type === 'pouch' ? api.pouchCardAt(action.index)
        : action.type === 'skill' ? skillNow()?.card : null;
      const c = written && action.type === 'card' ? asPlayed(written, action.kindle) : written;
      if (!c?.attack) return null;
      const edge = action.type === 'card' ? (edgeFor(c) ? rules.attackEdge : 0) + wickFor(c) + secondFor(c) : action.type === 'skill' && rules.skillEdge > 0 && !c.attack.spell ? rules.skillEdge : 0;
      return blowsOn(e, edge > 0 ? { ...specOf(c), edge } : specOf(c));
    },
    /**
     * What `action` would do, by doing it on a copy: shown is dealt. The
     * battle is not changed and nothing random is used up.
     *
     * `{ ok: true, foes, you, coming, outcome }`:
     *  - `foes[id]`, for each enemy standing now: `damage` (its health before
     *    less after, so a Twin Fang's second strike, splash, bursts and thorns
     *    count; all it had, with `rises: true`, if it falls and gets up again), `after` (its health then), `lethal`, `sum` (the terms of the
     *    first strike on it, as `blowsOn` gives them, or null if none struck it)
     *    and `status` (`{ bleed: 2, … }`, what it was given);
     *  - `you`: `gained` (`block` and `ward` taken up), `recoil` (health lost
     *    to a counter, or to what bursts as it falls), `health` and `glow` (yours after the action: for End
     *    turn, after the enemies have acted), and `dimmed` if the lantern has already dimmed;
     *  - `coming`: the enemies' blows if the turn ended after it, `total` and
     *    `by[id]`, what gets past block, Ward and dodge in the order they act
     *    (`lethal`: the turn's end would be your last; `bloom`: what the spores
     *    on you would do as your next turn begins, if they would). A blow's event stops
     *    counting at your last health, so `full` is the blows past block with
     *    no such stop (`previewTurn`), for saying how far a lethal turn is
     *    from survivable. For End turn and Flee this is the action itself;
     *  - `outcome` after the action (null: the fight goes on).
     * A price not met (`noEnergy`, `cardLimit`, `barUsed`, `noGlow`: the
     * first that refuses it) is not asked on the copy: the preview is the
     * same, with `blocked: reason` (a skill short of Glow takes what Glow
     * there is). With nobody standing to strike (a
     * hold between its waves) there is `bare: true`, no `foes`, and
     * `numbers`, the card's before any armor (`numbersOf`; null if it has
     * none). Any other refusal is `{ ok: false, reason }`, as `check` gives it.
     */
    preview(action) {
      let v = check(action);
      const blocked = !v.ok && COST_GATES.includes(v.reason) ? v.reason : null;
      if (blocked) v = check(action, true);
      const price = blocked ? { blocked } : {};
      const bare = !v.ok && v.reason === 'noTarget' && living().length === 0;
      if (!v.ok && !bare) return v;
      const r = restoreBattle(api.serialize(), seedNumber);
      if (!r.ok) return { ok: false, reason: 'noPreview' };
      const twin = r.battle;
      const ending = action.type === 'endTurn' || action.type === 'flee';
      /** What ending the turn on the copy brings (nothing once the fight is over). */
      const comingOn = () => {
        if (twin.outcome()) return { total: 0, by: {}, full: 0, lethal: false };
        const full = twin.previewTurn().taken;
        const end = twin.act({ type: 'endTurn' });
        return { ...blowsIn(end.events), full, lethal: end.outcome === 'defeated' };
      };
      if (bare) {
        const c = playedBy(action);
        const numbers = c ? numbersOf(c) : null;
        return {
          ok: true, bare: true, numbers, foes: {},
          you: { gained: { block: numbers?.block ?? 0, ward: numbers?.ward ?? 0 }, recoil: 0, health: player.health, glow: player.glow },
          coming: comingOn(), outcome: null, ...price,
        };
      }
      const before = living().map((e) => ({ id: e.id, health: e.health }));
      const done = twin[FREE_ACT](action, !!blocked);
      const after = new Map(twin.enemies().map((e) => [e.id, e.health]));
      const foes = {};
      for (const e of before) {
        const left = after.get(e.id);
        foes[e.id] = { damage: e.health - left, after: left, lethal: left === 0, sum: null, status: {} };
      }
      // One that falls and gets up again (`unrested`) lost all it had.
      for (const ev of done.events) if (ev.type === 'battleEnemyRises' && foes[ev.id]) Object.assign(foes[ev.id], { damage: before.find((e) => e.id === ev.id).health, rises: true });
      const gained = { block: 0, ward: 0 };
      let recoil = 0;
      for (const ev of done.events) {
        if (ev.type === 'battleStrike') foes[ev.id].sum ??= ev.sum;
        else if (ev.type === 'battleStatus') foes[ev.id].status[ev.status] = (foes[ev.id].status[ev.status] ?? 0) + ev.amount;
        else if (ev.type === 'battleBlock') gained.block += ev.block;
        else if (ev.type === 'battleBuff' && ev.buff === 'ward') gained.ward += ev.amount;
        else if ((ev.type === 'battleEnemyAttack' && ev.counter) || (ev.type === 'battleEmbers' && !ending)) recoil += ev.damage;
      }
      const playerAfter = twin.player();
      const you = { gained, recoil, health: playerAfter.health, glow: playerAfter.glow, ...(playerAfter.dimmed ? { dimmed: true } : {}) };
      const coming = ending ? { ...blowsIn(done.events), full: api.previewTurn().taken, lethal: done.outcome === 'defeated' } : comingOn();
      return { ok: true, foes, you, coming, outcome: done.outcome, ...price };
    },
    /**
     * What `action` (a card, a pouch card, or the bar's Attack, Guard or Skill) is worth by itself, for a player who
     * wants steady numbers (ui/cardNumbers.js): as written, with your own stats and the rules of the fight (your gear,
     * mostly). Left out: Might and Focus gained in the fight, the block you hold, a link, Follow-up or kindling, and
     * everything about the enemy. `focus`: your Focus before the fight (systems/combat.js playerStats).
     * `{ damage?, hits?, spell?, block?, ward?, status? }` (`damage` each hit), or null.
     */
    plain(action, focus = 0) {
      if (action.type === 'guard') return { block: Math.max(1, BAR.guard.block + rules.guardPlus + rules.blockPlus - rules.blockLess) };
      const c = playedBy({ ...action, kindle: false });
      if (!c) return null;
      const out = {};
      if (c.attack) {
        const { bonus = 0, spell = false } = c.attack;
        out.damage = spell ? Math.max(1, bonus + focus + rules.startFocus) : damageOf(player.attack + bonus, 0);
        out.hits = c.attack.hits ?? 1;
        if (spell) out.spell = true;
      }
      if (c.block) out.block = Math.max(1, c.block + rules.blockPlus - rules.blockLess);
      if (c.ward) out.ward = c.ward;
      const status = {
        ...(c.bleed ? { bleed: c.bleed + rules.bleedPlus } : {}), ...(c.burn ? { burn: c.burn + rules.burnPlus } : {}),
        ...(c.expose ? { exposed: c.expose } : {}), ...(c.stagger ? { staggered: c.stagger } : {}), ...(c.lull ? { lulled: c.lull } : {}),
      };
      if (Object.keys(status).length) out.status = status;
      return Object.keys(out).length ? out : null;
    },
    /**
     * What the enemies' shown attacks would do to you if you ended the turn
     * now: `{ raw, taken, lethal }` (`raw`: with no block or dodge; `taken`:
     * past the block and dodge you hold; `lethal`: it would be your last).
     */
    previewTurn() {
      let { block, ward } = player; let dodge = player.dodge; let raw = 0; let taken = 0;
      for (const e of living()) {
        if (e.intent?.kind !== 'attack' || (e.intent.behind && e.block <= 0)) continue;
        const each = damageOf(attackOf(e, e.intent), player.defense);
        const hits = e.intent.hits ?? 1;
        raw += each * hits;
        if (dodge > 0) { dodge -= 1; continue; }
        for (let i = 0; i < hits; i++) {
          const soaked = e.intent.past ? 0 : Math.min(block, each);
          block -= soaked;
          const warded = e.intent.pastWard ? 0 : Math.min(ward, each - soaked);
          ward -= warded;
          taken += each - soaked - warded;
        }
      }
      return { raw, taken, lethal: taken >= player.health };
    },
    /**
     * What enemy `id` sends back at each card that strikes it, if it shows
     * a counter or is a vengeful elite: `{ each, taken }`, or null. `each`
     * is the answer with no block or dodge; `taken` is what of one answer
     * would get past the block, Ward and dodge you hold now (0: it is
     * covered, so a strike costs you nothing but block).
     */
    previewCounter(id) {
      const e = enemyById(id);
      const it = e ? answerOf(e) : null;
      if (!it) return null;
      const each = damageOf(attackOf(e, it), player.defense);
      return { each, taken: player.dodge > 0 || player.parry ? 0 : Math.max(0, each - player.block - player.ward) };
    },
    /**
     * What an enemy that watches you (data/enemies.js `watch`) would do for each answer, as things stand now:
     * `{ now, strike, guard, still }`, or null (it shows no such step). `now`: the answer it would give if the turn
     * ended here. Each: `{ kind, name, total, each, hits, past }` (`total` 0 if it is no blow), with no block or
     * dodge counted, and `next` (`{ name, total, each, hits }`) if it would bring a blow the turn after.
     */
    previewAnswers(id) {
      const e = enemyById(id);
      const it = e?.intent;
      if (!it?.answers) return null;
      const blow = (foe, step) => {
        const hits = step.hits ?? 1;
        const each = step.kind === 'attack' ? damageOf(attackOf(foe, step), player.defense) : 0;
        return { name: step.name ?? step.kind, total: each * hits, each, hits };
      };
      const pattern = patternOf(ENEMY_TYPES[e.type], e.health, e.maxHealth, e.cracked);
      const out = { now: it.answer };
      for (const a of ANSWERS) {
        const step = it.answers[a];
        // (What it shows next, as strong as this step leaves it and less staggered by a turn.)
        const next = step.stays ? null : pattern[(e.turns + 1) % pattern.length];
        const later = { ...e, rage: cap(e.rage + (step.rage ?? 0)), staggered: Math.max(0, e.staggered - 1) };
        out[a] = { kind: step.kind, ...blow(e, step), past: !!step.past, ...(next?.kind === 'attack' ? { next: blow(later, next) } : {}) };
      }
      return out;
    },
    /**
     * What enemy `id`'s shown attack would deal if you had no block or
     * dodge: `{ total, each, hits }`, or null (it shows no attack). A blow
     * from behind its ward also says `behind`, the block it still holds:
     * at 0 the ward is broken and nothing comes (`total` 0).
     */
    previewIntent(id) {
      const e = enemyById(id);
      if (e?.intent?.kind !== 'attack') return null;
      const hits = e.intent.hits ?? 1;
      if (e.intent.behind && e.block <= 0) return { total: 0, each: 0, hits, behind: 0 };
      const each = damageOf(attackOf(e, e.intent), player.defense);
      return { total: each * hits, each, hits, ...(e.intent.behind ? { behind: e.block } : {}) };
    },

    check: (action) => check(action),

    /**
     * Take one action. A card, a bar action or an item is played and the turn
     * goes on; End turn (and Flee) hands over to the enemies, who act on
     * their intents and show new ones, and the next hand is drawn. Refused
     * actions change nothing.
     * @returns {{ ok: true, events: object[], outcome: string | null } | { ok: false, reason: string }}
     */
    act: (action) => run(action, false),

    /**
     * Every action the player could take now, each passing `check`: cards
     * and pouch cards with each target, the bar (Attack on each enemy,
     * Guard, and the skill on each enemy if it needs one) while it is
     * unused and the skill's Glow is there, items, one plain End turn (what to keep is
     * the caller's to add: `keep`), and Flee.
     */
    options() {
      if (outcome) return [];
      const out = [];
      const targets = living().map((e) => e.id);
      hand.forEach((ref, index) => {
        const ts = needsTarget(defOf(ref)) ? targets : [undefined];
        for (const target of ts) {
          const a = { type: 'card', index, ...(target !== undefined ? { target } : {}) };
          if (check(a).ok) out.push(a);
        }
      });
      charged.forEach((inst, index) => {
        if (inst.charges <= 0) return;
        const ts = needsTarget(BATTLE_CARDS[inst.id]) ? targets : [undefined];
        for (const target of ts) {
          const a = { type: 'pouch', index, ...(target !== undefined ? { target } : {}) };
          if (check(a).ok) out.push(a);
        }
      });
      for (const target of targets) if (check({ type: 'attack', target }).ok) out.push({ type: 'attack', target });
      if (check({ type: 'guard' }).ok) out.push({ type: 'guard' });
      const s = skillNow();
      for (const target of s && needsTarget(s.card) ? targets : [undefined]) {
        const a = { type: 'skill', ...(target !== undefined ? { target } : {}) };
        if (check(a).ok) out.push(a);
      }
      for (const item of Object.keys(player.pack)) if (check({ type: 'use', item }).ok) out.push({ type: 'use', item });
      out.push({ type: 'endTurn' });
      if (check({ type: 'flee' }).ok) out.push({ type: 'flee' });
      return out;
    },

    /** Save form (plain JSON). The world seed is kept elsewhere by the game save. */
    serialize() {
      return saveForm();
    },

    [FREE_ACT]: run,
    [LIVE]: () => ({ origin, turn, shuffles, outcome, noise, player, enemies, draw, hand, discard, exhausted, loot, used, charged, honed, rules, hold }),
    [START]: () => {
      player.bleed = cap(rules.startBleed);
      player.ward = cap(rules.startWard);
      player.focus = cap(player.focus + rules.startFocus);
      player.glow = Math.min(GLOW_MAX, player.glow + rules.glowStart);
      player.energy = energyFor(1);
      showIntents();
      shuffle(draw);
      drawCards(handSize());
    },
  };

  /** The save form. */
  function saveForm() {
    const foe = (e) => ({ id: e.id, type: e.type, home: copy(e.home), health: e.health, maxHealth: e.maxHealth, attack: e.attack, charge: e.charge, affixes: [...e.affixes], cracked: [...e.cracked], ...(e.sealed ? { sealed: true } : {}) });
    return {
      version: BATTLE_SAVE_VERSION,
      origin: copy(origin),
      turn, shuffles, outcome,
      noise,
      player: { ...player, pack: { ...player.pack }, next: { ...player.next } },
      enemies: enemies.map((e) => ({
        ...foe(e), block: e.block, turns: e.turns, rage: e.rage, bleed: e.bleed, exposed: e.exposed, staggered: e.staggered,
        burn: e.burn, lulled: e.lulled, fury: e.fury, struck: e.struck ?? 0,
        grip: e.grip, thrown: e.thrown, risen: e.risen, hurt: e.hurt,
        intent: e.intent && { ...e.intent },
      })),
      draw: draw.slice(), hand: hand.slice(), discard: discard.slice(), exhausted: exhausted.slice(),
      loot: { ...loot }, used: { ...used },
      charged: charged.map((c) => ({ id: c.id, charges: c.charges })),
      honed: honed.slice(),
      rules: copyRules(rules),
      hold: hold && { turns: hold.turns, reserve: hold.reserve.map((e) => ({ ...foe(e), arrive: e.arrive })) },
    };
  }
  return api;
}

// ---------------------------------------------------------------- restoring

function bundleProblem(b, ok, name) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return `${name} must be an object`;
  for (const [id, n] of Object.entries(b)) {
    if (!ok(id)) return `${name} names unknown ${id}`;
    if (!Number.isSafeInteger(n) || n < 1) return `${name} ${id} must be a positive whole number`;
  }
  return null;
}

function intentProblem(it) {
  if (it === null) return 'a living enemy must show an intent';
  // What a shown step has beyond its pattern's: the answer it is, of which three, and whether its seal is cracked.
  const { answer, answers, cracked, ...step } = it && typeof it === 'object' ? it : {};
  if (answers !== undefined || answer !== undefined) {
    if (!ANSWERS.includes(answer) || stepProblem({ kind: 'watch', answers })) return 'enemy intent is unknown';
  }
  if (cracked !== undefined && (cracked !== true || !step.aspect)) return 'enemy intent is unknown';
  return stepProblem(step) ? 'enemy intent is unknown' : null;
}

/** Problem with a saved enemy's strength (`what`: "battle enemy" or "reserve enemy"), or null. */
function strengthProblem(e, what) {
  const def = ENEMY_TYPES[e.type];
  const ap = affixesProblem(e.affixes) ?? crackedProblem(e.cracked);
  if (ap) return `${what}: ${ap}`;
  if (e.sealed !== undefined && e.sealed !== true) return `${what}: sealed is true or left out`;
  // (The most any enemy of its type can have: the furthest tier's, as a site's guard.)
  const most = rankedHealth(Math.round((def.health + MAX_TIER_HEALTH) * GUARD.health), e.affixes);
  // (The least: one of a pack's, data/encounters.js PACK.)
  const own = ownNumbers(e.type);
  if (!Number.isSafeInteger(e.maxHealth) || e.maxHealth < (own ? def.health : Math.round(def.health * PACK.health)) || e.maxHealth > most) return `${what} maximum health is impossible`;
  if (!Number.isSafeInteger(e.attack) || e.attack < (own ? def.attack : Math.max(1, def.attack - PACK.attack))) return `${what} attack is impossible`;
  if (!Number.isSafeInteger(e.charge) || (def.charge ? e.charge < def.charge : e.charge !== 0)) return `${what} charge is impossible`;
  return null;
}

const smallCount = (n) => isCount(n) && n <= MAX_STATUS;

/**
 * Validate and rebuild a saved battle for world seed `seedNumber`. Never
 * throws, never changes its input.
 * @returns {{ ok: true, battle: object } | { ok: false, error: string }}
 */
export function restoreBattle(data, seedNumber) {
  try {
    return restoreChecked(data, seedNumber);
  } catch (err) {
    return { ok: false, error: `battle save could not be read: ${err?.message ?? err}` };
  }
}

function restoreChecked(data, seedNumber) {
  const fail = (error) => ({ ok: false, error });
  if (!Number.isInteger(seedNumber) || seedNumber < 0 || seedNumber > 0xffffffff) return fail('battle restore needs the world seed number');
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('battle save is not an object');
  if (data.version !== BATTLE_SAVE_VERSION) return fail(`unsupported battle save version ${data.version}`);
  if (!isHex(data.origin)) return fail('battle origin must be a hex');
  if (!isCount(data.turn) || data.turn < 1 || data.turn > MAX_TURNS) return fail('battle turn is impossible');
  if (!isCount(data.shuffles)) return fail('battle shuffle count must be a whole number');
  if (![null, 'won', 'fled', 'defeated'].includes(data.outcome)) return fail(`unknown battle outcome ${data.outcome}`);

  const p = data.player;
  if (!p || typeof p !== 'object') return fail('the battle has no player');
  if (!Number.isSafeInteger(p.maxHealth) || p.maxHealth < 1) return fail('player maximum health must be at least 1');
  if (!Number.isSafeInteger(p.health) || p.health < 0 || p.health > p.maxHealth) return fail('player health is impossible');
  if ((p.health === 0) !== (data.outcome === 'defeated')) return fail('player health does not fit the outcome');
  for (const k of ['attack', 'defense']) if (!isCount(p[k])) return fail(`player ${k} must be a whole number`);
  for (const k of ['block', 'dodge', 'bleed', 'energy', 'might', 'focus', 'ward']) if (!smallCount(p[k])) return fail(`player ${k} must be a small whole number`);
  if (!p.next || typeof p.next !== 'object' || Object.keys(p.next).sort().join() !== 'block,draw,energy' || !Object.values(p.next).every(smallCount)) return fail('what the player holds for next turn is impossible');
  if (!isCount(data.noise) || data.noise > MAX_NOISE) return fail('battle noise is impossible');
  if (typeof p.twinUsed !== 'boolean') return fail('player twinUsed must be true or false');
  // A save from before Follow-up has no `struck`: nothing struck yet this turn.
  if (p.struck !== undefined && !smallCount(p.struck)) return fail('player struck must be a small whole number');
  for (const k of ['attacked', 'guarded', 'skilled', 'dimmed', 'free', 'edge', 'brace']) if (typeof p[k] !== 'boolean') return fail(`player ${k} must be true or false`);
  if (!smallCount(p.handPlays)) return fail('player handPlays must be a small whole number');
  if (!isCount(p.chill) || p.chill > CHILL_MOST || !smallCount(p.spores)) return fail('what the land has laid on the player is impossible');
  if (!isCount(p.glow) || p.glow > GLOW_MAX) return fail('player glow is impossible');
  for (const k of ['played', 'firstUsed']) if (!smallCount(p[k])) return fail(`player ${k} must be a small whole number`);
  if (p.weapon === undefined || weaponProblem(p.weapon)) return fail('the weapon in hand is unknown');
  if (p.skilled && !skillOf(p.weapon)) return fail('a skill was used with no weapon in hand');
  // A save from before herbs were a material may have them in the pack: they stay in the inventory, out of the fight.
  if (p.pack && typeof p.pack === 'object' && !Array.isArray(p.pack) && Object.hasOwn(p.pack, 'herbs')) delete p.pack.herbs;
  const packErr = bundleProblem(p.pack, (id) => itemDef(id)?.kind === 'consumable', 'battle pack');
  if (packErr) return fail(packErr);

  if (!Array.isArray(data.enemies) || data.enemies.length === 0) return fail('a battle needs enemies');
  const ids = new Set();
  for (const e of data.enemies) {
    if (!e || typeof e !== 'object' || !Object.hasOwn(ENEMY_TYPES, e.type)) return fail('battle enemy is unknown');
    if (!Number.isSafeInteger(e.id) || ids.has(e.id)) return fail('battle enemy ids must be distinct integers');
    ids.add(e.id);
    if (!isHex(e.home)) return fail('a battle enemy has no home');
    const sp = strengthProblem(e, 'battle enemy');
    if (sp) return fail(sp);
    if (!Number.isSafeInteger(e.health) || e.health < 0 || e.health > e.maxHealth) return fail('battle enemy health is impossible');
    if (!isCount(e.turns) || e.turns > MAX_TURNS) return fail('battle enemy turns must be a whole number');
    for (const k of ['block', 'rage', 'bleed', 'exposed', 'staggered', 'burn', 'lulled', 'fury', 'grip', 'thrown', 'hurt']) if (!smallCount(e[k])) return fail(`battle enemy ${k} must be a small whole number`);
    if (typeof e.risen !== 'boolean' || (e.risen && ENEMY_TYPES[e.type].trait?.id !== 'unrested')) return fail('battle enemy risen is impossible');
    // (A battle saved before traits has no count of the cards that struck it this turn: none.)
    if (e.struck !== undefined && !smallCount(e.struck)) return fail('battle enemy struck must be a small whole number');
    if (e.health > 0 && data.outcome === null) {
      const ip = intentProblem(e.intent);
      if (ip) return fail(ip);
    }
  }
  // W09: a hold's reserve: enemies still to arrive, each on a later turn of the hold.
  const h = data.hold ?? null;
  if (h !== null) {
    if (!h || typeof h !== 'object' || !Number.isInteger(h.turns) || h.turns < 1 || h.turns > MAX_HOLD_TURNS) return fail('a hold has impossible turns');
    if (data.turn > h.turns + 1) return fail('the hold should be over');
    if (!Array.isArray(h.reserve)) return fail('a hold must list its reserve');
    for (const e of h.reserve) {
      if (!e || typeof e !== 'object' || !Object.hasOwn(ENEMY_TYPES, e.type)) return fail('reserve enemy is unknown');
      if (!Number.isSafeInteger(e.id) || ids.has(e.id)) return fail('battle enemy ids must be distinct integers');
      ids.add(e.id);
      if (!isHex(e.home)) return fail('a reserve enemy has no home');
      if (!Number.isInteger(e.arrive) || e.arrive <= data.turn - 1 || e.arrive > MAX_TURNS) return fail('a reserve enemy should have arrived');
      const sp = strengthProblem(e, 'reserve enemy');
      if (sp) return fail(sp);
      if (!Number.isSafeInteger(e.health) || e.health < 1 || e.health > e.maxHealth) return fail('reserve enemy health is impossible');
    }
  }
  const alive = data.enemies.filter((e) => e.health > 0).length;
  const waitingFor = h ? h.reserve.length : 0;
  if (data.outcome === null && alive === 0 && waitingFor === 0) return fail('the enemies left do not fit the outcome');
  if (data.outcome === 'won' && alive > 0 && !h) return fail('the enemies left do not fit the outcome');

  const honedErr = honedProblem(data.honed);
  if (honedErr) return fail(`battle ${honedErr}`);
  // Charged instances sit on the side-belt (a spent one at 0 charges): the piles hold gear cards and techniques only.
  const charged = data.charged;
  const chargedErr = chargedProblem(charged, 0);
  if (chargedErr) return fail(`battle ${chargedErr}`);
  for (const name of ['draw', 'hand', 'discard', 'exhausted']) {
    if (!Array.isArray(data[name])) return fail(`battle ${name} must list battle cards`);
    for (const ref of data[name]) {
      if (typeof ref === 'number') return fail(`battle ${name} holds a pouch card: they are played from the belt`);
      if (!battleCardDef(ref) || isChargedCard(ref)) return fail(`battle ${name} must list battle cards`);
    }
  }
  if (data.hand.length > MAX_HAND) return fail('battle hand is too big');
  const lootErr = bundleProblem(data.loot, (id) => !!itemDef(id), 'battle loot') ?? bundleProblem(data.used, (id) => itemDef(id)?.kind === 'consumable', 'battle used');
  if (lootErr) return fail(lootErr);

  const rules = data.rules;
  const rulesErr = rulesProblem(rules);
  if (rulesErr) return fail(rulesErr);
  if (p.firstUsed > (rules.firstQuick ?? 0)) return fail('player firstUsed is more than the rules give');
  // The bar: one action a turn, or Attack and Guard both under `bothHands`; the Skill always alone.
  if ([p.attacked, p.guarded, p.skilled].filter(Boolean).length > 1 && !((rules.bothHands ?? 0) > 0 && !p.skilled)) return fail('the bar was used more than the rules allow');
  // A link is set only by its bar action, under its rule.
  if (p.free && !((rules.guardFree ?? 0) > 0 && p.guarded)) return fail('player free has no Guard behind it');
  if (p.edge && !((rules.attackEdge ?? 0) > 0 && p.attacked)) return fail('player edge has no Attack behind it');
  if (p.brace && !((rules.skillBrace ?? 0) > 0 && p.skilled)) return fail('player brace has no Skill behind it');
  // (The wick and the riposte came later: a battle saved before them has neither.)
  for (const k of ['wick', 'parry', 'spare']) if (p[k] !== undefined && typeof p[k] !== 'boolean') return fail(`player ${k} must be true or false`);
  if (p.spare && !((rules.guardSpare ?? 0) > 0 && p.guarded)) return fail('player spare has no Guard behind it');
  if (p.wick && !((rules.skillWick ?? 0) > 0 && p.skilled)) return fail('player wick has no Skill behind it');
  if (p.parry && !((rules.guardParry ?? 0) > 0 && p.guarded)) return fail('player parry has no Guard behind it');

  const battle = buildBattle(stateFrom(data, seedNumber, copyRules(rules)));
  return { ok: true, battle };
}

/**
 * A copy of live battle `battle`, to play on without touching it (a bot's
 * look ahead). Built as restoreBattle builds a save, without its checks:
 * a live battle's own save is always sound. Never fails.
 */
export function cloneBattle(battle) {
  // Fast copy of live state: immutable fields (origin, rules, honed, enemy home/affixes/cracked) are shared.
  const live = battle[LIVE]();
  const p = live.player;
  const h = live.hold;
  const enemies = new Array(live.enemies.length);
  for (let i = 0; i < live.enemies.length; i++) {
    const e = live.enemies[i];
    enemies[i] = {
      id: e.id, type: e.type, home: e.home, health: e.health, maxHealth: e.maxHealth, attack: e.attack, charge: e.charge,
      affixes: e.affixes, cracked: e.cracked, ...(e.sealed ? { sealed: true } : {}),
      block: e.block, turns: e.turns, rage: e.rage, bleed: e.bleed, exposed: e.exposed, staggered: e.staggered,
      burn: e.burn, lulled: e.lulled, fury: e.fury, struck: e.struck,
      grip: e.grip, thrown: e.thrown, risen: e.risen, hurt: e.hurt,
      intent: e.intent ? { ...e.intent } : null,
    };
  }
  const charged = new Array(live.charged.length);
  for (let i = 0; i < live.charged.length; i++) {
    const c = live.charged[i];
    charged[i] = { id: c.id, charges: c.charges };
  }
  return buildBattle({
    seedNumber: battle.seedNumber,
    origin: live.origin,
    turn: live.turn,
    shuffles: live.shuffles,
    outcome: live.outcome,
    noise: live.noise,
    player: {
      health: p.health, maxHealth: p.maxHealth, attack: p.attack, defense: p.defense,
      block: p.block, dodge: p.dodge, bleed: p.bleed, energy: p.energy, twinUsed: p.twinUsed, struck: p.struck, pack: { ...p.pack },
      might: p.might, focus: p.focus, ward: p.ward, next: { ...p.next },
      attacked: p.attacked, guarded: p.guarded, played: p.played, firstUsed: p.firstUsed, weapon: p.weapon,
      glow: p.glow, dimmed: p.dimmed, skilled: p.skilled,
      free: p.free, edge: p.edge, brace: p.brace, handPlays: p.handPlays, wick: p.wick, parry: p.parry, spare: p.spare,
      chill: p.chill, spores: p.spores,
    },
    enemies,
    draw: live.draw.slice(), hand: live.hand.slice(), discard: live.discard.slice(), exhausted: live.exhausted.slice(),
    loot: { ...live.loot }, used: { ...live.used },
    charged,
    honed: live.honed,
    rules: live.rules,
    hold: h && { turns: h.turns, reserve: h.reserve.map((e) => ({ ...e })) },
  });
}

/** The state buildBattle takes, from save `data` (checked, or a live battle's own), with `rules` as given. */
function stateFrom(data, seedNumber, rules) {
  const p = data.player;
  const h = data.hold ?? null;
  const foe = (e) => ({ id: e.id, type: e.type, home: copy(e.home), health: e.health, maxHealth: e.maxHealth, attack: e.attack, charge: e.charge, affixes: [...e.affixes], cracked: [...e.cracked], ...(e.sealed ? { sealed: true } : {}) });
  return {
    seedNumber,
    origin: copy(data.origin),
    turn: data.turn,
    shuffles: data.shuffles,
    outcome: data.outcome,
    noise: data.noise,
    player: {
      health: p.health, maxHealth: p.maxHealth, attack: p.attack, defense: p.defense,
      block: p.block, dodge: p.dodge, bleed: p.bleed, energy: p.energy, twinUsed: p.twinUsed, struck: p.struck ?? 0, pack: { ...p.pack },
      might: p.might, focus: p.focus, ward: p.ward, next: { ...p.next },
      attacked: p.attacked, guarded: p.guarded, played: p.played, firstUsed: p.firstUsed, weapon: p.weapon,
      glow: p.glow, dimmed: p.dimmed, skilled: p.skilled,
      free: p.free, edge: p.edge, brace: p.brace, handPlays: p.handPlays, wick: !!p.wick, parry: !!p.parry, spare: !!p.spare,
      chill: p.chill, spores: p.spores,
    },
    enemies: data.enemies.map((e) => ({
      ...foe(e), block: e.block, turns: e.turns, rage: e.rage, bleed: e.bleed, exposed: e.exposed, staggered: e.staggered,
      burn: e.burn, lulled: e.lulled, fury: e.fury, struck: e.struck ?? 0,
      grip: e.grip, thrown: e.thrown, risen: e.risen, hurt: e.hurt,
      intent: e.intent ? { ...e.intent } : null,
    })),
    draw: data.draw.slice(), hand: data.hand.slice(), discard: data.discard.slice(), exhausted: data.exhausted.slice(),
    loot: { ...data.loot }, used: { ...data.used },
    charged: data.charged.map((c) => ({ id: c.id, charges: c.charges })),
    honed: data.honed.slice(),
    rules,
    hold: h && { turns: h.turns, reserve: h.reserve.map((e) => ({ ...foe(e), arrive: e.arrive })) },
  };
}
