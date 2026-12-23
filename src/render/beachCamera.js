/** A landing is the one time we know every destination worth framing.
 * Fit their silhouettes and the ship into the open part of the screen.
 * Subsequent walks and gestures use the normal overworld camera. */
import { BASE_HEX_SIZE as B, clampCamera, cameraToView } from './camera.js';
import { hexEquals } from '../world/hex.js';
import { hexToScreen } from './gridView.js';
import { createTiltView, makeHeightAt, TILT_SQUASH } from './tiltView.js';
import { flagship } from '../data/archipelago.js';
import { port } from '../world/seaChart.js';

export function beachCamera(cam,game,{width:w,height:h},tilted,fit=true) {
  const {world,ship:s,player}=game;
  const sites=world.chart?.sites[s?.shore];
  if(!sites || !hexEquals(player.position,port(world,s.shore).landing.land)) return cam;
  const heightAt=tilted && makeHeightAt(world.has,world.tileAt,game.memory,0);
  const inland=world.chart.inland?.[s.shore];
  const focus=[{at:s.at,index:4},{at:player.position,index:5},...sites];
  if(inland) focus.push({at:inland.at,index:6});
  const angle=tilted?cam.angle??0:0;
  const ca=Math.cos(angle),sa=Math.sin(angle);
  const boxOf=c=>{
    const v=tilted?createTiltView(c,w,h,heightAt):cameraToView(c,w,h);
    const points=focus.map(({at,index})=>{
      const {x,y}=hexToScreen(v,at);
      const rise=tilted?[.85,1.48,1.48,flagship(s.shore)?4.5:3.1,1.55,1.7,2.9][index]:.6;
      return {x,y,top:y-v.size*rise};
    });
    return {left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),
      top:Math.min(...points.map(p=>p.top)),bottom:Math.max(...points.map(p=>p.y))};
  };
  const wide=w>h*1.13;
  const left=wide?Math.min(130,w*.18):38,right=w-(wide?Math.min(113,w*.15):48);
  const top=wide?Math.min(95,h*.14):102,bottom=h-Math.min(wide?224:218,h*.316);
  const gap=boxOf(cam);
  const zoom=fit?cam.zoom*Math.min(1,(right-left)/(gap.right-gap.left+1),(bottom-top)/(gap.bottom-gap.top+1)):cam.zoom;
  // Some large islands are wider than a phone at the normal lower limit.
  // Allow just enough extra room to keep the boat and stores in shot.
  let c=clampCamera({...cam,minZoom:Math.min(cam.minZoom,Math.max(.24,zoom)),zoom});
  for(let i=0;i<2;i++) {
    const box=boxOf(c);
    const a=(box.left+box.right-left-right)/2/c.zoom;
    const b=(box.top+box.bottom-top-bottom)/2/c.zoom/(tilted?cam.squash??TILT_SQUASH:1);
    c=clampCamera({...c,x:c.x+ca*a+sa*b,y:c.y-sa*a+ca*b});
  }
  return c;
}

export function createBeachCamera() {
  let berth,before,zoom,minimum;
  return (c,game,size,tilted)=>{
    const s=game.ship;
    if(!s?.shore || s.shore==='harbour') {
      const next=berth?clampCamera({...c,minZoom:minimum,zoom:zoom===c.zoom?before:c.zoom}):c;
      berth=null;
      return next;
    }
    const entering=berth!==s.shore;
    if(entering) {
      if (berth) c=clampCamera({...c,minZoom:minimum,zoom:zoom===c.zoom?before:c.zoom});
      before=c.zoom;
      minimum=c.minZoom;
      berth=s.shore;
    }
    const fit=beachCamera(c,game,size,tilted,entering);
    if(entering) zoom=fit.zoom;
    return fit;
  };
}
