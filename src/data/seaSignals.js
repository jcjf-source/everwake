// Three sightings along real passages in each sea. The skiff brings
// a survivor, the pontoon holds cargo and the gate conceals a rival.
// Story fragments can be found in any order, even after the chain falls.
const skiff=(a,b,name,line,guide,watch)=>({a,b,name,line,model:'skiff',
  ends:{guide,watch,ferry:'A pilot boat comes out to take the survivor ashore. A purse lands on your deck.'}});
const stores=(a,b,name,line,gear,hush,haul)=>({a,b,name,line,gear,model:'stores',ends:{hush,haul}});
const gate=(a,b,name,line,kind,slip,fight)=>({a,b,name,line,kind,model:'gate',ends:{slip,fight}});

export const SIGNALS=[
  [
    skiff('harbour','gulls','A light in a boot',
      'A ferryman is bailing with one boot. A lamp burns in the other. He knows a way past the coast watch.',
      'He draws a path in salt on the deck. One set of sentries will never see you.',
      'He sets his lamp under the mast. The crew make room for one more.'),
    stores('gulls','tide','Knocking below',
      'Three iron knocks from a floating dry dock. Shipwright’s code. The last locker is nailed shut from the inside.',
      'locker','The knocking stops. A roll of dry canvas comes up on a cord.',
      'The hinges scream. A wet hand passes you the tools and shuts the door.'),
    gate('pines','crown','False harbour',
      'Two lights lift with the swell. A third stays level. A gunner is sighting down the gap.',
      'corsair','You ghost past the sights. A line of prize casks trails behind the guns.',
      'Six names are cut into the gun stock. The last is still wet.'),
  ],
  [
    skiff('rafts','oar','The cradle boat',
      'One oar, one cradle, one old raft pilot trying to remember a name. She asks where she can help.',
      'She knows the patrol gaps between the floating houses.',
      'She ties the cradle beside the wheel. The rocking stills.'),
    stores('tar','spar','The black raft',
      'A sheet of hot tar holds three ships together. Something brass shines through a crack.',
      'swivels','A quiet patch of pitch seals your seams.',
      'The three hulls part like petals under the hammer.'),
    gate('log','court','A hundred hooks',
      'Iron hooks trail below the arch. The line goes tight round the wrist of a lookout above you.',
      'raider','You cut the nearest line and follow it to a stolen hold.',
      'The lookout drops the ropes. A hundred fishing boats drift free.'),
  ],
  [
    skiff('rink','white','Borrowed breath',
      'A glassblower in a paper boat blows tiny bubbles into the cold air. Each one holds a different voice.',
      'One voice knows a path through the sentries.',
      'A second voice calls the orders a heartbeat early.'),
    stores('gale','spire','Frozen rigging',
      'A mast and its reflection drift apart. Something red is trapped inside the ice between them.',
      'sails','The reflection guides you to a sheltered seam in the ice.',
      'When the ice splits, the sound keeps travelling for miles.'),
    gate('snow','choir','The second moon',
      'The moon beneath the arch opens an eye. One bright thread of lightning stitches it to the surface.',
      'eel','You slide behind the reflection and empty the abandoned net.',
      'The eye closes. In the sudden dark, the stars come back.'),
  ],
  [
    skiff('slag','flint','The last shift',
      'A stoker paddles out on a furnace door. She can read a foreman’s lamp from five miles off.',
      'She marks the hour the watch changes hands.',
      'She binds her burned palms and asks for a place on the ropes.'),
    stores('smoke','anvil','Guns in wax',
      'Cooled wax coats a forge adrift. Deep in the moulds, the last of the iron is setting.',
      'cannon','Wax plugs a dozen little leaks. The forge sinks quietly.',
      'A cloud of steam leaves the broken mould. The sea spits back.'),
    gate('ore','kiln','Red whistle',
      'A chain spans the gap between two chimneys. A boiler coughs behind the smoke.',
      'ironclad','You slip under the chain and take the coal barge in tow.',
      'The whistle winds down. Its last note is a long human sigh.'),
  ],
  [
    skiff('fern','mint','The gardener',
      'A woman in a green skiff prunes the tendrils reaching down from her sleeves. The roots point towards home.',
      'She shows you where to walk without waking the roots.',
      'She knots the ends of her sleeves into the rigging.'),
    stores('copper','vine','A fruit of iron',
      'A copper seed case drifts in a raft of kelp. You can hear the gears turning under its skin.',
      'winches','You take a strip of living bark. It grows into the hull.',
      'Teeth of iron. Teeth of brass. A whole forest screams.'),
    gate('coil','maw','The feeding arch',
      'Three shadows share one long neck. A tangle of gold glints in the nest below them.',
      'hydra','The shadows turn to watch a bird. Your hooks come up heavy.',
      'A thousand seeds drift away from the empty nest.'),
  ],
  [
    skiff('keel','brass','The roll call',
      'A boatswain reads names to an empty deck. Each name makes the little craft sit lower in the water.',
      'He lends you a name that the sentries still salute.',
      'He calls one more name. Someone answers from the rigging.'),
    stores('vigil','lace','The burial barge',
      'The shrouds are full of salt. A bow weapon is lashed to the stern, loaded and pointing straight down.',
      'ballista','You sew a new seam with the thread of a shroud.',
      'The last bolt goes down into the deep. A bell answers.'),
    gate('cross','fleet','The final salute',
      'You pass the first of two black standards. Cannon ports open in a bank of fog between them.',
      'ghost','A final offering floats past in a little silver boat.',
      'The standards fall. For a moment you can hear the dead cheering.'),
  ],
].map((rows,sea)=>rows.map((s,i)=>({...s,id:'flare-'+sea+'-'+i,sea,type:'signal'})));

export const SIGNAL_LIST=SIGNALS.flat();
export const HAIL_RANGE=4;
export const pendingHand=s=>s.signals && SIGNAL_LIST.find(m=>{
  const entry=s.signals?.[m.id];
  return entry?.choice==='watch' && !entry.used;
});
