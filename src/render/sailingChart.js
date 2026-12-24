import { charted } from '../systems/seaSignals.js';
import { hexToPixel, pixelToHex, hexCorners, hexDistance, hexEquals } from '../world/hex.js';
import { availableMarks, cleared, unlocked, nextLeg } from '../world/seaChart.js';
import { SEAS, regionOf, flagship } from '../data/archipelago.js';
import { destination } from '../data/convoys.js';
import { squallAt, beacons, beaconRange } from '../world/seaWeather.js';
import { chartLight } from './beaconArt.js';
import { depthWash } from './coastArt.js';
import { drawEye } from './seaSkyline.js';
import { drawCourse } from './seaCourse.js';
import { oceanWeather } from './oceanWeather.js';
import { drawWater, drawRisks } from './oceanMarks.js';
import { inSight } from '../world/seaLife.js';
import { thunderAt, routeSummary } from '../world/seaHazards.js';

const fills = { tidal:'#935054',coastal:'#713141',kelp:'#295055',reef:'#f38c69',open:'#481f32',deep:'#29182d',abyss:'#140e20',
  sand:'#daa278',forest:'#3b6358',grassland:'#7d8663',hills:'#876954',rocky:'#715f68' };
const signs = {signal:'✧',hunt:'×',guard:'!',wreck:'+',spring:'≈',abyss:'☉',legend:'✦',dive:'▽'};
const tints = {signal:'#ffce60',hunt:'#ff956f',guard:'#ffac79',wreck:'#ffd78a',spring:'#9bf1dc',abyss:'#ff6f59',legend:'#eab6ff',dive:'#86cfff'};
const gold='#ffda96';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const stormFills={tidal:'#284c5b',coastal:'#183d51',kelp:'#1a3844',open:'#13283f',deep:'#121d35'};
const sounded={tidal:'#ab6e6f',coastal:'#863e4c',kelp:'#365c60',open:'#64273c',deep:'#412039'};

/** A pannable chart of the same pointy hexes as the walking map. No
 * destination is committed by inspecting it or by dragging the paper. */
export function sailingChart(canvas, game, choose) {
  const {world:w,ship:s}=game;
  const c=canvas.getContext('2d');
  let size=9, focus=hexToPixel(s.at,1), path=[], drag, points=[];
  let width=0,height=0,autoFit=false,leg=[];
  const small=()=>canvas.clientWidth<530;
  const xy = h=>{
    const p=hexToPixel(h,size);
    return {x:width/2+p.x-focus.x*size,y:height/2+p.y-focus.y*size};
  };
  const visible = (p,m=20)=>p.x>=-m && p.x<=width+m && p.y>=-m && p.y<=height+m;
  function label(str,x,y,colour,px=13) {
    c.font='600 '+px+'px "Plus Jakarta Sans",sans-serif';
    c.textAlign='center';
    c.textBaseline='middle';
    c.lineJoin='round';
    c.lineWidth=4;
    c.strokeStyle='#091e27';
    c.strokeText(str,x,y);
    c.fillStyle=colour;
    c.fillText(str,x,y);
  }
  function circle(p,r,fill,edge) {
    c.beginPath();
    c.arc(p.x,p.y,r,0,Math.PI*2);
    c.fillStyle=fill;
    c.fill();
    if (edge) { c.strokeStyle=edge; c.lineWidth=1.4; c.stroke(); }
  }
  function line(a,b,stroke,width) {
    c.beginPath();
    c.moveTo(a.x,a.y);
    c.lineTo(b.x,b.y);
    c.strokeStyle=stroke;
    c.lineWidth=width;
    c.stroke();
  }
  function draw() {
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    if (!width || !height) return;
    const ratio=Math.min(devicePixelRatio,2);
    if (canvas.width!==Math.round(width*ratio) || canvas.height!==Math.round(height*ratio)) {
      canvas.width=Math.round(width*ratio);
      canvas.height=Math.round(height*ratio);
    }
    c.setTransform(ratio,0,0,ratio,0,0);
    c.fillStyle='#081924';
    c.fillRect(0,0,width,height);
    const corners=hexCorners(0,0,size*(size>11 ? .99 : 1.04));
    const water=depthWash(c,width,height,size);
    const reefs=[],rain=[];
    const centre=pixelToHex(focus.x,focus.y,1);
    const radius=Math.ceil(Math.hypot(width,height)/(2*size*1.5))+2;
    const low=size<4;
    const cells=radius>80 ? w.cells : [];
    if (radius<=80) for (let q=-radius;q<=radius;q++) {
      for (let r=Math.max(-radius,-radius-q);r<=Math.min(radius,radius-q);r++) {
        cells.push({q:centre.q+q,r:centre.r+r});
      }
    }
    for (const h of cells) {
      const p=xy(h);
      if (!visible(p,size*2)) continue;
      const tile=w.tileAt(h);
      if (!tile || w.isRim(h)) continue;
      if (tile.sea) {
        const reef=tile.sea==='reef';
        const storm=!reef && squallAt(w,h,s.miles,s);
        const key=reef?'coastal':tile.sea;
        const known=!low && size>=6 && game.memory.isKnown(h);
        water.add(p,storm && thunderAt(w,s,h,s.miles)?'#412951':
          (storm && stormFills[key]) || (known && sounded[key]) || fills[key]);
        if (reef) reefs.push(p);
        if (storm && !low && (h.q+2*h.r)%6===0) rain.push(p);
        continue;
      }
      c.fillStyle=fills[tile.terrain] ?? '#798972';
      c.beginPath();
      for (const d of corners) c.lineTo(p.x+d.x,p.y+d.y);
      c.closePath();
      c.fill();
      if (!low && size>=6 && game.memory.isKnown(h)) {
        c.fillStyle='#9cf5df1b';
        c.fill();
      }
    }
    water.draw();
    for (const p of reefs) circle(p,size*.65,fills.reef);
    for (const p of rain) for(const dx of [-2,2])
      line({x:p.x+dx,y:p.y-3},{x:p.x+dx-2,y:p.y+3},'#b3c0ee75',1);
    points=[];
    const weather=oceanWeather(game);
    drawWater(c,xy,weather,s,size,0,visible,true);
    for(const eye of weather?.pools??[]) {
      const p=xy(eye.at);
      if(!visible(p)) continue;
      if(size>7) label(eye.name,p.x,p.y+size*2.8,'#9fe4cd',11);
      points.push({...p,at:eye.at,range:Math.min(12,size)});
    }
    if(weather?.shadow && !low) {
      const p=xy(weather.shadow.at);
      if(visible(p)) label('Leviathan',p.x,p.y-size*3,'#ffac92',12);
    }
    const lights=beacons(w,s);
    for(const lamp of lights) chartLight(c,xy(lamp.at),size,beaconRange(s));
    const centreEye=xy({q:0,r:0});
    if (visible(centreEye,20*size)) {
      drawEye(c,(x,z)=>({x:centreEye.x+x*size,y:centreEye.y+z*size}),s,true);
      if (!low) label('Black Abyss',centreEye.x,centreEye.y,'#f5bbba');
    }
    if (leg.length) {
      const course=path.map(xy);
      drawCourse(c,course.slice(leg.length),'#ffedc68c',1.75,[5,5]);
      drawCourse(c,course.slice(0,leg.length+1),gold,2.75,[]);
      const last=leg.at(-1);
      circle(xy(last.at),7,last.contact||last.chase?'#b84228':'#12352e',gold);
      drawRisks(c,xy,routeSummary(leg).hazards);
    }
    if(!s.shore) for(const m of inSight(w,s)) {
      const p=xy(m.at),target=xy(m.cutter.at);
      if(!visible(p) && !visible(target)) continue;
      line(p,target,m.rescue?'#ff8768':'#cfac87',1.5);
      circle(p,10,'#58182b','#ff8a79');label('×',p.x,p.y,'#ffe1b7',15);
      circle(target,8,'#162d37',gold);label(m.rescue?'!':'·',target.x,target.y,gold);
      if(!low) label(m.cutter.name,target.x,target.y-17,gold,12);
      points.push({...p,at:m.at,range:14},{...target,at:m.cutter.at,range:14});
    }
    for (const m of availableMarks(w,s)) {
      const p=xy(m.at);
      if (m.type==='signal' && !charted(game,m)) continue;
      if (!visible(p) || (low && m.id!==s.bounty && !['abyss','legend','signal'].includes(m.type))) continue;
      if (m.id===s.bounty) circle(p,16,'#ebc77638',gold);
      const tint=tints[m.type];
      circle(p,9,'#10202b',tint);
      label(signs[m.type],p.x,p.y-1,tint,15);
      points.push({...p,at:m.at,range:12});
    }
    const used=[];
    if (s.flotsam) {
      const p=xy(s.flotsam.at);
      circle(p,14,'#753416ca','#ffcf84');
      label('Your wreck',p.x,p.y-20,'#ffe4b6',12);
      label('+',p.x,p.y,'#ffcf84',16);
      points.push({...p,at:s.flotsam.at,range:14});
    }
    for (const i of w.islands) {
      const p=xy(i.centre), dock=xy(i.landing.water);
      if (!visible(p,100)) continue;
      const colour=cleared(s,i.id) ? '#bdffdb' : unlocked(s,i.id) ? SEAS[regionOf(i.id)].colour : '#8796a1';
      if (low || !unlocked(s,i.id)) circle(p,4,colour,'#1c3441');
      if (!low) circle(dock,3,gold,'#132331');
      if (s.convoy && destination(s.convoy)===i.id) {
        circle(dock,17,'#46bfed41','#96ecff');
        label('Tender',dock.x,dock.y+24,'#96ecff',12);
      }
      const lit=lights.some(b=>b.id===i.id);
      const name=(lit?'✧ ':flagship(i.id)?'◆ ':'')+i.name;
      if (low && !lit && i.id!=='harbour' && !flagship(i.id) && !hexEquals(path.at(-1)??s.at,i.landing.water)) continue;
      const y=p.y-(low ? 13 : 4);
      if (used.some(z=>Math.abs(z.y-y)<19 && Math.abs(z.x-p.x)<106)) continue;
      used.push({x:p.x,y});
      label(name,p.x,y,lit?'#ffdc85':colour,small()?11:13);
      points.push({x:p.x,y,at:i.landing.water,range:18,label:true});
    }
    if (path.length>1) circle(xy(path.at(-1)),12,'#f6c27533',gold);
    const p=xy(s.at);
    circle(p,14,'#0d2732',gold);
    c.save();
    c.translate(p.x,p.y);
    c.scale(s.heading,1);
    c.fillStyle='#fff3c7';
    c.beginPath();
    for (const [x,y] of [[-10,3],[9,3],[5,8],[-6,8]]) c.lineTo(x,y);
    c.fill();
    c.beginPath();
    for (const [x,y] of [[-2,-11],[-2,1],[7,1]]) c.lineTo(x,y);
    c.fill();
    c.fillStyle='#e88d61';
    c.fillRect(-5,-7,2,8);
    c.restore();
  }
  function select(x,y) {
    const p=points.filter(p=>Math.hypot(p.x-x,p.y-y)<=p.range || (p.label && Math.abs(p.x-x)<40 && Math.abs(p.y-y)<9))
      .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
    const h=p?.at ?? pixelToHex(x-width/2+focus.x*size,y-height/2+focus.y*size,size);
    const tile=w.tileAt(h);
    choose(tile?.island ? w.islandAt(h).landing.water : h);
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,focus,move:false};
  };
  canvas.onpointermove=e=>{
    if (!drag) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if (Math.hypot(dx,dy)>5) drag.move=true;
    if (drag.move) {
      autoFit=false;
      focus={x:clamp(drag.focus.x-dx/size,-174,174),y:clamp(drag.focus.y-dy/size,-150,150)};
      draw();
    }
  };
  canvas.onpointercancel=()=>{ drag=null; };
  canvas.onpointerup=e=>{
    if (drag && !drag.move) select(e.offsetX,e.offsetY);
    drag=null;
  };
  const zoom = factor=>{autoFit=false;size=clamp(size*factor,1.15,28); draw();};
  canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.3:1/1.3);};
  function fit() {
    if (!autoFit || !path.length || !canvas.clientWidth) return;
    const a=hexToPixel(path[0],1), b=hexToPixel(path.at(-1),1);
    focus={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    size=clamp(Math.min(canvas.clientWidth/(Math.abs(a.x-b.x)+14),canvas.clientHeight/(Math.abs(a.y-b.y)+15)),1.2,13);
  }
  const resize=new ResizeObserver(()=>{fit();draw();});
  resize.observe(canvas);
  return {
    draw,zoom,
    set(route,centre=false) {
      path=route ?? [];
      leg=nextLeg(w,s,path,path.length-1);
      if (centre) {autoFit=true;fit();}
      draw();
    },
    centre(){autoFit=false;focus=hexToPixel(s.at,1);size=small()?6:10;draw();},
    close(){resize.disconnect();},
  };
}
