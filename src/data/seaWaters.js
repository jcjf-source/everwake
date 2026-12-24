/** What the open water itself does in each of the six seas, in the order of
 * seaRules.js. `noise`: miles sailed per point of Wake at full sail. `hear`:
 * how far a marked patrol hears full sail below 70 Wake. `squall`: how strong
 * the front must be before it rains (lower is wetter). `lightning`: whether a
 * thunderhead can strike. `line` is said on entering, and again on the chart. */
import { COAST, DRIFTWOOD, GLASS, CINDER, VERDIGRIS, MOURNING } from './seaRules.js';

const sea=(line,rule={})=>Object.freeze({line,noise:6,hear:1,squall:1.02,lightning:true,...rule});
export const WATERS=[];
WATERS[COAST]=sea('Home water. Patrols hear you at 1 nm.');
WATERS[DRIFTWOOD]=sea('Raiders in the wreckage. Patrols hear you at 2 nm.',{hear:2});
WATERS[GLASS]=sea('Sound carries. No lightning, but +1 Wake every 2 nm.',{noise:2,lightning:false});
WATERS[CINDER]=sea('Sail into the rain. More squalls here, and they cool the guns.',{squall:.62});
WATERS[VERDIGRIS]=sea('Kelp drags at a broken ship. Mend faults or gain 2 Wake a mile in it.');
WATERS[MOURNING]=sea('Nothing moves but you. No squalls. Patrols hear you at 2 nm.',{squall:Infinity,hear:2});
