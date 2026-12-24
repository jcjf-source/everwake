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

// Each account in three parts: when they come aboard, once the chain in
// their waters has fallen, and on the first morning after the Leviathan.
const lost={
  bryn:['“I was mending the skiff when you came down. I didn’t ask who left it.”',
    'There is a child’s name cut under the skiff’s stern seat. Bryn has varnished round it.',
    'Bryn’s turned up in the tool chest, burning. It hangs in the skiff’s bow now.'],
  edda:['“There were nine of us on the stair. I count every morning.”',
    'Edda lays nine places at supper. She clears the empty ones herself.',
    'Edda carried hers down the table at breakfast and counted faces by it.'],
  tamsin:['“It went out just above the sea. I built six boats to get round that last step.”',
    'She has fitted a little wooden keel to her lantern. It floats beside our ship.',
    'The little keel rides lower this morning. There is a flame aboard.'],
  fenn:['“I had a second wick sewn into my coat. I thought I was clever.”',
    'He still keeps the spare wick. Sometimes I catch him checking mine.',
    'He has cut the spare wick out of his coat and given me half.'],
  orra:['“The glass rang as the glow went. I could hear it for three days.”',
    'She knows the sound of my lantern now. She can pick it out through a foot of iron.',
    'She says our two lanterns are a third apart. She hums the note between.'],
  asha:['“I fired every gun I had. For a moment I could see the rest of the way down.”',
    'When I wake, she is sitting with her back to the guns, watching my light.',
    'She has turned round. She sits facing the bow now.'],
  holt:['“I planted it where the glow failed. I wanted something to grow there.”',
    'The thorns have curled round the handle. A single white flower opens as we pass the pillar.',
    'The flower has gone to seed. He shields the pot from the wind with his hat. It is bright under there.'],
  venn:['“I stood on the stair so long that my footprints filled up with salt.”',
    'He sleeps through the first bell. Nobody wakes him.',
    'He woke at the first bell and asked who had the watch. I pointed at his lantern.'],
};
const allNine='Edda counted twice at breakfast. Nine of us, and nine lights.';

// Said on the way back past the place where each of them was found.
const parting={
  tamsin:'Tamsin leaves the adze where it is. “Something here will want it.”',
  fenn:'Fenn steers you round the cistern. “Don’t look at the pitch too long. It keeps a likeness.”',
  orra:'Orra taps the ice once with her heel and does not wait for an answer.',
  asha:'Asha stops by the forge. “I never did hear who was working the bellows.”',
  holt:'Holt does not go up to the shed. “It will be over the door by now. Good.”',
  venn:'Venn faces the sea out of habit. Then he remembers, and turns round.',
};

const lowtide=questAt('tide');
export function nellAboard(s) {
  const {choice,step}=progressAt(s,lowtide);
  return !!choice && step===lowtide[choice].route.length;
}

/** What has changed since you met someone here, or '' if nobody has come aboard. */
export function afterword(s,id=s.shore) {
  const officer=officerAt(id);
  if(id==='tide' && nellAboard(s)) return 'Water slaps against the boards. This time there is no answering knock.';
  return officer && recruited(s,officer)?parting[officer]:'';
}
/** The island's own story: how it opens, and once it is secure how it closes. */
export function islandLine(s) {
  const id=s.shore;
  if(s.sites.includes(id+'.3')) return STORIES[id]?.close;
  return afterword(s) || STORIES[id]?.line;
}

/** A lantern that caught on the first morning stays lit on later tides. */
const relit=(s,id)=>!!(s.finished || s.season>0 && s.recruits?.includes(id));

// Bryn and Edda were at the quay from the start. Other entries appear when
// you take someone aboard. They change after the chain in their waters
// falls, regardless of discovery order, and again after the Leviathan.
export function lanternNotes(s) {
  const list=[];
  if(nellAboard(s)) list.push({name:'Nell',port:'tide',lit:!!s.finished,
    words:s.finished?'Nell’s caught at breakfast. She went on eating with one hand round the glass.':
      s.chains?'Nell keeps her lantern beside mine. In the glass, for an instant, it looks as though both are burning.':
      '“I kept the wick dry all that time. You never know.”'});
  for(const [id,[before,after,end]] of Object.entries(lost)) {
    if(!recruited(s,id)) continue;
    const {name,port='harbour'}=OFFICERS[id];
    const lit=relit(s,id);
    list.push({name,port,lit,words:lit?end:s.chains>regionOf(port)?after:before});
  }
  const edda=list.find(n=>n.name===OFFICERS.edda.name);
  if(list.length===Object.keys(lost).length+1 && list.every(n=>n.lit)) edda.words=allNine;
  return list;
}
