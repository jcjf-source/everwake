/** Only the player’s lantern can take these wanderers further down.
 * Aboard is derived from the rescue itself. No second currency or roll. */
import { OFFICERS, recruited, officerAt } from './company.js';
import { regionOf } from './archipelago.js';
import { STORIES } from './islandStories.js';
import { questAt, progressAt } from './islandQuests.js';

const requests={
  tamsin:'“I can put a boat back together in a storm. Just keep your lamp where I can see it.”',
  fenn:'“I know every blind corner from here to the court. After that I’ll need your light.”',
  orra:'“Lower your lantern to the ice. Can you hear it? Mine used to sing like that.”',
  asha:'“I kept one charge dry for the gun. I was saving it for whoever came down after me.”',
  holt:'“Your glow is casting a shadow through mine. I’d forgotten what that looked like.”',
  venn:'“For a hundred watches I took the lights out there for ships. Yours is the first to come ashore.”',
};

export function stranded(s,id=s.shore) {
  const key=officerAt(id);
  return key && !recruited(s,key)?{...OFFICERS[key],key,words:requests[key]}:null;
}

const lost={
  tamsin:['It went out just above the sea. I built six boats to get round that last step.', 'She has fitted a little wooden keel to her lantern. It floats beside our ship.'],
  fenn:['I had a second wick sewn into my coat. I thought I was clever.', 'He still keeps the spare wick. Sometimes I catch him checking mine.'],
  orra:['The glass rang as the glow went. I could hear it for three days.', 'She knows the sound of my lantern now. She can pick it out through a foot of iron.'],
  asha:['I fired every gun I had. For a moment I could see the rest of the way down.', 'When I wake, she is sitting with her back to the guns, watching my light.'],
  holt:['I planted it where the glow failed. I wanted something to grow there.', 'The thorns have curled round the handle. A single white flower opens as we pass the pillar.'],
  venn:['I stood on the stair so long that my footprints filled up with salt.', 'He sleeps through the first bell. Nobody wakes him.'],
};

const lowtide=questAt('tide');
export function nellAboard(s) {
  const {choice,step}=progressAt(s,lowtide);
  return !!choice && step===lowtide[choice].route.length;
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
