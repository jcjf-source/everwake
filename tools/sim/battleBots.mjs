/**
 * The bots the battle labs play with (tools/sim/battles.mjs, cards.mjs).
 *
 *  - **spam** plays the way a bored player does: every attack it can pay
 *    for (the hardest-hitting first, on the weakest enemy), then whatever
 *    else is in hand with the energy left over, then the basic Strike,
 *    then End turn. It never looks at an intent.
 *  - **reader** tries every order of play its energy allows this turn,
 *    lets the enemies answer, and keeps the line that trades best (damage
 *    dealt against health lost, health counting double). It sees one turn
 *    ahead and no further.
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
 * Node only. Repeatable: battles are seeded and the bots have no
 * randomness of their own.
 */
import { createBattle, restoreBattle, BATTLE_ENERGY, BATTLE_HAND } from '../../src/systems/battle.js';
import { battleCardDef } from '../../src/data/battleCards.js';
import { ENEMY_TYPES } from '../../src/data/enemies.js';
import { rankedHealth } from '../../src/data/elites.js';
import { TIERS } from '../../src/data/expeditionTuning.js';

const MAX_ACTIONS = 400;
/** What a point of your own health is worth to the reader, in points of enemy health. */
const HEALTH_WEIGHT = 2;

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
 * `type:half` (it comes at half health).
 */
export function start(player, tier, foes, seed) {
  const t = TIERS.find((x) => x.id === tier);
  return createBattle({
    seedNumber: seed, origin: { q: seed % 97, r: (seed * 7) % 89 },
    player: { health: player.health, maxHealth: player.health, attack: player.attack, defense: player.defense, cards: { ...player.cards }, honed: [...(player.honed ?? [])] },
    enemies: foes.map((foe, i) => {
      const [name, ...affixes] = foe.split('!');
      const [type, hurt] = name.split(':');
      const maxHealth = rankedHealth(ENEMY_TYPES[type].health + t.health, affixes);
      return { id: i + 1, type, affixes, home: { q: i, r: seed % 13 }, maxHealth, health: hurt === 'half' ? Math.ceil(maxHealth / 2) : maxHealth, attack: ENEMY_TYPES[type].attack + t.damage };
    }),
  });
}

const living = (b) => b.enemies().filter((e) => e.health > 0);

/** Every attack first, then leftover block, then End turn. */
function spam(b) {
  const opts = b.options();
  const foes = living(b);
  const healthOf = (id) => foes.find((e) => e.id === id)?.health ?? 0;
  const attacks = opts.filter((a) => a.type === 'card' && b.cardAt(a.index).attack)
    .map((a) => ({ a, damage: a.target === undefined ? foes.reduce((n, e) => n + (b.previewOn(a, e.id)?.damage ?? 0), 0) : b.previewOn(a, a.target)?.damage ?? 0 }))
    .sort((x, y) => y.damage - x.damage || healthOf(x.a.target) - healthOf(y.a.target));
  if (attacks[0]) return attacks[0].a;
  const other = opts.find((a) => a.type === 'card');
  if (other) return other;
  const strikes = opts.filter((a) => a.type === 'strike').sort((x, y) => healthOf(x.target) - healthOf(y.target));
  return strikes[0] ?? { type: 'endTurn' };
}

const clone = (b) => restoreBattle(b.serialize(), b.seedNumber).battle;
const foeHealth = (b) => b.enemies().reduce((n, e) => n + e.health, 0);
const foeBleed = (b) => living(b).reduce((n, e) => n + e.bleed, 0);

/**
 * What a position holds beyond health traded, in points of enemy health
 * (a style's price list). `ctx`: `{ strikes, spells }`, how many cards
 * of each the deck holds, for what Might and Focus are worth to it.
 */
function held(x, ctx, style) {
  const p = x.player();
  let offence = Math.min(6, 0.6 * ctx.strikes) * p.might + Math.min(6, 1.2 * ctx.spells) * p.focus;
  let defence = p.ward;
  if (!x.outcome()) {
    // The new turn has begun: what was set by for it is already in hand.
    offence += 2.5 * (p.energy - BATTLE_ENERGY) + 1.2 * (x.hand().length - BATTLE_HAND);
    defence += 0.8 * p.block;
  }
  for (const e of living(x)) {
    offence += 0.8 * Math.min(e.health, 2 * e.burn) + 1.5 * Math.min(3, e.exposed);
    defence += 1.5 * e.lulled * (e.attack ?? 4) + 1.5 * Math.min(3, e.staggered);
  }
  return style.offence * offence + style.defence * defence;
}

/** The best line for this turn: every order of play, the enemies' answer, and the trade it makes (`extra`: more to count, a style's; `health`: what a point of its own health is worth). */
function reader(b, extra = null, health = HEALTH_WEIGHT) {
  const before = { foes: foeHealth(b), health: b.player().health };
  let best = { score: -Infinity, first: { type: 'endTurn' } };
  const seen = new Set();
  const value = (x) => {
    const o = x.outcome();
    return (before.foes - foeHealth(x)) + foeBleed(x) + (o === 'won' ? 40 : 0) - (o === 'defeated' ? 1000 : 0)
      - health * (before.health - x.player().health) + 6 * (b.enemies().filter((e) => e.health > 0).length - living(x).length)
      + (extra ? extra(x) : 0);
  };
  const walk = (x, first, depth) => {
    for (const a of x.options()) {
      if (a.type === 'flee' || a.type === 'use') continue;
      const y = clone(x);
      const r = y.act(a);
      if (!r.ok) continue;
      const f = first ?? a;
      if (a.type === 'endTurn' || y.outcome()) {
        const score = value(y);
        if (score > best.score) best = { score, first: f };
        continue;
      }
      // The same hand, energy and enemies reached another way is the same position.
      const p = y.player();
      const key = JSON.stringify([y.hand().slice().sort(), p.energy, p.block, p.dodge, p.health, p.ward, p.might, p.focus, p.next,
        y.enemies().map((e) => [e.health, e.block, e.bleed, e.exposed, e.staggered, e.burn, e.lulled])]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (depth < 8) walk(y, f, depth + 1);
    }
  };
  walk(b, null, 0);
  return best.first;
}

/** How many strikes and spells a deck (`{ cardId: n }`) holds. */
function deckShape(cards) {
  let strikes = 0; let spells = 0;
  for (const [id, n] of Object.entries(cards)) {
    const a = battleCardDef(id)?.attack;
    if (a?.spell) spells += n * (a.hits ?? 1);
    else if (a) strikes += n * (a.hits ?? 1);
  }
  return { strikes, spells };
}

const styled = (style) => (b, ctx) => reader(b, (x) => held(x, ctx, style), style.health);

export const BOTS = { spam, reader: (b) => reader(b), ...Object.fromEntries(Object.entries(STYLES).map(([name, style]) => [name, styled(style)])) };

/** One fight, played by bot `bot`: `{ outcome, lost, turns, noise }` (`lost`: health lost; `noise`: what its loud cards added). */
export function fight(bot, player, tier, foes, seed) {
  const b = start(player, tier, foes, seed);
  const ctx = deckShape(player.cards);
  for (let i = 0; i < MAX_ACTIONS && !b.outcome(); i++) {
    const r = b.act(BOTS[bot](b, ctx));
    if (!r.ok) throw new Error(`${bot} chose a refused action: ${r.reason}`);
  }
  return { outcome: b.outcome() ?? 'stuck', lost: player.health - b.player().health, turns: b.turn(), noise: b.noise() };
}
