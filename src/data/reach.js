/** The first region of the Drowned Reach. Coordinates are axial. */
import { TERRAIN } from './terrain.js';

export const SHATTERED_COAST = Object.freeze({
  name: 'The Shattered Coast',
  harbour: Object.freeze({ q: -66, r: 33 }),
  abyssRadius: 13,
  lighthouseSight: 4,
});

// Centres have room to shift within their part of the coast without
// joining two islands or cutting off the channels between them.
export const ISLANDS = Object.freeze([
  { id: 'harbour', name: 'Lantern Isle', q: -69, r: 33, extent: 10, major: true, line: 'A broken tower watches over the harbour.' },
  { id: 'crown', name: 'The Sunken Crown', q: -31, r: -11, extent: 13, major: true, line: 'Old walls follow the spine of the island.' },
  { id: 'gulls', name: 'Gull Rock', q: -46, r: 29, extent: 5, line: 'The reef breaks the swell before it reaches the sand.' },
  { id: 'pines', name: 'The Windbreak', q: -68, r: 8, extent: 6, line: 'The trees lean away from the open water.' },
  { id: 'steps', name: 'Salt Steps', q: -56, r: -15, extent: 5, line: 'The shore rises in shelves of weathered stone.' },
  { id: 'bell', name: 'Bell Shoal', q: -24, r: 24, extent: 5, line: 'The water darkens beyond the last headland.' },
  { id: 'tide', name: 'Lowtide', q: -49, r: 53, extent: 4, line: 'A thin strand of sand and palms.' },
].map(Object.freeze));

// Water keeps the existing shallow/deep geometry. Only the tidal fringe
// of the starting island is fordable. A land raft cannot cross the sea.
const water = (name, wade = false) => Object.freeze({ ...(wade ? TERRAIN.shallowWater : TERRAIN.deepWater), name });
export const SEA = Object.freeze({
  tidal: water('Tidal shallows', true),
  coastal: water('Coastal water'),
  reef: water('Coral reef'),
  kelp: water('Kelp forest'),
  open: water('Open ocean'),
  deep: water('Deep ocean'),
  abyss: water('The Black Abyss'),
});

export const COAST_SIGHTS = Object.freeze({
  lighthouse: { name: 'Ruined lighthouse', line: 'The lantern is dark. From the broken gallery you can see farther out to sea.' },
  skiff: { name: 'Damaged skiff', line: 'The sail hangs in strips. The boat needs repairs before it can put to sea.' },
  cottages: { name: 'Abandoned cottages', line: 'Nets dry on the empty quay. Every door stands open.' },
  arch: { name: 'Sea arch', line: 'A stair of pale stone ends in the surf.' },
});
