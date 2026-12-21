/** Each landing tells its own short story. The first stop can be taken
 * as a supply cache or, before any sentry falls, a voluntary oath. */
const tales = [
  ['gulls','Pearl beds','A net full of bright shells trails behind a girl’s rowboat. She has been towing her father’s catch home since dawn.','Tow her home under fire',0,'Salt chapel','Watch fire','Beacon court'],
  ['pines','Bellows grove','The trees here bend towards an old wind organ. The last pipe still holds a breath of poisoned air.','Carry the poisoned pipe',1,'Sawyer’s blind','Bentwood stair','Wind organ'],
  ['tide','Ebb market','Fishmongers wait for the falling tide to reveal the shops below. People are pounding on the underside of the boards.','Fight knee-deep in the ebb',2,'Eel pens','Weigh house','Sunken arcade'],
  ['moss','Root cradle','Tamsin has wedged her adze into the ribs of a living boat. The vines have started sewing the hole closed.','Haul the boat up the beach',3,'Adze stone','Green flue','Living dry dock'],
  ['steps','Pilgrim’s well','A barefoot procession stands before a stair of white salt. One pair of footprints climbs back down.','Keep the pilgrims out of sight',4,'Offering stair','Salt door','Hundredth step'],
  ['bell','Toll house','The bell keeper counts each new wreck on a length of twine. There are three more knots than ships.','Silence the warning bell',5,'Clapper pit','Sounder’s walk','Belfry'],
  ['crown','Keeper’s table','The beacon keepers left their stew on the fire. Six heavy chains run from their empty seats into the surf.','Break the first chain by hand',0,'Tide chamber','King’s wall','Crown lantern'],

  ['rafts','Raft nursery','Cradles drift between the houses, tethered with fine hair. Each time a rope parts a mother forgets a name.','Carry the cradles ashore',3,'Stilt house','Floating mill','Cradle moorings'],
  ['oar','Ferryman’s stool','A ferryman has crossed this channel every day for forty years. Today his reflection refused to come with him.','Take the empty ferry',4,'Blade shrine','Oar shed','Far landing'],
  ['tar','Black cistern','Fenn is ankle-deep in pitch, passing jars to the children on the quay. Something is rattling inside each jar.','Walk the smoking causeway',1,'Pitch kiln','Drum tower','Smuggler’s drain'],
  ['spar','Keel school','Apprentices file their teeth into the shape of dovetails. The new master has promised them a place in the next ship.','Free the apprentices',0,'Woodworker’s vice','Splinter bridge','Master’s loft'],
  ['log','Hauler’s camp','A single saw cut divides the island from end to end. There is a town below it lit by pinholes in the wood.','Make the crossing on a rope',2,'Sawdust lane','Crosscut','Hollow heart'],
  ['knot','Rope garden','The condemned have knotted the nooses into a ladder. Someone must keep watch while they climb.','Stand watch without a torch',5,'Lime pit','Rigger’s yard','Old gallows'],
  ['court','Splinter throne','The throne is built from the figureheads of missing ships. Their mouths open together when the queen speaks.','Stand before the court',0,'Petition hall','Carved jury','Queen’s stern'],

  ['floe','Drifting post','A postmaster stamps tomorrow’s date on a letter addressed to the sea. The seal splits open at the sound of your name.','Deliver the cold letter',4,'Parcel shed','Ice road','Last collection'],
  ['rink','Frozen bath','Every mirror in the keep is turned to the wall. A little boy is talking to the back of one.','Turn the mirrors round',5,'Frosted arch','Silver gallery','Looking glass'],
  ['white','White cairn','Under a mound of white stones a sailor is breathing in time with the tide. Her hands clasp a cracked hourglass.','Dig her out in the storm',1,'Frostbite hollow','Burial ridge','Hour mound'],
  ['gale','Weather vane','The weather vane points straight down. Brass lightning rods have started growing roots into the ice.','Take down the lightning rods',0,'Brass roof','Thunder stair','Eye attic'],
  ['spire','Broken lift','A pulley still rises into the clouds above a tower sliced in half. Something rings for service at the top.','Climb the cables',3,'Lower winch','Bird scaffold','Broken crown'],
  ['snow','Letter box','Orra taps the diving bell against the frozen bay. The answering knock comes from the other side of the sky.','Follow the knocking in silence',5,'Courier’s hut','Ice chapel','Winter lantern'],
  ['choir','Cantor’s chair','A choir stands trapped in clear ice. A crack runs through every open mouth and joins a frozen wave.','Cross the cracking wave',2,'Bass choir','Treble choir','Conductor’s rail'],

  ['slag','Warm shallows','A line of tiny shoes stands at the edge of a lake of molten glass. Smoke is rising from a hatch on the far bank.','Lift the burning hatch',1,'Ash ladders','Glass bank','Slag gates'],
  ['flint','Spark shop','The flint merchant strikes a stone and the whole harbour flashes white. For an instant every boat has a crew.','Guard the merchant’s last stone',2,'Cutting floor','Chisel stairs','Flint vault'],
  ['smoke','Chimney ward','People live inside the cold chimneys, climbing higher each day. A new fire has been laid in the grate.','Climb after the families',3,'Soot door','Air duct','Chimney pots'],
  ['anvil','Dented forge','Asha hammers a ploughshare into a cannon. On the opposite side of the forge someone is doing the reverse.','Carry the spare powder dry',4,'Coal ramp','Tempering pool','Split anvil'],
  ['stove','Cold hearth','The houses are drawn in ash around a single stove. A woman stirs an empty pot while the outlines fade.','Relight the village fires',5,'Pantry','Red kitchen','Stone oven'],
  ['ore','Miner’s shrine','The last shift went down singing. The foreman swears they have been on the same verse for a year.','Take the night shift',1,'Chain lift','Blind seam','Copper cage'],
  ['kiln','Stoker’s bunk','The stokers sleep in their boots beside a pressure gauge. A chalk arrow points well past its final mark.','Keep the pressure high',0,'Furnace mouth','Damper hall','Kiln heart'],

  ['fern','Fiddler’s grotto','The fiddler plays for the roots that hold the cliff together. He has worn his bow down to the last hair.','Hold the roots apart',3,'Green arch','Root tunnel','Fiddle stage'],
  ['copper','Bronze orchard','Someone has hammered a face into every fruit. They wrinkle with terror when a gull comes near.','Protect the nesting birds',0,'Patina stair','Bird blind','Copper canopy'],
  ['mint','Dye pools','Salt dyers wash their hands in the green pools. Their shadows drift to the bottom like leaves.','Fish out the shadows',2,'Vat row','Drying frame','Mint spring'],
  ['vine','Grafting shed','Holt has a patient whose veins have taken root. He slides a pruning knife under the man’s pillow.','Carry the rooted patient',1,'Sickle bend','Hanging walk','Graft stock'],
  ['fang','Snake basket','The keeper opens an empty basket and a dozen paths appear in the grass. One leads back to the harbour.','Trust the hidden path',4,'Scale shed','Venom steps','Fang gate'],
  ['coil','Turning wheel','A waterwheel keeps running after the stream dries up. Its axle is winding a copper vine around the town.','Stop the wheel in the dark',5,'Spindle pier','Mill run','Winding drum'],
  ['maw','Seed vault','The orchard has a pulse. Beneath the last well a mouth opens wide enough to swallow the whole tree.','Plant a seed inside the maw',0,'Root cellar','Orchard wall','Bronze well'],

  ['keel','Abbey kitchen','The monks set a bowl out for every drowned sailor. The kitchen floor is vanishing under the crockery.','Carry the last tray',3,'Cloister','Silent refectory','Abbey crypt'],
  ['brass','Colour loft','A seamstress is picking a name out of a salt-stiffened flag. The empty stitches bleed black ink.','Wear the stolen colours',0,'Signal yard','Brass rail','Parade ground'],
  ['vigil','Unlit camp','Venn has stood watch since the fleet went down. He asks you to face the sea while he closes his eyes.','Keep the vigil',5,'Picket fire','Blind trench','Watchman’s post'],
  ['lace','Lace curtain','Inside the widow’s house, the curtains are knotted in the precise shape of the lost fleet. One thread is loose.','Follow the thread blindfolded',4,'Shroud room','Widow’s stair','Top window'],
  ['march','Drum field','The drums march inland without their players. Empty boots follow in perfect step behind them.','Walk against the march',2,'Drill line','Hollow square','Last drum'],
  ['cross','Duelling green','Two memorial swords have grown together at the hilts. Both bear the same date, a week from now.','Draw both blades',1,'First blood','Second’s mound','Sword cross'],
  ['fleet','Admiral’s desk','The Admiral has left the last page of the muster book open. A drop of ink is falling, very slowly, from the pen.','Strike your names from the book',0,'Ossuary','Flag bastion','Admiralty'],
];
export const STORIES=Object.fromEntries(tales.map(([id,place,line,oath,challenge,a,b,c])=>
  [id,{id,line,oath,challenge,names:[place,a,b,c]}]));

export const CONDITIONS=[
  {text:'Enemies hit 2 harder',rules:{enemyDamage:2}},
  {text:'Begin with 5 Bleed',rules:{startBleed:5}},
  {text:'Lose 2 Block per guard or card',rules:{blockLess:2}},
  {text:'One less opening energy',rules:{slowStart:1}},
  {text:'Draw one fewer card',rules:{drawLess:1}},
  {text:'Enemies hit 1 harder. Begin with 1 Bleed',rules:{enemyDamage:1,startBleed:1}},
];
export const oathAt=id=>CONDITIONS[STORIES[id].challenge];
