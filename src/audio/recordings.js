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

// Integrated LUFS of the decoded masters. The land and late Wake pieces are
// mastered at -17 in tools/music/lands.py. Never amplify an asset at playback.
const LUFS = {
  'Awakening of the Deep': -12.63, 'Abandoned Camps': -13.76, 'The Unresolved Fifth': -14.75,
  'The World Stirs': -15.33, 'The World Stirs More': -15.23, 'The Wrong Victory': -13.04,
  'Deep Terror 1': -14.01, 'Set Out': -14.75, 'Steel on the Hill': -14.47,
  'Keepers of the Seals': -14.15, 'The Stair-warden I': -15.15, 'The Stair-warden II': -14.35,
  'The Stair-warden III': -14.05, 'The Way Down': -16.13,
};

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
