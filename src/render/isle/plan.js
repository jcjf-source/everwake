/** Where everything stands on Lantern Isle: plain numbers for the modeller
 * (tools/harbour), the camera, the light and the water. Metres, +y up and
 * +z towards the viewer. `at` is a foot, `yaw` a heading in radians and `s`
 * a scale. The model is assets/harbour/isle.glb.gz and its meshes are:
 *
 * - `island`, `hearth`, `wanderer`, `look:cloak`, `gear:*`: always there, the
 *   gear as the Cairn shows it.
 * - `<state>:<building>`: `states[level]` of each of `buildings`, one at a time.
 * - `lamp:beacon`: the great lamp. It adds to `whole:beacon`, which stays.
 * - `lanterns`: the keepers' lanterns, there in every state. Their glass is
 *   dark when the mesh's own `lightUp` is 0 and takes its `accent` at 1.
 */
export const buildings=['refuge','forge','beacon','chart','yard'];
/** Level 0, 1 and 2 of a building, as the save counts them. */
export const states=['ruin','mended','whole'];

/** `look` is what the camera centres on, from the foot of the place (the yard
 * from its far side, clear of the sails of the ship at the pier). `span`
 * is the width in metres to show and `tall` the least height. `view` is the
 * camera's yaw and tilt. */
const place=(at,yaw,s,look,span,view,tall=4.94)=>({at,yaw,s,look,span,view,tall});
export const sites={
  beacon:place([.18,2.25,-2.95],.18,.96,[0,2.72,0],8.15,[.202,.258],7.5),
  chart:place([-4.03,1.63,-1.76],.42,.98,[0,1.34,0],6.85,[.442,.391]),
  forge:place([4.25,1.62,-1.75],-.5,.98,[0,1.23,.18],6.95,[-.478,.322]),
  refuge:place([-4.48,.78,1.53],.44,.95,[.12,1,.38],6.65,[.462,.322]),
  yard:place([4.55,.78,1.84],-.48,1.02,[.3,1.2,.1],6.9,[.16,.36]),
  boat:place([1.35,.015,5.84],.16,1.5,[0,1,0],6.86,[0,.277]),
  fire:place([-.42,.78,1.25],0,1,[0,.68,0],4.69,[-.076,.484],3.031),
};
export const hearth=sites.fire;

/** The whole island: what the camera centres on, its tilt at yaw 0, and the
 * least width and height to show. */
export const eye=[0,2.12,0], tilt=.455, width=18.55, height=13.34;

/** Each tier of the island as an ellipse: x, z, top, and its two radii. */
export const rocks=[[0,0,.76,7.18,4.12],[0,-2.21,1.61,6.06,2.69],[.1,-3.13,2.23,2.24,1.77]];
/** The cleats on the quay that hold the ship's two lines. */
export const ties=[[-.712,.765,4.54],[3.13,.765,4.46]];
/** The foot of the flagpole, and how high the pole is. */
export const banner=[-2.03,1.64,-1,2.2];
/** The lamp post on the quay. */
export const jetty=[-2.14,.77,4.78];
/** The middle of each keepers' lantern, up the two sides of the great stair. */
export const lanterns=[[7,1.67],[4,2.12],[1,2.56]].flatMap(([step,y])=>
  [-.86,1.16].map(x=>[x,y,-1.64+.226*(step+.5)]));
/** The one lantern a mended building burns, from its foot: a light for
 * whoever works there next. Everything else in it is dark. */
export const lamps={refuge:[-.333,1.003,1.172],forge:[-.62,1.3,.12],beacon:[-.48,.943,1.265],
  chart:[-.48,.943,1.256],yard:[1.365,1.952,-.37]};
/** The middle of the lighthouse's lens above its foot, before scale. */
export const lensHeight=4.03;

/** A point given from the foot of a place, in the island's own metres. */
export function offset({at:[x,y,z],yaw,s},dx,dy,dz) {
  return [x+s*(Math.cos(yaw)*dx+Math.sin(yaw)*dz),y+dy*s,z+s*(Math.cos(yaw)*dz-Math.sin(yaw)*dx)];
}
