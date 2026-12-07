/**
 * The battle scene: a modal dialog that fills the screen, so no tap reaches
 * the map behind it. The fight takes the upper part: you and the line of
 * enemies (render/battleArt.js; a picture only: a battle has no positions)
 * on the ground it is fought on, and under each figure its name, health and
 * statuses, and for an enemy what it will do. Along the bottom edge is the
 * hand (ui/battleHand.js: large cards held in a fan), with your energy and
 * the draw pile to its left and the discard pile and the basic actions
 * (Strike, Use item, End turn, Flee) to its right; above it, what last
 * happened.
 *
 * DOM only. What it shows comes from ui/battleText.js; every action it
 * takes is a battle action through the turn pipeline (main.js `onAct`).
 *
 * **Playing a card.** Tap it, then an enemy in the picture or one of the
 * choice buttons (keyboard users have the buttons). Or **drag** it: onto an
 * enemy when there are several to choose between, or simply up out of the
 * hand when there is nothing to choose. While a card is aimed, each enemy it
 * could strike shows what it would take, brightest on the one pointed at. A
 * card that can't be played can still be picked up; it goes back, and the
 * scene says why. Escape or Cancel drops the choice; nothing closes the
 * scene but the battle's end.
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
import { attachCanvasSurface } from '../render/canvasSurface.js';
import { hexToScreen, screenToHex } from '../render/gridView.js';
import { drawBattle, lineupGround, lineupHex, lineupTiles, lineupView, lineupTiltView, lineupTiltGround, LINEUP_PLAYER } from '../render/battleArt.js';
import { hexEquals } from '../world/hex.js';
import { eventToCanvasPoint } from './pointerInput.js';
import {
  battleEnemies, battleThreat, battleHandButtons, battlePouchButtons, battleBasicButtons, battleTable, choiceButtons, choiceTargets, describeBattleStatus,
  battleTermPills, describeHint, pickChoice, startChoice, tagNote, tagAffix, tagGlyph, tapChoice, targetPreviews, turnIsSpent,
} from './battleText.js';
import { battleFx, effectsAt, ribbonsOf, soundsOf, visualsAt, FX } from './battleFx.js';
import { createCardFace } from './cardFace.js';
import { cardFaceOf } from './eventText.js';
import { createBattleHand } from './battleHand.js';
import { createFrameGate } from '../core/frameGate.js';
import { ENEMY_TYPES } from '../data/enemies.js';
import { glyphNode } from './glyphs.js';

/** The longest the scene stays after the battle's last blow (ms). */
const END_HOLD = 700;
/**
 * When nothing is left to play (ui/battleText.js turnIsSpent), the turn ends by
 * itself this long after the last card (ms): long enough to see it land and to
 * flee instead, short enough not to wait on a tap that has only one answer.
 */
const AUTO_END_MS = 850;
/** How long an inspection / refusal toast stays visible over the hand (ms). */
const TOAST_MS = 4200;
/** The longest the new hand waits after End turn for the enemies' acts to play (ms). */
const DEAL_MAX_MS = 500;
/** The room a figure's plate (name, health, statuses, intent) takes under its hex (CSS px), and the widest a plate is. */
const PLATE_ROOM = 92;
const PLATE_MAX = 210;
/** A plate narrower than this drops the intent's sentence (the badge over the figure says it). */
const PLATE_NARROW = 112;

/**
 * @param {{ dialog: HTMLDialogElement, stage: HTMLElement, turn: HTMLElement, status: HTMLElement, canvas: HTMLCanvasElement,
 *   enemies: HTMLElement, you: HTMLElement, hint: HTMLElement, choiceRow: HTMLElement, choices: HTMLElement,
 *   cancel: HTMLButtonElement, hand: HTMLElement, basics: HTMLElement, message: HTMLElement, energy: HTMLElement,
 *   drawPile: HTMLElement, discardPile: HTMLElement, cornerL: HTMLElement, cornerR: HTMLElement }} el
 * @param {{ scene: () => { battle: object, tileAt: Function, sanctuary: object } | null,
 *   onAct: (action: object) => string | { text: string, events: object[], ended: boolean },
 *   onEnded?: () => void, onSound?: (sounds: { at: number, name: string }[]) => void, motion?: boolean,
 *   createGl?: ((canvas: HTMLCanvasElement, onRestore: () => void) => { draw: Function, render: Function }) | null }} handlers
 *   `createGl`: makes the WebGL terrain under the scene's canvas (render/glTerrain.js), where the main
 *   map has it; the ground is then drawn in 3D under the tilted camera. Without it the picture is flat.
 *   `onAct` takes a battle-module action (main.js turns it into a pipeline action). Refused, it
 *   returns why (a string). Taken, it returns what to show, the events it made, and whether the
 *   battle is over; then `onEnded` is called once the last blow has been shown.
 * @param {(err: unknown, context?: string) => void} report
 */
export function createBattlePanel(el, handlers, report) {
  /** @type {import('./battleText.js').BattlePending | null} */
  let pending = null;
  let hovered = null;
  /** The enemy id pointed at while a card is aimed (by hover or by a drag), or null. */
  let aim = null;
  let lastView = null;
  let sig = null;
  /** Which enemy id stands in each place of the picture. Held still while effects play. */
  let slots = [];
  /** The last picture drawn from a live battle, shown on while its last blow plays out. */
  let frozen = null;
  /** The last living enemies seen before an action (so a freshly slain foe stays visible while its fall plays). */
  let lastLiving = [];
  /** The effects playing: `{ t0, timeline }`, or null. */
  let fx = null;
  /** Which pile overlay is currently open ('draw' | 'discard' | null). */
  let pileOpen = null;
  let toastTimer = null;
  const arenaEl = el.stage?.querySelector('.battle-arena') ?? null;
  const pouchBelt = el.stage?.querySelector('#battle-pouch') ?? null;
  const pileView = el.stage?.querySelector('#battle-pile-view') ?? null;
  const pileTitle = pileView?.querySelector('#battle-pile-title') ?? null;
  const pileNote = pileView?.querySelector('#battle-pile-note') ?? null;
  const pileCards = pileView?.querySelector('#battle-pile-cards') ?? null;
  const pileClose = pileView?.querySelector('#battle-pile-close') ?? null;
  /** Input is ignored until this time (the hit pause), and while the battle's end is being shown. */
  let lockedUntil = 0;
  /** The pending automatic End turn (AUTO_END_MS), or null. */
  let autoEnd = null;
  const cancelAutoEnd = () => { if (autoEnd) { clearTimeout(autoEnd); autoEnd = null; } };
  let ending = false;
  let endTimer = null;
  /** An action is being taken: the scene is redrawn once, after it (not from inside `onAct`). */
  let acting = false;
  /** A card being dragged: `{ index, play, solo, why }` (`why`: it can't be played), or null. */
  let drag = null;
  /** Each enemy's plate, by id. */
  const plates = new Map();
  const motion = handlers.motion !== false;
  const now = () => globalThis.performance?.now?.() ?? Date.now();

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
  /** While the scene is open the water and the wind move on, paced by the quality tier. */
  let ambient = false;
  const ambientDue = createFrameGate();
  function breathe(at) {
    if (!el.dialog.open || !gl) { ambient = false; return; }
    const fps = handlers.quality?.()?.ambientFps ?? 30;
    if (ambientDue(at, fps)) {
      try { gl.render(now() / 1000); } catch (err) { report(err, 'Render failed'); }
    }
    requestAnimationFrame(breathe);
  }

  /** Keep each enemy in its place while effects play; otherwise close the line up. */
  function syncSlots(enemies) {
    const ids = enemies.map((e) => e.id);
    if (!fx) { slots = ids; return; }
    for (const id of ids) if (!slots.includes(id)) slots.push(id);
  }

  /** Put each figure's plate under it. */
  function placePlates(view) {
    const s = view.size;
    const width = Math.min(PLATE_MAX, Math.round(s * Math.sqrt(3) * 0.96));
    const put = (node, at) => {
      const c = hexToScreen(view, at);
      node.style.width = `${width}px`;
      // Under the hex: a tilted hex is shallower on screen.
      node.style.transform = `translate(${Math.round(c.x - width / 2)}px, ${Math.round(c.y + s * (view.kind === 'tilt' ? 0.74 : 1.02))}px)`;
      node.classList.toggle('is-narrow', width < PLATE_NARROW);
    };
    put(el.you, LINEUP_PLAYER);
    for (const [id, node] of plates) {
      const i = slots.indexOf(id);
      node.hidden = i < 0;
      if (i >= 0) put(node, lineupHex(i));
    }
  }

  /**
   * How much of the arena's foot the hand and the actions are drawn over (CSS px): from the top of the
   * hand (--hand-h), or of the actions where they stand in a row above it, to the canvas's foot.
   */
  function coverOf() {
    const canvas = el.canvas.getBoundingClientRect();
    const handH = parseFloat(getComputedStyle(el.stage).getPropertyValue('--hand-h')) || 0;
    let top = el.stage.getBoundingClientRect().bottom - handH;
    for (const corner of [el.cornerL, el.cornerR]) {
      for (const child of corner?.children ?? []) {
        const r = child.getBoundingClientRect();
        // Only what stands across the middle: the corners beside the hand leave the figures be.
        if (r.height > 0 && r.right > canvas.left + canvas.width * 0.25 && r.left < canvas.right - canvas.width * 0.25) top = Math.min(top, r.top);
      }
    }
    return Math.max(0, Math.min(canvas.height * 0.6, canvas.bottom - top + 6));
  }

  const surface = attachCanvasSurface(el.canvas, (ctx, width, height) => {
    const sc = el.dialog.open ? handlers.scene() : null;
    let data;
    const fxNow = fx ? now() - fx.t0 : 0;
    const fxVis = fx ? visualsAt(fx.timeline, fxNow) : null;
    const fxExtra = fx ? effectsAt(fx.timeline, fxNow) : null;
    if (sc) {
      let enemies = battleEnemies(sc.battle);
      // Keep freshly fallen enemies in the lineup while their fall animation plays.
      if (fxExtra?.falls?.length) {
        const liveIds = new Set(enemies.map((e) => e.id));
        const falling = fxExtra.falls
          .filter((f) => !liveIds.has(f.who))
          .map((f) => lastLiving.find((e) => e.id === f.who))
          .filter(Boolean);
        if (falling.length) enemies = [...enemies, ...falling];
      } else {
        lastLiving = enemies;
      }
      syncSlots(enemies);
      frozen = { enemies, ground: sc.tileAt(sc.battle.origin()) };
      const me = sc.battle.player();
      const threat = { ...battleThreat(sc.battle), health: me.health };
      // A dragged card with only one enemy to strike needs no aiming, but still shows what it would do.
      const solo = !pending && drag?.solo ? drag.solo : null;
      data = {
        ...frozen,
        targets: solo ? [solo.id] : choiceTargets(sc.battle, pending),
        previews: solo ? [solo] : targetPreviews(sc.battle, pending),
        threat,
      };
      // What a countering enemy would send back at the card being aimed, past the block held.
      const aimedAt = aim !== null && aim !== undefined ? data.previews.filter((p) => p.id === aim) : data.previews.length === 1 ? data.previews : [];
      // Only a blow is answered, and not a spell or one with reach (systems/battle.js).
      const src = pending?.source ?? null;
      const card = src?.kind === 'card' ? sc.battle.cardAt(src.index) : src?.kind === 'pouch' ? sc.battle.pouchCardAt?.(src.index) : null;
      const answered = src ? (card ? !!card.attack && !card.attack.spell && !card.reach : src.kind === 'strike') : true;
      const back = !answered ? 0 : aimedAt.reduce((n, p) => n + (p.kills ? 0 : Number(enemies.find((e) => e.id === p.id)?.counter ?? 0)), 0);
      data.recoil = me.dodge > 0 ? 0 : Math.max(0, back - me.block - (me.ward ?? 0));
    } else if (frozen && fx) data = { ...frozen, targets: [], previews: [] }; // the battle is over: its last blow plays out
    else return;
    if (arenaEl) {
      if (motion && fxExtra && fxExtra.shake > 0.05) {
        const mag = fxExtra.shake * 3.5;
        const sx = Math.sin(fxNow * 0.09) * mag;
        const sy = Math.cos(fxNow * 0.13) * mag * 0.6;
        arenaEl.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      } else if (arenaEl.style.transform) arenaEl.style.transform = '';
    }
    const line = lineupTiles(slots.length);
    const g = terrain3d();
    const cover = coverOf();
    lastView = g ? lineupTiltView(line, width, height, PLATE_ROOM, data.ground.terrain, cover) : lineupView(line, width, height, PLATE_ROOM, cover);
    placePlates(lastView);
    drawBattle(ctx, {
      width, height, view: lastView, ...data, slots, hovered, aim,
      tiles: g ? lineupTiltGround(lastView, line) : lineupGround(lastView, width, height, line),
      gl: g, t: now() / 1000, motion,
      fx: fxVis,
      fxExtra,
    });
    if (g && motion && !ambient) { ambient = true; requestAnimationFrame(breathe); }
  }, report, { maxDpr: () => handlers.quality?.()?.overlayMaxDpr ?? 2 });

  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  /** Show a brief readable toast over the hand (refusals, tap-to-inspect enemies/tags). */
  function showToast(text, { show = true } = {}) {
    setText(el.message, text ?? '');
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (show && text) {
      el.message.setAttribute('data-shown', '');
      toastTimer = setTimeout(() => { el.message.removeAttribute('data-shown'); toastTimer = null; }, TOAST_MS);
    } else el.message.removeAttribute('data-shown');
  }
  function closePile() {
    pileOpen = null;
    if (pileView) pileView.hidden = true;
  }
  function openPile(which) {
    const sc = handlers.scene();
    if (!sc || !pileView || !pileCards) return;
    if (pileOpen === which) { closePile(); return; }
    cancelAutoEnd();
    pileOpen = which;
    const cards = which === 'draw' ? (sc.battle.drawCards?.() ?? []) : (sc.battle.discardCards?.() ?? []);
    setText(pileTitle, which === 'draw' ? `Draw pile (${cards.length})` : `Discard pile (${cards.length})`);
    setText(pileNote, which === 'draw'
      ? 'Shown alphabetically so draw order stays hidden.'
      : 'Most recently played or discarded first.');
    if (cards.length === 0) {
      const li = document.createElement('li');
      li.className = 'battle-pile-view__empty';
      li.textContent = which === 'draw' ? 'Draw pile is empty.' : 'Discard pile is empty.';
      pileCards.replaceChildren(li);
    } else {
      pileCards.replaceChildren(...cards.map((c) => {
        const li = document.createElement('li');
        const face = createCardFace(cardFaceOf(c.id, { honed: c.honed, kind: c.kind, charges: c.charges }));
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
    if (!enabled) b.disabled = true;
    if (armed) b.setAttribute('aria-pressed', 'true');
    const name = document.createElement('span');
    name.className = `${cls.split(' ')[0]}__name`;
    name.textContent = text;
    b.append(name);
    return b;
  }

  // ---------------------------------------------------------------- plates

  const part = (tag, cls) => { const n = document.createElement(tag); n.className = cls; return n; };
  /** Fill a plate: a name, a health bar, statuses, and (an enemy) what it will do. */
  function fillPlate(node, { name, health, maxHealth, tags, intent, losing = 0 }) {
    if (!node.firstChild) {
      const bar = part('span', 'battle-bar');
      // The trail (what was just lost, catching up a beat late), the fill, the part of it about to be lost (yours only), and the numbers.
      bar.append(document.createElement('s'), document.createElement('i'), document.createElement('u'), document.createElement('b'));
      node.append(part('span', 'battle-plate__name'), bar, part('span', 'battle-plate__tags'), part('span', 'battle-enemy__intent'));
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
    setText(bar.querySelector('b'), `${health}/${maxHealth}`);
    // What it will do is on its mark over its head; the words are kept only for what the mark can't say
    // (a rider: "+ Bleed 2") and for screen readers.
    intentEl.dataset.rider = /\+/.test(intent ?? '') ? '' : 'none';
    if (tagsEl.dataset.tags !== tags.join('|')) {
      tagsEl.dataset.tags = tags.join('|');
      tagsEl.replaceChildren(...tags.map((t) => {
        const chip = part('span', 'battle-tag');
        chip.dataset.tag = t.split(' ')[0];
        // An elite's affix is a badge of its own (gold, its glyph); a status wears its glyph too.
        const affix = tagAffix(t);
        if (affix) chip.dataset.affix = affix;
        const g = tagGlyph(t);
        if (g) chip.append(glyphNode(g, 'glyph battle-tag__glyph'));
        chip.append(t);
        chip.title = tagNote(t);
        return chip;
      }));
    }
    setText(intentEl, intent ?? '');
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
  function renderPlates(enemies, table) {
    el.you.hidden = false;
    const threat = table.threat;
    el.you.dataset.threat = threat.state;
    fillPlate(el.you, { name: 'You', health: table.health, maxHealth: table.maxHealth, tags: table.tags, intent: threat.text, losing: threat.taken });
    for (const [id, node] of plates) {
      if (!enemies.some((e) => e.id === id)) { node.remove(); plates.delete(id); }
    }
    for (const e of enemies) {
      let node = plates.get(e.id);
      if (!node) {
        node = part('li', 'battle-plate battle-enemy');
        plates.set(e.id, node);
        el.enemies.append(node);
      }
      node.dataset.enemy = e.type;
      node.dataset.intent = e.intent ?? '';
      if (e.rank) node.dataset.elite = e.rank; else delete node.dataset.elite;
      node.toggleAttribute('data-open', !!e.open);
      node.toggleAttribute('data-heavy', !!e.heavy);
      node.setAttribute('aria-label', e.label);
      fillPlate(node, { name: e.name, health: e.health, maxHealth: e.maxHealth, tags: e.tags, intent: e.brief });
    }
  }

  // ---------------------------------------------------------------- the scene

  /** Redraw the scene. `how` says what was just done, for the cards: `{ flight, fresh, delay }`. */
  function render(how = {}) {
    const sc = handlers.scene();
    if (!sc || acting) return;
    const b = sc.battle;
    const table = { ...battleTable(b), threat: battleThreat(b) };
    setText(el.turn, table.turn);
    renderTerms(battleTermPills(sc.terms, sc.ground));
    setText(el.status, describeBattleStatus(b));
    setText(el.hint, describeHint(b, pending));
    setText(el.energy.firstElementChild, String(table.energy));
    el.energy.setAttribute('aria-label', `Energy ${table.energy} of ${table.maxEnergy}`);
    el.energy.classList.toggle('is-empty', table.energy === 0);
    // The orb's gold: the share of this turn's energy left (more than a turn's, held over, fills it).
    el.energy.style.setProperty('--fill', String(table.maxEnergy > 0 ? Math.min(1, table.energy / table.maxEnergy) : 0));
    for (const [pile, n, what] of [[el.drawPile, table.draw, 'Draw pile'], [el.discardPile, table.discard, 'Discard pile']]) {
      setText(pile, String(n));
      pile.setAttribute('aria-label', `${what}: ${n} (press to inspect)`);
      pile.title = `${what} (${n}) · press to inspect`;
      pile.classList.toggle('is-empty', n === 0);
    }
    const enemies = battleEnemies(b);
    const cards = battleHandButtons(b, pending);
    const belt = battlePouchButtons(b, pending);
    const basics = battleBasicButtons(b, pending);
    const choices = pending ? choiceButtons(b, pending) : [];
    const next = JSON.stringify([enemies, table, cards, belt, basics, choices.map((c) => c.key), !!pending]);
    if (next !== sig) {
      sig = next;
      const focusKey = el.dialog.contains(document.activeElement) ? document.activeElement.dataset.key ?? null : null;
      renderPlates(enemies, table);
      if (how.flight) hand.play(how.flight.index, how.flight.to, how.flight.gone);
      hand.sync(cards, { fresh: !!how.fresh, delay: how.delay ?? 0 });
      if (pouchBelt) {
        pouchBelt.hidden = belt.length === 0;
        pouchBelt.replaceChildren(...belt.map((c) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'battle-belt-card hud-button hud-button--small';
          btn.dataset.key = `pouch${c.index}`;
          btn.dataset.pouch = String(c.index);
          btn.setAttribute('aria-label', c.label);
          btn.title = c.label;
          if (!c.enabled) btn.dataset.disabled = 'true';
          if (c.armed) btn.setAttribute('aria-pressed', 'true');
          const cost = document.createElement('span');
          cost.className = 'battle-belt-card__cost';
          cost.textContent = String(c.cost);
          const name = document.createElement('span');
          name.className = 'battle-belt-card__name';
          name.textContent = c.title;
          const uses = document.createElement('span');
          uses.className = 'battle-belt-card__uses';
          uses.textContent = `×${c.charges}`;
          btn.append(cost, name, uses);
          return btn;
        }));
      }
      // Use item is shown only when there is something to use (a greyed button that can never be pressed is clutter).
      const shown = basics.filter((x) => x.kind !== 'use' || x.enabled);
      el.basics.dataset.count = String(shown.length);
      el.basics.replaceChildren(...shown.map((x) => button(`battle-basic hud-button${x.kind === 'endTurn' ? ' battle-basic--end' : ''}`, x.text, x.label, { key: `basic${x.kind}`, kind: x.kind },
        { enabled: x.enabled, armed: x.armed })));
      el.choices.replaceChildren(...choices.map((c, i) => button('battle-choice hud-button', c.text, c.label, { key: `choice${c.key}`, choice: String(i) })));
      el.choices.hidden = choices.length === 0;
      el.cancel.hidden = !pending;
      el.choiceRow.hidden = !pending;
      // Keep focus near where it was: the same control, else the first choice, else the first usable card or action.
      const again = focusKey && el.dialog.querySelector(`button[data-key="${focusKey}"]:not([disabled])`);
      const first = el.choices.querySelector('button') ?? el.dialog.querySelector('.battle-card[data-key]:not([disabled])') ?? el.dialog.querySelector('.battle-basic--end');
      if (el.dialog.open && (again || first) && (!el.dialog.contains(document.activeElement) || !again)) (again || first).focus({ preventScroll: true });
    }
    surface.requestRepaint();
  }

  /** Is input being ignored (the hit pause, or the battle's end being shown)? */
  const busy = () => ending || now() < lockedUntil;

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
    requestAnimationFrame(tick);
  }

  /** Where the enemy `id` stands on the page (`{ clientX, clientY }`), or null. */
  function spotOf(id) {
    const i = id === undefined || id === null ? -1 : slots.indexOf(id);
    if (i < 0 || !lastView) return null;
    const r = el.canvas.getBoundingClientRect();
    const c = hexToScreen(lastView, lineupHex(i));
    return { clientX: r.left + c.x, clientY: r.top + c.y };
  }

  function take(action) {
    if (busy()) return;
    cancelAutoEnd();
    const sc = handlers.scene();
    // A card played leaves the hand for what it was played on; a card that is used up does not come back.
    let flight = null;
    if (sc && action.type === 'card') {
      const gone = !!sc.battle.cardAt(action.index)?.exhaust || sc.battle.handCards()[action.index]?.charges === 1;
      flight = { index: action.index, to: spotOf(action.target), gone };
    }
    pending = null;
    aim = null;
    acting = true;
    let r;
    try { r = handlers.onAct(action); } finally { acting = false; }
    if (typeof r === 'string' || !r) {
      showToast(r ?? '', { show: !!r });
      if (el.dialog.open) render();
      return;
    }
    showToast(r.text ?? '', { show: false });
    const timeline = battleFx(r.events ?? []);
    handlers.onSound?.(soundsOf(timeline));
    if (!r.ended) for (const rb of ribbonsOf(timeline)) setTimeout(() => showRibbon(rb.side), motion ? rb.at : 0);
    const shown = motion && timeline.duration > 0;
    if (shown) {
      fx = { t0: now(), timeline };
      lockedUntil = fx.t0 + timeline.pause;
      requestAnimationFrame(tick);
    }
    if (r.ended) {
      // The battle is over: let its last blow be seen, then hand back.
      if (flight) hand.play(flight.index, flight.to, flight.gone);
      ending = true;
      const finish = () => {
        endTimer = null;
        ending = false;
        fx = null;
        frozen = null;
        handlers.onEnded?.();
      };
      if (shown) endTimer = setTimeout(finish, Math.min(END_HOLD, timeline.duration));
      else finish();
    } else if (el.dialog.open) {
      // A new turn's hand is dealt as the enemies finish what they showed.
      const fresh = action.type === 'endTurn';
      render({ flight, fresh, delay: fresh ? Math.max(200, Math.min(DEAL_MAX_MS, timeline.duration - FX.float)) : 120 });
      // Out of moves: the turn ends by itself after a beat (a tap on Flee or anything else in time cancels it).
      if (!fresh && sc && turnIsSpent(sc.battle)) {
        autoEnd = setTimeout(() => {
          autoEnd = null;
          const now2 = handlers.scene();
          if (!el.dialog.open || !now2 || pending || pileOpen || !turnIsSpent(now2.battle)) return;
          if (busy()) { autoEnd = setTimeout(() => { autoEnd = null; if (el.dialog.open && !pileOpen && handlers.scene() && turnIsSpent(handlers.scene().battle)) take({ type: 'endTurn' }); }, Math.max(50, lockedUntil - now())); return; }
          take({ type: 'endTurn' });
        }, AUTO_END_MS);
      }
    }
  }

  function begin(source) {
    const sc = handlers.scene();
    if (!sc || busy()) return;
    if (pending && JSON.stringify(pending.source) === JSON.stringify(source)) { pending = null; aim = null; render(); return; }
    const r = startChoice(sc.battle, source);
    if (!r) return;
    if (r.action) take(r.action);
    else { pending = r.pending; aim = null; render(); }
  }

  /** Say why the card at `index` can't be played. */
  function sayWhy(index) {
    const sc = handlers.scene();
    const c = sc && battleHandButtons(sc.battle, null)[index];
    if (c && !c.enabled) showToast(`${c.title}: ${c.why}`);
    return !!c && !c.enabled;
  }

  el.drawPile?.addEventListener('click', () => openPile('draw'));
  el.discardPile?.addEventListener('click', () => openPile('discard'));
  pileClose?.addEventListener('click', closePile);
  pileView?.addEventListener('click', (e) => { if (e.target === pileView) closePile(); });
  for (const box of [el.enemies, el.you]) {
    box?.addEventListener('click', (e) => {
      const chip = e.target.closest('.battle-tag');
      if (!chip) return;
      e.stopPropagation();
      showToast(tagNote(chip.textContent));
    });
  }
  el.basics.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-kind]');
    if (b && !b.disabled) begin({ kind: b.dataset.kind });
  });
  pouchBelt?.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pouch]');
    if (!b) return;
    const index = Number(b.dataset.pouch);
    const sc = handlers.scene();
    const item = sc && battlePouchButtons(sc.battle, null).find((c) => c.index === index);
    if (!item) return;
    if (!item.enabled) { showToast(`${item.title}: ${item.why}`); return; }
    begin({ kind: 'pouch', index });
  });
  el.choices.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-choice]');
    const sc = handlers.scene();
    if (!b || !sc || !pending) return;
    const c = choiceButtons(sc.battle, pending)[Number(b.dataset.choice)];
    if (!c) return;
    const r = pickChoice(sc.battle, pending, c.pick);
    if (r.action) take(r.action);
    else { pending = r.pending; render(); }
  });
  el.cancel.addEventListener('click', () => { pending = null; aim = null; render(); });
  // The battle cannot be skipped: Escape closes a pile overlay or drops a choice, never the scene.
  el.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (pileOpen) { closePile(); return; }
    if (pending) { pending = null; aim = null; render(); }
  });

  // ---------------------------------------------------------------- pointing at the picture

  const hexOf = (e) => {
    if (!lastView || !handlers.scene()) return null;
    const p = eventToCanvasPoint(e, el.canvas.getBoundingClientRect());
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
      const c = hexToScreen(lastView, lineupHex(i));
      const dx = Math.abs(x - c.x);
      const dy = y - c.y;
      const onIt = dx <= s * 0.95 && dy >= -s * 1.2 && dy <= s * 1.1 + PLATE_ROOM;
      const d = Math.hypot(dx, dy);
      if ((onIt || d <= s * 1.4) && d < near) { near = d; best = foe; }
    }
    return best;
  }
  /** The enemy id under a pointer event, if the pending choice offers it; else null. */
  function aimAt(e) {
    const sc = handlers.scene();
    if (!sc || !pending) return null;
    const foe = foeNear(e);
    return foe && choiceTargets(sc.battle, pending).includes(foe.id) ? foe.id : null;
  }

  el.canvas.addEventListener('click', (e) => {
    const sc = handlers.scene();
    const h = hexOf(e);
    if (!sc || !h) return;
    const foe = foeNear(e);
    if (pending) {
      const r = tapChoice(sc.battle, pending, foe?.id ?? null);
      if (!r) return;
      if (r.action) take(r.action);
      else { pending = r.pending; render(); }
      return;
    }
    // Nothing chosen: tapping looks (no turn).
    if (foe) showToast(`${foe.label} · ${ENEMY_TYPES[foe.type].behaviour}`);
    else if (hexEquals(h, LINEUP_PLAYER)) showToast(describeBattleStatus(sc.battle));
  });
  el.canvas.addEventListener('pointermove', (e) => {
    const h = hexOf(e);
    const pointed = aimAt(e);
    if ((h === null) !== (hovered === null) || (h && hovered && !hexEquals(h, hovered)) || pointed !== aim) {
      hovered = h;
      if (!drag) aim = pointed;
      surface.requestRepaint();
    }
  });
  el.canvas.addEventListener('pointerleave', () => { hovered = null; if (!drag) aim = null; surface.requestRepaint(); });

  // ---------------------------------------------------------------- the hand

  const hand = createBattleHand(
    { stage: el.stage, layer: el.hand, drawPile: el.drawPile, discardPile: el.discardPile, cornerL: el.cornerL, cornerR: el.cornerR },
    {
      canUse: () => !busy() && !!handlers.scene(),
      onTap(index) {
        if (!sayWhy(index)) begin({ kind: 'card', index });
      },
      // The drag begins: the card is aimed, as if tapped.
      onDragStart(index) {
        const sc = handlers.scene();
        if (!sc || busy()) return false;
        const card = battleHandButtons(sc.battle, null)[index];
        if (!card) return false;
        if (!card.enabled) { drag = { index, play: null, solo: null, why: `${card.title}: ${card.why}` }; pending = null; aim = null; return true; }
        const r = startChoice(sc.battle, { kind: 'card', index });
        if (!r) return false;
        drag = { index, play: r.action ?? null, solo: null, why: '' };
        pending = r.pending ?? null;
        // One enemy to strike: no aiming, but show what the card would do to it.
        const only = r.action?.target;
        const blow = only === undefined ? null : sc.battle.previewOn(r.action, only);
        const foe = blow && sc.battle.enemies().find((x) => x.id === only);
        drag.solo = foe ? { id: only, text: blow.damage > 0 ? `−${blow.damage}` : blow.blocked ? 'Blocked' : '0', kills: blow.damage >= foe.health } : null;
        aim = null;
        surface.requestRepaint();
        return true;
      },
      /** Would letting go here play it ('ready'), or is it a card that can't be played ('bad')? */
      onDragMove(index, e, lifted) {
        if (!drag) return '';
        if (drag.why) return lifted ? 'bad' : '';
        const pointed = pending ? aimAt(e) : null;
        const ready = pending ? pointed !== null : lifted;
        const pointing = pending ? pointed : ready && drag.solo ? drag.solo.id : null;
        if (pointing !== aim) { aim = pointing; surface.requestRepaint(); }
        return ready ? 'ready' : '';
      },
      onDrop(index, e, lifted) {
        if (!drag) return;
        const sc = handlers.scene();
        const { play, why } = drag;
        const pointed = pending ? aimAt(e) : null;
        const chosen = sc && pending && pointed !== null ? tapChoice(sc.battle, pending, pointed) : null;
        const up = !pending && lifted;
        drag = null;
        pending = null;
        aim = null;
        if (why) { if (lifted) showToast(why); render(); } else if (chosen?.action) take(chosen.action);
        else if (up && play) take(play);
        else render();
      },
      onDragEnd() {
        drag = null;
        pending = null;
        aim = null;
        render();
      },
    },
    { motion },
  );

  return {
    /** Open the scene (or refresh it) for the battle under way; `message` is what to show for the last turn. */
    show(message) {
      if (message !== undefined) showToast(message, { show: false });
      if (!el.dialog.open) {
        pending = null;
        aim = null;
        sig = null;
        fx = null;
        frozen = null;
        lastLiving = [];
        slots = [];
        drag = null;
        closePile();
        el.dialog.showModal();
        hand.start();
      }
      render();
    },
    close() {
      pending = null;
      hovered = null;
      aim = null;
      drag = null;
      closePile();
      if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
      el.message?.removeAttribute('data-shown');
      if (arenaEl) arenaEl.style.transform = '';
      hand.stop();
      if (endTimer) { clearTimeout(endTimer); endTimer = null; }
      cancelAutoEnd();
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
