/** The same figure can stand on the tactical map or in the surf. Centre
 * its feet in the naval light and allow room for antlers and polearms
 * even when a long, low creature turns broadside. */
import { buildModel } from './figureModels.js';
import { drawEnemies } from './enemyArt.js';

export function shorePortrait(type) {
  const geo=buildModel(type);
  // Imported figures share vertex data with the animation cache. Only
  // transform private copies, and fit the pose we actually draw here.
  geo.morphAttributes={};
  geo.setAttribute('position',geo.attributes.position.clone());
  geo.setAttribute('normal',geo.attributes.normal.clone());
  geo.computeBoundingBox();
  const {min,max}=geo.boundingBox;
  const size=Math.min(195/(max.y-min.y),315/Math.hypot(max.x-min.x,max.z-min.z));
  geo.translate(-(min.x+max.x)/2,-min.y,-(min.z+max.z)/2);
  geo.scale(size,size,size);
  return geo;
}

export function paintPortrait(ctx,type,x,y,size) {
  ctx.save();
  const view={size,originX:x,originY:y-size*.53};
  drawEnemies(ctx,view,[{type,position:{q:0,r:0}}],{bars:false});
  ctx.restore();
}
