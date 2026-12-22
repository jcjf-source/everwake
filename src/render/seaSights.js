import { availableMarks } from '../world/seaChart.js';
import { markName } from '../systems/fleet.js';
import { SEA_BEASTS, seaBeast } from './seaBeasts.js';
import { supplyModel } from './figureModels.js';
import { RAIDERS, shipPlan } from './shipPlans.js';
import { tallShip } from './tallShips.js';
import { SIGNAL_LIST } from '../data/seaSignals.js';
import { lampPoint, signalModel } from './signalModels.js';
import { HULLS } from '../data/shipyard.js';

const landmarks={spring:'cask',wreck:'wreck',dive:'bell'};
for(const m of SIGNAL_LIST) supplyModel('coast:'+m.id,()=>signalModel(m.model,m.sea));
const large=new Set(['kraken','hydra','leviathan']);

// The full-sized creatures would span all seven lanes. Lift the crests
// a little on the miniature so they still read from high above the ship.
for (const kind of SEA_BEASTS) supplyModel('coast:'+kind,()=>{
  const geo=seaBeast(kind,0,false);
  return geo.scale(.0058,.0084,.009);
});

// The Lantern Skiff brings her own miniature. The yard's remaining
// silhouettes keep their flags and rigs. Small fittings are seen on deck.
const miniature=plan=>tallShip(plan,false).scale(.0098,.0113,.012);
for (const kind of RAIDERS) supplyModel('coast:'+kind,()=>miniature(shipPlan(kind)));
for (let hullId=1;hullId<HULLS.length;hullId++) {
  supplyModel('coast:boat'+hullId,()=>miniature(shipPlan(null,{hullId})));
}

/** A remembered contact keeps its symbol. Only a contact currently in
 * sight has a physical presence, and claims no new space on the map. */
export function sightings({ship:s,world:w,memory}) {
  if (!s || s.shore) return [];
  const marks=availableMarks(w,s).filter(m=>memory.isKnown(m.at));
  if (s.flotsam) marks.push({id:'lost',type:'wreck',at:s.flotsam.at});
  return marks.map(m=>{
    const {q,r}=m.at;
    const signal=m.type==='signal';
    const prop=signal?m.id:landmarks[m.type];
    const beast=!prop && SEA_BEASTS.includes(m.kind);
    const vessel=!prop && RAIDERS.includes(m.kind);
    const model=prop ?? (beast || vessel ? m.kind : 'stalker');
    const scale=prop ? .75 : vessel ? .61 : large.has(m.kind) ? 1.15 : .98;
    return {...m,model,scale,lamp:signal?lampPoint[m.model]:null,visible:memory.isVisible(m.at),
      label:m.id==='lost'?'Lost cargo':markName(m),
      x:Math.sqrt(3)*(q+r/2),z:1.5*r,turn:(beast ? .13 : Math.PI)+.4*Math.sin(q+2*r)};
  });
}

/** Matching screen offsets keep the tap target above the model even as
 * the camera rotates or tips. Symbols alone are clearer at atlas scale. */
export function placeSightings(frame,marks,project) {
  const shown=new Map();
  if (frame.view.size<17) return shown;
  for (const m of marks) {
    if (!m.visible || Math.hypot(m.x-frame.boat.x,m.z-frame.boat.z)<1.52) continue;
    const p=project(m.x,m.z);
    const pad=frame.view.size*2;
    if (p.x<-pad || p.x>frame.width+pad || p.y<-pad || p.y>frame.height+pad) continue;
    const top=m.lamp?m.lamp[1]+.2:RAIDERS.includes(m.model)?2.19:m.model==='stalker'?.8:1.15;
    const crest=project(m.x,m.z,top*m.scale);
    shown.set(m.id,p.y-crest.y+12);
    frame.figures.push({key:'coast:'+m.model,x:m.x,y:0,z:m.z,turn:m.turn,scale:m.scale,
      boat:true,veil:0,lit:1,bright:1.1,ghost:false});
  }
  return shown;
}
