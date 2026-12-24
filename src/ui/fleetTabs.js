/** Which pages of the ship's dialog a captain has (ui/fleet.js). */
import { HULLS } from '../data/shipyard.js';
import { drills, mate } from '../data/company.js';
import { hasDock } from '../systems/firstChain.js';
import { harbourKnown } from './harbour.js';

// Until the first dock is won most of the yard is no use, so its tabs wait for
// it. Whatever a captain already owns, from an older save or a tide before,
// keeps its page. The menu's "Show everything" holds nothing back.
const OWNS={
  harbour:harbourKnown,
  ships:s=>s.fleet.some(i=>HULLS[i].price) || s.refits?.some(Boolean),
  systems:s=>Object.values(s.ranks).some(Boolean),
  locker:s=>s.parts.length>3,
  crew:s=>drills(s)>0 || !!s.trained || !!s.launch || mate(s)!=='bryn' || !!s.honours?.length || !!s.recruits?.length,
  pilots:s=>!!s.convoy || s.prow!=null || !!s.delivered?.some(Boolean) || !!s.carvings?.some(Boolean),
  bounties:s=>!!s.bounty || s.contracts>0,
  legends:s=>s.taken.some(id=>id.startsWith('legend-')),
  dives:s=>!!s.bell || s.pearls>0 || !!s.etched?.length || s.sites.some(id=>id.endsWith('.0')),
};
export const tabShown=(s,id,showAll=false)=>showAll || !s.bells || hasDock(s) || !OWNS[id] || !!OWNS[id](s);
