/**
 * An open-air wonder in each country beyond the Greenwood. The first
 * answered there teaches its song, the second strengthens it. The names
 * below are also the keys for the music and the pictures.
 */
export const WILDSONGS = Object.freeze({
  emberwood: {
    wonder: 'The White Hind', song: 'Hartstride',
    sign: 'Hoofprints fill with gold before the hoof comes down.',
    invitation: 'Meet the hind twice on her round.',
    second: 'Two hinds run in opposite directions. Meet them twice where they cross.',
    answer: 'For a moment you have four feet, and none of them touch the ground.',
    steps: [10, 16],
  },
  drownmoor: {
    wonder: 'The Bell Below', song: 'Reedveil',
    sign: 'A chain goes down into the moss. The links are wet and warm.',
    invitation: 'Haul up the bell before the teeth close.',
    second: 'Raise both bells. Keep their chains within three links of each other.',
    answer: 'You hear the water close over the sound of your breathing.',
    steps: [8, 14],
  },
  barrowdowns: {
    wonder: 'The Last Peal', song: 'Graveguard',
    sign: 'Three bells. The wind is ringing a fourth.',
    invitation: 'Give the dead their tune back.',
    second: 'The wind has turned. Give the tune back in reverse.',
    answer: 'Someone falls into step beside you. You hear the creak of old mail.',
    battle: [{ startWard: 5, thorns: 2 }, { startWard: 8, thorns: 3 }],
  },
  ashlands: {
    wonder: 'A Fallen Star', song: 'Starfire',
    sign: 'Something is beating under the black glass.',
    invitation: 'Carry the spark across every pane without turning back.',
    second: 'Find the wandering spark. Cross every pane and bring it home to the star.',
    answer: 'The star comes apart. One spark stays under your tongue.',
    battle: [{ cardsMore: 1, energy: 1 }, { cardsMore: 1, energy: 1, draw: 1 }],
  },
  palereach: {
    wonder: 'The Second Tracks', song: 'Snowprint',
    sign: 'One trail enters the white. Two come out.',
    invitation: 'Stand on both snow seals at once.',
    second: 'Three seals. Two echoes. Bring all three of you together.',
    answer: 'For an instant the one behind you turns its face. You know it.',
    distance: [24, 40],
  },
  gloamwood: {
    wonder: 'The Night Garden', song: 'Nightbloom',
    sign: 'A drop of light passes from cap to cap under the earth.',
    invitation: 'Light the whole ring of caps.',
    second: 'The roots have crossed. Light all six under a different rule.',
    answer: 'Every root in the dark opens an eye. You see through them all.',
    radius: [9, 14], settle: [5, 9],
  },
});
export const SONG_COUNTRIES = Object.freeze(Object.keys(WILDSONGS));
export const WONDERS = Object.freeze({
  perCountry: { mid: 4, deep: 6 },
  hear: 8, spacing: 12,
  catches: 2, bite: 4, tollWake: 2, pairedLinks: 6, slack: 3, lag: 3,
});
