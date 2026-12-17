import { TRACKS } from './tracks.js';

export const LAND_THEMES = Object.freeze({
  greenwood: 'Under the Boughs',
  emberwood: 'Cinders in the Crown',
  drownmoor: 'Bells Below Water',
  barrowdowns: 'The Unquiet Cairns',
  ashlands: 'A Sky of Embers',
  palereach: 'White Horizon',
  gloamwood: 'Where Shadows Root',
});

// Only these two original recordings need a trim. The other masters
// already play at the -17 LUFS target in the menu and on the map.
const LUFS = { 'Awakening of the Deep': -12.63, 'Deep Terror 1': -14.01 };

export function recordings(urlOf) {
  const track = (name, data = {}) => ({
    ...data, url: urlOf(name), gain: Math.min(1, (data.gain ?? 1) * 10 ** ((-17 - (LUFS[name] ?? -17)) / 20)),
  });
  const scored = ({ file, ...data }) => track(file.slice(0, -4), data);
  return {
    calm: [track('Abandoned Camps'), track('The Unresolved Fifth'), { ...scored(TRACKS.setOut), first: true }],
    lands: Object.fromEntries(Object.entries(LAND_THEMES).map(([id, name]) => [id, track(name)])),
    high: ['The World Stirs', 'The World Stirs More', 'The Tide Ascends', 'Riven Earth'].map((name) => track(name)),
    fallback: track('The Wrong Victory'),
    home: track('A Fire Kept'),
    title: track('Awakening of the Deep'),
    hound: track('Deep Terror 1'),
    battle: Object.fromEntries(['fight', 'keeper', 'boss1', 'boss2', 'boss3'].map((key) => [key, scored(TRACKS[key])])),
    wayDown: scored(TRACKS.wayDown),
  };
}
