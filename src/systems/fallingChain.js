/** The Leviathan swings the chains left hanging from the pillars. The
 * lane locks when the round begins. Unlike a shot it survives fog and
 * chain shot. One audible discharge sets the iron ringing for this round. */
import { submerged } from './navalIntents.js';

export const RESONANCE=6;
export const hasChain=b=>b.boss && (b.kind==='leviathan' ||
  b.rank>=2 && b.phase>=(b.rank>=4?1:2));

export function chainForecast(b,roll) {
  if(!hasChain(b)) return null;
  const lane=b.pos+(roll>>>20)%3-1;
  return {lane,rang:false};
}

export function chainAt(b) {
  if (!b?.falling || b.breach || submerged(b)) return null;
  const {lane,rang}=b.falling;
  const station=[b.pos-b.facing,b.pos,b.pos+b.facing].indexOf(lane);
  const power=4+b.rank+2*b.phase+(rang?RESONANCE:0);
  return {lane,rang,station,power,hit:station<0?0:power};
}

export function chainText(chain) {
  if(!chain) return '';
  const warning=chain.rang?'Ringing':'Loud +'+RESONANCE;
  return 'Chain falls on '+(chain.lane+1)+' · '+chain.power+' force · '+(chain.station<0?'Clear':warning);
}
