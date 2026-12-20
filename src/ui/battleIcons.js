/**
 * Faceted low-poly battle plate icons (Icon Rail, css/battle.css).
 *
 * Drawn in the same flat, upper-left-lit polygon style and palette as
 * ui/cardArt.js and ui/iconArt.js (STEEL, GOLD, WOOD, BLOOD, FIRE, WARD,
 * LEAF, Frost-Ash, Hearth-Ember), mounted on cleaved-basalt slate tiles
 * with overlaid tabular numbers.
 */
import { tagAffix, tagGlyph, tagTrait } from './battleText.js';

/** 32 × 32 faceted SVG markup by icon id. */
export const BATTLE_ICONS = Object.freeze({
  // Defenses & buffs
  block: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 5,7 5,16 10,24 16,29" fill="#9cc0e0"/><polygon points="16,3 27,7 27,16 22,24 16,29" fill="#5e83a3"/><polygon points="16,6 8,9 8,16 12,22 16,25" fill="#cddce4" opacity="0.35"/></svg>`,
  ward: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 6,8 6,17 11,24 16,29" fill="#d9d2ff"/><polygon points="16,3 26,8 26,17 21,24 16,29" fill="#988dc9"/><polygon points="16,9 18,14 23,16 18,18 16,23 14,18 9,16 14,14" fill="#f3f6f8"/></svg>`,
  armour: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,4 8,8 6,16 6,26 12,26 12,19 16,19" fill="#a9b8bf"/><polygon points="16,4 24,8 26,16 26,26 20,26 20,19 16,19" fill="#7d8e96"/><polygon points="9,15 23,15 23,17.5 9,17.5" fill="#141619"/></svg>`,
  dodge: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="5,24 14,11 25,6 19,17 9,26" fill="#9db4c0" opacity="0.5"/><polygon points="8,26 19,11 26,6 22,15 12,27" fill="#cddce4"/><polygon points="17,6 27,5 25,15 22,12 23,9 19,9" fill="#eef2f3"/></svg>`,
  might: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 8,13 12,13 12,28 16,28" fill="#e2584e"/><polygon points="16,3 24,13 20,13 20,28 16,28" fill="#b52d2a"/><polygon points="16,7 12,12 16,12" fill="#f2d68e"/></svg>`,
  focus: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 20,12 29,16 20,20 16,29 12,20 3,16 12,12" fill="#cfc6ff"/><polygon points="16,3 20,12 29,16 16,16" fill="#f3f6f8" opacity="0.5"/><polygon points="16,12 20,16 16,20 12,16" fill="#7a68b8"/></svg>`,

  // Combat statuses & stances
  bleed: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 9,14 8,21 12,27 16,29" fill="#e2584e"/><polygon points="16,3 23,14 24,21 20,27 16,29" fill="#b52d2a"/><polygon points="13,14 15,10 14,19 11,19" fill="#f6a89e" opacity="0.65"/></svg>`,
  burn: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 11,13 8,11 6,20 11,28 16,29" fill="#f6b440"/><polygon points="16,3 22,12 26,19 22,28 16,29" fill="#e46a26"/><polygon points="16,13 12,21 16,27 20,21" fill="#fff2b8"/></svg>`,
  exposed: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,4 28,16 16,28 4,16" fill="#272b30" stroke="#e46a26" stroke-width="2.2"/><polygon points="16,10 22,16 16,22 10,16" fill="#e2584e"/><polygon points="15,2 17,2 17,8 15,8" fill="#f2d68e"/><polygon points="15,24 17,24 17,30 15,30" fill="#f2d68e"/></svg>`,
  staggered: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="11,7 13,12 18,13 13,15 11,20 9,15 4,13 9,12" fill="#f2d68e"/><polygon points="22,13 24,17 28,18 24,20 22,24 20,20 16,18 20,17" fill="#c9a95c"/><polygon points="16,22 17.5,25 21,26 17.5,27 16,30 14.5,27 11,26 14.5,25" fill="#9db4c0"/></svg>`,
  asleep: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="14,5 7,12 8,21 15,27 24,25 18,22 14,16 16,9" fill="#9db4c0"/><path d="M18 7h7l-7 7h7" fill="none" stroke="#cddce4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  parry: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="6,24 23,5 26,6 9,26" fill="#eef2f3"/><polygon points="26,24 9,5 6,6 23,26" fill="#a9b8bf"/><polygon points="16,10 18,14 22,15 18,17 16,21 14,17 10,15 14,14" fill="#f2d68e"/><polygon points="4,21 10,27 9,28 3,22" fill="#8f7232"/><polygon points="28,21 22,27 23,28 29,22" fill="#8f7232"/></svg>`,
  rage: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="6,17 10,7 16,6 16,26 9,24" fill="#e2584e"/><polygon points="26,17 22,7 16,6 16,26 23,24" fill="#b52d2a"/><polygon points="9,13 15,16 14,18 8,15" fill="#fff2b8"/><polygon points="23,13 17,16 18,18 24,15" fill="#fff2b8"/></svg>`,

  // Far-country afflictions
  chill: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 18,14 28,16 18,18 16,29 14,18 4,16 14,14" fill="#cddce4"/><polygon points="16,11 21,16 16,21 11,16" fill="#7f9aa8"/></svg>`,
  spores: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="13,17 19,17 19,28 13,28" fill="#d2c3a4"/><polygon points="5,18 10,9 16,7 16,18" fill="#a8de7c"/><polygon points="27,18 22,9 16,7 16,18" fill="#4f8236"/><circle cx="8" cy="5.5" r="1.5" fill="#a8de7c"/><circle cx="24" cy="5.5" r="1.5" fill="#a8de7c"/></svg>`,
  held: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="8,15 11,7 14,7 13,14 16,6 19,6 18,14 21,8 24,9 23,19 18,27 11,27 6,20" fill="#b08a58"/><polygon points="16,14 24,9 23,19 18,27 15,27" fill="#6f5432"/></svg>`,

  // Elite & champion affixes
  enraged: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 6,26 16,22" fill="#e2584e"/><polygon points="16,3 26,26 16,22" fill="#9c2620"/><polygon points="16,10 11,21 16,18 21,21" fill="#f2d68e"/></svg>`,
  warded: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 6,7 6,16 11,24 16,29" fill="#9cc0e0"/><polygon points="16,3 26,7 26,16 21,24 16,29" fill="#5e83a3"/><path d="M12 15a4.5 4.5 0 0 1 8-2.5M20 15a4.5 4.5 0 0 1-8 2.5" fill="none" stroke="#eef2f3" stroke-width="2" stroke-linecap="round"/></svg>`,
  vengeful: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="13,6 4,15 13,24 13,18 24,18 28,13 28,7 23,7 23,13 13,13" fill="#e2584e"/><polygon points="13,15 4,15 13,24 13,18 24,18 26,15" fill="#9c2620"/></svg>`,
  wakeful: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="3,16 10,9 16,8 16,24 10,23" fill="#f2d68e"/><polygon points="29,16 22,9 16,8 16,24 22,23" fill="#c9a95c"/><polygon points="16,11 21,16 16,21 11,16" fill="#141619"/></svg>`,
  hushed: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,5 10,12 9,21 6,24 16,24" fill="#cfc6ff"/><polygon points="16,5 22,12 23,21 26,24 16,24" fill="#8f82bf"/><circle cx="16" cy="26" r="2.2" fill="#f3f6f8"/></svg>`,
  shrouded: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,4 8,10 6,26 16,24" fill="#7d8e96"/><polygon points="16,4 24,10 26,26 16,24" fill="#46525a"/><polygon points="11,13 21,13 20,19 12,19" fill="#141619"/><circle cx="13.5" cy="16" r="1.2" fill="#cddce4"/><circle cx="18.5" cy="16" r="1.2" fill="#cddce4"/></svg>`,
  rallying: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="6,22 18,12 24,6 27,9 19,20 8,25" fill="#f2d68e"/><polygon points="8,25 19,20 27,9 24,14 14,24" fill="#8f7232"/></svg>`,
  sealed: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 26,9 26,23 16,29 6,23 6,9" fill="#b52d2a"/><polygon points="16,3 6,9 6,23 16,29" fill="#e2584e"/><polygon points="12,15 20,15 20,22 12,22" fill="#f2d68e"/><path d="M13.5 15v-2.5a2.5 2.5 0 0 1 5 0V15" fill="none" stroke="#f2d68e" stroke-width="2"/></svg>`,

  // Enemy & keeper traits
  thickHide: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 5,7 5,16 10,24 16,29" fill="#b08a58"/><polygon points="16,3 27,7 27,16 22,24 16,29" fill="#6f5432"/><polygon points="16,9 10,11 10,16 13,20 16,23 19,20 22,16 22,11" fill="#a9b8bf"/></svg>`,
  brittle: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 6,16 16,29" fill="#cddce4"/><polygon points="16,3 26,16 16,29" fill="#7f9aa8"/><path d="M16 3l-3 7 4 4-3 6 2 9" fill="none" stroke="#141619" stroke-width="2"/></svg>`,
  scatter: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,4 20,10 17,10 17,15 15,15 15,10 12,10" fill="#eef2f3"/><polygon points="5,24 11,23 9,21 14,17 12,15 7,19 5,17" fill="#a9b8bf"/><polygon points="27,24 21,23 23,21 18,17 20,15 25,19 27,17" fill="#a9b8bf"/></svg>`,
  provoked: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,4 6,11 6,21 16,28" fill="#e2584e"/><polygon points="16,4 26,11 26,21 16,28" fill="#9c2620"/><path d="M9 12l5 3M23 12l-5 3M11 22c3-2 7-2 10 0" fill="none" stroke="#fff2b8" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  drinksLight: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 25,9 28,16 25,23 16,29 7,23 4,16 7,9" fill="#f2d68e"/><polygon points="16,8 22,12 22,20 16,24 10,20 10,12" fill="#141619"/></svg>`,
  standingStone: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,3 10,7 8,28 16,28" fill="#a9b8bf"/><polygon points="16,3 22,6 24,28 16,28" fill="#687680"/><polygon points="15,6 17,12 14,17 17,22 15,22 12,17 15,12 14,6" fill="#141619"/></svg>`,
  regrowth: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="15,12 17,12 17,28 15,28" fill="#4f8236"/><polygon points="16,19 8,16 6,9 14,11" fill="#74b04e"/><polygon points="16,15 24,12 26,5 18,7" fill="#a8de7c"/></svg>`,
  emptyMail: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,4 8,10 7,27 12,27 12,18 16,15" fill="#a9b8bf"/><polygon points="16,4 24,10 25,27 20,27 20,18 16,15" fill="#687680"/><polygon points="12,27 12,18 16,15 20,18 20,27" fill="#141619"/></svg>`,
  unrested: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="4,26 11,19 21,19 28,26" fill="#7d8e96"/><polygon points="16,5 21,11 18,11 18,20 14,20 14,11 11,11" fill="#cfc6ff"/></svg>`,
  embers: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,7 23,12 23,20 16,25 9,20 9,12" fill="#e46a26"/><polygon points="16,11 20,14 20,18 16,21 12,18 12,14" fill="#fff2b8"/><path d="M16 2v4M16 26v4M2 16h4M26 16h4" stroke="#f6b440" stroke-width="2" stroke-linecap="round"/></svg>`,
  fireborn: `<svg viewBox="0 0 32 32" aria-hidden="true"><polygon points="16,7 23,12 23,20 16,25 9,20 9,12" fill="#e46a26"/><polygon points="16,11 20,14 20,18 16,21 12,18 12,14" fill="#fff2b8"/><path d="M16 2v4M16 26v4M2 16h4M26 16h4" stroke="#f6b440" stroke-width="2" stroke-linecap="round"/></svg>`,
});

/** Icon id in BATTLE_ICONS for a plate tag string, or null. */
export function tagIconId(tag) {
  if (!tag) return null;
  if (tag === 'Sealed') return 'sealed';
  const word = String(tag).split(' ')[0].toLowerCase();
  if (word === 'rage') return 'rage';
  if (word === 'parrying') return 'parry';
  const g = tagGlyph(tag);
  if (g && Object.hasOwn(BATTLE_ICONS, g)) return g;
  const trait = tagTrait(tag);
  if (trait && Object.hasOwn(BATTLE_ICONS, trait.id)) return trait.id;
  return null;
}

/** Short numeric/value suffix on a plate tag (e.g. "Bleed 4" -> "4", "Grows +1" -> "+1", "Spells ½" -> "½"). */
export function tagNumber(tag) {
  const m = String(tag ?? '').match(/([+×−-]?\d+(?:\/\d+)?|½)$/);
  return m ? m[1] : '';
}

/** Semantic border/plate tone for a plated battle icon. */
export function tagTone(id, tag) {
  if (tagAffix(tag) || id === 'sealed') return 'affix';
  if (tagTrait(tag)) return 'trait';
  if (id === 'block' || id === 'armour' || id === 'dodge' || id === 'parry') return 'defense';
  if (id === 'ward' || id === 'focus') return 'ward';
  if (id === 'burn' || id === 'exposed' || id === 'staggered') return 'fire';
  if (id === 'bleed' || id === 'rage' || id === 'chill' || id === 'spores' || id === 'held' || id === 'asleep') return 'debuff';
  return 'buff';
}
