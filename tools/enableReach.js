/** Opt in only in the coast simulations, chart and dedicated browser checks. */
import { registerReach } from '../src/world/zones.js';
import * as coast from '../src/world/reach.js';

registerReach(coast, null, null, null, null, true);
