/** A clue in the ruins opens two routes on the actual island.
 * Numeric stops are the existing story sites. A defended stop can always
 * be taken by fighting, including after declining a cost or on an oath. */
import { LANDFALLS } from './landfalls.js';

const step=(at,action,line,test)=>({at,action,line,test});
const stories={
  tide:{
    title:'Knocking at Low Water', clue:'An unlit lantern swings under the broken span.', relic:'organ lung',
    trace:'A lantern just like yours. Through the boards a wanderer whispers, “I’m Nell. Halfway down the stair my lantern lost its glow. I’ve been waiting for another light.”',
    land:{
      title:'Haul Nell up by rope', favour:'Oilskin coats', perk:'Start shore battles with 3 more Ward', rules:{startWard:3},
      pass:2, route:[
        step(2,'Lever up the floor','Nell ties the rope around her lantern. You have to send the line down twice.'),
        step('boat','Walk Nell to the ship','She walks close behind you, one hand in the spill of your light.'),
      ],
      end:'Nell sews the lung into the lining of your coats. In deep water they breathe for you.',
    },
    sea:{
      title:'Drain a way out for Nell', favour:'Eel-leather seals', perk:'Stock 3 repair kits at docks instead of 2',
      pass:1, route:[
        step(1,'Seal the sluice','You bind the boards with strips of eelskin. Nell calls out the falling waterline.','kit'),
        step('ruin','Prime the pumps','Nell climbs out, still clutching the cold lantern. She follows your glow aboard.'),
      ],
      end:'Nell fits the organ lung to the bilge pump. It sighs in its sleep like a great dog.',
    },
  },
  rafts:{
    title:'A Name on Every Rope', clue:'A wreck hangs in a cradle of ropes.', relic:'birch roll',
    trace:'The crew cut their names into the keel before they sank. Half of each name went down with the ship. A scrap of birch bark carries the other half.',
    land:{
      title:'Bury the keel', favour:'Cradle knots', perk:'Guard grants 1 more Block ashore',rules:{guardPlus:1},
      pass:2, route:[
        step(1,'Free the anchor ropes','The severed ends twist themselves into mourning knots.','guard'),
        step(2,'Lower the keel','A bed of sawdust receives the wreck without a sound.'),
      ],
      end:'You lay the roll in the cut. Roots lace the keel shut. Each knot in the wood bears a whole name.',
    },
    sea:{
      title:'Give the keel to the sea', favour:'Cradle slings', perk:'Carry 5 extra cargo on every hull',
      pass:1, route:[
        step('boat','Bring a spare spar','Your crew carries the spar up the beach. They have fallen into step.'),
        step(1,'Brace the stilts','The sling holds. The old keel lifts clear of the mud.','kit'),
        step(0,'Cut the cradle loose','The tide slips under the wreck. Something tugs the rope from your hand.'),
      ],
      end:'You read the names from the roll. Far astern, an empty ship raises sail.',
    },
  },
  floe:{
    title:'Tomorrow’s Post', clue:'The wind turns a brass vane on a roofless tower.', relic:'silver signature',
    trace:'A mailbag frozen to the post holds a single letter. Your own hand describes the sinking of your ship. Tomorrow. There is still time to change the address.',
    land:{
      title:'Deliver the warning', favour:'Second sight', perk:'Start shore battles with 1 more Focus',rules:{startFocus:1},
      pass:1, route:[
        step(2,'Read the ice road','Each footprint contains the last thing the walker saw. The nearest pair are full of stars.'),
        step(1,'Redirect the letter','You address it to yourself on the morning you first set out. The ink turns blue.'),
      ],
      end:'As the signature dries, you remember opening this letter at the sanctuary.',
    },
    sea:{
      title:'Send the letter to sea', favour:'Hush stamps', perk:'Shed 6 Wake after each sea victory',
      pass:2, route:[
        step(1,'Recover the black mailbag','One bag is heavy with all the words its senders never spoke.','guard'),
        step('boat','Sink the bag','You tie it to the lead line. The weight falls away before it touches bottom.'),
      ],
      end:'Your signature runs along the crest of every wave. By noon you can no longer write it.',
    },
  },
  flint:{
    title:'One Last Spark', clue:'A single red seam runs through the cold kiln.', relic:'double die',
    trace:'Soot preserves the outlines of the last shift. Strike the flint and for a heartbeat their hands are solid. The die at Red Anvil could fix them in glass.',
    land:{
      title:'Temper the lost blades', favour:'Ember blades', perk:'Basic attacks inflict 2 more Burn through Block',rules:{attackBurn:2},
      pass:2, route:[
        step(1,'Cut fireglass','The red panes sing in the tongs. A pair of grey hands helps you lift them.'),
        step(2,'Carry the live coal','The hands lead you up the steps. Your sleeve begins to smoulder.','health'),
        step('ruin','Open the draught','A thin white flame runs up the edge of every blade in the ash.'),
      ],
      end:'The die leaves a thumbprint in each blade. A dead hand steadies yours when you strike.',
    },
    sea:{
      title:'Cast a ship’s skin', favour:'Fireglass scales', perk:'Raise maximum hull by 4',
      pass:1, route:[
        step(2,'Roll the ingots down','Hollow footsteps keep pace with the rolling iron.','guard'),
        step('boat','Lay out the scales','The dead work the rivets from the far side of the hull.'),
      ],
      end:'Under the double die the glass bends like chain mail. A ghostly watch walks the deck.',
    },
  },
  mint:{
    title:'A Shadow to Wear', clue:'Vines turn the beam of a loom half buried in salt.', relic:'copper fruit',
    trace:'Five shadows lie at the bottom of a dye pool. As you lean over them a sixth peels away from your feet. The roots lead all the way to Copper Head.',
    land:{
      title:'Stitch the shadows back', favour:'Thorn thread', perk:'Basic attacks start 2 more Bleed on unbleeding foes',rules:{attackBleed:2},
      pass:1, route:[
        step(0,'Draw out the silhouettes','Five dark shapes climb out hand over hand. They flex fingers made of water.'),
        step(1,'Sew the first skins','Each needle has to go through your own shadow first.','health'),
      ],
      end:'You split the fruit with a needle. Five shadows flit away across the water. Yours holds fast.',
    },
    sea:{
      title:'Weave a living sail', favour:'Grafted canvas', perk:'Recover up to 2 hull after each sea victory',
      pass:2, route:[
        step(2,'Cut the canvas loose','The cloth stretches towards your knife like a cat.','kit'),
        step(1,'Steep it in brine','You pull a green sail from the vat. Its veins are full of seawater.','guard'),
        step('boat','Bend on the sail','A shadow runs up the mast and stitches the sail in place.'),
      ],
      end:'A copper pip sprouts in every seam. The new sail knots its own wounds shut.',
    },
  },
  brass:{
    title:'The Last Muster', clue:'A torn standard snaps above a field of rusted swords.', relic:'empty bowl',
    trace:'A sailor’s name in every stitch. Each time the drum sounds, one more name vanishes. An empty bowl from Keel Abbey could take their place.',
    land:{
      title:'Unpick the muster', favour:'Unwritten names', perk:'Block cards and Guard give 1 more Block ashore',rules:{blockPlus:1},
      pass:2, route:[
        step(1,'Lower the standard','The sentries salute a flag that is already in the mud.','guard'),
        step(2,'Pull the black thread','Each name stings your hands as it comes away. Somewhere a drum stops.','health'),
      ],
      end:'You burn the thread in the bowl. The Admiral calls the roll until his voice gives out.',
    },
    sea:{
      title:'Raise a false company', favour:'Empty colours', perk:'Start sea battles with 4 more Guard',
      pass:1, route:[
        step(0,'Cut a hundred blanks','You cut the parts of the flag where no names have ever been sewn.'),
        step('boat','Dress the rigging','Every stay flies a strip of blank linen. It looks like a fleet at anchor.'),
        step(1,'Signal the relief','A trumpet answers from behind the moon. The whole yard marches out to meet it.'),
      ],
      end:'You strike the bowl. A hundred empty coats report for duty aboard your ship.',
    },
  },
};

export const QUESTS=LANDFALLS.map((pair,region)=>({...pair,region,...stories[pair.ruin]}));
export const questAt=id=>QUESTS.find(q=>q.ruin===id || q.deep===id);
export const progressAt=(s,q)=>s.isles?.[q.ruin]??{choice:null,step:0,haul:0};
export function earned(s,q) {
  const {choice,step,haul}=progressAt(s,q);
  return haul && (choice==='sea' || choice==='land') && step===q[choice].route.length ? choice : null;
}
export const seaGift=(s,ruin)=>!!s.isles?.[ruin] && earned(s,questAt(ruin))==='sea';
export const cacheSilver=q=>10+q.region*5;
