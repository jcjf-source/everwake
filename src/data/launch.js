/** A ship's launch ferries the landing party. Its benches limit the
 * number of experienced hands who can bring their skills ashore. */
export const LAUNCH=[
  {name:'Sheeted bow',silver:12,drills:1,benefit:'Choose a landing party.'},
  {name:'Second bench',silver:22,drills:2,benefit:'At company rank 3, draw an extra card each turn.'},
  {name:'Arms locker',silver:30,drills:2,benefit:'Unlock the second skill of each party.'},
  {name:'Surgeon’s chest',silver:40,drills:3,benefit:'Recover 5 extra health after beating a sentry.'},
  {name:'Armoured stern',silver:54,drills:3,benefit:'Unlock the final skill of each party.'},
  {name:'Six pairs of oars',silver:70,drills:4,benefit:'Play and keep one extra hand card per turn. Energy costs still apply.'},
];

export const PARTIES={
  shields:{name:'Shield crew',trade:'Stand on the gunwale',skills:[
    ['Guard with no Block for 3 extra Block.',{guardFirst:3}],
    ['Guard gives 2 more Ward. It also turns aside the next counter this turn.',{guardWard:2,guardParry:1}],
    ['After Guard the next ordinary hand card this turn costs 1 less and skips the card limit.',{guardFree:1}],
  ]},
  hooks:{name:'Boarding hooks',trade:'Get steel past a parry',skills:[
    ['The basic Attack ignores counters.',{attackReach:1}],
    ['Attack adds 2 Bleed to a fresh wound and sets up your next ordinary strike for 5 more damage this turn.',{attackBleed:2,attackEdge:5}],
    ['Use Attack and Guard in the same turn. Neither generates Glow. A weapon skill still uses both.',{bothHands:1}],
  ]},
  lamps:{name:'Lamp divers',trade:'Feed the light',skills:[
    ['Begin with 2 extra Focus. Guard gives 1 extra Glow.',{startFocus:2,guardGlow:1}],
    ['Weapon skills cost 1 less Glow, down to 1, and grant 4 Ward.',{skillCheap:1,skillWard:4}],
    ['Keep Glow when hurt. Each turn your next ordinary strike after a skill adds 2 damage per Glow, up to 8.',{steadyGlow:1,skillWick:2}],
  ]},
};

export const launchLimit=s=>s.season?6:Math.min(6,1+s.chains);
export const launchDrills=s=>LAUNCH.slice(0,s.launch??0).reduce((n,p)=>n+p.drills,0);
export const partyOf=s=>PARTIES[s.party??'shields'];
export const skillCount=s=>Math.ceil((s.launch??0)/2);
export const launchRules=s=>Object.assign(s.launch>=6?{cardsMore:1,keepMore:1}:{},
  ...partyOf(s).skills.slice(0,skillCount(s)).map(([,rules])=>rules));
