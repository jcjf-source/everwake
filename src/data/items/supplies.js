/**
 * Materials, consumables and anomaly samples: what is gathered, eaten, drunk and carried home.
 * Data only: the fields are described in data/items.js, which joins these lists, freezes and checks them.
 */
export const SUPPLIES = [
  { id: 'wood', name: 'Wood', kind: 'material', about: 'Deadfall and branches.' },
  { id: 'stone', name: 'Stone', kind: 'material', about: 'Loose, workable stone.' },
  { id: 'herbs', name: 'Herbs', kind: 'material', about: 'Bitter leaves. Worked at the sanctuary into salves and bandages.' },
  { id: 'food', name: 'Food', kind: 'consumable', verb: 'Eat', heal: 3, carry: 6, fieldOnly: true, about: 'Berries, fish or game, found on the way. Eaten on the road, not in a fight.' },
  { id: 'rations', name: 'Rations', kind: 'consumable', verb: 'Eat', heal: 4, carry: 4, fieldOnly: true, about: 'Dried food packed at the sanctuary. Eaten on the road, not in a fight.' },
  { id: 'healingPotion', name: 'Healing potion', plural: 'Healing potions', kind: 'consumable', verb: 'Drink', heal: 12, carry: 3, about: 'A small flask of restorative tincture. The one thing that heals in a fight.' },
  // W13: anomaly samples, research inputs (data/research.js SAMPLES).
  { id: 'stillwaterSample', name: 'Stillwater sample', plural: 'Stillwater samples', kind: 'sample', about: 'A sealed flask of water that never ripples.' },
  { id: 'driftSample', name: 'Drift sample', plural: 'Drift samples', kind: 'sample', about: 'A twist of air that keeps turning in its jar.' },
  { id: 'hollowLightSample', name: 'Hollow light sample', plural: 'Hollow light samples', kind: 'sample', about: 'A stone that glows with a light of its own.' },
  { id: 'mirefogSample', name: 'Mirefog sample', plural: 'Mirefog samples', kind: 'sample', about: 'A stoppered vial of fog. Don’t breathe it.' },
];
