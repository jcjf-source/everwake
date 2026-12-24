import { CLOSINGS } from './islandClosings.js';
import { KEEPER_NOTES } from './keeperNotes.js';
import { DEEDS } from './islandDeeds.js';

/** Each landing tells its own short story. The first stop can be taken
 * as a supply cache or, before any sentry falls, a voluntary oath. The
 * task named fourth is the oath’s name on an island with a ruin, a dungeon,
 * an officer or a captain, and the deed’s on the others (islandDeeds.js).
 * `close` takes the place of the opening line once the island is secure:
 * on the first coast the keepers’ notes do that. */
const tales = [
  ['gulls','Pearl beds','A rowboat tugs at its painter. A girl’s net full of bright shells hangs over the side. Seaweed has grown through the oarlocks.','Tow the boat under fire',0,'Salt chapel','Watch fire','Beacon court'],
  ['pines','Bellows grove','The trees here bend towards an old wind organ. One pipe still holds a breath of poisoned air.','Carry the poisoned pipe',1,'Sawyer’s blind','Bentwood stair','Wind organ'],
  ['tide','Drowned stalls','Empty stalls show through the water at low tide. Something knocks three times on the underside of the boards.','Fight knee-deep in the ebb',2,'Eel pens','Weigh house','Sunken arcade'],
  ['moss','Root cradle','A living boat has started to grow around an adze. A wanderer called Tamsin digs at the ribs with the handle of a cold lantern.','Haul the boat up the beach',3,'Adze stone','Green flue','Living dry dock'],
  ['steps','Pilgrim’s well','Salt has taken the shape of a barefoot procession. Only one pair of footprints comes back down the stairs.','Walk in the pilgrims’ tracks',4,'Offering stair','Salt door','Hundredth step'],
  ['bell','Toll house','The bell rope is knotted once for each wreck below. As you count, a new knot tightens by itself.','Silence the warning bell',5,'Clapper pit','Sounder’s walk','Belfry'],
  ['crown','Keeper’s table','The beacon keepers left their stew on the fire. Six heavy chains run from their empty seats into the surf.','Break the first chain by hand',0,'Tide chamber','King’s wall','Crown lantern'],

  ['rafts','Keel cradle','The timbers of an enormous ship hang from the cliffs by ropes as fine as hair. A name slips out of your head each time a strand breaks.','Carry the anchor ashore',3,'Broken stilts','Floating mill','Cradle moorings'],
  ['oar','Ferryman’s stool','The ferryman’s stool has rotted away. His reflection still sits there, watching the empty ferry come in.','Take the empty ferry',4,'Blade shrine','Oar shed','Far landing'],
  ['tar','Black cistern','A dark lantern floats in the black pitch. Fenn, a wanderer in a tarred coat, is trying to hook it with a crooked nail.','Walk the smoking causeway',1,'Pitch kiln','Drum tower','Smuggler’s drain'],
  ['spar','Keel school','Every tooth in the saw is human. Someone has filed them into dovetails to fit the empty jaw on the wall.','Break the master’s saw',0,'Woodworker’s vice','Splinter bridge','Master’s loft'],
  ['log','Hauler’s camp','A single saw cut divides the island from end to end. Daylight falls through the wood in pinpricks onto two enormous nameboards.','Make the crossing on a rope',2,'Sawdust lane','Crosscut','Hollow heart'],
  ['knot','Rope garden','The nooses have been knotted into a ladder. It sways under a weight you cannot see.','Stand watch without a torch',5,'Lime pit','Rigger’s yard','Old gallows'],
  ['court','Splinter throne','The throne is built from the figureheads of missing ships. Their mouths open together when the queen speaks.','Stand before the court',0,'Petition hall','Carved jury','Queen’s stern'],

  ['floe','Drifting post','Tomorrow’s date is stamped on the ice. A seal splits open at the sound of your name.','Deliver the cold letter',4,'Parcel shed','Ice road','Last collection'],
  ['rink','Frozen bath','Every mirror in the keep is turned to the wall. A small hand squeaks against the silver from the inside.','Turn the mirrors round',5,'Frosted arch','Silver gallery','Looking glass'],
  ['white','White cairn','A cracked hourglass breathes under a mound of white stones. With each breath a grain of sand climbs the glass.','Dig it out in the storm',1,'Frostbite hollow','Burial ridge','Hour mound'],
  ['gale','Weather vane','The weather vane points straight down. Brass lightning rods have started growing roots into the ice.','Take down the lightning rods',0,'Brass roof','Thunder stair','Eye attic'],
  ['spire','Broken lift','A pulley still rises into the clouds above a tower sliced in half. Something rings for service at the top.','Climb the cables',3,'Lower winch','Bird scaffold','Broken crown'],
  ['snow','Letter box','Orra came down in a diving bell. She taps her unlit lantern against the ice. An answer comes from the far side of the sky.','Follow the knocking in silence',5,'Courier’s hut','Ice chapel','Winter lantern'],
  ['choir','Cantor’s chair','A choir stands trapped in clear ice. A crack runs through every open mouth and joins a frozen wave.','Cross the cracking wave',2,'Bass choir','Treble choir','Conductor’s rail'],

  ['slag','Warm shallows','A line of tiny shoes stands at the edge of a lake of molten glass. Smoke is rising from a hatch on the far bank.','Lift the burning hatch',1,'Ash ladders','Glass bank','Slag gates'],
  ['flint','Cracked hearth','Two loose flints strike together in the surf. For an instant every wreck in the harbour has a crew.','Guard the last spark',2,'Cutting floor','Chisel stairs','Flint vault'],
  ['smoke','Chimney ward','Handprints climb the insides of the cold chimneys. Each trail ends in a neat circle of white ash.','Climb the soot trail',3,'Soot door','Air duct','Chimney pots'],
  ['anvil','Dented forge','Asha feeds the forge with the last of her powder. Even at white heat, the lantern she carried down stays dark.','Carry the spare powder dry',4,'Coal ramp','Tempering pool','Split anvil'],
  ['stove','Cold hearth','Someone drew a house in the ash around a cold stove. A spoon stirs an empty pot as the outlines fade.','Carry a coal through the ash',5,'Pantry','Red kitchen','Stone oven'],
  ['ore','Miner’s shrine','The last shift went down singing. A year of tally marks covers the lift. The voices are still on the first verse.','Take the night shift',1,'Chain lift','Blind seam','Copper cage'],
  ['kiln','Stoker’s bunk','The stokers left their cards face down beside the pressure gauge. A chalk arrow points well past its final mark.','Keep the pressure high',0,'Furnace mouth','Damper hall','Kiln heart'],

  ['fern','Fiddler’s grotto','A fiddle plays in a cage of roots. Its strings are made of the same things that hold the cliff together.','Hold the roots apart',3,'Green arch','Root tunnel','Fiddle stage'],
  ['copper','Bronze orchard','Someone has hammered a face into every fruit. They wrinkle with terror when a gull comes near.','Protect the nesting birds',0,'Patina stair','Bird blind','Copper canopy'],
  ['mint','Dye pools','Five sets of handprints ring the green pools. Their shadows drift to the bottom like leaves.','Fish out the shadows',2,'Vat row','Drying frame','Mint spring'],
  ['vine','Grafting shed','A wanderer called Holt has rooted his dark lantern in a pot of wet earth. Every night he prunes back the thorns.','Carry the thorn pot',1,'Sickle bend','Hanging walk','Graft stock'],
  ['fang','Snake basket','An empty basket rolls open. A dozen paths appear in the grass. One leads back to the harbour.','Trust the hidden path',4,'Scale shed','Venom steps','Fang gate'],
  ['coil','Turning wheel','A waterwheel keeps turning in a dry streambed. Its axle is winding a copper vine around the island.','Stop the wheel in the dark',5,'Spindle pier','Mill run','Winding drum'],
  ['maw','Seed vault','The orchard has a pulse. Beneath the deepest well a mouth opens wide enough to swallow the whole tree.','Plant a seed inside the maw',0,'Root cellar','Orchard wall','Bronze well'],

  ['keel','Abbey kitchen','The abbey doors have rusted shut. Through a crack you see a bowl for every drowned sailor. Another slides into place.','Carry the last tray',3,'Cloister','Silent refectory','Abbey crypt'],
  ['brass','Colour loft','A needle hangs from a salt-stiffened flag. The empty stitches bleed black ink.','Wear the stolen colours',0,'Signal yard','Brass rail','Parade ground'],
  ['vigil','Unlit camp','Venn has stood watch since his lantern lost its glow on the way down. He asks you to face the sea while he closes his eyes.','Keep the vigil',5,'Picket fire','Blind trench','Watchman’s post'],
  ['lace','Lace curtain','Inside the widow’s house, the curtains are knotted in the precise shape of the lost fleet. One thread is loose.','Follow the thread blindfolded',4,'Shroud room','Widow’s stair','Top window'],
  ['march','Drum field','The drums march inland without their players. Empty boots follow in perfect step behind them.','Walk against the march',2,'Drill line','Hollow square','Last drum'],
  ['cross','Duelling green','Two memorial swords have grown together at the hilts. Both bear the same date, a week from now.','Draw both blades',1,'First blood','Second’s mound','Sword cross'],
  ['fleet','Admiral’s desk','The Admiral has left the last page of the muster book open. A drop of ink is falling, very slowly, from the pen.','Strike your names from the book',0,'Ossuary','Flag bastion','Admiralty'],
];
export const CONDITIONS=[
  {name:'Take harder blows',text:'Enemies hit 2 harder',rules:{enemyDamage:2}},
  {name:'Fight bleeding',text:'Begin with 5 Bleed',rules:{startBleed:5}},
  {name:'Fight with a weak guard',text:'Lose 2 Block per guard or card',rules:{blockLess:2}},
  {name:'Fight from a slow start',text:'One less opening energy',rules:{slowStart:1}},
  {name:'Fight with a short hand',text:'Draw one fewer card',rules:{drawLess:1}},
  {name:'Fight hurt',text:'Enemies hit 1 harder. Begin with 1 Bleed',rules:{enemyDamage:1,startBleed:1}},
];
export const STORIES=Object.fromEntries(tales.map(([id,place,line,task,challenge,a,b,c])=>
  [id,{id,line,close:CLOSINGS[id]??KEEPER_NOTES[id][1],oath:DEEDS[id]?CONDITIONS[challenge].name:task,
    deed:DEEDS[id]?task:null,challenge,names:[place,a,b,c]}]));
export const oathAt=id=>CONDITIONS[STORIES[id].challenge];
