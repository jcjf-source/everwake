import { HULLS, tierOf } from '../data/hulls.js';
import { SEAS } from '../data/archipelago.js';
import { COAST, DRIFTWOOD, GLASS, CINDER, VERDIGRIS, MOURNING,
  ECHO, HEAT, TOLL, VINE, TIMBER, shelterSide, reefCover, raftUp } from '../data/seaRules.js';

// The original lesson remains a fixed, repeatable duel. The six-sea
// voyage uses campaign hulls, with one card refit per pair of slots.
export const RIVALS=[
  {name:'Reef Hound',kind:'corsair',hp:36,power:0,bow:5,reach:243,turn:-33,run:149},
  {name:'Timber Queen',kind:'queen',hp:46,power:1,bow:7,reach:259,turn:-51,run:124},
  {name:'Glass Wraith',kind:'ghost',hp:58,power:3,bow:9,reach:293,turn:-18,run:157},
  {name:'Furnace Ship',kind:'ironclad',hp:74,power:5,bow:11,reach:274,turn:-64,run:119},
  {name:'Vine Reaver',kind:'raider',hp:86,power:6,bow:12,reach:290,turn:-26,run:163},
  {name:'Drowned Admiral',kind:'admiral',hp:110,power:8,bow:15,reach:312,turn:-43,run:174},
];

export const APPROACHES=[
  {id:'full',name:'Full sail',wake:42,text:'All hands ready.'},
  {id:'quiet',name:'Run quiet',wake:18,text:'One fewer hand on turn one.'},
  {id:'storm',name:'Squall',wake:64,text:'Loud shots add 6 more Wake.'},
];

export const HULL_TRAITS=[
  'Both Tacks cost 0 crew. Bow weapons deal +2 on stern hits.',
  'All sailing cards drawn from your deck cost 0 crew.',
  'Bow weapons deal +3 and shed 6 extra Wake on hit.',
  'Broadside deals +3 damage. Five crew in a squall.',
  'Start each turn with 4 guard. The fleet’s strongest hull.',
  'Five crew. Start each turn with 2 guard. Each loud shot makes 10 less Wake, down to 3.',
  'Five crew. Both Tacks cost 0 crew. Space for four treasures.',
];

const cardTraits={
  0:'Rally costs 0 crew. Boosted bow hits deal 2 extra damage.',
  1:'Helm cards drawn from your deck cost 0 crew.',
  6:'Five crew. Rally costs 0 crew. Space for four treasures.',
};
export const hullTraits=state=>(state.cardOrders && cardTraits[state.hullId]) || HULL_TRAITS[state.hullId];
export const finalSea=s=>s.voyage && s.sea===SEAS.length-1;
export const limitFor=s=>s.voyage?Math.min(s.sea,Math.floor(HULLS[s.hullId].slots/2)):4;
export const storm=s=>s.approach==='storm';
export const quiet=s=>s.approach==='quiet';
export const crewFor=s=>{
  const h=HULLS[s.hullId];
  const total=h.crew+Number(!!h.stormHand && storm(s))-Number(quiet(s) && s.round===1);
  const extra=s.fit?Number(!!s.fit.mods.flag)+Number(s.round<=s.fit.watch)+
    (s.round===1?s.fit.crew:0)+(s.hp*2<s.maxHull?s.fit.moth:0):0;
  return 'ABCDEFGHIJKL'.slice(0,Math.min(12,total+extra)-Number(!!s.fit?.post));
};

export function deployment({hullId,sea,approach='full',voyage=false,campaign=false}) {
  const h=HULLS[hullId],r=RIVALS[sea],course=APPROACHES.find(a=>a.id===approach);
  if(!Number.isInteger(hullId) || !Number.isInteger(sea) || !h || !r || !course ||
    (voyage && !campaign && tierOf(hullId).chains>sea)) throw Error('Unavailable ship or sea');
  return {hullId,sea,approach,voyage,level:sea+1,maxHull:h.health,hp:h.health,
    maxFoe:r.hp,foe:r.hp,wake:course.wake,firepower:r.power,bow:r.bow,reach:r.reach};
}

export function crossingAdvice(sea,approach,cardOrders=false) {
  switch(sea) {
    case COAST: return cardOrders?'Your first card that grants guard each turn adds '+reefCover(approach==='quiet')+' extra guard.':
      'Turn left first on odd turns and right first on even turns for '+reefCover(approach==='quiet')+' guard.';
    case DRIFTWOOD: return 'The first hit each turn loses up to '+TIMBER+' damage. '+(approach==='quiet'?'Your quiet approach skips the first raft.':'Lead with a light shot or approach quietly.');
    case GLASS: return 'Loud shots add '+ECHO+' extra Wake until you land a bow shot this turn.';
    case CINDER: return 'Broadside hits for '+HEAT+' more. '+(approach==='storm'?'Rain cools the guns.':'It floods the guns after firing. Play a repair next or sail into a squall.');
    case VERDIGRIS: return 'Each fault left after bell IV restores '+VINE+' enemy hull. Repair before the salvo.';
    case MOURNING: return 'Leave one crew free on even turns or lose '+TOLL+' hull through guard. At 70 Wake the bell rings every turn.';
  }
}

export function liveRule(p) {
  const s=p.state;
  switch(s.sea) {
    case COAST: {
      if(s.cardOrders) return p.cover?'Reef cover +'+p.cover+' guard':'First guard card +'+reefCover(quiet(s));
      const side=shelterSide(s.round);
      return p.cover?'Reef cover +'+p.cover+' guard':p.events.some(e=>e.bend)?'Turn '+side+' first for cover':
        'Turn '+side+' first · +'+reefCover(quiet(s))+' guard';
    }
    case DRIFTWOOD: return !raftUp(s.round,quiet(s))?'Slipped past the first raft':p.absorbed!=null?
      'Raft broken · −'+p.absorbed+' on first hit':'First hit −4 · Minimum 1';
    case GLASS: return p.echo?'Echo +'+p.echo+' Wake'+(p.stilled?' · Now silent':' · Bow first'):p.stilled?'Echo silenced by bow hit':'Loud +18 Wake · Bow first';
    case CINDER: return storm(s)?'Broadside +5 · Rain cooled':p.events.some(e=>e.flood)?
      'Broadside +5 · Guns '+(p.events[3].faults.includes('guns')?'flooded':'repaired'):'Broadside +5 · Floods guns';
    case VERDIGRIS: return p.growth?'Vines heal foe +'+p.growth+' · Repair':'Each fault heals foe 4';
    case MOURNING: return p.toll?'Bell −6 hull · No crew free':p.ringing?'Bell · Leave 1 crew free':'Save 1 crew next turn';
    default: return '';
  }
}
