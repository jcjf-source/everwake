/** Only the player’s lantern can take these wanderers further down.
 * Aboard is derived from the rescue itself. No second currency or roll. */
import { OFFICERS, recruited, officerAt } from './company.js';
import { regionOf } from './archipelago.js';
import { STORIES } from './islandStories.js';
import { QUESTS, progressAt } from './islandQuests.js';

const lost={
  tamsin:['It went out just above the sea. I built six boats to get round that last step.', 'She has fitted a little wooden keel to her lantern. It floats beside our ship.'],
  fenn:['I had a second wick sewn into my coat. I thought I was clever.', 'He still keeps the spare wick. Sometimes I catch him checking mine.'],
  orra:['The glass rang as the glow went. I could hear it for three days.', 'She knows the sound of my lantern now. She can pick it out through a foot of iron.'],
  asha:['I fired every gun I had. For a moment I could see the rest of the way down.', 'When I wake, she is sitting with her back to the guns, watching my light.'],
  holt:['I planted it where the glow failed. I wanted something to grow there.', 'The thorns have curled round the handle. A single white flower opens as we pass the pillar.'],
  venn:['I stood on the stair so long that my footprints filled up with salt.', 'He sleeps through the first bell. Nobody wakes him.'],
};

export function nellAboard(s) {
  const low=QUESTS[0],{choice,step}=progressAt(s,low);
  return !!choice && step===low[choice].route.length;
}

export function islandLine(s) {
  const id=s.shore,officer=officerAt(id);
  if(id==='tide' && nellAboard(s)) return 'Water slaps against the boards. This time there is no answering knock.';
  if(officer && recruited(s,officer)) return OFFICERS[officer].name+' looks back at the place where you found them. “I thought I’d die here.”';
  return STORIES[id]?.line;
}

// Personal entries appear when you take someone aboard. They change
// after the chain in their waters falls, regardless of discovery order.
export function lanternNotes(s) {
  const list=[];
  if(nellAboard(s)) list.push({name:'Nell',port:'tide',
    words:s.chains?'Nell keeps her lantern beside mine. In the glass, for an instant, it looks as though both are burning.':
      '“I kept the wick dry all that time. You never know.”'});
  for(const [id,[before,after]] of Object.entries(lost)) {
    if(!recruited(s,id)) continue;
    const {name,port}=OFFICERS[id];
    list.push({name,port,words:s.chains>regionOf(port)?after:'“'+before+'”'});
  }
  return list;
}
