/** Local Reach overlay. Positions come from the walking view so rotation,
 * zoom and the fallback map all agree on the landing and objectives. */
import { createOutposts } from '../render/shoreSites.js';
import { cragsOf } from '../render/crags.js';
import { createBeachCamera } from '../render/beachCamera.js';
import { hexEquals, hexToPixel } from '../world/hex.js';
import { BASE_HEX_SIZE as B } from '../render/camera.js';
import { project } from '../render/tiltView.js';
import { port, landPath, near } from '../world/seaChart.js';
import { nextSite, onCoast, sentriesToGo } from '../systems/firstChain.js';
import { fleetOrders, siteOrders } from '../systems/fleet.js';
import { islandTask } from '../systems/islandJourneys.js';
import { earned } from '../data/islandQuests.js';
import { flagship, portName } from '../data/archipelago.js';
import { partyOf } from '../data/launch.js';
import { landingRank, shoreMate, OFFICERS } from '../data/company.js';
import { stranded } from '../data/wanderers.js';
import { sworn } from '../data/banners.js';
export { createVoyageClock } from '../systems/voyageTime.js';
export { isleSight } from '../data/harbourVoices.js';
export * as sailing from './sailing.js';
export { createHelm } from './helm.js';
export { reachHint, reachStep, reachTask } from './reachTask.js';
import '../render/skiffModel.js'; // (the map's skiff, in place of the carved one)
import '../render/shoreFigures.js';
export { islandArena } from '../render/islandArena.js';
export { showLandingTitle } from './landingTitle.js';
export * as boatMotion from '../render/boatMotion.js';
export { createBoatView } from '../render/boatView.js';

const colour=['#99eac9','#ffd6a6','#ffd6a6','#ffd55a'];
const icon=[
  'M-6 -3L6 -3L6 6L-6 6Z M0 -3L0 6 M-6 0L6 0 M-4 -3L-4 -5L4 -5L4 -3',
  'M-6 -6L5 5 M-6 -6L-5 -3L-3 -5Z M1 5L5 1 M6 -6L-5 5 M6 -6L5 -3L3 -5Z M-1 5L-5 1',
  'M-6 -6L5 5 M-6 -6L-5 -3L-3 -5Z M1 5L5 1 M6 -6L-5 5 M6 -6L5 -3L3 -5Z M-1 5L-5 1',
  'M-5 6L-3 -3L3 -3L5 6Z M-6 6L6 6 M-4 -3L-4 -6L4 -6L4 -3Z M0 2L0 6',
  'M-8 3L8 3L4 7L-5 7Z M-2 -9L-2 1L6 1Z M-4 -6L-7 0L-4 0Z',
  'M-5 0L-1 4L6 -4',
  'M-8 6H8M-6 5V-6L-3 -5V-2L0 -3V5M3 5V1L6 -1V5M3 -6L6 -5',
  'M-8 6L-6 -4L0 -8L6 -4L8 6H3V0L0 -2L-3 0V6Z',
  'M-2 -6Q0 -10 2 -6L6 -3H-6L-2 -6M-4 -2L-3 4L-5 6H5L3 4L4 -2M-7 5L6 -6',
];
const glyphs=[];
export function islandStatus(s) {
  const has=i=>s.sites.includes(s.shore+'.'+i);
  const done=has(3),count=Number(has(1))+Number(has(2));
  const strong=flagship(s.shore)?'Beat the captain':'Beat the last guard';
  const supply=onCoast(s) && nextSite(s)===0;
  const left=sentriesToGo(s);
  const text=done?'Dock secure':supply?'Supplies first':!left?strong:'Sentries '+count+'/'+(count+left);
  const role=s.launch?partyOf(s).name:'Deckhands';
  const crew='Rank '+landingRank(s);
  const name=portName(s.shore);
  const oath=sworn(s)?' · Oath sworn':'';
  return {name,crew,party:{text:role+' · '+OFFICERS[shoreMate(s)].name+oath},
    meter:{wake:done?100:left?count*33:66,band:'quiet',text,label:name+' · '+text+oath,
      home:'Island',walk:true,walkHint:'Check the party, scout defenders or walk back to the ship'}};
}

// Keep the marker and the underlying hex as two ways to reach a site.
// Move a crowded marker to one side of its own roof, with a leader.
export function shoreTags(view,game,screen,height,avoid=[]) {
  const s=game.ship,scale=Math.max(.8,Math.min(1.23,view.size/28));
  const tags=[];
  function mark(at,index,ink,alpha=1,number='',lift=0) {
    const point=screen(view,at);
    const raise=hexEquals(game.player.position,at)?1.39:lift;
    const p=hexToPixel(at,B);
    const roof=raise && view.kind==='tilt'?project(view,p.x,p.y,view.heightAt(at)+raise*B).y:point.y-raise*view.size;
    const r=16*scale;
    const x=point.x,y=raise?roof-18*scale:roof;
    const base=[x,y];
    const candidates=[base];
    if(x>=-r && x<=view.width+r && point.y>=0 && roof<view.height+r) {
      for(const distance of [2,3.35,5]) {
        for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[1,1],[-1,1],[0,1]]) {
          candidates.push([x+dx*r*distance,y+dy*r*distance]);
        }
      }
    }
    const place=candidates.find(([a,b])=>b>=r && a>=r && a+r<=(view.width??Infinity) && b+r<=(view.height??Infinity)
      && avoid.every(o=>a+r<o.left || a-r>o.right || b+r<o.top || b-r>o.bottom)
      && tags.every(t=>Math.hypot(t.x-a,t.y-b)>2*r))??[x,y];
    tags.push({at,index,ink,alpha,number,scale,base:x,roof,x:place[0],y:place[1]});
  }
  if (view.size<20) mark(s.at,4,'#ffebbc');
  const place=game.world.chart.inland?.[s.shore];
  if(place) mark(place.at,place.ruin?6:7,'#88f5ed',1,'',height?.(place)??0);
  for (const site of game.world.chart.sites[s.shore]??[]) {
    const lift=height?.(site)??0;
    if (!site.index && stranded(s)) mark(site.at,8,'#a8dcec',1,'',lift);
    else if (s.sites.includes(site.id)) mark(site.at,5,'#9cebd2',.78,'',lift);
    else {
      const locked=site.index===3 && sentriesToGo(s)>0;
      mark(site.at,site.index,locked?'#dbbfbd':colour[site.index],locked?.9:1,site.index||'',lift);
    }
  }
  return tags;
}

// These are charted trails. Show their bends even where the party has
// not scouted the ground. Project the same hexes in both walking views.
function trails(ctx,view,screen,place) {
  ctx.save();
  ctx.lineCap=ctx.lineJoin='round';
  for(const [i,path] of place.roads.entries()) {
    ctx.beginPath();
    for(const [j,h] of path.entries()) {
      const {x,y}=screen(view,h);
      if(j) ctx.lineTo(x,y);
      else ctx.moveTo(x,y);
    }
    const scale=Math.max(.8,Math.min(1.5,view.size/22));
    ctx.setLineDash([]);
    ctx.strokeStyle='#200e1c8c';
    ctx.lineWidth=(i?3:5)*scale;
    ctx.stroke();
    ctx.setLineDash([scale,4*scale]);
    ctx.lineWidth=(i?1.5:2.8)*scale;
    ctx.strokeStyle=i?'#f7da98b8':'#a5ffef';
    ctx.stroke();
  }
  ctx.restore();
}

function paintTag(ctx,{x,y,base,roof,index,scale,ink,number,alpha}) {
  ctx.save();
  ctx.globalAlpha=alpha;
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(base,roof);
  ctx.strokeStyle='#130b17';
  ctx.lineWidth=3;
  ctx.stroke();
  ctx.strokeStyle=ink;
  ctx.lineWidth=1;
  ctx.stroke();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  ctx.lineCap=ctx.lineJoin='round';
  ctx.fillStyle='#1a101d';
  ctx.strokeStyle=ink;
  ctx.lineWidth=1.5;
  ctx.beginPath();
  ctx.arc(0,0,12,0,2*Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.stroke(glyphs[index]??=new Path2D(icon[index]));
  if (number && scale>.7) {
    ctx.font='bold 11px sans-serif';
    ctx.lineWidth=3;
    ctx.strokeStyle='#1a101d';
    ctx.strokeText(number,8,12);
    ctx.fillStyle=ink;
    ctx.fillText(number,8,12);
  }
  ctx.restore();
}

export function createShoreMap() {
  const posts=createOutposts();
  let tags=[],shore,panels;
  return {
    prepare:posts.prepare,
    crags:cragsOf,
    centre:createBeachCamera(),
    draw(ctx,view,game,screen,gl) {
      shore=game.ship.shore;
      if(shore==='harbour') { tags=[];return; }
      panels??=[...document.querySelectorAll('.hud-info,.hud-zoom,.hud-bottom,.hud-pack,#heal-actions,#trail,#seed-button')];
      const avoid=panels.map(el=>el.getBoundingClientRect()).filter(r=>r.width && r.height);
      tags=shoreTags(view,game,screen,gl?posts.height:null,avoid);
      const place=game.world.chart.inland?.[shore];
      if(place) trails(ctx,view,screen,place);
      for(const tag of tags) paintTag(ctx,tag);
    },
    pick({x,y},id) {
      if(id!==shore) return;
      let closest,dist=Infinity;
      for(const tag of tags) {
        const d=Math.hypot(x-tag.x,y-tag.y);
        if(d<dist && d<Math.max(15,17*tag.scale)) {closest=tag.at;dist=d;}
      }
      return closest;
    },
  };
}

/** What can be done where the party stands. The one the task card names (`step`) is lit. */
export function actions(game,step=null) {
  const oath=fleetOrders(game).some(o=>o.id==='swear');
  const sites=siteOrders(game),guest=sites[0]?.nearby && stranded(game.ship);
  const actions=sites.filter(t=>t.nearby && !t.done && !t.needs && (t.index || !guest)).map(t=>({
    id:'site.'+t.index, kind:'shore', text:t.index?'Fight':'Search', where:t.name,
    label:t.name+' · '+t.hint, ...(!t.index && oath?{page:'island'}:{}),
  }));
  if(guest) actions.unshift({id:'wanderer',kind:'shore',page:'island',text:'Meet',where:guest.name,
    label:'Meet '+guest.name+' · '+sites[0].name});
  const t=islandTask(game);
  if(t?.nearby && (!t.ruin || !earned(game.ship,t.q))) {
    const text=t.stop?.action??(t.ruin?'Visit':'Explore');
    actions.unshift({id:'inland',kind:'shore',page:'island',text,where:t.name,label:text+' · '+t.name});
  }
  const next=step?.nearby && actions.find(a=>a.id==='site.'+step.site || step.site===0 && a.id==='wanderer');
  if(next) next.lead=true;
  return actions;
}

export function tap(game,h) {
  if (!h || !game.ship.shore || game.ship.shore==='harbour') return null;
  const site=siteOrders(game).find(t=>hexEquals(h,t.at));
  const ship=hexEquals(h,game.ship.at);
  const t=islandTask(game);
  const inland=t && hexEquals(h,t.place.at);
  if (!site && !ship && !inland && !(t?.stop && hexEquals(h,t.at))) return null;
  const at=ship?port(game.world,game.ship.shore).landing.land:h;
  if(inland && near(h,game.player.position) || t?.nearby && hexEquals(at,t.at)) return {open:true,page:'island'};
  if (site?.nearby || (ship && hexEquals(at,game.player.position))) return {open:true};
  const path=landPath(game,at);
  return path?.length>1 ? {path:path.slice(1)} : null;
}
