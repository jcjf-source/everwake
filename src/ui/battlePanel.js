/**
 * The battle scene: a modal dialog over the world map, so no tap reaches
 * the map behind it. It shows you and the line of enemies
 * (render/battleArt.js; a picture only: a battle has no positions), the
 * status line, each enemy with its health, intent and statuses, the hand
 * (each card with its energy cost) and the basic actions (Strike, Use item,
 * End turn, Flee), and what last happened.
 *
 * DOM only. What it shows comes from ui/battleText.js; every action it
 * takes is a battle action through the turn pipeline (main.js `onAct`).
 *
 * **Playing a card.** Tap it, then an enemy in the picture or one of the
 * choice buttons (keyboard users have the buttons). Or **drag** it: onto an
 * enemy when there are several to choose between, or simply out of the
 * hand when there is nothing to choose. While a card is aimed, each enemy it could strike shows what it
 * would take, brightest on the one pointed at. Escape or Cancel drops the
 * choice; nothing closes the scene but the battle's end.
 *
 * **What happens is shown, briefly** (ui/battleFx.js): numbers rise from
 * whoever was struck or healed, a struck figure lights up, and each enemy's
 * act follows a beat after the last, with a sound for each (`onSound`).
 * Your own blow holds for a moment before its number rises (the hit
 * pause); input is ignored only for that moment. When the battle ends the
 * scene stays for the last blow to be seen, then `onEnded` runs. With
 * `motion: false` (reduced motion) nothing moves and nothing waits.
 */
import { attachCanvasSurface } from '../render/canvasSurface.js';
import { screenToHex } from '../render/gridView.js';
import { drawBattle, lineupIndexAt, lineupTiles, lineupView, LINEUP_PLAYER } from '../render/battleArt.js';
import { hexEquals } from '../world/hex.js';
import { eventToCanvasPoint } from './pointerInput.js';
import {
  battleEnemies, battleHandButtons, battleBasicButtons, choiceButtons, choiceTargets, describeBattleStatus,
  describeHint, pickChoice, startChoice, tapChoice, targetPreviews,
} from './battleText.js';
import { battleFx, soundsOf, visualsAt } from './battleFx.js';
import { ENEMY_TYPES } from '../data/enemies.js';

/** How far a card must be dragged before it counts as a drag and not a tap (CSS px). */
const DRAG_START = 10;
/** The longest the scene stays after the battle's last blow (ms). */
const END_HOLD = 700;

/**
 * @param {{ dialog: HTMLDialogElement, status: HTMLElement, canvas: HTMLCanvasElement, enemies: HTMLElement,
 *   hint: HTMLElement, choiceRow: HTMLElement, choices: HTMLElement, cancel: HTMLButtonElement, hand: HTMLElement, basics: HTMLElement,
 *   message: HTMLElement }} el
 * @param {{ scene: () => { battle: object, tileAt: Function, sanctuary: object } | null,
 *   onAct: (action: object) => string | { text: string, events: object[], ended: boolean },
 *   onEnded?: () => void, onSound?: (sounds: { at: number, name: string }[]) => void, motion?: boolean }} handlers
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
  /** The effects playing: `{ t0, timeline }`, or null. */
  let fx = null;
  /** Input is ignored until this time (the hit pause), and while the battle's end is being shown. */
  let lockedUntil = 0;
  let ending = false;
  let endTimer = null;
  /** A card being dragged: `{ index, pointerId, x0, y0, active, button, ghost, play, solo }`, or null. */
  let drag = null;
  /** A drag has just ended on this button: the click that follows it is not a tap. */
  let swallowClick = false;
  const motion = handlers.motion !== false;
  const now = () => globalThis.performance?.now?.() ?? Date.now();

  /** Keep each enemy in its place while effects play; otherwise close the line up. */
  function syncSlots(enemies) {
    const ids = enemies.map((e) => e.id);
    if (!fx) { slots = ids; return; }
    for (const id of ids) if (!slots.includes(id)) slots.push(id);
  }

  const surface = attachCanvasSurface(el.canvas, (ctx, width, height) => {
    const sc = el.dialog.open ? handlers.scene() : null;
    let data;
    if (sc) {
      const enemies = battleEnemies(sc.battle);
      syncSlots(enemies);
      frozen = { enemies, ground: sc.tileAt(sc.battle.origin()) };
      // A dragged card with only one enemy to strike needs no aiming, but still shows what it would do.
      const solo = !pending && drag?.active && drag.solo ? drag.solo : null;
      data = {
        ...frozen,
        targets: solo ? [solo.id] : choiceTargets(sc.battle, pending),
        previews: solo ? [solo] : targetPreviews(sc.battle, pending),
      };
    } else if (frozen && fx) data = { ...frozen, targets: [], previews: [] }; // the battle is over: its last blow plays out
    else return;
    const tiles = lineupTiles(slots.length);
    lastView = lineupView(tiles, width, height);
    drawBattle(ctx, {
      width, height, view: lastView, tiles, ...data, slots, hovered, aim,
      fx: fx ? visualsAt(fx.timeline, now() - fx.t0) : null,
    });
  }, report);

  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  function button(cls, text, label, data, { enabled = true, armed = false, sub = '', cost = null } = {}) {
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
    if (cost !== null) {
      const pip = document.createElement('span');
      pip.className = `${cls.split(' ')[0]}__cost`;
      pip.textContent = String(cost);
      pip.setAttribute('aria-hidden', 'true');
      b.append(pip);
    }
    b.append(name);
    if (sub) {
      const small = document.createElement('span');
      small.className = `${cls.split(' ')[0]}__about`;
      small.textContent = sub;
      b.append(small);
    }
    return b;
  }

  function render() {
    const sc = handlers.scene();
    if (!sc) return;
    const b = sc.battle;
    setText(el.status, describeBattleStatus(b));
    setText(el.hint, describeHint(b, pending));
    const enemies = battleEnemies(b);
    const hand = battleHandButtons(b, pending);
    const basics = battleBasicButtons(b, pending);
    const choices = pending ? choiceButtons(b, pending) : [];
    const next = JSON.stringify([enemies, hand, basics, choices.map((c) => c.key), !!pending]);
    if (next !== sig) {
      sig = next;
      const focusKey = el.dialog.contains(document.activeElement) ? document.activeElement.dataset.key ?? null : null;
      el.enemies.replaceChildren(...enemies.map((e) => {
        const li = document.createElement('li');
        li.className = 'battle-enemy';
        li.dataset.enemy = e.type;
        li.dataset.intent = e.intent ?? '';
        const name = document.createElement('span');
        name.className = 'battle-enemy__name';
        name.textContent = `${e.name} ${e.health}/${e.maxHealth}`;
        const intent = document.createElement('span');
        intent.className = 'battle-enemy__intent';
        intent.textContent = e.intentText;
        li.append(name, ' ');
        if (e.tags.length) {
          const tags = document.createElement('span');
          tags.className = 'battle-enemy__tags';
          tags.textContent = e.tags.join(' · ');
          li.append(tags, ' ');
        }
        li.append(intent);
        return li;
      }));
      // Each kind of card has its own frame: gear plain, a technique green-edged, a charged card gold with its uses as pips.
      el.hand.replaceChildren(...hand.map((c) => {
        const cls = `battle-card battle-card--${c.kind}${c.honed ? ' battle-card--honed' : ''}`;
        const card = button(cls, c.name, c.label,
          { key: `card${c.index}`, cardIndex: String(c.index), card: c.card, ...(c.charges === null ? {} : { charges: String(c.charges) }) },
          { enabled: c.enabled, armed: c.armed, sub: c.about, cost: c.cost });
        if (c.charges !== null) {
          const pips = document.createElement('span');
          pips.className = 'battle-card__uses';
          pips.setAttribute('aria-hidden', 'true');
          pips.textContent = '◆'.repeat(c.charges);
          card.append(pips);
        }
        return card;
      }));
      el.basics.replaceChildren(...basics.map((x) => button(`battle-basic hud-button${x.kind === 'endTurn' ? ' battle-basic--end' : ''}`, x.text, x.label, { key: `basic${x.kind}`, kind: x.kind },
        { enabled: x.enabled, armed: x.armed })));
      el.choices.replaceChildren(...choices.map((c, i) => button('battle-choice hud-button', c.text, c.label, { key: `choice${c.key}`, choice: String(i) })));
      el.choices.hidden = choices.length === 0;
      el.cancel.hidden = !pending;
      el.choiceRow.hidden = !pending;
      // Keep focus near where it was: the same control, else the first choice, else the first usable card or action.
      const again = focusKey && el.dialog.querySelector(`button[data-key="${focusKey}"]:not([disabled])`);
      const first = el.choices.querySelector('button') ?? el.dialog.querySelector('.battle-card:not([disabled])') ?? el.dialog.querySelector('.battle-basic--end');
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

  function take(action) {
    if (busy()) return;
    pending = null;
    aim = null;
    const r = handlers.onAct(action);
    if (typeof r === 'string' || !r) {
      setText(el.message, r ?? '');
      if (el.dialog.open) render();
      return;
    }
    setText(el.message, r.text ?? '');
    const timeline = battleFx(r.events ?? []);
    handlers.onSound?.(soundsOf(timeline));
    const shown = motion && timeline.duration > 0;
    if (shown) {
      fx = { t0: now(), timeline };
      lockedUntil = fx.t0 + timeline.pause;
      requestAnimationFrame(tick);
    }
    if (r.ended) {
      // The battle is over: let its last blow be seen, then hand back.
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
    } else if (el.dialog.open) render();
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

  el.hand.addEventListener('click', (e) => {
    if (swallowClick) { swallowClick = false; return; }
    const b = e.target.closest('button[data-card-index]');
    if (b && !b.disabled) begin({ kind: 'card', index: Number(b.dataset.cardIndex) });
  });
  el.basics.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-kind]');
    if (b && !b.disabled) begin({ kind: b.dataset.kind });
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
  // The battle cannot be skipped: Escape drops a choice, and never closes the scene.
  el.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (pending) { pending = null; aim = null; render(); }
  });

  const hexOf = (e) => {
    if (!lastView || !handlers.scene()) return null;
    const p = eventToCanvasPoint(e, el.canvas.getBoundingClientRect());
    return screenToHex(lastView, p.x, p.y);
  };
  /** The living enemy drawn at hex `h`, or null. */
  const foeAt = (sc, h) => {
    const id = slots[lineupIndexAt(h, slots.length)];
    return (id !== undefined && battleEnemies(sc.battle).find((x) => x.id === id)) || null;
  };
  /** The enemy id under a pointer event, if it is on the picture and the pending choice offers it; else null. */
  function aimAt(e) {
    const sc = handlers.scene();
    if (!sc || !pending) return null;
    const r = el.canvas.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
    const foe = foeAt(sc, hexOf(e));
    return foe && choiceTargets(sc.battle, pending).includes(foe.id) ? foe.id : null;
  }

  el.canvas.addEventListener('click', (e) => {
    const sc = handlers.scene();
    const h = hexOf(e);
    if (!sc || !h) return;
    const foe = foeAt(sc, h);
    if (pending) {
      const r = tapChoice(sc.battle, pending, foe?.id ?? null);
      if (!r) return;
      if (r.action) take(r.action);
      else { pending = r.pending; render(); }
      return;
    }
    // Nothing chosen: tapping looks (no turn).
    if (foe) setText(el.message, `${foe.label} · ${ENEMY_TYPES[foe.type].behaviour}`);
    else if (hexEquals(h, LINEUP_PLAYER)) setText(el.message, describeBattleStatus(sc.battle));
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

  // ---------------------------------------------------------------- dragging a card

  function endDrag() {
    if (!drag) return;
    drag.ghost?.remove();
    drag.button.classList.remove('battle-card--dragging');
    try { drag.button.releasePointerCapture?.(drag.pointerId); } catch { /* already released */ }
    drag = null;
    el.hand.classList.remove('battle-hand--dragging');
  }

  /** Is the pointer out of the hand (where a card that needs no aiming is dropped to play it)? */
  const outOfHand = (e) => {
    const r = el.hand.getBoundingClientRect();
    return e.clientX < r.left - 6 || e.clientX > r.right + 6 || e.clientY < r.top - 6 || e.clientY > r.bottom + 6;
  };

  el.hand.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const b = e.target.closest('button[data-card-index]');
    if (!b || b.disabled || busy() || !handlers.scene()) return;
    drag = { index: Number(b.dataset.cardIndex), pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, button: b, ghost: null, play: null, solo: null };
  });
  el.hand.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const sc = handlers.scene();
    if (!sc) { endDrag(); return; }
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_START) return;
      // The drag begins: the card is aimed, as if tapped.
      const r = startChoice(sc.battle, { kind: 'card', index: drag.index });
      if (!r) { drag = null; return; }
      drag.active = true;
      drag.play = r.action ?? null;
      pending = r.pending ?? null;
      // One enemy to strike: no aiming, but show what the card would do to it.
      const only = r.action?.target;
      const blow = only === undefined ? null : sc.battle.previewOn(r.action, only);
      const foe = blow && sc.battle.enemies().find((x) => x.id === only);
      drag.solo = foe ? { id: only, text: blow.damage > 0 ? `−${blow.damage}` : blow.blocked ? 'Blocked' : '0', kills: blow.damage >= foe.health } : null;
      aim = null;
      try { drag.button.setPointerCapture?.(drag.pointerId); } catch { /* not capturable */ }
      drag.button.classList.add('battle-card--dragging');
      el.hand.classList.add('battle-hand--dragging');
      const ghost = document.createElement('div');
      ghost.className = 'battle-ghost';
      ghost.textContent = drag.button.querySelector('.battle-card__name')?.textContent ?? '';
      el.dialog.append(ghost);
      drag.ghost = ghost;
      surface.requestRepaint();
    }
    e.preventDefault();
    drag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -130%)`;
    const pointed = pending ? aimAt(e) : null;
    const ready = pending ? pointed !== null : outOfHand(e);
    drag.ghost.classList.toggle('is-ready', ready);
    const pointing = pending ? pointed : ready && drag.solo ? drag.solo.id : null;
    if (pointing !== aim) { aim = pointing; surface.requestRepaint(); }
  });
  const dropCard = (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const sc = handlers.scene();
    const { active, play } = drag;
    const pointed = active && pending ? aimAt(e) : null;
    const up = active && !pending && outOfHand(e);
    endDrag();
    if (!active) return; // a tap: the click plays it
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 0);
    const chosen = sc && pending && pointed !== null ? tapChoice(sc.battle, pending, pointed) : null;
    pending = null;
    aim = null;
    if (chosen?.action) take(chosen.action);
    else if (up && play) take(play);
    else render();
  };
  el.hand.addEventListener('pointerup', dropCard);
  el.hand.addEventListener('pointercancel', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const was = drag.active;
    endDrag();
    if (was) { pending = null; aim = null; render(); }
  });

  return {
    /** Open the scene (or refresh it) for the battle under way; `message` is what to show for the last turn. */
    show(message) {
      if (message !== undefined) setText(el.message, message);
      if (!el.dialog.open) {
        pending = null;
        aim = null;
        sig = null;
        fx = null;
        frozen = null;
        slots = [];
        el.dialog.showModal();
        el.dialog.scrollTop = 0;
      }
      render();
    },
    close() {
      pending = null;
      hovered = null;
      aim = null;
      endDrag();
      if (endTimer) { clearTimeout(endTimer); endTimer = null; }
      ending = false;
      fx = null;
      if (el.dialog.open) el.dialog.close();
    },
    get open() { return el.dialog.open; },
    /** Is the battle's end still being shown (the scene is open though the battle is over)? */
    get ending() { return ending; },
  };
}
