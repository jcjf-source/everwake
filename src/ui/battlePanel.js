/**
 * The battle scene: a modal dialog that fills the screen, so no tap reaches
 * the map behind it. The fight takes the upper part: you and the line of
 * enemies (render/battleArt.js; a picture only: a battle has no positions)
 * on the ground it is fought on, and under each figure its name, health and
 * statuses, and for an enemy what it will do. Along the bottom edge is the
 * hand (ui/battleHand.js: large cards held in a fan). Your energy, piles
 * and turn actions sit beside the hand or in a row above it on a small
 * phone. Above them are the weapon bar (Attack, named by your weapon,
 * Guard, and the weapon's skill), the lantern's Glow and what last happened.
 *
 * DOM only. What it shows comes from ui/battleText.js; every action it
 * takes is a battle action through the turn pipeline (main.js `onAct`).
 *
 * **The selected enemy.** One enemy is selected: the first one standing,
 * until a figure or its plate is tapped (or the arrow keys move on). Every
 * aimed action lands on it, and every number on a card or on the Attack
 * button is what it would do to that enemy (`battle.preview`: the real
 * action on a copy, so armour, block and weaknesses are in it).
 *
 * **Show, then do.** A control pressed, hovered or focused is *shown*: the
 * plates say what it would do (an enemy's health "→ 43" with the part it
 * would lose, a skull if it falls; under you what would still be coming,
 * and what a counter would send back). Letting go on it, a click or Enter
 * does it; sliding off does nothing. A card can also be **dragged**: onto
 * an enemy when there are several, or simply up out of the hand. A control
 * that can't be used is never disabled: a tap says why. Keys: A the Attack
 * button, G Guard, S the skill, 1–9 a card, ← → the enemy, K Keep, E End turn (each
 * focuses; Enter does it). The turn ends only by End turn, which is lit
 * when nothing else is left. Escape drops an item choice; nothing closes
 * the scene but the battle's end.
 *
 * **The turn.** The bar is used once (Attack or Guard, free and worth 1
 * Glow, or the weapon's skill, which costs Glow: all then read "used"). The
 * Glow is five pips (`el.glow`): what is shown marks the pips it would
 * give (`.is-coming`) or take (`.is-going`). Two cards may be played (the pips of `el.plays`; Quick cards
 * are flagged and don't count); End turn may keep one unplayed card. Keep
 * turns keeping on: the next tap on a card marks it (`.is-kept`) and not
 * plays it. Once the turn's cards are played it is on by itself: a tap on a
 * card that can no longer be played marks it. End turn then names it.
 *
 * **What happens is shown, briefly** (ui/battleFx.js): the card flies to
 * what it was played on and then to the discard pile, numbers rise from
 * whoever was struck or healed, a struck figure lights up, and each enemy's
 * act follows a beat after the last, with a sound for each (`onSound`).
 * Your own blow holds for a moment before its number rises (the hit
 * pause); input is ignored only for that moment. When the battle ends the
 * scene stays for the last blow to be seen, then `onEnded` runs. With
 * `motion: false` (reduced motion) nothing moves and nothing waits.
 */
import { bindGlossary } from './cardGlossary.js';
import { attachCanvasSurface } from '../render/canvasSurface.js';
import { hexToScreen, screenToHex } from '../render/gridView.js';
import { BASE_HEX_SIZE } from '../render/camera.js';
import { project } from '../render/tiltView.js';
import { battleTileAt, drawBattle, lineupBackdrop, lineupGround, lineupHex, lineupTiles, lineupView, lineupTiltView, lineupTiltGround, nameLiftOf, crownOf, emblemBase, raisesOf, stairView, topOf, topRoomAt, LINEUP_PLAYER } from '../render/battleArt.js';
import { createHorizon } from '../render/horizon.js';
import { hexEquals, hexToPixel } from '../world/hex.js';
import { eventToCanvasPoint } from './pointerInput.js';
import {
  actionOf, battleAttackButton, battleGuardButton, battleSkillButton, battleGlow, battleWeapon, battleKeepButton, battleKindleButton, battlePlays, battleEnemies, battleThreat, battleHandButtons, battlePouchButtons, battleBasicButtons,
  battleTable, choiceButtons, describeBattleStatus, battleTermPills, describeHint, inspectEnemy, intentLines, keepDue, keepToggled, pickChoice, shownOf, startChoice, tagNote, tagAffix, tagGlyph, tagTrait, turnIsSpent,
} from './battleText.js';
import { battleFx, effectsAt, marksAt, openingSounds, ribbonsOf, soundsOf, visualsAt, FX } from './battleFx.js';
import { cardImage } from './cardArt.js';
import { cardPicture, createCardFace } from './cardFace.js';
import { cardFaceOf } from './eventText.js';
import { createBattleHand } from './battleHand.js';
import { createBossStage } from './bossStage.js';
import { giantView, onGiant, sidePlates } from '../render/giantBattle.js';
import { createFrameGate } from '../core/frameGate.js';
import { onFrame } from '../core/frameTurn.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { encounterArt } from '../render/enemyArt.js';
import { glyphNode } from './glyphs.js';
import { BATTLE_ICONS, tagIconId, tagNumber, tagTone } from './battleIcons.js';
import { iconMarkup, itemIcon } from './iconArt.js';

/** The longest the scene stays after the battle's last blow (ms). */
const END_HOLD = 700;
/** How long an inspection / refusal toast stays visible over the hand (ms), and how much longer for each letter past a short line's. */
const TOAST_MS = 3200;
const TOAST_SHORT = 60;
const TOAST_LETTER_MS = 35;
/** How far a press on a charged card must move before it is a drag and not a tap (CSS px), as for the hand (ui/battleHand.js). */
const BELT_DRAG_START = 8;
/** The longest the new hand waits after End turn for the enemies' acts to play (ms). */
const DEAL_MAX_MS = 500;
/** The room a figure's plate (health, statuses, intent; its name is over its head) takes under its hex (CSS px), and the widest a plate is. */
const PLATE_ROOM = 88;
/** The gap kept between the lowest plate and what is drawn over the arena's foot, when a plate needs more room than that (CSS px). */
const PLATE_GAP = 8;
const PLATE_MAX = 210;
/** The narrowest a plate is made to keep clear of the next one (CSS px): its health still reads. */
const PLATE_MIN = 62;
/** The width a plate takes where the next figure leaves room for it, however small the hexes (CSS px). */
const PLATE_EASY = 110;
/** A plate narrower than this says its intent in two words ("Bites 4"). */
const PLATE_NARROW = 112;

/**
 * @param {{ dialog: HTMLDialogElement, stage: HTMLElement, turn: HTMLElement, status: HTMLElement, canvas: HTMLCanvasElement,
 *   enemies: HTMLElement, you: HTMLElement, hint: HTMLElement, bar: HTMLElement, plays: HTMLButtonElement, glow: HTMLButtonElement, choiceRow: HTMLElement, choices: HTMLElement,
 *   cancel: HTMLButtonElement, hand: HTMLElement, basics: HTMLElement, message: HTMLElement, energy: HTMLElement,
 *   drawPile: HTMLElement, discardPile: HTMLElement, cornerL: HTMLElement, cornerR: HTMLElement }} el
 * @param {{ scene: () => { battle: object, tileAt: Function, sanctuary: object, verb?: string } | null,
 *   onAct: (action: object) => string | { text: string, events: object[], ended: boolean },
 *   onEnded?: () => void, onSound?: (sounds: { at: number, name: string }[]) => void, motion?: boolean,
 *   createGl?: ((canvas: HTMLCanvasElement, onRestore: () => void) => { draw: Function, render: Function }) | null }} handlers
 *   `scene().verb`: what a plain attack with the weapon in hand is called (the Attack button's name).
 *   `createGl`: makes the WebGL terrain under the scene's canvas (render/glTerrain.js), where the main
 *   map has it; the ground is then drawn in 3D under the tilted camera. Without it the picture is flat.
 *   `onAct` takes a battle-module action (main.js turns it into a pipeline action). Refused, it
 *   returns why (a string). Taken, it returns what to show, the events it made, and whether the
 *   battle is over; then `onEnded` is called once the last blow has been shown.
 * @param {(err: unknown, context?: string) => void} report
 */
export function createBattlePanel(el, handlers, report) {
  /** An item being chosen for Use item, or null. @type {import('./battleText.js').BattlePending | null} */
  let pending = null;
  let hovered = null;
  /** The enemy id every aimed action lands on (the first one standing until another is tapped). */
  let selected = null;
  /** The control being shown (pressed, hovered or focused), previewed on the plates. @type {import('./battleText.js').BattleSource | null} */
  let shown = null;
  /** The enemy id a dragged card is pointed at, or null. */
  let aim = null;
  /** Keep has been pressed: the next tap on a card marks it to keep. And the hand indexes marked, for End turn. */
  let keepAsked = false;
  let kept = [];
  /** Kindling is turned off (`#battle-kindle`): a Kindled card plays as written, keeping its Glow. For this fight. */
  let kindleOff = false;
  /** `source` as it would play now: a hand card told not to kindle while kindling is off. */
  const asSource = (source) => (source?.kind === 'card' && kindleOff ? { ...source, kindle: false } : source);
  let lastView = null;
  let intentBadges = [];
  let sig = null;
  let plateSig = null;
  /** The room kept under the figures for their plates: PLATE_ROOM, and what a taller plate of this fight has needed over it. */
  let plateRoom = PLATE_ROOM;
  /** The plates have changed since they were last measured; and by how much the lowest then ran over (Infinity: not yet measured). */
  let plateDirty = false;
  let roomKey = '';
  /** The title over the head of the picture: the figures are fitted under it (render/battleArt.js lineupTiltView). */
  const titleEl = el.dialog.querySelector('.battle-top');
  let plateOver = Infinity;
  /** Which enemy id stands in each place of the picture. Held still while effects play. */
  let slots = [];
  // The hall stays in view through the last blow, even if a hunter joined
  // the encounter and outlives the keeper.
  let guardian = null;
  /** The last picture drawn from a live battle, shown on while its last blow plays out. */
  let frozen = null;
  /** The last living enemies seen before an action (so a freshly slain foe stays visible while its fall plays). */
  let lastLiving = [];
  /** The battle has been handed back, and the scene is fading out (`frozen` is what is left standing). */
  let over = false;
  /** Who fell to the blow that ended it (ids). */
  const down = new Set();
  /** The fight at the stair as it was last drawn (`{ stage, view }`). */
  let lastStair = null;
  /** The effects playing: `{ t0, timeline }`, or null. */
  let fx = null;
  /** Which pile overlay is currently open ('draw' | 'discard' | 'exhausted' | null). */
  let pileOpen = null;
  let toastTimer = null;
  const arenaEl = el.stage?.querySelector('.battle-arena') ?? null;
  const pouchBelt = el.stage?.querySelector('#battle-pouch') ?? null;
  const exhaustedBox = el.stage?.querySelector('#battle-exhausted-box') ?? null;
  const exhaustedPile = el.stage?.querySelector('#battle-exhausted') ?? null;
  const pileView = el.stage?.querySelector('#battle-pile-view') ?? null;
  const pileTitle = pileView?.querySelector('#battle-pile-title') ?? null;
  const pileTabs = pileView?.querySelector('#battle-pile-tabs') ?? null;
  const pileNote = pileView?.querySelector('#battle-pile-note') ?? null;
  const pileCards = pileView?.querySelector('#battle-pile-cards') ?? null;
  const pileClose = pileView?.querySelector('#battle-pile-close') ?? null;
  /** Input is ignored until this time (the hit pause), and while the battle's end is being shown. */
  let lockedUntil = 0;
  let ending = false;
  let endTimer = null;
  /** An action is being taken: the scene is redrawn once, after it (not from inside `onAct`). */
  let acting = false;
  /** The lowest a plate may be pushed to keep clear of another (CSS px down the picture): the top of what stands over its foot. */
  let plateFloor = Infinity;
  /** The edges of the scene, reddened for a moment by a blow that reaches you (css/battle.css). */
  const hurtEl = document.createElement('div');
  hurtEl.className = 'battle-hurt';
  hurtEl.setAttribute('aria-hidden', 'true');
  arenaEl?.append(hurtEl);
  let hurtShown = 0;
  /** A card being dragged, from the hand or the pouch belt: `{ source, aimed, why }` (`aimed`: it must be let go over an enemy; `why`: it can't be played), or null. */
  let drag = null;
  /** Each enemy's plate, by id. */
  const plates = new Map();
  const motion = handlers.motion !== false;
  const now = () => globalThis.performance?.now?.() ?? Date.now();
  /** The fight at the cliff stair: its titles, its bar and its moments (ui/bossStage.js). Nothing in any other fight. */
  const boss = createBossStage({ dialog: el.dialog, top: el.dialog.querySelector('.battle-top'), repaint: () => surface.requestRepaint(), now, motion, sound: (list) => handlers.onSound?.(list) });

  // The WebGL ground: made when the first battle is drawn; if it cannot be made the picture stays flat.
  let gl = null;
  let glTried = false;
  function terrain3d() {
    if (!glTried) {
      glTried = true;
      try {
        gl = handlers.createGl ? handlers.createGl(el.canvas, () => surface.requestRepaint()) : null;
      } catch {
        gl = null;
      }
    }
    return gl;
  }
  // The origin and surrounding ground belong to the fight. In particular the
  // cave and ruin samplers supplied by scene() are fresh closures each time.
  let arena = null;
  function groundOf(sc) {
    if (arena?.battle === sc.battle) return arena;
    const worldOrigin = sc.battle.origin();
    const ground = sc.tileAt(worldOrigin);
    arena = { battle: sc.battle, worldOrigin, ground, tileAt: battleTileAt(ground, worldOrigin, sc.tileAt, sc.has) };
    return arena;
  }

  // Reuse the line while the controls leave it the same amount of room.
  // The giant and stair cameras still move independently over this base view.
  let layout = null;
  function lineupOf(width, height, cover, top, data, tilted) {
    const { tileAt, ground } = data;
    const count = slots.length;
    if (layout && layout.tileAt === tileAt && layout.width === width && layout.height === height
      && layout.cover === cover && layout.top === top && layout.plateRoom === plateRoom
      && layout.count === count && layout.tilted === tilted) return layout;
    const line = lineupTiles(count);
    const view = tilted ? lineupTiltView(line, width, height, plateRoom, ground.terrain, cover, top, count, tileAt)
      : lineupView(line, width, height, plateRoom, cover);
    layout = { tileAt, width, height, cover, top, plateRoom, count, tilted, line, view, tiles: null };
    return layout;
  }
  /** While the scene is open the water and the wind move on, paced by the quality tier. */
  let ambient = false;
  const ambientDue = createFrameGate();
  function breathe(at) {
    if (!el.dialog.open || !gl) { ambient = false; return; }
    const fps = handlers.quality?.()?.ambientFps ?? 30;
    if (ambientDue(at, fps)) {
      try {
        const ws = ending || over ? null : picture?.sc.weatherState?.();
        gl.render(now() / 1000, lastView?.giant?.hall ? null : ws);
      } catch (err) { report(err, 'Render failed'); }
    }
    onFrame(breathe);
  }

  /**
   * Keep each enemy in its place for the whole fight: where one has fallen the place stands empty (null), so neither
   * those left nor the camera jump as it goes. One that arrives takes an empty place, or a new one at the end.
   */
  function syncSlots(enemies) {
    const ids = enemies.map((e) => e.id);
    if (!slots.length && guardian) slots.push(guardian.id);
    slots = slots.map((id) => (ids.includes(id) || (fx && id !== null) ? id : null));
    for (const id of ids) {
      if (slots.includes(id)) continue;
      const empty = slots.indexOf(null);
      if (empty >= 0) slots[empty] = id; else slots.push(id);
    }
  }

  /** What hangs over the picture, as boxes on it (CSS px): the title, the Wake's bar and Flee. Names and marks keep clear of them. */
  function topBoxes() {
    const at = el.canvas.getBoundingClientRect();
    return [...(titleEl?.children ?? []), el.basics.querySelector('[data-kind="flee"]')].filter((n) => n && !n.classList.contains('battle-sr'))
      .map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({ left: r.left - at.left, right: r.right - at.left, bottom: r.bottom - at.top }));
  }

  /** How far down the arena the Wake's bar reaches where it hangs over the picture (CSS px): the fight at the stair is fitted under it. */
  function topRoom() {
    const bar = el.dialog.querySelector('.landing-title') ?? el.dialog.querySelector('#battle-wake');
    if (!bar) return 0;
    return Math.max(0, (boss.foot() ?? bar.getBoundingClientRect().bottom) - el.canvas.getBoundingClientRect().top);
  }

  /** How much higher than over its head each enemy's mark and name stand (render/battleArt.js raisesOf), by id. */
  let raises = new Map();

  /** How tall each plate is (CSS px) at the width they have: forgotten when what a plate says changes. */
  const heights = new Map();
  let heightsAt = 0;

  /** Put each figure's plate under it. */
  function placePlates(view, tops) {
    const s = view.size;
    const tilt = view.kind === 'tilt';
    const spotOf = (at) => {
      if (view.kind !== 'tilt') return { ...hexToScreen(view, at), s: 1 };
      const pix = hexToPixel(at, BASE_HEX_SIZE);
      return project(view, pix.x, pix.y, view.heightAt(at));
    };
    // As wide as the hex, or as the front row leaves room for side by side.
    const row = slots.slice(0, 3).map((_, i) => spotOf(lineupHex(i)).x);
    // (A short scene's small hexes leave more than a hex's width between two who stand alone.)
    row.unshift(spotOf(LINEUP_PLAYER).x);
    const gap = Math.min(...row.slice(1).map((x, i) => Math.abs(x - row[i])));
    const sides = view.giant?.sides;
    const width = sides ? Math.min(PLATE_MAX, Math.floor(view.width * 0.235))
      : Math.min(PLATE_MAX, Math.max(PLATE_EASY, Math.round(s * Math.sqrt(3) * 0.96)), Math.max(PLATE_MIN, Math.floor(gap - 5)));
    // When the front rank is closer together than its health bars, stacking
    // the bars would run them into the pouch. Spread them over the fan instead.
    const spread = hand.phone && slots.length <= 3 && gap < width + 5;
    // (The farthest back first, as the turned camera sees it: what is nearer gives way.)
    const farBack = (i) => { const p = hexToPixel(lineupHex(Math.max(0, i)), 1); return p.x - p.y; };
    const inLine = [...plates].map(([id, node]) => ({ id, node, i: slots.indexOf(id) })).sort((a, b) => farBack(b.i) - farBack(a.i));
    // The names: over the heads, or where one would not fit there (a phone on its side) every name over its health bar.
    // Those of one standing behind another go higher, clear of what is in front.
    const reach = plates.size === 1 ? 1.1 : 0.62; // (one that stands alone has its name on one line, wider than its plate)
    const heads = inLine.filter((x) => x.i >= 0).reverse().map(({ id, node, i }) => {
      const c = spotOf(lineupHex(i));
      // (How wide it would run on one line, with an elite's stars: css/battle.css.)
      const long = ((node.firstElementChild?.textContent.length ?? 0) * 0.52 + (node.dataset.elite ? 2 : 0)) * Math.max(12.8, Math.min(19.2, width * 0.18));
      const name = Math.min(width * reach, long / 2);
      return { id, x: c.x, y: c.y, lift: nameLiftOf(s, node.dataset.type, tilt, c.s), crown: c.y - crownOf(s, topOf(node.dataset.type, 'idle'), tilt, c.s), half: emblemBase(s) * 1.35, name, long };
    });
    const raised = (names) => raisesOf(heads.map((h) => ({ ...h, nameHalf: names ? h.name : 0 })), emblemBase(s), (x, half) => topRoomAt(tops, x, half));
    // (A name too long for its line takes two.)
    const lines = (h) => (h.long > width * reach * 2 ? 2 : 1);
    let low = !!view.giant || heads.some((h) => h.lift > h.y - 18 * lines(h) - topRoomAt(tops, h.x, h.name));
    let up = raised(!low);
    if (!low && !up.clear) { low = true; up = raised(false); }
    raises = new Map(heads.map((h, i) => [h.id, up.ups[i]]));
    if (el.enemies.classList.contains('is-names-low') !== low) heights.clear();
    el.enemies.classList.toggle('is-names-low', low);
    el.enemies.classList.toggle('is-alone', plates.size === 1);
    // (Two figures one behind the other, as a pack's may stand: the nearer one's plate goes under the other's, not over it.
    // Each plate's height is measured once for what it says now: asking again on every frame of an effect would lay the page out each time.)
    const placed = [];
    if (heightsAt !== width) { heightsAt = width; heights.clear(); }
    const tall = (node) => { if (!heights.has(node)) heights.set(node, node.offsetHeight); return heights.get(node); };
    const clearOf = (node, left, top) => placed.filter((p) => Math.abs(p.left - left) < width).sort((a, b) => a.top - b.top)
      .reduce((y, p) => (y < p.top + tall(p.node) + 2 && y + tall(node) > p.top ? p.top + tall(p.node) + 2 : y), top);
    const put = (node, i, up = 0) => {
      const at = i < 0 ? LINEUP_PLAYER : lineupHex(i);
      const c = spotOf(at);
      const sc = c.s ?? 1;
      // (The Stair-warden stands alone: on a small screen its plate may run on to the right, so what it will do is one line.)
      const plateWidth = node !== el.you && boss.on && !sides && slots.length === 1 ? Math.max(width, el.canvas.clientHeight < 480 ? 150 : 108) : width;
      node.style.width = `${plateWidth}px`;
      node.classList.toggle('is-narrow', width < PLATE_NARROW);
      if (sides) {
        const left = node === el.you ? 10 : view.width - width - 10;
        const top = Math.max(topRoomAt(tops, left + width / 2, width / 2) + 4, plateFloor - tall(node) - 24);
        node.style.transform = `translate(${left}px, ${Math.round(top)}px)`;
        return;
      }
      // Under the hex: a tilted hex is shallower on screen (scaled by perspective depth).
      const under = view.giant ? 12 : s * sc * (view.kind === 'tilt' ? 0.56 : 1.02);
      const x = spread ? (row[0] + row.at(-1)) / 2 + (i + 1 - slots.length / 2) * (width + 5) : c.x;
      const left = view.giant ? Math.round(Math.max(4, Math.min(view.width - plateWidth - 4, x - plateWidth / 2))) : Math.round(x - width / 2);
      const down = Math.round(c.y + under);
      let top = down;
      if (spread) top = Math.min(down, plateFloor - tall(node));
      else if (node !== el.you) top = Math.max(down, Math.min(clearOf(node, left, down), plateFloor - tall(node)));
      node.style.transform = `translate(${left}px, ${top}px)`;
      if (node !== el.you) placed.push({ node, left, top });
      // Its name over its head (css/battle.css --lift).
      if (node !== el.you) {
        const lift = nameLiftOf(s, node.dataset.type, tilt, sc) + up;
        node.style.setProperty('--lift', `${Math.round(under + lift) + top - down}px`);
      }
    };
    put(el.you, -1);
    for (const { id, node, i } of inLine) {
      node.hidden = i < 0;
      if (i >= 0) put(node, i, raises.get(id) ?? 0);
    }
  }

  /**
   * How much of the arena's foot the hand and the actions are drawn over (CSS px): from the top of the
   * hand (--hand-h), or of the bar, the pouch belt and the actions where they stand above it, to the canvas's foot.
   */
  function coverOf() {
    const canvas = el.canvas.getBoundingClientRect();
    const handH = parseFloat(getComputedStyle(el.stage).getPropertyValue('--hand-h')) || 0;
    // The hand layer ends above any bottom controls or safe area. Count
    // the cards at their resting position even while dragging.
    let top = el.hand.getBoundingClientRect().bottom - handH;
    // (The weapon card the bar stands on counts whole: its frame and head stand a little over its moves.)
    const over = [...[el.cornerL, el.cornerR, el.bar].flatMap((box) => [...(box?.children ?? [])]), el.plays, el.glow, el.dialog.querySelector('#battle-weapon'), pouchBelt].filter(Boolean);
    for (const child of over) {
      const r = child.getBoundingClientRect();
      // Only what stands across the middle: the corners beside the hand leave the figures be.
      if (r.height > 0 && r.right > canvas.left + canvas.width * 0.25 && r.left < canvas.right - canvas.width * 0.25) top = Math.min(top, r.top);
    }
    return Math.max(0, Math.min(canvas.height * 0.6, canvas.bottom - top + 6));
  }

  /** An enemy that will do nothing more (it has fallen, or the fight is over): no mark over its head. */
  const still = (e) => ({ ...e, intent: null });
  // Controls and target previews change on an action or a new aim. Keep their
  // snapshot for all frames of a lunge, hit or fall. Only the effect clock moves.
  let picture = null;
  function preparePicture({ sc, enemies, look, threat }) {
    // Keep freshly fallen enemies in the lineup while their fall animation plays.
    // (From the start of the effects: it falls a beat after the blow, and must stand there till then.)
    const falls = fx ? fx.timeline.items.filter((x) => x.kind === 'fall') : [];
    if (falls.length) {
      const liveIds = new Set(enemies.map((e) => e.id));
      const falling = falls
        .filter((f) => !liveIds.has(f.who))
        .map((f) => lastLiving.find((e) => e.id === f.who))
        .filter(Boolean).map(still);
      if (falling.length) enemies = [...enemies, ...falling];
    } else {
      lastLiving = enemies;
    }
    syncSlots(enemies);
    const { ground, worldOrigin, tileAt } = groundOf(sc);
    frozen = {
      enemies, ground, worldOrigin, tileAt,
      poiAt: sc.poiAt ?? null,
      sanctuary: sc.sanctuary ?? null,
      weather: sc.weather ?? 'clear',
      weatherStateFn: sc.weatherState ?? null,
      arena: sc.arena ?? null,
      wakeBand: sc.wakeBand ?? 0,
      turn: sc.turn,
      // A fight under ground (main.js): how far the day's light is shut out, and the lantern as the light to see by.
      inside: sc.inside ?? 0,
      lamp: sc.lamp ?? null,
    };
    // What is shown (or dragged), done on a copy: the marks under the enemies, what would still come at you, what a counter sends back.
    const player = sc.battle.player();
    const data = {
      ...frozen,
      // A dragged card that must be let go over an enemy: each of them is offered.
      targets: drag?.aimed ? enemies.map((e) => e.id) : [],
      previews: marksOf(look.p),
      threat: { raw: threat.raw, taken: threat.after ?? threat.taken, lethal: threat.lethal, health: player.health },
      recoil: threat.recoil,
      unanswered: unansweredBy(sc.battle, look.p),
      guard: player.block > 0, // the wanderer stands in its guard while it holds block (render/figurePlace.js PLAYER_STANCE)
    };
    // The rim: on the enemy a drag points at, or on the selected one where there is a choice.
    const rim = drag ? aim : enemies.length > 1 ? look.sel : null;
    return { data, rim };
  }

  const horizon = createHorizon(() => surface.requestRepaint());
  const surface = attachCanvasSurface(el.canvas, (ctx, width, height) => {
    const sc = el.dialog.open && !ending && !over ? picture?.sc : null;
    let data;
    let rim = null;
    const fxNow = fx ? now() - fx.t0 : 0;
    const fxVis = fx ? visualsAt(fx.timeline, fxNow) : null;
    const fxExtra = fx ? effectsAt(fx.timeline, fxNow) : null;
    if (sc) {
      picture.prepared ??= preparePicture(picture);
      ({ data, rim } = picture.prepared);
    } else if (frozen && (fx || over || ending)) data = { ...frozen, enemies: frozen.enemies.map(still), targets: [], previews: [] }; // the battle is over: its last blow plays out, and what stands then is faded out
    else return;
    if (arenaEl) {
      if (motion && fxExtra && fxExtra.shake > 0.05) {
        const mag = fxExtra.shake * 3.5;
        const sx = Math.sin(fxNow * 0.09) * mag;
        const sy = Math.cos(fxNow * 0.13) * mag * 0.6;
        arenaEl.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      } else if (arenaEl.style.transform) arenaEl.style.transform = '';
    }
    const hurt = motion ? fxExtra?.hurt ?? 0 : 0;
    if (hurt !== hurtShown) { hurtShown = hurt; hurtEl.style.opacity = hurt.toFixed(3); hurtEl.style.visibility = hurt > 0 ? 'visible' : ''; }
    const g = terrain3d();
    const cover = coverOf();
    const key = `${width}:${height}:${Math.round(cover)}`;
    if (roomKey !== key) {
      roomKey = key;
      // The flat view scales the ground to fit. Start with a health bar
      // and one row of icons on phones, then measure any extra rows below.
      plateRoom = hand.phone && !g ? 48 : PLATE_ROOM;
      plateOver = Infinity;
      plateDirty = true;
    }
    const titleTop = g && titleEl ? Math.max(0, titleEl.getBoundingClientRect().bottom - el.canvas.getBoundingClientRect().top) : 0;
    const base = lineupOf(width, height, cover, titleTop, data, !!g);
    lastView = base.view;
    plateFloor = height - cover - PLATE_GAP;
    const tops = topBoxes();
    // (As the scene fades out the stair stays as it was last seen, though the boss's own part is put away.)
    const stage = boss.paint(sc?.battle ?? null) ?? (over ? lastStair?.stage ?? null : null);
    if (stage && g) {
      // (While it enters, and once it has fallen, the controls are away and the picture has their room.)
      const fit = (a, b) => a + (b - a) * stage.near;
      lastView = over && lastStair ? lastStair.view : stairView(lastView, data.ground, width, height, fit(topRoom() + 4, height * 0.14), fit(height - cover - PLATE_ROOM * (height < 480 ? 0.3 : 0.55), height * 0.72), stage.near);
      lastStair = { stage, view: lastView };
    }
    if (g && guardian && !(over && lastStair)) {
      const enemy = data.enemies.find(e => e.id === guardian.id) ?? guardian;
      const sides = slots.length === 1 && sidePlates(width, height);
      const top = (sides || height < 640 ? topRoom() : Math.max(topRoom(), ...tops.map(t => t.bottom))) + 7;
      const room = sides ? 8 : stage && slots.length === 1 ? Math.max(60, plateRoom - 18) : plateRoom;
      const foot = height - cover - room - 8;
      const company = slots.slice(1).map((_, i) => lineupHex(i + 1));
      lastView = giantView(lastView, LINEUP_PLAYER, lineupHex(0), enemy, top, foot, boss.drop, company, stage?.ended ? stage.near : 0);
      if (stage) lastStair = { stage, view: lastView };
    }
    placePlates(lastView, tops);
    // A plate grown past its room (an intent on three lines, a row more of statuses) would run under the belt or the bar:
    // the line is lifted to clear it, for the rest of the fight. (Where the line can go no higher, lifting changes nothing, and is left.)
    // During the camera drop the plates are hidden and the actors start
    // below the controls. Only their settled positions measure the needed room.
    if (plateDirty && !boss.entering && !lastView.giant?.sides) {
      const top = el.canvas.getBoundingClientRect().top;
      const low = Math.max(0, ...[el.you, ...plates.values()].filter((n) => !n.hidden).map((n) => n.getBoundingClientRect().bottom - top));
      const over = Math.ceil(low - (height - cover - PLATE_GAP));
      if (over > 0 && over < plateOver) { plateOver = over; plateRoom += over; surface.requestRepaint(); } else { plateDirty = false; plateOver = Infinity; }
    }
    let tiles, backdrop;
    if (lastView === base.view) {
      tiles = base.tiles ??= g ? lineupTiltGround(lastView, base.line) : lineupGround(lastView, width, height, base.line);
      if (g && !stage) backdrop = base.backdrop ??= lineupBackdrop(lastView, tiles, data);
    } else tiles = stage ? [] : lineupTiltGround(lastView, base.line);
    intentBadges = drawBattle(ctx, {
      width, height, view: lastView, tops, raises, ...data, tiles, backdrop, slots, hovered, aim: rim,
      horizon: data.inside || lastView.giant?.hall ? null :
        data.arena?.horizon(width,height,lastView.giant) ?? horizon(data.ground.country, width, height),
      marks: sc && fx ? marksAt(fx.timeline, fxNow) : 1,
      gl: g, t: now() / 1000, motion, stage,
      weatherState: g?.hasWeather ? (data.weatherStateFn?.() ?? null) : null,
      fx: fxVis,
      fxExtra,
    });
    if (g && motion && !ambient) { ambient = true; onFrame(breathe); }
  }, report, { maxDpr: () => handlers.quality?.()?.overlayMaxDpr ?? 2 });

  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  /** Show a brief readable toast over the hand (refusals, tap-to-inspect enemies/tags). */
  function showToast(text, { show = true } = {}) {
    setText(el.message, text ?? '');
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (show && text) {
      el.message.setAttribute('data-shown', '');
      toastTimer = setTimeout(() => { el.message.removeAttribute('data-shown'); toastTimer = null; }, TOAST_MS + TOAST_LETTER_MS * Math.max(0, text.length - TOAST_SHORT));
    } else el.message.removeAttribute('data-shown');
  }
  // Acting at touch-up can move a button or close the whole battle. Firefox
  // can send the ensuing click to the map control under Flee, outside the
  // stage. A new press anywhere, or a keyboard activation, is its own action.
  let handledTouch = false;
  el.stage.addEventListener('pointerdown', () => el.message.removeAttribute('data-shown'), true);
  document.addEventListener('pointerdown', () => { handledTouch = false; }, true);
  document.addEventListener('click', (e) => {
    if (!handledTouch || !e.detail) return;
    handledTouch = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  function closePile() {
    pileOpen = null;
    if (pileView) pileView.hidden = true;
  }
  function openPile(which, { toggle = true } = {}) {
    const sc = handlers.scene();
    if (!sc || !pileView || !pileCards) return;
    if (toggle && pileOpen === which) { closePile(); return; }
    pileOpen = which;
    const drawList = sc.battle.drawCards?.() ?? [];
    const discardList = sc.battle.discardCards?.() ?? [];
    const exhaustedList = sc.battle.exhaustedCards?.() ?? [];
    const meta = {
      draw: { cards: drawList, title: `Draw pile (${drawList.length})`, note: 'Shown alphabetically so draw order stays hidden.', empty: 'Draw pile is empty.' },
      discard: { cards: discardList, title: `Discard pile (${discardList.length})`, note: 'Most recently played or discarded first.', empty: 'Discard pile is empty.' },
      exhausted: { cards: exhaustedList, title: `Exhausted (${exhaustedList.length})`, note: 'Gone for the rest of this battle.', empty: 'No cards exhausted this battle.' },
    }[which] ?? { cards: [], title: '', note: '', empty: '' };
    setText(pileTitle, meta.title);
    setText(pileNote, meta.note);
    if (pileTabs) {
      const counts = { draw: `Draw (${drawList.length})`, discard: `Discard (${discardList.length})`, exhausted: `Exhausted (${exhaustedList.length})` };
      for (const tab of pileTabs.querySelectorAll('[data-pile-tab]')) {
        const k = tab.dataset.pileTab;
        tab.textContent = counts[k] ?? '';
        tab.setAttribute('aria-selected', String(k === which));
      }
    }
    if (meta.cards.length === 0) {
      const li = document.createElement('li');
      li.className = 'battle-pile-view__empty';
      li.textContent = meta.empty;
      pileCards.replaceChildren(li);
    } else {
      pileCards.replaceChildren(...meta.cards.map((c) => {
        const li = document.createElement('li');
        const face = createCardFace(cardFaceOf(c.id, { honed: c.honed, kind: c.kind, charges: c.charges }));
        if (face.dataset.glossary) li.tabIndex = 0;
        bindGlossary(li, face);
        li.append(face);
        return li;
      }));
    }
    pileView.hidden = false;
    pileClose?.focus({ preventScroll: true });
  }

  function button(cls, text, label, data, { enabled = true, armed = false } = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    for (const [k, v] of Object.entries(data)) b.dataset[k] = v;
    b.setAttribute('aria-label', label);
    b.title = label;
    // Never `disabled`: a tap on it says why not.
    if (!enabled) { b.setAttribute('aria-disabled', 'true'); b.dataset.disabled = ''; }
    if (armed) b.setAttribute('aria-pressed', 'true');
    const name = document.createElement('span');
    name.className = `${cls.split(' ')[0]}__name`;
    name.textContent = text;
    b.append(name);
    return b;
  }

  // ---------------------------------------------------------------- what is selected, and what is shown

  /** The selected enemy's id: the one tapped while it stands, else the first one standing (null: nobody). */
  function selectedId(battle) {
    const living = battle.enemies().filter((e) => e.health > 0);
    if (!living.some((e) => e.id === selected)) selected = living[0]?.id ?? null;
    return selected;
  }
  /**
   * What is being looked at: `{ sel, p }`, the selected enemy and the preview (battle.preview: the real
   * action on a copy) of the card being dragged, on the enemy it points at, or else of the control shown.
   * `p` is null with nothing to show.
   */
  function lookOf(battle) {
    const sel = selectedId(battle);
    if (drag) return { sel, p: drag.why ? null : shownOf(battle, asSource(drag.source), aim ?? sel) };
    return { sel, p: shown ? shownOf(battle, asSource(shown), sel) : null };
  }
  /** A preview as marks under the enemies it touches: `[{ id, text, kills }]` ("−4", "Blocked"). */
  function marksOf(p) {
    if (!p?.ok || p.bare) return [];
    return Object.entries(p.foes).filter(([, f]) => f.sum || f.damage > 0)
      .map(([id, f]) => ({ id: Number(id), text: f.damage > 0 ? `−${f.damage}` : f.sum?.capped ? 'Unbowed' : f.sum?.blocked ? 'Blocked' : '0', kills: f.lethal }));
  }
  /** The countering enemies that what is shown (or dragged) strikes unanswered: a spell, or a blow with Reach. */
  function unansweredBy(battle, p) {
    const source = drag ? drag.source : shown;
    const card = !battle ? null : source?.kind === 'card' ? battle.cardAt(source.index) : source?.kind === 'pouch' ? battle.pouchCardAt?.(source.index) : null;
    if (!p?.ok || !card?.attack || !(card.attack.spell || card.reach)) return new Set();
    return new Set(Object.entries(p.foes).filter(([, f]) => f.sum || f.damage > 0).map(([id]) => Number(id)));
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** Show `source` on the plates (null: nothing). */
  function show(source) {
    if (same(source, shown)) return;
    shown = source;
    if (el.dialog.open) render();
  }

  // ---------------------------------------------------------------- plates

  const part = (tag, cls) => { const n = document.createElement(tag); n.className = cls; return n; };
  /**
   * Fill a plate: a name, a health bar, statuses, and (an enemy) what it will do, in a few words and in
   * two for a narrow plate. `losing`: the part of its health about to go; `after`: the health it would
   * be left with by what is shown ("→ 43"; null with nothing shown on it); `lethal`: that would fell it.
   */
  function makePlatedChip(t, extraClass = '') {
    const chip = part('span', `battle-tag${extraClass ? ` ${extraClass}` : ''}`);
    const word = t.split(' ')[0];
    chip.dataset.tag = word;
    chip.dataset.full = t;
    const affix = tagAffix(t);
    if (affix) chip.dataset.affix = affix;
    if (tagTrait(t)) chip.classList.add('battle-tag--trait');
    const iconId = tagIconId(t);
    const num = tagNumber(t);
    if (iconId && BATTLE_ICONS[iconId]) {
      chip.classList.add('battle-tag--plated');
      chip.dataset.tone = tagTone(iconId, t);
      chip.innerHTML = `${BATTLE_ICONS[iconId]}${num ? `<span class="battle-tag__num">${num}</span>` : ''}`;
      chip.setAttribute('aria-label', t);
    } else {
      const g = tagGlyph(t);
      if (g) chip.append(glyphNode(g, 'glyph battle-tag__glyph'));
      if (g && !affix) {
        chip.classList.add('battle-tag--icon');
        if (!tagTrait(t)) chip.append(t.slice(word.length + 1));
        chip.setAttribute('aria-label', t);
      } else chip.append(t);
    }
    chip.title = tagNote(t);
    return chip;
  }

  function fillPlate(node, { name, health, maxHealth, tags, intent, short = intent, losing = 0, after = null, lethal = false, counter = null, incoming = null }) {
    if (!node.firstChild) {
      const bar = part('span', 'battle-bar');
      // The trail (what was just lost, catching up a beat late), the fill, the part of it about to be lost, and the numbers.
      bar.append(document.createElement('s'), document.createElement('i'), document.createElement('u'), document.createElement('b'));
      const intentEl = part('span', 'battle-enemy__intent');
      intentEl.append(part('span', 'battle-enemy__full'), part('span', 'battle-enemy__short'));
      node.append(part('span', 'battle-plate__name'), bar, part('span', 'battle-plate__tags'), intentEl);
    }
    const [nameEl, bar, tagsEl, intentEl] = node.children;
    setText(nameEl, name);
    const width = `${Math.max(0, Math.min(100, (100 * health) / maxHealth))}%`;
    bar.querySelector('i').style.width = width;
    bar.querySelector('s').style.width = width;
    const lost = Math.max(0, Math.min(health, losing));
    const u = bar.querySelector('u');
    u.style.left = `${(100 * (health - lost)) / maxHealth}%`;
    u.style.width = `${(100 * lost) / maxHealth}%`;
    const b = bar.querySelector('b');
    const reads = after === null ? `${health}/${maxHealth}` : `→ ${after}`;
    if (b.dataset.reads !== `${reads}|${lethal}`) {
      b.dataset.reads = `${reads}|${lethal}`;
      b.replaceChildren(reads, ...(lethal ? [glyphNode('skull', 'glyph battle-bar__skull')] : []));
    }
    node.classList.toggle('is-shown', after !== null);
    node.classList.toggle('is-lethal', lethal);
    const allTags = counter ? [...tags, `Parrying ${counter}`] : tags;
    const tagSig = allTags.join('|');
    if (tagsEl.dataset.tags !== tagSig) {
      const had = tagsEl.dataset.tags === undefined ? allTags : tagsEl.dataset.tags.split('|');
      tagsEl.dataset.tags = tagSig;
      // Block clasps onto the left end of the HP bar; Armour clasps onto the right end.
      bar.querySelectorAll('.battle-bar__clasp:not(.battle-bar__incoming)').forEach((n) => n.remove());
      const rail = [];
      for (const t of allTags) {
        const isNew = !had.includes(t);
        if (t.startsWith('Block ')) {
          const clasp = makePlatedChip(t, 'battle-bar__clasp battle-bar__clasp--l');
          if (isNew) clasp.classList.add('is-new');
          bar.append(clasp);
          continue;
        }
        if (t.startsWith('Armour ')) {
          const clasp = makePlatedChip(t, 'battle-bar__clasp battle-bar__clasp--r');
          if (isNew) clasp.classList.add('is-new');
          bar.append(clasp);
          continue;
        }
        const chip = makePlatedChip(t);
        if (isNew) chip.classList.add('is-new');
        rail.push(chip);
      }
      tagsEl.replaceChildren(...rail);
    }
    // Player incoming threat: compact ember chip docked to the right end of the Wanderer's HP bar.
    const incTaken = incoming ? (incoming.after ?? incoming.taken ?? 0) : 0;
    const incShow = Boolean(incoming && (incTaken > 0 || incoming.lethal));
    const incSig = incShow ? `${incTaken}|${Boolean(incoming.lethal)}|${incoming.text ?? ''}` : '';
    if (bar.dataset.incoming !== incSig) {
      bar.dataset.incoming = incSig;
      bar.querySelector('.battle-bar__incoming')?.remove();
      if (incShow) {
        const chip = part('span', 'battle-tag battle-tag--plated battle-bar__clasp battle-bar__clasp--r battle-bar__incoming');
        chip.dataset.tone = 'debuff';
        if (incoming.lethal) chip.dataset.lethal = '';
        const label = incTaken > 0 ? `−${incTaken}` : '!';
        if (incoming.lethal) chip.append(glyphNode('skull', 'glyph battle-bar__incoming-skull'));
        const num = document.createElement('span');
        num.className = 'battle-bar__incoming-num';
        num.textContent = label;
        chip.append(num);
        if (incoming.text) {
          chip.title = incoming.text;
          chip.setAttribute('aria-label', incoming.text);
        }
        bar.append(chip);
      }
    }
    setText(intentEl.children[0], intent ?? '');
    setText(intentEl.children[1], short ?? '');
    intentEl.hidden = !intent && !short;
  }
  /**
   * "Your turn" or "Their turn" across the scene as the turn passes: in, a moment, out (css/polish.css).
   * One foe is named ("The wolf's turn"). It takes no taps and blocks nothing.
   */
  let ribbonEl = null;
  function showRibbon(side) {
    if (!el.dialog.open) return;
    if (!ribbonEl) {
      ribbonEl = document.createElement('div');
      ribbonEl.className = 'battle-ribbon';
      ribbonEl.setAttribute('aria-hidden', 'true');
      el.dialog.append(ribbonEl);
    }
    const foes = handlers.scene()?.battle.enemies().filter((e) => e.health > 0) ?? [];
    const foe = foes.length === 1 ? (ENEMY_TYPES[foes[0].type]?.name ?? '') : '';
    ribbonEl.textContent = side === 'player' ? 'Your turn' : foe ? `The ${foe.toLowerCase()}’s turn` : 'Their turn';
    ribbonEl.dataset.side = side;
    ribbonEl.classList.remove('is-shown');
    void ribbonEl.offsetWidth;
    ribbonEl.classList.add('is-shown');
  }

  /** The place's terms, as pills under the turn: each tap says what it does. */
  function renderTerms(pills) {
    if (!el.terms) return;
    const key = pills.map((p) => p.text).join('|');
    if (el.terms.dataset.key === key) return;
    el.terms.dataset.key = key;
    el.terms.hidden = pills.length === 0;
    el.terms.replaceChildren(...pills.map((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'battle-term';
      if (p.good) b.dataset.good = '';
      b.textContent = p.text;
      b.title = p.note;
      b.setAttribute('aria-label', p.note);
      b.addEventListener('click', () => showToast(p.note));
      return b;
    }));
  }

  /** Center-screen intro card for active fight terms (terrain cover, high ground, modifiers, songs), flying up to `.battle-terms`. */
  let termIntroEl = null;
  let termIntroTimers = [];
  function clearTermIntro() {
    for (const id of termIntroTimers) clearTimeout(id);
    termIntroTimers = [];
    termIntroEl?.remove();
    termIntroEl = null;
    el.terms?.classList.remove('is-pending', 'is-arrived');
  }
  function termAbout(p) {
    const raw = String(p.note ?? '').trim();
    const head = String(p.text ?? '').split('·')[0].trim();
    const body = head && raw.toLowerCase().startsWith(`${head.toLowerCase()}:`) ? raw.slice(head.length + 1).trim() : raw;
    return body ? body[0].toUpperCase() + body.slice(1) : '';
  }
  function showTermIntro(pills) {
    clearTermIntro();
    if (!pills.length || !el.terms || !el.dialog.open || el.dialog.classList.contains('is-boss') || encounterArt(guardian?.type)?.captain) return;
    const card = document.createElement('div');
    card.className = 'battle-term-intro';
    card.setAttribute('aria-hidden', 'true');
    const allGood = pills.every((p) => p.good);
    const anyBad = pills.some((p) => !p.good);
    if (allGood) card.dataset.good = '';
    else if (anyBad) card.dataset.bad = '';
    for (const p of pills) {
      const row = document.createElement('div');
      row.className = 'battle-term-intro__row';
      if (p.good) row.dataset.good = '';
      const title = document.createElement('div');
      title.className = 'battle-term-intro__title';
      title.textContent = p.text;
      const about = document.createElement('div');
      about.className = 'battle-term-intro__about';
      about.textContent = termAbout(p);
      row.append(title, about);
      card.append(row);
    }
    termIntroEl = card;
    el.terms.classList.add('is-pending');
    el.dialog.append(card);
    // Enter on the next frame so the CSS transition plays cleanly.
    const tEnter = setTimeout(() => { if (termIntroEl === card) card.classList.add('is-in'); }, 30);
    // Hold long enough to read, then fly up and dock into the top-left `.battle-terms` bar.
    const tFly = setTimeout(() => {
      if (termIntroEl !== card) return;
      if (motion) {
        const from = card.getBoundingClientRect();
        const to = el.terms.getBoundingClientRect();
        if (to.width > 0 && to.height > 0) {
          const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
          const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
          card.style.setProperty('--fly-x', `${dx.toFixed(1)}px`);
          card.style.setProperty('--fly-y', `${dy.toFixed(1)}px`);
        }
        card.classList.add('is-flying');
      } else {
        card.classList.remove('is-in');
      }
    }, 1850);
    const tArrive = setTimeout(() => {
      if (termIntroEl !== card) return;
      el.terms.classList.remove('is-pending');
      el.terms.classList.add('is-arrived');
    }, motion ? 2250 : 1950);
    const tDone = setTimeout(() => {
      if (termIntroEl === card) { card.remove(); termIntroEl = null; }
      el.terms?.classList.remove('is-arrived');
    }, 3100);
    termIntroTimers = [tEnter, tFly, tArrive, tDone];
  }
  /** A plate's health gone. */
  function runOut(node) {
    const bar = node.children[1];
    if (!bar) return;
    for (const tag of ['i', 's', 'u']) bar.querySelector(tag).style.width = '0%';
    const b = bar.querySelector('b');
    b.textContent = '0';
    delete b.dataset.reads;
  }
  /** The plate of a foe just felled: its health runs out, and it goes with the figure. */
  function fellPlate(node) {
    node.classList.remove('is-shown', 'is-lethal', 'is-selected');
    node.classList.add('is-felled');
    runOut(node);
    setTimeout(() => node.remove(), FX.fall + 80);
  }
  /** The plates: yours (what is coming, and what would be once what is shown is done) and each enemy's (what the shown action would leave it). */
  function renderPlates(enemies, table, threat, look) {
    el.you.hidden = false;
    el.you.dataset.threat = threat.state;
    fillPlate(el.you, { name: 'You', health: table.health, maxHealth: table.maxHealth, tags: table.tags, intent: threat.plate, losing: threat.after ?? threat.taken, incoming: threat });
    el.you.dataset.coming = threat.text;
    for (const [id, node] of plates) {
      if (enemies.some((e) => e.id === id)) continue;
      plates.delete(id);
      if (!motion || !el.dialog.open) { node.remove(); continue; }
      fellPlate(node);
    }
    const foes = look.p?.ok && !look.p.bare ? look.p.foes : {};
    const unanswered = unansweredBy(handlers.scene()?.battle, look.p);
    for (const e of enemies) {
      let node = plates.get(e.id);
      if (!node) {
        node = part('li', 'battle-plate battle-enemy');
        plates.set(e.id, node);
        el.enemies.append(node);
      }
      node.dataset.enemy = e.type;
      node.dataset.intent = e.intent ?? '';
      node.dataset.type = e.type;
      node.classList.toggle('is-warden', e.id === guardian?.id && boss.on);
      if (e.rank) node.dataset.elite = e.rank; else delete node.dataset.elite;
      node.toggleAttribute('data-open', !!e.open);
      node.toggleAttribute('data-heavy', !!e.heavy);
      node.classList.toggle('is-unanswered', e.intent === 'counter' && unanswered.has(e.id));
      node.classList.toggle('is-selected', enemies.length > 1 && e.id === look.sel);
      node.setAttribute('aria-label', `${e.label}${enemies.length > 1 && e.id === look.sel ? ' · selected' : ''}`);
      const f = foes[e.id];
      const hit = f && (f.sum || f.damage > 0) ? f : null;
      fillPlate(node, {
        name: e.name, health: e.health, maxHealth: e.maxHealth, tags: e.tags,
        // Keep the Stair-warden's multi-line reactive watch text; normal enemies stay icon-only under the bar.
        intent: e.answers ? e.brief : '', short: e.answers ? e.briefShort : '',
        losing: hit ? hit.damage : 0, after: hit ? hit.after : null, lethal: !!hit?.lethal,
        counter: e.intent === 'counter' ? e.counter : null,
      });
    }
    if (boss.on) { const f = foes[guardian?.id]; boss.bar(handlers.scene().battle, f && (f.sum || f.damage > 0) ? f : null); }
    plateDirty = true;
    heights.clear();
  }

  // ---------------------------------------------------------------- the bar

  /** The bar's buttons, Attack, Guard and the skill: made once, so a press on one is never lost to a redraw. */
  function actButton(kind, parts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `battle-act battle-act--${kind}`;
    b.dataset.key = kind;
    b.append(...parts.map((p) => part('span', `battle-act__${p}`)));
    for (const n of b.children) n.setAttribute('aria-hidden', 'true');
    el.bar?.append(b);
    return b;
  }
  // (`rider`: the shorts of the riders and links the gear puts on it, ui/battleText.js barRiders; `why` takes its place when refused.)
  const attackEl = actButton('attack', ['name', 'why', 'num', 'glow', 'rider']);
  const guardEl = actButton('guard', ['name', 'why', 'num', 'glow', 'rider']);
  const skillEl = actButton('skill', ['name', 'why', 'num', 'glow', 'rider']);
  /** What a bar button says of itself: its label, whether it can be pressed, and "used" once the bar is. */
  function markAct(b, x) {
    b.setAttribute('aria-label', x.label);
    b.title = x.label;
    b.toggleAttribute('data-used', x.used);
    // The move done this turn wears a seal (css/weapon.css); the others rest till the next.
    b.toggleAttribute('data-taken', !!(x.used && x.taken));
    if (x.enabled) { b.removeAttribute('aria-disabled'); delete b.dataset.disabled; } else { b.setAttribute('aria-disabled', 'true'); b.dataset.disabled = ''; }
  }
  /** What a bar button says once the bar is used: the move done ("done"), or the others ("rests", till next turn). */
  const usedWord = (x) => (x.taken ? 'done' : 'rests');
  /** Like hand cards, the weapon gives its values in text. A plus sign distinguishes block. */
  function showMoveValue(num, { damage = null, block = null, lethal = false }) {
    const guards = damage === null && block !== null;
    setText(num, guards ? `+${block}` : String(damage ?? ''));
    num.toggleAttribute('data-block', guards);
    num.toggleAttribute('data-lethal', lethal && damage !== null);
  }
  /** Fill the Attack button (ui/battleText.js battleAttackButton): its verb, what it would deal, or why not. How that adds up (its `sum`) is left to its label: the number says enough. */
  function renderAttack(a) {
    const [name, why, num, glow, rider] = attackEl.children;
    setText(glow, a.glow ? `+${a.glow} Glow` : '');
    setText(rider, a.why || a.used ? '' : a.rider);
    setText(name, a.verb);
    setText(why, a.used ? usedWord(a) : a.why);
    showMoveValue(num, a);
    markAct(attackEl, a);
  }
  /** Fill the Guard button (battleGuardButton): the block it would give, or "used". */
  function renderGuard(g) {
    const [name, why, num, glow, rider] = guardEl.children;
    setText(glow, g.glow ? `+${g.glow} Glow` : '');
    setText(rider, g.why || g.used ? '' : g.rider);
    setText(name, g.verb);
    setText(why, g.used ? usedWord(g) : g.why);
    showMoveValue(num, g);
    markAct(guardEl, g);
  }
  /**
   * Fill the Skill button (battleSkillButton): the skill's name, what it comes to on the selected enemy, and the Glow
   * it costs ("2 Glow"; "needs 2 Glow" when there is not enough). Bare-handed there is none, and the bar is two buttons.
   */
  function renderSkill(s) {
    skillEl.hidden = !s;
    el.bar?.toggleAttribute('data-skill', !!s);
    if (!s) return;
    const [name, why, num, glow, rider] = skillEl.children;
    setText(name, s.name);
    setText(rider, s.why || s.used ? '' : s.rider);
    setText(why, s.used ? usedWord(s) : s.short ? '' : s.why);
    setText(glow, s.used ? '' : s.short ? `needs ${s.cost} Glow` : `${s.cost} Glow`);
    skillEl.toggleAttribute('data-short', s.short);
    showMoveValue(num, s);
    markAct(skillEl, s);
  }
  /** The weapon card the bar stands on: the weapon's picture (ui/iconArt.js) and its name. Redrawn only when the weapon changes. */
  const weaponEl = el.dialog.querySelector('#battle-weapon');
  const weaponArt = el.dialog.querySelector('#battle-weapon-art');
  const weaponName = el.dialog.querySelector('#battle-weapon-name');
  const weaponPicture = el.dialog.querySelector('#battle-weapon-picture');
  let weaponShown;
  function renderWeapon(id) {
    if (!weaponEl || id === weaponShown) return;
    weaponShown = id;
    const w = battleWeapon(id);
    setText(weaponName, w.name);
    weaponEl.setAttribute('aria-label', w.label);
    weaponEl.toggleAttribute('data-bare', !w.id);
    // A drawn picture of our own (pure strings from ui/iconArt.js); none bare-handed.
    const pic = w.id ? itemIcon(w.id) : null;
    if (weaponArt) weaponArt.innerHTML = pic ? iconMarkup(w.id, pic, 'icon-art battle-weapon__pic') : '';
    // On a wide screen the card wears its own picture if it has one, else its skill's (css/weapon.css); none bare-handed.
    const artId = w.id && cardImage(w.id) ? w.id : w.skill;
    if (weaponPicture) weaponPicture.replaceChildren(...(artId ? [cardPicture(artId)] : []));
  }
  /** Energy as a row of pips, lit for what is left, and "/3 energy" (shown on a wide screen: css/weapon.css). More than a turn's, held over, adds pips. */
  function renderEnergyPips(energy, max) {
    const pips = el.energy.querySelector('.battle-orb__pips');
    const of = el.energy.querySelector('.battle-orb__of');
    if (!pips || !of) return;
    const n = Math.max(energy, max);
    while (pips.children.length < n) pips.append(part('i', 'battle-orb__pip'));
    while (pips.children.length > n) pips.lastChild.remove();
    [...pips.children].forEach((p, i) => p.classList.toggle('is-lit', i < energy));
    setText(of, `/${max} energy`);
  }
  /** The lantern's Glow as five pips (battleGlow): lit, and those what is shown would give (coming) or take (going). */
  function renderGlow(g) {
    if (!el.glow) return;
    const pips = el.glow.children[1];
    while (pips.children.length < g.max) pips.append(part('i', 'battle-glow__pip'));
    while (pips.children.length > g.max) pips.lastChild.remove();
    g.pips.forEach((state, i) => {
      const pip = pips.children[i];
      pip.classList.toggle('is-lit', state === 'lit' || state === 'going');
      pip.classList.toggle('is-coming', state === 'coming');
      pip.classList.toggle('is-going', state === 'going');
      // The ember a blow would take when the turn ends: cracked in advance.
      pip.classList.toggle('is-risk', i === g.risk && state === 'lit');
    });
    if (el.glow.children[2]) setText(el.glow.children[2], String(g.after));
    if (el.glow.getAttribute('aria-label') !== g.label) el.glow.setAttribute('aria-label', g.label);
    if (el.glow.title !== g.note) el.glow.title = g.note;
    el.glow.classList.toggle('is-empty', g.glow === 0);
  }
  /** The cards played of the turn's two, as pips (battlePlays): a spent pip for each, and "+1" while a card more is free. */
  function renderPlays(p) {
    if (!el.plays) return;
    const [, pips, free] = el.plays.children;
    const reads = `${p.played}/${p.limit}`;
    if (pips.dataset.reads !== reads) {
      pips.dataset.reads = reads;
      pips.replaceChildren(...Array.from({ length: p.limit }, (_, i) => part('i', `battle-plays__pip${i < p.played ? ' is-spent' : ''}`)));
    }
    setText(free, p.free > 0 ? `+${p.free}` : '');
    el.plays.setAttribute('aria-label', p.label);
    el.plays.title = p.note;
    el.plays.classList.toggle('is-spent', p.played >= p.limit);
  }

  // ---------------------------------------------------------------- the scene

  /** Redraw the scene. `how` says what was just done, for the cards: `{ flight, fresh, delay }`. */
  function render(how = {}) {
    const sc = handlers.scene();
    if (!sc || acting) return;
    const b = sc.battle;
    const table = battleTable(b);
    const plays = battlePlays(b);
    sc.landingTitle?.(el.dialog);
    setText(el.turn, table.turn);
    renderTerms([...battleTermPills(sc.terms, sc.ground, plays.free), ...(sc.songPills ?? [])]);
    setText(el.status, describeBattleStatus(b));
    setText(el.hint, describeHint(b, pending, sc.terms));
    setText(el.energy.firstElementChild, String(table.energy));
    el.energy.setAttribute('aria-label', `Energy ${table.energy} of ${table.maxEnergy}`);
    el.energy.classList.toggle('is-empty', table.energy === 0);
    renderEnergyPips(table.energy, table.maxEnergy);
    // The orb's gold: the share of this turn's energy left (more than a turn's, held over, fills it).
    el.energy.style.setProperty('--fill', String(table.maxEnergy > 0 ? Math.min(1, table.energy / table.maxEnergy) : 0));
    for (const [pile, n, what] of [[el.drawPile, table.draw, 'Draw pile'], [el.discardPile, table.discard, 'Discard pile'], [exhaustedPile, table.exhausted, 'Exhausted pile']]) {
      if (!pile) continue;
      setText(pile, String(n));
      pile.setAttribute('aria-label', `${what}: ${n} (press to inspect)`);
      pile.title = `${what} (${n}) · press to inspect`;
      pile.classList.toggle('is-empty', n === 0);
    }
    if (exhaustedBox) exhaustedBox.hidden = table.exhausted === 0;
    const enemies = battleEnemies(b);
    // The plates follow what is shown; the controls do not, so a press on one is never lost to a redraw.
    const look = lookOf(b);
    const threat = battleThreat(b, look.p);
    picture = { sc, enemies, look, threat };
    const plateNext = JSON.stringify([enemies, table, threat, look]);
    if (plateNext !== plateSig) {
      plateSig = plateNext;
      renderPlates(enemies, table, threat, look);
    }
    // The Glow follows what is shown too (its pips are never replaced, only marked).
    renderGlow(battleGlow(b, look.p, { ending: !drag && shown?.kind === 'endTurn' }));
    renderWeapon(sc.weapon ?? null);
    // (A kept card that has left the hand, by whatever way, is kept no longer.)
    const held = b.handCards();
    kept = kept.filter((i) => held[i] && !held[i].retain);
    const plain = sc.plain ?? null;
    const cards = battleHandButtons(b, look.sel, kept, { kindle: !kindleOff, plain });
    const belt = battlePouchButtons(b, look.sel, sc.terms, plain);
    const basics = battleBasicButtons(b, pending, kept, sc.terms);
    const keep = battleKeepButton(b, { on: keepAsked || keepDue(b), kept });
    const kindle = battleKindleButton(b, { off: kindleOff });
    const attack = battleAttackButton(b, look.sel, sc.verb ?? 'Attack', plain);
    const guard = battleGuardButton(b, plain);
    const skill = battleSkillButton(b, look.sel, plain);
    const choices = pending ? choiceButtons(b, pending) : [];
    // Nothing left but to end the turn: End turn is lit (the turn is never ended for you).
    const spent = turnIsSpent(b);
    const next = JSON.stringify([table, cards, belt, basics, keep, kindle, attack, guard, skill, plays, choices.map((c) => c.key), !!pending, spent]);
    if (next !== sig) {
      sig = next;
      const focusKey = el.dialog.contains(document.activeElement) ? document.activeElement.dataset.key ?? null : null;
      renderAttack(attack);
      renderGuard(guard);
      renderSkill(skill);
      renderPlays(plays);
      // While a tap on a card would mark it to keep, the cards that could be are edged (css/battle.css).
      el.stage.classList.toggle('is-keeping', keep.armed);
      if (how.flight) hand.play(how.flight.index, how.flight.to, how.flight.gone);
      hand.sync(cards, { fresh: !!how.fresh, delay: how.delay ?? 0 });
      if (pouchBelt) {
        pouchBelt.hidden = belt.length === 0;
        pouchBelt.style.setProperty('--n', String(belt.length));
        pouchBelt.replaceChildren(...belt.map((c, i) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'battle-belt-card';
          btn.dataset.key = `pouch${c.index}`;
          btn.dataset.pouch = String(c.index);
          btn.style.setProperty('--z', String(belt.length - i));
          // (Rebuilt while it is dragged: the card left on the belt stays faded.)
          if (drag?.source.kind === 'pouch' && drag.source.index === c.index) btn.classList.add('is-lifted');
          btn.setAttribute('aria-label', c.label);
          btn.title = c.label;
          if (!c.enabled) { btn.dataset.disabled = 'true'; btn.setAttribute('aria-disabled', 'true'); }
          // The pouch answers (ui/battleText.js pouchAnswer): a card that answers what the turn shows is lit, with a word over it.
          if (c.answer && c.enabled) {
            btn.classList.add('is-answer');
            const tag = document.createElement('span');
            tag.className = 'battle-belt-card__answer';
            tag.setAttribute('aria-hidden', 'true');
            tag.textContent = 'Now';
            btn.append(tag);
          }
          // A small card, as the hand's are, and a pip for each charge it holds (a spent one hollow).
          const face = createCardFace({ ...cardFaceOf(c.card, { kind: 'charged', charges: c.charges }), numbers: c.numbers });
          const uses = document.createElement('span');
          uses.className = 'battle-belt-card__uses';
          uses.setAttribute('aria-hidden', 'true');
          for (let i = 0; i < Math.max(c.charges, c.maxCharges ?? 0); i++) {
            const pip = document.createElement('span');
            pip.className = `battle-belt-card__pip${i < c.charges ? ' is-lit' : ''}`;
            uses.append(pip);
          }
          bindGlossary(btn, face);
          btn.append(face, uses);
          return btn;
        }));
      }
      // Use item is shown only when there is something to use (a greyed button that can never be pressed is clutter).
      // Keep stands with them, before End turn (it is no battle action: it says which card End turn keeps).
      // Kindle stands first while a Kindled card is in hand: it is a switch, lit while kindling is on.
      const basicsShown = basics.filter((x) => x.kind !== 'use' || x.enabled).flatMap((x) => (x.kind === 'endTurn' ? [...(kindle.shown ? [kindle] : []), keep, x] : [x]));
      el.basics.dataset.count = String(basicsShown.length);
      el.basics.replaceChildren(...basicsShown.map((x) => {
        // "End turn · keep Brace · +1 Glow": what is kept, and the Glow for energy left, are a part of their own, under the words (the first dot is not shown).
        const [text, ...rest] = x.kind === 'endTurn' ? x.text.split(' · ') : [x.text];
        const more = rest.join(' · ');
        const btn = button(`battle-basic battle-basic--${x.kind === 'endTurn' ? 'end' : x.kind} hud-button`, x.kind === 'use' ? '' : text, x.label, { key: `basic${x.kind}`, kind: x.kind }, { enabled: x.enabled, armed: x.armed });
        if (x.kind === 'use') {
          btn.innerHTML = `${iconMarkup('healingPotion', itemIcon('healingPotion'), 'battle-basic__icon')}${x.count > 0 ? `<span class="battle-basic__count" aria-hidden="true">${x.count}</span>` : ''}`;
        }
        if (more) { const sep = part('span', 'battle-basic__sep'); sep.textContent = ' · '; const m = part('span', 'battle-basic__more'); m.textContent = more; btn.append(sep, m); }
        if (x.kind === 'keep') btn.id = 'battle-keep';
        if (x.kind === 'kindle') { btn.id = 'battle-kindle'; btn.setAttribute('aria-pressed', String(!x.off)); btn.classList.toggle('is-off', x.off); }
        if (x.kind === 'endTurn' && spent) btn.classList.add('is-due');
        return btn;
      }));
      el.choices.replaceChildren(...choices.map((c, i) => button('battle-choice hud-button', c.text, c.label, { key: `choice${c.key}`, choice: String(i) })));
      el.choices.hidden = choices.length === 0;
      el.cancel.hidden = !pending;
      el.choiceRow.hidden = !pending;
      // Keep focus where it was. If what held it is gone (a card played, a button redrawn): the control now in
      // its place, else the first choice, else End turn. A scene just opened leaves focus be: nothing is shown unasked.
      const active = document.activeElement;
      const lost = !el.dialog.contains(active) || !active.isConnected || active === el.dialog || (focusKey !== null && active.dataset.key !== focusKey);
      if (el.dialog.open && focusKey !== null && lost) {
        const again = el.dialog.querySelector(`button[data-key="${focusKey}"]`);
        (again ?? el.choices.querySelector('button') ?? el.dialog.querySelector('.battle-basic--end'))?.focus({ preventScroll: true });
      } else if (el.dialog.open && pending && !el.choices.contains(active)) el.choices.querySelector('button')?.focus({ preventScroll: true });
    }
    surface.requestRepaint();
  }

  /** Is input being ignored (the hit pause, or the battle's end being shown)? */
  const busy = () => ending || boss.entering || now() < lockedUntil;

  /** Repaint every frame while effects play; when they are done, close the line up. */
  function tick() {
    if (!fx) return;
    if (now() - fx.t0 >= fx.timeline.duration) {
      fx = null;
      if (el.dialog.open && !ending) render();
      else surface.requestRepaint();
      return;
    }
    surface.requestRepaint();
    onFrame(tick);
  }

  /** Where the enemy `id` stands on the page (`{ clientX, clientY }`), or null. */
  function spotOf(id) {
    const i = id === undefined || id === null ? -1 : slots.indexOf(id);
    if (i < 0 || !lastView) return null;
    const r = el.canvas.getBoundingClientRect();
    const c = hexToScreen(lastView, lineupHex(i));
    const lift = lastView.giant && (i === 0 || plates.get(id)?.dataset.type === guardian.type) ? lastView.giant.figH * 0.48 : 0;
    return { clientX: r.left + c.x, clientY: r.top + c.y - lift };
  }

  /** The battle's end has been shown: hand back. */
  function finish() {
    endTimer = null;
    ending = false;
    // As the scene fades out: nothing said over it any more, and what fell does not stand up again.
    if (frozen) frozen = { ...frozen, enemies: frozen.enemies.filter((e) => !down.has(e.id)) };
    over = true;
    fx = null;
    surface.requestRepaint();
    handlers.onEnded?.();
  }

  function take(action) {
    if (busy()) return;
    const sc = handlers.scene();
    // A card played leaves the hand for what it was played on; a card that is used up does not come back.
    let flight = null;
    if (sc && action.type === 'card') {
      const gone = !!sc.battle.cardAt(action.index)?.exhaust || sc.battle.handCards()[action.index]?.charges === 1;
      flight = { index: action.index, to: spotOf(action.target), gone };
    }
    pending = null;
    aim = null;
    // What was shown is done.
    shown = null;
    hand.retell();
    acting = true;
    let r;
    try { r = handlers.onAct(action); } finally { acting = false; }
    if (typeof r === 'string' || !r) {
      showToast(r ?? '', { show: !!r });
      if (el.dialog.open) render();
      return;
    }
    showToast(r.text ?? '', { show: false });
    // A card played has left the hand: those after it have moved up one. A turn ended has kept what it was to keep.
    if (action.type === 'card') kept = kept.filter((i) => i !== action.index).map((i) => (i > action.index ? i - 1 : i));
    if (action.type === 'endTurn' || r.ended) { kept = []; keepAsked = false; }
    const timeline = battleFx(r.events ?? []);
    handlers.onSound?.(soundsOf(timeline));
    if (!r.ended) for (const rb of ribbonsOf(timeline)) setTimeout(() => showRibbon(rb.side), motion ? rb.at : 0);
    const playing = motion && timeline.duration > 0;
    // (The warden's end is held for its own length, and let go by a press.)
    const held = boss.act(r.events ?? [], timeline, () => { if (endTimer) { clearTimeout(endTimer); finish(); } });
    if (playing) {
      // A second action can take over before the previous effects finish.
      // The pending tick will follow the new timeline.
      if (!fx) onFrame(tick);
      fx = { t0: now(), timeline };
      lockedUntil = fx.t0 + timeline.pause;
    }
    if (r.ended) {
      // The battle is over: let its last blow be seen, then hand back.
      if (flight) hand.play(flight.index, flight.to, flight.gone);
      ending = true;
      // What fell, for as long as the scene fades out (`finish`): the Stair-warden alone stays, kneeling.
      if (held === null) for (const e of r.events ?? []) if (e.type === 'battleEnemyDown') down.add(e.id);
      // The hand and the controls draw back, and the light goes with them if you have fallen (css/battle.css).
      if (playing) {
        const lost = (r.events ?? []).some((e) => e.type === 'battleDefeated');
        el.stage.dataset.ending = lost ? 'lost' : 'over';
        // (The plates are not filled again: what fell shows that it has.)
        if (lost) runOut(el.you);
        for (const e of r.events ?? []) if (e.type === 'battleEnemyDown' && plates.has(e.id)) { fellPlate(plates.get(e.id)); plates.delete(e.id); }
      }
      if (held !== null) endTimer = setTimeout(finish, held);
      else if (playing) endTimer = setTimeout(finish, Math.min(END_HOLD, timeline.duration));
      else finish();
    } else if (el.dialog.open) {
      // A new turn's hand is dealt as the enemies finish what they showed.
      const fresh = action.type === 'endTurn';
      render({ flight, fresh, delay: fresh ? Math.max(200, Math.min(DEAL_MAX_MS, timeline.duration - FX.float)) : 120 });
    }
  }

  /** A refusal, felt: the card shifts in the hand and settles, a button gives a short shake. (The words are the toast's.) */
  function refuse(source) {
    if (!motion) return;
    if (source.kind === 'card') { hand.refuse(source.index); return; }
    const b = source.kind === 'attack' ? attackEl : source.kind === 'guard' ? guardEl : source.kind === 'skill' ? skillEl
      : source.kind === 'pouch' ? pouchBelt?.querySelector(`[data-pouch="${source.index}"]`) : el.basics.querySelector(`[data-kind="${source.kind}"]`);
    b?.animate?.([{ translate: '0' }, { translate: '-4px' }, { translate: '3px' }, { translate: '-1px' }, { translate: '0' }], { duration: 180, easing: 'ease-out' });
  }

  /** The control `source` stands for, as its button says it: `{ title, enabled, why }`, or null. */
  function controlOf({ battle, terms, verb }, source, sel) {
    // (A refused bar button's toast also gives the full line of each rider and link on it.)
    const said = (x) => `${x.why}${x.riders ? `. ${x.riders}` : ''}`;
    if (source.kind === 'attack') { const a = battleAttackButton(battle, sel, verb ?? 'Attack'); return { title: a.verb, enabled: a.enabled, why: said(a) }; }
    if (source.kind === 'guard') { const g = battleGuardButton(battle); return { title: g.verb, enabled: g.enabled, why: said(g) }; }
    if (source.kind === 'skill') { const s = battleSkillButton(battle, sel); return s && { title: s.name, enabled: s.enabled, why: said(s) }; }
    if (source.kind === 'kindle') { const k = battleKindleButton(battle, { off: kindleOff }); return { title: 'Kindle', enabled: k.enabled, why: 'no Kindled card in hand' }; }
    if (source.kind === 'card') return battleHandButtons(battle, sel, [], { kindle: !kindleOff })[source.index] ?? null;
    if (source.kind === 'keep') { const k = battleKeepButton(battle); return { title: k.text, enabled: k.enabled, why: k.why }; }
    if (source.kind === 'pouch') return battlePouchButtons(battle, sel, terms).find((c) => c.index === source.index) ?? null;
    const basic = battleBasicButtons(battle, null, [], terms).find((x) => x.kind === source.kind);
    return basic ? { title: basic.text, enabled: basic.enabled, why: basic.why } : null;
  }

  /** Do what `source` stands for, on the selected enemy (a click, a finger let go on it, Enter); refused, say why. */
  function press(source) {
    const sc = handlers.scene();
    if (!sc || busy()) return;
    const sel = selectedId(sc.battle);
    const c = controlOf(sc, source, sel);
    if (!c) return;
    // Keeping: a tap on a card marks it (or lets it go), where Keep was pressed, or by itself once it can no longer be played this turn.
    if (source.kind === 'card' && (keepAsked || (!c.enabled && keepDue(sc.battle)))) {
      const r = keepToggled(sc.battle, kept, source.index);
      if (r.why) { showToast(`${c.title}: ${r.why}`); return; }
      const marked = r.kept.includes(source.index);
      kept = r.kept;
      if (kept.length >= sc.battle.turnState().keep) keepAsked = false;
      showToast(marked ? `${c.title}: kept for next turn.` : `${c.title}: not kept.`);
      render();
      return;
    }
    if (!c.enabled) { showToast(`${c.title}: ${c.why}`); refuse(source); return; }
    if (source.kind === 'kindle') {
      kindleOff = !kindleOff;
      showToast(kindleOff ? 'Kindling off: Kindled cards play as written and keep your Glow.' : 'Kindling on: Kindled cards spend Glow for their better form.');
      render();
      return;
    }
    if (source.kind === 'keep') {
      keepAsked = !keepAsked;
      if (keepAsked || keepDue(sc.battle)) showToast('Tap a card to keep it for next turn.');
      render();
      return;
    }
    if (source.kind === 'use') {
      // Several things to use: choose one (a second press drops the choice).
      if (pending) { pending = null; render(); return; }
      const r = startChoice(sc.battle, source, sel);
      if (!r) return;
      if (r.action) take(r.action);
      else { pending = r.pending; render(); }
      return;
    }
    const action = actionOf(sc.battle, source.kind === 'endTurn' ? { kind: 'endTurn', keep: kept } : asSource(source), sel);
    if (action) take(action);
  }
  // The pips: a tap says the rule.
  el.plays?.addEventListener('click', () => { const sc = handlers.scene(); if (sc) showToast(battlePlays(sc.battle).note); });
  el.glow?.addEventListener('click', () => { const sc = handlers.scene(); if (sc) showToast(battleGlow(sc.battle).note); });

  (el.drawPile?.closest('.battle-pilebox') ?? el.drawPile)?.addEventListener('click', () => openPile('draw'));
  (el.discardPile?.closest('.battle-pilebox') ?? el.discardPile)?.addEventListener('click', () => openPile('discard'));
  (exhaustedBox ?? exhaustedPile)?.addEventListener('click', () => openPile('exhausted'));
  pileTabs?.addEventListener('click', (e) => {
    const tab = e.target.closest?.('[data-pile-tab]');
    if (tab) openPile(tab.dataset.pileTab, { toggle: false });
  });
  pileClose?.addEventListener('click', closePile);
  pileView?.addEventListener('click', (e) => { if (e.target === pileView) closePile(); });
  for (const box of [el.enemies, el.you]) {
    box?.addEventListener('click', (e) => {
      const chip = e.target.closest('.battle-tag');
      if (!chip) return;
      e.stopPropagation();
      showToast(tagNote(chip.dataset.full ?? chip.textContent));
    });
  }
  /**
   * The buttons in `box` are shown while pressed, hovered or focused by the keyboard, and done by a click
   * (`sourceOf`: the source a button stands for, or null). Sliding off one shows nothing, and no click follows.
   * A finger is followed here, not left to the click: held long enough to read, a press gives no click at all
   * (it is a long press, and would open a menu), so letting go on the button does it and the click after is dropped.
   */
  function wire(box, sourceOf) {
    if (!box) return;
    const at = (node) => { const b = node?.closest?.('button'); return b && box.contains(b) ? b : null; };
    box.addEventListener('pointerover', (e) => { const b = at(e.target); const s = b && sourceOf(b); if (s) show(s); });
    box.addEventListener('pointerout', (e) => { const b = at(e.target); if (b && sourceOf(b) && at(e.relatedTarget) !== b) show(null); });
    box.addEventListener('focusin', (e) => { const b = at(e.target); const s = b && sourceOf(b); if (s && b.matches(':focus-visible')) show(s); });
    box.addEventListener('focusout', (e) => { const b = at(e.target); if (b && sourceOf(b) && same(sourceOf(b), shown)) show(null); });
    let held = null; // a finger down on a button: { b, id }
    // (A charged card dragged off the belt is no press: belt drag, below.)
    const dragged = () => (hand.dragging && drag?.source.kind === 'pouch') || now() - beltDropped < 700;
    const on = (b, e) => at(document.elementFromPoint(e.clientX, e.clientY)) === b;
    box.addEventListener('pointerdown', (e) => {
      const b = e.pointerType === 'mouse' ? null : at(e.target);
      held = b && sourceOf(b) ? { b, id: e.pointerId } : null;
    });
    box.addEventListener('pointermove', (e) => { if (held && e.pointerId === held.id && !dragged()) show(on(held.b, e) ? sourceOf(held.b) : null); });
    box.addEventListener('pointerup', (e) => {
      if (!held || e.pointerId !== held.id) return;
      const { b } = held;
      held = null;
      if (dragged()) return;
      if (!on(b, e)) { show(null); return; }
      handledTouch = true;
      press(sourceOf(b));
    });
    box.addEventListener('pointercancel', (e) => { if (held && e.pointerId === held.id) { held = null; show(null); } });
    box.addEventListener('contextmenu', (e) => { if (held) e.preventDefault(); });
    box.addEventListener('click', (e) => {
      if (dragged()) return;
      const b = at(e.target);
      const s = b && sourceOf(b);
      if (s) press(s);
    });
  }
  wire(el.bar, (b) => (b === attackEl ? { kind: 'attack' } : b === guardEl ? { kind: 'guard' } : b === skillEl ? { kind: 'skill' } : null));
  wire(el.basics, (b) => (b.dataset.kind ? { kind: b.dataset.kind } : null));
  wire(pouchBelt, (b) => (b.dataset.pouch !== undefined ? { kind: 'pouch', index: Number(b.dataset.pouch) } : null));
  el.choices.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-choice]');
    const sc = handlers.scene();
    if (!b || !sc || !pending) return;
    const c = choiceButtons(sc.battle, pending)[Number(b.dataset.choice)];
    if (!c) return;
    const r = pickChoice(sc.battle, pending, c.pick, selectedId(sc.battle));
    if (r.action) take(r.action);
    else { pending = r.pending; render(); }
  });
  el.cancel.addEventListener('click', () => { pending = null; render(); });
  // The battle cannot be skipped: Escape closes a pile overlay or drops a choice, never the scene.
  el.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (pileOpen) { closePile(); return; }
    if (pending) { pending = null; render(); }
  });

  /** Select enemy `id` (it stands): every aimed action, and every number, is now on it. */
  function select(id) {
    if (id === selected) return;
    selected = id;
    render();
  }
  // Keys: A the Attack button, G Guard, S the skill, 1–9 a card, K Keep, E End turn (each focuses it, so it is shown; Enter does it); ← → the enemy.
  document.addEventListener('keydown', (e) => {
    const sc = handlers.scene();
    if (!el.dialog.open || !sc || pileOpen || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    let to = null;
    if (key === 'a') to = attackEl;
    else if (key === 'g') to = guardEl;
    else if (key === 's') to = skillEl.hidden ? null : skillEl;
    else if (key === 'k') to = el.basics.querySelector('button[data-kind="keep"]');
    else if (key === 'e') to = el.basics.querySelector('button[data-kind="endTurn"]');
    else if (key >= '1' && key <= '9') to = el.hand.querySelector(`button[data-key="card${Number(key) - 1}"]`);
    else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      // In the order they stand in the picture.
      const line = slots.filter((id) => sc.battle.enemies().some((x) => x.id === id && x.health > 0));
      if (line.length > 1) select(line[(line.indexOf(selectedId(sc.battle)) + (key === 'ArrowRight' ? 1 : line.length - 1)) % line.length]);
      e.preventDefault();
      return;
    } else return;
    if (!to) return;
    e.preventDefault();
    // (Already focused, by a click: focusing it again says nothing, and nothing would be shown.)
    if (document.activeElement === to) to.blur();
    to.focus({ preventScroll: true, focusVisible: true });
  });

  // ---------------------------------------------------------------- pointing at the picture

  const hexOf = (e) => {
    if (!lastView || !handlers.scene()) return null;
    const p = eventToCanvasPoint(e, el.canvas.getBoundingClientRect());
    if (lastView.giant) {
      const foe = foeNear(e);
      if (!foe) return LINEUP_PLAYER;
      const at = lineupHex(slots.indexOf(foe.id));
      return { q: Math.round(at.q), r: Math.round(at.r) };
    }
    return screenToHex(lastView, p.x, p.y);
  };
  /**
   * The living enemy a pointer event is on or nearest to: its figure, the
   * plate under it, or anywhere within a hex and a bit of it. Null if none.
   */
  function foeNear(e) {
    const sc = handlers.scene();
    if (!sc || !lastView) return null;
    const r = el.canvas.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const s = lastView.size;
    let best = null;
    let near = Infinity;
    for (const foe of battleEnemies(sc.battle)) {
      const i = slots.indexOf(foe.id);
      if (i < 0) continue;
      // A small phone may spread the health bars beyond their figures.
      if (hand.phone || lastView.giant) {
        const box = plates.get(foe.id)?.getBoundingClientRect();
        if (box && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom) return foe;
      }
      const c = hexToScreen(lastView, lineupHex(i));
      if (lastView.giant) {
        const dx = Math.abs(x - c.x);
        const reach = Math.max(28, lastView.giant.playerH * 1.4);
        const hit = foe.type === guardian.type ? onGiant(lastView, c, x, y)
          : dx <= reach && y > c.y - reach * 1.35 && y <= c.y + 12;
        if (hit && dx < near) { near = dx; best = foe; }
        continue;
      }
      const dx = Math.abs(x - c.x);
      const dy = y - c.y;
      const onIt = dx <= s * 0.95 && dy >= -s * 1.2 && dy <= s * 1.1 + plateRoom;
      const d = Math.hypot(dx, dy);
      if ((onIt || d <= s * 1.4) && d < near) { near = d; best = foe; }
    }
    return best;
  }

  // A tap on an enemy (its figure or its plate) selects it, and says what it is; on yourself, how you stand. No turn.
  el.canvas.addEventListener('click', (e) => {
    const sc = handlers.scene();
    if (!sc) return;
    const point = eventToCanvasPoint(e, el.canvas.getBoundingClientRect());
    const badge = intentBadges.findLast((b) => Math.abs(point.x - b.x) <= b.halfW + 3 && Math.abs(point.y - b.y) <= b.halfH + 3);
    if (badge) {
      const enemy = battleEnemies(sc.battle).find((foe) => foe.id === badge.id);
      if (enemy) showToast(enemy.open ? `Off balance · Each strike deals ${enemy.open} extra damage.` : intentLines(enemy.intentText));
      return;
    }
    const h = hexOf(e);
    if (!h) return;
    const foe = foeNear(e);
    if (foe) {
      select(foe.id);
      showToast(inspectEnemy(foe));
    } else if (lastView) {
      const r = el.canvas.getBoundingClientRect();
      const you = hexToScreen(lastView, LINEUP_PLAYER);
      if (Math.hypot(e.clientX - r.left - you.x, e.clientY - r.top - you.y) <= lastView.size * 1.1) {
        showToast(describeBattleStatus(sc.battle));
      }
    }
  });
  el.canvas.addEventListener('pointermove', (e) => {
    const h = hexOf(e);
    if ((h === null) !== (hovered === null) || (h && hovered && !hexEquals(h, hovered))) {
      hovered = h;
      surface.requestRepaint();
    }
  });
  el.canvas.addEventListener('pointerleave', () => { hovered = null; surface.requestRepaint(); });

  // ---------------------------------------------------------------- dragging a card (the hand's, or a charged one from the belt)

  /** The drag of `source` begins. A card that needs an enemy, with several standing, must be let go over one; any other, simply up out of where it was. */
  function dragStart(source) {
    const sc = handlers.scene();
    if (!sc || busy()) return false;
    const card = controlOf(sc, source, selectedId(sc.battle));
    if (!card) return false;
    const target = source.kind === 'pouch'
      ? sc.battle.pouchCards().find((c) => c.index === source.index)?.target
      : sc.battle.handCards()[source.index]?.target;
    const several = sc.battle.enemies().filter((x) => x.health > 0).length > 1;
    drag = { source, aimed: card.enabled && several && !!target, why: card.enabled ? '' : `${card.title}: ${card.why}` };
    pending = null;
    aim = null;
    render();
    return true;
  }
  /** Would letting go here play it ('ready'), or is it a card that can't be played ('bad')? */
  function dragMove(e, lifted) {
    if (!drag) return '';
    if (drag.why) return lifted ? 'bad' : '';
    const pointed = drag.aimed ? foeNear(e)?.id ?? null : null;
    if (pointed !== aim) { aim = pointed; render(); }
    return (drag.aimed ? pointed !== null : lifted) ? 'ready' : '';
  }
  function dragDrop(e, lifted) {
    if (!drag) return;
    const sc = handlers.scene();
    const { source, aimed, why } = drag;
    if (source.kind === 'pouch') { beltDropped = now(); pouchBelt?.querySelector('.is-lifted')?.classList.remove('is-lifted'); }
    const pointed = aimed ? foeNear(e)?.id ?? null : null;
    drag = null;
    aim = null;
    if (why) { if (lifted) showToast(why); render(); return false; }
    // Dropped on an enemy, that enemy is the selected one from here on.
    if (pointed !== null) selected = pointed;
    const action = sc && (aimed ? pointed !== null : lifted) ? actionOf(sc.battle, asSource(source), selectedId(sc.battle)) : null;
    if (action) take(action); else render();
    return !!action;
  }
  function dragEnd() {
    if (drag?.source.kind === 'pouch') { beltDropped = now(); pouchBelt?.querySelector('.is-lifted')?.classList.remove('is-lifted'); }
    drag = null;
    aim = null;
    render();
  }

  // A charged card on the belt is picked up as a hand card is: past a few pixels a press is a drag, and the hand
  // takes it (ui/battleHand.js `pickUp`), drawn full size, trailing and swinging as a hand card does; let go over the
  // fight (over an enemy, where it needs one), it is played. A press that doesn't move stays a tap (wire, below).
  /** A press on a charged card, not yet a drag: `{ b, id, sx, sy }`. */
  let beltPress = null;
  let beltDropped = 0; // when a belt drag last ended (ms): the click after it is no press
  pouchBelt?.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('button[data-pouch]');
    if (!b || beltPress || drag || hand.dragging || (e.button !== undefined && e.button > 0)) return;
    beltPress = { b, id: e.pointerId, sx: e.clientX, sy: e.clientY };
  });
  pouchBelt?.addEventListener('pointermove', (e) => {
    const d = beltPress;
    if (!d || e.pointerId !== d.id || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < BELT_DRAG_START) return;
    beltPress = null;
    const index = Number(d.b.dataset.pouch);
    const sc = handlers.scene();
    const c = sc && battlePouchButtons(sc.battle, selectedId(sc.battle), sc.terms, sc.plain ?? null).find((x) => x.index === index);
    if (!c || dragStart({ kind: 'pouch', index }) === false) return;
    show(null);
    const face = { ...cardFaceOf(c.card, { kind: 'charged', charges: c.charges }), numbers: c.numbers };
    // Clear of the belt: above its top (in the hand's layer, which covers the scene).
    const lifted = (p) => !!pouchBelt && p.y + el.hand.getBoundingClientRect().top < pouchBelt.getBoundingClientRect().top - 12;
    const rect = pouchBelt.querySelector(`[data-pouch="${index}"]`)?.getBoundingClientRect() ?? d.b.getBoundingClientRect();
    if (!hand.pickUp(face, index, rect, e, lifted)) { dragEnd(); return; }
    e.preventDefault();
    pouchBelt.querySelector(`[data-pouch="${index}"]`)?.classList.add('is-lifted');
  });
  for (const type of ['pointerup', 'pointercancel']) pouchBelt?.addEventListener(type, (e) => { if (beltPress?.id === e.pointerId) beltPress = null; });

  // ---------------------------------------------------------------- the hand

  const hand = createBattleHand(
    { stage: el.stage, layer: el.hand, drawPile: el.drawPile, discardPile: el.discardPile, cornerL: el.cornerL, cornerR: el.cornerR },
    {
      canUse: () => !busy() && !!handlers.scene(),
      onTap(index) { press({ kind: 'card', index }); },
      // The card looked at (hovered, pressed, focused) is shown on the plates.
      onShow(index) {
        if (index !== null) show({ kind: 'card', index });
        else if (shown?.kind === 'card') show(null);
      },
      onDragStart: (index) => dragStart({ kind: 'card', index }),
      onDragMove: (index, e, lifted) => dragMove(e, lifted),
      onDrop: (index, e, lifted) => dragDrop(e, lifted),
      onDragEnd: () => dragEnd(),
    },
    { motion },
  );

  return {
    /** Open the scene (or refresh it) for the battle under way; `message` is what to show for the last turn. */
    show(message) {
      if (message !== undefined) showToast(message, { show: false });
      const opened = !el.dialog.open;
      if (opened) {
        pending = null;
        aim = null;
        selected = null;
        shown = null;
        keepAsked = false;
        kept = [];
        kindleOff = false;
        sig = null;
        plateSig = null;
        plateRoom = PLATE_ROOM;
        fx = null;
        frozen = null;
        over = false;
        down.clear();
        lastStair = null;
        lastLiving = [];
        slots = [];
        drag = null;
        closePile();
        clearTermIntro();
        delete el.stage.dataset.ending;
        el.enemies.replaceChildren();
        plates.clear();
        el.dialog.showModal();
        hand.start();
        const openBattle = handlers.scene().battle;
        guardian = openBattle.enemies().find(e => ENEMY_TYPES[e.type]?.guardian || ENEMY_TYPES[e.type]?.keeper || encounterArt(e.type)?.captain) ?? null;
        el.dialog.classList.toggle('has-guardian-company', !!guardian && openBattle.enemies().length > 1);
        boss.open(openBattle, !!terrain3d());
        const intro = openingSounds(openBattle);
        if (intro.length) handlers.onSound?.(intro);
      }
      render();
      if (opened) {
        const sc = handlers.scene();
        if (sc) showTermIntro([...battleTermPills(sc.terms, sc.ground, sc.battle.turnState().free), ...(sc.songPills ?? [])]);
      }
    },
    close() {
      pending = null;
      hovered = null;
      aim = null;
      shown = null;
      keepAsked = false;
      kept = [];
      drag = null;
      closePile();
      clearTermIntro();
      if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
      el.message?.removeAttribute('data-shown');
      if (arenaEl) arenaEl.style.transform = '';
      hand.stop();
      arena = layout = picture = null;
      el.dialog.querySelector('.landing-title')?.remove();
      boss.close();
      if (endTimer) { clearTimeout(endTimer); endTimer = null; }
      ending = false;
      fx = null;
      if (el.dialog.open) el.dialog.close();
    },
    setQuality(profile) {
      gl?.setQuality?.(profile);
      if (el.dialog.open) surface.requestRepaint();
    },
    get open() { return el.dialog.open; },
    /** Is the battle's end still being shown (the scene is open though the battle is over)? */
    get ending() { return ending; },
  };
}
