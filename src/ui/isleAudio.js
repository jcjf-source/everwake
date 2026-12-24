/** How Lantern Isle sounds while it is the page's home (ui/isleHome.js):
 * its bed through the ambience, and a few of the game's own cues.
 *
 * `show(visit)` whenever the picture is drawn anew (render/isle/visit.js),
 * `place(id)` when the camera goes somewhere (null: the whole island),
 * `mended(id)` after the `show` that has the repair in it, `close()` when the
 * picture is put away or the dialog closes. Any of them may be repeated. */
import { ISLE_AIR, VOICES, isleBed, isleMix } from '../audio/isleBed.js';

/** Two steps on the way there: over planks, stone or grass. */
const STEPS={boat:'stepHard',yard:'stepHard',forge:'stepHard',chart:'stepHard',beacon:'stepHard',refuge:'stepSoft',fire:'stepSoft'};
/** What a repair adds to the order's own cue ('upgrade', ui/fleet.js): [cue, ms, strength]. */
const MENDED={
  yard:[['seaWood',240,.4]],
  forge:[['kindle',240,.6]],
  chart:[['bearing',420,.85]],
  beacon:[['gear',300,.55]],
  refuge:[['kindle',240,.65]],
  // The one great moment: the flame catches, then a deep bell opens over it.
  lamp:[['kindle',120,.9],['stoneLit',330,1]],
};
const PLACES=new Set(Object.values(VOICES).map(v=>v.at));

export function isleSound({ambience,sfx}={}) {
  let visit=null,look=null,stood=null;
  const known=id=>PLACES.has(id)?id:null;
  const tell=()=>ambience?.place({levels:ISLE_AIR,layer:isleBed,mix:isleMix(visit,look)});
  return {
    show(next) {
      visit=next;
      if('look' in next) {
        look=known(next.look);
        if(look!==stood) stood=null;
      }
      tell();
    },
    place(id) {
      const to=known(id);
      if(!visit) return;
      if(to && to!==stood) [0,260].forEach((ms,foot)=>sfx?.play(STEPS[to],ms,foot,.6));
      look=stood=to;
      tell();
    },
    mended(id) {
      if(!visit) return;
      // Nothing more can be mended at the lighthouse once its lamp is lit, so then it was the lamp.
      const what=id==='beacon' && visit.lamp?'lamp':id;
      for(const [cue,ms,strength] of Object.hasOwn(MENDED,what)?MENDED[what]:[]) sfx?.play(cue,ms,0,strength);
    },
    close() {
      if(!visit) return;
      visit=look=stood=null;
      ambience?.place(null);
    },
  };
}
