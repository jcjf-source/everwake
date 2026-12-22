/** Local Reach overlay. Positions come from the walking view so rotation,
 * zoom and the fallback map all agree on the landing and objectives. */
import { hexEquals } from '../world/hex.js';
import { port, landPath } from '../world/seaChart.js';
import { siteOrders } from '../systems/fleet.js';
export { createVoyageClock } from '../systems/voyageTime.js';
export * as sailing from './sailing.js';
export { createHelm } from './helm.js';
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
];
const glyphs=[];
export function draw(ctx,view,game,screen) {
  const s=game.ship;
  if (!s.shore) return;
  const scale=Math.max(.54,Math.min(1.28,view.size/27));
  function mark(at,index,ink,alpha=1,number='') {
    const {x,y}=screen(view,at);
    ctx.save();
    ctx.globalAlpha=alpha;
    ctx.translate(x,y);
    if (hexEquals(game.player.position,at) && s.shore) ctx.translate(0,-view.size*1.9);
    ctx.scale(scale,scale);
    ctx.lineCap=ctx.lineJoin='round';
    ctx.fillStyle='#0d2229';
    ctx.strokeStyle=ink;
    ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.arc(0,0,12,0,2*Math.PI);
    ctx.fill();
    ctx.stroke();
    ctx.stroke(glyphs[index]??=new Path2D(icon[index]));
    if (number && scale>.7) {
      ctx.font='bold 10px sans-serif';
      ctx.lineWidth=3;
      ctx.strokeStyle='#0d2229';
      ctx.strokeText(number,8,12);
      ctx.fillStyle=ink;
      ctx.fillText(number,8,12);
    }
    ctx.restore();
  }
  if (view.size<20) mark(s.at,4,'#ffebbc');
  for (const site of game.world.chart.sites[s.shore]??[]) {
    if (s.sites.includes(site.id)) mark(site.at,5,'#9cebd2',.65);
    else {
      const locked=site.index===3 && ![1,2].every(i=>s.sites.includes(s.shore+'.'+i));
      mark(site.at,site.index,locked?'#b5b1ae':colour[site.index],locked?.82:1,site.index||'');
    }
  }
}

export function actions(game) {
  return siteOrders(game).filter(t=>t.nearby && !t.done && !t.needs).map(t=>({
    id:'site.'+t.index, kind:'shore', text:t.index?'Fight':'Search', where:t.name,
    label:t.name+' · '+t.hint,
  }));
}

export function tap(game,h) {
  if (!h || !game.ship.shore || game.ship.shore==='harbour') return null;
  const site=siteOrders(game).find(t=>hexEquals(h,t.at));
  const ship=hexEquals(h,game.ship.at);
  if (!site && !ship) return null;
  const at=ship?port(game.world,game.ship.shore).landing.land:h;
  if (site?.nearby || (ship && hexEquals(at,game.player.position))) return {open:true};
  const path=landPath(game,at);
  return path?.length>1 ? {path:path.slice(1)} : null;
}
