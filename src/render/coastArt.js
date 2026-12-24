/** Small hand-drawn silhouettes for flat maps and devices without WebGL. */
import { hexToScreen } from './gridView.js';
import { coastFeature } from './coastStyle.js';
import { hexCorners } from '../world/hex.js';

// Centred in a 40-unit hex. Each layer is a filled outline.
const wood = '#905335', sail = '#f8e3b7', slate = '#263e47', roof = '#b74a31', mint = '#65ad8c';
const quay = [[wood, 'M-17 -7H17V7H-17Z'], ['#dca35d', 'M-15 -6H-11V6H-15ZM-9 -6H-5V6H-9ZM-3 -6H1V6H-3ZM3 -6H7V6H3ZM9 -6H13V6H9Z']];
const layers = {
  quay, pier: quay,
  skiff: [
    [wood, 'M-16 5H16L10 13H-10Z'], [slate, 'M-3 -16H-1V6H-3Z'],
    [sail, 'M-4 -12L-14 3H-4ZM1 -14Q11 -6 12 3L6 1 1 4Z'], [roof, 'M-2 -16L8 -14 -2 -11Z'],
  ],
  lighthouse: [
    [slate, 'M-12 14L-5 7H8L13 14Z'], [sail, 'M-4 -7H4L8 11H-8Z'],
    [roof, 'M-5 -3H5L6 2H-6ZM-7 -12L-2 -18 6 -14Z'],
    [slate, 'M-6 -12H5V-7H7V-5H-7V-7H-6ZM-2 11V7Q0 4 2 7V11Z'],
  ],
  cottages: [[sail, 'M-14 -1H-1V11H-14ZM0 -5H13V7H0Z'], [roof, 'M-16 0L-8 -9 1 0ZM-2 -4L6 -13 15 -4Z'],
    [wood, 'M-10 11V4H-6V11ZM4 7V0H8V7Z']],
  palms: [[wood, 'M-5 14Q-1 2 -4 -6L-1 -6Q3 3 0 14Z'],
    ['#1b694b', 'M-3 -6Q-9 -14 -15 -4L-4 -5Q-13 -3 -10 6L-2 -4Q4 -6 11 4Q9 -9 -3 -6Z'],
    [mint, 'M-3 -6Q-4 -16 6 -15L-1 -6Q9 -15 14 -6Z']],
  coral: [['#f38f69', 'M-3 9L-5 2 -11 0 -13 -8 -10 -8 -8 -3 -4 -3 -4 -12 -1 -12 0 1 5 -2 5 -8 8 -8 8 -4 12 -7 11 -2 3 4 2 9Z']],
  kelp: [['#24634e', 'M-4 8Q-12 -3 -4 -10L-2 4Q5 -2 1 -14Q10 -6 3 8Z']],
  arch: [[sail, 'M-13 12V-9H13V12H6V-3H-6V12Z']],
};
// Lantern Isle once the captain has mended it: whole roofs, then a light in each window and in the tower.
const lit = '#ffe6a0';
layers.lighthouse1 = [...layers.lighthouse.slice(0, 2), [roof, 'M-5 -3H5L6 2H-6ZM-7 -12L0 -19 7 -12Z'], layers.lighthouse[3]];
layers.lighthouse2 = [...layers.lighthouse1, [lit, 'M-4 -11H4V-8H-4ZM7 -11L18 -15V-5L7 -8Z']];
layers.cottages1 = [...layers.cottages, [quay[1][0], 'M-9 -9H-7V0H-9ZM5 -13H7V-4H5Z']];
layers.cottages2 = [...layers.cottages1, [lit, 'M-4 3H-2V6H-4ZM9 0H12V3H9Z']];
const paths = new Map();

export function drawCoastFeatures(ctx, view, tiles, boat) {
  if (view.size < 9) return;
  const scale = view.size / 20;
  for (const tile of tiles) {
    const feature = coastFeature(tile,boat), level = Math.min(2, boat?.isle?.[feature] ?? 0);
    const id = level ? feature + level : feature;
    if (!id || !layers[id]) continue;
    if (!paths.has(id)) paths.set(id, layers[id].map(([colour, d]) => [colour, new Path2D(d)]));
    const p = hexToScreen(view, tile);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#142535b0';
    ctx.lineWidth = 1.3;
    for (const [colour, path] of paths.get(id)) {
      ctx.stroke(path);
      ctx.fillStyle = colour;
      ctx.fill(path);
    }
    ctx.restore();
  }
}

// Blend neighbouring depths at low resolution, then clip the colour
// field against the coastline at full resolution. Shared by the flat
// fallback and the captain's chart. Islands retain their cell borders.
const depthLayers=new WeakMap();
// Each band's full width in hex sizes (half of it lies on the water), its colour (the sand's own if none) and a wash over that.
// A rocky shore's: the broken water off it, then the wet foot of the rock.
const crag=[[1.02,'rgba(255,196,160,.13)'],[.66,'rgba(255,240,228,.34)'],[.42,'rgba(255,246,238,.88)'],[.26,'#3b3038']];
const beach=[[1.02,'rgba(255,196,160,.13)'],[.76,'rgba(255,208,178,.2)'],[.52,'rgba(255,240,228,.72)'],[.44,null,'rgba(58,26,34,.42)'],[.27,null]];
export function depthWash(ctx,width,height,size) {
  let layer=depthLayers.get(ctx);
  if (!layer) {
    layer=document.createElement('canvas');
    depthLayers.set(ctx,layer);
  }
  const scale=Math.min(1,1.6/size);
  const w=Math.ceil(width*scale),h=Math.ceil(height*scale);
  if (layer.width!==w || layer.height!==h) {layer.width=w;layer.height=h;}
  const wash=layer.getContext('2d');
  wash.setTransform(scale,0,0,scale,0,0);
  wash.clearRect(0,0,w/scale,h/scale);
  const clip=new Path2D();
  const corners=hexCorners(0,0,size+.6);
  const beaches=new Map(),crags=new Path2D();
  let rocky=false;
  const outline=(path,p)=>{
    path.moveTo(p.x+corners[0].x,p.y+corners[0].y);
    for (let i=1;i<6;i++) path.lineTo(p.x+corners[i].x,p.y+corners[i].y);
    path.closePath();
  };
  return {
    /** A hex of sand: its beach runs on under the water next to it, as in the lit view. */
    shore(p,fill) {
      if (!beaches.has(fill)) beaches.set(fill,new Path2D());
      outline(beaches.get(fill),p);
    },
    /** A hex of rock (crags.js): the sea breaks white at its foot. */
    crag(p) {rocky=true;outline(crags,p);},
    add(p,fill) {
      clip.moveTo(p.x+corners[0].x,p.y+corners[0].y);
      for (let i=1;i<6;i++) clip.lineTo(p.x+corners[i].x,p.y+corners[i].y);
      clip.closePath();
      wash.fillStyle=fill;
      wash.fillRect(p.x-size*1.16,p.y-size*1.16,size*2.32,size*2.32);
    },
    draw() {
      ctx.save();
      ctx.clip(clip);
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(layer,0,0,w/scale,h/scale);
      // Pale shallows, a line of foam, wet sand and dry. Round joins ease the corners of the hexes.
      ctx.lineJoin='round';
      for (const [wide,colour,over] of size>9?beach:[]) for (const [fill,path] of beaches) {
        ctx.lineWidth=size*wide;
        ctx.strokeStyle=colour??fill;
        ctx.stroke(path);
        if (over) {ctx.strokeStyle=over;ctx.stroke(path);}
      }
      if (rocky && size>9) for (const [wide,colour] of crag) {
        ctx.lineWidth=size*wide;
        ctx.strokeStyle=colour;
        ctx.stroke(crags);
      }
      ctx.restore();
    },
  };
}
