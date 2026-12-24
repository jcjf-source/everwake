/** What the wanderer brings home from the Drowned Reach: insight for every chain, and one trophy kept for good beside
 * the lords'. What it does is in data/trophies.js; the words and the picture live here, so the public game never holds them. */
import { describeTrophy } from './trophies.js';

/** Insight for a chain and for the Leviathan, each paid once to a character (systems/homecoming.js). */
export const HOME={chain:40,leviathan:150};
export const ALL_CHAINS=6;

const facet=(points,fill)=>`<polygon points="${points}" fill="${fill}"/>`;
const ridge=(d,tone,width)=>`<path d="${d}" fill="none" stroke="${tone}" stroke-width="${width}" stroke-linecap="round"/>`;
/** One plate, as tall as a hand: worn pale at the root, a hole in the edge where the harpoon went in. */
const picture=()=>facet('50,8 78,24 86,54 68,82 50,94 32,82 14,54 22,24','#0d171d')
  +facet('50,12 74,26 81,53 65,78 50,88','#1c2f38')+facet('50,12 26,26 19,53 35,78 50,88','#2b4650')
  +facet('50,12 74,26 62,34 50,28 38,34 26,26','#7f9a99')
  +ridge('M28 40Q50 54 72 40','#5d8387',2)+ridge('M24 54Q50 72 76 54','#4a6d73',2)+ridge('M34 72Q50 82 66 72','#3a575e',2)
  +ridge('M50 28V88','#0d171d',1.6)+'<circle cx="66" cy="62" r="5" fill="#070c10" stroke="#8aa9a6" stroke-width="1.4"/>';

export const SCALE=describeTrophy('blackScale',{name:'A Black Scale',about:'+1 defence.',picture});
