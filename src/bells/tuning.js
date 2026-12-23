import { HULL_CARDS } from './equipment.js';

// A secure outpost brings a shipwright to the fleet. One of a hull's two
// cards can be tuned at a time. These are changes to the supplied card,
// never a second design, a bonus copy or a prize in the captain's six.
export const canTune=s=>!!s.bells && (s.season>0 || s.sites.some(id=>id.endsWith('.3')));
export const tuneFits=(s,id,hullId=s.hullId)=>id===undefined || id===null ||
  (canTune(s) && HULL_CARDS[hullId].cards.some(card=>card.id===id));

const changes={
  veilTurn:{
    note:'1 → 0 crew. Gain 4 guard.',
    cost:0,guard:4,effect:'Left · 4 guard · +4',
    text:'Left 45°. Lose 10 Wake. Gain 4 guard. Next hit +4.',
  },
  bullseye:{
    note:'7 → 10 base damage. Widen the bow arc from 68° to 100°.',
    power:10,half:50,effect:'{power} · Stern +10',
    text:'Wide bow {power} out to 344 m. Add 10 on a stern hit.',
  },
  crossfire:{
    note:'6 → 9 base damage. A hit saves 1 crew on the next paid order this turn.',
    power:9,hit:{assist:1},effect:'{power} · Turn +8 · Assist',
    text:'Side {power}. Add 8 after turning. A hit gives a crew assist.',
  },
  reefSkip:{
    note:'6 → 10 guard. Silence the next powder shot this turn.',
    guard:10,silence:1,effect:'Right · 10 · Silent',
    text:'Right 104°. Speed +10. Gain 10 guard. Silence next shot.',
  },
  towline:{
    note:'5 → 8 base damage. A hit adds 10 to the next hit instead of 6.',
    power:8,hit:{bonus:10},effect:'{power} · Next +10',
    text:'Bow {power} out to 307 m. On hit, next hit +10.',
  },
  dive:{
    note:'1 → 0 crew. Gain 5 guard even in loud water.',
    cost:0,guard:5,effect:'Right · 5 · Quiet +7',
    text:'Right 80°. Gain 5 guard. At 30 Wake or less, next hit +7.',
  },
  stormPump:{
    note:'1 → 0 crew. Clear two faults instead of one.',
    cost:0,fix:2,effect:'Fix two · Hot +8',
    text:'Fix two. Heal {heal}. At 60+ Wake, next hit +8.',
  },
  aftershock:{
    note:'Follow-up damage +10 → +15. A hit saves 1 crew next turn.',
    then:{power:15},hit:{next:{assist:1}},effect:'{power} · Guns +15 · Bank',
    text:'Side {power}. Add 15 after guns. Hit banks a crew assist.',
  },
  ironWall:{
    note:'1 → 0 crew. Start the next turn with 6 extra guard.',
    cost:0,next:{guard:6},effect:'8 guard · +4 · Bank 6',
    text:'Gain 8 guard. Next hit +4. Bank 6 guard for next turn.',
  },
  ironTeeth:{
    note:'2 → 1 crew. 11 → 14 base damage.',
    cost:1,power:14,
  },
  smokeVeil:{
    note:'4 → 10 guard. Silence two powder shots instead of one.',
    guard:10,silence:2,effect:'Silence 2 · 10 guard',
    text:'Silence the next two powder shots. Gain 10 guard.',
  },
  lanternRaid:{
    note:'8 → 12 base damage. Extend reach from 270 m to 330 m.',
    power:12,range:330,text:'Wide side {power} to 330 m. Add 9 at 30 Wake or less.',
  },
  fleetSignal:{
    note:'Next hit +3 → +6. Bank two crew assists instead of one.',
    bonus:6,next:{assist:2},effect:'+6 · Bank 2 assists',
    text:'Next hit +6. Save 1 crew on two paid orders next turn.',
  },
  countermarch:{
    note:'1 → 0 crew. Carry 10 guard into next turn instead of 6.',
    cost:0,next:{guard:10},effect:'Left · 5 · Bank 10',
    text:'Turn left 101°. Gain 5 guard and start next turn with 10.',
  },
};

const orderNotes={
  bullseye:'7 → 10 base damage. Boost for extra damage.',
  lanternRaid:'8 → 12 base damage. At 30 Wake or less, deal 9 more.',
  dive:'1 → 0 crew. 3 → 5 guard.',
};
export const tuningNote=(id,cardOrders=false)=>cardOrders===true && orderNotes[id] || changes[id].note;
export function tuneCard(card) {
  const {note,...rules}=changes[card.id];
  Object.assign(card,rules,{tuned:true});
}
