import { TRACKS } from './tracks.js';

export const LAND_THEMES = Object.freeze({
  greenwood: 'march',
  emberwood: 'emberwood',
  drownmoor: 'drownmoor',
  barrowdowns: 'bell',
  ashlands: 'presence',
  palereach: 'divinity',
  gloamwood: 'title',
});

/** At sea in the Drowned Reach: the quay at Lantern Isle, then each sea in turn (audio/seaMusic.js). */
export const SEA_THEMES = Object.freeze({
  quay: 'lute',
  sea0: 'title',
  sea1: 'drownmoor',
  sea2: 'divinity',
  sea3: 'presence',
  sea4: 'emberwood',
  sea5: 'bell',
});

export function recordings(urlOf) {
  const track = (key, data) => ({ url: urlOf(TRACKS[key].name), gain: TRACKS[key].gain, ...data });
  return {
    calm: [track('bard', { first: true }), track('march'), track('lute')],
    lands: Object.fromEntries(Object.entries(LAND_THEMES).map(([id, key]) => [id, track(key)])),
    seas: Object.fromEntries(Object.entries(SEA_THEMES).map(([id, key]) => [id, track(key)])),
    high: ['bard', 'march', 'bell', 'presence'].map((key) => track(key)),
    fallback: track('divinity'),
    home: track('lute'),
    // The opening screen comes in on the first swell at the original −17 LUFS.
    // Gloamwood and music previews share the file but use the full, quieter track.
    title: track('title', { menu: { start: 3.5, fade: 0.35, gain: 10 ** ((-17 - TRACKS.title.lufs) / 20) } }),
    hound: track('hound'),
    // These are full songs. Enter at a musical change for combat, and let
    // the listening menu play the whole piece from the beginning.
    battle: {
      fight: track('anvil', { entry: 41 }),
      keeper: track('presence', { entry: 91 }),
      boss1: track('divinity', { entry: 33 }),
      boss2: track('anvil', { entry: 83 }),
      boss3: track('hound', { entry: 149 }),
    },
    wayDown: track('bell'),
    // Heard once, over the views of a broken chain and the first morning (`playOnce`).
    once: { chain: track('bell'), dawn: track('title') },
  };
}
