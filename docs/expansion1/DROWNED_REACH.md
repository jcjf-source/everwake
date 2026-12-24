# Everwake — Zone 2: The Drowned Reach

**[Expansion roadmap and checklist](ROADMAP.md) · [Playtest guide](PLAYTEST.md) · [Technical notes](../TECHNICAL.md#zones-and-the-active-map)**

This document preserves the original proposal and the short skiff trial. The [roadmap](ROADMAP.md#which-build-has-what) tracks what each build contains. The [guide](PLAYTEST.md#start-here) describes the rules a player will encounter in the private campaign. The public game ends at the overlook.

## The playable campaign

Lantern Isle is home to seven hulls across three tiers. Sail to 42 destinations in six seas. Choose any four outposts in the first sea and three in each later one, capture its fortress on foot and face its guardian at the dock. Each victory breaks one of six chains on three pillars. The last chain opens the way to the Leviathan.

Sailing uses a hidden grid in both views. [Four Bells](PLAYTEST.md#what-to-try-in-combat) turns cards and crew into a 3D sailing pass. The expedition deck fights ashore. In the [private preview](ROADMAP.md#which-build-has-what), follow the missing keepers, improve a ship card after securing a dock and hail three lights per sea.

### The ones who stopped

Other wanderers left the sanctuary before you. Their lanterns lost their glow somewhere on the way down. They can still splice rope, shoot, dive and steer. What they lack is the light to go any further alone.

A lantern hangs under [the broken bridge at Lowtide](PLAYTEST.md#the-broken-span). When the tide goes out, somebody knocks from below. After you take Nell aboard the rope hangs empty. Her lantern stays dark. Look in **Log → Story → By your light** after breaking the first chain.

Lantern Isle is the crew’s one home. Leave the rest of the sea to the dead, the hunters and the occasional stranded wanderer or crew. A dock on the chart marks a safe anchorage. Your own crew handles repairs there. The [six island stories](PLAYTEST.md#six-island-stories) use ruins, wrecks and abandoned machinery to show how people once lived here.

## Original design

The Stair-warden kneels. Beyond the stair, the wanderer follows a tunnel to a cliff overlooking a vast ocean. A ruined lighthouse stands above the harbour. Far below, something larger than a ship moves beneath the waves.

## 1. Overview

The Drowned Reach is a proposed second world of scattered islands, forgotten settlements, submerged ruins and sea monsters. Defeating the Stair-warden permanently opens the way. Expeditions now involve choosing a vessel, charting a route, deciding where to land and getting the cargo home before the sea wakes.

Keep the existing card combat, exploration memory, procedural generation and permanent character progression. Give the ship its own progression and make the ocean itself a source of danger. Preserve desktop and mobile performance and make future zones easier to add.

This draft proposed an alternative to Thread in [The Six Lands and the Centre](../THE_CENTRE.md). Its names, costs and counts are historical targets. [Section 15](#15-implementation-roadmap) shows where each original milestone stands. [Section 16](#16-first-playable-version) records the original scope of the first playable build.

## 2. Entering the Drowned Reach

Keep the existing fight and rewards. After victory, offer **Descend the staircase** and **Return to the sanctuary**. Keep the open stair usable on later expeditions, including for players who already defeated the Warden.

**Public overlook.** The path winds through the cliff and opens onto a ledge 240 metres above the sea. The wanderer steps aside to reveal the ruined lighthouse, the eclipse and three chained pillars around a whirlpool. A shadow moves below the surface. The private campaign tracks the chains as each guardian falls.

After the fight, collect the rewards and choose **Descend the staircase**. If the Warden has already fallen, open **Map → Journey**, track **The Drowned Reach**, and use **Descend stair** at the foot of the pass.

The main menu theme, *Awakening of the Deep*, plays throughout the walk and at the overlook. The sound of the surf builds as the stair emerges from the cliff.

Press **Walk on**, tap the path or press **W** to start and pause. The game saves at each landing. Reduced motion advances one landing at a time. On the ledge, drag or use the left and right arrows to look around. **Home** centres the view. Tap the view or press **H** to hide or show the controls. **Back to the pass** continues the expedition, while **Return to the sanctuary** ends it safely.

**Private playtest only.** The public game ends at the overlook. Run `npm run preview:reach` from the repository and open the printed link on the same computer. A fresh tab starts on Lantern Isle. Refresh resumes in the same tab. Your normal save stays separate. Press Ctrl+C to stop serving the link. The [playtest guide](PLAYTEST.md#start-here) also covers the separate phone build and its unlisted link.

Explore the abandoned cottages, gather timber near the quay and wade out along the pier to see the damaged skiff. Walk to the ruined lighthouse for a wider view of the reefs and open water. **Map → Sites** lists discovered landmarks and **Map → Islands** lists the islands you have mapped.

**Back to the pass** on the Wake bar works anywhere on Lantern Isle. To revisit, descend and choose **Continue to the harbour** at the overlook in the playtest. Both crossings are free and keep the same expedition. The next visit resumes where you left the island.

### Campaign playtest

Choose **Shipyard** near the quay to inspect both starters or **Set sail** to leave in the Lantern Skiff. Tap nearby water to move. Tap a new heading while under way, switch to **Run quiet** to slip past patrols, or tap the boat to stop. **Waterline → Steer** plots a course from the waves or the dial. **Ship** opens deck orders. **Chart** lets you plan a longer passage. Win a blockade, go ashore and walk to sites on the same map. Return to your vessel and **Cast off**.

Secure four outposts and the fortress in the first sea, then three and the fortress in each later one. Defeat its guardian at the fortress dock to open the next sea. See the [campaign guide](PLAYTEST.md) for refitting, convoys and mid-campaign saves.

**Export campaign** at the dock or in the captain’s log before closing the preview tab. Load the file from **Menu → Import save** in another Reach preview.

### Skiff playtest

Choose **Shipyard → Log → Skiff trial** at the quay. The short trial loans you a seaworthy skiff with one fitting. Choose the trial again to resume the last order, including after a reload in the same tab. The trial keeps cargo, Wake and score separate from the campaign.

1. **Learn the stations.** Pick **Oak ribs → Gull Rock → Run downwind → Slip past**. On the default seed the first strike points at your guns. Try bracing or moving two lanes. On another run, take the hit and tap the flooded station. Compare the cost with **Damage control**.
2. **Try a quiet crossing.** Fit barbed iron. Shift or turn so the dashed line from the bow meets the gold diamond, then fire the harpoon. At landfall, take treasure or gather timber to patch the skiff. Sail home to bank the cargo.
3. **Push your luck.** Flank the Crown Kraken, salvage the wreck and try a broadside. Flanking denies the enemy its opening attack. Watch the Wake before firing again. If the Leviathan takes the fight, decide whether your cargo is worth six hull.
4. **Bring the crown home.** Beat the Kraken, go ashore and follow the route to the arch. Take the crown and get it back to Lantern Isle. Keep enough hull for pursuit.

The crossings and shore walks follow plotted hex routes between fixed points. The skiff, crews and monsters use temporary illustrations. Free steering, full island exploration, permanent upgrades and the final Leviathan fight remain outside this slice. For this trial the station rules below take precedence over the proposed naval cards. Land combat is unchanged.

**Questions for a playtest.** Can you predict damage before ending the round? Does turning feel useful compared with shifting? When did you decide to stop using powder? Does the horizon carry a sense of scale while still letting you read the lanes in a squall?

Run `npm start` and open [the descent preview](http://localhost:8080/tools/descent.html) or [the unobstructed overlook](http://localhost:8080/tools/descent.html#overlook) to try the scenery without changing a save. Run `npm run check:descent` to test both crossings in headless Chrome. After changing the scene, run `node tools/browser/bake-descent.mjs` to refresh the still views for devices without WebGL 2.

**Original introduction proposal.** The table below describes a repair quest. The current playtest starts at the quay with two free, seaworthy ships. [Restoring the harbour](ROADMAP.md#6-harbour-restoration) remains open.

Aim for a 15–30 minute introduction.

| Objective | Unlock |
|---|---|
| Explore the settlement | Harbour |
| Recover timber and sailcloth | Ship repairs |
| Repair the abandoned boat | Sailing |
| Sail to a nearby island | Island exploration |
| Restore the lighthouse | Fast travel |
| Defeat the first sea monster | Ship upgrades |
| Discover an ancient nautical chart | Main zone objective |

## 3. World generation

Derive a separate, deterministic seed from the existing world seed and zone ID. Only the active world needs to be fully loaded.

**Current geography.** The original chart tool still shows the seven islands of the western Shattered Coast. The campaign adds Mossback and five more seas, with 42 destinations plus Lantern Isle on the radius-100 map. The following table gives the original expansion targets.

Run `npm start` and open the [chart preview](http://localhost:8080/tools/coast.html) to inspect the original seven islands. Enter a seed and select an island to trace a water route to its beach. The chart measures hexes. The [campaign helm](PLAYTEST.md#at-the-helm) forecasts distance, weather and contacts on a larger map.

| Property | Existing world | Drowned Reach target |
|---|---|---|
| Radius | 85 | 100 |
| Total hexes | 21,931 | 30,301 |
| Ocean / land | Mixed | 70% / 30% |
| Major / minor islands | — | 6 / 15–25 |
| Primary traversal | Walking | Sailing and walking |
| Home base | Sanctuary | Harbour |

### Regions

Give each region a silhouette and palette recognisable from a distance, with its own resources, encounters, enemies and hazards. The following names are from the proposal. See [Crossing the six seas](PLAYTEST.md#crossing-the-six-seas) for the playable regions and [Local rules](PLAYTEST.md#local-rules) for their effects.

| Region | Environment | Primary danger |
|---|---|---|
| The Shattered Coast | Turquoise shallows, beaches and reefs | Reef predators |
| The Emerald Isles | Tropical jungle and waterfalls | Poison and ambushes |
| The Gravewater | Shipwrecks and perpetual fog | Ghost ships |
| The Ashen Chain | Volcanic islands and black sand | Eruptions and fire |
| The Frozen Sound | Icebergs and frozen settlements | Freezing waters |
| The Black Abyss | Nearly black water and violent storms | Ancient sea monsters |

### Terrain and generation rules

**Water** includes coastal shallows, open ocean, deep ocean, abyssal water, coral reefs, kelp forests, whirlpool fields, ice-covered water, storm water and submerged ruins.

**Land** includes beaches, jungle, coastal grassland, mangroves, volcanic rock, black sand, frozen shoreline, ancient stone and sea caves.

Guarantee a safe starting island with enough early repair materials. Every explorable island needs a usable landing. Validate routes between mandatory destinations using the movement and equipment available at that point in progression. Spread points of interest along viable routes. Reserve the dangerous central ocean for the final boss. Identical seeds and generator versions must reproduce the same geography after a reload.

## 4. Sailing

The table gives the proposed movement model. In the [playable voyage](PLAYTEST.md#at-the-helm), one adjacent step covers one nautical mile. A plotted course can cover many steps, with an interruption check at each mile.

| Mechanic | Walking | Sailing |
|---|---|---|
| Terrain | Land | Water |
| Movement per action | 1 hex | Initially 2–3 hexes, depending on vessel |
| Threats | Land enemies | Sea monsters |
| Environment | Terrain | Wind, waves and currents |
| Durability | Wanderer health | Ship hull |

Reuse hex route previews and automatic movement. Process encounters, hazards and enemy reactions for each crossed hex. Interrupt travel when a threat needs a decision.

At a suitable coast the player can disembark. Leave the ship visible and marked on the map at its landing. Resume normal walking, exploration and land combat. Returning to the vessel resumes sailing. Provide rescue if the player becomes stranded.

Turn the ship into the direction of travel. Animate the sails, rock the hull gently at rest, displace water and leave a trail of white foam. Increase wave intensity in storms and show visible damage when hull integrity is low.

## 5. Ship progression

### Vessel classes

The six vessels below were early concepts. See [Building a fleet](PLAYTEST.md#building-a-fleet) for the seven playable hulls, their costs and their cards.

| Ship | Hull | Speed | Cargo | Specialisation |
|---|---:|---:|---:|---|
| Makeshift Skiff | 40 | 2 | 4 | Starting vessel |
| Coastal Sloop | 70 | 3 | 8 | Exploration |
| Merchant Brig | 100 | 3 | 16 | Resources |
| Hunter's Cutter | 90 | 4 | 8 | Monster hunting |
| Ironclad Galleon | 160 | 2 | 12 | Combat |
| Ancient Ark | 200 | 4 | 20 | Endgame |

### Components

Give each component several upgrade tiers and visible changes to the ship model.

| Component | Benefit |
|---|---|
| Hull | Maximum durability and damage resistance |
| Sails | Movement speed and efficiency |
| Rudder | Manoeuvrability and resistance to currents |
| Harpoon | Naval combat damage |
| Cannons | Powerful ranged attacks |
| Lantern | Visibility |
| Cargo hold | Additional storage |
| Armour plating | Reduced incoming damage |
| Diving bell | Access to submerged locations |
| Figurehead | Unique passive bonuses |

### Shipwrecks

The draft proposed ending the expedition on a wreck. In the [playable campaign](PLAYTEST.md#what-to-try-in-combat), sinking brings the ship back to Lantern Isle with its bank and upgrades intact. Half the cargo, rounded up, can be recovered at the wreck. Withdrawal gives up the cargo.

## 6. The harbour

The harbour serves as the local sanctuary. The [shipyard, repairs and cargo services](ROADMAP.md#6-harbour-restoration) already work. Five places on Lantern Isle and its great lamp can now be [restored](PLAYTEST.md#restoring-lantern-isle) in the private campaign. The buildings below are the original proposals for showing the ruined settlement grow into a working port.

| Building | Function |
|---|---|
| Shipyard | Construct and upgrade ships |
| Dry dock | Repair hull damage |
| Lighthouse | Fast travel and navigation |
| Cartographer | Purchase charts and reveal locations |
| Fishery | Fishing equipment and supplies |
| Salvage yard | Process recovered wreckage |
| Blacksmith | New equipment and weapons |
| Research hall | Research ancient technology |
| Tavern | Rumours, contracts and quests |
| Warehouse | Permanent resource storage |

## 7. Sea monsters and enemies

| Common enemy | Behaviour |
|---|---|
| Reefstalker | Ambushes ships in shallow water |
| Razorfin | Hunts in groups and targets damaged ships |
| Giant Crab | Armoured coastal enemy |
| Storm Eel | Electrifies nearby water |
| Drowned Sailor | Boards ships and attacks the wanderer directly |
| Siren | Pulls ships towards dangerous terrain |
| Corsair | Pursues valuable cargo |
| Spore Jellyfish | Creates poisonous areas |
| Ice Serpent | Hides beneath frozen water |
| Abyssal Angler | Lures ships with false lights |

**Elites** include the Ancient Megalodon, Ghost Galleon, Armoured Sea Turtle, Deepwater Hydra, Drowned Captain and Abyssal Watcher.

Vary detection and movement. Creatures may circle, follow silently below the surface, hunt only in storms, lie dormant until disturbed, seek damaged vessels, flee stronger predators or guard underwater treasures. Occasionally show shadows, fins and ripples without starting combat.

## 8. Naval combat

[Naval combat ideas](combat_ideas.md) records the early alternatives. [Combat depth](ROADMAP.md#2-combat-depth) tracks the remaining work.

**Current campaign.** Choose cards to shape up to four bells of sailing. Preview the pass against the rival’s declared course. Guard, station damage, Wake, firing angles and the final position all come from that same forecast. See the [playtest guide](PLAYTEST.md) for the live rules and the first-chain route.

**Earlier station trial.** Spend four crew each round across three physical stations on a seven-lane track. The enemy locks its lanes before you move. A snare doubles helm costs, flooding disables both powder weapons and leaks one hull per round, and a broken bow prevents harpooning. A station costs one crew to mend. Two crew clear all faults and restore two hull. Brace absorbs three damage from the helm towards the bow. Chain shot interrupts a salvo. A broadside hits each overlapping lane. Both powder weapons roll noise and can provoke a breach immediately, even on a finishing shot. The voyage carries damage and Wake between fights.

**Original card proposal for comparison**

Keep the wanderer's deck, techniques, equipment and relics. Installed components make additional cards available aboard ship. Give the vessel its own hull health and show whether each enemy intends to attack the vessel or the wanderer. Keep intents and both health pools readable in the existing battle interface.

| Card | Energy | Effect |
|---|---:|---|
| Fire Harpoon | 1 | Deal damage and apply Bleed |
| Broadside | 2 | Damage all enemies |
| Brace Hull | 1 | Gain ship armour |
| Emergency Repairs | 2 | Restore hull durability |
| Evasive Turn | 1 | Avoid the next targeted ship attack |
| Drop Anchor | 0 | Resist forced movement |
| Full Sail | 1 | Increase escape chance |
| Chain Shot | 2 | Interrupt a dangerous enemy attack |
| Depth Charge | 2 | Damage submerged enemies |
| Ramming Speed | 2 | Deal heavy damage at a hull cost |

| Effect | Rule |
|---|---|
| Submerged | Temporary protection from surface attacks |
| Flooding | Recurring hull damage |
| Entangled | Restricted manoeuvres |
| Boarded | Enemies can attack the wanderer directly |
| Exposed | Increased vulnerability to naval attacks |
| Electrified | Increased lightning damage |
| Capsizing | Escalating threat requiring immediate action |

## 9. The ocean Wake

The original five stages below were a proposal. In the campaign, Wake moves from Calm to Stirred at 34 and Close at 70. At 100 a [Four Bells breach](PLAYTEST.md#what-to-try-in-combat) costs nine hull and resets Wake to 28 while the Leviathan lives.

| Wake | Stage | Effects |
|---|---|---|
| 0–24 | Calm | Clear skies and normal encounters |
| 25–49 | Restless | Fog, stronger currents and more activity |
| 50–74 | Turbulent | Storms and aggressive predators |
| 75–99 | The Rising | Deep-sea monsters surface |
| 100+ | The Breaking | The Leviathan wakes and hunts the player |

Unexplored waters, monster fights, salvaging wrecks, disturbing ruins, firing powerful weapons, entering abyssal waters and harvesting rare resources raise Wake.

Restored lighthouses, sheltered coves, specialised equipment, rituals, favourable currents and returning to harbour help manage it.

## 10. Dynamic ocean systems

**In the private campaign on `main`.** [Try Widow’s Knot](PLAYTEST.md#try-the-living-ocean-at-widows-knot). Sailed miles move the storm fronts, six hunter and cutter pairs and, after the first chain, the Leviathan. Once an outpost is secure, lightning, the throats of twelve whirlpools and the Leviathan’s wake can damage the ship. The helm forecasts the cost and stops before the hit. A captain can plot around danger, run quiet, repair or accept the loss. Currents change speed and Wake while the player keeps control of the route. Convoy beacons shelter the approach.

The [living ocean checklist](ROADMAP.md#4-living-ocean) tracks implementation. The [sailing guide](PLAYTEST.md#reading-the-water) gives the current rules. The following table and ideas are from the original design.

| Weather | Effect |
|---|---|
| Clear skies | Normal conditions |
| Favourable winds | Increased sailing range |
| Heavy rain | Reduced visibility |
| Dense fog | Concealed enemies and locations |
| Thunderstorm | Lightning and hull damage |
| Hurricane | Powerful forced movement |
| Frozen mist | Reduced movement |
| Blood tide | Increased monster activity |

One earlier proposal let strong currents carry the vessel towards hidden locations and gave better rudders a smaller penalty.

Optional activities include fishing, treasure hunting, wreck salvage, pearl diving, underwater expeditions, monster contracts, merchant escorts and distress signals.

## 11. Island exploration

Give each major island a local story, challenge and reward worth leaving the ship for.

The locations below come from the original proposal. Follow [the current island direction](#the-ones-who-stopped) for settlement remains and survivors.

| Island | Theme | Unique mechanic |
|---|---|---|
| Havenfall | Starting settlement | Harbour restoration |
| Verdant Crown | Overgrown jungle | Spreading poison |
| Deadman's Rest | Haunted settlement | Spectral encounters |
| Embermaw | Volcanic island | Periodic eruptions |
| Frostholm | Frozen civilisation | Exposure and warmth |
| The Sunken Throne | Ancient civilisation | Flooding and underwater puzzles |

Populate the islands with abandoned villages, pirate strongholds, ancient temples, smuggler caves, stranded survivors, lighthouse ruins, buried treasure, coastal watchtowers, monster nests, volcanic shrines, ancient observatories and flooded dungeons.

| Content | Full target |
|---|---:|
| Ocean encounters | 20 |
| Island encounters | 25 |
| Shipwreck encounters | 10 |
| Underwater encounters | 10 |
| Unique quest chains | 6 |
| Major dungeons | 3 |
| Hidden locations | 10+ |

## 12. Resources and crafting

| Resource | Source | Use |
|---|---|---|
| Driftwood | Beaches | Basic repairs |
| Hardwood | Jungle islands | Ship construction |
| Sailcloth | Shipwrecks | Sail upgrades |
| Iron fittings | Salvage | Hull upgrades |
| Coral | Reefs | Equipment |
| Pearls | Diving | Trading |
| Monster bone | Sea monsters | Weapons |
| Leviathan scales | Elite monsters | Armour |
| Abyssal crystal | Deep ocean | Advanced upgrades |
| Ancient alloy | Submerged ruins | Endgame crafting |

Keep meaningful recipes for Zone 1 resources. Add harpoon weapons, cutlasses, coral armour, diving equipment, storm-resistant cloaks, abyssal jewellery, nautical relics and ancient weapons. Design gear around interactions with existing techniques so established characters have new build choices.

## 13. Main progression and bosses

### The three anchors

In the [playable campaign](PLAYTEST.md#crossing-the-six-seas), the first two regional guardians hold Salt, the next two hold Storm and the last two hold Bone. The Drowned Admiral guards the sixth chain. The three-guardian roster and the phase objectives below are from the original pitch.

| Guardian | Encounter | Reward |
|---|---|---|
| The Drowned Admiral | An undead commander aboard a ruined flagship summons ghost ships, sends drowned sailors aboard and unleashes cannon volleys. | The Admiral's Compass |
| The Maw Below | A kraken at a submerged temple attacks with independent tentacles, entangles the ship and pulls it under. Strike the exposed core between phases. | The Abyssal Harpoon |
| The Stormcaller | A sea serpent in a permanent thunderstorm dives, manipulates weather, electrifies the ocean and charges powerful strikes. | The Heart of the Storm |

### The Leviathan

Foreshadow the creature with enormous skeletons, destroyed fleets, ancient warnings, distant roars, unexpected tidal waves and a shadow spanning multiple hexes.

| Phase | Objective |
|---|---|
| I — The Awakening | Survive attacks from below |
| II — The Rising | Destroy the exposed creature's armour |
| III — The Maelstrom | Fight through violent currents and summoned monsters |
| IV — The Heart | Destroy the exposed ancient core |

In the campaign, victory reveals the stair and calms the eye for the rest of that tide. The player can continue exploring or begin a stronger tide. The stair is a glimpse of what comes next.

## 14. Technical architecture

### World and character state

**Implemented in save format 53.** The first land keeps its original seed, radius and layout. The game stores the wanderer and expedition once. The first crossing creates a distinct Reach map with radius 100. Each map keeps its own position, discoveries, enemies and progress. Only the active map stays live.

| Scope | State |
|---|---|
| Shared game | World seed, player, permanent progression, equipment, techniques, research, active expedition and active zone ID |
| Existing world | Seed, map memory, walked ground, world changes, waystones and guardians |
| Drowned Reach | Seed, map memory, walked ground, world changes, fleet, mooring, beacons, outposts and guardian progress |

The [zone implementation](../TECHNICAL.md#zones-and-the-active-map) registers the campaign map only in the private preview.

Keep the existing land's seed and generation unchanged. Derive the second seed once the player first enters. Preserve each zone's position and exploration independently even where coordinates coincide.

### Save compatibility

**Private playtest.** The local preview saves to the current tab and a refresh resumes the campaign. The phone build saves on the device under its own name. [Export campaign](PLAYTEST.md#start-here) to move a voyage, then import the file in another preview. Importing a first-land save creates a separate playtest copy. The public game refuses saves containing a Reach map.

**Before release.** Repeat the [end-to-end checks](ROADMAP.md#campaign-foundations-and-release-checks) with real first-land saves, including a cleared pass, a battle in progress and a player halfway down the stair. Verify that the map, character and expedition survive the upgrade and a subsequent reload. Check saving and resuming at sea, ashore with the vessel docked and after a wreck.

**Already implemented.** Format 52 saves resume in the first land with the same map and expedition, even mid-fight or partway down the stair. The next save or export writes format 53. Formats 50 and 51 retain their existing carry-over rules. The pass stays open after a prior victory.

The harbour and pass support saving, reloading and importing in both directions. The expanded coast keeps format 53 and upgrades the original harbour's terrain and resources from version 1 to 2. Every old standing position and the original timber node still work, including when the island was inactive at save time.

### Performance

Fully instantiate only the active world. Rebuild terrain from seed and apply saved changes on return. Load zone assets on demand, reuse rendering and combat systems and scale ocean effects down on lower-powered devices. Benchmark loading, movement and frame times against Zone 1 on desktop and mobile. Track save size as exploration expands.

## 15. Implementation roadmap

Use the [expansion checklist](ROADMAP.md) for progress. The [original nine milestones](https://github.com/jcjf-source/everwake/blob/cab9cfa3d88b4fca02914169d83fbcd7c6fa2913/docs/expansion1/DROWNED_REACH.md#15-implementation-roadmap) mixed early proposals and playable features. This table gives each one’s status on 23 December 2026.

| Original milestone | Status in the private campaign | Where to track it |
|---|---|---|
| 1. Multi-zone foundations | Done. The release rehearsal with a real first-land save is open. | [Campaign foundations](ROADMAP.md#campaign-foundations-and-release-checks) |
| 2. Ocean generation and rendering | Done | [Ocean integration](ROADMAP.md#1-ocean-integration) |
| 3. Sailing | Done | [Living ocean](ROADMAP.md#4-living-ocean) |
| 4. Harbour and ship progression | Ships, refits and services done. Rebuilding the harbour is open. | [Ship progression](ROADMAP.md#3-ship-progression), [Harbour restoration](ROADMAP.md#6-harbour-restoration) |
| 5. Naval combat | Done, including boarding and interrupts | [Combat depth](ROADMAP.md#2-combat-depth) |
| 6. Ocean hazards | Done | [Living ocean](ROADMAP.md#4-living-ocean) |
| 7. Exploration content | Done. 42 islands, 18 signals, six stories and 42 dives | [Island diversity](ROADMAP.md#5-island-diversity) |
| 8. Guardians and final boss | Done | [Full voyage](ROADMAP.md#full-voyage) |
| 9. Polish and balancing | Open. Needs human playtime and real phones. | [Campaign balancing](ROADMAP.md#7-campaign-balancing) |

The draft also proposed fishing, a resource crafting economy and a dedicated ocean score. These remain ideas for consideration. The current game already has salvage, equipment upgrades, surf, rigging and battle sounds.

For the original seven-island generator, `node tools/sim/coast.mjs 1000` checks 7,000 approaches. `npm run check:coast` checks the walk to the lighthouse, atlas and chart in Chrome. `node tools/browser/check-coast.mjs --bench` compares desktop and emulated phone views. Use the [campaign checks](PLAYTEST.md#jump-to-a-later-save) for the larger map.

## 16. First playable version

The original aim was one complete expedition combining route choice, a landing, a sea fight and a return to port. These figures show the intended scope at the time. The [private campaign](PLAYTEST.md#the-voyage) now covers all six seas.

| Feature | First playable | Full expansion |
|---|---:|---:|
| Ocean regions | 1 | 6 |
| Major islands | 2 | 6 |
| Minor islands | 5 | 15–25 |
| Ships | 1 | 6 |
| Ship components | 3 | 10 |
| Common enemies | 3 | 10 |
| Elite enemies | 1 | 6 |
| Encounters | 10 | 65+ |
| Guardians | 1 | 3 |
| Final boss | — | 1 |
| Weather types | 2 | 8 |

## 17. Long-term vision

Each guardian could open a world with a different way of travelling and surviving. The later zones are possibilities outside the scope of this expansion.

| Zone | Environment | Signature mechanic |
|---|---|---|
| 1 | Existing wilderness | Overland exploration |
| 2 | The Drowned Reach | Ships and ocean exploration |
| 3 | The World Below | Underground exploration and excavation |
| 4 | The Shattered Sky | Airships and floating islands |
| 5 | The Endless Winter | Survival and settlement building |
| 6 | The Forgotten Realm | Reality manipulation |
| Final | The Hollow | Bring earlier mechanics together |
