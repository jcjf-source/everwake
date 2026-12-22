import { COMPANIES } from '../data/enemies/shoreTypes.js';
import { SEAS } from '../data/archipelago.js';
import { supplyModel } from './figureModels.js';
import { supplyEnemyArt } from './enemyArt.js';
import { shoreFigure } from './shoreSculpture.js';
import { LIVERIES } from './shoreRegalia.js';

const hex=rgb=>'#'+rgb.toString(16).padStart(6,'0');

// A small flat silhouette for the relief map and the Canvas battle.
export function shoreGlyph(ctx,c,s,sea,role) {
  const [dark,mid,metal,eye]=LIVERIES[sea].map(hex);
  const chief=role===2;
  const factor=s*(chief?.015:.011);
  const ink='#0a0713';
  ctx.save();
  ctx.translate(c.x,c.y+s*(chief?.55:.43));
  ctx.scale(factor,factor);
  ctx.lineJoin=ctx.lineCap='round';
  function poly(tone,...points) {
    ctx.beginPath();
    for (let i=0;i<points.length;i+=2) ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();
    ctx.fillStyle=tone;
    ctx.fill();
  }
  function disc(x,y,r,paint,line,width=2) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=paint;
    ctx.fill();
    ctx.lineWidth=width;
    ctx.strokeStyle=line;
    ctx.stroke();
  }
  if(chief) {
    for(let i=-4;i<=4;i++) {
      ctx.save();ctx.translate(0,-70);ctx.rotate(i*.43);
      poly(metal,-4,-21,0,-42,4,-21);
      ctx.restore();
    }
    disc(0,-70,29,ink,metal);
    disc(0,-70,25,ink,eye,1);
  }
  poly(ink,-14,-67,18,-63,34,-10,21,-16,18,0,-20,0,-14,-45);
  poly(mid,-22,-58,21,-59,15,-34,22,-3,0,-11,-18,-5,-13,-32);
  poly(dark,-3,-38,12,-58,9,-29,20,-5,-3,-18);
  poly(metal,-18,-62,-10,-81,7,-85,16,-57,0,-49);
  poly(ink,-17,-64,-13,-73,7,-70,2,-55);
  poly(eye,-17,-69,-7,-68,-15,-64);
  poly(metal,-6,-77,-12,-97,1,-86,13,-94,11,-75);
  poly(metal,-15,-39,11,-39,12,-34,-13,-33);
  disc(1,-50,6,dark,eye);
  poly(metal,-27,-7,-38,-72,-34,-70,-23,-8);
  if(!sea) {
    poly(metal,-41,-76,-32,-76,-24,-55,-48,-55);
    disc(-36,-53,3,eye,ink);
  } else if(sea===3 || sea===1) {
    poly(mid,-47,-59,-50,-75,-23,-78,-20,-64);
    poly(eye,-41,-60,-43,-74,-40,-74,-38,-61);
  } else {
    poly(eye,-44,-70,-37,-91,-29,-70,-37,-64);
  }
  poly(mid,-37,-49,-13,-59,-4,-48,-31,-40);
  disc(-31,-44,5,metal,ink);
  disc(13,-41,role===1?17:11,dark,metal,3);
  disc(13,-41,5,metal,eye);
  ctx.restore();
}

for (const row of COMPANIES) for(const d of row) {
  const {sea,role}=d.shore;
  const captain=role===2?'Captain · '+SEAS[sea].name:null;
  const top=captain?1.81:role===1?1.28:1.22;
  supplyModel(d.id,()=>shoreFigure(d,top));
  supplyEnemyArt(d.id,{captain,top,colour:hex(LIVERIES[sea][3]),
    draw:(c,at,size)=>shoreGlyph(c,at,size,sea,role)});
}
