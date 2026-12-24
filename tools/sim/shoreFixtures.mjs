/** A disposable landing for browser and save checks. Populate prior ports
 * and ranks, then use real orders for the yard and the battle itself. */
import { REGIONS } from '../../src/data/archipelago.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame, restoreGame } from '../../src/systems/persistence.js';
import { mooring } from '../../src/world/seaChart.js';
import { SURFACING } from '../../src/systems/surfacing.js';
import { startAtHarbour } from '../previewReach.js';

const turns=createTurnSystem();
export function issueOrder(game,id) {
  const r=turns.perform(game,{type:'fleet',id});
  if (!r.ok) throw Error(id+' '+r.reason);
}

export function launchFixture(seed='landfall') {
  const worldGame=startAtHarbour(seed);
  const world=worldGame.world;
  const base=serializeGame(worldGame);
  const resume=data=>{
    const r=restoreGame(data,{makeWorld:()=>world,inactiveZone:worldGame.inactiveZone});
    if(!r.ok) throw Error(r.error);
    return r.game;
  };
  function shipyard(sea=5) {
    const g=resume(base);
    issueOrder(g,'commission');
    const s=g.ship;
    s.chains=sea;
    // The Leviathan has been and gone, so a cast-off is only that. (tests/surfacing.test.js takes this away.)
    if(sea>=SURFACING.chains) s.surfaced='dived';
    // Its chains are paid for (tests/homecoming.test.js takes this away), so loading it has nothing to tell.
    if(sea) g.progress.reach={chains:sea,leviathan:false};
    s.kills=97;
    s.bank=520;
    for(const row of REGIONS.slice(0,sea)) {
      s.taken.push(...row);
      s.visits.push(...row);
      s.sites.push(...row.flatMap(id=>[0,1,2,3].map(i=>id+'.'+i)));
    }
    return g;
  }
  function shore(sea=5,index=3,tier=sea+1,party='shields') {
    const g=shipyard(sea),s=g.ship;
    for(let i=0;i<tier;i++) issueOrder(g,'launch');
    if(tier && party!=='shields') issueOrder(g,'party.'+party);
    const row=REGIONS[sea];
    for(const id of row.slice(0,-1)) {
      s.taken.push(id);
      s.visits.push(id);
      s.sites.push(id+'.1',id+'.2',id+'.3');
    }
    s.shore=row.at(-1);
    s.taken.push(s.shore);
    s.visits.push(s.shore);
    s.at=mooring(world,s.shore);
    if(index===3) s.sites.push(s.shore+'.1',s.shore+'.2');
    g.player.position={...world.chart.sites[s.shore][index].at};
    g.memory.observe(g.player.position,g.memory.sight);
    return g;
  }
  return {world,shipyard,shore,resume};
}
