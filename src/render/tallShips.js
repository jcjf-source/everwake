import { sculpture } from './seaSculpture.js';
import { layKeel, gallery, ordnance } from './shipHulls.js';
import { rig } from './shipRig.js';
import { dressHull } from './shipFittings.js';

/** A vessel in the yard is the same vessel seen in battle. There is a
 * shorter construction for distant sightings on the sailing map. */
export function tallShip(plan,fine=true) {
  const g=sculpture(fine);
  const lights=[];
  const mark=(point,radius)=>{
    if(fine && point[2]>=0) lights.push([...point,radius,plan.lantern]);
  };
  const at=layKeel(g,plan);
  const height=gallery(g,plan,at);
  ordnance(g,plan,at);
  rig(g,plan,at);
  dressHull(g,plan,at,height,mark);
  lights.sort((a,b)=>b[3]-a[3]);
  const hull=g.finish();
  hull.userData.lights=lights;
  return hull;
}
