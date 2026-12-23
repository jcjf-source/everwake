import { POSTS } from './roles.js';

// Boarding orders live on the ship. They never enter a draw, prize or
// saved build. Only one party can cross in an entire encounter.
const party=(id,name,station,cost,icon,harm,effect,text,extra)=>({
  id,name,station,cost,icon,harm,effect,text,suit:'Crew',school:'watch',rarity:'ship',board:true,...extra,
});
export const PARTIES=[
  party('cutRig','Cut the stays','bow',1,'chain',4,'4 hit · Stop fire',
    'Bow crew cut the rigging. Deal 4 and cancel enemy fire and any wind-up this turn.',{suppress:true}),
  party('kegRaid','Powder raid','guns',2,'barrel',18,'18 hit · Loud',
    'Gunners torch the magazine. Deal 18 through armour. The enemy can still fire.',{noise:18}),
];
export const PARTY_IDS=PARTIES.map(c=>c.id);
export const shipTarget=kind=>['corsair','ghost','raider','queen','ironclad','admiral'].includes(kind);
export const canBoard=state=>!!state.rival?.strike && shipTarget(state.rival.kind) && !state.boarded;
// A weapon opens a crossing for the rest of this hand. Hooked carries
// that opportunity into the next one. Posting a sailor or fitting the
// grapnel lets the player lead with a party.
export const boardReady=(state,shots=[])=>!!(state.mark==='hooked' || state.fit?.post==='deck' ||
  state.fit?.mods?.grapple || shots.some(e=>e.dealt));
export const boardReach=state=>(state.mark==='hooked'?155:110)+(POSTS[state.fit?.post]?.reach??0)+
  (state.fit?.mods?.grapple?50:0);
