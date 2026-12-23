/** Progress is a view of discoveries already in the log. Finding a clue
 * before reading its story counts, and the guardian never replaces a
 * normal blockade or consumes somebody else's bounty. */
export const LEGENDS=[
  {
    title:'The last bell', target:'The Toll Collector', kind:'ghost', reward:'hook',
    start:'Three keepers rang a warning before the lighthouse went dark. A fourth bell answered from under the water.',
    steps:[
      ['gulls.0','A brass clapper lies among the pearls. A gull is scratched into its handle.'],
      ['bell-3','A ship’s bell is missing from the stern. The mounting still hums.'],
      ['pines-1','The raider carried a book of names. The last page lists the living.'],
    ],
    end:'You ring for the missing. Six doors swing open on Lantern Isle. The floors are deep in dust.',
  },
  {
    title:'The cutting line', target:'Nine Fathoms', kind:'queen', reward:'ribs',
    start:'Every raft on this coast was cut from the same tree. A ring of roots is pulling them back together.',
    steps:[
      ['rafts-3','A root threads itself through a child’s cradle, binding the planks.'],
      ['knot.3','Behind the gallows is an axe worn blunt from the inside.'],
      ['log-2','The line parts under your keel. The palace at the other end begins to turn.'],
    ],
    end:'A thousand knots work loose. For the first time in a generation the rafts can drift apart.',
  },
  {
    title:'Winter letters', target:'The White Envoy', kind:'siren', reward:'mirror',
    start:'Bottles wash up on the ice, every one addressed to a sailor lost next winter.',
    steps:[
      ['rink.0','The first bottle holds the reflection of a ship no one here has built.'],
      ['white-3','Under the ice, a bag of letters in your own hand.'],
      ['floe.3','One last message in the ice. “Sink the courier before the thaw.”'],
    ],
    end:'The last letter is blank. You fold it around a splinter of the courier’s sail.',
  },
  {
    title:'A city under steam', target:'The Kiln Tender', kind:'ironclad', reward:'quench',
    start:'The buried furnaces are warming up. Smoke curls through cracks in the stone of every hearth.',
    steps:[
      ['smoke-2','A brass whistle directs the bellows. Someone is still at the controls.'],
      ['stove.0','An apprentice left a map of the cooling pipes in a bed of ash.'],
      ['ore-3','A valve trembles at the bottom of the hold. The tender follows its beat.'],
    ],
    end:'You open the cold pipes. An arch of white steam curves from island to island.',
  },
  {
    title:'The salt orchard', target:'Orchard Mother', kind:'hydra', reward:'graft',
    start:'An empty skiff drifts in with fruit from the bottom of the sea. Every apple has a single bite taken out of it.',
    steps:[
      ['mint-3','A green branch is putting down roots inside a sealed barrel.'],
      ['vine.3','The orchard wall carries a tide mark higher than the tallest tree.'],
      ['fern-1','There is no blood on your spear. The sap runs back to its source.'],
    ],
    end:'The skiff returns with one cutting in a salt jar. The roots curl around your wrist.',
  },
  {
    title:'The seventh standard', target:'The Uncounted', kind:'admiral', reward:'pennant',
    start:'Six flags fly above the empty fleet. There are seven shadows on the water.',
    steps:[
      ['brass.0','A standard with the colours picked out. Its bearer was struck from the rolls.'],
      ['cross-2','The defeated captain salutes a patch of empty water.'],
      ['lace-3','The missing crew list has your whole company aboard. You sail to call the roll.'],
    ],
    end:'One by one, voices answer. The seventh flag lifts into the wind.',
  },
];
export const legendId=i=>'legend-'+i;
export const hasClue=(s,id)=>id.includes('.')?s.sites.includes(id):s.taken.includes(id);
export const revealed=(s,i)=>LEGENDS[i].steps.every(([id])=>hasClue(s,id));
export const legendFoe=s=>LEGENDS.find((_,i)=>s.quarry===legendId(i))?.target;
