/**
 * News of gear: what a turn added to the gear carried and worn, so the map
 * can tell of it (main.js): its own sound and, for a rare piece or better, a
 * title over the map (ui/worldFx.js `gear`); a dot on the Pack button and a
 * "New" tag on the piece under Spare gear until the Pack has been looked at
 * (ui/inventoryPanel.js `isNew`).
 *
 * Compare carried and worn gear together so changing slots is silent.
 * Previously owned items returned from remains are not new finds.
 * Pure; unit tested.
 */
import { itemDef, rarityOf } from '../data/items.js';

/** The rarities a title over the map is for. */
export const GEAR_MOMENT_RARITIES = Object.freeze(['rare', 'epic', 'legendary']);
const ORDER = Object.freeze(['common', 'uncommon', 'rare', 'epic', 'legendary']);

/** How many of each piece of gear `inventory` holds, carried and worn: `{ id: count }`. */
export function gearCounts(inventory) {
  const out = {};
  for (const [id, n] of Object.entries(inventory?.items ?? {})) if (n > 0 && rarityOf(id)) out[id] = (out[id] ?? 0) + n;
  for (const id of Object.values(inventory?.equipped ?? {})) if (id && rarityOf(id)) out[id] = (out[id] ?? 0) + 1;
  return out;
}

/**
 * The gear gained between two `gearCounts`, rarest first:
 * `[{ id, name, rarity, count }]` (`count`: how many more of it).
 */
export function gearGained(before, after, events = []) {
  const baseline = { ...before };
  for (const e of events) {
    if (e.type !== 'remainsRecovered') continue;
    // items already includes anything automatically put back on.
    for (const [id, n] of Object.entries(e.items ?? {})) baseline[id] = (baseline[id] ?? 0) + n;
  }
  return Object.keys(after)
    .filter((id) => after[id] > (baseline[id] ?? 0))
    .map((id) => ({ id, name: itemDef(id).name, rarity: rarityOf(id), count: after[id] - (baseline[id] ?? 0) }))
    .sort((a, b) => ORDER.indexOf(b.rarity) - ORDER.indexOf(a.rarity));
}
