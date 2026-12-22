/** The view back out to sea from a landing. The far painting can be
 * uploaded once for a whole fight. The fighters and the tide gate share
 * the battle camera, its lighting and the movement of each attack. */
import { paintedSea, seaSkyline, skylineLayout } from './seaSkyline.js';
import { regionOf } from '../data/archipelago.js';
import { LIVERIES } from './shoreRegalia.js';

const colour=rgb=>'#'+rgb.toString(16).padStart(6,'0');

function horizon(w,h,sea,chains,released,giant) {
  const c=document.createElement('canvas');
  const scale=Math.min(1.5,1920/w,1600/h);
  c.width=Math.round(w*scale);
  c.height=Math.round(h*scale);
  const ctx=c.getContext('2d');
  ctx.scale(scale,scale);
  const phone=w<=630 && h>w;
  const y=giant?Math.max(76,h*(phone?.24:.394)):h*(phone?.33:.39);
  const depth=Math.min(y*2.86,w*1.06);
  const clock=sea*1.19+chains*.37;
  ctx.fillStyle='#150e1a';
  ctx.fillRect(0,0,w,h);
  if(giant) {
    ctx.translate(w,0);
    ctx.scale(-1,1);
  }
  paintedSea(ctx,w,depth,y/depth,clock,false,released);
  const layout=skylineLayout(w,y,.35);
  seaSkyline(ctx,w,y,clock,.69,layout,chains,released);
  const mist=ctx.createLinearGradient(0,0,0,y*1.55);
  mist.addColorStop(0,'#0d07188b');
  mist.addColorStop(.62,colour(LIVERIES[sea][1])+'30');
  mist.addColorStop(.99,'#ee54401c');
  mist.addColorStop(1,'#6110281c');
  ctx.fillStyle=mist;
  ctx.fillRect(0,0,w,h);
  return c;
}

function causewayBack(sea,view,y) {
  const {at,angle}=view.giant;
  const figures=[];
  const ca=Math.cos(angle),sa=Math.sin(angle);
  const add=(key,x,z,scale,extra={})=>figures.push({
    key,x:at.x+ca*x+sa*z,z:at.y-sa*x+ca*z,y:y-.07,turn:angle,scale,
    ghost:false,lit:1,bright:1,veil:0,...extra,
  });
  const tint=[.63,.46,.52];
  const color=LIVERIES[sea][3];
  const shift=(view.width>630?1.1:.73);
  for(const side of [-1,1]) {
    const x=side*(view.width<630?2.32:4.1)-shift;
    add('ruinsAshlarPillar',x,-3.3,1.23,{tint,sy:side<0?1.1:1.7});
    add('ruinsAshlarPillar',x+side*1.64,-4.2,1.54,{tint,sy:1.74});
    add('ruinBrazier',x,-1.47,1.17,{light:{color,power:2.8,y:1.12,reach:4.7}});
  }
  return {figures,clearings:[]};
}

let cache;
export function islandArena(s) {
  const sea=regionOf(s.shore),chains=s.chains,released=!!s.finished;
  if (cache?.sea===sea && cache.chains===chains && cache.released===released) return cache;
  let sky,key;
  cache={sea,chains,released,
    horizon(w,h,giant) {
      const next=w+':'+h+':'+!!giant;
      if (next!==key) {
        sky=horizon(w,h,sea,chains,released,!!giant);
        key=next;
      }
      return sky;
    },
    backdrop:(view,groundY)=>causewayBack(sea,view,groundY),
  };
  return cache;
}
