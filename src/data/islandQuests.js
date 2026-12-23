/** The promise you make in town determines a route on the actual island.
 * Numeric stops are the existing story sites. A defended stop can always
 * be taken by fighting, including after declining a cost or on an oath. */
import { LANDFALLS } from './landfalls.js';

const step=(at,action,line,test)=>({at,action,line,test});
const stories={
  tide:{
    title:'Knocking at Low Water', speaker:'Nell, fishwife', relic:'organ lung',
    plea:'“There’s a whole street under my stall. Hear that? Three knocks for a child. The bellows at the Windbreak could keep them breathing.”',
    land:{
      title:'Bring up the children', favour:'Oilskin coats', perk:'Start shore battles with 3 more Ward', rules:{startWard:3},
      pass:2, route:[
        step(2,'Lift the floor','Six small hands catch the rope. The eldest refuses to leave without the shop cat.'),
        step('boat','Ferry the families','Nell counts every head twice. A wet cat sleeps in your powder box.'),
      ],
      end:'Nell hangs the organ lung in the schoolhouse. For the first time, the children sleep through high tide.',
    },
    sea:{
      title:'Keep the street alive', favour:'Eel-leather seals', perk:'Stock 3 repair kits at docks instead of 2',
      pass:1, route:[
        step(1,'Seal the sluice','You bind the boards with lengths of black eelskin. The pounding gives way to laughter.','kit'),
        step('town','Prime the pumps','The market exhales. A man puts a tray of fresh oysters on the steps.'),
      ],
      end:'The drowned street draws breath with every wave. Shops open on both sides of the boards.',
    },
  },
  rafts:{
    title:'A Name on Every Rope', speaker:'Len, cradle keeper', relic:'birch roll',
    plea:'“The Queen buys names by the fathom. They’ve sawn ours out of the mill book. The children in the Long Cut still sing them.”',
    land:{
      title:'Adopt the nameless', favour:'Cradle knots', perk:'Guard grants 1 more Block ashore',rules:{guardPlus:1},
      pass:2, route:[
        step(1,'Find the foster list','Every household on the stilts has offered a bed. The first name is yours.','guard'),
        step(2,'Stop the cradle wheel','A tiny pair of boots drops out of the paddles. A second later someone starts to cry.'),
      ],
      end:'By the light of the roll, each new parent learns a name. A little voice calls you Captain.',
    },
    sea:{
      title:'Make a floating home', favour:'Cradle slings', perk:'Carry 5 extra cargo on every hull',
      pass:1, route:[
        step('boat','Unstep a spare spar','The carpenters carry the mast up the beach like a fallen king.'),
        step(1,'Brace the stilts','You lash old thwarts into a long dormitory that rides the swell.','kit'),
        step(0,'Gather the cradles','Len tethers each cradle to the others. No rope bears the whole weight.'),
      ],
      end:'Names unfurl across the sail of the first nursery ship. It follows the free boats out of the bay.',
    },
  },
  floe:{
    title:'Tomorrow’s Post', speaker:'Ivo, postmaster', relic:'silver signature',
    plea:'“I’ve just signed for my own death. Look at the date. If the boy in Mirror Keep can get my signature back, I could change the address.”',
    land:{
      title:'Deliver the warning', favour:'Second sight', perk:'Start shore battles with 1 more Focus',rules:{startFocus:1},
      pass:1, route:[
        step(2,'Read the ice road','Each footprint contains the last thing the walker saw. Ivo’s end at a postbag.'),
        step(1,'Redirect the parcel','The ink turns blue. A letter opener falls from a sack that was empty a moment ago.'),
      ],
      end:'The signature dries. Ivo tears up his will and writes to his daughter for the first time in ten years.',
    },
    sea:{
      title:'Send the letter to sea', favour:'Hush stamps', perk:'Shed 6 Wake after each sea victory',
      pass:2, route:[
        step(1,'Recover the black mailbag','One bag is heavy with all the words its senders never spoke.','guard'),
        step('boat','Pay the ferryman','The ferryman takes the letters. He doesn’t ask for a coin.'),
      ],
      end:'Every wave bears Ivo’s signature. The sea signs for the dead from now on.',
    },
  },
  flint:{
    title:'One Last Spark', speaker:'Otha, glass merchant', relic:'double die',
    plea:'“My last flint shows every soul lost in this strait. With the die at Red Anvil we can give them work again. On the hillside, or on your ship.”',
    land:{
      title:'Light the terraces', favour:'Ember blades', perk:'Basic attacks inflict 2 more Burn through Block',rules:{attackBurn:2},
      pass:2, route:[
        step(1,'Cut fireglass','The red panes sing in the tongs. A pair of grey hands helps you lift them.'),
        step(2,'Carry the live coal','The hands lead you upwards. Your sleeve smoulders, but every hearth has a flame.','health'),
        step('town','Open the shutters','The houses blink awake, one after another.'),
      ],
      end:'The double die stamps a sun into each pane. At night the dead come home to warm their hands.',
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
    title:'A Shadow to Wear', speaker:'Mara, salt dyer', relic:'copper fruit',
    plea:'“Our shadows took root in the dye. They’ll flower at Copper Head. Pick the first fruit before it learns to scream.”',
    land:{
      title:'Give the shadows bodies', favour:'Thorn thread', perk:'Basic attacks start 2 more Bleed on unbleeding foes',rules:{attackBleed:2},
      pass:1, route:[
        step(0,'Draw out the silhouettes','Six dark shapes climb out hand over hand. They flex fingers made of water.'),
        step(1,'Sew the first skins','Each needle has to go through your own shadow first.','health'),
      ],
      end:'Six new people share the fruit. None resemble the dyers who cast them.',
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
    title:'The Last Muster', speaker:'Senn, seamstress', relic:'empty bowl',
    plea:'“The Admiral takes a sailor for every name I sew. The monks of Keel Abbey know how to feed an empty place. Bring me their bowl.”',
    land:{
      title:'Unpick the muster', favour:'Unwritten names', perk:'Block cards and Guard give 1 more Block ashore',rules:{blockPlus:1},
      pass:2, route:[
        step(1,'Lower the standard','The sentries salute a flag that is already in the mud.','guard'),
        step(2,'Pull the black thread','Each name stings your hands as it comes away. Somewhere a drum stops.','health'),
      ],
      end:'Senn burns the thread in the bowl. The Admiral calls the roll until his voice gives out.',
    },
    sea:{
      title:'Raise a false company', favour:'Empty colours', perk:'Start sea battles with 4 more Guard',
      pass:1, route:[
        step(0,'Cut a hundred blanks','Senn gives you the parts of the flag where no names have ever been sewn.'),
        step('boat','Dress the rigging','Every stay flies a strip of blank linen. It looks like a fleet at anchor.'),
        step(1,'Signal the relief','A trumpet answers from behind the moon. The whole yard marches out to meet it.'),
      ],
      end:'Senn strikes the bowl. A hundred empty coats report for duty aboard your ship.',
    },
  },
};

export const QUESTS=LANDFALLS.map((pair,region)=>({...pair,region,...stories[pair.town]}));
export const questAt=id=>QUESTS.find(q=>q.town===id || q.deep===id);
export const progressAt=(s,q)=>s.isles?.[q.town]??{choice:null,step:0,haul:0};
export function earned(s,q) {
  const {choice,step,haul}=progressAt(s,q);
  return haul && (choice==='sea' || choice==='land') && step===q[choice].route.length ? choice : null;
}
export const seaGift=(s,town)=>!!s.isles?.[town] && earned(s,questAt(town))==='sea';
export const cacheSilver=q=>10+q.region*5;
