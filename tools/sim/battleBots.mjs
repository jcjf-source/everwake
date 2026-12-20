/**
 * The bots the battle labs play with (tools/sim/battles.mjs, cards.mjs).
 *
 *  - **spam** plays the way a bored player does: the bar's Attack (on the
 *    weakest enemy), then every attack card it may play (the
 *    hardest-hitting first), then whatever else is in hand, until its two
 *    cards are played or its energy is gone, then End turn. It never
 *    Guards and never looks at an intent.
 *  - **reader** tries every order of play its turn allows (the bar, its
 *    two cards, the quick ones), lets the enemies answer, and keeps the
 *    line that trades best (damage dealt against health lost, health
 *    counting double). It sees one turn ahead and no further.
 *
 * Every bot ends its turn keeping what `keepOf` says: the costliest cards
 * left in hand, as many as the turn may keep, and none that costs nothing.
 * That is a floor, not good play, so what the labs say Keep is worth is a
 * lower bound.
 *
 * Every bot uses the weapon's Skill: spam whenever it can; the reader and
 * the styles weigh it like any other play, with a pip of Glow left over
 * priced at GLOW_PRICE. The reader also weighs playing a Kindled card as
 * written (`kindle: false`), to keep the Glow.
 *  - The three **styles** (STYLES: `attacker`, `neutral`, `defender`) are
 *    the reader with a price on what a turn leaves behind (Ward, Might and
 *    Focus, what is set by for next turn, Burn still to run, an enemy
 *    still asleep, Exposed or Staggered), so that a card which pays off
 *    later is played and can be measured. They differ in what they prize:
 *     - **attacker** counts a point of its own health as less than a
 *       point of the enemy's, and prizes what makes its blows land harder:
 *       it takes a hit to end the fight a turn sooner;
 *     - **defender** counts its health three times over and prizes what
 *       keeps it safe: it would sooner block than race;
 *     - **neutral** trades about evenly, a little careful of itself.
 *    A card all three rate is strong; one only the defender rates is a
 *    defensive card, not a strong one.
 *
 * **Healing items** (a fighter's `pack`, `{ item: n }`): every bot can use
 * them (1 energy each). Spam drinks the biggest heal it has at a third of
 * its health or less. The reader and the styles weigh an item like any other
 * play, but an item spent is priced at ITEM_PRICE of what it heals (it
 * would heal as much after the fight, for no energy), and above DRINK_AT of
 * their health at more than it heals: so they use one when the health
 * matters now, to live through what is coming or when they are badly hurt. `fight` reports what was used and
 * what it healed, so a lab can count it.
 *
 * Node only. Repeatable: battles are seeded and the bots have no
 * randomness of their own.
 */
import { createBattle, cloneBattle, BATTLE_ENERGY, BATTLE_HAND, NO_RULES, SPORES_FULL, SPORES_HARM } from '../../src/systems/battle.js';
import { GUARD } from '../../src/data/guards.js';
import { PACK } from '../../src/data/encounters.js';
import { battleCardDef, GLOW_MAX } from '../../src/data/battleCards.js';
import { itemDef } from '../../src/data/items.js';
import { ASPECT_IDS, ENEMY_TYPES } from '../../src/data/enemies.js';
import { rankedHealth } from '../../src/data/elites.js';
import { TIERS, GUARDIAN, KEEPERS } from '../../src/data/expeditionTuning.js';
import { PLAYER_BASE } from '../../src/entities/player.js';

const MAX_ACTIONS = 400;
/** What a pip of Glow held is worth to the reader and the styles, in points of enemy health. */
export const GLOW_PRICE = 1.5;
/**
 * The Glow a position is worth: GLOW_PRICE a pip, but nothing for the top GLOW_FREE pips (a turn's income,
 * about 2, would only spill over the cap) and nothing once the fight is over. A flat price made the bots
 * hoard: the reader ended most sword turns at the cap (balance review, 2026-12-08).
 */
const GLOW_FREE = 2;
const glowWorth = (x) => (x.outcome() ? 0 : GLOW_PRICE * Math.min(x.player().glow, GLOW_MAX - GLOW_FREE));
/** What a point of your own health is worth to the reader, in points of enemy health. */
const HEALTH_WEIGHT = 2;
/** What an item spent costs the reader, as a share of the health it heals (in its own health's worth). */
export const ITEM_PRICE = 0.9;
/**
 * What a point of attack an enemy gains for the rest of the fight costs the reader, in blows it expects to
 * take from it. Guard is free and provokes a bear like a block card: a bot that sees one turn ahead and
 * counts the block but not the rage would Guard itself to death.
 */
const RAGE_BLOWS = 2;
/** The bots heal at all only when this share of the item's heal is missing (so none is drunk at a scratch). */
const WORTH_USING = 0.5;
/**
 * Above this share of their health the reader and the styles price an item at LIVE_PRICE, more than it
 * heals: they drink only to live through the turn. An item costs 1 energy, and that used to hold it back;
 * with two cards a turn there is energy to spare most turns, and without this they would drink at every
 * chance (set so that they use about as many items a fight as they did before the bar).
 */
const DRINK_AT = 0.4;
const LIVE_PRICE = 1.02;
/** Spam drinks at this share of its health or less. */
const SPAM_DRINKS = 1 / 3;

/** What item `id` heals. */
const healOf = (id) => itemDef(id)?.heal ?? 0;
/** Is using item `id` worth looking at now? */
const worthUsing = (b, id) => {
  const p = b.player();
  return p.maxHealth - p.health >= WORTH_USING * healOf(id);
};
/** What the items used between two positions heal, in all (what they cost). */
const spent = (before, after) => Object.entries(after).reduce((n, [id, k]) => n + (k - (before[id] ?? 0)) * healOf(id), 0);

/**
 * How each style weighs a position: `health`, a point of its own health in
 * points of enemy health; `offence`, what it gives for Might, Focus, Burn,
 * Exposed and energy and cards in hand next turn; `defence`, for Ward,
 * block set by, sleep and Stagger.
 */
export const STYLES = Object.freeze({
  attacker: Object.freeze({ health: 0.7, offence: 1.3, defence: 0.6 }),
  neutral: Object.freeze({ health: 1.3, offence: 1, defence: 1 }),
  defender: Object.freeze({ health: 3, offence: 0.7, defence: 1.4 }),
});

/**
 * A battle of `player` ({ health, attack, defense, cards }) against `foes` in distance tier `tier`.
 * A foe is an enemy type id, an elite as `type!affix` ("wolf!enraged") or a champion as `type!affix!affix`
 * (data/elites.js). A rallying one's company is not added here: list it among the foes, each as
 * `type:half` (it comes at half health), and a site's guard (data/guards.js) as `type:guard`; one of a roaming
 * pack (data/encounters.js PACK) is `type:pack`. A guardian (data/enemies.js) keeps its own numbers whatever the
 * tier; `type:bandN` meets it with the Wake in band N (1 Stirring … 4 Breaking), which is what makes it stronger.
 * Two of the stair's seals are broken by then, so two of its marks are cracked: which is left whole goes round with
 * the seed, or `type:stone`, `:thorn`, `:iron` says. `type:cracked` has every seal broken, and `type:spare` a fifth off its health too.
 */
export function start(player, tier, foes, seed) {
  const t = TIERS.find((x) => x.id === tier);
  return createBattle({
    seedNumber: seed, origin: { q: seed % 97, r: (seed * 7) % 89 },
    player: {
      health: player.health, maxHealth: player.health, attack: player.attack, defense: player.defense, focus: player.focus ?? PLAYER_BASE.focus,
      cards: { ...player.cards }, honed: [...(player.honed ?? [])], pack: { ...(player.pack ?? {}) },
      // The weapon in hand: its Attack's verb and its Skill (`player.weapon`, an item id).
      ...(player.weapon ? { weapon: player.weapon } : {}),
    },
    // What the gear worn changes in the fight (`player.rules`, e.g. from tools/sim/battles.mjs --gear).
    rules: { ...NO_RULES, ...(player.rules ?? {}) },
    enemies: foes.map((foe, i) => {
      const [name, ...affixes] = foe.split('!');
      const [type, hurt] = name.split(':');
      const def = ENEMY_TYPES[type];
      if (def.guardian) {
        const band = /^band[1-4]$/.test(hurt ?? '') ? Number(hurt.slice(4)) : 0;
        const spare = hurt === 'spare';
        const broken = spare || hurt === 'cracked';
        const whole = broken ? null : ASPECT_IDS.includes(hurt) ? hurt : ASPECT_IDS[seed % ASPECT_IDS.length];
        return {
          id: i + 1, type, affixes: [], home: { q: i, r: seed % 13 }, maxHealth: def.health, health: def.health - (spare ? Math.round(def.health * KEEPERS.wardenHurt) : 0),
          attack: def.attack + band * GUARDIAN.attackPerBand, cracked: ASPECT_IDS.filter((a) => a !== whole),
        };
      }
      // A keeper of the stair's seals keeps its own numbers too (data/enemies.js `keeper`), and so does a country's lord.
      if (def.keeper || def.lord) return { id: i + 1, type, affixes: [], home: { q: i, r: seed % 13 }, maxHealth: def.health, health: def.health, attack: def.attack };
      const holds = hurt === 'guard';
      const packed = hurt === 'pack';
      const maxHealth = rankedHealth(Math.round((def.health + t.health) * (holds ? GUARD.health : packed ? PACK.health : 1)), affixes);
      return { id: i + 1, type, affixes, home: { q: i, r: seed % 13 }, maxHealth, health: hurt === 'half' ? Math.ceil(maxHealth / 2) : maxHealth, attack: def.attack + (packed ? -PACK.attack : t.damage + (holds ? GUARD.attack : 0)) };
    }),
  });
}

const living = (b) => b.enemies().filter((e) => e.health > 0);

/**
 * What the bots keep at End turn (`keep`, hand indexes): the costliest card left in hand, the first of them,
 * and none when all that is left costs nothing. Not a Retain card: it stays anyway.
 */
export function keepOf(b) {
  const n = b.turnState().keep;
  if (n < 1) return [];
  // The costliest first (the first of equals), as many as may be kept (KEEP + keepMore).
  return b.handCards().map((c, i) => ({ c, i })).filter(({ c }) => !c.retain && c.cost > 0)
    .sort((x, y) => y.c.cost - x.c.cost || x.i - y.i).slice(0, n).map(({ i }) => i).sort((x, y) => x - y);
}
/** End turn, keeping what `keepOf` says. */
export const endTurnOf = (b) => ({ type: 'endTurn', keep: keepOf(b) });

/** The Skill whenever it can, the Attack first, then attack cards, then any card, then End turn; but the biggest heal it has when low. */
function spam(b) {
  const opts = b.options();
  const p = b.player();
  if (p.health <= SPAM_DRINKS * p.maxHealth) {
    const drink = opts.filter((a) => a.type === 'use').sort((x, y) => healOf(y.item) - healOf(x.item))[0];
    if (drink) return drink;
  }
  const foes = living(b);
  const healthOf = (id) => foes.find((e) => e.id === id)?.health ?? 0;
  // The weapon's Skill, whenever there is Glow for it (on the weakest).
  const skill = opts.filter((a) => a.type === 'skill').sort((x, y) => healthOf(x.target) - healthOf(y.target))[0];
  if (skill) return skill;
  // The bar is free: the Attack first, on the weakest.
  const bar = opts.filter((a) => a.type === 'attack').sort((x, y) => healthOf(x.target) - healthOf(y.target))[0];
  if (bar) return bar;
  const attacks = opts.filter((a) => a.type === 'card' && b.cardAt(a.index).attack)
    .map((a) => ({ a, damage: a.target === undefined ? foes.reduce((n, e) => n + (b.previewOn(a, e.id)?.damage ?? 0), 0) : b.previewOn(a, a.target)?.damage ?? 0 }))
    .sort((x, y) => y.damage - x.damage || healthOf(x.a.target) - healthOf(y.a.target));
  if (attacks[0]) return attacks[0].a;
  const other = opts.find((a) => a.type === 'card');
  return other ?? endTurnOf(b);
}

// (A live battle's copy needs none of a save's checks: cloneBattle builds it as restoreBattle would, faster.)
const clone = (b) => cloneBattle(b);
const foeHealth = (b) => b.enemies().reduce((n, e) => n + e.health, 0);
const foeBleed = (b) => living(b).reduce((n, e) => n + e.bleed, 0);
/**
 * What the far country has laid on the bot (systems/battle.js Chill, Spores, a hold), in points of its own health, for
 * a bot that sees one turn ahead: a card fewer for each Chill, each Spore its share of a bloom, and a turn's energy
 * for a hold, most of it gone once the grip is nearly broken. Nothing in a fight that lays none.
 */
const laidOn = (b) => {
  if (b.outcome()) return 0;
  const p = b.player();
  const grip = living(b).reduce((n, e) => n + e.grip, 0);
  return 1.5 * p.chill + (SPORES_HARM / SPORES_FULL) * p.spores * 0.8 + (grip > 0 ? 1.5 + grip * 0.15 : 0);
};
/**
 * What a blow an enemy drew breath for (data/enemies.js `watch`, left `still`) will cost the turn after, in points of
 * the bot's own health: it is told a turn ahead, so a bot that sees one turn ahead has to be told of it too. A turn
 * spent on it stops about LOOMS_MET of it.
 */
const LOOMS_MET = 14;
const looms = (before, x) => (x.outcome() ? 0 : before.reduce((n, id) => {
  const e = living(x).find((f) => f.id === id);
  return n + (e && !e.intent.answers ? Math.max(0, (x.previewIntent(id)?.total ?? 0) - LOOMS_MET) : 0);
}, 0));
const foeRage = (b) => living(b).reduce((n, e) => n + e.rage, 0);

/**
 * What a position holds beyond health traded, in points of enemy health
 * (a style's price list). `ctx`: `{ strikes, spells }`, how many cards
 * of each the deck holds, for what Might and Focus are worth to it.
 */
function held(x, ctx, style) {
  const p = x.player();
  let offence = Math.min(6, 0.6 * ctx.strikes) * p.might + Math.min(6, 1.2 * ctx.spells) * p.focus;
  let defence = p.ward;
  // Glow left: what the Skill will do with it (or the lantern spent).
  const glow = glowWorth(x);
  if (!x.outcome()) {
    // The new turn has begun: what was set by for it is already in hand.
    offence += 2.5 * (p.energy - BATTLE_ENERGY) + 1.2 * (x.hand().length - BATTLE_HAND);
    defence += 0.8 * p.block;
  }
  for (const e of living(x)) {
    offence += 0.8 * Math.min(e.health, 2 * e.burn) + 1.5 * Math.min(3, e.exposed);
    defence += 1.5 * e.lulled * (e.attack ?? 4) + 1.5 * Math.min(3, e.staggered);
  }
  return glow + style.offence * offence + style.defence * defence;
}

/**
 * What the plain reader counts beyond the trade (step 3): Glow left at GLOW_PRICE a pip, and Focus and block
 * set by for next turn as the neutral style prices them, so a Skill, a kindled card and a Glow kept are weighed.
 */
function plainHeld(x, ctx) {
  const p = x.player();
  return glowWorth(x) + Math.min(6, 1.2 * (ctx?.spells ?? 0)) * p.focus + (x.outcome() ? 0 : 0.8 * p.block);
}

/** Compact fingerprint of a battle position for `reader`'s transposition table and turn-plan cache. */
function stateKey(y) {
  const p = y.player();
  const hand = y.hand().slice().sort().join(',');
  const next = p.next;
  let k = `${hand}|${p.energy},${p.block},${p.dodge},${p.health},${p.ward},${p.might},${p.focus},${next.energy},${next.draw},${next.block},${p.attacked ? 1 : 0},${p.guarded ? 1 : 0},${p.skilled ? 1 : 0},${p.played},${p.firstUsed},${p.struck},${p.glow},${p.dimmed ? 1 : 0},${p.free},${p.edge},${p.brace},${p.wick ? 1 : 0},${p.parry ? 1 : 0},${p.spare ? 1 : 0},${p.handPlays},${p.chill},${p.spores}|`;
  const used = y.used();
  for (const id in used) k += `${id}:${used[id]},`;
  const enemies = y.enemies();
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    k += `|${e.health},${e.block},${e.bleed},${e.exposed},${e.staggered},${e.burn},${e.lulled},${e.grip},${e.risen ? 1 : 0},${e.hurt},${e.rage},${e.intent?.answer ?? ''}`;
  }
  return k;
}

/** Per-battle turn-plan cache: `reader` searches the whole turn, so steps 2..N are reused when the state matches. */
const planCache = new WeakMap();
/** Per-battle `deckShape` cache for `readerChoice` (avoids calling `b.serialize()` on every action). */
const shapeCache = new WeakMap();

/** The best line for this turn: every order of play, the enemies' answer, and the trade it makes (`extra`: more to count, a style's; `health`: what a point of its own health is worth). */
function reader(b, extra = null, health = HEALTH_WEIGHT, allow = null, cacheKey = null) {
  const bp = b.player();
  const lowHealth = bp.health <= DRINK_AT * bp.maxHealth;
  if (cacheKey !== null) {
    const cached = planCache.get(b);
    if (cached && cached.turn === b.turn() && cached.cacheKey === cacheKey && cached.lowHealth === lowHealth
      && cached.idx < cached.line.length && cached.keys[cached.idx - 1] === stateKey(b)) {
      return cached.line[cached.idx++];
    }
  }
  const before = { foes: foeHealth(b), health: bp.health, used: b.used(), rage: foeRage(b) };
  // What an item spent this turn costs: hurt enough, a little less than it heals; else more, so only to live.
  const price = lowHealth ? ITEM_PRICE : LIVE_PRICE;
  const livingBefore = b.enemies().filter((e) => e.health > 0);
  const livingBeforeCount = livingBefore.length;
  const watching = livingBefore.filter((e) => e.intent?.answers).map((e) => e.id);
  const end0 = endTurnOf(b);
  let best = { score: -Infinity, first: end0, line: [end0], keys: [] };
  const seen = new Set();
  const value = (x) => {
    const o = x.outcome();
    return (before.foes - foeHealth(x)) + foeBleed(x) + (o === 'won' ? 40 : 0) - (o === 'defeated' ? 1000 : 0)
      - health * (before.health - x.player().health) + 6 * (livingBeforeCount - living(x).length)
      - health * price * spent(before.used, x.used())
      - health * RAGE_BLOWS * Math.max(0, foeRage(x) - before.rage)
      - health * laidOn(x)
      - (watching.length ? health * looms(watching, x) : 0)
      + (extra ? extra(x) : 0);
  };
  /** The options at `x`, and a Kindled card played as written beside each that would kindle. */
  const choices = (x, hand) => {
    const opts = x.options();
    let extraOpts = null;
    for (let i = 0; i < opts.length; i++) {
      const o = opts[i];
      if (o.type === 'card' && hand[o.index]?.kindle) {
        if (!extraOpts) extraOpts = [];
        extraOpts.push({ ...o, kindle: false });
      }
    }
    return extraOpts ? [...opts, ...extraOpts] : opts;
  };
  const rules = b.rules();
  const isPureBlock = (c) => !!c && !!c.block && !c.attack && !c.draw && !c.energy && !c.ward && !c.might
    && !c.focus && !c.dodge && !c.heal && !c.next && !c.burn && !c.bleed && !c.exposed && !c.staggered
    && !c.lull && !c.sunder && !c.kindle && !c.followUp && !c.glow && !c.fleeAnywhere;
  const pathActions = [];
  const pathKeys = [];
  const walk = (x, depth) => {
    const handIds = x.hand();
    const handDefs = x.handCards();
    const rawOpts = choices(x, handDefs);
    const xp = x.player();
    const foes = x.enemies();
    let blockUseful = !!rules.keepBlock;
    let livingCount = 0;
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i];
      if (e.health <= 0) continue;
      livingCount += 1;
      if (blockUseful && ENEMY_TYPES[e.type].unbowed) blockUseful = false;
      const ik = e.intent?.kind;
      if (!blockUseful && (ik === 'attack' || ik === 'counter' || e.intent?.answers)) blockUseful = true;
    }
    let foeSig = null;
    const sigOf = (id) => {
      if (livingCount <= 1) return id;
      if (!foeSig) {
        foeSig = new Map();
        for (let i = 0; i < foes.length; i++) {
          const e = foes[i];
          if (e.health <= 0) continue;
          foeSig.set(e.id, `${e.type},${e.health},${e.maxHealth},${e.block},${e.bleed},${e.exposed},${e.staggered},${e.burn},${e.lulled},${e.grip},${e.risen ? 1 : 0},${e.hurt},${e.rage},${e.attack},${e.affixes.join('.')},${e.cracked.join('.')},${e.intent?.kind ?? ''},${e.intent?.answer ?? ''}`);
        }
      }
      return foeSig.get(id) ?? id;
    };
    const guardUseless = !blockUseful && xp.spores === 0 && !rules.guardWard && !rules.guardFree && !rules.guardSpare && !rules.guardGlow
      && (rules.bothHands > 0 || xp.glow >= GLOW_MAX);
    const seenOpts = new Set();
    const opts = [];
    for (let i = 0; i < rawOpts.length; i++) {
      const o = rawOpts[i];
      if (o.type === 'flee') continue;
      if (o.type === 'use' && !worthUsing(x, o.item)) continue;
      if (allow && !allow(o)) continue;
      if (o.type === 'guard' && guardUseless) continue;
      if (!blockUseful && o.type === 'card' && isPureBlock(handDefs[o.index])) continue;
      // Deduplicate identical hand cards and symmetric enemy targets before cloning.
      if (o.type === 'card') {
        const tg = o.target !== undefined ? sigOf(o.target) : '';
        const ck = `c:${handIds[o.index]}:${o.kindle === false ? 0 : 1}:${tg}`;
        if (seenOpts.has(ck)) continue;
        seenOpts.add(ck);
      } else if (o.target !== undefined) {
        const tg = sigOf(o.target);
        const tk = `${o.type}:${o.index ?? ''}:${tg}`;
        if (seenOpts.has(tk)) continue;
        seenOpts.add(tk);
      }
      opts.push(o);
    }
    for (let i = 0; i < opts.length; i++) {
      const o = opts[i];
      const a = o.type === 'endTurn' ? endTurnOf(x) : o;
      // Below the root `x` is this walk's own copy, so its last option plays on it, saving a copy.
      const y = depth > 0 && i === opts.length - 1 ? x : clone(x);
      const r = y.act(a);
      if (!r.ok) continue;
      pathActions[depth] = a;
      if (a.type === 'endTurn' || y.outcome()) {
        const score = value(y);
        if (score > best.score) best = { score, first: pathActions[0], line: pathActions.slice(0, depth + 1), keys: pathKeys.slice(0, depth) };
        continue;
      }
      // The same hand, energy, bar, cards played and enemies reached another way is the same position.
      const key = stateKey(y);
      if (seen.has(key)) continue;
      seen.add(key);
      pathKeys[depth] = key;
      if (depth < 8) walk(y, depth + 1);
    }
  };
  walk(b, 0);
  if (cacheKey !== null && best.line.length > 1 && best.line.length <= 8) {
    planCache.set(b, { turn: b.turn(), cacheKey, lowHealth, line: best.line, keys: best.keys, idx: 1 });
  }
  return best.first;
}

/** How many strikes and spells a deck (`{ cardId: n }`) holds. */
export function deckShape(cards) {
  let strikes = 0; let spells = 0;
  for (const [id, n] of Object.entries(cards)) {
    const a = battleCardDef(id)?.attack;
    if (a?.spell) spells += n * (a.hits ?? 1);
    else if (a) strikes += n * (a.hits ?? 1);
  }
  return { strikes, spells };
}

/**
 * The styled reader's choice for a battle met in play (the expedition sim, tools/sim/policy.mjs), its deck counted
 * from the battle itself. Uses `held` (pricing Might, Ward, Burn, Exposed, Staggered, Lulled, and next-turn
 * energy/draw) with `styleName` ('defender', 'neutral', or 'attacker'). `allow(option)`: an option it may not
 * take is left out of the search (a pouch card being kept for a harder fight).
 */
export function readerChoice(b, allow = null, cacheKey = null, styleName = 'neutral') {
  let ctx = shapeCache.get(b);
  if (!ctx) {
    const s = b.serialize();
    const cards = {};
    for (const id of [...s.draw, ...s.hand, ...s.discard]) cards[id] = (cards[id] ?? 0) + 1;
    ctx = deckShape(cards);
    shapeCache.set(b, ctx);
  }
  const style = STYLES[styleName] ?? STYLES.neutral;
  const key = allow ? (cacheKey !== null ? `${styleName}:${cacheKey}` : null) : styleName;
  return reader(b, (x) => held(x, ctx, style), style.health, allow, key);
}

const styled = (name, style) => (b, ctx) => reader(b, (x) => held(x, ctx, style), style.health, null, name);

export const BOTS = { spam, reader: (b, ctx) => reader(b, (x) => plainHeld(x, ctx), HEALTH_WEIGHT, null, 'reader'), ...Object.fromEntries(Object.entries(STYLES).map(([name, style]) => [name, styled(name, style)])) };

/**
 * One fight, played by bot `bot`: `{ outcome, lost, turns, noise, used, healed, bar }` (`lost`: health lost, net of
 * healing; `noise`: what its loud cards added; `used`: items used, `{ item: n }`; `healed`: what they healed;
 * `bar`: `{ attack, guard, skill, kindled, kept, ends, energyLeft, turns }`, how often each was done, the cards
 * kept, the turns ended and the energy left over at them, and the turns played (`turns`: the fight's last turn
 * has no End turn when it is won, so a rate a turn is over `turns`, and energy left over `ends`).
 */
export function fight(bot, player, tier, foes, seed) {
  const b = start(player, tier, foes, seed);
  const ctx = deckShape(player.cards);
  let healed = 0;
  const bar = { attack: 0, guard: 0, skill: 0, kindled: 0, kept: 0, ends: 0, energyLeft: 0 };
  for (let i = 0; i < MAX_ACTIONS && !b.outcome(); i++) {
    const a = BOTS[bot](b, ctx);
    if (a.type === 'endTurn') { bar.ends += 1; bar.energyLeft += b.player().energy; bar.kept += a.keep?.length ?? 0; }
    if (a.type in bar && a.type !== 'kept') bar[a.type] += 1;
    const r = b.act(a);
    if (!r.ok) throw new Error(`${bot} chose a refused action: ${r.reason}`);
    for (const e of r.events) {
      if (e.type === 'battleUsed') healed += e.healed;
      if (e.type === 'battleGlow' && e.why === 'kindle') bar.kindled += 1;
    }
  }
  bar.turns = b.turn();
  return { outcome: b.outcome() ?? 'stuck', lost: player.health - b.player().health, turns: b.turn(), noise: b.noise(), used: b.used(), healed, bar };
}
