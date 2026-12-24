/**
 * Game actions: what the player can do, how each is validated, what it
 * changes, and how many turns it costs.
 *
 * An action is a plain object `{ type, ...params }`. Every definition has:
 *  - `cost`: turns taken when it succeeds: an integer ≥ 1, or 0 for an
 *    action that is not a turn (playing a card): the clock does not move
 *    and nothing reacts;
 *  - `validate(game, action)`: `{ ok: true }` or `{ ok: false, reason }`.
 *    It must not change anything, so an invalid action costs nothing;
 *  - `apply(game, action)`: the player's own effect, run only after a
 *    successful validation. It may return `{ events }` (plain data, see
 *    game.js), which come first in the turn's events.
 * The turn pipeline (game.js) runs them; nothing else should call `apply`.
 *
 * Inspecting a hex, planning or previewing a route, panning, zooming and
 * opening the map are not actions: they change only UI state and never take
 * a turn.
 *
 * Movement costs one turn per hex entered, whatever the terrain (decided in
 * Task 06). Since W06 a step, a Gather and an Interact also raise the Wake
 * (systems/wake.js), as part of their effect: a step by its terrain
 * `moveCost` (more on ground never walked, and past Breaking it costs
 * health too), a Gather by 1, an Interact (opening a site) by 3. Nothing is
 * refused for the Wake: it has no limit, only consequences.
 * Since G08 fights are battle scenes: while one runs (`game.battle`) only
 * the battle actions are accepted (`inBattle` otherwise), and Task 10's
 * on-map Attack, Defend and Flee are gone.
 * Since W03 a site's scene (`game.scene`, systems/sites.js) likewise
 * accepts only scene actions (choices, picks and the walk beyond the stair).
 * Inside a cave (`game.interior`, systems/interior.js) only the actions
 * marked `interior` are taken (`inside` otherwise): a step there, leaving,
 * waiting and the pack. A scene or a battle inside takes its own as ever.
 */
import { checkStep } from '../systems/movement.js';
import { groundOf } from '../systems/tools.js';
import { checkGather, gatherFrom } from '../systems/gathering.js';
import { checkInteract, interactWith, discoverIn } from '../systems/pois.js';
import { checkBattleAction, applyBattleAction } from '../systems/battleFlow.js';
import {
  checkUse, useItem, checkEquip, equipItem, checkUnequip, unequipSlot,
} from '../systems/items.js';
import { checkSetAside, setAsideCard, checkSlotRelicHere } from '../systems/deck.js';
import { enterCountry } from '../systems/lords.js';
import { checkReturn, returnHome, tierEnteredEvent } from '../systems/expedition.js';
import { chargeOf, payCharge, raiseWake, settleWake } from '../systems/wake.js';
import { WILDSONGS } from '../data/wildsongs.js';
import { checkWonder, playWonder } from '../systems/wonders.js';
import { checkSong, sing } from '../systems/wildsongs.js';
import { bandSpawns } from '../systems/bands.js';
import { checkDropCard, dropCard, checkSwapCard, swapCard } from '../systems/pouch.js';
import { checkChoose, chooseOption, checkPick, pickReward, sceneEvent } from '../systems/sites.js';
import { STAIR_LANDINGS } from '../data/events/pass.js';
import { checkHarbour, checkPass, crossStair } from '../systems/zoneTravel.js';
import { noteRule, slotRelic } from '../systems/relics.js';
import { relicDef } from '../data/relics.js';
import { checkProbe, probe } from '../systems/anomalies.js';
import { checkSearch, searchLead, checkRecover, recoverRemains } from '../systems/leads.js';
import { checkCamp, makeCamp } from '../systems/camp.js';
import { checkSecure, secureInsight } from '../systems/waystones.js';
import { checkAttack, withPack } from '../systems/enemies.js';
import { startBattle } from '../systems/battleFlow.js';
import { checkInteriorStep, interiorStep, checkLeave, leaveInterior } from '../systems/interior.js';
import { checkWinch, turnWinch } from '../systems/mechanisms.js';

/** @typedef {{ q: number, r: number }} Hex */

const isHex = (h) => !!h && Number.isInteger(h.q) && Number.isInteger(h.r);

export const ACTIONS = Object.freeze({
  fleet: Object.freeze({
    cost: 0,
    keepsSpare: true,
    validate: (game,a) => game.world.shipping?.fleetCheck(game,a) ? {ok:true} : {ok:false,reason:'noOption'},
    apply: (game,a) => game.world.shipping.fleetApply(game,a),
  }),
  /** Listen at the centre of a wonder, haul a chain, or sound a bell. */
  wonder: Object.freeze({
    cost: 1,
    validate: checkWonder,
    apply(game, action) {
      const events = playWonder(game, action);
      // All of the puzzle must be readable even on a foggy night.
      if (action.act === 'listen') events.push(...discoverIn(game, game.memory.reveal(game.player.position, 2).newly));
      return { events };
    },
  }),
  /** A Wildsong takes an outdoor turn. A return to a snowprint is a single jump, never a walk along the intervening ground. */
  sing: Object.freeze({
    cost: 1,
    validate: checkSong,
    apply(game, action) {
      const e = sing(game, action);
      const events = [e];
      if (e.recall) {
        const tier = tierEnteredEvent(game);
        const land = enterCountry(game);
        if (tier) events.push(tier);
        if (land) events.push(land);
      } else if (e.country === 'gloamwood') {
        const song = WILDSONGS.gloamwood;
        const { newly } = game.memory.reveal(e.at, song.radius[e.rank - 1]);
        e.revealed = newly.length;
        events.push(...discoverIn(game, newly), ...settleWake(game, song.settle[e.rank - 1], 'song'));
      }
      return { events };
    },
  }),
  /**
   * W11: throw a stone at a hex within ANOMALY.probeRange: `{ type: 'probe', at }`.
   * Costs 1 stone and a turn, but no Wake. Shows whether the hex is anomaly ground.
   */
  probe: Object.freeze({
    cost: 1,
    validate(game, action) {
      return checkProbe(game, action.at);
    },
    apply(game, action) {
      return { events: probe(game, action.at) };
    },
  }),
  /**
   * W12: search a revealed lead's site in reach: `{ type: 'searchLead', at }`.
   * A turn, and the Wake a site adds; its event opens (systems/leads.js).
   */
  searchLead: Object.freeze({
    cost: 1,
    validate: (game, action) => checkSearch(game, action.at),
    apply(game, action) {
      const charge = chargeOf(game, action);
      const events = searchLead(game, action.at);
      events.push(...payCharge(game, charge, 'site'));
      if (charge.whole > 0) events.push(...bandSpawns(game));
      return { events };
    },
  }),
  /**
   * W12: take back the pack, relics and insight left where you fell (every
   * set lying at `at`): `{ type: 'recoverRemains', at }`. A turn, no Wake.
   */
  recoverRemains: Object.freeze({
    cost: 1,
    validate: (game, action) => checkRecover(game, action.at),
    apply: (game, action) => ({ events: recoverRemains(game, action.at) }),
  }),
  /**
   * Make the insight earned so far safe from a fall, at an attuned waystone
   * in reach: `{ type: 'secureInsight', at }` (systems/waystones.js). A turn,
   * no Wake.
   */
  secureInsight: Object.freeze({
    cost: 1,
    validate: (game, action) => checkSecure(game, action.at),
    apply: (game, action) => ({ events: secureInsight(game, action.at) }),
  }),
  /**
   * Set on the enemy on a neighbouring hex: `{ type: 'attack', at }`. The
   * fight starts at once (systems/battleFlow.js startBattle), with every
   * hunting enemy near enough joining as usual. For the beasts that are wary
   * of you and will not start it themselves (systems/enemies.js shiesFrom).
   * A site's guard is fought by using its site instead.
   */
  attack: Object.freeze({
    cost: 1,
    validate(game, action) {
      if (!isHex(action.at)) return { ok: false, reason: 'badTarget' };
      return checkAttack(game, action.at);
    },
    apply(game, action) {
      const enemy = game.enemies.at(action.at);
      return { events: [{ type: 'enemyChallenged', id: enemy.id, enemy: enemy.type, at: { q: action.at.q, r: action.at.r } }, ...startBattle(game, withPack(game, [enemy]))] };
    },
  }),
  /**
   * Step to an adjacent walkable hex that no enemy stands on: `{ type: 'move', to }`.
   * The first step this expedition into a distance tier further out reports
   * `tierEntered` (G10); into another country, `countryEntered` (systems/lords.js).
   */
  move: Object.freeze({
    cost: 1,
    validate(game, action) {
      if (!isHex(action.to)) return { ok: false, reason: 'badTarget' };
      const v = checkStep(game.player, groundOf(game), action.to); // W13: the tools' ground
      if (v.ok && game.enemies?.at(action.to)) return { ok: false, reason: 'occupied' };
      return v;
    },
    apply(game, action) {
      // W06: charged by the ground as it was before this step marks it walked (core/game.js step 5).
      const charge = chargeOf(game, action);
      game.player.position = { q: action.to.q, r: action.to.r };
      const entered = tierEnteredEvent(game);
      const land = game.expedition?.status === 'active' ? enterCountry(game) : null;
      return { events: [...(entered ? [entered] : []), ...(land ? [land] : []), ...payCharge(game, charge, 'travel')] };
    },
  }),
  /**
   * Gather from the resource node at `at` (own hex or a neighbour):
   * `{ type: 'gather', at }`. Takes one gather from the node and adds its
   * yield to the inventory; the depletion is a persistent world change.
   */
  gather: Object.freeze({
    cost: 1,
    validate(game, action) {
      if (!isHex(action.at)) return { ok: false, reason: 'badTarget' };
      const v = checkGather(game, action.at);
      return v.ok ? { ok: true } : v;
    },
    apply(game, action) {
      const charge = chargeOf(game, action);
      return { events: [gatherFrom(game, action.at), ...payCharge(game, charge, 'gather')] };
    },
  }),
  /**
   * Use the point of interest at `at` (own hex or a neighbour): search
   * ruins, a camp or a cave, open a chest, read a shrine:
   * `{ type: 'interact', at }`. One turn for every type, like gathering;
   * each use is a persistent world change. It raises the Wake by WAKE.site
   * (W06), and from Restless on, an extra enemy appears beyond sight
   * (systems/bands.js bandSpawns).
   */
  interact: Object.freeze({
    cost: 1,
    validate(game, action) {
      if (!isHex(action.at)) return { ok: false, reason: 'badTarget' };
      const v = checkInteract(game, action.at);
      return v.ok ? { ok: true } : v;
    },
    apply(game, action) {
      const charge = chargeOf(game, action);
      const events = interactWith(game, action.at);
      events.push(...payCharge(game, charge, 'site'));
      if (charge.whole > 0) events.push(...bandSpawns(game));
      return { events };
    },
  }),
  /**
   * Inside a cave (systems/interior.js): step to a hex of floor beside the
   * wanderer, `{ type: 'interiorMove', to }` (`to` a hex of the cave's own
   * map). Not a turn, and no Wake. Stepping into a chamber not yet opened opens
   * its scene.
   */
  interiorMove: Object.freeze({
    cost: 0,
    interior: true,
    validate: (game, action) => checkInteriorStep(game, action.to),
    apply: (game, action) => ({ events: interiorStep(game, action.to).events }),
  }),
  /** Come out of the cave, from its mouth: `{ type: 'interiorLeave' }`. Not a turn. */
  interiorLeave: Object.freeze({
    cost: 0,
    interior: true,
    validate: (game) => checkLeave(game),
    apply: (game) => ({ events: leaveInterior(game).events }),
  }),
  /**
   * Inside a ruin, on its winch or beside it: turn it, and every gate of the
   * place is up for good: `{ type: 'turnWinch' }` (systems/mechanisms.js).
   * A turn, and WINCH.wake Wake; while the place comes down, a step of the fall too, as any turn there is.
   */
  turnWinch: Object.freeze({
    cost: 1,
    interior: true,
    validate: (game) => checkWinch(game),
    apply: (game) => ({ events: turnWinch(game) }),
  }),
  /** Use one consumable (herbs, food, rations, a potion) to heal: `{ type: 'use', item }` (systems/items.js). */
  use: Object.freeze({
    cost: 1,
    interior: true,
    validate: (game, action) => checkUse(game, action.item),
    apply: (game, action) => ({ events: useItem(game, action.item) }),
  }),
  /** Wear a carried weapon or armor: `{ type: 'equip', item }`. What it replaces is carried again. */
  equip: Object.freeze({
    cost: 1,
    interior: true,
    validate(game, action) {
      const v = checkEquip(game, action.item);
      return v.ok ? { ok: true } : v;
    },
    apply: (game, action) => ({ events: equipItem(game, action.item) }),
  }),
  /** Take off what is worn in a slot: `{ type: 'unequip', slot }` (one of data/items.js SLOTS). */
  unequip: Object.freeze({
    cost: 1,
    interior: true,
    validate: (game, action) => checkUnequip(game, action.slot),
    apply: (game, action) => ({ events: unequipSlot(game, action.slot) }),
  }),
  /**
   * End the expedition by returning (Task 12): `{ type: 'return' }`, on
   * sanctuary ground once the expedition has taken a turn. The pack is kept
   * for the next expedition; the pipeline finishes the expedition and files
   * its report (systems/expedition.js).
   */
  return: Object.freeze({
    cost: 1,
    validate: (game) => checkReturn(game),
    apply: (game) => ({ events: returnHome(game) }),
  }),
  /**
   * Battle (G08, systems/battleFlow.js): play the battle card at `card` in
   * the battle hand, `{ type: 'battlePlay', card, target?, kindle? }` (`target`
   * an enemy id; `kindle: false`: a Kindled card plays as written, keeping its Glow). One turn, no
   * Wake; only while a battle is running. The world's reactions do not
   * run (`battle: true`): the battle's enemies act inside it.
   */
  battlePlay: Object.freeze({
    cost: 1,
    battle: true,
    validate: (game, action) => checkBattleAction(game, action),
    apply: (game, action) => ({ events: applyBattleAction(game, action) }),
  }),
  /**
   * A basic battle action, always there whatever the hand:
   * `{ type: 'battleBasic', kind: 'attack', target }`, `{ kind: 'guard' }` or
   * `{ kind: 'skill', target? }` (the bar: one of them a turn, or Attack and
   * Guard both with a Twin-wick charm; the weapon's skill costs Glow), `{ kind: 'use', item }`,
   * `{ kind: 'endTurn', keep?: [index] }` (`keep`: the hand card to hold on
   * to) or `{ kind: 'flee' }` (the enemies act first).
   * As battlePlay.
   */
  battleBasic: Object.freeze({
    cost: 1,
    battle: true,
    validate: (game, action) => checkBattleAction(game, action),
    apply: (game, action) => ({ events: applyBattleAction(game, action) }),
  }),
  /**
   * Make camp (systems/camp.js): `{ type: 'camp' }`, once an expedition.
   * Not a turn (cost 0): the Wake it raises is its price, and its scene
   * opens at once.
   */
  camp: Object.freeze({
    cost: 0,
    validate: (game) => checkCamp(game),
    apply: (game) => ({ events: makeCamp(game) }),
  }),
  /**
   * Drop the charged battle card at `index` in the pouch (G11, the Pack
   * dialog): `{ type: 'dropCard', index, card }` (`card`: its id, so a stale
   * button cannot drop another). Not a turn (cost 0): no time passes, no
   * Wake, nothing reacts; it is still logged and saved. Refused in a
   * battle (`inBattle`) like any other non-battle action.
   */
  dropCard: Object.freeze({
    cost: 0,
    keepsSpare: true,
    interior: true,
    validate: (game, action) => checkDropCard(game, action.index, action.card),
    apply: (game, action) => ({ events: dropCard(game, action.index) }),
  }),
  /**
   * A charged card was found with the pouch full (systems/pouch.js
   * `spareOffer`): put it in the place of the one at `index`, or leave it
   * (`index: null`): `{ type: 'swapCard', index, card, out }` (`card` and
   * `out`: the ids of the two, so a stale button cannot swap others). Not a
   * turn, like dropping one; taken during a scene too, as the find may be a
   * scene's. Any action not marked `keepsSpare`, or a scene's or a battle's
   * own, walks away from the card (core/game.js).
   */
  swapCard: Object.freeze({
    cost: 0,
    scene: true,
    interior: true,
    validate: (game, action) => checkSwapCard(game, action.index, action.card, action.out),
    apply: (game, action) => ({ events: swapCard(game, action.index) }),
  }),
  /**
   * Take option `option` of the scene in front of the player (W03,
   * systems/sites.js): `{ type: 'eventChoose', option }`. Not a turn
   * (cost 0): no time passes, no Wake, nothing reacts; it is still
   * logged and saved. While a scene is up it is the only action accepted
   * (`inScene` otherwise), unless the scene started a battle.
   */
  eventChoose: Object.freeze({
    cost: 0,
    scene: true,
    validate: (game, action) => checkChoose(game, action.option),
    apply: (game, action) => ({ events: chooseOption(game, action.option) }),
  }),
  // A checkpoint on the walk beyond the Warden. As with the scene itself,
  // nothing on the far side of the door takes a turn.
  stairStep: Object.freeze({
    cost: 0,
    scene: true,
    validate: (game) => sceneEvent(game)?.id === 'stairDescent' && (game.scene.landing ?? 0) < STAIR_LANDINGS.length - 1
      ? { ok: true } : { ok: false, reason: 'noOption' },
    apply(game) {
      game.scene.landing = (game.scene.landing ?? 0) + 1;
    },
  }),
  /** Only the overlook leads out. Anywhere on the sheltered island leads back. */
  enterHarbour: Object.freeze({ cost: 0, scene: true, validate: checkHarbour, apply: crossStair }),
  backToPass: Object.freeze({ cost: 0, keepsSpare: true, validate: checkPass, apply: crossStair }),
  /**
   * Take choice `choice` of the reward pick in front of the player (W04,
   * systems/sites.js), or nothing (`choice: null`):
   * `{ type: 'eventPick', choice }`. Like eventChoose: not a turn, and
   * while a pick is up it is the scene's only action.
   */
  eventPick: Object.freeze({
    cost: 0,
    scene: true,
    validate: (game, action) => checkPick(game, action.choice),
    apply: (game, action) => ({ events: pickReward(game, action.choice) }),
  }),
  /**
   * Slot (`slotted: true`) or unslot (`false`) the relic at `index` of
   * those carried (W04, systems/relics.js; the Pack dialog):
   * `{ type: 'slotRelic', index, relic, slotted }` (`relic`: its id, so a
   * stale button cannot move another). Not a turn (cost 0), like dropping a
   * card; refused in a battle or a scene like any other action, and
   * anywhere but the places where the deck may be changed (systems/deck.js
   * checkSlotRelicHere). One that starts an expedition at some Wake
   * (`startWake`) brings the Wake up to it when slotted after setting out.
   */
  slotRelic: Object.freeze({
    cost: 0,
    keepsSpare: true,
    interior: true,
    validate: (game, action) => checkSlotRelicHere(game, action.index, action.relic, action.slotted),
    apply(game, action) {
      const events = slotRelic(game, action.index, action.slotted);
      const owed = action.slotted ? (relicDef(action.relic ?? events[0].relic).rules.startWake ?? 0) - game.expedition.wake : 0;
      if (owed > 0) events.push(...raiseWake(game, owed, 'relic'), ...noteRule(game, 'startWake'));
      return { events };
    },
  }),
  /**
   * Set one copy of `card` aside (`aside: true`) or bring one back (`aside: false`)
   * during an expedition (systems/deck.js): `{ type: 'setAside', card, aside }`.
   * Not a turn (cost 0); allowed at a camp, attuned waystone, fallen keep, lair,
   * pass, or sanctuary. Up to ASIDE_MAX cards may be set aside at once.
   */
  setAside: Object.freeze({
    cost: 0,
    keepsSpare: true,
    interior: true,
    validate: (game, action) => checkSetAside(game, action.card, action.aside),
    apply: (game, action) => ({ events: setAsideCard(game, action.card, action.aside) }),
  }),
  /**
   * Stay put and let a turn pass: `{ type: 'wait' }`. It raises no Wake,
   * and lowers none either (W06): there is no waiting the Wake out.
   */
  wait: Object.freeze({
    cost: 1,
    interior: true,
    validate: () => ({ ok: true }),
    apply() {},
  }),
});

/**
 * Validate an action without changing anything.
 * @returns {{ ok: true, def: object } | { ok: false, reason: string }}
 */
export function validateAction(game, action) {
  if (!action || typeof action !== 'object') return { ok: false, reason: 'badAction' };
  const def = Object.hasOwn(ACTIONS, action.type) ? ACTIONS[action.type] : null;
  if (!def) return { ok: false, reason: 'unknownAction' };
  // Between expeditions (after a return or a defeat) nothing happens in the
  // world until the player sets out again (core/game.js setOut).
  if (game.expedition && game.expedition.status !== 'active') return { ok: false, reason: 'noExpedition' };
  if (game.ship && (!game.ship.shore || game.ship.battle) && action.type!=='fleet') return { ok:false,reason:'atSea' };
  if (game.ship?.below && action.type!=='fleet') return { ok:false,reason:'inside' };
  // While a battle is running (G08) only battle actions are taken.
  if (game.battle && !def.battle) return { ok: false, reason: 'inBattle' };
  // While a site's scene is up (W03) only its options are taken.
  if (!game.battle && game.scene && !def.scene) return { ok: false, reason: 'inScene' };
  // Inside a cave (systems/interior.js) only what can be done there is taken.
  if (!game.battle && !game.scene && game.interior && !def.interior) return { ok: false, reason: 'inside' };
  const v = def.validate(game, action);
  if (!v.ok) return { ok: false, reason: v.reason };
  return { ok: true, def };
}
