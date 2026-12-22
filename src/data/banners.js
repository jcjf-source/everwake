import { regionOf } from './archipelago.js';

/** Fly a single regional standard. One, three and six sworn outposts
 * earn its three ranks. Keep the honours on subsequent tides. */
export const BANNERS=[
  {name:'First light', colour:'#68d0b6', perk:n=>'Powder makes '+n*2+' less Wake.'},
  {name:'Heart of oak', colour:'#eabd6a', perk:n=>'Damage control restores '+n+' more hull.'},
  {name:'Winter star', colour:'#b5edff', perk:n=>'Weak-point hits grant '+n*2+' guard.'},
  {name:'Black chimney', colour:'#fb7e4b', perk:n=>'Opening broadside ignites the enemy for '+n+' rounds.'},
  {name:'Green pennant', colour:'#94c86e', perk:n=>'Bracing mends '+n+' hull.'},
  {name:'Last watch', colour:'#c1a7f8', perk:n=>'Extra crew for the first '+n+' rounds.'},
];
export const sworn=s=>s.sworn?.includes(s.shore);
export const honours=(s,i)=>(s.honours??[]).filter(port=>regionOf(port)===i).length;
export function bannerRank(s,i) {
  const count=honours(s,i);
  return count>=6?3:count>=3?2:count>=1?1:0;
}
export const colours=(s,i)=>s.banner===i ? bannerRank(s,i) : 0;
