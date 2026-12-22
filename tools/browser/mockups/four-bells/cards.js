// Each card is a pair. Reserving either face commits the whole card.
export const CREW='ABCD';
export const BELLS=['I','II','III','IV'];
export const STATIONS={helm:'Helm',guns:'Guns',bow:'Bow'};
export const FAULT={helm:'Jammed',guns:'Flooded',bow:'Snared'};
export const REFITS=[
  {id:'drill',name:'Veteran gunners',icon:'cannon',effect:'Broadside costs 1 crew and deals 12 damage instead of 9.'},
  {id:'winch',name:'Barbed iron',icon:'harpoon',effect:'Harpoon deals 10 instead of 7. Reach increases from 252 to 302 m.'},
  {id:'pumps',name:'Chain pumps',icon:'pump',effect:'Each repair restores 3 extra hull. Emergency repairs still use a bell.'},
  {id:'tiller',name:'Long tiller',icon:'wheel',effect:'Steer up to 65° either way instead of 42°. Turn cards still add their full bend.'},
];
export function fittings(upgraded=false) {
  return Object.fromEntries(REFITS.map(({id})=>[id,upgraded]));
}

export const CARDS={
  bilge:{name:'Below decks',art:'pump',pair:['pump','run']},
  powder:{name:'Powder keg',art:'barrel',pair:['charge','port']},
  broad:{name:'Gun deck',art:'cannon',pair:['guns','reef']},
  whaler:{name:'Whaler',art:'harpoon',pair:['iron','star']},
  bulwark:{name:'Breakwater',art:'brace',pair:['brace','slip']},
  carpenter:{name:'Shipwright',art:'repair',pair:['mend','rush']},
  lantern:{name:'Dead lights',art:'lamp',pair:['hush','port']},
  net:{name:'Chain shot',art:'chain',pair:['snare','swerve']},
  watch:{name:'Night watch',art:'moon',pair:['screen','port']},
  tide:{name:'Flood tide',art:'wave',pair:['flush','surge']},
  gales:{name:'Black squall',art:'storm',pair:['charge','haul']},
  mast:{name:'Foremast',art:'sail',pair:['brace','bear']},
};

// The two weapon cards live on deck. Deal three support cards without
// replacement. Fixed shuffles keep replays and refit comparisons fair.
const support=Object.keys(CARDS).filter(id=>!['broad','whaler'].includes(id));
function deal(cycle) {
  const pack=support.slice();
  if(cycle===0) return pack;
  let seed=179+cycle;
  for(let i=pack.length-1;i>0;i--) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const j=seed%(i+1);
    [pack[i],pack[j]]=[pack[j],pack[i]];
  }
  // Two packs can share a hand. Move repeats later in the new pack
  // rather than silently dropping a card at the shuffle boundary.
  const shared=cycle*pack.length%3;
  if(shared) {
    const previous=deal(cycle-1).slice(-shared);
    for(let i=0;i<3-shared;i++) {
      if(!previous.includes(pack[i])) continue;
      const j=pack.findIndex((id,j)=>j>=3-shared && !previous.includes(id));
      [pack[i],pack[j]]=[pack[j],pack[i]];
    }
  }
  return pack;
}
export function hand(round) {
  const offset=(round-1)*3;
  const cycle=Math.floor(offset/support.length);
  const from=offset%support.length;
  const row=deal(cycle).slice(from,from+3);
  if(row.length!==3) row.push(...deal(cycle+1).slice(0,3-row.length));
  return [row[0],row[1],'broad','whaler',row[2]];
}

const action=(name,icon,effect,properties)=>({name,icon,effect,cost:1,...properties});
const turn=(name,bend,cooling=0)=>action(name,bend<0?'left':'right',
  Math.abs(bend)+'° '+(bend<0?'port':'stbd')+(cooling?' · −'+cooling+' Wake':''),
  {bend,noise:-cooling,station:'helm'});
const trim=(name,extra)=>action(name,extra>0?'sail':'anchor',
  (extra>0?'+':'−')+Math.abs(extra)+' m per bell',{extra,station:'helm'});

export function commands(rig) {
  const restore=(rig.pumps?3:0);
  const shot=rig.drill?12:9,bolt=rig.winch?10:7;
  return {
    guns:action('Broadside','cannon',shot+' hit · +27 Wake',
      {cost:rig.drill?1:2,power:shot,range:322,half:31,station:'guns',noise:27}),
    iron:action('Harpoon','harpoon',bolt+' hit · −9 Wake',
      {power:bolt,range:rig.winch?302:252,half:51,station:'bow',noise:-9}),
    charge:action('Double charge','barrel','+4 next hit',{bonus:4}),
    brace:action('Brace','brace','Block 10 hull',{guard:10}),
    screen:action('Take cover','brace','Block 6 · −12 Wake',{guard:6,noise:-12}),
    hush:action('Douse powder','wave','−34 Wake',{noise:-34}),
    snare:action('Foul their guns','chain','Block 8 · +2 next hit',{guard:8,bonus:2}),
    pump:action('Pump out','pump','Fix one · +'+(2+restore)+' hull',{heal:2+restore,fix:1}),
    mend:action('Mend hull','repair','Fix one · +'+(4+restore)+' hull',{heal:4+restore,fix:1}),
    flush:action('Clear deck','pump','Fix all · −10 Wake',{heal:restore,fix:3,noise:-10}),
    patch:action('Patch','repair','Repair station',{heal:restore,fix:1}),
    port:turn('Hard port',-54),star:turn('Hard starboard',54),
    slip:turn('Slip away',-26,15),swerve:turn('Swing out',36,12),
    haul:turn('Haul round',-72),bear:turn('Bear off',-42,9),
    run:trim('Full sail',14),reef:trim('Reef sails',-17),rush:trim('Catch wind',19),surge:trim('Ride swell',12),
  };
}

export const blank=()=>[null,null,null,null];
export const initial=(round=1)=>({course:round===1?-24:-20,slots:blank()});
export const pick=(card,face)=>({card,id:CARDS[card].pair[face]});
export const patch=station=>({id:'patch',station});
export const put=(o,index,item)=>{
  const slots=o.slots.map(x=>item?.card && item.card===x?.card?null:x);
  slots[index]=item;
  return {...o,slots};
};
export function swap(o,a,b) {
  const slots=o.slots.slice();
  [slots[a],slots[b]]=[slots[b],slots[a]];
  return {...o,slots};
}

// A tap on the opposite half switches the existing bell in place.
// An explicit drop can move the card to another bell instead.
export function choose(order,focus,card,face,drop) {
  const item=pick(card,face);
  const old=order.slots.findIndex(e=>e?.card===card);
  const remove=drop===undefined && old>=0 && order.slots[old].id===item.id;
  const index=drop??(old>=0?old:focus);
  const next=put(order,index,remove?null:item);
  const empty=[1,2,3].map(n=>(index+n)%4).find(i=>!next.slots[i]);
  return {order:next,index,focus:remove?index:empty??index,remove};
}
