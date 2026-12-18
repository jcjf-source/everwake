/**
 * Small finds on the map. A walk can replace the readout on its very next
 * step, and the first step into a chamber can open a scene over the map.
 * Keep the gains together until there's been time to read them.
 */
import { itemDef } from '../data/items.js';
import { chipNode } from './glyphs.js';
import { itemIcon } from './iconArt.js';

/** Use the gains the turn reported, including any Wake bonus already in the amount. */
export function pickupsOf(events) {
  const rows = [];
  const add = (kind, id, amount) => {
    if (amount > 0) rows.push({ kind, id, amount });
  };
  for (const e of events) {
    switch (e.type) {
      case 'insightEarned': add('earned', 'insight', e.insight); break;
      case 'remainsRecovered': add('recovered', 'insight', e.insight); break;
      // Catching your breath in place of spoils goes straight to the balance.
      // Quests and lords announce their own awards on the quest title and trophy.
      case 'rewardPicked':
        for (const a of e.applied ?? []) if (a.kind === 'skipSpoils') add('banked', 'insight', a.insight);
        break;
      case 'nookFound':
        for (const [id, n] of Object.entries(e.found ?? {})) add('taken', id, n);
        break;
      case 'packFull':
        if (events.some((x) => x.type === 'nookFound')) {
          for (const [id, n] of Object.entries(e.left)) add('left', id, n);
        }
        break;
    }
  }
  return rows;
}

function pickupChip({ kind, id, amount }) {
  if (id === 'insight') {
    const suffix = kind === 'earned' ? '' : ` ${kind}`;
    return chipNode({ glyph: 'insight', text: `+${amount} Insight${suffix}`, tone: 'insight' });
  }
  const item = itemDef(id);
  const name = (amount > 1 && item?.plural) || item?.name || id;
  const left = kind === 'left';
  const text = left ? `Pack full · ${amount} ${name} left behind` : `+${amount} ${name}`;
  return chipNode({ icon: itemIcon(id), text, tone: left ? 'loss' : 'gain' });
}

/** Show one chip per kind of gain, even on a walk past several finds. */
export function createPickups(el, { isBlocked, onSound }) {
  const rows = new Map();
  let changed = false;
  let insight = false;
  let timer = null;
  function clear() {
    clearTimeout(timer);
    timer = null;
    rows.clear();
    changed = insight = false;
    el.replaceChildren();
  }
  return {
    queue(events) {
      for (const row of pickupsOf(events)) {
        const key = `${row.kind}:${row.id}`;
        row.amount += rows.get(key)?.amount ?? 0;
        rows.set(key, row);
        changed = true;
        if (row.id === 'insight') insight = true;
      }
    },
    flush() {
      if (!rows.size) return;
      if (isBlocked()) {
        // A scene can open one step after a find. Give it its reading time back.
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
          el.replaceChildren();
        }
        return;
      }
      if (!changed && timer !== null) return;
      el.replaceChildren(...Array.from(rows.values(), pickupChip));
      // Let a footstep or the two notes of a discovery lead into the chime.
      if (insight) onSound('insight', 260);
      changed = insight = false;
      clearTimeout(timer);
      timer = setTimeout(clear, 2800);
    },
    clear,
  };
}
