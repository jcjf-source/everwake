/** The Shattered Coast palette, shared by the chart, Canvas and WebGL. */
// The hull at the quay takes the pier's place while alongside. The
// abandoned skiff is gone for good once the player takes command.
export function coastFeature(tile,boat) {
  const feature=tile?.feature;
  if (feature==='palms' && shoreStyle(tile)?.barren) return null;
  if (boat && (feature==='skiff' || (feature==='pier' && tile.q===boat.at.q && tile.r===boat.at.r))) return null;
  return feature;
}

export const COAST_GROUND = Object.freeze({
  sand: [189, 148, 115], grassland: [103, 117, 97], forest: [43, 71, 70],
  hills: [119, 112, 104], rocky: [92, 83, 91],
});

/** Shore the sea has stripped to the stone (crags.js): what sand there is lies between. */
export const cragColour=c=>c.map((v,i)=>v*.42+COAST_GROUND.rocky[i]*.62);

// Styles for additional campaign islands are supplied only with that
// map. The colour of explored ground is shared by all three renderers.
const styles=new Map();
export function shoreColours(ids,style) {
  for (const id of ids) styles.set(id,style);
}
export const shoreStyle=tile=>tile?.island?styles.get(tile.island):null;
export const shoreColour=tile=>(shoreStyle(tile)?.ground??COAST_GROUND)[tile.terrain];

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
