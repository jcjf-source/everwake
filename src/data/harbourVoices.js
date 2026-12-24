/** What the wanderers aboard say once a building is finished. One line each,
 * from the first of its speakers who is with the ship. Bryn and Edda have
 * been aboard since the start, so there is always someone. Their lanterns
 * stay dark until the Leviathan falls, and nobody lives in the cottages. */
import { OFFICERS, recruited } from './company.js';
import { nellAboard } from './wanderers.js';
import { BUILDING_IDS, isleLook, lampLit, works } from './harbourLevels.js';

const VOICES={
  refuge:[['nell','Six windows, one taper. Nobody’s in. From the stair you’d never know.'],
    ['edda','Six houses, six beds, all made. I swept round them and pulled the doors to.']],
  forge:[['asha','I work these bellows myself. I like to know who’s doing it.'],
    ['bryn','Every tool was oiled and wrapped in sailcloth. You don’t do that if you’re leaving.']],
  beacon:[['venn','A hundred watches I looked for a light. Now I stand under one and look for ships.'],
    ['edda','I counted the turns for an hour. It doesn’t miss.']],
  chart:[['fenn','I’ve drawn in the channels I used to keep to myself. Most of them.'],
    ['bryn','Two charts put the same rock in different places. I’ve been over both. No rock.']],
  yard:[['tamsin','I built six boats with nothing to launch them from. Now there’s a slip and I keep greasing it.'],
    ['bryn','The skiff went up the slip this morning. She looks small out of the water.']],
  lamp:[['nell','I was halfway down when mine went. I’d have seen this from there.'],
    ['edda','The light reaches the stair now. I counted the steps as far as the turn. Nobody on them.']],
};
const aboard=(s,who)=>who==='nell'?nellAboard(s):recruited(s,who);
/** For Log, By your light: `[{id, name, words}]`, oldest building first. */
export function harbourVoices(s) {
  const done=BUILDING_IDS.filter(id=>works(s,id)===2);
  if(lampLit(s)) done.push('lamp');
  return done.map(id=>{
    const [who,line]=VOICES[id].find(([who])=>aboard(s,who));
    return {id,name:who==='nell'?'Nell':OFFICERS[who].name,words:'“'+line+'”'};
  });
}

// The island's landmarks have names and notes of their own once they are
// mended. The ruins keep the ones in reach.js.
const SIGHTS={
  lighthouse:[
    {name:'Lighthouse',line:'The gallery is whole and the lens is set. You can see farther out to sea from here.'},
    {name:'Lighthouse',line:'The beam is lit. You can see farther out to sea from the gallery.'},
    {name:'The great lamp',line:'It carries farther than any light on this sea. The view from the gallery does too.'}],
  cottages:[
    {name:'Keepers’ cottages',line:'The roofs are sound. Nobody lives here.'},
    {name:'Keepers’ cottages',line:'A light in each window. Nobody lives here.'}],
};
export const isleSight=(s,sight)=>({...sight,...SIGHTS[sight.id]?.[isleLook(s)[sight.id]-1]});
