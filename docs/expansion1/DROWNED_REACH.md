# Everwake — Zone 2: The Drowned Reach

**Expansion design and implementation plan · Draft 1**

**Current branch build · 22 December 2026**

The [campaign playtest guide](PLAYTEST.md) covers the playable rules, benchmark results and save samples for the private build. The public game still stops at the overlook. The numbered design below retains the original targets for comparison.

The local campaign has 42 destinations beyond Lantern Isle. The blood sea extends from the cliff to the final hunt. Two chains tether each pillar. The first two regional guardians hold Salt, the next two hold Storm and the last two hold Bone. Each victory breaks the corresponding cable. The final encounter changes the weather in the eye and reveals the stair.

Fresh private campaigns now use [Four Bells](PLAYTEST.md#what-to-try-in-combat). Your ship’s hull, weapon and deck fitting contribute cards. Choose six more orders at a secure dock, then earn signatures, regional prizes, legendary manoeuvres and guardian relics. Each contact carries its result into the same trip. The expedition deck fights ashore.

The first trip follows six missing keepers. Choose any four outposts on the Shattered Coast to reveal the Sunken Crown. Securing one repair dock lets you [tune one card on each hull](PLAYTEST.md#which-card-to-tune). Three [gold lights](PLAYTEST.md#signals-at-sea) per sea offer optional encounters on the way to the next island.

Both sailing cameras use the same hidden grid. Hexes are visible on foot. Ship growth comes from seven hulls, refits, eight shared systems, six station techniques, 40 fittings, eight first mates, banners and figureheads. A six-tier boarding launch carries the expedition deck and one of three parties to shore. The [upgrade trials](PLAYTEST.md#testing-upgrade-pressure) cover the six regional captains as well as naval opponents.

The Stair-warden kneels. Beyond the stair, the wanderer follows a tunnel to a cliff overlooking a vast ocean. A ruined lighthouse stands above the harbour. Far below, something larger than a ship moves beneath the waves.

## 1. Overview

The Drowned Reach is a proposed second world of scattered islands, forgotten settlements, submerged ruins and sea monsters. Defeating the Stair-warden permanently opens the way. Expeditions now involve choosing a vessel, charting a route, deciding where to land and getting the cargo home before the sea wakes.

Keep the existing card combat, exploration memory, procedural generation and permanent character progression. Give the ship its own progression and make the ocean itself a source of danger. Preserve desktop and mobile performance and make future zones easier to add.

This proposes an alternative to Thread in [The Six Lands and the Centre](../THE_CENTRE.md). The [roadmap](../ROADMAP.md) still governs scheduling. All sizes, costs, stats and content counts below are playtest targets. Start with the [first playable version](#16-first-playable-version).

Keep `main` as the complete Zone 1 game. Develop the Reach on `expansion-1`. [Playtest saves](#save-compatibility) are disposable until the core mechanics settle.

## 2. Entering the Drowned Reach

Keep the existing fight and rewards. After victory, offer **Descend the staircase** and **Return to the sanctuary**. Keep the open stair usable on later expeditions, including for players who already defeated the Warden.

**Playable now.** The path winds through the cliff and opens onto a ledge 240 metres above the sea. The wanderer steps aside to reveal the ruined lighthouse, the eclipse and three chained anchors around a whirlpool. A shadow moves below the surface. The anchors are scenery at this stage.

After the fight, collect the rewards and choose **Descend the staircase**. If the Warden has already fallen, open **Map → Journey**, track **The Drowned Reach**, and use **Descend stair** at the foot of the pass.

The main menu theme, *Awakening of the Deep*, plays throughout the walk and at the overlook. The sound of the surf builds as the stair emerges from the cliff.

Press **Walk on**, tap the path or press **W** to start and pause. The game saves at each landing. Reduced motion advances one landing at a time. On the ledge, drag or use the left and right arrows to look around. **Home** centres the view. Tap the view or press **H** to hide or show the controls. **Back to the pass** continues the expedition, while **Return to the sanctuary** ends it safely.

**Local playtest only.** The ordinary game ends at the overlook. Run `npm run preview:reach` from the repository and open the printed link on the same computer. A fresh tab starts on Lantern Isle. The current build can resume from tab storage on refresh. Updates may reset playtest progress. Your normal save stays separate. Press Ctrl+C to stop serving the link.

Explore the abandoned cottages, gather timber near the quay and wade out along the pier to see the damaged skiff. Walk to the ruined lighthouse for a wider view of the reefs and open water. **Map → Sites** lists discovered landmarks and **Map → Islands** lists the islands you have mapped.

**Back to the pass** on the Wake bar works anywhere on Lantern Isle. To revisit, descend and choose **Continue to the harbour** at the overlook in the playtest. Both crossings are free and keep the same expedition. The next visit resumes where you left the island.

### Campaign playtest

Choose **Set sail** near the quay. Tap nearby water to move or tap **Gull Rock** on the compass and choose **Sail**. Tap a new heading while under way, switch to **Run quiet** to slip past patrols, or tap the boat to stop. **Waterline → Steer** plots a course from the waves or the dial. **Ship** opens deck orders. **Chart** lets you plan a longer passage. Win a blockade, go ashore and walk to sites on the same map. Return to your vessel and **Cast off**.

Secure four outposts and the fortress in each sea. Defeat its guardian at the fortress dock to open the next sea. See the [campaign guide](PLAYTEST.md) for refitting, convoys and mid-campaign saves.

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

**Planned introduction.** The player finds the remains of previous expeditions around the abandoned settlement. A distant silhouette hints at what lives offshore.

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

Run `npm start` and open the [chart preview](http://localhost:8080/tools/coast.html) to inspect all seven islands without changing a save. Enter a world seed and select an island to trace a clear water route to its beach. The chart measures distance in hexes. Sailing costs and hazards are still to come.

| Property | Existing world | Drowned Reach target |
|---|---|---|
| Radius | 85 | 100 |
| Total hexes | 21,931 | 30,301 |
| Ocean / land | Mixed | 70% / 30% |
| Major / minor islands | — | 6 / 15–25 |
| Primary traversal | Walking | Sailing and walking |
| Home base | Sanctuary | Harbour |

### Regions

Give each region a silhouette and palette recognisable from a distance, with its own resources, encounters, enemies and hazards.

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

At zero hull, end the expedition and return the wanderer to the harbour. Lose unsecured cargo, leave recoverable wreckage at the sinking location and retain permanent upgrades. Always provide a basic seaworthy vessel so that losing cargo or repair materials cannot end the campaign.

## 6. The harbour

The harbour serves as the local sanctuary. Show the ruined settlement growing into a working port as the player restores its buildings.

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

See [Naval combat ideas](combat_ideas.md) for alternative designs to try during playtesting.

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

Keep the Wake as the expedition clock. Make the choice to press on visible in the sea around the ship.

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

Move weather independently across the map. Give enough warning for players to choose a safer route or risk a shortcut.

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

Directional currents reward sailing with the flow and increase costs against it. Strong currents can move the vessel, sometimes towards hidden locations. Better rudders reduce the penalty.

Optional activities include fishing, treasure hunting, wreck salvage, pearl diving, underwater expeditions, monster contracts, merchant escorts and distress signals.

## 11. Island exploration

Give each major island a local story, challenge and reward worth leaving the ship for.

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

Ancient structures hold the Leviathan beneath the ocean. Overcome all three guardians to access its lair. High Wake can trigger a hunt before the lair opens. Keep escape possible during these encounters.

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

Victory permanently calms the central abyss, ends the Leviathan's hunts and reveals the way to a future third zone.

## 14. Technical architecture

### World and character state

**Implemented in save format 53.** The first land keeps its original seed, radius and layout. The game stores the wanderer and expedition once. The first crossing creates a distinct Reach map with radius 100. Each map keeps its own position, discoveries, enemies and progress. Only the active map stays live.

| Scope | State |
|---|---|
| Shared game | World seed, player, permanent progression, equipment, techniques, research, active expedition and active zone ID |
| Existing world | Seed, map memory, walked ground, world changes, waystones and guardians |
| Drowned Reach | Seed, map memory, walked ground, world changes, lighthouses, harbour, ship, landing location and guardians |

Each zone definition supplies radius, terrain generation, enemy and encounter pools, movement rules, resource distribution, environmental effects, home base, progression requirements and guardian encounters.

Keep the existing land's seed and generation unchanged. Derive the second seed once the player first enters. Preserve each zone's position and exploration independently even where coordinates coincide.

### Save compatibility

**During development.** The preview must never read or overwrite the player's regular save. A new build may discard incompatible playtest progress. Skip migrations between development builds.

Keep enough state to finish a full expedition in one session. The skiff must stay where the player docked while they explore an island, and their cargo must make it back to port. Add save and reload support for new mechanics once their rules settle.

**Before release.** Support the upgrade from the released Zone 1 game to the finished expansion. Test with copies of real Zone 1 saves, including a cleared pass, a battle in progress and a player halfway down the stair. Verify that the map, character and expedition survive the upgrade and a subsequent reload. Check saving and resuming at sea, ashore with the vessel docked and after a wreck.

**Already implemented.** Format 52 saves resume in the first land with the same map and expedition, even mid-fight or partway down the stair. The next save or export writes format 53. Formats 50 and 51 retain their existing carry-over rules. The pass stays open after a prior victory.

The harbour and pass support saving, reloading and importing in both directions. The expanded coast keeps format 53 and upgrades the original harbour's terrain and resources from version 1 to 2. Every old standing position and the original timber node still work, including when the island was inactive at save time.

### Performance

Fully instantiate only the active world. Rebuild terrain from seed and apply saved changes on return. Load zone assets on demand, reuse rendering and combat systems and scale ocean effects down on lower-powered devices. Benchmark loading, movement and frame times against Zone 1 on desktop and mobile. Track save size as exploration expands.

## 15. Implementation roadmap

Work through the milestones one task at a time. Use the smaller scope in section 16 for the first playable build, then fill out the remaining targets. Check each exit criterion before marking the milestone complete.

### 1. Multi-zone foundations (High)

- [x] Introduce zone definitions
- [x] Separate permanent and zone-specific progress
- [x] Remove single-world radius assumptions
- [x] Generate independent worlds
- [x] Switch zones
- [x] Migrate existing saves
- [x] Connect the Stair-warden victory to descent
- [x] Enable return travel
- [x] Regression-test the existing game

**Exit check.** Defeat the Warden, enter a placeholder second world, return and reload without losing progress. Repeat with a previously cleared save.

### 2. Ocean generation and rendering (High)

- [x] Generate ocean terrain
- [x] Place major and minor islands
- [x] Shape beaches and coastlines
- [x] Vary water depth
- [x] Animate water
- [x] Add reefs and ocean decorations
- [ ] Distinguish regional environments
- [x] Validate navigability across seeds
- [ ] Benchmark mobile performance

**Exit check.** Generate visually distinct ocean worlds with reachable objectives across the test seeds.

Run `npm run sim:coast -- 1000` to check all 7,000 beach approaches, connected land, the starting supplies and the limits of walking with a raft. Run `npm run check:coast` for the harbour, atlas, lighthouse walk, flat view and chart preview in Chrome. Add `-- --bench` to compare the two maps at desktop and emulated phone sizes. The other regional environments and measurements on physical phones remain open.

### 3. Sailing (Medium–high)

- [x] Model the starting vessel
- [x] Implement sailing movement
- [x] Route across water
- [x] Dock at a coast
- [x] Disembark and reboard
- [x] Animate the ship
- [x] Track hull durability
- [x] Recover from shipwrecks
- [x] Keep track of the docked vessel and its cargo during the expedition

**Exit check.** Sail to another island, explore on foot, return to the docked vessel and sail home in one session.

In the local preview, `npm run check:sailing` tests the helm, course changes, interruptions and touch controls. `npm run check:fleet` visits Gull Rock, fights on land, reboards and returns to Lantern Isle to bank cargo.

### 4. Harbour and ship progression (Medium)

- [ ] Create the harbour interface
- [ ] Repair vessels
- [ ] Upgrade components
- [ ] Add crafting resources
- [ ] Manage cargo
- [ ] Build additional ship classes
- [ ] Restore harbour buildings
- [ ] Activate lighthouses

**Exit check.** Complete a round trip that gathers resources, returns to port and upgrades the ship.

### 5. Naval combat (High)

- [ ] Move sea monsters on the map
- [ ] Implement naval battle states
- [ ] Grant component cards
- [ ] Target the hull
- [ ] Add naval effects
- [ ] Handle boarding
- [ ] Build initial monsters
- [ ] Add battle animation and audio
- [ ] Balance existing builds

**Exit check.** Resolve sea monster encounters through the existing card system, including escape and defeat.

### 6. Ocean hazards (Medium–high)

- [ ] Apply ocean Wake stages
- [ ] Move weather across the map
- [ ] Implement currents
- [ ] Render fog
- [ ] Add whirlpools
- [ ] Resolve storm damage
- [ ] Warn of approaching hazards
- [ ] Introduce the roaming Leviathan

**Exit check.** Demonstrate escalating danger over an expedition and a viable response to each warning.

### 7. Exploration content (High content volume)

- [ ] Populate major islands
- [ ] Write ocean encounters
- [ ] Write island encounters
- [ ] Salvage wrecks
- [ ] Add fishing
- [ ] Explore underwater sites
- [ ] Add equipment and relics
- [ ] Build regional quests
- [ ] Hide optional locations
- [ ] Implement dungeons

**Exit check.** Each region offers a distinct activity, challenge and reward.

### 8. Guardians and final boss (High)

- [ ] Track the three anchors
- [ ] Build the Drowned Admiral
- [ ] Build the Maw Below
- [ ] Build the Stormcaller
- [ ] Grant guardian rewards
- [ ] Implement the Leviathan fight
- [ ] Play the ending sequence
- [ ] Reveal the future Zone 3 entrance

**Exit check.** Complete the expansion starting from an existing Zone 1 save.

### 9. Polish and balancing

- [ ] Compose ocean music
- [ ] Add ambient ocean audio
- [ ] Polish ship and monster animation
- [ ] Balance resource acquisition
- [ ] Balance old and new gear
- [ ] Extend automated expedition simulations
- [ ] Finish saving and restoring expansion progress, including at sea, ashore and after a wreck
- [ ] Test [migration from the released Zone 1 game](#save-compatibility) and recovery
- [ ] Test numerous procedural seeds
- [ ] Compare mobile and desktop performance
- [ ] Play through the full campaign

**Exit check.** Finish a campaign from a fresh start, confirm migrated saves still work and document performance and balance results.

## 16. First playable version

Start with the zone transition, ocean generation and sailing. Then build enough of the harbour, combat, weather and island content to play a complete expedition. Test whether choosing a route, leaving the boat, fighting a monster and deciding when to return are enjoyable together before producing the remaining regions.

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
