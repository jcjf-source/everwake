import { availableMarks } from '../world/seaChart.js';
import { markName } from '../systems/fleet.js';

const landmarks={spring:'cask',wreck:'wreck',dive:'bell'};
const ships=new Set(['corsair','raider','queen','admiral','ironclad','ghost']);
const large=new Set(['kraken','hydra','leviathan']);

/** A remembered contact keeps its symbol. Only a contact currently in
 * sight has a physical presence, and claims no new space on the map. */
export function sightings({ship:s,world:w,memory}) {
  if (!s || s.shore) return [];
  const marks=availableMarks(w,s).filter(m=>memory.isKnown(m.at));
  if (s.flotsam) marks.push({id:'lost',type:'wreck',at:s.flotsam.at});
  return marks.map(m=>{
    const {q,r}=m.at;
    const model=landmarks[m.type] ?? (ships.has(m.kind)?'boatRaider':large.has(m.kind)?'monster':'stalker');
    const scale=model==='boatRaider'?.57:model==='monster'?1.15:model==='stalker'?.98:.75;
    return {...m,model,scale,visible:memory.isVisible(m.at),
      label:m.id==='lost'?'Lost cargo':markName(m),
      x:Math.sqrt(3)*(q+r/2),z:1.5*r,turn:Math.PI+.4*Math.sin(q+2*r)};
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
