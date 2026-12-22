/**
 * Words for leads, lore and remains (W12; systems/leads.js): the readout
 * of their events, the outcome lines, the context buttons, the journal
 * entries and the sanctuary's list of open leads.
 */
import { leadDef } from '../data/leads.js';
import { ANOMALIES } from '../data/anomalies.js';
import { loreDef, LORE } from '../data/lore.js';
import { relicDef } from '../data/relics.js';
import { describeBundle } from './itemText.js';
import { bearing } from './poiText.js';
import { bearingOf } from './bearings.js';
import { hexDistance } from '../world/hex.js';

const leadName = (id) => leadDef(id)?.name ?? 'a place';

/** Readout text for a lead, lore or remains event, or null if `e` isn't one. */
export function describeLeadEvent(e) {
  switch (e.type) {
    case 'loreFound': return `Lore ${e.number}: ${e.title}, noted in your journal`;
    case 'leadFound': return `A lead: ${leadName(e.lead).toLowerCase()}. Its search circle is on your map`;
    case 'leadRevealed': return `You have found it: ${leadName(e.lead).toLowerCase()}`;
    case 'leadTrail': {
      const dir = bearingOf(e.from, e.to);
      if (e.distance <= 2) return `Very close: fresh signs lie just to the ${dir}`;
      if (e.distance <= 4) return `Signs of the trail lead ${dir}`;
      return `Faint traces point ${dir}`;
    }
    case 'bearingFound': return `Your bearing was good: ${ANOMALIES[e.kind].name} ground, ${hexDistance(e.from, e.at)} hexes ${bearingOf(e.from, e.at)}`;
    case 'leadSearched': return `You search ${leadName(e.lead).toLowerCase()}`;
    case 'remainsRecovered': {
      const what = [describeBundle(e.items), ...e.relics.map((id) => relicDef(id)?.name ?? id)].filter(Boolean).join(', ');
      const insight = e.insight > 0 ? `. ${e.insight} insight comes back to you, safe now and banked when this expedition ends` : '';
      if (!what && !insight && !e.heart) return 'The sanctuary already replaced your starting kit. Nothing else came back.';
      return `You take back what you lost${what ? `: ${what}` : ''}${insight}${e.heart ? '. The Heart that fell with you is in your hand again, and the Hound knows it' : ''}`;
    }
    default: return null;
  }
}

/** What a `lead` or `lore` effect did (systems/sites.js `applied`), as an outcome line, or null. */
export function describeLeadApplied(a) {
  if (a.kind === 'lore') {
    const d = loreDef(a.lore);
    return a.already ? `${d.title}: you have read this before` : `Lore ${d.number}: ${d.title}`;
  }
  if (a.kind === 'lead') {
    if (a.already) return `${leadName(a.lead)}: a lead you already hold`;
    return a.placed ? `A lead: ${leadName(a.lead)} (marked on your map)` : `A lead, but it points nowhere you can go`;
  }
  return null;
}

/** The journal line for a lead, lore or remains entry, or null. */
export function leadJournalText(e) {
  switch (e.type) {
    case 'loreFound': return `Lore ${e.number}, ${e.title}: ${loreDef(e.lore)?.text ?? ''}`;
    case 'leadFound': return `A lead, from ${e.name}: ${leadDef(e.lead)?.clue ?? ''}`;
    case 'remainsRecovered': return `Took back the pack and relics left where you fell${e.insight > 0 ? `, and ${e.insight} insight` : ''}`;
    default: return null;
  }
}

/** The context button for searching a lead's site (`o`: systems/leads.js searchOptions). */
export function searchButton(o) {
  return { text: 'Search', where: leadName(o.lead), label: `Search ${leadName(o.lead).toLowerCase()} (a lead's site)` };
}

/** When several graves are within reach, distinguish them by direction. */
export function recoverButton({ at, from } = {}) {
  const direction = from && bearingOf(from, at);
  const where = from ? direction ?? 'here' : 'your remains';
  const place = direction ? `to the ${direction}` : 'here';
  return { text: 'Take back', where, label: `Take back the pack, relics and insight you lost ${place}. The insight is safe from then on` };
}

/** Why a search or a recovery was refused. */
export function describeLeadRefused(kind, reason) {
  const what = kind === 'recoverRemains' ? 'Take back' : 'Search';
  switch (reason) {
    case 'tooFar': return `${what} · step next to it first`;
    case 'notActive': return `${what} · set out first`;
    default: return `${what} · nothing there`;
  }
}

/**
 * The sanctuary's "Open leads" lines: `[{ title, text }]` for each open
 * lead (its clue, and where its circle lies from the sanctuary), then every
 * set of remains not yet taken back, newest first (`remains`:
 * systems/leads.js remainsOf).
 */
export function openLeadLines(leads, remains, sanctuary) {
  const lines = leads.filter((l) => !l.done).map((l) => ({
    title: leadDef(l.id).name,
    text: `${leadDef(l.id).clue} The search circle is ${bearing(sanctuary, l.centre)}${l.revealed ? '; you have found the spot' : ''}.`,
  }));
  const sets = [...(remains ?? [])].reverse();
  sets.forEach((r, i) => {
    const gear = Object.keys(r.items ?? {}).length || Object.keys(r.equipped ?? {}).length || r.relics?.length;
    const insight = r.insight > 0 ? `${r.insight} insight` : '';
    const held = gear ? `your pack and relics are still there${insight ? `, with ${insight}` : ''}` : insight ? `${insight} is still there` : 'nothing is left there';
    const where = i === 0 ? 'Where you last fell' : `Where you fell on expedition ${r.expedition}`;
    lines.push({ title: 'Your remains', text: `${where}, ${bearing(sanctuary, r.at)}: ${held}. They wait until you take them back.` });
  });
  return lines;
}

/** "Lore: 3 of 10 fragments" for the journal and the sanctuary. */
export const loreSummary = (lore) => `Lore: ${lore.length} of ${LORE.length} fragments`;
