/** The Shattered Coast palette, shared by the chart, Canvas and WebGL. */
// The hull at the quay takes the pier's place while alongside. The
// abandoned skiff is gone for good once the player takes command.
export function coastFeature(tile,boat) {
  const feature=tile?.feature;
  if (boat && (feature==='skiff' || (feature==='pier' && tile.q===boat.at.q && tile.r===boat.at.r))) return null;
  return feature;
}

export const COAST_GROUND = Object.freeze({
  sand: [211, 181, 122], grassland: [80, 141, 84], forest: [32, 100, 78],
  hills: [101, 139, 85], rocky: [134, 125, 106],
});

// The live surface blends these colours at vertices. The chart uses the
// colour in the middle of the hex, with the same steps down to the abyss.
const water = (level, near, far) => Object.freeze({
  level, near, far, colour: near.map((c, i) => Math.round(c + (far[i] - c) * level / 3)),
  ice: 0, mist: 0, litter: 0, glow: [0, 0, 0],
});
export const COAST_WATER = Object.freeze({
  tidal: water(0, [110, 220, 202], [28, 140, 156]),
  coastal: water(1, [41, 193, 188], [12, 105, 145]),
  reef: water(1, [98, 207, 190], [62, 132, 150]),
  kelp: water(1, [45, 150, 127], [15, 83, 100]),
  open: water(2, [26, 147, 174], [17, 77, 125]),
  deep: water(3, [29, 89, 135], [14, 46, 81]),
  abyss: water(3, [32, 48, 80], [12, 18, 38]),
});
