/**
 * The Pack dialog — Loadout Table: the wanderer stands among the four worn
 * gear slots and relic pins on the left; spare gear and the combat deck
 * (with live swap diff) sit on the right; supplies, materials/samples, and
 * the charged pouch belt form the lower shelf.
 *
 * Every action button dispatches through the turn pipeline (`handlers.onAction`),
 * costing a turn where applicable (use, equip, unequip) or taking no time
 * (dropCard, slotRelic). Previewing a spare piece of gear is purely local UI
 * state and costs nothing until confirmed with Equip.
 */
import { showGlossary } from './cardGlossary.js';
import {
  SLOT_NAMES, describeSlot, describePassives, effectText, itemButton, rarityWord, refusalNote, unequipButton, weaponBar,
} from './itemText.js';
import { rarityOf, itemDef, slotOf } from '../data/items.js';
import { cardAs } from '../data/battleCards.js';
import { cardImage } from './cardArt.js';
import { createCardFace } from './cardFace.js';
import { iconImage, itemIcon, relicIcon, iconSvg } from './iconArt.js';
import { cardFaceOf } from './eventText.js';
import { describeHealth } from './combatText.js';
import { describePouchHeading, pouchRows, describeDeckHeading, deckRows, describeUses, RETURN_HINT } from './pouchText.js';
import { describeRelicHeading, relicRows, RELIC_RARITY, RELIC_LABEL } from './relicText.js';
import { BACKGROUND_BY_ID, DEFAULT_WANDERER } from '../data/wanderer.js';
import { drawPlayer } from '../render/entityArt.js';
import { drawWandererPortrait } from '../render/wandererPortrait.js';
import { TROPHIES_HEADING } from './spoils.js';
import { trophyIcon, trophyImage } from './trophyArt.js';

const PORTRAIT = Object.freeze({ width: 136, height: 196 });

/** A span with a class and optional text. */
function part(cls, text) {
  const el = document.createElement('span');
  el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Framed 1:1 medallion for an item or relic, using its .webp art with SVG fallback. */
function medallion(id, { relic = false, cls = 'pack-medallion' } = {}) {
  const wrap = document.createElement('span');
  wrap.className = cls;
  wrap.setAttribute('aria-hidden', 'true');
  const url = iconImage(id);
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    wrap.append(img);
  } else {
    const inner = relic ? relicIcon(id) : itemIcon(id);
    if (inner) wrap.innerHTML = iconSvg(inner, 'pack-medallion__svg');
  }
  return wrap;
}

const BUILD_WORD = Object.freeze({
  bleed: 'Bleed', burn: 'Burn', expose: 'Expose', guard: 'Guard',
  flurry: 'Flurry', spell: 'Spells', control: 'Control', followUp: 'Follow-up',
});

/** A compact parchment card chip with real .webp card thumbnail and art-kind stripe. */
function cardChip(id, { count = 1, honed = false, diff = null, mastered = false, proven = false, charges = null, kind = null, title = '', aside = null, locked = false } = {}) {
  const face = cardFaceOf(id, { honed, kind, charges });
  const def = cardAs(id, honed);
  const chip = document.createElement('button');
  chip.type = 'button';
  const cls = ['pack-chip'];
  if (diff === 'add') cls.push('pack-chip--add');
  if (diff === 'rem') cls.push('pack-chip--rem');
  if (aside === 'cut') cls.push('pack-chip--cut');
  if (aside === 'tray') cls.push('pack-chip--aside');
  if (locked) cls.push('pack-chip--locked');
  chip.className = cls.join(' ');
  chip.dataset.art = face?.art ?? 'trick';
  chip.dataset.cardPreview = id;
  if (honed) chip.dataset.cardHoned = 'true';
  if (charges !== null && charges !== undefined) chip.dataset.cardCharges = String(charges);
  if (kind) chip.dataset.cardKind = kind;
  if (mastered) chip.dataset.cardMastered = 'true';
  if (proven) chip.dataset.cardProven = 'true';
  if (diff) chip.dataset.cardDiff = diff;
  if (aside === 'deck') chip.dataset.asideAction = 'set';
  if (aside === 'tray') chip.dataset.asideAction = 'back';
  if (aside === 'cut') chip.dataset.cardCut = 'true';
  chip.setAttribute('aria-expanded', 'false');
  const actionHint = aside === 'deck' ? (locked ? 'Set aside locked here.' : 'Tap to set aside.')
    : aside === 'tray' ? (locked ? 'Set aside locked here.' : 'Tap to bring back.')
      : aside === 'cut' ? 'Cut for this expedition.'
        : 'Tap or hover to view card.';
  const status = proven ? 'Proven. Master at the Insight stone. ' : mastered ? 'Mastered. ' : '';
  chip.setAttribute('aria-label', `${def?.name ?? id}${count > 1 ? ` ×${count}` : ''}${charges !== null && charges !== undefined ? `, ${charges} uses` : ''}. ${status}${actionHint}`);
  if (title) chip.title = title;

  chip.append(part('pack-chip__stripe'));
  const imgUrl = cardImage(id);
  if (imgUrl) {
    const img = document.createElement('img');
    img.className = 'pack-chip__thumb';
    img.src = imgUrl;
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    chip.append(img);
  }
  chip.append(part('pack-chip__name', def?.name ?? id));
  if (count > 1) chip.append(part('pack-chip__qty', `×${count}`));
  if (charges !== null && charges !== undefined) chip.append(part('pack-chip__qty', describeUses(charges)));
  if (mastered) chip.append(part('pack-chip__star', '★'));
  if (aside === 'cut') chip.append(part('pack-chip__tag', 'Cut'));
  return chip;
}

/** Format a signed stat delta for preview chips. */
function statChip(label, value, { hp = false, delta = 0 } = {}) {
  const chip = document.createElement('span');
  chip.className = `pack-stat${hp ? ' pack-stat--hp' : ''}`;
  chip.append(document.createTextNode(`${label} `));
  const b = document.createElement('b');
  b.textContent = String(value);
  chip.append(b);
  if (delta !== 0) {
    const d = document.createElement('span');
    d.className = delta > 0 ? 'pack-stat__up' : 'pack-stat__dn';
    d.textContent = ` → ${value + delta}`;
    chip.append(d);
  }
  return chip;
}

/**
 * @param {{ button: HTMLButtonElement, dialog: HTMLDialogElement, stats: HTMLElement,
 *   subtitle?: HTMLElement, slots: HTMLElement, portrait?: HTMLCanvasElement, background?: HTMLElement,
 *   spare?: HTMLElement, spareHeading?: HTMLElement, supplies?: HTMLElement, list: HTMLElement,
 *   message: HTMLElement, pouch: HTMLElement, pouchHeading: HTMLElement,
 *   deck?: HTMLElement, deckHeading?: HTMLElement, deckDiff?: HTMLElement,
 *   relics?: HTMLElement, relicsHeading?: HTMLElement }} el
 * @param {{
 *   view: () => ReturnType<typeof import('../systems/items.js').inventoryView>,
 *   wanderer?: () => { cloak: string, lantern: string, background: string },
 *   onAction: (action: object) => string,
 *   onOpen?: () => void,
 *   isNew?: (item: string) => boolean,
 *   trophies?: () => Array<{ id: string, name: string, about: string, isNew: boolean }>,
 *   onClose?: () => void,
 * }} handlers
 */
export function createInventoryPanel(el, handlers) {
  let actions = [];
  let previewItem = null;
  let activeChip = null;
  let pinnedChip = null;
  let activeItemEl = null;
  let pinnedItemEl = null;
  const comparison = document.createElement('div');
  comparison.className = 'pack-compare';
  comparison.hidden = true;
  comparison.setAttribute('role', 'dialog');
  el.dialog.append(comparison);

  // Floating full-card preview popover inside the dialog top layer.
  const cardPop = document.createElement('div');
  cardPop.className = 'pack-card-pop';
  cardPop.setAttribute('role', 'tooltip');
  cardPop.hidden = true;
  el.dialog.append(cardPop);

  // Floating full-item detail popover inside the dialog top layer.
  const itemPop = document.createElement('div');
  itemPop.className = 'pack-item-pop';
  itemPop.setAttribute('role', 'tooltip');
  itemPop.hidden = true;
  el.dialog.append(itemPop);

  /** Position a fixed popover relative to `anchor`, clamped inside the viewport. */
  function placePopover(pop, anchor) {
    pop.style.left = '0px';
    pop.style.top = '0px';
    pop.hidden = false;
    const base = pop.getBoundingClientRect();
    const rect = anchor.getBoundingClientRect();
    const pad = 10;
    let vx = rect.left + (rect.width - base.width) / 2;
    vx = Math.max(pad, Math.min(vx, window.innerWidth - base.width - pad));
    let vy = rect.top - base.height - 10;
    if (vy < pad) vy = rect.bottom + 10;
    if (vy + base.height > window.innerHeight - pad) {
      vy = Math.max(pad, window.innerHeight - base.height - pad);
    }
    pop.style.left = `${Math.round(vx - base.left)}px`;
    pop.style.top = `${Math.round(vy - base.top)}px`;
  }

  function hideCardPop() {
    if (activeChip) activeChip.setAttribute('aria-expanded', 'false');
    activeChip = null;
    pinnedChip = null;
    cardPop.hidden = true;
    cardPop.replaceChildren();
  }

  function hideItemPop() {
    if (activeItemEl) activeItemEl.setAttribute('aria-expanded', 'false');
    activeItemEl = null;
    pinnedItemEl = null;
    itemPop.hidden = true;
    delete itemPop.dataset.rarity;
    itemPop.replaceChildren();
  }

  function showCardPop(chip, { pin = false } = {}) {
    const id = chip.dataset.cardPreview;
    if (!id) return;
    const honed = chip.dataset.cardHoned === 'true';
    const charges = chip.dataset.cardCharges !== undefined ? Number(chip.dataset.cardCharges) : null;
    const kind = chip.dataset.cardKind ?? (charges !== null ? 'charged' : null);
    const face = cardFaceOf(id, { honed, kind, charges });
    if (!face) return;

    hideItemPop();
    if (activeChip && activeChip !== chip) activeChip.setAttribute('aria-expanded', 'false');
    activeChip = chip;
    if (pin) pinnedChip = chip;
    chip.setAttribute('aria-expanded', 'true');

    const cardEl = createCardFace(face);
    cardEl.setAttribute('aria-hidden', 'true');
    const nodes = [cardEl];

    const tags = [];
    if (chip.dataset.cardMastered === 'true') tags.push({ cls: 'pack-card-pop__tag--gold', text: 'Mastered' });
    if (chip.dataset.cardProven === 'true') tags.push({ cls: 'pack-card-pop__tag--gold', text: 'Proven · Master at the Insight stone' });
    if (chip.dataset.cardDiff === 'add') tags.push({ cls: 'pack-card-pop__tag--add', text: 'Added by swap' });
    if (chip.dataset.cardDiff === 'rem') tags.push({ cls: 'pack-card-pop__tag--rem', text: 'Removed by swap' });
    if (chip.dataset.cardCut === 'true') tags.push({ cls: 'pack-card-pop__tag--rem', text: 'Cut this expedition' });
    if (chip.dataset.asideAction === 'back') tags.push({ cls: 'pack-card-pop__tag--gold', text: 'Set aside · tap to return' });
    if (tags.length) {
      const meta = document.createElement('div');
      meta.className = 'pack-card-pop__meta';
      for (const t of tags) meta.append(part(`pack-card-pop__tag ${t.cls}`, t.text));
      nodes.push(meta);
    }

    cardPop.replaceChildren(...nodes);
    placePopover(cardPop, chip);
    showGlossary(cardEl);
  }

  function showItemPop(trigger, { pin = false } = {}) {
    const id = trigger.dataset.itemPreview;
    if (!id) return;
    const kind = trigger.dataset.previewKind || 'item';
    const isRelic = kind === 'relic';

    hideCardPop();
    if (activeItemEl && activeItemEl !== trigger) activeItemEl.setAttribute('aria-expanded', 'false');
    activeItemEl = trigger;
    if (pin) pinnedItemEl = trigger;
    trigger.setAttribute('aria-expanded', 'true');

    const def = isRelic ? null : itemDef(id);
    const rarity = isRelic ? RELIC_RARITY : rarityOf(id);
    if (rarity) itemPop.dataset.rarity = rarity;
    else delete itemPop.dataset.rarity;

    const head = document.createElement('div');
    head.className = 'pack-item-pop__head';
    head.append(medallion(id, {
      relic: isRelic,
      cls: `pack-medallion pack-medallion--pop${isRelic ? ' pack-medallion--round' : ''}`,
    }));

    const titleWrap = document.createElement('div');
    titleWrap.className = 'pack-item-pop__title-wrap';
    titleWrap.append(part('pack-item-pop__name', isRelic ? (trigger.dataset.previewName || id) : (def?.name ?? id)));

    const labels = document.createElement('div');
    labels.className = 'pack-item-pop__labels';
    if (isRelic) {
      labels.append(part('pack-item-pop__tag pack-item-pop__tag--rarity', RELIC_LABEL));
      if (trigger.dataset.previewSlotted === 'true') {
        labels.append(part('pack-item-pop__tag pack-item-pop__tag--gold', 'Equipped'));
      } else labels.append(part('pack-item-pop__tag', 'Inactive'));
    } else if (def) {
      const slot = slotOf(id);
      if (slot) labels.append(part('pack-item-pop__tag', SLOT_NAMES[slot]));
      else if (def.kind === 'consumable') labels.append(part('pack-item-pop__tag', 'Supply'));
      else if (def.kind === 'sample') labels.append(part('pack-item-pop__tag', 'Research sample'));
      else if (def.kind === 'material') labels.append(part('pack-item-pop__tag', 'Material'));

      const rareWord = rarityWord(id);
      if (rareWord) labels.append(part('pack-item-pop__tag pack-item-pop__tag--rarity', rareWord));
      if (kind === 'worn') labels.append(part('pack-item-pop__tag pack-item-pop__tag--gold', 'Worn'));
      if (trigger.dataset.previewNew === 'true') labels.append(part('pack-item-pop__tag pack-item-pop__tag--new', 'New'));
      const count = Number(trigger.dataset.previewCount || '1');
      if (count > 1) labels.append(part('pack-item-pop__tag', `×${count}`));
    }
    if (labels.children.length) titleWrap.append(labels);
    head.append(titleWrap);

    const nodes = [head];

    if (isRelic) {
      if (trigger.dataset.previewDetail) {
        nodes.push(part('pack-item-pop__effect', trigger.dataset.previewDetail));
      }
    } else if (def) {
      const effect = effectText(id);
      if (effect && def.kind !== 'material' && def.kind !== 'sample') {
        nodes.push(part('pack-item-pop__effect', effect));
      }
      const bar = weaponBar(id);
      if (bar) {
        const barEl = document.createElement('div');
        barEl.className = 'pack-item-pop__bar';
        barEl.append(part('pack-item-pop__bar-line', `Attack: ${bar.verb}`));
        if (bar.skill) {
          barEl.append(part('pack-item-pop__bar-line', `Skill: ${bar.skill} (${bar.glow} Glow)${bar.about ? ` — ${bar.about}` : ''}`));
        }
        nodes.push(barEl);
      }
      if (def.about) {
        nodes.push(part('pack-item-pop__about', def.about));
      }
    }

    if (trigger.dataset.previewNote) {
      nodes.push(part('pack-item-pop__note', trigger.dataset.previewNote));
    }

    itemPop.replaceChildren(...nodes);
    placePopover(itemPop, trigger);
  }

  function actionButton(text, label, action, check, extraCls = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hud-button hud-button--small pack-button${extraCls ? ` ${extraCls}` : ''}`;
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

  function positionComparison() {
    const anchor = el.spare?.querySelector('[aria-expanded="true"]');
    if (anchor && previewItem) placePopover(comparison, anchor);
  }

  function compareGear(entry, worn, honed, attack, defence) {
    const id = entry.item;
    const header = document.createElement('div');
    header.className = 'pack-compare__line';
    header.append(part('pack-plate__slot', SLOT_NAMES[slotOf(id)]));
    for (const [label, delta] of [['Attack', attack], ['Defence', defence]]) {
      if (delta) header.append(part(delta > 0 ? 'pack-stat__up' : 'pack-stat__dn',
        (delta > 0 ? '+' : '') + delta + ' ' + label));
    }
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'hud-button pack-table__close';
    cancel.dataset.cancelPreview = 'true';
    cancel.setAttribute('aria-label', 'Close comparison');
    cancel.textContent = '×';
    header.append(cancel);

    const pair = document.createElement('div');
    pair.className = 'pack-compare__pair';
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Effects & card rules';
    details.append(summary);
    details.addEventListener('toggle', positionComparison);
    for (const [item, label] of [[worn, 'Worn'], [id, 'In pack']]) {
      const side = document.createElement('div');
      side.className = item ? 'pack-plate gear-slot' : 'pack-plate gear-slot gear-slot--empty';
      if (item) side.dataset.rarity = rarityOf(item);
      side.append(part('pack-compare__label', label));
      pair.append(side);
      if (!item) {
        side.append(part('pack-plate__empty', 'Empty'));
        continue;
      }
      const def = itemDef(item);
      side.append(medallion(item, { cls: 'pack-medallion pack-medallion--lg' }),
        part('pack-plate__name', def.name));
      const lines = [effectText(item), weaponBar(item)?.text];
      const cards = document.createElement('div');
      cards.className = 'pack-compare__cards';
      for (const [card, count] of Object.entries(def.battleCards ?? {})) {
        const face = cardAs(card, honed.has(card));
        cards.append(cardChip(card, { count, honed: honed.has(card) }));
        lines.push(face.name + ' · ' + face.cost + ' energy · ' + face.about);
      }
      side.append(cards);
      const rarity = rarityWord(item);
      details.append(part('pack-plate__name', def.name + (rarity ? ' · ' + rarity : '')));
      for (const line of lines.filter(Boolean)) details.append(part('pack-compare__rule', line));
      if (def.about) details.append(part('pack-compare__label', def.about));
    }

    const footer = document.createElement('div');
    footer.className = 'pack-compare__line';
    const check = entry.action.check;
    footer.append(check.ok ? part('pack-compare__label', '1 turn') : part('pack-deck__note', refusalNote(check.reason)),
      actionButton('Equip', itemButton(entry).label, { type: 'equip', item: id }, check, 'hud-button--primary'));
    comparison.setAttribute('aria-label', 'Compare ' + entry.def.name);
    comparison.replaceChildren(header, pair, details, footer);
    comparison.scrollTop = 0;
    positionComparison();
  }

  function drawPortrait() {
    if (!el.portrait) return;
    const look = handlers.wanderer?.() ?? DEFAULT_WANDERER;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    el.portrait.width = Math.round(PORTRAIT.width * dpr);
    el.portrait.height = Math.round(PORTRAIT.height * dpr);
    const ctx = el.portrait.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, PORTRAIT.width, PORTRAIT.height);
      if (!drawWandererPortrait(ctx, look, PORTRAIT.width, PORTRAIT.height, dpr)) {
        drawPlayer(ctx, { size: 126 }, null, { x: PORTRAIT.width / 2 - 6, y: PORTRAIT.height * 0.57 });
      }
    }
    if (el.background) {
      const bg = BACKGROUND_BY_ID[look.background];
      el.background.textContent = bg ? bg.name : '';
    }
  }

  // The lords' trophies (ui/spoils.js trophyRows), under the relics: made the first time one is held, and
  // hidden while none is. They do their work by being held: there is nothing to press.
  let trophiesHeading = null;
  let trophiesList = null;
  function renderTrophies() {
    const rows = handlers.trophies?.() ?? [];
    if (!rows.length && !trophiesList) return;
    if (!trophiesList) {
      trophiesHeading = document.createElement('h3');
      trophiesHeading.id = 'pack-trophies-heading';
      trophiesHeading.className = 'pack-heading';
      trophiesList = document.createElement('ul');
      trophiesList.id = 'pack-trophies';
      trophiesList.className = 'pack-trophies';
      trophiesList.setAttribute('aria-labelledby', trophiesHeading.id);
      el.relics.after(trophiesHeading, trophiesList);
    }
    trophiesHeading.hidden = trophiesList.hidden = rows.length === 0;
    trophiesHeading.textContent = TROPHIES_HEADING;
    trophiesList.replaceChildren(...rows.map((t) => {
      const li = document.createElement('li');
      li.className = 'pack-trophy';
      li.dataset.trophy = t.id;
      const pic = part('pack-medallion pack-medallion--md pack-medallion--round');
      pic.setAttribute('aria-hidden', 'true');
      const url = trophyImage(t.id);
      if (url) {
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        img.decoding = 'async';
        img.draggable = false;
        pic.append(img);
      } else {
        pic.innerHTML = iconSvg(trophyIcon(t.id), 'pack-medallion__svg');
      }
      li.append(pic, part('pack-trophy__name', t.name), part('pack-trophy__about', t.about));
      if (t.isNew) { li.dataset.new = ''; li.append(part('pack-tile__new', 'New')); }
      return li;
    }));
  }

  function render() {
    hideCardPop();
    hideItemPop();
    const v = handlers.view();
    actions = [];

    // Sort carried items into Spare Gear, Supplies (consumables), and Materials/Samples.
    const spareGear = v.items.filter((e) => slotOf(e.item));
    const supplies = v.items.filter((e) => e.def.kind === 'consumable');
    const materials = v.items.filter((e) => !slotOf(e.item) && e.def.kind !== 'consumable');

    // Clear preview if that piece is no longer carried.
    if (previewItem && !spareGear.some((e) => e.item === previewItem)) previewItem = null;
    const previewEntry = previewItem ? spareGear.find((e) => e.item === previewItem) : null;
    const previewSlot = previewEntry ? slotOf(previewEntry.item) : null;
    const replacedId = previewSlot ? (v.slots.find((s) => s.slot === previewSlot)?.item ?? null) : null;
    const dAtk = previewEntry ? (previewEntry.def.attack ?? 0) - (replacedId ? (itemDef(replacedId)?.attack ?? 0) : 0) : 0;
    const dDef = previewEntry ? (previewEntry.def.defense ?? 0) - (replacedId ? (itemDef(replacedId)?.defense ?? 0) : 0) : 0;

    // Header stats: carved chips, with sr-only separators so textContent matches "Attack X · Defence Y · Focus Z".
    const sep = () => part('sr-only', ' · ');
    const statNodes = [
      statChip('Health', `${v.stats.health}/${v.stats.maxHealth}`, { hp: true }),
      sep(),
      statChip('Attack', v.stats.attack, { delta: dAtk }),
      sep(),
      statChip('Defence', v.stats.defense, { delta: dDef }),
    ];
    if (v.stats.focus !== undefined) {
      statNodes.push(sep(), statChip('Focus', v.stats.focus));
    }
    const passives = describePassives(v.passives);
    if (passives) {
      const effects = document.createElement('details');
      effects.className = 'pack-effects';
      const summary = document.createElement('summary');
      summary.textContent = 'Active effects';
      effects.append(summary, part('pack-effects__text', passives));
      statNodes.push(effects);
    }
    el.stats.replaceChildren(...statNodes);
    el.stats.setAttribute('aria-label', `${describeHealth(v.stats.health, v.stats.maxHealth)}, Attack ${v.stats.attack}, Defence ${v.stats.defense}${v.stats.focus === undefined ? '' : `, Focus ${v.stats.focus}`}`);

    if (el.subtitle) {
      el.subtitle.textContent = spareGear.length
        ? 'Select gear to compare'
        : 'Hover or tap items for details';
    }

    // 1. Worn gear slots (uniform icon + name tiles around the wanderer portrait).
    el.slots.replaceChildren(...v.slots.map((s) => {
      const li = document.createElement('li');
      const isTarget = previewSlot === s.slot;
      li.className = `pack-plate gear-slot${s.item ? '' : ' gear-slot--empty'}${isTarget ? ' pack-plate--replacing' : ''}`;
      li.dataset.slot = s.slot;
      li.setAttribute('aria-label', describeSlot(s.slot, s.item));
      if (s.item) li.dataset.rarity = rarityOf(s.item);

      const top = document.createElement('div');
      top.className = 'pack-plate__top';
      top.append(part('pack-plate__slot', SLOT_NAMES[s.slot]));
      li.append(top);

      if (s.item) {
        const inspect = document.createElement('button');
        inspect.type = 'button';
        inspect.className = 'pack-plate__inspect';
        inspect.dataset.itemPreview = s.item;
        inspect.dataset.previewKind = 'worn';
        inspect.setAttribute('aria-expanded', 'false');
        const bar = weaponBar(s.item);
        const fullLabel = `${describeSlot(s.slot, s.item)}${bar ? `. ${bar.text}` : ''}`;
        inspect.setAttribute('aria-label', `${fullLabel}. Tap or hover for details.`);
        li.setAttribute('aria-label', fullLabel);

        inspect.append(
          medallion(s.item, { cls: 'pack-medallion pack-medallion--lg' }),
          part('pack-plate__name', itemDef(s.item).name),
        );
        li.append(inspect);

        const b = unequipButton(s.slot, s.item);
        li.append(actionButton(b.text, b.label, { type: 'unequip', slot: s.slot }, s.unequip, 'pack-plate__btn'));
      } else {
        li.append(part('pack-plate__empty', 'Empty'));
      }
      return li;
    }));

    // 2. Relics (uniform icon + name tiles + dashed empty socket notice).
    if (el.relics) {
      const slottedCount = v.relics.filter((r) => r.slotted).length;
      el.relicsHeading.textContent = describeRelicHeading(slottedCount, v.relicSlots);
      const relicNodes = relicRows(v.relics).map((r) => {
        const cleanName = r.name.replace(/ · slotted$/, '');
        const li = document.createElement('li');
        li.className = `pack-relic${r.slotted ? ' pack-relic--slotted' : ''}`;
        li.dataset.relic = r.relic;
        li.dataset.rarity = RELIC_RARITY;

        li.append(part('pack-tile__status', r.slotted ? 'Equipped' : 'Inactive'));

        const inspect = document.createElement('button');
        inspect.type = 'button';
        inspect.className = 'pack-relic__inspect';
        inspect.dataset.itemPreview = r.relic;
        inspect.dataset.previewKind = 'relic';
        inspect.dataset.previewName = cleanName;
        inspect.dataset.previewDetail = r.detail;
        inspect.dataset.previewSlotted = String(r.slotted);
        if (r.note) inspect.dataset.previewNote = r.note;
        inspect.setAttribute('aria-expanded', 'false');
        inspect.setAttribute('aria-label', `${r.name}. ${RELIC_LABEL}. ${r.detail}. Tap or hover for details.`);
        inspect.append(
          medallion(r.relic, { relic: true, cls: 'pack-medallion pack-medallion--lg pack-medallion--round' }),
          part('pack-relic__name', cleanName),
        );
        li.append(inspect);

        li.append(actionButton(r.button.text, r.button.label, r.button.action, { ok: r.enabled }, `pack-plate__btn${r.slotted ? ' pack-button--ghost' : ''}`));
        return li;
      });
      const openSockets = Math.max(0, v.relicSlots - slottedCount);
      if (relicNodes.length === 0) {
        const li = document.createElement('li');
        li.className = 'pack-relic pack-relic--empty';
        li.textContent = v.relicSlots > 0 ? `No relics carried · ${v.relicSlots} open ${v.relicSlots === 1 ? 'slot' : 'slots'}` : 'No relics carried';
        relicNodes.push(li);
      } else if (openSockets > 0 && v.relics.every((r) => r.slotted)) {
        const li = document.createElement('li');
        li.className = 'pack-relic pack-relic--empty';
        li.textContent = `${openSockets} empty relic ${openSockets === 1 ? 'slot' : 'slots'}`;
        relicNodes.push(li);
      }
      el.relics.replaceChildren(...relicNodes);
      renderTrophies();
    }

    // 3. Satchel. Selecting an icon opens its comparison and previews the deck.
    if (el.spare) {
      if (el.spareHeading) el.spareHeading.textContent = spareGear.length ? `Satchel · ${spareGear.length}` : 'Satchel';
      if (spareGear.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'pack-spare__empty';
        empty.textContent = 'No spare gear carried. Weapons, armour and charms you find land here.';
        el.spare.replaceChildren(empty);
      } else {
        el.spare.replaceChildren(...spareGear.map((e) => {
          const li = document.createElement('li');
          const selected = e.item === previewItem;
          li.className = `pack-plate pack-plate--spare${selected ? ' is-selected' : ''}`;
          li.dataset.item = e.item;
          li.dataset.slot = slotOf(e.item);
          const rarity = rarityOf(e.item);
          if (rarity) li.dataset.rarity = rarity;
          const isNew = Boolean(handlers.isNew?.(e.item));
          if (isNew) li.dataset.new = '';

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pack-spare__pick';
          btn.dataset.preview = e.item;
          btn.setAttribute('aria-haspopup', 'dialog');
          btn.setAttribute('aria-expanded', String(selected));
          btn.title = e.def.name;
          btn.setAttribute('aria-label', 'Compare ' + e.def.name + (isNew ? ', new' : '') + (e.count > 1 ? ', ' + e.count + ' carried' : ''));

          if (e.count > 1) btn.append(part('pack-tile__qty', `×${e.count}`));
          if (isNew) btn.append(part('pack-tile__new', 'New'));

          btn.append(medallion(e.item, { cls: 'pack-medallion pack-medallion--lg' }));
          li.append(btn);
          return li;
        }));
      }
    }

    const honedSet = new Set(v.deck.filter((c) => c.honed).map((c) => c.id));
    if (previewEntry) compareGear(previewEntry, replacedId, honedSet, dAtk, dDef);
    else {
      comparison.hidden = true;
      comparison.replaceChildren();
    }

    // 4. Deck & Live Swap Preview.
    if (el.deck) {
      const deckMap = new Map(v.deck.map((c) => [c.id, c]));
      const rowsById = new Map(deckRows(v.deck).map((r) => [r.card, r]));

      // Compute diff if previewing a spare piece.
      let addedCount = 0;
      let removedCount = 0;
      const previewChips = [];
      if (previewEntry) {
        const oldCards = replacedId ? (itemDef(replacedId)?.battleCards ?? {}) : {};
        const newCards = previewEntry.def.battleCards ?? {};
        const allIds = [...new Set([...Object.keys(newCards), ...Object.keys(oldCards)])];
        for (const cid of allIds) {
          const oldN = oldCards[cid] ?? 0;
          const newN = newCards[cid] ?? 0;
          const keep = Math.min(oldN, newN);
          const add = Math.max(0, newN - oldN);
          const rem = Math.max(0, oldN - newN);
          addedCount += add;
          removedCount += rem;
          if (keep > 0) previewChips.push(cardChip(cid, { count: keep, honed: honedSet.has(cid), title: rowsById.get(cid)?.detail }));
          if (add > 0) previewChips.push(cardChip(cid, { count: add, honed: honedSet.has(cid), diff: 'add' }));
          if (rem > 0) previewChips.push(cardChip(cid, { count: rem, honed: honedSet.has(cid), diff: 'rem', title: rowsById.get(cid)?.detail }));
        }
      }

      const projectedSize = v.deckSize + addedCount - removedCount;
      el.deckHeading.textContent = previewEntry
        ? `Deck with ${previewEntry.def.name} · ${projectedSize} ${projectedSize === 1 ? 'card' : 'cards'}`
        : describeDeckHeading(v.deckSize);

      const aside = v.aside ?? [];
      const asideMax = v.asideMax ?? 3;
      const asidePlace = v.asidePlace ?? null;
      const locked = !asidePlace;
      const cutMap = v.cut ?? {};
      const cutTotal = Object.values(cutMap).reduce((a, b) => a + b, 0);

      // Diff banner when previewing, or aside/cut tags otherwise.
      if (el.deckDiff) {
        if (previewEntry) {
          el.deckDiff.hidden = false;
          const parts = [];
          if (dAtk !== 0) parts.push(statChip('Attack', v.stats.attack, { delta: dAtk }));
          if (dDef !== 0) parts.push(statChip('Defence', v.stats.defense, { delta: dDef }));
          if (addedCount > 0) parts.push(part('pack-diff-tag pack-diff-tag--add', `+${addedCount} ${addedCount === 1 ? 'card' : 'cards'}`));
          if (removedCount > 0) parts.push(part('pack-diff-tag pack-diff-tag--rem', `−${removedCount} ${removedCount === 1 ? 'card' : 'cards'}`));
          if (addedCount === 0 && removedCount === 0) parts.push(part('pack-diff-tag', 'Same cards'));
          el.deckDiff.replaceChildren(...parts);
        } else if (aside.length > 0 || cutTotal > 0) {
          el.deckDiff.hidden = false;
          const parts = [];
          if (aside.length > 0) parts.push(part('pack-diff-tag pack-diff-tag--aside', `${aside.length} set aside`));
          if (cutTotal > 0) parts.push(part('pack-diff-tag pack-diff-tag--rem', `${cutTotal} cut`));
          el.deckDiff.replaceChildren(...parts);
        } else {
          el.deckDiff.hidden = true;
          el.deckDiff.replaceChildren();
        }
      }

      // Build grouped deck view: one group per slot that contributes cards, plus Techniques.
      const groups = document.createElement('div');
      groups.className = 'pack-deck__groups';
      const usedGearCounts = {};
      const shownCutCounts = {};
      const chipMode = previewEntry ? null : 'deck';

      for (const s of v.slots) {
        const isPreview = previewSlot === s.slot;
        const itemId = isPreview ? previewEntry.item : s.item;
        const label = `${SLOT_NAMES[s.slot]}${itemId ? ` · ${itemDef(itemId).name}` : ''}`;

        if (isPreview) {
          if (previewChips.length > 0) {
            const g = document.createElement('div');
            g.className = 'pack-deck__group pack-deck__group--changed';
            g.append(part('pack-deck__label', label));
            const row = document.createElement('div');
            row.className = 'pack-deck__chips';
            row.append(...previewChips);
            g.append(row);
            groups.append(g);
          }
          // Mark old slot cards as accounted for.
          for (const [cid, n] of Object.entries(s.item ? (itemDef(s.item)?.battleCards ?? {}) : {})) {
            usedGearCounts[cid] = (usedGearCounts[cid] ?? 0) + n;
          }
        } else if (s.item) {
          const cards = Object.entries(itemDef(s.item)?.battleCards ?? {});
          if (cards.length > 0) {
            const g = document.createElement('div');
            g.className = 'pack-deck__group';
            g.append(part('pack-deck__label', label));
            const row = document.createElement('div');
            row.className = 'pack-deck__chips';
            for (const [cid, n] of cards) {
              const prevUsed = usedGearCounts[cid] ?? 0;
              usedGearCounts[cid] = prevUsed + n;
              const live = deckMap.get(cid);
              const liveForSlot = live ? Math.max(0, Math.min(n, live.count - prevUsed)) : 0;
              if (liveForSlot > 0) {
                row.append(cardChip(cid, { count: liveForSlot, honed: live.honed, title: rowsById.get(cid)?.detail, aside: chipMode, locked }));
              }
              const cutAvail = (cutMap[cid] ?? 0) - (shownCutCounts[cid] ?? 0);
              const cutHere = Math.min(cutAvail, Math.max(0, n - liveForSlot));
              if (cutHere > 0) {
                shownCutCounts[cid] = (shownCutCounts[cid] ?? 0) + cutHere;
                row.append(cardChip(cid, { count: cutHere, honed: !!live?.honed, aside: 'cut' }));
              }
            }
            if (row.children.length === 0) {
              row.append(part('pack-deck__empty', 'All set aside'));
            }
            g.append(row);
            groups.append(g);
          }
        }
      }

      // Bare-hands / unaccounted gear cards (e.g. when no weapon is worn).
      const leftoverGear = v.deck.filter((c) => c.kind === 'gear' && c.count > (usedGearCounts[c.id] ?? 0));
      if (leftoverGear.length > 0) {
        const g = document.createElement('div');
        g.className = 'pack-deck__group';
        g.append(part('pack-deck__label', 'Base'));
        const row = document.createElement('div');
        row.className = 'pack-deck__chips';
        for (const c of leftoverGear) {
          row.append(cardChip(c.id, { count: c.count - (usedGearCounts[c.id] ?? 0), honed: c.honed, title: rowsById.get(c.id)?.detail, aside: chipMode, locked }));
        }
        g.append(row);
        groups.append(g);
      }

      // Proofs survive both endings. A safe return can bring unmastered techniques.
      const techniques = v.deck.filter((c) => c.kind === 'technique');
      const mastered = techniques.filter((c) => c.mastered);
      const proven = techniques.filter((c) => c.proven);
      const found = techniques.filter((c) => !c.mastered && !c.proven);
      for (const [cards, name, note] of [
        [mastered, 'Mastered', 'choose 0–3 copies at the Insight stone'],
        [proven, 'Proven', 'master at the Insight stone'],
        [found, mastered.length || proven.length ? 'Found' : 'Techniques', RETURN_HINT],
      ]) {
        if (!cards.length) continue;
        const g = document.createElement('div');
        g.className = 'pack-deck__group';
        const lbl = document.createElement('div');
        lbl.className = 'pack-deck__label';
        lbl.append(document.createTextNode(`${name} `), part(cards === found ? 'pack-deck__sub pack-deck__sub--run' : 'pack-deck__sub', note));
        g.append(lbl);
        const row = document.createElement('div');
        row.className = 'pack-deck__chips';
        for (const c of cards) {
          row.append(cardChip(c.id, { ...c, title: rowsById.get(c.id)?.detail, aside: chipMode, locked }));
        }
        g.append(row);
        groups.append(g);
      }

      const deckChildren = [];

      // Place status & build summary (hidden during a gear-swap preview to keep the diff clean).
      if (!previewEntry) {
        const placeBar = document.createElement('div');
        placeBar.className = `pack-aside-place${locked ? ' is-locked' : ''}`;
        placeBar.textContent = asidePlace
          ? `At ${asidePlace.name} · tap a card to set it aside`
          : v.asideAway === 'notDocked' ? 'Away from a secure dock · set aside locked here'
            : 'On the road · set aside locked here';
        deckChildren.push(placeBar);

        if (v.deckBuilds?.length > 0) {
          const builds = document.createElement('div');
          builds.className = 'pack-builds';
          builds.append(part('pack-builds__lead', 'In play:'));
          v.deckBuilds.forEach((b, i) => {
            const pill = document.createElement('span');
            pill.className = `pack-build${i === 0 ? ' is-top' : ''}${b.active < b.total ? ' is-down' : ''}`;
            if (b.active < b.total) pill.title = `${b.total - b.active} set aside`;
            pill.append(document.createTextNode(BUILD_WORD[b.tag] ?? b.tag));
            const num = document.createElement('b');
            num.textContent = String(b.active);
            pill.append(num);
            builds.append(pill);
          });
          deckChildren.push(builds);
        }
      }

      deckChildren.push(groups);

      // Set-aside tray (3 slots, undoable at camps, attuned waystones, keeps, lairs).
      if (!previewEntry) {
        const tray = document.createElement('div');
        tray.className = `pack-tray${locked ? ' is-locked' : ''}`;
        const head = document.createElement('div');
        head.className = 'pack-tray__head';
        head.append(
          part('pack-tray__title', 'Set aside'),
          part(`pack-tray__count${aside.length >= asideMax ? ' is-full' : ''}`, `${aside.length} / ${asideMax}`),
        );
        const slotsEl = document.createElement('div');
        slotsEl.className = 'pack-tray__slots';
        for (let i = 0; i < asideMax; i++) {
          const slotEl = document.createElement('div');
          slotEl.className = 'pack-tray__slot';
          const id = aside[i];
          if (!id) {
            slotEl.textContent = locked ? '—' : 'Empty';
          } else {
            const live = deckMap.get(id);
            const proven = v.proven?.includes(id);
            slotEl.append(cardChip(id, { honed: !!live?.honed, mastered: !!live?.mastered, proven, aside: 'tray', locked }));
            if (proven) slotEl.append(part('pack-chip__tag', 'Proven'));
          }
          slotsEl.append(slotEl);
        }
        const hint = part(
          'pack-tray__hint',
          locked
            ? `Set aside cards stay out of your deck. Change them ${v.asideAway === 'notDocked' ? 'beside your ship at any secure dock.' : 'at a camp, an attuned waystone, a fallen keep or a lair.'}`
            : aside.length
              ? 'Tap a card here to bring it back. Tap a card in your deck to set it aside.'
              : 'Tap a card in your deck to leave it out of your next fights. You can bring it back here.',
        );
        tray.append(head, slotsEl, hint);
        deckChildren.push(tray);
      }

      el.deck.replaceChildren(...deckChildren);
    }

    // 5. Supplies (consumables) on the lower shelf (uniform icon + name tiles).
    if (el.supplies) {
      if (supplies.length === 0) {
        const li = document.createElement('li');
        li.className = 'pack-shelf__empty';
        li.textContent = 'No rations or potions carried.';
        el.supplies.replaceChildren(li);
      } else {
        el.supplies.replaceChildren(...supplies.map((e) => {
          const li = document.createElement('li');
          li.className = 'pack-supply';
          li.dataset.item = e.item;

          const note = e.action && !e.action.check.ok ? refusalNote(e.action.check.reason) : '';
          li.append(part('pack-tile__qty', `×${e.count}`));

          const inspect = document.createElement('button');
          inspect.type = 'button';
          inspect.className = 'pack-supply__inspect';
          inspect.dataset.itemPreview = e.item;
          inspect.dataset.previewKind = 'supply';
          inspect.dataset.previewCount = String(e.count);
          if (note) inspect.dataset.previewNote = note;
          inspect.setAttribute('aria-expanded', 'false');
          inspect.setAttribute('aria-label', `${e.def.name} ×${e.count}: ${effectText(e.item)}${note ? ` (${note})` : ''}. Tap or hover for details.`);
          inspect.append(
            medallion(e.item, { cls: 'pack-medallion pack-medallion--md' }),
            part('pack-supply__name', e.def.name),
          );
          li.append(inspect);

          if (e.action) {
            const b = itemButton(e);
            li.append(actionButton(b.text, b.label, { type: 'use', item: e.item }, e.action.check, 'pack-plate__btn'));
          }
          return li;
        }));
      }
    }

    // 6. Materials & Samples (uniform icon + name tiles in #pack-list).
    if (materials.length === 0) {
      const li = document.createElement('li');
      li.className = 'pack-shelf__empty';
      li.textContent = 'No materials or samples carried.';
      el.list.replaceChildren(li);
    } else {
      el.list.replaceChildren(...materials.map((e) => {
        const li = document.createElement('li');
        li.className = 'pack-mat';
        li.dataset.item = e.item;
        li.dataset.kind = e.def.kind;
        li.dataset.resource = e.item;

        const inspect = document.createElement('button');
        inspect.type = 'button';
        inspect.className = 'pack-mat__inspect';
        inspect.dataset.itemPreview = e.item;
        inspect.dataset.previewKind = 'material';
        inspect.dataset.previewCount = String(e.count);
        inspect.setAttribute('aria-expanded', 'false');
        inspect.setAttribute('aria-label', `${e.def.name} × ${e.count}: ${e.def.about}`);
        inspect.append(
          part('pack-tile__qty', `×${e.count}`),
          medallion(e.item, { cls: 'pack-medallion pack-medallion--md' }),
          part('pack-mat__name', e.def.name),
        );
        li.append(inspect);
        return li;
      }));
    }
    el.list.setAttribute('aria-label', materials.length ? `Materials and samples: ${materials.length} kinds` : 'Materials and samples: none');

    // 7. Pouch Belt (charged battle cards).
    el.pouchHeading.textContent = describePouchHeading(v.pouch.length, v.pouchCapacity);
    const pouchNodes = pouchRows(v.pouch).map((r) => {
      const li = document.createElement('li');
      li.className = 'pack-pouch__row';
      li.dataset.card = r.card;
      li.setAttribute('aria-label', `${r.name}: ${r.detail}`);
      li.title = r.detail;
      li.append(
        cardChip(r.card, { kind: 'charged', charges: v.pouch[r.index].charges, title: r.detail }),
        actionButton(r.drop.text, r.drop.label, { type: 'dropCard', index: r.index, card: r.card }, v.drop, 'pack-button--ghost'),
      );
      return li;
    });
    for (let i = pouchNodes.length; i < v.pouchCapacity; i++) {
      const li = document.createElement('li');
      li.className = 'pack-pouch__row pack-pouch__row--empty';
      li.textContent = 'Empty pouch slot';
      pouchNodes.push(li);
    }
    el.pouch.replaceChildren(...pouchNodes);

    drawPortrait();
  }

  function open() {
    handlers.onOpen?.();
    previewItem = null;
    el.message.textContent = '';
    render();
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
    // Opened on its close key: on the first slot, that slot's description would open over the table.
    el.dialog.querySelector('.pack-table__close')?.focus({ preventScroll: true });
  }

  function close() {
    hideCardPop();
    hideItemPop();
    previewItem = null;
    if (typeof el.dialog.close === 'function') el.dialog.close();
    else el.dialog.removeAttribute('open');
  }

  function hideAllPops() {
    hideCardPop();
    hideItemPop();
  }

  el.button.addEventListener('click', open);
  el.dialog.addEventListener('close', () => { hideAllPops(); handlers.onClose?.(); });
  el.dialog.querySelector('.pack-table')?.addEventListener('scroll', hideAllPops, { passive: true });
  function dismissComparison() {
    const id = previewItem;
    previewItem = null;
    render();
    el.spare?.querySelector('button[data-preview="' + id + '"]')?.focus({ preventScroll: true });
  }
  el.dialog.addEventListener('cancel', (e) => {
    if (!previewItem) return;
    e.preventDefault();
    dismissComparison();
  });
  window.addEventListener('resize', () => {
    if (el.dialog.open && previewItem) positionComparison();
  });
  comparison.addEventListener('scroll', hideAllPops, { passive: true });

  // Hover & focus popovers for deck/pouch cards and loot/item tiles.
  el.dialog.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const chip = e.target.closest('button[data-card-preview]');
    if (chip) {
      if (!pinnedChip && !pinnedItemEl && chip !== activeChip) showCardPop(chip);
      return;
    }
    const itemEl = e.target.closest('[data-item-preview]');
    if (itemEl && !pinnedChip && !pinnedItemEl && itemEl !== activeItemEl) {
      showItemPop(itemEl);
    }
  });
  el.dialog.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (activeChip && !pinnedChip) {
      const to = e.relatedTarget?.closest?.('button[data-card-preview]');
      if (to !== activeChip) hideCardPop();
    }
    if (activeItemEl && !pinnedItemEl) {
      const to = e.relatedTarget?.closest?.('[data-item-preview]');
      if (to !== activeItemEl) hideItemPop();
    }
  });
  el.dialog.addEventListener('focusin', (e) => {
    const chip = e.target.closest('button[data-card-preview]');
    if (chip) { showCardPop(chip); return; }
    const itemEl = e.target.closest('[data-item-preview]');
    if (itemEl) showItemPop(itemEl);
  });
  el.dialog.addEventListener('focusout', (e) => {
    if (!pinnedChip && activeChip && e.target.closest('button[data-card-preview]') === activeChip) {
      hideCardPop();
    }
    if (!pinnedItemEl && activeItemEl && e.target.closest('[data-item-preview]') === activeItemEl) {
      hideItemPop();
    }
  });

  el.dialog.addEventListener('click', (e) => {
    if (e.target === el.dialog) { close(); return; }

    if (previewItem && (e.target.closest('[data-cancel-preview]') ||
        (!comparison.contains(e.target) && !e.target.closest('button[data-preview], #pack-close')))) {
      e.preventDefault();
      dismissComparison();
      return;
    }

    // Tap/click a deck or pouch card chip.
    const chip = e.target.closest('button[data-card-preview]');
    if (chip) {
      if (chip.dataset.cardCut === 'true') {
        const name = cardAs(chip.dataset.cardPreview, chip.dataset.cardHoned === 'true')?.name ?? chip.dataset.cardPreview;
        el.message.textContent = `${name} was cut for this expedition. A cut can’t be undone and doesn’t take one of the 3 set-aside places.`;
        return;
      }
      if (chip.dataset.asideAction && !previewItem) {
        hideCardPop();
        el.message.textContent = handlers.onAction({
          type: 'setAside',
          card: chip.dataset.cardPreview,
          aside: chip.dataset.asideAction === 'set',
        });
        if (el.dialog.open) render();
        return;
      }
      if (pinnedChip === chip) hideCardPop();
      else showCardPop(chip, { pin: true });
      return;
    }
    if (pinnedChip) hideCardPop();

    const pick = e.target.closest('button[data-preview]');
    if (pick) {
      if (previewItem === pick.dataset.preview) dismissComparison();
      else {
        previewItem = pick.dataset.preview;
        render();
        comparison.querySelector('[data-cancel-preview]').focus({ preventScroll: true });
      }
      return;
    }

    // Tap/click a worn piece, relic, supply or material tile to toggle pinning its full detail popover.
    const itemEl = e.target.closest('[data-item-preview]');
    if (itemEl) {
      if (pinnedItemEl === itemEl) hideItemPop();
      else showItemPop(itemEl, { pin: true });
      return;
    }
    if (pinnedItemEl) hideItemPop();

    // Execute a game action button.
    const btn = e.target.closest('button[data-index]');
    const action = btn && !btn.disabled ? actions[Number(btn.dataset.index)] : null;
    if (!action) return;
    const equipSlot = action.type === 'equip' ? slotOf(action.item) : null;
    if (equipSlot) previewItem = null;
    el.message.textContent = handlers.onAction(action);
    if (el.dialog.open) {
      render();
      const again = el.dialog.querySelector(`button[data-key="${btn.dataset.key}"]:not([disabled])`);
      const replacement = equipSlot ? el.spare?.querySelector('[data-slot="' + equipSlot + '"] button') : null;
      (again ?? replacement ?? el.dialog.querySelector('#pack-close'))?.focus({ preventScroll: true });
    }
  });

  return {
    get isOpen() { return el.dialog.open; },
    open,
    close,
    /** Re-render if open. */
    refresh() {
      if (el.dialog.open) render();
    },
  };
}
