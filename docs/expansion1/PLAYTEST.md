# Sailing the Drowned Reach

This guide covers the local campaign on `expansion-1`. The public game still stops at the overlook. The [design draft](DROWNED_REACH.md) describes other ideas and the original short skiff trial.

## Card-only combat preview

For the separate [Four Bells mockup](../../tools/browser/mockups/four-bells/README.md), run `node tools/browser/mockups/four-bells/standalone.mjs --serve` and open its printed link. Choose **Fleet → Six-sea voyage** to unlock the same seven hulls over six duels. Use **Sea trials** to compare any ship and sea immediately. Movement comes entirely from cards. The campaign below uses the sailing map, land deck, crew stations and silver economy.

Append `#gear` to compare hulls. Each hull supplies two specific cards. Choose a weapon and a fitting for two more pairs. Pick your own six orders, then compare **Ship first** and **Orders first** to see your opening hand. Confirm with **Use deck** to return to Fleet.

To feel the difference, try the [Whaler and Storm Brig openings](../../tools/browser/mockups/four-bells/README.md#compare-two-ships) against the same opponent. The Whaler chains quiet hits. The Brig repairs its guns and builds Wake for its next volley.

Append `#cards` to explore all 122 naval designs. Use `#chain` to jump into a guided combo or try **Orders → Chain fire → Load → Use deck** with **Reef Cutter** on the **Shattered Coast**. Play **Pump out → Reef run → Scattershot → Splinter storm** to see how two hits chain together.

Use **Fleet → Build deck** between voyage fights. Pick a local reward after each victory. **Bring aboard** adds an extra copy to this voyage. **Learn only** keeps the deck lean. Earn signatures through ship wins and legendary manoeuvres through challenges. The deck’s **Log** tracks both. Use **Log → Export** to take your collection and saved decks to a different preview address. The current voyage stays in its tab.

## Start here

Run `npm run preview:reach` and open the printed link on this computer. A fresh preview starts you at the quay with the stair cleared. It uses your expedition’s real deck, equipment, health and rewards on land. You can also import a first-land save and take that character down the stair.

**Keep your progress.** Refresh to resume in the same tab. Before closing it, choose **Export campaign** at a dock or under the ship’s **Log**. Use **Menu → Import save** in any new Reach preview and confirm the file. Importing replaces that tab’s game. The regular game keeps its own save. The standalone skiff trial has a separate score and replay.

1. At the quay, open **Shipyard** and choose a free Lantern Skiff or Reef Cutter. **Cast off** to take your ship onto the map. The **Set sail** shortcut uses the Skiff by default. Tap **Gull Rock** on the compass to see the route. Choose **Scout** to inspect the blockade. Return to the map, open **Waterline** and choose **Sail**. The blockade will intercept you.
2. Open **Guide → Sea fight**. Rehearse a shift, a turn and a brace, then choose **Back aboard**. The trial moves cost no crew. Use **Come about** or shift to line up the bow with the gold diamond. Fire the harpoon. Check incoming damage before **End round**. A broadside is powerful when you overlap the enemy, and loud enough to attract trouble.
3. Win and open **Prizes**. Try Twin bolt in place of Oak ribs. The ship gives up six maximum hull for another harpoon shot. The ribs stay in your locker.
4. **Go ashore**. Tap the supply marker on the map or use **Island** to walk to it. Take supplies, or swear a harder oath before touching either sentry. Both options chart a dive.
5. Walk to a sentry and choose **Fight**. Play your ordinary Everwake cards. Take the spoils. Defeat both sentries to open the final guard. Winning secures a repair dock, banks cargo and earns a crew drill.
6. Walk back to the ship marker. At a secure dock visit **Hulls**, **Systems**, **Fittings** and **Crew**. A new hull inherits as many fittings as it can hold. Each hull then remembers its own layout. Under **Fittings**, pick a numbered slot and choose an owned card to replace it in place.
7. For a shorter test, return to the skiff after the first land battle. Choose **Cast off**, zoom out and drag the map to see Lantern Isle. Tap the island, choose **Sail** and **Go ashore** when you reach the quay. Check that your cargo has turned into silver and the fitting is still installed.

## The voyage

### At the helm

- **Move.** Tap nearby water once to sail one nautical mile. Tap farther water, a marker or an island to see a gold course. Tap again or choose **Sail** to follow it. A long press while stopped previews even a short move. An island leads to its mooring. The boat stops at moorings and encounters.
- **Steer.** Tap a new destination once while moving. The camera follows the hull through the turn. Drag to look ahead, pinch or scroll to zoom, and use the centre button to find your ship again. The compass turns with the map. Tap a suggested bearing once to plot and again to sail.
- **Pause.** Tap your boat or destination, choose **Stop sailing**, or press Esc. Hiding the tab also stops the ship. Finish the passage with **Sail**, including after a reload in the same tab. Use × on a stopped course to clear it. A second × hides suggestions until you cast off again.
- **Read the water.** Dashed red circles show the reach of visible patrols while you plot. A red ring on your course forecasts an interception, including any change in Wake along the way. Watch the distance to the next squall or threat. **Run quiet** lowers Wake, seeks a safer route and sails at 60% speed. Switch back with **Full sail**. You can change either setting under way.
- **Plan farther ahead.** **Ship** opens deck orders. **Log** tracks progress and exports a save. **Chart** shows the islands, contacts and moving squalls. Pick a destination and choose **Back to map** to inspect the course or **Sail on the map** to start moving. Plotting costs nothing. A destination can be sealed even if you can reach the water beside it.

### From the waterline

At the quay on the default seed, choose **Set sail → Waterline**. Leave the skiff still. **Horizon** frames the eclipse and all three pillars. **Astern** looks along the course. **Broadside** brings you close to the waves. Use **Hide controls** for a clear view and tap anywhere to restore them. **Map** returns to the overworld while a passage continues.

Choose **Steer**. Tap water, a visible ship or tower, or the dial to plot a course. Tapping the horizon gives a longer bearing. While stopped you can check the destination, predicted weather and interception before pressing **Sail**. Once moving, tapping a new heading steers immediately. The centre of the dial stops the ship. A second tap clears the held course. With the dial focused, arrow keys choose bearings and Enter stops or clears.

The dial faces north and reaches 12 nautical miles from the skiff. Green circles show berths, red triangles show threats, pale diamonds show supplies and wrecks. As a short test, tap the pale diamond four miles east on the default seed. Sail there, choose **Take shelter**, reopen **Waterline** and use **Plot next** for Gull Rock. Reefs and patrols follow the same rules in both views.

**Abyss** on the map opens the lookout. Compare the three anchors before and after a guardian. Each has two chains. Salt binds the first two seas, Storm the next two, and Bone the final pair. The latest release can be replayed from **Log**. The reduced-motion and painted views show the broken shackle directly.

### Crossing the six seas

Use **Log → Regional charts** to find unfinished work. The distance to a lead is measured in a straight line. The plotted course accounts for reefs, land and patrols. **Pilots** offers passage between secure docks with an empty hold. It is unavailable while escorting a tender.

To open the next sea, secure any four outlying islands, take the fortress marked ◆ and challenge its guardian at that dock. Six chains lead to the red eye in the Black Abyss. The Leviathan dives at each quarter of its health. Mend stations before ending the round, then look for the heart in the last stage. Victory opens **The first morning**. Return to it in **Log**. Pursuits, breaches and falling chains end for this tide. Each mile within 18 miles of the eye removes three Wake. Marked enemies remain. You can keep exploring or return to Lantern Isle and choose **Log → Next tide** to reset encounters with a stronger sea and keep the fleet.

| Sea | Fortress | Captain ashore | Guardian at sea | Convoy figurehead |
|---|---|---|---|---|
| Shattered Coast | Sunken Crown | Drowned Sexton | Keeper of the Shoals | Kingfisher |
| Driftwood Sea | Hullcourt | Shipbreaker | Timber Queen | Oak ram |
| Glass Sound | Chorus Isle | Hollow Cantor | Choir of Glass | Snow petrel |
| Cinder Strait | Iron Kiln | Cinder Provost | Furnace of the East | Forge hound |
| Verdigris Deep | Maw Island | Root Saint | Green Maw | Green serpent |
| Mourning Sea | Port of Silence | Last Pallbearer | Drowned Admiral | Pale moth |

### Local rules

Scout the approach to see the expected Wake, weather and combat rule at the first interception. **Guide → Sailing** lists every condition. The coloured line during a battle shows its current effect. A patrol, escort, legend or guardian keeps its own sea on later tides. In open water the closest unlocked anchorage determines the weather rule and any pursuit.

| Waters | How to adapt |
|---|---|
| Shattered Coast | **Reef cover** gives 3 guard if your first shift is to port in an odd round or starboard in an even round. Arrive under quiet sail for 5 instead. Turn an intact bow into the Keeper’s breaker to escape its drag. |
| Driftwood Sea | A **timber wall** cuts the first hit each round by up to 4, leaving at least 1 damage. Break it with a small hit first or slip past the opening wall under quiet sail. |
| Glass Sound | A **glass echo** adds 18 Wake per loud shot until a harpoon hits that round. Full sail adds 1 Wake every 3 miles. Try baffles, a muffled salvo or a quiet approach. |
| Cinder Strait | **Furnace wind** adds 5 damage to a broadside, then floods the guns. Leave crew to repair or intercept in a squall to keep the bonus without flooding. |
| Verdigris Deep | **Blood vines** heal the foe by 4 per damaged station just before they fire. Fit a Shipwright and mend faults first. Sailing through kelp at full speed with damage adds 2 Wake per mile. |
| Mourning Sea | **The last bell** takes 6 hull through guard if you end an even round with no crew left. At 70 Wake it rings every round. A fifth hand can keep the bell quiet. |

## What to try in combat

- **Position.** Red fire stays locked on the announced lanes. Move clear or brace. Chain shot and the Mist flask cancel red fire. Amber manoeuvres can still hit. Evade their marked lane or interrupt them with a precise harpoon.
- **Breakers.** Turn or shift to meet a crest with an intact bow. Riding it removes eight Wake and gives one extra crew next round. Moving completely clear avoids the crest, though a guardian’s drag still pulls on the hull. Brace to absorb it.
- **Armour.** Open the plating with a harpoon on the weak point or a broadside with all three lanes aligned. Fire follow-up shots before the next round restores the plate.
- **Falling chains.** The violet lane stays dangerous through fog. The first loud discharge adds six force to that round’s fall. Shift clear, use quiet weapons or call **Muffled salvo** before firing a broadside.
- **Stations.** Train techniques at a secure dock and assign one to each station on a hull. Tap a working station in battle to call its crew. Each technique works once per fight. You can call one per round in addition to playing fitting cards.
- **Damage.** A snared helm makes shifting more expensive. Flooding disables guns and leaks hull. A broken bow disables the harpoon. Tap a damaged station to mend it or use **Damage control** to clear every fault and recover hull.
- **Noise.** Calm changes to Stirred at 34 Wake and Close at 70. Orders marked ! can reach 100. A breach can steal a killing blow. Cut cargo to escape or risk six hull to keep it. During the final confrontation, a breach costs ten hull instead. The warning uses the loudest possible roll.
- **Cards.** Active fittings spend crew and charges. Play up to two each round. Use **Hand** to compare charges, crew, incoming damage and the possible Wake range. The gold row plays the card straight away. Charges refresh every fight. Passives share the same slots. One inlay costs eight pearls plus silver and gives one extra charge per fight.
- **Failure.** A tow or defeat returns you to Lantern Isle with the fleet and bank intact. Sinking leaves half your cargo, rounded up, at the wreck. Sail to the lost cargo and recover it before another laden ship sinks. Cargo cut loose is gone. See **Last watch** at the dock or in **Log** for the decisive damage, upgrade suggestions and directions back to the wreck.

## Building a fleet

Inspect the seven ships under **Hulls** at any secure dock. The second chain opens Tier II and the fourth opens Tier III. Pick any ship in an open tier. Switching back is free. Unload first if your cargo exceeds the new hold. A new ship copies the fittings that fit and your station assignments. Each berth then remembers its own equipment, station orders and refits. Early purchases from older campaigns stay yours.

| Tier | Silver | Command | Hull | Slots | Hold | Knots | Why take it |
|---|---:|---|---:|---:|---:|---:|---|
| I | Free | Lantern Skiff | 20 | 2 | 12 | 9 | Turn free once a round. Weak-point harpoons hit for 2 more. |
| I | Free | Reef Cutter | 25 | 3 | 17 | 12 | Shift free once a round, even through a snare. |
| II | 110 | Whaler | 42 | 4 | 30 | 13 | Harpoons hit for 3 more and shed 6 Wake. |
| II | 110 | Storm Brig | 38 | 5 | 27 | 15 | Add 1 per broadside lane and a fifth crew member in squalls. |
| III | 260 | Iron Galleon | 74 | 6 | 40 | 10 | Start with 4 guard each round. |
| III | 260 | The Far Lantern | 55 | 7 | 48 | 18 | Five crew. Powder makes 10 less Wake, down to 3. |
| III | 260 | Ancient Ark | 65 | 8 | 42 | 12 | Five crew, a free turn each round and eight fittings from day one. |

- **Refit your favourite.** The table gives base stats. The yard compares your fitted ships. Wins on the same hull unlock refits at 2, 5, 9, 14, 20 and 27 victories, subject to chain progress and an eight-slot cap. Each refit adds one slot, seven hull, four hold and one knot of speed at full sail. The eight shared systems each have six ranks.
- **Earn equipment.** Each sea offers a prize after the first blockade and another after seven marked patrols. Track bounties for silver and follow three clues in **Legends** to win a unique fitting in each sea. The locker has 40 fittings, including 24 active cards.
- **Train the landing party.** Your first mate gives one benefit at sea and another on land. Recruit six more to join Bryn and Edda. Each new secure dock and every fourth naval win gives a drill. Split drills between the launch and honing or cutting cards. Keeping one, three and six oaths in a sea raises its banner through three ranks. Choose one banner under **Crew**.
- **Upgrade the launch.** Company rank comes from outposts and naval victories. The rank carried ashore is limited to one above the launch tier. All six upgrades cost 228 silver and 15 drills together. Party skills unlock at tiers one, three and five. Tier six lets you play and keep an extra hand card. Shield crew reward Guard, Boarding hooks punish parries, and Lamp divers build Glow for weapon skills. Inspect enemies under **Island** and change party at an unsecured beach.
- **Dive.** The supply chart reveals a wreck off each island. Keep one air per row for the ascent. A repair kit pumps five air once per dive. Pass through both gold seals with a bell rated for that sea. At bottom, spend two extra air and add 22 Wake to lift that sea’s fitting. **Surface** keeps the ordinary haul and spends the wreck. **Cut free** leaves the wreck open for another try. If all seven wrecks in a sea are spent, the yard can rebuild a missed fitting for 18 pearls.
- **Escort a tender.** After a guardian falls, visit **Pilots → Convoy routes**. Each region has routes with two, three and four interceptions. Defend at the indicated moorings. Cover the blue lane with any station or spend one crew to signal the tender. Its damage persists across the voyage. A successful first delivery unlocks a figurehead. Complete harder routes to buy its next ranks. Mount one alongside your banner. Each delivery lights a beacon at its destination. Within seven miles of its berth, a crossing loses two Wake per mile and avoids squalls and pursuit. Marked patrols and powder still carry risk. Find the lit approaches under **Log → Beacon routes**.

## Testing upgrade pressure

Use `npm run sim:sea -- 12` for 780 isolated encounters with full hulls and zero initial Wake. Use `npm run sim:shore -- 8` for 480 land trials with full health, Bryn, one potion and no oath or terrain bonuses. The pilots use visible information. These are small, repeatable comparisons of equipment. A human captain may find other ways through.

| Opponent | Starting equipment | Intermediate equipment | Advanced equipment |
|---|---|---|---|
| Keeper of the Shoals | Skiff 11/12 | Whaler 12/12 | Fleet 12/12 |
| Timber Queen | Skiff 4/12 | Whaler 12/12 | Fleet 12/12 |
| Choir of Glass | Skiff 0/12 | Whaler 12/12 | Fleet 12/12 |
| Drowned Admiral | Skiff 0/12 | Whaler 0/12 | Fleet 12/12 |
| Leviathan | Skiff 0/12 | Whaler 0/12 | Fleet 12/12 |
| Drowned Sexton | New deck 8/8 | Honed deck 8/8 | Shield crew 8/8 |
| Shipbreaker | New deck 0/8 | Honed deck 8/8 | Shield crew 8/8 |
| Cinder Provost | New deck 0/8 | Honed deck 3/8 | Shield crew 8/8 |
| Last Pallbearer | New deck 0/8 | Honed deck 0/8 | Shield crew 8/8 |

**Fleet** uses a different ship and equipment in each sea. Even at the final tier, the Leviathan took an average of 13.9 rounds and dealt 69 damage. On land the last two columns share a veteran deck and renown. The shield crew have the fully upgraded launch. Try the same playthrough on a second tide to see how much the upgrades carry over.

## Testing the 12-hour goal

The goal applies to an exploration-heavy playthrough. The main route can be much shorter. These are automated runs of the turn system, with no simulated reading or thinking time.

| Seed and route | Naval wins | Land battles started | Courses | Dives | Convoys | Rescues |
|---|---:|---:|---:|---:|---:|---:|
| `everwake` | 51 | 91 | 47 | 0 | 0 | 1 |
| `rimward quiet` | 37 | 90 | 33 | 0 | 0 | 0 |
| `everwake --harpoons` | 87 | 106 | 137 | 6 | 3 | 3 |
| `everwake all oaths --stations --salvage` | 206 | 127 | 626 | 42 | 18 | 3 |
| `everwake all skiff` | 211 | 127 | 632 | 42 | 18 | 4 |
| `everwake --fleet=0,2,4 --stations` | 128 | 106 | 217 | 12 | 3 | 5 |
| `everwake --fleet=1,3,5 --stations` | 93 | 106 | 143 | 6 | 3 | 3 |

All runs use `--overworld`. The full oath run covered 10,023 nautical miles, 640 naval rounds, 2,567 naval orders, 2,276 land battle actions and 272 dive moves. Counting 206 naval wins and 127 land battles gives 333 encounters. Those would need to average about **2 minutes 10 seconds each**, including time spent travelling, reading, diving and refitting, to reach 12 hours. This is a pacing benchmark. Actual human playtime and the point where fights start to feel repetitive still need measurement.

For a timed playtest, open **Log → Active time**. You can compare naval fights, land battles, sailing, dives and time ashore. The log marks the first dock you secured, each broken chain and the end of the final fight. Time is estimated between successful actions. Hidden tabs and gaps longer than two minutes are skipped. Times travel with the exported save and reset at the next tide. Older campaigns and simulator saves start measuring partway through a tide, so their totals are labelled **Partial tide**.

Note which optional activities drew you away from the next guardian, the last upgrade that changed your tactics and the first point where you could win without reading the lanes.

## Jump to a later save

Run the following from the repository root.

```sh
npm run sim:fleet -- everwake all oaths --stations --salvage --overworld --samples
npm run check:sailing
npm run check:helm
npm run check:breakers
npm run check:shore
npm run check:chains
npm run check:fleet
npm run check:fleet-late
```

The simulation writes importable files to the ignored `shots/crew/` directory. Use **Menu → Import save** on the walking map. These are real campaign saves generated by playing the commands through the turn system.

| File | Starting point |
|---|---|
| `first-landing.json` | The opening hand in the first sentry fight |
| `captain-1.json` through `captain-6.json` | Ashore against each fortress captain, with the deck and party that reached them |
| `diving.json` | Inside the first wreck |
| `escort.json` | First convoy battle |
| `dock-2.json`, `dock-5.json` | Before the second or fifth guardian |
| `legend-1.json` through `legend-6.json` | At each optional legendary encounter |
| `guardian-1.json` through `guardian-6.json` | Each guardian’s opening round |
| `final-dock.json` | The fully progressed fleet before the trip to the Abyss |
| `leviathan.json`, `epilogue.json` | The final battle and its aftermath |

Use `npm run sim:fleet -- everwake --overworld` for the shorter route. The `--overworld` option follows map courses one mile at a time and checks the predicted stops. Omit it to compare with the original sailing legs. Use `--fleet=0,2,4` to try the Skiff, Whaler and Galleon. Each number is the ship’s position in the table, counting from zero. Add `quiet` to use quiet sailing, `skiff` to keep the original hull, or `all` to include the optional routes. Quiet sailing still allows the crew to use powder in a fight. `--harpoons` forbids powder and enables station training. Use `--stations` to train the watch with mixed ordnance. `--salvage` seeks the six deep fittings. `--party=hooks` or `--party=lamps` changes the preferred landing party. Add `--next-tide` to carry the fleet through a second campaign. The browser checks require Chrome. Pass `-- shots` to a browser check to save screenshots in an existing directory.
