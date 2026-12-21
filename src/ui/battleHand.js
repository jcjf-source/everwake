/**
 * The hand of cards in the battle scene: large cards held in a fan along
 * the bottom edge, which move like cards.
 *
 *  - A card looked at (the mouse over it, or a finger pressed on it) comes
 *    up out of the fan, upright and larger, and its neighbours make room.
 *    A quick tap plays it; a finger held on it (handLayout.js LOOK_MS) only
 *    reads it.
 *  - A card dragged leaves the hand, which closes the gap. It trails the
 *    pointer a little and swings and tilts with the movement. Lifted clear
 *    of the hand it shows whether letting go would play it.
 *  - A card played flies to what it was played on, then to the discard
 *    pile (or fades, if it is used up). New cards come from the draw pile.
 *
 * DOM only, and no rules: what a card is and whether it can be played come
 * from ui/battleText.js (`battleHandButtons`), and what a tap or a drop
 * does is the panel's (ui/battlePanel.js) through the callbacks. The
 * numbers are in ui/handLayout.js. Each card is a button, so the keyboard
 * reaches it; the pointer is read on the whole scene, going by where the
 * cards rest.
 *
 * **Show, then do.** The card looked at (hovered, pressed, or focused by
 * the keyboard) is *shown*: `onShow(index)` tells the panel, which previews
 * it on the plates; `onShow(null)` when none is. Letting go on it, a click
 * or Enter is `onTap`. A card that can't be played is never `disabled`
 * (`aria-disabled` and `data-disabled` say so): it can still be looked at
 * and tapped, and the panel says why not.
 *
 * **Kept.** A card marked to be kept at End turn (`kept`) has a gold edge
 * and "Kept" on its corner (`.is-kept`); a Quick card, which
 * doesn't count towards the turn's two, wears "Quick" there (`flag`). A new
 * turn's hand keeps on the table the cards that stayed: Retain cards and
 * the kept one.
 */
import { bindGlossary, previewHandKeywords } from './cardGlossary.js';
import { onFrame } from '../core/frameTurn.js';
import { createCardFace, setCardText } from './cardFace.js';
import { CARD_RATIO, HAND_FOOT, cardWidth, handShows, handSlots, isTight, keptCount, peekScale, phoneFan, pressKind, slotAt, spring } from './handLayout.js';

/** How far the pointer must move before a press is a drag and not a tap (CSS px). */
const DRAG_START = 8;
/** Widths a full hand of four takes beside the corners: one card, and two-thirds of each other one showing (its name). */
const handFits = 1 + 3 * 0.66;
/** Between one card dealt, or put away, and the next (ms). */
const DEAL_STEP = 90;
const DISCARD_STEP = 55;
/** How long a played card takes to reach what it was played on, and a card to fade once it is put away (ms). */
const FLY = 200;
const FADE = 380;
/** How long a played card holds where it landed, flashing as it takes effect (ms). */
const RESOLVE = 160;

const PROPS = ['x', 'y', 'r', 's', 'rx', 'ry'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * @param {{ stage: HTMLElement, layer: HTMLElement, drawPile: HTMLElement, discardPile: HTMLElement,
 *   cornerL: HTMLElement, cornerR: HTMLElement }} el
 *   `layer` covers the scene and holds the cards; `stage` is where the pointer is read.
 * @param {{ canUse: () => boolean, onTap: (index: number) => void, onShow?: (index: number | null) => void, onDragStart: (index: number) => boolean,
 *   onDragMove: (index: number, e: PointerEvent, lifted: boolean) => 'ready' | 'bad' | '',
 *   onDrop: (index: number, e: PointerEvent, lifted: boolean) => void, onDragEnd: () => void }} cb
 *   `lifted`: the card has been carried clear of the hand.
 * @param {{ motion?: boolean }} [options] `motion: false` (reduced motion): cards are simply where they belong.
 */
export function createBattleHand(el, cb, { motion = true } = {}) {
  /** The cards in the hand, in order; and every card on the table (those, and any flying away). */
  let hand = [];
  const live = new Set();
  let W = 0; let H = 0; let cw = 120; let ch = 168; let handH = 150; let room = 300; let mid = 0;
  const controls = el.stage.querySelector('.battle-controls');
  let phone = null;
  let resized = false;
  let stale = false; // something watched has changed size: measure on the next frame
  let strip = 0;
  let hover = null;
  /** The card last told to the panel as shown (`onShow`: its index, or null; undefined: to be told again). */
  let told = null;
  /** Tell the panel which card is looked at now, when that changes (its place in the hand may change under it). */
  function tell() {
    const view = drag?.active ? null : hover && hand.includes(hover) ? hover : null;
    const index = view ? view.c.index : null;
    if (index === told) return;
    told = index;
    previewHandKeywords(view?.el);
    cb.onShow?.(index);
  }
  /** A press on a card: `{ view, id, sx, sy, offX, offY, active, lifted }`. */
  let drag = null;
  let resting = []; let slots = [];
  let arranged = null;
  let running = false;
  let last = 0;
  let timers = [];
  const ptr = { x: 0, y: 0, t: 0 };
  const pv = { x: 0, y: 0 };
  const now = () => performance.now();
  const later = (ms, fn) => { timers.push(setTimeout(fn, ms)); };

  function measure() {
    stale = false;
    const r = el.layer.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    arranged = null;
    // CSS owns the breakpoint. The row can change height mid-turn, e.g. when the pouch empties.
    const upright = getComputedStyle(el.stage).getPropertyValue('--phone-hand');
    // The browser's bars or a rotation can move the edge a long way. Bring
    // cards straight to their new hit areas instead of dealing them again.
    if ((phone || upright) && hand.length && (r.width !== W || r.height !== H)) resized = true;
    W = r.width; H = r.height;
    phone = upright ? phoneFan(W, H, controls.offsetHeight) : null;
    const want = phone?.width ?? cardWidth(W, H);
    fit(want);
    // Wide screens keep the corners beside the hand: there the cards are made smaller, if need be, so a
    // full hand shows each card's name (the corners shrink with them, so measure again).
    if (beside()) {
      for (let k = 0; k < 2; k++) fit(Math.max(Math.min(want, 150), Math.min(want, Math.round(room / handFits))));
    }
  }
  const beside = () => getComputedStyle(el.cornerR).position === 'absolute';
  // What stands in the left corner beside the hand: the orb and draw pile, or the weapon card (on a wide screen, it alone).
  const leftEdge = () => Math.max(0, ...[el.cornerL, el.stage.querySelector('.battle-barrow')]
    .filter((n) => n && getComputedStyle(n).position === 'absolute').map((n) => n.offsetLeft + n.offsetWidth));
  function fit(width) {
    if (cw !== width) strip = 0;
    cw = width;
    ch = cw * CARD_RATIO;
    handH = phone?.visible ?? Math.round(ch * handShows(H) + cw * HAND_FOOT);
    el.stage.style.setProperty('--card-w', `${cw}px`);
    el.stage.style.setProperty('--hand-h', `${handH}px`);
    el.layer.toggleAttribute('data-tucked', phone?.tucked ?? handShows(H) < 1);
    const by = beside();
    // The hand takes the width between the two corners (not the same off each side), centred in it.
    // (Full width, on a phone: a sliver of a card in from each edge, so the fan's turned ends stay on screen.)
    const side = phone?.inset ?? 14 + cw * 0.15;
    const left = by ? leftEdge() + 32 : side;
    const right = by ? el.cornerR.offsetLeft - 24 : W - side;
    room = Math.max(cw, right - left);
    mid = (left + right) / 2;
    el.stage.style.setProperty('--hand-x', `${Math.round(mid)}px`);
  }
  /** The centre of `node` in the scene. */
  function centreOf(node) {
    const s = el.layer.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2 };
  }
  const liftLine = () => H - handH - ch * 0.25;

  // ---------------------------------------------------------------- the cards

  function mount(c, from) {
    const b = createCardFace(c, 'button');
    bindGlossary(b, b, true);
    el.layer.append(b);
    const p = { x: from.x, y: from.y, r: -30, s: 0.25, rx: 0, ry: 0 };
    const view = { c, el: b, p, t: { ...p }, v: { x: 0, y: 0, r: 0, s: 0, rx: 0, ry: 0 }, z: -1, waitUntil: 0, shown: '' };
    live.add(view);
    update(view, c);
    return view;
  }
  function update(view, c) {
    view.c = c;
    const b = view.el;
    b.dataset.key = `card${c.index}`;
    b.dataset.cardIndex = String(c.index);
    b.dataset.card = c.card;
    if (c.charges !== null) b.dataset.charges = String(c.charges);
    b.setAttribute('aria-label', c.label);
    // Never `disabled`: a card that can't be played can still be looked at, and a tap says why.
    if (c.enabled) { b.removeAttribute('aria-disabled'); delete b.dataset.disabled; } else { b.setAttribute('aria-disabled', 'true'); b.dataset.disabled = ''; }
    // Why not, on its face: short of energy ("needs 2") looks unlike the turn's cards being played ("2 of 2 played")
    // (css/weapon.css by `data-reason`); the label and a tap say it in full.
    if (c.reason && !c.enabled) b.dataset.reason = c.reason; else delete b.dataset.reason;
    // Follow-up: lit while you have struck this turn (ui/battleText.js `ready`).
    b.classList.toggle('is-chained', !!c.ready);
    // Marked to be kept at End turn; and the word on its corner ("Kept", "Quick": ui/battleText.js `flag`).
    b.classList.toggle('is-kept', !!c.kept);
    b.classList.toggle('is-retain', !!c.retain);
    let flag = b.querySelector('.battle-card__flag');
    if (c.flag && !flag) {
      flag = document.createElement('span');
      flag.className = 'battle-card__flag';
      flag.setAttribute('aria-hidden', 'true');
      b.append(flag);
    }
    if (flag) {
      if (flag.textContent !== (c.flag ?? '')) flag.textContent = c.flag ?? '';
      flag.dataset.flag = c.flag ?? '';
      flag.hidden = !c.flag;
    }
    // Kindling and bar links change the edge and the text, including the energy cost.
    b.classList.toggle('is-lit', !!c.lit);
    b.classList.toggle('is-linked', !!c.link);
    setCardText(b, c);
  }
  /** `view` is no longer a card in the hand: nothing reaches it. */
  function retire(view) {
    const b = view.el;
    b.tabIndex = -1;
    b.setAttribute('aria-hidden', 'true');
    if (b === document.activeElement) b.blur();
    delete b.dataset.key;
    delete b.dataset.cardIndex;
    b.classList.remove('is-held', 'is-ready', 'is-bad');
    if (hover === view) hover = null;
    if (drag?.view === view) drag = null;
  }
  function remove(view) {
    view.el.remove();
    live.delete(view);
  }
  /** Put `view` away: onto `pile`, or (no pile) up and gone. */
  function putAway(view, pile) {
    if (!live.has(view)) return;
    if (!motion) { remove(view); return; }
    if (pile) {
      const to = centreOf(pile);
      Object.assign(view.t, { x: to.x, y: to.y, s: 0.25, r: 30, rx: 0, ry: 0 });
    } else Object.assign(view.t, { y: view.t.y - ch * 0.5, s: 0.9, rx: 0, ry: 0 });
    view.el.classList.add('is-fading');
    later(FADE, () => {
      remove(view);
      // The pile takes it: a small pulse.
      if (pile) {
        pile.classList.remove('is-landing');
        void pile.offsetWidth;
        pile.classList.add('is-landing');
      }
    });
  }

  /**
   * The battle's hand is now `cards` (battleText.js `battleHandButtons`).
   * Cards already on the table stay where they are in the order; the rest
   * go to the discard pile and new ones come from the draw pile. `fresh`:
   * a new turn's hand (only cards that are retained, or were kept, stay);
   * `delay`: how long before the new cards are dealt (ms).
   */
  function sync(cards, { fresh = false, delay = 0 } = {}) {
    // The layer and controls are observed. Measuring after every button or
    // energy change would force layout in the middle of updating the hand.
    if (!W || !H || !('ResizeObserver' in window)) measure();
    arranged = null;
    const key = (c) => `${c.card}|${c.honed}|${c.charges}`;
    const staying = (v) => !fresh || v.c.retain || !!v.c.kept;
    const n = keptCount(hand.map((v) => key(v.c)), hand.map(staying), cards.map(key));
    const stays = n ? hand.filter(staying) : [];
    hand.filter((v) => !stays.includes(v)).forEach((v, i) => {
      retire(v);
      if (motion) later(i * DISCARD_STEP, () => putAway(v, el.discardPile)); else remove(v);
    });
    hand = stays;
    hand.forEach((v, i) => update(v, cards[i]));
    if (cards.length === hand.length) return;
    const from = centreOf(el.drawPile);
    cards.slice(hand.length).forEach((c, i) => {
      const v = mount(c, from);
      if (motion) {
        v.waitUntil = now() + delay + i * DEAL_STEP;
        v.el.classList.add('is-waiting');
      }
      hand.push(v);
    });
  }

  /**
   * The card at `index` has been played: it leaves the hand for `to` (a
   * point on the page, `{ clientX, clientY }`; the middle of the fight when
   * null), then the discard pile, or nowhere when it is `gone` (used up).
   */
  function play(index, to, gone) {
    const view = hand[index];
    if (!view) return;
    hand.splice(index, 1);
    arranged = null;
    retire(view);
    if (!motion) { remove(view); return; }
    const s = to && el.layer.getBoundingClientRect();
    const at = to ? { x: to.clientX - s.left, y: to.clientY - s.top } : { x: W / 2, y: (H - handH) * 0.5 };
    Object.assign(view.t, { x: at.x, y: at.y, s: to ? 0.5 : 1.05, r: 0, rx: 0, ry: 0 });
    view.z = 300;
    view.el.style.zIndex = '300';
    view.el.classList.remove('is-waiting');
    view.el.classList.add('is-held');
    // It lands, flashes as it takes effect, holds a beat, then goes to the discard pile (or is gone).
    later(FLY, () => {
      view.el.classList.add('is-resolving');
      later(RESOLVE, () => putAway(view, gone ? null : el.discardPile));
    });
  }

  // ---------------------------------------------------------------- where each card wants to be

  function layout(t) {
    const held = drag?.active ? drag.view : null;
    // Cards keep flying towards their targets every frame. The resting fan
    // itself changes only on a deal, a resize, or a change of grip or focus.
    if (arranged && arranged.hover === hover && arranged.held === held && arranged.drag === drag && t < arranged.nextDeal) return;
    arranged = { hover, held, drag, nextDeal: Infinity };
    resting = hand.filter((v) => v !== held);
    slots = handSlots(resting.length, { centreX: mid || W / 2, baseY: H - handH + ch / 2, cardWidth: cw, room });
    const hi = hover ? resting.indexOf(hover) : -1;
    const ps = peekScale(cw);
    // Leave the text of a covered card in the strip its neighbour exposes.
    const step = slots.length > 1 ? Math.round(slots[1].x - slots[0].x) : cw;
    if (strip !== step) {
      strip = step;
      el.layer.style.setProperty('--hand-step', `${step}px`);
      el.layer.toggleAttribute('data-crowded', step < Math.max(55, cw * 0.46));
      el.layer.toggleAttribute('data-narrow', step < 41);
    }
    const tight = !!phone || isTight(slots, cw);
    if (tight !== el.layer.hasAttribute('data-tight')) el.layer.toggleAttribute('data-tight', tight);
    resting.forEach((v, i) => {
      if (v.waitUntil) {
        if (t < v.waitUntil) {
          arranged.nextDeal = Math.min(arranged.nextDeal, v.waitUntil);
          return;
        }
        v.waitUntil = 0;
        v.el.classList.remove('is-waiting');
      }
      let { x, y, r } = slots[i];
      let s = 1;
      let z = 10 + i;
      if (hi >= 0 && i !== hi) {
        const d = i - hi;
        const near = Math.abs(d) === 1;
        x += Math.sign(d) * ((near ? 0.5 : 0.2) * cw * (ps - 1) + (near ? cw * 0.12 : 0));
      }
      if (i === hi) {
        s = ps; r = 0; z = 200;
        // Lift the face above the finger. On a short phone the space above
        // belongs to the figures and their health, so move beside it instead.
        let bottom = H - 10;
        if (phone && drag) {
          const clear = drag.sy - 28;
          bottom = Math.min(bottom, Math.max(clear, H * 0.4 + ch * s));
          if (bottom > clear) x = drag.sx + (drag.sx < W / 2 ? 1 : -1) * (cw * s / 2 + 28);
        }
        x = clamp(x, (cw * s) / 2 + 8, W - (cw * s) / 2 - 8);
        y = bottom - ch * s / 2;
      }
      if (v.el.classList.contains('is-up') !== (i === hi)) v.el.classList.toggle('is-up', i === hi);
      Object.assign(v.t, { x, y, r, s, rx: 0, ry: 0 });
      if (v.z !== z) { v.z = z; v.el.style.zIndex = String(z); }
    });
  }
  /** The card of the hand at a point of the scene, or null. */
  function pick(x, y) {
    const cards = resting.filter((v) => !v.waitUntil);
    const at = slots.filter((_, i) => !resting[i].waitUntil);
    if (y < H - handH - 4) {
      // Above the hand there is only a card that has come up to be looked at.
      if (!hover || !cards.includes(hover)) return null;
      const s = peekScale(cw);
      return Math.abs(x - hover.p.x) <= (cw * s) / 2 && y >= H - ch * s - 14 ? hover : null;
    }
    const i = slotAt(at, cw, x, phone ? y : undefined);
    return i < 0 ? null : cards[i];
  }

  function paint(view, dt, held) {
    const snap = resized && resting.includes(view);
    let changed = view.width !== cw;
    for (const k of PROPS) {
      if (view.p[k] === view.t[k] && view.v[k] === 0) continue;
      changed = true;
      // Settle well below the finest transform precision. A later change
      // of target or a refusal's kick wakes the spring immediately.
      if (!motion || snap || (Math.abs(view.p[k] - view.t[k]) < 1e-7 && Math.abs(view.v[k]) < 1e-7)) {
        view.p[k] = view.t[k]; view.v[k] = 0; continue;
      }
      let stiff = 230; let damp = 24;
      if (k === 'r' || k === 'rx' || k === 'ry') { stiff = 170; damp = 15; } else if (k === 's') { stiff = 300; damp = 28; } else if (held) { stiff = 1000; damp = 52; }
      [view.p[k], view.v[k]] = spring(view.p[k], view.v[k], view.t[k], stiff, damp, dt);
    }
    if (!changed) return;
    view.width = cw;
    const p = view.p;
    const text = `translate3d(${(p.x - cw / 2).toFixed(1)}px,${(p.y - ch / 2).toFixed(1)}px,0) rotate(${p.r.toFixed(2)}deg) perspective(700px) rotateX(${p.rx.toFixed(1)}deg) rotateY(${p.ry.toFixed(1)}deg) scale(${p.s.toFixed(3)})`;
    if (text !== view.shown) { view.shown = text; view.el.style.transform = text; }
  }
  function tick(t) {
    if (!running) return;
    const dt = Math.min(0.033, Math.max(0.001, (t - last) / 1000));
    last = t;
    if (stale) measure();
    if (W > 0) {
      layout(t);
      if (drag?.active) {
        // It trails the hand that carries it, and swings with the movement.
        Object.assign(drag.view.t, {
          x: ptr.x - drag.offX, y: ptr.y - drag.offY, s: 1.08,
          r: clamp(pv.x * 0.02, -16, 16), ry: clamp(pv.x * 0.016, -16, 16), rx: clamp(-pv.y * 0.014, -14, 14),
        });
      }
      pv.x *= 0.86; pv.y *= 0.86;
      tell();
      for (const v of live) paint(v, dt, drag?.active && drag.view === v);
      resized = false;
    }
    onFrame(tick);
  }

  // ---------------------------------------------------------------- the pointer

  function track(e) {
    const r = el.layer.getBoundingClientRect();
    const x = e.clientX - r.left; const y = e.clientY - r.top; const t = now();
    const dt = Math.max(4, t - ptr.t);
    pv.x = pv.x * 0.6 + ((x - ptr.x) / dt) * 400;
    pv.y = pv.y * 0.6 + ((y - ptr.y) / dt) * 400;
    Object.assign(ptr, { x, y, t });
  }
  const onControl = (e) => !!e.target.closest?.('button, a, input, select');
  // (A card from elsewhere, picked up with `pickUp`, says for itself where it is clear of where it came from.)
  const isLifted = () => (drag.lifted ? drag.lifted(ptr) : ptr.y - drag.offY < liftLine());
  function mark(view, state) {
    view.el.classList.toggle('is-ready', state === 'ready');
    view.el.classList.toggle('is-bad', state === 'bad');
  }

  el.stage.addEventListener('pointerdown', (e) => {
    if (!running || drag || (e.button !== undefined && e.button > 0) || onControl(e)) return;
    track(e);
    pv.x = 0; pv.y = 0;
    const view = pick(ptr.x, ptr.y);
    if (!view || !cb.canUse()) return;
    e.preventDefault();
    const grip = phone ? slots[resting.indexOf(view)] : view.p;
    drag = { view, id: e.pointerId, sx: ptr.x, sy: ptr.y, offX: ptr.x - grip.x, offY: ptr.y - grip.y, active: false, at: e.timeStamp };
    if (e.pointerType !== 'mouse') hover = view; // a press shows the card large, under the thumb
    try { el.stage.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
  });
  el.stage.addEventListener('pointermove', (e) => {
    if (!running) return;
    if (!drag) {
      if (e.pointerType !== 'mouse') return;
      track(e);
      hover = onControl(e) ? null : pick(ptr.x, ptr.y);
      el.stage.style.cursor = hover ? 'grab' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    track(e);
    const view = drag.view;
    if (!drag.active) {
      if (Math.hypot(ptr.x - drag.sx, ptr.y - drag.sy) < DRAG_START) return;
      if (cb.onDragStart(view.c.index) === false) { drag = null; hover = null; return; }
      drag.active = true;
      // On a phone keep the original grip. The raised reading position must
      // never count as dragging the card clear of the hand.
      if (!phone) {
        drag.offX = ptr.x - view.p.x;
        drag.offY = ptr.y - view.p.y;
      }
      hover = null;
      view.z = 400;
      view.el.style.zIndex = '400';
      view.el.classList.add('is-held');
    }
    e.preventDefault();
    mark(view, cb.onDragMove(view.c.index, e, isLifted()));
  });
  /**
   * A card picked up from elsewhere (`pickUp`) let go: played, it flies to where it was let go and is gone;
   * not, it goes back to where it came from and is gone there (what it came from shows it again).
   */
  function letGo(d, e, cancelled, lifted) {
    const view = d.view;
    view.el.classList.remove('is-held', 'is-ready', 'is-bad');
    let played = false;
    if (cancelled) cb.onDragEnd(); else played = !!cb.onDrop(view.c.index, e, lifted);
    if (!motion) { remove(view); return; }
    if (played) {
      Object.assign(view.t, { x: ptr.x, y: ptr.y, s: 0.5, r: 0, rx: 0, ry: 0 });
      view.el.classList.add('is-held');
      later(FLY, () => {
        view.el.classList.add('is-resolving');
        later(RESOLVE, () => putAway(view, null));
      });
    } else {
      Object.assign(view.t, { ...d.from, r: 0, rx: 0, ry: 0 });
      later(FLY, () => remove(view));
    }
  }
  function release(e, cancelled) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    const lifted = d.active && isLifted();
    drag = null;
    try { el.stage.releasePointerCapture?.(d.id); } catch { /* already released */ }
    d.view.el.classList.remove('is-held', 'is-ready', 'is-bad');
    if (e.pointerType !== 'mouse') hover = null;
    if (d.from) { letGo(d, e, cancelled, lifted); return; }
    if (!live.has(d.view) || d.view.el.dataset.cardIndex === undefined) return; // it left the hand meanwhile
    if (cancelled) { if (d.active) cb.onDragEnd(); return; }
    if (d.active) cb.onDrop(d.view.c.index, e, lifted);
    // A finger held on a card only looked at it (it came up large as it was pressed): only a quick tap plays it.
    // (Timed by the events' own stamps, when the finger went down and came up, so a slow frame between them is no hold.)
    else if (pressKind(e.timeStamp - d.at, e.pointerType) === 'tap') cb.onTap(d.view.c.index);
  }
  el.stage.addEventListener('pointerup', (e) => release(e, false));
  el.stage.addEventListener('pointercancel', (e) => release(e, true));
  el.stage.addEventListener('pointerleave', () => { if (!drag) hover = null; });
  // The keyboard (and anything else that clicks a card's button).
  el.layer.addEventListener('click', (e) => {
    const b = e.target.closest?.('button[data-card-index]');
    if (b && cb.canUse()) cb.onTap(Number(b.dataset.cardIndex));
  });
  // A card the keyboard is on comes up like one looked at, and is shown.
  const viewOf = (node) => hand.find((v) => v.el === node) ?? null;
  el.layer.addEventListener('focusin', (e) => { const v = viewOf(e.target); if (v && e.target.matches(':focus-visible')) hover = v; });
  el.layer.addEventListener('focusout', (e) => { const v = viewOf(e.target); if (v && hover === v && !drag) hover = null; });
  if ('ResizeObserver' in window) {
    // Measuring resizes the corners, which are watched: done in here, the browser would raise a "ResizeObserver loop" error.
    const observer = new ResizeObserver(() => { stale = true; });
    observer.observe(el.layer);
    observer.observe(controls);
    observer.observe(el.cornerL);
    observer.observe(el.cornerR);
  }
  window.addEventListener('resize', measure);

  function clear() {
    for (const t of timers) clearTimeout(t);
    timers = [];
    for (const v of live) v.el.remove();
    live.clear();
    hand = [];
    arranged = null;
    hover = null;
    drag = null;
    told = null;
  }

  return {
    sync,
    play,
    /** The scene has opened: start moving the cards (an empty hand). */
    start() {
      clear();
      measure();
      if (running) return;
      running = true;
      last = now();
      onFrame(tick);
    },
    /** The scene has closed: put everything away. */
    stop() {
      running = false;
      clear();
    },
    /** The panel has put away what it showed (an action was taken): say again which card is looked at. */
    retell() { told = undefined; },
    /**
     * Pick up a card that isn't in the hand (a charged one, from the belt) under the pointer of `e`, and carry it as a
     * hand card is carried, from `rect` (where it was, on the page). `face`: what to draw (ui/cardFace.js);
     * `index`: given back to the drag's callbacks; `lifted(ptr)`: is a point of the scene clear of where it came from?
     * The drag has begun (the panel's `onDragStart` is not asked again); `onDrop` returns whether it was played.
     */
    pickUp(face, index, rect, e, lifted) {
      if (!running || drag) return false;
      track(e);
      pv.x = 0; pv.y = 0;
      const s0 = el.layer.getBoundingClientRect();
      const from = { x: rect.left - s0.left + rect.width / 2, y: rect.top - s0.top + rect.height / 2, s: Math.max(0.2, rect.width / cw) };
      const b = createCardFace(face, 'div');
      b.setAttribute('aria-hidden', 'true');
      el.layer.append(b);
      const p = { ...from, r: 0, rx: 0, ry: 0 };
      const view = { c: { index }, el: b, p, t: { ...p }, v: { x: 0, y: 0, r: 0, s: 0, rx: 0, ry: 0 }, z: 400, waitUntil: 0, shown: '' };
      b.style.zIndex = '400';
      b.classList.add('is-held');
      live.add(view);
      // Held by its upper part, as a hand card taken by its name is: it grows to full size under the pointer.
      drag = { view, id: e.pointerId, sx: ptr.x, sy: ptr.y, offX: 0, offY: -ch * 0.3, active: true, from, lifted };
      hover = null;
      try { el.stage.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
      return true;
    },
    /** The card at `index` can't be played: it is knocked aside in the hand and settles back. */
    refuse(index) {
      const view = hand[index];
      if (!view || !motion) return;
      view.v.x += cw * 4.5;
      view.v.r += 60;
    },
    /** Let go of a card being dragged (it goes back to the hand). */
    drop() {
      if (!drag) return;
      drag.view.el.classList.remove('is-held', 'is-ready', 'is-bad');
      if (drag.from) remove(drag.view); // a card picked up from elsewhere is only ever in the hand while carried
      drag = null;
    },
    /** Is a card being dragged? */
    get dragging() { return !!drag?.active; },
    /** The compact layout with the turn controls above the hand. */
    get phone() { return !!phone; },
  };
}
