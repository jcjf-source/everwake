/**
 * The Pack dialog (Task 11): stats, what is worn, and everything carried,
 * with a button per item (Use / Eat / Drink a consumable, Equip a weapon or
 * armor, Take off what is worn). Every button performs one action through
 * the turn pipeline (main.js `onAction`), so it costs a turn and enemies
 * react; a button whose check fails is shown disabled with the reason
 * beside it, and a refusal from the pipeline is reported in the dialog's
 * message line without a turn passing. The view itself comes from
 * systems/items.js `inventoryView`, so the dialog has no state of its own
 * beyond the last message.
 *
 * G11: the pouch's charged battle cards are listed too, each with a Drop
 * button (the `dropCard` action: cost 0, so no turn passes, but it is logged
 * and saved like any action).
 *
 * It is drawn as a pack that holds things: the four gear slots as tiles
 * (an empty one dashed), what is carried as a bag of cells (padded with
 * empty ones to a full row), the pouch as card-shaped slots up to its
 * capacity holding the cards themselves (ui/cardFace.js), and the deck as
 * the cards it holds. Each tile keeps its full text in its label.
 */
import {
  SLOT_NAMES, describeSlot, describeStats, describePassives, effectText, itemButton, rarityWord, refusalNote, unequipButton, weaponBar,
} from './itemText.js';
import { rarityOf, itemDef } from '../data/items.js';
import { battleCardDef } from '../data/battleCards.js';
import { createCardFace } from './cardFace.js';
import { cardFaceOf } from './eventText.js';
import { describeHealth } from './combatText.js';
import { describePouchHeading, pouchRows, describeDeckHeading, deckRows } from './pouchText.js';
import { describeRelicHeading, relicRows } from './relicText.js';

/**
 * @param {{ button: HTMLButtonElement, dialog: HTMLDialogElement, stats: HTMLElement,
 *   slots: HTMLElement, list: HTMLElement, message: HTMLElement, pouch: HTMLElement, pouchHeading: HTMLElement,
 *   relics?: HTMLElement, relicsHeading?: HTMLElement }} el
 * @param {{
 *   view: () => ReturnType<typeof import('../systems/items.js').inventoryView>,
 *   onAction: (action: object) => string,
 *   onOpen?: () => void,
 * }} handlers `onAction` performs the action and returns the text to show.
 */
/** A line glyph for each kind of thing carried (viewBox 0 0 100 100, stroked). */
const KIND_GLYPHS = Object.freeze({
  weapon: 'M80 12 88 20 42 66 34 58ZM24 54 46 76M33 67 15 85',
  offhand: 'M50 12C76 12 86 28 86 50 86 72 70 88 50 88 30 88 14 72 14 50 14 28 24 12 50 12ZM50 36V64M36 50H64',
  armor: 'M32 16 42 22H58L68 16 86 30 76 44V86H24V44L14 30Z',
  charm: 'M30 12 50 42 70 12M50 42A18 18 0 1 0 50.01 42Z',
  consumable: 'M40 12H60M44 12V34L24 74C20 82 26 88 34 88H66C74 88 80 82 76 74L56 34V12M32 64H68',
  material: 'M20 66 30 36 56 24 80 40 84 66 60 80 32 80Z',
  sample: 'M40 12H60M44 12V76A6 6 0 0 0 56 76V12M44 52H56',
});
const SVG_NS = 'http://www.w3.org/2000/svg';

/** The glyph of `kind` as an SVG element. */
function glyph(kind) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'pack-glyph');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', KIND_GLYPHS[kind] ?? KIND_GLYPHS.material);
  svg.append(path);
  return svg;
}

/** A span with a class and text. */
function part(cls, text) {
  const el = document.createElement('span');
  el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** The cards a piece of gear gives, by name: "Bash, Brace ×2". */
function cardsOf(id) {
  return Object.entries(itemDef(id)?.battleCards ?? {}).map(([c, n]) => `${battleCardDef(c)?.name ?? c}${n > 1 ? ` ×${n}` : ''}`).join(', ');
}

/** Cells a bag of `n` things is drawn with: whole rows of BAG_ROW, and at least two rows. */
const BAG_ROW = 4;
const bagCells = (n) => Math.max(2 * BAG_ROW, Math.ceil(n / BAG_ROW) * BAG_ROW);

export function createInventoryPanel(el, handlers) {
  /** Actions behind the buttons as last rendered, by index. */
  let actions = [];

  function actionButton(text, label, action, check) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hud-button hud-button--small pack-button';
    btn.textContent = text;
    btn.setAttribute('aria-label', label);
    btn.title = label;
    if (check && !check.ok) btn.disabled = true;
    btn.dataset.index = String(actions.length);
    btn.dataset.key = action.type === 'dropCard' ? `dropCard:${action.index}`
      : action.type === 'slotRelic' ? `slotRelic:${action.relic}` : `${action.type}:${action.item ?? action.slot}`;
    actions.push(action);
    return btn;
  }

  function note(text) {
    const span = document.createElement('span');
    span.className = 'pack-row__note';
    span.textContent = text;
    return span;
  }

  function render() {
    const v = handlers.view();
    actions = [];
    const passives = describePassives(v.passives);
    el.stats.textContent = `${describeHealth(v.stats.health, v.stats.maxHealth)} · ${describeStats(v.stats)}${passives ? ` · ${passives}` : ''}`;

    // The gear slots: a tile each, empty ones dashed.
    el.slots.replaceChildren(...v.slots.map((s) => {
      const li = document.createElement('li');
      li.className = `gear-slot${s.item ? '' : ' gear-slot--empty'}`;
      li.dataset.slot = s.slot;
      li.setAttribute('aria-label', describeSlot(s.slot, s.item));
      if (s.item) li.dataset.rarity = rarityOf(s.item);
      li.append(part('gear-slot__label', SLOT_NAMES[s.slot]), glyph(s.slot));
      if (s.item) {
        li.append(part('gear-slot__name', itemDef(s.item).name));
        const effect = effectText(s.item);
        if (effect) li.append(part('gear-slot__detail', effect));
        const cards = cardsOf(s.item);
        if (cards) li.append(part('gear-slot__cards', cards));
        // A weapon: what its Attack is called, and its skill with the Glow that costs.
        const bar = weaponBar(s.item);
        if (bar) { li.append(part('gear-slot__bar', bar.text)); li.setAttribute('aria-label', `${describeSlot(s.slot, s.item)}. ${bar.text}`); }
        const b = unequipButton(s.slot, s.item);
        li.append(actionButton(b.text, b.label, { type: 'unequip', slot: s.slot }, s.unequip));
      } else li.append(part('gear-slot__name', 'Empty'));
      return li;
    }));

    // What is carried: a bag of cells.
    const cells = v.items.map((e) => {
      const li = document.createElement('li');
      li.className = 'bag-cell';
      li.dataset.item = e.item;
      li.dataset.kind = e.def.kind;
      li.dataset.resource = e.item; // the colour, as on the HUD line
      const rarity = rarityOf(e.item);
      if (rarity) li.dataset.rarity = rarity;
      const effect = effectText(e.item);
      const cards = cardsOf(e.item);
      const bar = weaponBar(e.item);
      const rare = rarityWord(e.item);
      li.title = `${e.def.name}${rare ? ` (${rare.toLowerCase()})` : ''}: ${effect}${bar ? ` · ${bar.text}` : ''}${cards ? ` · cards: ${cards}` : ''} · ${e.def.about}`;
      li.setAttribute('aria-label', `${e.def.name}${rare ? ` (${rare.toLowerCase()})` : ''} × ${e.count}: ${effect}${bar ? `; ${bar.text}` : ''}${cards ? `; cards: ${cards}` : ''}. ${e.def.about}`);
      if (e.count > 1) li.append(part('bag-cell__count', `×${e.count}`));
      li.append(glyph(e.def.kind), part('bag-cell__name', e.def.name), part('bag-cell__detail', effect));
      // A weapon carried spare: its Attack and its skill, in short ("Swing · Cleave, 2 Glow"), so it can be weighed against the one in hand.
      if (bar) li.append(part('bag-cell__bar', `${bar.verb}${bar.skill ? ` · ${bar.skill}, ${bar.glow} Glow` : ''}`));
      if (e.action) {
        const b = itemButton(e);
        const action = e.action.type === 'use' ? { type: 'use', item: e.item } : { type: 'equip', item: e.item };
        li.append(actionButton(b.text, b.label, action, e.action.check));
        if (!e.action.check.ok) li.append(part('bag-cell__note', refusalNote(e.action.check.reason)));
      }
      return li;
    });
    for (let i = cells.length; i < bagCells(v.items.length); i++) {
      const li = document.createElement('li');
      li.className = 'bag-cell bag-cell--empty';
      li.setAttribute('aria-hidden', 'true');
      cells.push(li);
    }
    el.list.replaceChildren(...cells);
    el.list.setAttribute('aria-label', v.items.length ? `Carried: ${v.items.length} kinds of thing` : 'Carried: nothing');

    // The run deck: what you fight with, apart from the pouch, as its cards.
    if (el.deck) {
      el.deckHeading.textContent = describeDeckHeading(v.deckSize);
      const rows = deckRows(v.deck);
      el.deck.replaceChildren(...v.deck.map((c, i) => {
        const li = document.createElement('li');
        li.className = 'card-slot';
        li.dataset.card = c.id;
        li.setAttribute('aria-label', `${rows[i].name}: ${rows[i].detail}`);
        li.title = rows[i].detail;
        const face = createCardFace(cardFaceOf(c.id, { honed: c.honed, kind: c.kind }));
        face.setAttribute('aria-hidden', 'true');
        li.append(face);
        if (c.count > 1) li.append(part('card-slot__count', `×${c.count}`));
        if (c.mastered) li.append(part('card-slot__badge', 'Mastered'));
        return li;
      }));
    }

    // The pouch (G11): a card-shaped slot for each card it can hold.
    el.pouchHeading.textContent = describePouchHeading(v.pouch.length, v.pouchCapacity);
    const pouch = pouchRows(v.pouch).map((r) => {
      const li = document.createElement('li');
      li.className = 'card-slot card-slot--pouch';
      li.dataset.card = r.card;
      li.setAttribute('aria-label', `${r.name}: ${r.detail}`);
      li.title = r.detail;
      const face = createCardFace(cardFaceOf(r.card, { kind: 'charged', charges: v.pouch[r.index].charges }));
      face.setAttribute('aria-hidden', 'true');
      li.append(face, actionButton(r.drop.text, r.drop.label, { type: 'dropCard', index: r.index, card: r.card }, v.drop));
      return li;
    });
    for (let i = pouch.length; i < v.pouchCapacity; i++) {
      const li = document.createElement('li');
      li.className = 'card-slot card-slot--pouch card-slot--empty';
      li.append(part('card-slot__hole', 'Empty'));
      pouch.push(li);
    }
    el.pouch.replaceChildren(...pouch);

    // Relics (W04): each with Slot / Unslot (the slotRelic action: cost 0).
    if (el.relics) {
      el.relicsHeading.textContent = describeRelicHeading(v.relics.filter((r) => r.slotted).length, v.relicSlots);
      el.relics.replaceChildren(...relicRows(v.relics).map((r) => {
        const li = document.createElement('li');
        li.className = `pack-row${r.slotted ? ' pack-row--slotted' : ''}`;
        li.dataset.relic = r.relic;
        const what = document.createElement('span');
        what.className = 'pack-row__name';
        what.textContent = r.name;
        const detail = document.createElement('span');
        detail.className = 'pack-row__detail';
        detail.textContent = r.detail;
        const text = document.createElement('span');
        text.className = 'pack-row__text';
        text.append(what, detail);
        li.append(text);
        if (r.note) li.append(note(r.note));
        li.append(actionButton(r.button.text, r.button.label, r.button.action, { ok: r.enabled }));
        return li;
      }));
      if (v.relics.length === 0) {
        const li = document.createElement('li');
        li.className = 'pack-row pack-row--empty';
        li.textContent = 'No relics.';
        el.relics.append(li);
      }
    }
  }

  function open() {
    handlers.onOpen?.();
    el.message.textContent = '';
    render();
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
  }

  function close() {
    if (typeof el.dialog.close === 'function') el.dialog.close();
    else el.dialog.removeAttribute('open');
  }

  el.button.addEventListener('click', open);
  el.dialog.addEventListener('click', (e) => {
    if (e.target === el.dialog) { close(); return; }
    const btn = e.target.closest('button[data-index]');
    const action = btn && !btn.disabled ? actions[Number(btn.dataset.index)] : null;
    if (!action) return;
    el.message.textContent = handlers.onAction(action);
    if (el.dialog.open) {
      render();
      // Rebuilding the list drops focus: put it back on the same button if it is still there.
      const again = el.dialog.querySelector(`button[data-key="${btn.dataset.key}"]:not([disabled])`);
      (again ?? el.dialog.querySelector('#pack-close'))?.focus();
    }
  });

  return {
    get isOpen() { return el.dialog.open; },
    close,
    /** Re-render if open. */
    refresh() {
      if (el.dialog.open) render();
    },
  };
}
