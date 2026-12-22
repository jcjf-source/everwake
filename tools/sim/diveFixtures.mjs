/** Start at any charted wreck with a crew that knows all 42 soundings.
 * The equipment, descent, pump and recovery use normal game orders. */
import { launchFixture, issueOrder } from './shoreFixtures.mjs';
import { liftOrder } from './fleetPilot.mjs';
import { bellStatus } from '../../src/systems/diving.js';

export function diveFixture(seed='everwake') {
  const {world,shipyard,resume}=launchFixture(seed);
  const wrecks=world.chart.marks.filter(m=>m.type==='dive');
  function lower(mark,bell=4) {
    const game=shipyard(6);
    for(let i=0;i<bell;i++) issueOrder(game,'bell');
    issueOrder(game,'cast');
    game.ship.at=game.player.position=mark.at;
    game.memory.reveal(mark.at,4);
    issueOrder(game,'mark.'+mark.id);
    return game;
  }
  function descend(game,depth=Infinity) {
    const s=game.ship;
    while(s.dive) {
      const stats=bellStatus(world,s);
      const {level,rows}=stats;
      if(level===rows.length || level===depth) return;
      const order=liftOrder(s,stats);
      if(!order) throw Error('No route to the fitting');
      issueOrder(game,order);
    }
  }
  return {world,wrecks,lower,descend,resume,shipyard};
}
