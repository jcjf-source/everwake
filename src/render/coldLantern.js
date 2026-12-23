/** Keep the same hood, staff and lantern as the wanderer who made it.
 * Only change the panes of glass. The underlying GLB is shared with the
 * player, including the buffer that makes the player's lantern glow. */
import { buildModel } from './figureModels.js';

const cloaks=['ochre','russet','slate','oxblood','moss','dusk'];
export const guestKey=sea=>'pier:wanderer'+sea;
export function guestModel(sea) {
  const g=buildModel('player:'+cloaks[sea]+':amber');
  g.morphAttributes={};
  g.userData={};
  g.deleteAttribute('aSoft');
  const {color,aGlow}=g.attributes;
  const glass=color.clone();
  const cold=aGlow.clone();
  for(let i=0;i<aGlow.count;i++) if(aGlow.getX(i)>0) {
    glass.setXYZ(i,.13,.205,.245);
    cold.setX(i,0);
  }
  g.setAttribute('color',glass);
  g.setAttribute('aGlow',cold);
  g.computeBoundingBox();
  return g;
}
