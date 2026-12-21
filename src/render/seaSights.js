import { availableMarks } from '../world/seaChart.js';
import { markName } from '../systems/fleet.js';
import { SEA_BEASTS, seaBeast } from './seaBeasts.js';
import { supplyModel } from './figureModels.js';

const landmarks={spring:'cask',wreck:'wreck',dive:'bell'};
const ships=new Set(['corsair','raider','queen','admiral','ironclad','ghost']);
const large=new Set(['kraken','hydra','leviathan']);

// The full-sized creatures would span all seven lanes. Lift the crests
// a little on the miniature so they still read from high above the ship.
for (const kind of SEA_BEASTS) supplyModel('coast:'+kind,()=>{
  const geo=seaBeast(kind,0,false);
  return geo.scale(.0058,.0084,.009);
});

/** A remembered contact keeps its symbol. Only a contact currently in
 * sight has a physical presence, and claims no new space on the map. */
export function sightings({ship:s,world:w,memory}) {
  if (!s || s.shore) return [];
  const marks=availableMarks(w,s).filter(m=>memory.isKnown(m.at));
  if (s.flotsam) marks.push({id:'lost',type:'wreck',at:s.flotsam.at});
  return marks.map(m=>{
    const {q,r}=m.at;
    const beast=SEA_BEASTS.includes(m.kind);
    const model=landmarks[m.type] ?? (beast ? m.kind : ships.has(m.kind) ? 'boatRaider' : 'stalker');
    const scale=model==='boatRaider' ? .57 : large.has(m.kind) ? 1.15 : beast||model==='stalker' ? .98 : .75;
    return {...m,model,scale,visible:memory.isVisible(m.at),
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
    const top=m.model==='boatRaider'?2.3:m.model==='stalker'?.8:1.15;
    const crest=project(m.x,m.z,top*m.scale);
    shown.set(m.id,p.y-crest.y+12);
    frame.figures.push({key:'coast:'+m.model,x:m.x,y:0,z:m.z,turn:m.turn,scale:m.scale,
      boat:true,veil:0,lit:1,bright:1.1,ghost:false});
  }
  return shown;
}
