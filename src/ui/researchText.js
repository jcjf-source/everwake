/**
 * Words for the Workshop (W13): research projects, studies and tools, for
 * the sanctuary screen (ui/sanctuaryPanel.js). Pure; tested in
 * tests/research.test.js.
 */
import { PROJECTS, TOOLS, RESEARCH, toolDef, sampleKindOf } from '../data/research.js';
import { ANOMALIES } from '../data/anomalies.js';
import { relicDef, RELIC_SLOTS } from '../data/relics.js';
import { itemNoun } from './itemText.js';
import { costChip } from './glyphs.js';
import { hexDistance } from '../world/hex.js';
import { bearingOf } from './bearings.js';

const plural = (n, one, many) => (n === 1 ? one : many);

/** One need (systems/research.js needsOf) as "3 / 6 wood", "1 / 1 lore fragment", "Climbing rope researched". */
export function describeResearchNeed(n) {
  switch (n.kind) {
    case 'item': return `${n.have} / ${n.need} ${itemNoun(n.id, n.need)}`;
    case 'lore': return `${n.have} / ${n.need} ${plural(n.need, 'lore fragment', 'lore fragments')} read`;
    case 'research': return `${PROJECTS[n.id]?.name ?? n.id} researched${n.have ? '' : ' (not yet)'}`;
    case 'knownRelics': return `${n.have} / ${n.need} relics known`;
    default: return '';
  }
}

/** A short line for what is still missing: "need 3 wood, 1 lore fragment". */
function missingNote(missing) {
  return `need ${missing.map((n) => {
    switch (n.kind) {
      case 'item': return `${n.need - n.have} ${itemNoun(n.id, n.need - n.have)}`;
      case 'lore': return `${n.need - n.have} more lore`;
      case 'research': return PROJECTS[n.id]?.name ?? n.id;
      case 'knownRelics': return `${n.need - n.have} more known ${plural(n.need - n.have, 'relic', 'relics')}`;
      default: return '';
    }
  }).join(', ')}`;
}

/** When a building pays, in words. */
const BUILDING_DEEDS = Object.freeze({
  herbGarden: 'each time you return after gathering herbs',
  stoneYard: 'each time you return after winning a fight',
  scribeDesk: 'each time you return after exploring a site',
});

/** "+4 stone and +3 wood": what a building gives at `level`. */
export const yieldText = (def, level) => Object.entries(def.yields[level - 1]).map(([id, n]) => `+${n} ${id === 'insight' ? 'insight' : itemNoun(id, n)}`).join(' and ');

/** What a project gives, in words: "Tool: Raft · Cross deep water." / "Travel stirs the land 15% less". */
export function projectGives(def, level = 1) {
  if (def.building) return `${yieldText(def, level)} ${BUILDING_DEEDS[def.id]}`;
  if (def.tool) return `Tool: ${TOOLS[def.tool].name} · ${TOOLS[def.tool].about}`;
  if (def.effect === 'ward') return `Travel stirs the land ${RESEARCH.wardPerLevel * level}% less`;
  if (def.effect === 'relicSlots') return `${RELIC_SLOTS + level} relic slots`;
  if (def.effect === 'stillSite') return `Opening a site stirs the land ${RESEARCH.stillPerLevel * level} less`;
  return '';
}

/** What each tool opens up in play, said first on its row (its `about` is how it is made). */
const TOOL_PLAY = Object.freeze({
  rope: 'Climb cliffs, shafts and towers: new options at sites.',
  lantern: 'Fight in the dark with your full hand, and light dark places.',
  mask: 'Enemies notice you from 1 hex closer, and Mirefog does you no harm.',
  raft: 'Cross deep water.',
  picks: 'Cross mountains.',
});

/** A project's headline: what it does for you in play, in one line. */
export function projectHeadline(def, level = 1) {
  if (def.tool) return TOOL_PLAY[def.tool] ?? TOOLS[def.tool].about;
  return `${projectGives(def, level)}.`;
}

/**
 * A project's requirements. For a prerequisite project the name alone
 * would give no indication of what to do when the player is short.
 */
export function needChips(needs) {
  return needs.map((n) => {
    const tone = n.have >= n.need ? 'gain' : 'loss';
    switch (n.kind) {
      case 'item': return costChip({ item: n.id }, itemNoun(n.id, n.need), n.need, n.have);
      case 'lore': return costChip({ glyph: 'learn' }, 'lore', n.need, n.have);
      case 'research': return { glyph: 'tool', text: `${n.have ? '' : 'Research '}${PROJECTS[n.id]?.name ?? n.id}`, tone };
      case 'knownRelics': return costChip({ glyph: 'relic' }, 'relics known', n.need, n.have);
      default: return { text: describeResearchNeed(n), tone };
    }
  });
}

/** "19 hexes north", by the atlas's compass, so the two agree. */
function bearing(from, to) {
  const n = hexDistance(from, to);
  return `${n} ${plural(n, 'hex', 'hexes')} ${bearingOf(from, to)}`;
}

/** What a project's missing sample needs said (researchView `sample`): where it is found, or where its bearing points. */
export function sampleHint(s) {
  const name = itemNoun(s.item, 1);
  const Name = name[0].toUpperCase() + name.slice(1);
  if (s.bearing) return s.bearing.found ? `${Name}: you have found the place, ${bearing(s.from, s.bearing.heart)} of here` : `${Name}: look inside the circle on your map, ${bearing(s.from, s.bearing.centre)} of here`;
  if (s.check.reason === 'known') return `${Name}: you know of a place, ${bearing(s.from, s.check.at)} of here`;
  // (A few worlds have no field of a kind on ground that can be walked to.)
  if (s.check.reason === 'none') return `${Name}: no place for it is within your reach, but sites you search sometimes hold one`;
  return `${Name}: found ${ANOMALIES[s.kind].where}`;
}

/** The button that takes a bearing on a missing sample's field: `{ text, price, short, label, disabled }`, or null when there is none to take. */
export function bearingButton(s) {
  const short = s.check.reason === 'tooCostly';
  if (!s.check.ok && !short) return null;
  return {
    text: 'Take a bearing', price: s.cost, short, disabled: !s.check.ok,
    label: `Take a bearing on a ${itemNoun(s.item, 1)} (${s.cost} insight): marks a search circle on your map${short ? ' — not enough insight' : ''}`,
  };
}

/** What taking a bearing did (systems/fieldBearings.js), or why it was refused. */
export function describeBearing(r, from) {
  if (r.ok) {
    return r.event.found ? `The bearing points to a place you have already seen, ${bearing(from, r.event.at)} of here (${r.event.cost} insight)`
      : `A search circle is on your map, ${bearing(from, r.event.at)} of here (${r.event.cost} insight)`;
  }
  if (r.reason === 'tooCostly') return `Needs ${r.cost} insight`;
  return r.reason === 'held' ? 'Your last bearing is still on the map' : 'There is no bearing to take now';
}

/** The sanctuary's lines for open bearings, beside its open leads. */
export const bearingLines = (open, sanctuary) => open.map((b) => ({
  title: `${ANOMALIES[b.kind].name} field`,
  text: b.found ? `You have found it, ${bearing(sanctuary, b.heart)}.` : `Found ${ANOMALIES[b.kind].where}. The search circle is ${bearing(sanctuary, b.centre)}.`,
}));

/**
 * One row of the Workshop (systems/research.js researchView projects):
 * `{ name, about, headline, chips, detail, note, button, label, done }`
 * (`headline`: what it does in play; `chips`: its costs against what you have).
 */
export function projectRow(p) {
  const multi = p.max > 1;
  const done = p.level >= p.max;
  const name = multi ? `${p.def.name} · ${done ? 'done' : `level ${p.level + 1} of ${p.max}`}` : `${p.def.name}${done ? ' · done' : ''}`;
  const gives = projectGives(p.def, done ? p.level : p.level + 1);
  const verb = p.def.building ? (p.level ? 'Improve' : 'Build') : 'Research';
  const detail = done ? gives : `${gives} · ${p.needs.map(describeResearchNeed).join(' · ')}`;
  let note = '';
  if (!p.check.ok) {
    if (p.check.reason === 'missing') note = missingNote(p.check.missing);
    else if (p.check.reason === 'onExpedition') note = 'at the sanctuary';
  }
  return {
    name, about: p.def.about, detail, note, done,
    // A few words for its button in the clearing: what it gives now, or would give, and what can be done.
    caption: p.def.building ? { gives: yieldText(p.def, Math.max(1, p.level)), can: p.check.ok ? verb : '' } : null,
    // What a building already standing gives now, beside what the next level will.
    gain: p.def.building && p.level && !done ? `Now ${yieldText(p.def, p.level)}` : '',
    headline: projectHeadline(p.def, done ? p.level : p.level + 1),
    // Where to look for a sample it lacks, and the bearing to be had on one.
    hint: p.sample ? sampleHint(p.sample) : '', bearing: p.sample ? bearingButton(p.sample) : null,
    chips: done ? [] : needChips(p.needs),
    button: done ? (p.def.building ? 'Built' : 'Done') : verb,
    label: done ? `${p.def.name}: ${p.def.building ? 'built' : 'researched'}` : `${verb} ${p.def.name}${multi ? ` level ${p.level + 1}` : ''}${note ? `: ${note}` : ''}`,
  };
}

/** One study row (researchView studies): `{ name, about, button, label }`. */
export function studyRow(s) {
  if (s.target.relic) {
    const name = relicDef(s.target.relic)?.name ?? s.target.relic;
    return { name: `Study the ${name}`, about: 'Learn its catch for good. You keep the relic.', button: 'Study', label: `Study the ${name}: learn its catch` };
  }
  const kind = sampleKindOf(s.target.sample);
  const name = ANOMALIES[kind]?.name ?? kind;
  return {
    name: `Study the ${itemNoun(s.target.sample, 1)}`,
    about: `Uses the sample. You learn how ${name.toLowerCase()} works: its fields show on the map and routes go round them.`,
    button: 'Study', label: `Study the ${itemNoun(s.target.sample, 1)}: learn ${name}`,
  };
}

/** "Tools: Climbing rope, Raft", or "No tools yet". */
export function describeTools(tools) {
  return tools.length ? `Tools: ${tools.map((t) => toolDef(t)?.name ?? t).join(', ')}` : 'No tools yet';
}

/** What a Workshop action did (researched / studied events). */
export function describeResearchEvent(e) {
  if (e.type === 'researched') {
    const def = PROJECTS[e.project];
    const spent = Object.entries(e.spent ?? {}).map(([id, n]) => `${n} ${itemNoun(id, n)}`).join(', ');
    const from = spent ? ` from ${spent}` : '';
    if (def.building) return `${def.name} ${e.level > 1 ? 'improved' : 'built'}${from}. ${projectGives(def, e.level)}.`;
    if (def.tool) return `You make the ${TOOLS[def.tool].name.toLowerCase()}${from} · it is yours for good: ${TOOLS[def.tool].about.toLowerCase()}`;
    const lvl = e.levels > 1 ? ` (level ${e.level})` : '';
    return `You finish the ${def.name.toLowerCase()}${lvl}${from} · ${projectGives(def, e.level).toLowerCase()} from your next expedition`;
  }
  if (e.type === 'studied' && e.relic) return `You study the ${relicDef(e.relic)?.name ?? e.relic} until you know its catch`;
  if (e.type === 'studied' && e.sample) return `You study the ${itemNoun(e.sample, 1)} · you understand the ${(ANOMALIES[e.kind]?.name ?? e.kind).toLowerCase()} now`;
  return '';
}

/** Why the Workshop refused. */
export function describeResearchRefused(v) {
  switch (v.reason) {
    case 'missing': return `Not yet: you ${missingNote(v.missing)}`;
    case 'done': return 'That is already done';
    case 'onExpedition': return 'Research is done at the sanctuary, between expeditions';
    case 'notCarried': return 'You are not carrying that';
    case 'known': return 'You already know that';
    default: return `Cannot do that (${v.reason})`;
  }
}
