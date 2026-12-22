/** The six charted seas, in archipelago order. Encounter difficulty can
 * rise on an escort or a later tide without changing the local water. */
export const COAST=0, DRIFTWOOD=1, GLASS=2, CINDER=3, VERDIGRIS=4, MOURNING=5;
export const ECHO=18, HEAT=5, TIMBER=4, VINE=4, TOLL=6;

export const shelterSide=round=>round%2===1?'left':'right';
export const reefCover=quiet=>quiet?5:3;
export const raftUp=(round,quiet)=>round>1 || !quiet;
export const timberLoss=hit=>Math.min(TIMBER,Math.max(0,hit-1));
export const regrowth=(faults,missing)=>Math.min(VINE*faults,missing);
export const tollDue=(round,wake)=>round%2===0 || wake>=70;

export const SEA_RULES=[
  { name:'Reef cover', tactic:'Shift first towards cover for 3 guard. Cover alternates from port to starboard each round.',
    approach:'Approach under quiet sail to make it 5 guard.' },
  { name:'Timber wall', tactic:'Rafts absorb up to 4 damage from the first hit each round. Lead with a light shot.',
    approach:'Arrive under quiet sail to slip past the first raft.' },
  { name:'Glass echo', tactic:'Each loud shot adds 18 extra Wake until a harpoon hits this round.',
    approach:'Full sail gains 1 Wake every 3 miles here. Run quiet to lower it.' },
  { name:'Furnace wind', tactic:'Broadside hits for 5 extra damage, then floods your guns. Save a hand to mend them.',
    approach:'Fight in a squall to cool the guns and keep the bonus.' },
  { name:'Blood vines', tactic:'Before the enemy strikes, each damaged station heals them for 4. Mend faults before ending the round.',
    approach:'Damaged ships stir up 2 extra Wake per mile in kelp at full sail.' },
  { name:'The last bell', tactic:'On even rounds, leave one crew free or lose 6 hull through guard.',
    approach:'At 70 Wake the bell rings every round. Quiet the ship before committing.' },
];
