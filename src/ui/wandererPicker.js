/**
 * The wanderer picker: a portrait of the wanderer, a row of swatches each
 * for the cloak and the lantern, and the backgrounds to choose one from
 * (data/wanderer.js). Shown on the new-world screen (ui/newWorldPanel.js) and on the
 * sanctuary's Wanderer tab (sanctuaryPanel.js).
 *
 * The picker holds no game state: `handlers.choice()` is the wanderer as it
 * stands, and `handlers.onChoose(choice)` changes it (systems/wanderer.js
 * chooseWanderer), returning `{ ok, reason? }`. Every pick takes at once,
 * and the portrait (and the map, render/wandererLook.js) follows it.
 *
 * Swatches are radio groups (arrow keys move the choice, as a radio
 * group's do); so are the backgrounds, each a raised tile pressed whole,
 * the one chosen lifted and lit gold with a check.
 */
import { glyphNode } from './glyphs.js';
import { CLOAKS, LANTERNS, BACKGROUNDS } from '../data/wanderer.js';
import { drawPlayer } from '../render/entityArt.js';
import { css, setWandererLook } from '../render/wandererLook.js';
import { drawWandererPortrait } from '../render/wandererPortrait.js';

/** Why a choice was refused, in words. */
const REFUSED = Object.freeze({
  onExpedition: 'Your background is taken on as you set out: change it at the sanctuary.',
  unknownChoice: 'That is not something the wanderer can be.',
  locked: 'The Company’s Ledger has not opened that background yet.',
});

const PORTRAIT = Object.freeze({ width: 160, height: 188, size: 160 });

function make(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

/**
 * @param {HTMLElement} root where the picker is built
 * @param {{ choice: () => { cloak: string, lantern: string, background: string },
 *   onChoose: (choice: object) => { ok: boolean, reason?: string },
 *   locked?: (background: string) => string | null,
 *   idPrefix: string }} handlers `locked`: why a background can't be chosen yet
 *   (the Company's Ledger step that opens it), or null when it can.
 */
export function createWandererPicker(root, handlers) {
  const id = (name) => `${handlers.idPrefix}-${name}`;
  root.classList.add('wanderer');

  const top = make('div', 'wanderer__top');
  const portrait = make('canvas', 'wanderer__portrait');
  portrait.setAttribute('aria-hidden', 'true');
  const looks = make('div', 'wanderer__looks');
  top.append(portrait, looks);

  /** A radio group of swatches for `field` ('cloak' or 'lantern'). */
  function swatches(field, label, options) {
    const heading = make('h3', 'pack-heading', label);
    heading.id = id(field);
    const group = make('div', 'wanderer__swatches');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-labelledby', heading.id);
    group.append(...options.map((o) => {
      const b = make('button', `wanderer__swatch wanderer__swatch--${field}`);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.field = field;
      b.dataset.value = o.id;
      b.title = o.name;
      b.setAttribute('aria-label', o.name);
      b.style.setProperty('--swatch', css(o.rgb));
      return b;
    }));
    group.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-value]');
      if (b) pick({ [field]: b.dataset.value }, b);
    });
    group.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const all = [...group.children];
      const at = all.findIndex((b) => b.getAttribute('aria-checked') === 'true');
      const next = all[(at + step + all.length) % all.length];
      pick({ [field]: next.dataset.value }, next);
    });
    looks.append(heading, group);
    return group;
  }
  const cloaks = swatches('cloak', 'Cloak', CLOAKS);
  const lanterns = swatches('lantern', 'Lantern', LANTERNS);

  const bgHeading = make('h3', 'pack-heading', 'Background');
  bgHeading.id = id('background');
  // Each background is a raised tile, the whole of it pressed to choose it (a radio, as the swatches are).
  const backgrounds = make('div', 'wanderer__backgrounds');
  backgrounds.setAttribute('role', 'radiogroup');
  backgrounds.setAttribute('aria-labelledby', bgHeading.id);
  backgrounds.append(...BACKGROUNDS.map((b) => {
    const btn = make('button', 'wanderer__bg');
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.dataset.key = `background:${b.id}`;
    btn.dataset.value = b.id;
    const mark = make('span', 'wanderer__bg-mark');
    mark.setAttribute('aria-hidden', 'true');
    const text = make('span', 'pack-row__text');
    text.append(make('span', 'pack-row__name', b.name), make('span', 'pack-row__detail', b.about));
    btn.append(mark, text);
    return btn;
  }));
  backgrounds.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-value]');
    if (b && !b.disabled) pick({ background: b.dataset.value }, b);
  });
  backgrounds.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const open = [...backgrounds.children].filter((b) => !b.disabled);
    if (!open.length) return;
    const at = open.findIndex((b) => b.getAttribute('aria-checked') === 'true');
    const next = open[(at + step + open.length) % open.length];
    pick({ background: next.dataset.value }, next);
  });
  const message = make('p', 'pack-message');
  message.setAttribute('aria-live', 'polite');

  const bgSection = make('div', 'wanderer__bg-section');
  bgSection.append(bgHeading, backgrounds, message);

  root.replaceChildren(top, bgSection);

  function pick(change, focusOn) {
    const r = handlers.onChoose({ ...handlers.choice(), ...change });
    message.textContent = r.ok ? '' : REFUSED[r.reason] ?? 'That can’t be chosen now.';
    render();
    focusOn?.focus();
  }

  function drawPortrait(choice) {
    const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
    portrait.width = Math.round(PORTRAIT.width * dpr);
    portrait.height = Math.round(PORTRAIT.height * dpr);
    const ctx = portrait.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, PORTRAIT.width, PORTRAIT.height);
    // The look in force is the one chosen (the map follows too).
    setWandererLook(choice);
    // The 3D model, as on the map (render/wandererPortrait.js); the 2D figure (entityArt.js) where WebGL can't be had.
    if (drawWandererPortrait(ctx, choice, PORTRAIT.width, PORTRAIT.height, dpr)) return;
    drawPlayer(ctx, { size: PORTRAIT.size }, null, { x: PORTRAIT.width / 2 - 8, y: PORTRAIT.height * 0.48 });
  }

  function render() {
    const c = handlers.choice();
    for (const [group, value] of [[cloaks, c.cloak], [lanterns, c.lantern]]) {
      for (const b of group.children) {
        const on = b.dataset.value === value;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      }
    }
    for (const btn of backgrounds.children) {
      const on = btn.dataset.value === c.background;
      const locked = on ? null : handlers.locked?.(btn.dataset.value) ?? null;
      btn.disabled = !!locked;
      btn.setAttribute('aria-checked', String(on));
      btn.tabIndex = on ? 0 : -1;
      btn.classList.toggle('is-chosen', on);
      btn.classList.toggle('is-locked', !!locked);
      // A locked background wears a small lock before its name, so the ones that can be chosen stand out.
      const name = btn.querySelector('.pack-row__name');
      const lock = name.querySelector('.wanderer__lock');
      if (locked && !lock) name.prepend(glyphNode('lock', 'glyph wanderer__lock'));
      else if (!locked && lock) lock.remove();
      // Where it opens: a line under its gift.
      let note = btn.querySelector('.wanderer__locked');
      if (locked && !note) {
        note = make('span', 'pack-row__detail wanderer__locked');
        btn.querySelector('.pack-row__text').append(note);
      }
      if (note) { note.hidden = !locked; note.textContent = locked ?? ''; }
    }
    drawPortrait(c);
  }

  return {
    render,
    /** Clear the message (the dialog holding the picker has just opened). */
    reset() { message.textContent = ''; render(); },
    /** The control to focus first: the cloak chosen. */
    get first() { return cloaks.querySelector('[aria-checked="true"]'); },
  };
}
