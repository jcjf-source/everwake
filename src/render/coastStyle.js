/** The Shattered Coast palette, shared by the chart, Canvas and WebGL. */
// The hull at the quay takes the pier's place while alongside. The
// abandoned skiff is gone for good once the player takes command.
export function coastFeature(tile,boat) {
  const feature=tile?.feature;
  if (boat && (feature==='skiff' || (feature==='pier' && tile.q===boat.at.q && tile.r===boat.at.r))) return null;
  return feature;
}

export const COAST_GROUND = Object.freeze({
  sand: [189, 148, 115], grassland: [103, 117, 97], forest: [43, 71, 70],
  hills: [119, 112, 104], rocky: [92, 83, 91],
});

// The live surface blends these colours at vertices. The chart uses the
// colour in the middle of the hex, with the same steps down to the abyss.
const water = (level, near, far, mist=0, glow=[0,0,0]) => Object.freeze({
  level, near, far, colour: near.map((c, i) => Math.round(c + (far[i] - c) * level / 3)),
  ice: 0, mist, litter: 0, glow,
});
export const COAST_WATER = Object.freeze({
  tidal: water(0, [203, 132, 107], [130, 49, 64]),
  coastal: water(1, [153, 86, 86], [110, 34, 57]),
  reef: water(1, [219, 138, 98], [153, 58, 68], .08, [83, 21, 8]),
  kelp: water(1, [85, 113, 111], [33, 55, 75]),
  open: water(2, [143, 35, 55], [82, 25, 51], .038),
  deep: water(3, [84, 20, 45], [43, 22, 49], .053),
  abyss: water(3, [57, 18, 35], [12, 8, 24]),
});
