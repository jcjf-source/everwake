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
import { describePouchHeading, pouchRows, describeDeckHeading, deckRows, describeUses } from './pouchText.js';
import { describeRelicHeading, relicRows } from './relicText.js';
import { BACKGROUND_BY_ID, DEFAULT_WANDERER } from '../data/wanderer.js';
import { drawPlayer } from '../render/entityArt.js';
import { drawWandererPortrait } from '../render/wandererPortrait.js';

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

/** A compact parchment card chip with real .webp card thumbnail and art-kind stripe. */
function cardChip(id, { count = 1, honed = false, diff = null, mastered = false, charges = null, kind = null, title = '' } = {}) {
  const face = cardFaceOf(id, { honed, kind, charges });
  const def = cardAs(id, honed);
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = `pack-chip${diff === 'add' ? ' pack-chip--add' : diff === 'rem' ? ' pack-chip--rem' : ''}`;
  chip.dataset.art = face?.art ?? 'trick';
  chip.dataset.cardPreview = id;
  if (honed) chip.dataset.cardHoned = 'true';
  if (charges !== null && charges !== undefined) chip.dataset.cardCharges = String(charges);
  if (kind) chip.dataset.cardKind = kind;
  if (mastered) chip.dataset.cardMastered = 'true';
  if (diff) chip.dataset.cardDiff = diff;
  chip.setAttribute('aria-expanded', 'false');
  chip.setAttribute('aria-label', `${def?.name ?? id}${count > 1 ? ` ×${count}` : ''}${charges !== null && charges !== undefined ? `, ${charges} uses` : ''}. Tap or hover to view card.`);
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
 *   onClose?: () => void,
 * }} handlers
 */
export function createInventoryPanel(el, handlers) {
  let actions = [];
  let previewItem = null;
  let activeChip = null;
  let pinnedChip = null;

  // Floating full-card preview popover inside the dialog top layer.
  const cardPop = document.createElement('div');
  cardPop.className = 'pack-card-pop';
  cardPop.setAttribute('role', 'tooltip');
  cardPop.hidden = true;
  el.dialog.append(cardPop);

  function hideCardPop() {
    if (activeChip) activeChip.setAttribute('aria-expanded', 'false');
    activeChip = null;
    pinnedChip = null;
    cardPop.hidden = true;
    cardPop.replaceChildren();
  }

  function showCardPop(chip, { pin = false } = {}) {
    const id = chip.dataset.cardPreview;
    if (!id) return;
    const honed = chip.dataset.cardHoned === 'true';
    const charges = chip.dataset.cardCharges !== undefined ? Number(chip.dataset.cardCharges) : null;
    const kind = chip.dataset.cardKind ?? (charges !== null ? 'charged' : null);
    const face = cardFaceOf(id, { honed, kind, charges });
    if (!face) return;

    if (activeChip && activeChip !== chip) activeChip.setAttribute('aria-expanded', 'false');
    activeChip = chip;
    if (pin) pinnedChip = chip;
    chip.setAttribute('aria-expanded', 'true');

    const cardEl = createCardFace(face);
    cardEl.setAttribute('aria-hidden', 'true');
    const nodes = [cardEl];

    const tags = [];
    if (chip.dataset.cardMastered === 'true') tags.push({ cls: 'pack-card-pop__tag--gold', text: 'Mastered' });
    if (chip.dataset.cardDiff === 'add') tags.push({ cls: 'pack-card-pop__tag--add', text: 'Added by swap' });
    if (chip.dataset.cardDiff === 'rem') tags.push({ cls: 'pack-card-pop__tag--rem', text: 'Removed by swap' });
    if (tags.length) {
      const meta = document.createElement('div');
      meta.className = 'pack-card-pop__meta';
      for (const t of tags) meta.append(part(`pack-card-pop__tag ${t.cls}`, t.text));
      nodes.push(meta);
    }

    cardPop.replaceChildren(...nodes);
    cardPop.style.left = '0px';
    cardPop.style.top = '0px';
    cardPop.hidden = false;

    // Measure (0, 0) in cardPop's containing block (viewport or transformed dialog) so positioning is exact either way.
    const base = cardPop.getBoundingClientRect();
    const rect = chip.getBoundingClientRect();
    const pad = 10;
    let vx = rect.left + (rect.width - base.width) / 2;
    vx = Math.max(pad, Math.min(vx, window.innerWidth - base.width - pad));
    let vy = rect.top - base.height - 10;
    if (vy < pad) vy = rect.bottom + 10;
    if (vy + base.height > window.innerHeight - pad) {
      vy = Math.max(pad, window.innerHeight - base.height - pad);
    }
    cardPop.style.left = `${Math.round(vx - base.left)}px`;
    cardPop.style.top = `${Math.round(vy - base.top)}px`;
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

  function drawPortrait() {
    if (!el.portrait) return;
    const look = handlers.wanderer?.() ?? DEFAULT_WANDERER;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    el.portrait.width = Math.round(PORTRAIT.width * dpr);
    el.portrait.height = Math.round(PORTRAIT.height * dpr);
    const ctx = el.portrait.getContext('2d');
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, el.portrait.width, el.portrait.height);
      if (!drawWandererPortrait(ctx, look, PORTRAIT.width, PORTRAIT.height, dpr)) {
        ctx.scale(dpr, dpr);
        drawPlayer(ctx, PORTRAIT.width / 2, PORTRAIT.height * 0.78, 96, 1, 0);
      }
    }
    if (el.background) {
      const bg = BACKGROUND_BY_ID[look.background];
      el.background.textContent = bg ? bg.name : '';
    }
  }

  function render() {
    hideCardPop();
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
      const pChip = part('pack-stat pack-stat--passive', passives);
      pChip.title = passives;
      statNodes.push(sep(), pChip);
    }
    el.stats.replaceChildren(...statNodes);
    el.stats.setAttribute('aria-label', `${describeHealth(v.stats.health, v.stats.maxHealth)}, Attack ${v.stats.attack}, Defence ${v.stats.defense}${v.stats.focus === undefined ? '' : `, Focus ${v.stats.focus}`}`);

    if (el.subtitle) {
      el.subtitle.textContent = spareGear.length
        ? 'Select a spare piece to preview its deck'
        : 'Your worn kit, supplies and combat deck';
    }

    // 1. Worn gear slots (placed around the wanderer portrait via CSS grid areas).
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
      const rare = s.item ? rarityWord(s.item) : '';
      if (rare) top.append(part('pack-plate__rar', rare));
      li.append(top);

      if (s.item) {
        const body = document.createElement('div');
        body.className = 'pack-plate__body';
        body.append(medallion(s.item, { cls: 'pack-medallion pack-medallion--sm' }));
        const info = document.createElement('div');
        info.className = 'pack-plate__info';
        info.append(part('pack-plate__name', itemDef(s.item).name));
        const effect = effectText(s.item);
        if (effect) info.append(part('pack-plate__detail', effect));
        body.append(info);
        li.append(body);

        const bar = weaponBar(s.item);
        if (bar) {
          li.append(part('pack-plate__bar', `${bar.verb}${bar.skill ? ` · ${bar.skill}, ${bar.glow} Glow` : ''}`));
          li.setAttribute('aria-label', `${describeSlot(s.slot, s.item)}. ${bar.text}`);
        }
        const b = unequipButton(s.slot, s.item);
        li.append(actionButton(b.text, b.label, { type: 'unequip', slot: s.slot }, s.unequip, 'pack-plate__btn'));
      } else {
        li.append(part('pack-plate__empty', 'Empty'));
      }
      return li;
    }));

    // 2. Relics (compact horizontal pins + dashed empty sockets).
    if (el.relics) {
      const slottedCount = v.relics.filter((r) => r.slotted).length;
      el.relicsHeading.textContent = describeRelicHeading(slottedCount, v.relicSlots);
      const relicNodes = relicRows(v.relics).map((r) => {
        const li = document.createElement('li');
        li.className = `pack-relic${r.slotted ? ' pack-relic--slotted' : ''}`;
        li.dataset.relic = r.relic;
        li.title = r.detail;
        li.append(medallion(r.relic, { relic: true, cls: 'pack-medallion pack-medallion--sm pack-medallion--round' }));
        const text = document.createElement('div');
        text.className = 'pack-relic__text';
        text.append(part('pack-relic__name', r.name), part('pack-relic__detail', r.detail));
        if (r.note) text.append(part('pack-relic__note', r.note));
        li.append(text);
        li.append(actionButton(r.button.text, r.button.label, r.button.action, { ok: r.enabled }, r.slotted ? 'pack-button--ghost' : ''));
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
    }

    // 3. Spare Gear (selectable plates to preview swap + deck diff).
    if (el.spare) {
      if (el.spareHeading) el.spareHeading.textContent = spareGear.length ? `Spare gear · ${spareGear.length}` : 'Spare gear';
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

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pack-spare__pick';
          btn.dataset.preview = e.item;
          btn.setAttribute('aria-pressed', String(selected));
          const effect = effectText(e.item);
          const bar = weaponBar(e.item);
          const rare = rarityWord(e.item);
          btn.title = `${e.def.name}${rare ? ` (${rare.toLowerCase()})` : ''}: ${effect}${bar ? ` · ${bar.text}` : ''} · ${e.def.about}`;

          const top = document.createElement('div');
          top.className = 'pack-plate__top';
          top.append(part('pack-plate__slot', SLOT_NAMES[slotOf(e.item)]));
          // Come since the Pack was last looked at (ui/gearNews.js): said first, in gold.
          if (handlers.isNew?.(e.item)) { li.dataset.new = ''; top.append(part('pack-plate__new', 'New')); }
          if (e.count > 1) top.append(part('pack-plate__qty', `×${e.count}`));
          else if (rare) top.append(part('pack-plate__rar', rare));
          btn.append(top);

          const body = document.createElement('div');
          body.className = 'pack-plate__body';
          body.append(medallion(e.item, { cls: 'pack-medallion pack-medallion--sm' }));
          const info = document.createElement('div');
          info.className = 'pack-plate__info';
          info.append(part('pack-plate__name', e.def.name));
          if (effect) info.append(part('pack-plate__detail', effect));
          body.append(info);
          btn.append(body);
          if (bar) btn.append(part('pack-plate__bar', `${bar.verb}${bar.skill ? ` · ${bar.skill}, ${bar.glow} Glow` : ''}`));
          li.append(btn);
          return li;
        }));
      }
    }

    // 4. Deck & Live Swap Preview.
    if (el.deck) {
      const honedSet = new Set(v.deck.filter((c) => c.honed).map((c) => c.id));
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

      // Diff banner & Equip/Cancel controls when previewing.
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
        } else {
          el.deckDiff.hidden = true;
          el.deckDiff.replaceChildren();
        }
      }

      // Build grouped deck view: one group per slot that contributes cards, plus Techniques.
      const groups = document.createElement('div');
      groups.className = 'pack-deck__groups';
      const usedGearCounts = {};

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
              usedGearCounts[cid] = (usedGearCounts[cid] ?? 0) + n;
              const live = deckMap.get(cid);
              if (!live) continue;
              row.append(cardChip(cid, { count: Math.min(n, live.count), honed: live.honed, title: rowsById.get(cid)?.detail }));
            }
            if (row.children.length > 0) {
              g.append(row);
              groups.append(g);
            }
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
          row.append(cardChip(c.id, { count: c.count - (usedGearCounts[c.id] ?? 0), honed: c.honed, title: rowsById.get(c.id)?.detail }));
        }
        g.append(row);
        groups.append(g);
      }

      // Expedition & mastered techniques.
      const techniques = v.deck.filter((c) => c.kind === 'technique');
      if (techniques.length > 0) {
        const g = document.createElement('div');
        g.className = 'pack-deck__group';
        g.append(part('pack-deck__label', 'Techniques'));
        const row = document.createElement('div');
        row.className = 'pack-deck__chips';
        for (const c of techniques) {
          row.append(cardChip(c.id, { count: c.count, honed: c.honed, mastered: c.mastered, title: rowsById.get(c.id)?.detail }));
        }
        g.append(row);
        groups.append(g);
      }

      const deckChildren = [groups];

      // Action bar when previewing a spare piece.
      if (previewEntry) {
        const bar = document.createElement('div');
        bar.className = 'pack-deck__actions';
        const b = itemButton(previewEntry);
        const equipBtn = actionButton(
          `Equip ${previewEntry.def.name}`,
          b.label,
          { type: 'equip', item: previewEntry.item },
          previewEntry.action?.check,
          'hud-button--primary',
        );
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'hud-button hud-button--small pack-button--ghost';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.dataset.cancelPreview = 'true';
        bar.append(equipBtn, cancelBtn);
        if (previewEntry.action && !previewEntry.action.check.ok) {
          bar.append(part('pack-deck__note', refusalNote(previewEntry.action.check.reason)));
        }
        deckChildren.push(bar);
      }

      el.deck.replaceChildren(...deckChildren);
    }

    // 5. Supplies (consumables) on the lower shelf.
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
          li.append(medallion(e.item, { cls: 'pack-medallion pack-medallion--sm' }));
          const info = document.createElement('div');
          info.className = 'pack-supply__info';
          info.append(part('pack-supply__name', e.def.name), part('pack-supply__sub', effectText(e.item)));
          if (e.action && !e.action.check.ok) {
            info.append(part('pack-supply__note', refusalNote(e.action.check.reason)));
          }
          li.append(info, part('pack-supply__qty', `×${e.count}`));
          if (e.action) {
            const b = itemButton(e);
            li.append(actionButton(b.text, b.label, { type: 'use', item: e.item }, e.action.check));
          }
          return li;
        }));
      }
    }

    // 6. Materials & Samples (compact chips in #pack-list).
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
        li.title = `${e.def.name} ×${e.count}: ${e.def.about}`;
        li.setAttribute('aria-label', `${e.def.name} × ${e.count}: ${e.def.about}`);
        li.append(medallion(e.item, { cls: 'pack-medallion pack-medallion--xs' }));
        li.append(part('pack-mat__qty', String(e.count)), part('pack-mat__name', e.def.name));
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
  }

  function close() {
    hideCardPop();
    previewItem = null;
    if (typeof el.dialog.close === 'function') el.dialog.close();
    else el.dialog.removeAttribute('open');
  }

  el.button.addEventListener('click', open);
  el.dialog.addEventListener('close', () => { hideCardPop(); handlers.onClose?.(); });
  el.dialog.querySelector('.pack-table')?.addEventListener('scroll', hideCardPop, { passive: true });

  // Hover & focus full-card popup for deck & pouch chips.
  el.dialog.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || pinnedChip) return;
    const chip = e.target.closest('button[data-card-preview]');
    if (chip && chip !== activeChip) showCardPop(chip);
  });
  el.dialog.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse' || pinnedChip || !activeChip) return;
    const to = e.relatedTarget?.closest?.('button[data-card-preview]');
    if (to !== activeChip) hideCardPop();
  });
  el.dialog.addEventListener('focusin', (e) => {
    const chip = e.target.closest('button[data-card-preview]');
    if (chip) showCardPop(chip);
  });
  el.dialog.addEventListener('focusout', (e) => {
    if (!pinnedChip && activeChip && e.target.closest('button[data-card-preview]') === activeChip) {
      hideCardPop();
    }
  });

  el.dialog.addEventListener('click', (e) => {
    if (e.target === el.dialog) { close(); return; }

    // Tap/click a deck or pouch card chip to toggle pinning its full card view.
    const chip = e.target.closest('button[data-card-preview]');
    if (chip) {
      if (pinnedChip === chip) hideCardPop();
      else showCardPop(chip, { pin: true });
      return;
    }
    if (pinnedChip) hideCardPop();

    // Cancel spare gear preview.
    if (e.target.closest('button[data-cancel-preview]')) {
      previewItem = null;
      render();
      return;
    }

    // Select/deselect a spare piece of gear to preview its deck diff.
    const pick = e.target.closest('button[data-preview]');
    if (pick) {
      const id = pick.dataset.preview;
      previewItem = previewItem === id ? null : id;
      render();
      el.dialog.querySelector(`button[data-preview="${id}"]`)?.focus();
      return;
    }

    // Execute a game action button.
    const btn = e.target.closest('button[data-index]');
    const action = btn && !btn.disabled ? actions[Number(btn.dataset.index)] : null;
    if (!action) return;
    if (action.type === 'equip') previewItem = null;
    el.message.textContent = handlers.onAction(action);
    if (el.dialog.open) {
      render();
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
