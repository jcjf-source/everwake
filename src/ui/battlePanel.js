/**
 * The battle scene (G08): a modal
 * dialog over the world map, so no tap reaches the map behind it. It shows
 * you and the line of enemies (render/battleArt.js; a picture only: a
 * battle has no positions), the status line, each enemy with its health
 * intent and statuses, the hand (each card with its energy cost) and the
 * basic actions (Strike, Use item, End turn, Flee), and what last happened.
 *
 * DOM only. What it shows comes from ui/battleText.js; every action it takes
 * is a battle action through the turn pipeline (main.js `onAct`). Choosing a
 * target is UI state only (battleText.js startChoice / pickChoice /
 * tapChoice): tap a card or action, then an enemy in the picture or one of the
 * choice buttons (keyboard users have the buttons). Escape or Cancel drops
 * the choice; nothing closes the scene but the battle's end (it cannot be
 * skipped).
 */
import { attachCanvasSurface } from '../render/canvasSurface.js';
import { screenToHex } from '../render/gridView.js';
import { drawBattle, lineupIndexAt, lineupTiles, lineupView, LINEUP_PLAYER } from '../render/battleArt.js';
import { hexEquals } from '../world/hex.js';
import { eventToCanvasPoint } from './pointerInput.js';
import {
  battleEnemies, battleHandButtons, battleBasicButtons, choiceButtons, choiceTargets, describeBattleStatus,
  describeHint, pickChoice, startChoice, tapChoice,
} from './battleText.js';
import { ENEMY_TYPES } from '../data/enemies.js';

/**
 * @param {{ dialog: HTMLDialogElement, status: HTMLElement, canvas: HTMLCanvasElement, enemies: HTMLElement,
 *   hint: HTMLElement, choiceRow: HTMLElement, choices: HTMLElement, cancel: HTMLButtonElement, hand: HTMLElement, basics: HTMLElement,
 *   message: HTMLElement }} el
 * @param {{ scene: () => { battle: object, tileAt: Function, sanctuary: object } | null,
 *   onAct: (action: object) => string }} handlers
 *   `onAct` takes a battle-module action (main.js turns it into a pipeline action) and returns what to show.
 * @param {(err: unknown, context?: string) => void} report
 */
export function createBattlePanel(el, handlers, report) {
  /** @type {import('./battleText.js').BattlePending | null} */
  let pending = null;
  let hovered = null;
  let lastView = null;
  let sig = null;

  const surface = attachCanvasSurface(el.canvas, (ctx, width, height) => {
    const sc = el.dialog.open ? handlers.scene() : null;
    if (!sc) return;
    const enemies = battleEnemies(sc.battle);
    const tiles = lineupTiles(enemies.length);
    lastView = lineupView(tiles, width, height);
    drawBattle(ctx, {
      width, height, view: lastView, tiles, ground: sc.tileAt(sc.battle.origin()),
      enemies,
      targets: choiceTargets(sc.battle, pending),
      hovered,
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
      // A charged card (G11) is marked, and its name carries its uses ("Whirlwind · 2 uses").
      el.hand.replaceChildren(...hand.map((c) => button(`battle-card${c.charges === null ? '' : ' battle-card--charged'}${c.honed ? ' battle-card--honed' : ''}`, c.name, c.label,
        { key: `card${c.index}`, cardIndex: String(c.index), card: c.card, ...(c.charges === null ? {} : { charges: String(c.charges) }) },
        { enabled: c.enabled, armed: c.armed, sub: c.about, cost: c.cost })));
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

  function take(action) {
    pending = null;
    const shown = handlers.onAct(action);
    setText(el.message, shown ?? '');
    if (el.dialog.open) render();
  }

  function begin(source) {
    const sc = handlers.scene();
    if (!sc) return;
    if (pending && JSON.stringify(pending.source) === JSON.stringify(source)) { pending = null; render(); return; }
    const r = startChoice(sc.battle, source);
    if (!r) return;
    if (r.action) take(r.action);
    else { pending = r.pending; render(); }
  }

  el.hand.addEventListener('click', (e) => {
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
  el.cancel.addEventListener('click', () => { pending = null; render(); });
  // The battle cannot be skipped: Escape drops a choice, and never closes the scene.
  el.dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (pending) { pending = null; render(); }
  });

  const hexOf = (e) => {
    if (!lastView || !handlers.scene()) return null;
    const p = eventToCanvasPoint(e, el.canvas.getBoundingClientRect());
    return screenToHex(lastView, p.x, p.y);
  };
  el.canvas.addEventListener('click', (e) => {
    const sc = handlers.scene();
    const h = hexOf(e);
    if (!sc || !h) return;
    const foe = battleEnemies(sc.battle)[lineupIndexAt(h, battleEnemies(sc.battle).length)] ?? null;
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
    if ((h === null) !== (hovered === null) || (h && hovered && !hexEquals(h, hovered))) {
      hovered = h;
      surface.requestRepaint();
    }
  });
  el.canvas.addEventListener('pointerleave', () => { hovered = null; surface.requestRepaint(); });

  return {
    /** Open the scene (or refresh it) for the battle under way; `message` is what to show for the last turn. */
    show(message) {
      if (message !== undefined) setText(el.message, message);
      if (!el.dialog.open) {
        pending = null;
        sig = null;
        el.dialog.showModal();
        el.dialog.scrollTop = 0;
      }
      render();
    },
    close() {
      pending = null;
      hovered = null;
      if (el.dialog.open) el.dialog.close();
    },
    get open() { return el.dialog.open; },
  };
}
