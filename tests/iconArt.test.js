/**
 * Drawn icons (ui/iconArt.js): every gathering spot, item and relic has one, every one is whole SVG,
 * and the Gather buttons and pick tiles name theirs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { ICONS, iconImage, heartImage, itemIcon, nodeIcon, relicIcon, bundleIcon, iconSvg, roomIcon, ROOM_ICON_IDS } from '../src/ui/iconArt.js';
import { HEARTS } from '../src/data/anomalies.js';
import { EVENTS } from '../src/data/events.js';
import { POI_TYPES } from '../src/data/pois.js';
import { NODE_KINDS } from '../src/data/resources.js';
import { ITEM_IDS, gearKey } from '../src/data/items.js';
import { RELIC_IDS } from '../src/data/relics.js';
import * as eventText from '../src/ui/eventText.js';

const whole = (svg, name) => {
  assert.ok(typeof svg === 'string' && svg.length > 40, name);
  assert.ok(!/NaN|undefined|Infinity/.test(svg), `${name}: a number failed`);
  assert.equal((svg.match(/<g[\s>]/g) ?? []).length, (svg.match(/<\/g>/g) ?? []).length, `${name}: groups balance`);
};

test('every icon is whole SVG', () => {
  for (const [name, draw] of Object.entries(ICONS)) whole(draw(), name);
  assert.match(iconSvg('<circle/>'), /^<svg class="icon-art" viewBox="0 0 100 100" aria-hidden="true"><circle\/><\/svg>$/);
});

test('every gathering spot, every item and every relic has its own picture', () => {
  for (const id of Object.keys(NODE_KINDS)) assert.ok(nodeIcon(id), `node ${id}`);
  for (const id of ITEM_IDS) assert.ok(itemIcon(id), `item ${id}`);
  for (const id of RELIC_IDS) assert.ok(ICONS[id], `relic ${id}`);
  // A piece built from parts shows its base; an unknown relic, a plain seal.
  assert.equal(itemIcon(gearKey('spear', ['keen'])), ICONS.spear());
  assert.equal(relicIcon('noSuchRelic'), ICONS.wardensSeal());
  assert.equal(itemIcon('noSuchItem'), null);
  // A bundle: its one thing, or two overlapping.
  assert.equal(bundleIcon({ healingPotion: 1 }), ICONS.healingPotion());
  whole(bundleIcon({ healingPotion: 1, herbs: 2 }), 'two');
  assert.equal(bundleIcon({}), null);
});

test('pick tiles that are not cards carry their picture: supplies, the rarest piece of gear, the relic, the way on', () => {
  const ctx = { known: () => false, charges: () => 1, honed: () => false, mastered: () => false };
  assert.equal(eventText.choiceFace({ items: { herbs: 2 } }, ctx).icon, ICONS.herbs());
  const rare = gearKey('hatchet', [{ id: 'keen', level: 2 }, 'serrated']);
  assert.equal(eventText.choiceFace({ items: { shortSword: 1, [rare]: 1 } }, ctx).icon, ICONS.hatchet(), 'the rarest piece');
  assert.equal(eventText.choiceFace({ relic: 'glassMoth' }, ctx).icon, ICONS.glassMoth());
  assert.equal(eventText.choiceFace({ room: 'ruinsDryWell' }, ctx).icon, roomIcon('ruinsDryWell'));
  assert.notEqual(roomIcon('ruinsDryWell'), ICONS.room(), 'a room has its own picture');
  assert.equal(eventText.choiceFace({ room: 'noSuchRoom' }, ctx).icon, ICONS.room(), 'else the plain way on');
  assert.equal(eventText.choiceFace({ card: 'fireFlask' }, ctx).icon, undefined, 'a card shows its face instead');
});

test('every room the way on can lead to has its own picture, matching its line', () => {
  const roomSites = Object.values(POI_TYPES).filter((p) => p.rooms).map((p) => p.id);
  const rooms = EVENTS.list.filter((d) => !d.followUp && !d.manual && !d.unique && !d.puzzle && d.sites.some((s) => roomSites.includes(s)));
  assert.ok(rooms.length > 10);
  for (const d of rooms) assert.ok(ROOM_ICON_IDS.includes(d.id), `${d.id} (${d.hint})`);
  for (const id of ROOM_ICON_IDS) {
    assert.ok(EVENTS.byId[id], `${id} is a real event`);
    const svg = roomIcon(id);
    assert.ok(!/NaN|undefined|Infinity/.test(svg), id);
    assert.ok(!/url\(#(?!ca-)/.test(svg), `${id}: only the shared gradients`);
  }
});

test('every anomaly Heart and non-atlas research project has painted icon art on disk', () => {
  for (const kind of Object.keys(HEARTS)) {
    const url = heartImage(kind);
    assert.ok(url && existsSync(new URL(url)), `heart ${kind}`);
  }
  for (const id of ['wardCharm', 'relicCase', 'stillFlask']) {
    const url = iconImage(id);
    assert.ok(url && existsSync(new URL(url)), `project ${id}`);
  }
});
