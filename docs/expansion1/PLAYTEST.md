# Sailing the Drowned Reach

In the private campaign on `main` the crew sails the ship during battles. Plan attacks, guard and boosts from your hand. If you have an hour to test, read [what to look for](#what-to-look-for) first. Try [the new islands](#the-broken-span), [naval encounters](#try-the-corsair-at-salt-steps), [ship roles](#try-two-builds-at-the-sunken-crown) and [dangerous crossings](#try-the-living-ocean-at-widows-knot). The regular game still stops at the overlook. See the [expansion checklist](ROADMAP.md) for earlier builds and open work, or the [original design](DROWNED_REACH.md) for the short skiff trial.

## Start here

**On this computer.** Run `npm run preview:reach` and open the printed link on this computer. A fresh preview starts you at the quay with the stair cleared, 36 health and a deck of 23 cards, about what a first expedition brings down. First-time notes are on, as they are for a new player. Land fights use the expedition’s own deck, equipment, health and rewards. You can also import a first-land save and take that character down the stair.

**Keep your progress.** Refresh to resume in the same tab. Before closing it, choose **Export campaign** under the ship’s **Log → Record**. Use **Menu → Import save** in any new Reach preview and confirm the file. Importing replaces that preview’s game. The regular game keeps its own save. With one game open in two tabs you are asked which to keep, and **Menu → Download backup** has the other. The standalone skiff trial has a separate score and replay.

**Private phone build.** Run `npm ci --ignore-scripts` once, then `npm run build:playtest` prepares `_playtest/` for private testing. It bundles the game into a few files. Use `npm run build:playtest -- path/to/empty-folder` for another copy. Serve the folder privately over HTTP and open `reach-playtest.html`. That page keeps a separate save on the device after the tab closes. Clearing the browser’s site data clears both saves. `npm run check:playtest` runs the page in an emulated phone on this computer.

**Unlisted link on GitHub Pages.** Each deploy also publishes the phone build in a folder named by the repository secret `REACH_PLAYTEST_PATH` (16 or more of a-z, 0-9 and -). Nothing links to it and search engines are asked not to list it, but anyone with the link can play. Change the secret and run **Deploy to GitHub Pages** to move it. Delete the secret and deploy to take it down.

**After an update.** A voyage from an earlier build still opens. If the rules have moved past what the ship holds, it is fitted to the new ones, you are paid for what goes, and a fight whose rules changed starts over. A short note says so when you continue.

**Only on a new voyage.** The chart is drawn when a voyage begins, so an older voyage keeps its own. Start again to meet the varied island guards, their greater strength in later seas, the [deeds ashore](#deeds-ashore) and seas that keep their guardian for the end. Every other change reaches an older voyage too.

**Older fleets.** A campaign created with station combat still uses those rules. Finish the current encounter, export a copy and choose **Switch to Four Bells** at a secure dock to use cards for future sea encounters. You keep your ships, silver, fittings, landing party and chart progress. The switch is permanent for that save. The separate [standalone study](#standalone-card-preview) keeps its own collection. If a Four Bells fight is already underway, finish it with its original rules. Your next contact uses the new cards.

1. Choose **Dock** at Lantern Isle. The first dock page asks only for a ship and a course. The rest opens when you have won a dock. Try the free Lantern Skiff or Reef Cutter. Open **Captain’s deck** to see the three pairs and your first five cards. The default build works. For a louder Skiff, choose **Buy & fit** on **Long guns** in the **Armoury** for 12 silver, then **Save deck**. Closing the page with changes asks whether to keep them.
2. Choose **Cast off & plot** to inspect a route to Gull Rock. On a first voyage **Sail** stops by itself at a stranded ferryman on the way. Later you choose between **Sail**, straight through, and **Sail & hail**. Take a guide for the island or an extra hand for the fight. Keep the course and switch between the map and **Waterline** as you cross.
3. At the Gull Rock blockade, read the attack above the water. A coach stays for the first three turns and warns you of a heavy strike. Try the highlighted cards. With the stock Skiff, **All hands → Veiled tack → Lantern wick** deals 18. With the stock Cutter, **Reef run → Double charge → Crossfire** deals 21. Both cover the first 9 damage. Hover or hold a card to preview it. You can stop early or choose a fourth card.
4. Choose **Resolve turn** to commit. After a win, choose **Bring aboard** and a card to try it in your next opening hand, or take gear or silver. This choice settles the battle and returns you to your actual position on the chart. The **Prizes** page also offers campaign fittings at milestones.
5. **Go ashore**. Use **Island** at the beach to spend a guide if you took one. Otherwise walk to the supply site. You can still search for supplies after using a guide. From your second dock on, the site also offers a harder oath before either sentry. Either supplies or an oath charts a dive.
6. Walk to the last guard and choose **Fight**. Play your ordinary Everwake cards. The first dock has no sentry in the way. After that, clear either sentry to open the final guard. Winning secures the anchorage, banks cargo and earns a crew drill. Read the keeper’s note and walk back to your ship. **Dock** is where your own crew repairs and refits the ship.
7. Choose **Improve a ship card** for a free upgrade. Pick one of the two cards and **Save deck**. Try **Log → Leads** and **Knocking below** to search the drifting stores between Gull Rock and Lowtide. Then plot a course to Lowtide and try the tuned card in the next battle.

For a shorter test, return to the skiff after the first land battle. Choose **Cast off**, zoom out and drag the map to see Lantern Isle. Tap the island, choose **Sail** and **Go ashore** when you reach the quay. Check that your cargo has turned into silver and your deck is still fitted.

### First playtest

**The missing keepers** follows the six lamps of the Shattered Coast. Secure any four outposts in any order. The compass names your next task, and the lit button does it. It favours a beach you have already opened, and the log keeps the notes you find even after you break the first chain. Bounties and convoy work take priority over suggested bearings.

Allow 45–60 minutes for a first session. Stop the clock wherever the player gets to. If they continue after Gull Rock, try three other outposts, then defeat the Drowned Sexton at the Sunken Crown and challenge the Keeper at its dock. Fit the Keeper’s eye and take the same ship into the Driftwood Sea.

Three automated `everwake` routes used `--bells --overworld --stations --first-chain` on 24 December 2026. The Cutter covered 189 miles, won seven sea battles in 23 hands and fought 11 land battles. Two runs visited all three lights, used a guide, covered 216 miles, won nine sea battles in 26 hands and fought 10 land battles: the Skiff with `--signals --fleet=0,2,4 --tune=1` and the Cutter with `--signals --fleet=1,3,5 --tune=2`. None needed a rescue. A new player’s time is still unknown.

### What to look for

- **The first hour.** Do the compass card and the lit button always agree? Does a note ever stay after its step is done? Is there a moment with nothing to do next?
- **Strikes.** Can you say what a strike will do, on which turn it falls and what would stop it? Did you keep a card back for it?
- **The six seas.** Could you tell two of them apart without reading the name?
- **Ashore.** Is a [deed](#deeds-ashore) a real choice, or a free way past a sentry? Is one sentry too few? Does a small deck cope in the second sea?
- **Where voyages stall.** Note the ship, the deck and what beat you. An automated captain who never spends a drill or strengthens the launch is stopped ashore between the second sea and the last, at single guards and fortress captains. Does the message after a lost landing tell you enough to get past one?
- **The Leviathan surfacing.** After the third chain, is it plain that it can’t sink you?
- **The story.** Read **Log → Story → The missing keepers** from top to bottom after each fortress. What do you think happened?
- **Sound.** Does the music fit each sea, and does it change at the right moment? Has it been checked on a real phone?
- **Two tabs and an update.** Open the game twice and play on in both. Is the question clear?
- **The dock's pages.** Can you find where to repair, buy a fitting and pick the next place to sail without being told? Is anything you wanted missing from **Leads**?
- **Lantern Isle.** Which repair did you buy first, and why? Did it change how you sailed the next voyage? Is the great lamp worth its price?

### Playtest record

Copy this table for each session. Include the build, seed and device so later results can be compared. Use [Log → Record → Active time](#testing-the-12-hour-goal) alongside the actual session length. Record where a player needed help. The [first-hour](ROADMAP.md#first-hour-playtest) and [full-voyage](ROADMAP.md#full-voyage) checks stay open until there is human playtest evidence.

| Observation | Record |
|---|---|
| Starting point | Date, commit, seed, device, fresh or imported save, starting hull |
| Progress | Minutes to the first secured dock, furthest port at 45–60 minutes, first chain if reached |
| Readability | First time the player predicted hull loss and the station at risk. Could they explain what Rally would change before playing it? |
| Decisions | First tune, purchase or hull change, what they passed up and why |
| Ship roles | Which post they expected to save crew, whether the trial changed their mind and which upgrade they passed up to afford it |
| Fleet | Hull wins, chains and silver at the first choice to refit, change ships or keep saving. Would they make the same choice a chain later? |
| Risk and recovery | First deliberate breach, quiet detour or recovery from a damaging salvo |
| Longer runs | Active time by activity, first routine sequence, last upgrade that changed tactics and reason for stopping |

## The voyage

### Signals at sea

Three gold lights lie along real passages in each sea. **Leads → Lights** at the foot of the list starts with clues. Sailing close charts that light. Securing one outpost charts all three in the region. **Sail & hail** pauses a through voyage alongside a light. A first voyage stops at its first light without being asked. You can also choose **Hail** within four nautical miles from the map or Waterline. Leaving a light unanswered keeps both choices available.

| Signal | One choice | The other choice |
|---|---|---|
| Stranded wanderer | Bypass one sentry from a local beach. You forgo its loot and the island oath. Fortresses still require both sentries. Once every beach in the sea is open, offer passage for silver. | Add one crew member and four guard on turn one of the next sea fight. Retreat spends the watch. |
| Drifting stores | Restore up to six hull, take a repair kit if there’s room and shed up to 25 Wake. The offer shows the actual change. | Break the seals for a mount or a better grade. Gain 30 Wake, capped at 99. Take silver if the next grade is locked or already owned. |
| False lights | Slip past, take cargo up to your hold limit and shed up to 20 Wake. | Fight a local rival for spoils and bonus silver. A retreat leaves the light in place. |

Answer all three in a sea to learn a missing regional rare, or receive 20 silver if you know both. Equip a learned card at a dock in **Captain’s deck → Orders**. The next tide resets the lights and keeps the learned cards.

### At the helm

- **Move.** Tap nearby water once to sail one nautical mile. Tap farther water, a marker or an island to see a gold course. Tap again or choose **Sail** to follow it. A long press while stopped previews even a short move. An island leads to its mooring. The boat stops at moorings, interceptions and any light you asked it to hail.
- **Steer.** Tap a new destination once while moving. The camera follows the hull through the turn. Drag to look ahead, pinch or scroll to zoom, and use the centre button to find your ship again. The compass turns with the map. Tap a suggested bearing once to plot and again to sail.
- **Pause.** Tap your boat or destination, choose **Stop sailing**, or press Esc. Hiding the tab also stops the ship. Finish the passage with **Sail**, including after a reload in the same tab. Use × on a stopped course to clear it. A second × hides suggestions until you cast off again.
- **Read the water.** Dashed red circles show the reach of visible patrols while you plot. A red ring on your course forecasts an interception, including any change in Wake along the way. Watch the distance to the next squall or threat. **Run quiet** lowers Wake, seeks a safer route and sails at 60% speed. Switch back with **Full sail**. You can change either setting under way.
- **Ways out.** The helm stops before a danger and lists what you can do, each with its price: **Bypass** in extra miles, **Run quiet** in hull, or **Break away**. A patrol on your course is named with what beating it pays. There are never more than four orders, with **Waterline** last.
- **A stop on the way.** A plotted course may offer one wreck, shelter, light or dive near it, up to six miles out of the way. The row says how many extra miles and what you gain. Your port stays set.
- **Look around.** The ship eases beside things worth seeing. You can see 12 nautical miles, or eight in a squall. Each rank of **Sails** adds a mile of sight and two knots.
- **Plan farther ahead.** **Ship** opens deck orders. **Leads** lists where to sail next. **Log** tracks progress and exports a save under **Record**. **Chart** shows the islands, contacts and moving squalls. Pick a destination and choose **Back to map** to inspect the course or **Sail on the map** to start moving. Plotting costs nothing. A destination can be sealed even if you can reach the water beside it.

### From the waterline

At the quay on the default seed, choose **Set sail → Waterline**. Leave the skiff still. **Horizon** frames the eclipse and all three pillars. **Astern** looks along the course. **Broadside** brings you close to the waves. Use **Hide controls** for a clear view and tap anywhere to restore them. **Map** returns to the overworld while a passage continues.

Choose **Steer**. Tap water, a visible ship or tower, or the dial to plot a course. Tapping the horizon gives a longer bearing. While stopped you can check the destination, predicted weather and interception before pressing **Sail**. Once moving, tapping a new heading steers immediately. The centre of the dial stops the ship. A second tap clears the held course. With the dial focused, arrow keys choose bearings and Enter stops or clears.

The dial faces north and reaches 12 nautical miles from the skiff. Green circles show berths, red triangles show threats, pale diamonds show supplies and wrecks. As a short test, tap the pale diamond four miles east on the default seed. Sail there, choose **Take shelter**, reopen **Waterline** and use **Plot next** for Gull Rock. Reefs and patrols follow the same rules in both views.

**Repeatable squall crossing.** In a fresh tab, append `?seed=dawn` to the printed preview link before opening it. Choose **Shipyard → Cast off & plot** for Gull Rock, keep full sail and open **Waterline → Sail & hail**. You meet the ferryman in a squall at mile 11. Staff the next watch, close the report and return to Waterline. Try all three camera angles. The course should still have 15 miles left. Choose **Sail** to enter the blockade at mile 26.

**Abyss** on the map opens the lookout. Compare the three anchors before and after a guardian. Each has two chains. Salt binds the first two seas, Storm the next two, and Bone the final pair. The latest release can be replayed from **Log → Record**. The reduced-motion and painted views show the broken shackle directly.

### Try the living ocean at Widow’s Knot

Run `npm run preview:ocean`. Paste the printed link into a fresh tab for each attempt. Refreshing resumes that tab’s campaign. The Skiff has broken the first chain and starts at mile 287 with **18 of 26 hull**. Bell Shoal lies 17 nautical miles away. The red numbers on the course show two hits. Open **Waterline → Watch** to look into the whirlpool. You can take as long as you like to choose.

| Try | What to look for |
|---|---|
| **Bypass → Sail bypass** | Two extra miles, five against the current, zero hits. Stop halfway, reload and resume. Reach Bell Shoal with all 18 hull. |
| **Sail** | The ship stops after three miles, just short of Widow’s Knot. **Run quiet** changes the next hit from 6 hull to 3. You can still change course. |
| **Sail → Risk −6 hull** | Enter the whirlpool at full sail. At the next warning **Run quiet → Sail** passes through the Leviathan’s wake with 12 hull left. Accepting both hits leaves just 4. |
| **Save Little Tern → Watch → Sail** | Turn north. The flare has 17 miles left. The Reefstalker crosses your path in seven. Win the fight and claim the prize to earn 8 extra silver. |

On a regular voyage the first secure outpost opens these hazards. They are active from the start of a later tide. Look under **Chart → Reading the water** or **Guide → Sailing** for a reminder. The **Watch** camera appears when there is a hazard or chase to see. **Horizon** brings the eclipse and pillars back into view.

### Reading the water

- **Lightning.** Only the darkest part of a squall deals damage. Entry costs 4 hull. At full sail, lightning strikes again whenever the ship’s total mileage reaches a multiple of six while you are still inside. Run quiet to halve the entry hit and prevent further strikes inside. Every three ranks of Planking absorb one point of sailing damage, down to a minimum of one per hit.
- **Whirlpools.** Two in each sea spin in opposite directions. Ride the rim or enter the dark throat for 6 hull and 8 Wake. Running quiet halves the hull loss. The great vortex between the pillars is scenery.
- **Currents.** Follow green arrows for 38% more speed and 2 less Wake per mile. Going against them cuts speed by 28% and adds 2 Wake, or 1 when quiet. These changes apply to the usual sailing rate and Wake change. You stay on the plotted route.
- **Escape.** The helm stops before a damaging mile. **Bypass** previews a clear route to the same destination when available. **Break away → Sail clear** takes a short escape route and keeps the original bearing. A lethal crossing offers **Repair** if you have a kit and room to repair. A lit convoy beacon shelters you within seven miles, or ten once the great lamp on Lantern Isle is lit.
- **Flares.** Each sea has a roaming hunter and a fleeing cutter. A flare burns for 32 sailed miles out of every 64. Tap the chase or choose **Save** to aim ahead of the beast. **Save** only shows while you can still get there in time. A timely victory adds 8 silver in the first sea and 4 more per sea beyond it. Each hunter can be defeated once per tide. Run quiet below 70 Wake to slip past or choose to fight when alongside.
- **Rescue routes.** A bypass to a hunter shows the distance to contact and warns if the flare will expire. You can still hunt after it fades. **Blockade** or **Patrol** warns of another fight on the way, even if both beasts look alike. Changing the rig or reloading a paused chase recalculates where to meet the beast. If a hunter interrupts a voyage to port, your course to port stays intact.
- **The Leviathan.** After the first guardian, watch for a dark back crossing the sea. Entering its wake costs 8 hull at full sail. Run quiet to take no damage. The wake reaches three miles, four after the third chain and five after the fifth. You can fight it at the red eye after breaking all six chains.
- **It surfaces.** Cast off from a dock with three chains broken and the Leviathan comes up, once a tide. It stays four turns. It can’t take your last point of hull, and there is no win or loss. Break its first phase to leave a scar: 10% less hull when you meet it at the eye. It waits while you escort a tender.

Only miles sailed advance the weather and chases. Checking a forecast, changing the rig, playing a hand and leaving the game open cost no miles. A flare that was burning when you made contact lasts through the fight.

### Crossing the six seas

Use **Leads** to find unfinished work, and **Regional charts** at its foot for the whole of a sea. The distance to a lead is measured in a straight line. The plotted course accounts for reefs, land and patrols. **Work → Passage** takes you between secure docks with an empty hold. It is unavailable while escorting a tender.

To open the next sea, secure any four outlying islands in the Shattered Coast or any three in a later sea, take the fortress marked ◆ and challenge its guardian at that dock. Each broken chain banks 40 insight for the first land and the Leviathan 150. Six chains lead to the red eye in the Black Abyss. The Leviathan has four phases. The gold mark on its health bar shows the next break. Use spare bells to repair or line up the next pass. Victory leaves a trophy, **A Black Scale**, worth 1 defence for good, and opens **The first morning**. Return to it in **Log → Record**. Pursuits and breaches end for this tide. Each mile within 18 miles of the eye removes three Wake. Marked enemies remain. You can keep exploring or return to Lantern Isle and choose **Dock → Next tide** to reset encounters with a stronger sea and keep the fleet.

| Sea | Fortress | Captain ashore | Guardian at sea | Convoy figurehead |
|---|---|---|---|---|
| Shattered Coast | Sunken Crown | Drowned Sexton | Keeper of the Shoals | Kingfisher |
| Driftwood Sea | Hullcourt | Shipbreaker | Timber Queen | Oak ram |
| Glass Sound | Chorus Isle | Hollow Cantor | Choir of Glass | Snow petrel |
| Cinder Strait | Iron Kiln | Cinder Provost | Furnace of the East | Forge hound |
| Verdigris Deep | Maw Island | Root Saint | Green Maw | Green serpent |
| Mourning Sea | Port of Silence | Last Pallbearer | Drowned Admiral | Pale moth |

### The Broken Span

Run `npm run preview:islands` and open the printed link in a fresh tab. This voyage has cleared Gull Rock and the blockade at Lowtide. You are still aboard the Lantern Skiff. Start a second fresh tab from the same link to compare both promises.

1. Open **Waterline → Coast**. Look under the broken bridge. The lantern there is dark. Return to **Map** and **Go ashore**.
2. Choose **Island → Walk to The Broken Span**, or follow the blue trail on foot. If you want the harder oath, visit the Drowned stalls before getting past a sentry. An oath needs both sentries beaten. Otherwise one is enough.
3. **Haul Nell up by rope** leads to the Weigh house and back to your ship. **Drain a way out for Nell** leads to the Eel pens and back to the bridge. Spend one repair kit or beat the sentry to seal the sluice. Both promises get Nell out.
4. Open **Log → Story → By your light**. The knocking has stopped. Check the span on your return. Then open **Leads → Island stories** and plot for The Windbreak. If inland, walk back to the ship first. You can finish securing Lowtide now or return later.
5. Land at The Windbreak, walk to **The Lung Below** and enter. Shut both pipes and reach the relic. The oil cost of a possible step is printed on its hex. Collecting both hidden caches in the same trip takes a longer route. Refresh halfway through to resume at the same hex.
6. Check **Leads → Island stories** for the active reward. Break the first chain and read Nell’s entry again.

**Other wanderers** left the sanctuary before you. Some got no further than the water. On each sea one potential first mate waits at an island supply site. Look for **Unlit lantern** on the island list. At Mossback walk to Tamsin, inspect the dark glass and scout the defenders. Securing the anchorage brings the wanderer aboard, even if you missed the supply site. Choose your first mate under **Crew → Mates**. Officers stay with the fleet across tides. The wanderers encountered under **Signals at sea** provide a guide, a watch or passage instead.

### Six island stories

Each sea has one ruin and one dungeon. You can discover either first, revisit an island you already secured or leave a story unfinished while you sail elsewhere. Choose one promise per sea per tide. Complete its route and recover the relic to activate the reward. **Next tide** resets the promises and caches.

| Ruin | Dungeon and objective | Landing party reward | Ship reward |
|---|---|---|---|
| The Broken Span on Lowtide | Shut both gas pipes in The Lung Below at The Windbreak | +3 opening Ward | Restock 3 repair kits at a dock |
| The Split Keel at Raft Haven | Carry two nameboards to the lift in Pinlight Warren at The Long Cut | +1 Block from Guard | +5 cargo capacity |
| The Last Post at Floe End | Cross breaking ice in order in The Reverse Keep at Mirror Keep | +1 opening Focus | Shed 6 Wake after each naval win |
| The Blind Kiln at Flint Harbour | Quench the casting and arrive at 2–4 heat in The Counterforge at Red Anvil | +2 Burn from basic attacks | +4 maximum hull |
| The Drowned Loom at Mint Pools | Switch the gates in The Root Choir at Copper Head to collect both seeds | +2 Bleed on a basic attack against an unbleeding foe | Repair up to 2 hull after each naval win |
| The Fallen Standard at Brass Standard | Feed three mouths in The Hungry Crypt at Keel Abbey | +1 Block from Guard and Block cards | +4 opening Guard at sea |

The promises show which sentry you can bypass and what the route costs. If you have already passed that sentry, the stop costs nothing. Under oath you must fight both sentries and keep your kits and health for the battle. Finish a ruin route to bypass its indicated sentry. The relic bypasses the dungeon island’s first sentry. On an ordinary island one bypass is all you need. Bypassing a fight gives up that fight’s loot and healing. You always face the final guard to secure the anchorage.

**Lamp oil** comes from your ship. Restarting or returning to shore costs the finds from this attempt. Reach the relic to bank them. The caches hold 10–35 silver by region and two pearls, each paid once per tide. Try the shorter route to get the relic first, then return to search for both caches.

### Deeds ashore

On a new voyage 19 plain islands have a deed to do where the first sentry stands. The island’s page shows its cost and its gain before you agree. The cost is health, or a handicap in the fight with the last guard. The gain is silver, a few pearls or a boost for that same fight. Doing the deed opens the way as beating the sentry would, without that fight’s loot. There is none on your first dock or under an oath.

With 18 or more cards in the land deck, a beaten sentry offers a **swap**, a **hone** or **silver** in place of another card.

### Losing a landing

A lost fight ashore brings you home to Lantern Isle without your cargo. A title over the map says what to do next. If a pair of last guards beat you, only one of them is there when you return, until you win the island. An oath still asks for both, so release it if the pair is too much. Against a single guard or a fortress captain, spend a drill, strengthen the launch or change the party.

### How the islands end

Every island has a closing line, told when you win its dock and kept on the **Island** page and in **Log**. Each sea after the first has a thread of its own, with the next place or two to look named at the dock. Every fortress holds a trace of the missing keepers. They gather in order under **Log → Story → The missing keepers**. The wanderers you brought aboard have a last word after the final fight.

### Local rules

Scout the approach to see the expected Wake, weather and combat rule at the first interception. **Guide → Sailing** lists every condition. The coloured line during a battle shows its current effect. Patrols hear you at two miles in the Driftwood Sea and the Mourning Sea and at one mile elsewhere. From 70 Wake they hear you at three miles everywhere. Run quiet and they don’t hear you at all, or only at one mile from 70 Wake. A patrol, escort, legend or guardian keeps its own sea on later tides. In open water the closest unlocked anchorage determines the weather rule and any pursuit.

| Waters | How to adapt |
|---|---|
| Shattered Coast | **Reef cover** gives 3 extra guard on the first guard card each round. Arrive under quiet sail for 5 instead. |
| Driftwood Sea | A **timber wall** cuts the first hit each round by up to 4, leaving at least 1 damage. Break it with a small hit first or slip past the opening wall under quiet sail. Raiders listen from the wreckage two miles off. |
| Glass Sound | A **glass echo** adds 18 Wake per loud shot until a bow shot hits that turn. Full sail adds 1 Wake every 2 miles. There is no lightning here. Try baffles, a trained gun crew or a quiet approach. |
| Cinder Strait | **Furnace wind** adds 5 damage to a broadside, then floods the guns. Leave crew to repair or intercept in a squall to keep the bonus without flooding. Squalls are more common here. |
| Verdigris Deep | **Blood vines** heal the foe by 4 per damaged station just before they fire. Fit Caulking irons and mend faults first. Sailing through kelp at full speed with damage adds 2 Wake per mile. |
| Mourning Sea | **The last bell** takes 6 hull through guard if you end an even round with no crew left. At 70 Wake it rings every round. A fifth hand can keep the bell quiet. There are no squalls to hide in. |

## What to try in combat

Look at **Attack** above the water. The number tells you how hard the enemy will hit after your cards resolve. The station beside it breaks if any of that attack gets through. The board also shows the enemy’s armour, its next attack and any rule of its own. Your crew sails the ship. You can watch the fight from either camera without aiming.

1. Check **Take**. Your ship may already have guard or a charged fitting ready. Hover or hold **Take shelter** and compare the result. It costs one crew and gives 6 guard before upgrades and local cover.
2. Try a weapon. Every legal shot connects. Your first hit opens armour for later shots this turn. Most guns raise Wake. Quiet bow shots help you stay out of pursuit.
3. Take the weapon back and play **Rally** first. It adds 4 damage to the next weapon and the boosted hit ignores armour. You can stack boosts, or spread them across two shots to interrupt the Flagship.
4. Compare **Deal**, **Guard**, **Take** and Wake. Tap a card to queue it, drag to a particular bell or tap a queued card to take it back. Each card uses one of four bells, even if it costs zero crew. **Resolve turn** plays them left to right. **Pass turn** gives the enemy a turn with no cards played.

**Managing the hand.** Draw five cards each turn. Keep one for the next turn or trade a different one for a fresh draw. A trade commits immediately. An assist saves one crew on the next paid card. **Hint** suggests a card without placing it. **Pause → Pause on map** saves committed turns, trades and outstanding rewards. Unplayed plans clear. **Replay** spends nothing.

**Protecting the ship.** Patch a broken station before asking it to work. A damaged helm can stop both **Take shelter** and **Rally**. The forecast shows which equipment will spend a charge. A Mist flask can absorb up to 9 damage after guard, and Ink can absorb up to 14. Only one cloud triggers per turn. Try adding guard to save a charge for later. **Ship** lists equipment and training.

**Choosing your noise.** A breach at 100 Wake costs 9 hull and resets Wake to 28, even on a killing shot. Arriving under quiet sail costs one crew on the first hand. A squall adds 6 Wake to loud shots.

**Breaking a phase.** Reach the gold mark on a guardian’s health bar to cancel its attack. Later shots that turn hold fire. Use a repair or save a bonus for next turn. Each stage raises attack by 2 and shifts the rival’s pattern. After turn 12 the deep takes 1 hull, then 2, then 3 and so on.

**Failure.** A tow or defeat returns you to Lantern Isle with the fleet and bank intact. Sinking leaves half your cargo, rounded up, at the wreck. Sail to the lost cargo, first in **Leads**, and recover it before another laden ship sinks. Choosing **Withdraw** gives up the cargo and ends an escort. See **Last watch** at the dock or in **Log → Record** for the decisive damage, upgrade suggestions and directions back to the wreck.

### Try the Corsair at Salt Steps

Run `npm run preview:combat` and open the printed link. A fresh tab starts at the Salt Steps blockade with the Lantern Skiff on seed `everwake`. Refresh resumes the fight. Open the link in a fresh tab to try another approach. Win, claim your prize and continue the voyage as usual.

**Open well, then stop the strike.** The Ash Corsair threatens the helm for 12 and is preparing Chain volley. Try **Take shelter → Rally → Steel bolt → Harpoon**. Bryn starts you with 3 guard. Shelter adds 6 plus 3 reef cover, saving your Mist flask. Steel bolt hits for 17 and Harpoon for 5. You take zero damage and leave the Corsair Hooked on 48 hull. Chain volley still comes next turn, for 18 at the guns. Answer it with **Broadside → Harpoon**: two hits on the turn it falls stop all its fire.

**Try other answers.** In a new tab, play only **Take shelter → Harpoon**. Resolve the turn. Chain volley now threatens the guns for 18. Try **Broadside → Harpoon** to spend Hooked and stop all return fire. Take both cards back and open **Board** or press **B**. Compare these alternatives before committing.

| Second turn | Crew away until the next hand | Deal | Take | Final Wake |
|---|---|---:|---:|---:|
| Cut the stays | 1 bow crew | 4 | 0 | 0 |
| Powder raid | 2 gunners | 18 | 9 | 18 |
| Take shelter → Powder raid | 2 gunners | 18 | 0 | 18 |

Board once per ship fight. A weapon hit opens boarding for the rest of the turn. Hooked, a Deck hand or a Drowned grapnel let you open with a party. Fire from that station before sending its crew away. Both parties bypass armour. Cutting the stays cancels this turn’s fire, a strike that is due included. A strike due next turn still comes. A powder raid can cause a breach. The two raid examples above use the Mist flask.

**Recover from a mistake.** In a fresh tab play only **Harpoon**, then **Pass turn** on turn two. The first attack spends the Mist flask. Chain volley floods the guns and leaves you on 8 hull. Refresh to check that the damage persists. **Patch → Brace → Rally → Deadeye** repairs the guns, deals 23 and protects you from the next attack.

**Set up the next hand.** Your last weapon hit decides the mark. A bow hit leaves **Hooked** for immediate boarding and +5 on the first gun hit. A gun hit leaves **Exposed** for +5 on the first bow hit and 8 less Wake. Each bonus lasts one turn. Boarding cannot spend or create a mark. Breaking a phase clears it.

### Interrupting a strike

Open the warning above the water to see the counter. The warning comes a turn ahead, with the ordinary attack still to face. Only what you play on the turn the strike falls counts, so keep a card back for it. Meeting the counter cancels all enemy fire that turn. If it is out of reach, guard the threatened station or break a phase. If a strike sinks you, the dock names it and how to stop it.

The first warning appears on turn one, except for the Reefstalker which starts on turn two. Warnings repeat every third turn. Damage below is **extra** damage on top of the usual attack. All hits in the last column require weapons.

| Rival | Strike | Target | Extra | How to interrupt |
|---|---|---|---:|---|
| Reefstalker | Bone bite | Bow | 7 | Land a bow hit in the first sea, two beyond it |
| Ash Corsair | Chain volley | Guns | 9 | Land two hits |
| Stormcaller | Forked bolt | Helm | 10 | Land two hits by II |
| Ghost Galleon | Dead lights | Bow | 11 | Fire no guns. A powder raid is allowed |
| Crown Kraken | Keel crush | Helm | 11 | Play two guard cards |
| Hook brig | Hook and drag | Helm | 10 | Land a boosted bow hit |
| Timber Queen | Thorn crown | Guns | 12 | Land a boosted hit |
| Glass Siren | Death song | Helm | 12 | Play two cards or fewer |
| Furnace ship | Boiler blast | Guns | 14 | Deal 20 or more in one hit after armour |
| Reef Hydra | Triple bite | Bow | 14 | Land three hits |
| Flagship | Black flag | Guns | 16 | Boost two separate hits |
| Leviathan | Black tide | Helm | 18 | In phase order, play two guard cards, land two hits, land a boosted hit, then finish at 30 Wake or less without a breach |

Three rivals have a rule of their own, shown on the board. Guardians of the same kind share it.

| Rival | Rule |
|---|---|
| Timber Queen | Each weapon hit without a boost costs you 3 hull at the end of the turn, through guard. The hit that sinks her or breaks a phase is free. |
| Furnace ship | Its armour never opens. Boost every hit to go through it. |
| Reef Hydra | Heals 8 hull after its attack unless you hit it three times that turn. |

Patrols beyond the first sea carry 30% more hull and hit harder as the seas go on. On a first tide the patrols of the Verdigris Deep add less attack than those before them, because most captains meet them in a Tier II ship. The very first ship you meet is the lightest.

Existing fights keep the rules they started with. These changes begin with the next Four Bells encounter. The standalone study and the older station campaign have their own rules.

## Finding your way round the ship

At a dock the pages are under five tabs. A second row of buttons leads to the pages on the same tab. Before you win your first dock there are only **Dock** and **Log**.

| Tab | Pages |
|---|---|
| **Dock** | What sank you last, the next thing to do, **Repair**, **Cast off**, prizes and **Captain’s deck**. One line names the best thing your silver will buy. |
| **Ship** | **Fittings**, **Systems** and **Hulls** |
| **Crew** | **Mates**, **Landing** (the launch and its party), **Drills** and **Colours** (banners and figureheads) |
| **Work** | **Contracts**, **Convoys** and **Passage** between docks |
| **Log** | **Leads**, **Story** and **Record** (exports, active time, a tow) |

Away from home **Island** joins them. At Lantern Isle **Harbour** does, once you have broken a chain. At sea the tabs are **Chart**, **Leads** and **Log**.

**Leads** is one list of everything still to sail for: islands, lights, dives, legends, lost gear, stories and your contract. The nearest five in this sea come first and the rest are folded. Your next goal is lit at the top. Tap a row to set the course, or **›** to read about it. The buttons show one kind at a time, and **All of each kind** at the foot opens the full pages.

## Building a fleet

Open **Dock → Captain’s deck** at a secure dock. The hull, weapon and deck fitting supply two cards each. Changing the source replaces both. Choose six orders, up to two copies of each. Add one ship signature and one single-use legendary manoeuvre. **Ship first** gives priority to a card from each pair, leading with the tuned hull card if you chose one. **Orders first** prioritises your chosen six. A prize brought aboard takes priority for the next fight. The dock marks cards that will be drawn at sea. Filter by **Attack**, **Defence** or **Buff** to find a missing effect. Cards with several effects can appear under more than one filter.

The [base catalogue](../../src/bells/catalogue.js) has **122 designs**. Four are permanent orders and 118 can be drawn. Those include 26 cards supplied by the seven hulls, three weapons and three deck fittings. The private campaign adds [21 role cards](../../src/bells/roles.js) for a total of **143 designs**, excluding the two situational boarding orders. Tuning improves an existing card. A role replaces its partner. Neither increases deck size.

| Choice | What changes |
|---|---|
| Improve a ship card | Secure your first outpost. Tune one hull card at a time, change the choice for free at any secure dock and keep all six order slots. Each hull remembers its own tune. **Ship first** deals the tuned card ahead of the other supplied cards, after any opening prize and signature. |
| Armoury | Buy a weapon for 12 silver or a deck fitting for 8. Improve both supplied cards to Fine for 18, then Rare for 48 after the first chain. Some Rare cards also cost one fewer crew. Purchases are immediate across the fleet. Save the deck to keep equipment changes on this hull. |
| Ship roles | Tune a card and earn two victories on this hull. Post one sailor to save crew on matching orders. Test a build in a [free sea trial](#try-two-builds-at-the-sunken-crown). |
| Treasures | Each pair of physical fitting slots opens one place for a treasure, up to four. Choose between four treasures on sale, six guardian relics and [six lost items](#lost-gear). A guardian’s relic comes in addition to your prize. |
| Log in Captain’s deck | Each hull has three signatures. The first is available immediately. Win once and three times on that hull to unlock the others. See the challenges for all nine legends or select **To learn** to inspect remaining designs. |
| Victory | Take one of three regional cards, a pair or improvement when available, or silver. Both card options teach the design permanently. **Bring aboard** adds a bonus copy to the next fight only. **Learn only** leaves the hand unchanged. |
| Fittings at the dock | These are physical parts, separate from the Weapons & deck gear that supply cards. Charged parts trigger automatically and refill at the next encounter. Salt charges, Coiled spring and Chain curtains are no longer sold for card fights, and still work where fitted. Pearl inlays increase their charges. |
| Station techniques | Each of the six comes free with the system rank it needs and works automatically. Silver an older card fleet spent on training is paid back. |

Inspect the seven ships under **Ship → Hulls** at any secure dock. The second chain opens Tier II and the fourth opens Tier III. Pick any ship in an open tier. Switching back is free. Unload first if your cargo exceeds the new hold. A new ship copies the fittings that fit. Each berth then remembers its own equipment and refits. Early purchases from older campaigns stay yours.

| Tier | Silver | Command | Hull | Slots | Hold | Knots | Why take it |
|---|---:|---|---:|---:|---:|---:|---|
| I | Free | Lantern Skiff | 20 | 2 | 12 | 9 | Rally costs zero crew. Boosted bow hits gain 2 damage. |
| I | Free | Reef Cutter | 25 | 3 | 17 | 12 | Drawn helm cards cost no crew. |
| II | 110 | Whaler | 42 | 4 | 30 | 13 | Bow shots deal 3 more and shed 6 Wake on hit. |
| II | 110 | Storm Brig | 38 | 5 | 27 | 15 | Gain 3 Broadside damage and a fifth crew member in squalls. |
| III | 260 | Iron Galleon | 74 | 6 | 40 | 10 | Start with 4 guard each round. |
| III | 260 | The Far Lantern | 62 | 7 | 48 | 18 | Five crew and 2 guard each round. Powder makes 10 less Wake, down to 3. |
| III | 260 | Ancient Ark | 65 | 8 | 42 | 12 | Five crew, free Rally and space for four treasures. |

### Which card to tune

In **Captain’s deck → Ship & gear**, compare both previews and save the one that fits your plan. On a standard build both cards stay in the deck. The choice changes their effects and opening priority. On a specialised build you choose which of the two to keep alongside your role card.

| Hull | First card | Second card |
|---|---|---|
| Lantern Skiff | **Veiled tack** costs zero crew and adds four guard. | **Deadeye** goes from 7 to 10 base damage. Boost it for extra damage. |
| Reef Cutter | **Crossfire** gains three damage and a hit saves one crew on the next paid card. | **Skip the reef** grants ten guard and silences the next powder shot. |
| Whaler | **Towing iron** hits for three more and adds ten to the next hit. | **Dive turn** costs zero crew and gives five guard instead of three. |
| Storm Brig | **Flash boil** costs zero crew and fixes two faults. | **Aftershock** gains 15 follow-up damage after guns and a hit saves one crew next turn. |
| Iron Galleon | **Iron wall** costs zero crew and banks six guard. | **Iron teeth** costs one crew and deals 14 base damage. |
| The Far Lantern | **Smokescreen** silences two shots and gives ten guard. | **Night raid** goes from 8 to 12 base damage. Keep Wake at 30 or less for 9 more. |
| Ancient Ark | **Raise the flags** adds six to the next hit and banks two assists. | **Countermarch** costs zero crew and banks ten guard. |

### Try two builds at the Sunken Crown

Run `npm run preview:ships` and open the printed link in a fresh tab. The starting campaign has beaten the first guardian with the Lantern Skiff. You have 11 wins, Deadeye tuned, 156 silver and a choice of either crew post for each role. You can sail on from here.

1. Open **Ship roles** at the dock. Pick **Silent Hunter** and leave a sailor on **Bow**. Look at the green costs on your opening cards. Use **Free sea trial**. Keep Wake at 30 or less when you fire **Still water** for eight extra damage.
2. Choose **Back to yard → Pin preview**. Pick **Powder Runner** with **Guns** and play the trial again. Try to land **Red fuse** before the turn ends. The next turn starts with six extra damage.
3. Compare the results beneath the two opening hands. The Hook brig, approach and draw seed stay the same. Look for breaches as well as final Wake. A breach drops Wake to 28 and damages the ship. **Swap builds** restores the entire pinned draft and pins the one you were editing. Only completed turns count. You keep no prizes, damage, wins or Wake from a trial. Closing the editor clears pins and results.
4. Use **Cheaper orders** to see which of your six chosen orders you could change to take advantage of the post. **Save deck** buys a new role once. To leave your silver untouched, reset or close the draft. Armoury purchases are charged immediately.
5. Try **Corsair** with a Deck hand. In **Armoury → Treasures**, swap the Keeper’s eye for the Drowned grapnel. You lose opening guard and an assist. The Deck hand already allows immediate boarding, but the grapnel also gives 5 guard when you board. Try a different post and check that the grapnel still lets you board first.

To repeat the two trials, run `node tools/browser/check-crew-campaign.mjs --ships --shots`. The check plays both builds against the same Hook brig, verifies the pinned comparison and checks that only a confirmed role purchase costs silver.

### Ship roles

Secure one outpost, tune a card and win **two naval fights on the same hull**. Earlier wins count. At any secure dock choose **Captain’s deck → Ship & gear → Compare roles**. Pay **24 / 38 / 54 silver** once per role at Tier I / II / III. Swap between owned roles for free. **Standard** restores the original pair and returns the sailor to the free crew. Inspect any ship’s options in **Ship → Hulls**, even before you can afford it.

One sailor stays at a post for the whole duel. You have one fewer free crew each turn. Each matching paid order costs one less, before single-use assists. The post breaks even on one such order and saves crew on the second. An already free order stays free. Bow covers bow shots, Guns covers gun shots, Carpenter covers repairs and Guard orders, and Deck covers helm cards and boarding. A Deck hand also opens boarding before the first hit. Each role’s initial post covers its own card. Use **Ship first** to draw both the tune and the role card in the opening hand.

After **five wins on that hull** and **one / three / five chains** at Tier I / II / III, switch freely between its two posts at a dock. Later tides keep the wins and waive the chain requirement. The arrow below leads from the initial post to the veteran option. The three columns also give the numbering for `--roles`.

| Hull | 1 | 2 | 3 |
|---|---|---|---|
| Lantern Skiff | **Silent Hunter** · Still water · Bow → Deck | **Corsair** · Boarding run · Deck → Bow | **Powder Runner** · Red fuse · Guns → Carpenter |
| Reef Cutter | **Outrider** · Lee guns · Guns → Bow | **Reef Knife** · Knife turn · Bow → Deck | **Lifeboat** · Running repair · Carpenter → Guns |
| Whaler | **Long Lance** · Ivory lance · Bow → Guns | **Line Captain** · Pay out line · Deck → Bow | **Finisher** · Flensing shot · Guns → Bow |
| Storm Brig | **Furnace Crew** · Firebreak · Carpenter → Guns | **Bombardier** · Furnace shell · Guns → Carpenter | **Squall Rider** · Squall wheel · Deck → Guns |
| Iron Galleon | **Bastion** · Double hull · Carpenter → Guns | **Siege Battery** · Parapet guns · Guns → Carpenter | **Iron Ram** · Iron beak · Bow → Deck |
| The Far Lantern | **Smuggler** · Moonwake · Deck → Guns | **Night Battery** · Midnight salvo · Guns → Deck | **Star Chaser** · Shooting star · Bow → Guns |
| Ancient Ark | **Admiralty** · Grand turn · Deck → Carpenter | **Hospital Ship** · Mercy watch · Carpenter → Bow | **Fleet Marshal** · Final order · Guns → Deck |

### Lost gear

In **Leads** pick an unfinished find to plot a course, or open **Lost gear** at the foot of the list. Find the supplies ashore or take the oath. Salvage the floating wreck off the other island for 15 Wake. Do both in either order within a tide. No dive or silver is required. The second discovery unlocks the item across your fleet. Existing finds count. Recovered gear survives the next tide. Fit it under **Captain’s deck → Armoury → Treasures** and save the deck.

| Sea | Search ashore | Surface wreck | What you recover |
|---|---|---|---|
| Shattered Coast | Salt Steps | Mossback | **Drowned grapnel** lets you board immediately and grants 5 guard when you do. |
| Driftwood Sea | Tarwater | Gallows Knot | **Raft scales** give two guard per point stopped by armour or a timber wall. |
| Glass Sound | Snow Lantern | Gale House | **Frosted fuse** lets each bow hit silence a later loud order this turn. |
| Cinder Strait | Red Anvil | Flint Harbour | **Boiler heart** sheds 12 Wake and adds ten damage to your next hit this turn when you repair after firing side guns. Once per turn. |
| Verdigris Deep | Fang Orchard | Copper Head | **Living splice** clears a fault when you spend Hooked or Exposed, then restores four hull at turn end. |
| Mourning Sea | Last Vigil | Widow’s March | **Widow’s drum** banks eight damage and a crew assist for next turn when you stop a charged strike. |

### Other upgrades

- **Refit your favourite.** The table gives base stats. The yard compares your fitted ships. Wins on the same hull unlock refits at 2, 5, 9, 14, 20 and 27 victories, subject to chain progress and an eight-slot cap. Each refit adds one slot, seven hull, four hold and one knot of speed at full sail. The eight shared systems each have six ranks.
- **Earn equipment.** Each sea offers a prize after the first blockade and another after seven marked patrols. Take contracts for silver under **Work → Contracts** and follow three clues in **Leads** to win a unique fitting in each sea. The locker has 40 fittings, including 24 charged parts.
- **Train the landing party.** Your first mate gives one benefit at sea and another on land. Recruit six more to join Bryn and Edda. Each new secure dock and every fourth naval win gives a drill. Split drills between the launch and honing or cutting cards. Keeping one, three and six oaths in a sea raises its banner through three ranks. Choose one banner under **Crew → Colours**. Drills are spent under **Crew → Drills**.
- **Upgrade the launch** under **Crew → Landing**. Company rank comes from outposts and naval victories. The rank carried ashore is limited to one above the launch level. All six levels cost 228 silver and 15 drills together. Party skills unlock at levels one, three and five. Level six lets you play and keep an extra hand card. Shield crew reward Guard, Boarding hooks punish parries, and Lamp divers build Glow for weapon skills. Inspect enemies under **Island** and change party at an unsecured beach.
- **Dive.** The supply chart reveals a wreck off each island. Keep one air per row for the ascent. A repair kit pumps five air once per dive. Pass through both gold seals with a bell rated for that sea. At bottom, spend two extra air and add 22 Wake to lift that sea’s fitting. **Surface** keeps the ordinary haul and spends the wreck. **Cut free** leaves the wreck open for another try. If all seven wrecks in a sea are spent, the yard can rebuild a missed fitting for 18 pearls.
- **Escort a tender.** After a guardian falls, visit **Work → Convoys**. Each region has routes with two, three and four interceptions. Defend at the indicated moorings. Keep one crew free or raise 3 guard each turn to protect the tender when the enemy fires. Its damage persists across the voyage. A successful first delivery unlocks a figurehead. Complete harder routes to buy its next ranks. Mount one alongside your banner. Each delivery lights a beacon at its destination. Within seven miles of its berth, or ten with the great lamp lit, a crossing loses two Wake per mile and avoids squalls and pursuit. Marked patrols and powder still carry risk. Find the lit approaches under **Leads → Beacon routes**.

### Restoring Lantern Isle

Break the first chain and sail home. A hammer marks each place you can mend: tap the building, or its button. Each has two repairs. Its page shows what it gives you now, the next repair with its price and whatever you are short of. Without 3D, open **Harbour**, the tab after **Dock**. Repairs change how you sail. They don’t make the ship stronger. On a later tide nothing waits for a chain.

| Building | First repair | Second repair |
|---|---|---|
| Keepers’ cottages | **Mend the roofs** · 40 silver, 4 drills · 1 chain. Change your first mate on any beach. | **Light the windows** · 300 silver, 30 pearls, 8 drills · 3 chains. Send a second officer ashore. Your first mate stays with the ship. |
| Workshop | **Clear the bench** · 60 silver · 1 chain. Open Captain’s deck at sea, once each voyage. | **Rebuild the forge** · 360 silver, 30 pearls · 3 chains. Change your deck and fittings at sea whenever the ship is stopped. |
| Lighthouse | **Set the lens** · 80 silver · 1 chain. A sea’s three signals are on your chart when you enter it. | **Raise the beam** · 480 silver, 30 pearls · 4 chains. Each fortress burns as a beacon once its guardian has fallen. |
| Chart room | **Mend the dome** · 70 silver · 2 chains. Call a pilot at sea, once each voyage, to your nearest dock. | **Finish the charts** · 420 silver, 30 pearls · 4 chains. Call one at any time, to any secure dock. |
| Shipyard | **Raise the crane** · 100 silver · 2 chains. Every dock stocks one more repair kit. | **Open the slipway** · 520 silver, 30 pearls · 5 chains. Every ship you own counts at least five wins, for roles, posts and refits. |

**The great lamp** comes last, for 500 silver and 100 pearls, with all five restored and the Leviathan sunk. It widens every lit beacon’s shelter from seven miles to ten. The whole island costs 2,930 silver, 250 pearls and 12 drills, and it stays mended on later tides.

- **From another dock.** When your purse covers a repair and the ship has nothing better to buy, **Dock** has a line for it with a free passage home. Unload first if there is cargo aboard.
- **Call a pilot** from **Waterline** or **Chart**. They bring in the ship with its cargo. They won’t come at 70 Wake or more, in a squall or while you escort a tender. The button says why.
- **At sea** the workshop lets you change what you already have. Nothing is sold there.
- **Two officers.** With the windows lit, **Crew** has one choice for the sea and one for ashore. With the roofs mended, look for **Change officers** on a beach you haven’t secured.
- **Look at the island.** At the dock you see every repair. On the walking map the lighthouse and the cottages change too.

### Lantern Isle in 3D

At the dock Lantern Isle is a place to look at. Drag it to turn it. Tap a building, your ship or the fire to go there, or use the seven buttons. **Whole island** steps back. A new captain finds the five buildings in ruins, with only the pier, the chart room and the hearth in use. A ruin answers a tap with what mending it would give. A hammer on a button marks a repair you can pay for.

| Place | What is there |
|---|---|
| Pier | **Dock**, **Contracts** |
| Shipyard | **Hulls**, **Systems** |
| Workshop | **Fittings** |
| Chart room | **Leads**, **Convoys**, **Passage** |
| Lighthouse | **Lights**, this sea’s signals, and the great lamp |
| Cottages | **Mates**, **Landing**, **Drills**, **Colours** |
| Hearth | **Story**, **Record** |

Other docks keep the [five tabs](#finding-your-way-round-the-ship). `npm run check:isle-home` plays the island on four screen shapes.

Things to judge:

- **Finding things.** Could you find your cards, your mates and the next course without looking for them? Which place did you guess wrong?
- **A repair.** Did you see what changed? Did you want to mend the next?
- **Coming home.** Is the ship's arrival welcome the fifth time?
- **Your phone.** Does it stay smooth and cool? Can you hear the island over the music?

`npm run check:harbour` plays the page on three phone shapes and `npm run check:isle` shows the island in ruins, mended and lit. `node tools/sim/fleet.mjs everwake --bells --overworld --harbour` prints each repair a captain could pay for.

## Testing upgrade pressure

The dated runs in this section and the next were made before the changes of 24 December 2026: three docks a sea, one sentry, longer patrols, a smaller starting deck. Use them to compare strategies with each other. For today’s numbers see [ship and land trials](#ship-and-land-trials) and [the road ashore](#the-road-ashore).

### Refit, switch or save

Which purchase can wait? On `feat/reach-ship-progression` the fleet simulator sailed three seeds with the same tuned card, role number, crew training and six lost-gear routes. **Refit** kept the Lantern Skiff and expanded it. **Switch** bought upgrades along the way and moved to the Whaler and Iron Galleon when possible. **Save** reserved the next tier’s price before discretionary naval purchases. The crew could still improve the launch and pay for recovery. The final column gives the cumulative naval wins when the two larger hulls were commissioned.

| Seed | Strategy | Miles | Naval wins | Rescues | Naval turns | Extra contracts | Whaler / Galleon |
|---|---|---:|---:|---:|---:|---:|---|
| everwake | Refit | 1,667 | 52 | 1 | 216 | 0 | Kept Skiff |
| everwake | Switch | 1,667 | 55 | 1 | 237 | 0 | 19 / 37 |
| everwake | Save | 1,667 | 54 | 1 | 252 | 0 | 17 / 33 |
| rimward | Refit | 5,214 | 76 | 3 | 314 | 12 | Kept Skiff |
| rimward | Switch | 1,563 | 48 | 0 | 233 | 0 | 18 / 34 |
| rimward | Save | 1,563 | 50 | 0 | 253 | 0 | 15 / 31 |
| dawn | Refit | 4,267 | 69 | 2 | 266 | 8 | Kept Skiff |
| dawn | Switch | 1,747 | 55 | 1 | 234 | 0 | 23 / 38 |
| dawn | Save | 1,747 | 55 | 1 | 267 | 0 | 19 / 33 |

All nine runs beat the Leviathan on 23 December 2026. Saving brought the Whaler forward by 2–4 wins but delayed Silent Hunter from win 2–3 to win 9–12 and cost 15–33 extra naval turns compared with switching. The Skiff took the fewest turns on `everwake`. On the other two seeds it needed extra contracts to fund recovery. For a [new player](#playtest-record), record what tipped their first decision and whether they would change it after the next chain. These are automated routes. They do not measure player preference or playtime.

To reproduce on Node 20, change the seed and `--strategy` in the first command. The second command follows all six seas twice, including land battles, oaths, signals, dives and escorts.

```sh
node tools/sim/fleet.mjs everwake --overworld --strategy=refit --fleet=0,2,4 --roles=1,1,1 --tune=2 --lost-gear --stations
node tools/sim/fleet.mjs everwake all oaths --bells --stations --salvage --overworld --signals --fleet=0,2,4 --tune=1 --roles=2,1,3 --veteran --lost-gear --next-tide
```

The second run beat the Leviathan twice with 341 naval wins, 254 land fights, three rescues and 847 naval turns. All six finds triggered. The crew played 226 role cards and the posts reduced 720 order costs. Two further `everwake` runs used `--strategy=switch` and the first command’s other settings. The Reef Cutter, Storm Brig and Far Lantern (`--fleet=1,3,5 --roles=2,2,2 --veteran`) won in 195 turns. The Skiff, Whaler and Ancient Ark (`--fleet=0,2,6 --roles=2,1,2 --harpoons`) won without powder in 272 turns.

### Ship and land trials

Use `node tools/sim/seaTrials.mjs 12 --bells` for 780 isolated Four Bells encounters. Look for **Four Bells** in the first line. Each fight starts at full hull and zero Wake. The planner sees the current hand and forecast. It cannot see future draws. The following results count victories in 12 attempts per cell. Use `--only=Stock` for a quick comparison or add `--squall`, `--wake` or `--quiet` to vary the approach.

| Opponent | Stock Skiff | Whaler | Storm Brig (Powder) | Equipped fleet |
|---|---:|---:|---:|---:|
| Keeper of the Shoals | 12 | 12 | 12 | 12 |
| Timber Queen | 12 | 12 | 12 | 12 |
| Choir of Glass | 8 | 12 | 12 | 12 |
| Furnace of the East | 0 | 12 | 12 | 12 |
| Green Maw | 0 | 12 | 12 | 12 |
| Drowned Admiral | 0 | 1 | 7 | 12 |
| Leviathan | 0 | 0 | 0 | 12 |

**Stock** carries Oak ribs and a Mist flask. **Whaler** and **Powder** carry Fine pairs, fixed systems and treasures. **Fleet** changes hull, gear and ranks at each depth. These comparisons deliberately take some ships into seas where you could not buy them yet. The equipped fleet averaged 8.5 turns and 16 damage taken against the Leviathan, and 26 damage against the Drowned Admiral. Station techniques now come free with systems and all work at once, so four of them are weaker than when you bought three. Together they are worth about what the best three were. Watch whether the last fights still feel dangerous. The 12 openings per matchup give a playtest starting point. A live campaign also carries damage, Wake and decisions about what to buy.

Use `node tools/sim/shoreTrials.mjs 8` for 480 land trials with full health, Bryn, one potion and no oath or terrain bonuses. A new deck beat the Drowned Sexton 8/8 times and the Last Pallbearer 0/8. A honed veteran deck with the fully upgraded shield crew beat the Last Pallbearer 8/8. The naval results and these land results are from 24 December 2026. The land trials use each guard’s base strength, which is less than a new chart’s.

### The road ashore

`node tools/sim/landfalls.mjs 12` plays an ordinary island’s fights at the strengths a new chart uses, with three decks: the bare starter, the small one a fresh preview begins with and an average one. On 24 December 2026 they secured the island this often.

| Deck | First sea | Later seas | Lowest average health left, by sea |
|---|---:|---:|---|
| Starter | 100% | 0% | 49% in the first sea |
| Small | 100% | 92–100% | 84 / 56 / 54 / 71 / 77 / 69% |
| Average | 100% | 100% | 96 / 86 / 79 / 67 / 78 / 75% |

A bare starter deck has to grow in the first sea. The table counts first attempts only.

Whole automated voyages finish more often, because a captain goes back stronger or meets one guard where a pair won. After the balance pass of 24 December 2026 the small deck reached the end on all 34 seeds, up from 30, and the bare starter on all 16, up from 1. The starter still needed about seven rescues a voyage.

## Testing the 12-hour goal

The [12+ hour goal](ROADMAP.md#full-voyage) applies to an exploration-heavy playthrough. The main route can be much shorter. Simulations count actions and outcomes. They cannot measure how long a player spends thinking, exploring or reading.

**Card combat on `feat/reach-card-orders`, 23 December 2026.** Run `node tools/sim/fleet.mjs everwake all --bells --overworld --stations --signals --tune=2` for the exploration route. The planner reached daybreak after 11,183 nautical miles, 211 naval wins, one rescue, 581 hands, 1,950 orders, 124 land fights started, 42 dives and 18 escorts. It interrupted 174 of 208 wind-ups. Of 21 strikes that made it to their firing turn, nine were interrupted, five were fully blocked and seven got through. Other warnings ended with sinking or a phase change.

For a shorter comparison use `node tools/sim/fleet.mjs everwake --bells --overworld --stations --signals` with either `--fleet=0,2,4 --tune=1 --roles=1,2,3 --veteran` or `--harpoons --tune=2 --roles=1,1,2`. Both cleared the Leviathan with 53 naval victories and one rescue. The first route needed 162 hands. The powder-free route needed 157.

**Earlier campaign baseline.** The following six runs used the aimed combat on `feat/reach-combat-depth` on 23 December 2026.

| Seed and route | Naval wins | Land battles started | Courses | Dives | Convoys | Rescues |
|---|---:|---:|---:|---:|---:|---:|
| `everwake --stations` | 50 | 91 | 46 | 0 | 0 | 1 |
| `rimward quiet --stations` | 37 | 90 | 33 | 0 | 0 | 0 |
| `everwake --harpoons` | 49 | 91 | 45 | 0 | 0 | 1 |
| `everwake all oaths --stations --salvage` | 197 | 127 | 614 | 42 | 18 | 1 |

To reproduce a row on that branch, run `node tools/sim/fleet.mjs` followed by its seed and route, then `--bells --overworld`. The oath run covered 9,763 nautical miles, 643 naval turns, 1,625 naval orders, 2,276 land battle actions and 272 dive moves. Across 197 sea wins and 127 land fights, the player would need to spend about **2 minutes 13 seconds per encounter** on average, including exploration, reading and refitting, to reach 12 hours. Human playtime and the point where fights start to feel repetitive still need measurement.

Two further runs on `everwake` answered all 18 signals and reached daybreak. The full route in the example below covered 10,465 nautical miles, won 196 naval battles in 608 hands and started 127 land battles. It completed all 42 oaths, 42 dives and 18 escorts. A powder-free run with `quiet --bells --overworld --harpoons --signals --tune=1` used three guides, cut the stays 14 times and finished with 40 naval wins, 88 land fights and no breaches. Each route needed one rescue.

**What to watch in a human playtest.** Before the first turn, ask the player which station is threatened and how much damage they expect to take. After the first attack, ask when they would play a boost and which card they would drop to block a hit. During a warning, check whether they understand that the strike falls next turn and keep a card for it. Record the first time the same order of cards solves several turns in a row.

For a timed playtest, open **Log → Record → Active time**. You can compare naval fights, land battles, sailing, dives and time ashore. The log marks the first dock you secured, each broken chain and the end of the final fight. Time is estimated between successful actions. Hidden tabs and gaps longer than two minutes are skipped. Times travel with the exported save and reset at the next tide. Older campaigns and simulator saves start measuring partway through a tide, so their totals are labelled **Partial tide**.

Use the [playtest record](#playtest-record) to note which optional activities drew you away from the next guardian, the last upgrade that changed your tactics and when you could win without checking the enemy’s attack.

### Living ocean campaign checks

On 23 December 2026 each pair of captains started with the same map, build and objectives on `feat/reach-living-ocean`. One sailed the direct course. The second took every offered **Bypass**. All six finished the campaign and answered all 18 lights. Hits and hull lost count sailing hazards only.

| Seed | Direct nm | Hits / hull lost | Bypasses | With bypasses, nm | Hits / hull lost |
|---|---:|---:|---:|---:|---:|
| `everwake` | 1,724 | 15 / 66 | 9 | 1,737 | 0 / 0 |
| `rimward` | 1,698 | 16 / 70 | 5 | 1,702 | 5 / 20 |
| `dawn` | 1,688 | 27 / 112 | 14 | 1,726 | 1 / 4 |

To repeat a pair, run `node tools/sim/fleet.mjs everwake --bells --overworld --stations --signals --tune=1` with the chosen seed, then add `--skirt`. The route changes the timing of later storms and encounters. On `dawn` the detours added 38 miles and the captain won 55 naval fights against 59 on the direct route. In a human playtest, check whether saving a flare is worth pushing through lightning.

Two other `everwake` runs tested a quiet build and a full exploration route through a second tide.

```sh
node tools/sim/fleet.mjs everwake quiet --bells --overworld --harpoons --signals --tune=1 --skirt
node tools/sim/fleet.mjs everwake all oaths --bells --stations --salvage --overworld --signals --fleet=0,2,4 --tune=1 --roles=2,1,3 --veteran --lost-gear --next-tide --skirt
```

- The powder-free captain took six bypasses over 1,771 miles and suffered no sailing hits. The crew won 40 sea fights, started 88 land battles and needed one tow.
- Across two victories the fleet sailed 18,841 miles, took 106 bypasses and lost 139 hull to 49 hits. It sailed 848 miles with currents and 1,008 against them. There were 348 naval wins, 254 land fights and three tows. The simulator checks forecast damage, sinkings and interception positions as it sails.
- `node tools/sim/fleet.mjs everwake --overworld --stations --skirt` also reached daybreak with the original station rules. Both [starter routes with signals](#first-playtest) cleared the first chain without a tow. These runs measure decisions and encounters. The [timed first hour](ROADMAP.md#first-hour-playtest) remains open.

### Island campaign checks

Use Chrome and Node 22 or later for the browser check. Run the commands below to exercise the game controls, compare two campaign routes and create a save at the start of [the Broken Span](#the-broken-span).

```sh
npm run check:islands -- --shots --gallery
node tools/sim/fleet.mjs everwake all oaths --bells --stations --salvage --overworld --signals --fleet=0,2,4 --tune=1 --roles=2,1,3 --veteran --lost-gear --samples --next-tide --skirt --quests
node tools/sim/fleet.mjs everwake --quests --overworld --fleet=0,2,4 --tune=1 --roles=2,1,3 --veteran --lost-gear --stations --skirt --next-tide
node tools/sim/fleet.mjs everwake --overworld --islands --samples
```

Both runs finished two tides on 23 December 2026. Each captain brought out both caches on 12 descents, chose ship rewards on the first tide and landing party rewards on the second. The full run answered 36 signals and kept all 42 island oaths. The shorter route skipped optional voyages and used the new paths past the sentries. The simulator knows the puzzle solutions. A timed human playtest is still needed for pace and difficulty.

| Route | Nautical miles | Sea victories | Land fights | Times towed home | Story rewards |
|---|---:|---:|---:|---:|---:|
| Full voyage with oaths | 20,362 | 359 | 254 | 3 | 12 |
| Island stories without oaths | 3,553 | 103 | 146 | 3 | 12 |

Across 200 fresh seeds the twelve larger islands ranged from 162 to 364 walkable hexes. Every inland trail reached its beach, all 277 sea markers were accessible and no expanded island joined its neighbour. Earlier campaign saves keep their smaller land masses and receive the new sites on the existing terrain.

### Random voyages

The campaign simulator follows a sensible captain. `node tools/sim/seaFuzz.mjs` plays random legal orders instead. It drops convoys, abandons dives, swaps hulls and sails into storms. After an order it saves, loads and compares, and checks that each pass and passage ended on its forecast. Name saves from the [next section](#jump-to-a-later-save) to start from the middle of a campaign, such as `node tools/sim/seaFuzz.mjs --runs=1 --steps=250 shots/bells/*.json`. Use `--runs`, `--steps` and `--seed` to vary it. Each run and each seed is a different voyage. Add `--quests` to the sample command below to start inside the dungeons too. With no save named it also climbs the stair and comes back. `--rules` loads some saves in a game whose rules have changed, to check that a voyage is put right and never refused.

### Silver per sea

On 24 December 2026 the fleet simulator counted silver earned and spent between chains with Four Bells. The direct route is the range of five captains on four seeds. The full route is one captain on `rimward` who took every patrol, dive and convoy.

| Sea | Direct · sea wins | Direct · earned | Full · sea wins | Full · earned | Full · unspent at the chain |
|---|---:|---:|---:|---:|---:|
| Shattered Coast | 6–10 | 165–186 | 26 | 626 | 191 |
| Driftwood Sea | 6–9 | 200–237 | 33 | 1,012 | 696 |
| Glass Sound | 7–11 | 292–339 | 34 | 1,308 | 1,070 |
| Cinder Strait | 6–10 | 374–409 | 35 | 1,492 | 1,814 |
| Verdigris Deep | 7–11 | 451–557 | 34 | 1,880 | 1,965 |
| Mourning Sea | 6–10 | 515–597 | 36 | 2,010 | 2,719 |

A direct captain spends nearly everything in each port. A captain who also takes oaths, stories and lights, but no patrols, dives or convoys, earns nearly twice as much and finds a use for all of it. Only a thorough captain, with every patrol, dive and convoy, has more silver than uses for it from the third sea on. [Restoring Lantern Isle](#restoring-lantern-isle) is meant for that silver. On three seeds the automated direct and middle captains who finished paid for four or five first repairs, but only after the sixth chain when they upgraded the ship first. A full captain who mended first paid for all ten, and on one seed for the lamp too.

## Jump to a later save

Run this from the repository root to generate the Four Bells samples. Use Node directly so PowerShell passes the flags through to the simulator. The command replaces matching files in the ignored `shots/bells/` directory.

```sh
node tools/sim/fleet.mjs everwake all oaths --bells --stations --salvage --overworld --signals --fleet=0,2,4 --tune=1 --samples
```

Use **Menu → Import save** on the walking map. The 31 sample files come from a campaign played through the turn system. The browser checks below require Chrome. Only the late campaign check needs these files.

On 23 December 2026 all 31 samples from `feat/reach-combat-depth` loaded and saved again on `feat/reach-ship-progression`. Nine were at sea in combat. Their restored battle states, events and the result of playing the same next turn matched the original branch. In 24 saves, existing discoveries already qualified for at least one lost item.

On the same day `feat/reach-living-ocean` loaded, saved and reloaded those 31 samples and 32 from `feat/reach-ship-progression`. All 63 ship states matched across the round trip, including 18 active battles.

`feat/reach-island-diversity` repeated the check on those 63 files, 31 from `feat/reach-living-ocean` and 39 from its own campaign. All 133 ship states matched after saving and reloading, including 36 active sea fights.

On 23 December 2026, `feat/reach-card-orders` loaded, saved and reloaded those 133 samples, another 57 from the earlier sailing rules and 31 from the new campaign. All 221 ships matched across the round trip. The 53 earlier battles (17 version 1 and 36 version 2) also produced the same hull, enemy health, positions, deck, Wake, station damage and status effects after playing an identical next turn on `feat/reach-island-diversity` and this branch.

```sh
node tools/browser/check-crew-campaign.mjs --first-voyage --shots
node tools/browser/check-crew-campaign.mjs --tactics --shots
node tools/browser/check-crew-campaign.mjs --legacy-tactics --flat
node tools/browser/check-crew-campaign.mjs --ships --shots
node tools/browser/check-crew-campaign.mjs --shots
node tools/browser/check-crew-campaign.mjs --late --convoy --shots
node tools/browser/check-crew-campaign.mjs --flat
node tools/browser/check-crew-campaign.mjs --webgl1
npm run check:sailing
npm run check:ocean -- --shots
npm run check:preview
node tools/browser/check-shipwright.mjs
node tools/browser/check-shipwright.mjs --stations
```

The shipyard checks cover Four Bells and the older station rules respectively. For station campaign saves, use the [separate command below](#station-combat-in-existing-saves).

| File | Starting point |
|---|---|
| `first-landing.json` | The opening hand in the first sentry fight |
| `first-dock.json` | The first repair dock, before the simulator chooses a tune |
| `span.json` | Moored at Lowtide with `--islands --samples` |
| `below-<island>.json` | Three moves into a dungeon with `--quests --samples`. Try `below-pines.json` for The Lung Below. |
| `light-skiff.json`, `light-stores.json`, `light-gate.json` | At each Shattered Coast light when running with `--signals --samples` |
| `light-duel.json` | The ambush before playing the first hand, with the same flags |
| `captain-1.json` through `captain-6.json` | Ashore against each fortress captain, with the deck and party that reached them |
| `diving.json` | Inside the first wreck |
| `escort.json` | First convoy battle |
| `dock-2.json`, `dock-5.json` | Before the second or fifth guardian |
| `legend-1.json` through `legend-6.json` | At each optional legendary encounter |
| `guardian-1.json` through `guardian-6.json` | Each guardian’s opening round |
| `final-dock.json` | The fully progressed fleet before the trip to the Abyss |
| `leviathan.json`, `epilogue.json` | The final battle and its aftermath |

The `--first-voyage` browser check starts fresh, plans a stop from Waterline, tests the first turn suggestions, uses a guide on Gull Rock, fights ashore, tunes Deadeye, cancels a switch after a reload and verifies the tuned opening hand after the workshop. It needs no sample files.

### Simulator options

For the first chain with all three Shattered Coast lights, run the following.

```sh
node tools/sim/fleet.mjs everwake --bells --overworld --stations --first-chain --fleet=0,2,4 --signals --tune=1
```

For the shorter route across all six seas, use `node tools/sim/fleet.mjs everwake --bells --overworld --stations`.

| Option | Effect in the fleet simulator |
|---|---|
| `--bells` | Play Four Bells. `--signals` also selects this mode. |
| `--stations` | Train station techniques with mixed ordnance on the older station rules. With cards the techniques come with the ship’s systems, so it changes nothing. |
| `--overworld` | Follow map courses one mile at a time and check predicted stops. Omit it to use the original sailing legs. |
| `--skirt` | With `--overworld`, choose **Bypass** when offered. The `water` totals track bypasses, hits, hull lost and miles with and against currents. |
| `--ocean` | On `everwake` with `--overworld`, sail on from the first guardian to [Widow’s Knot](#try-the-living-ocean-at-widows-knot). Add `--samples` for `shots/bells/ocean.json`. |
| `--islands` | With `--overworld`, secure Gull Rock, win the Lowtide blockade and stop aboard the ship. |
| `--quests` | Visit all six pairs, solve each floor with both caches and verify the rewards. Add `--next-tide` to take the other six routes. |
| `--first-chain` | Stop after the Keeper of the Shoals. |
| `--fleet=0,2,4` or `skiff` | Pick the Skiff, Whaler and Galleon in tier order, or keep the starter. Hull numbers follow the [ship table](#building-a-fleet) from zero. |
| `--signals` | Visit all three lights per sea and alternate choices. An oath run never uses a guide. |
| `--tune=1` or `--tune=2` | Improve the first or second hull card on each ship once tuning opens in Four Bells. |
| `--roles=1,2,3` | Choose a [role](#ship-roles) by column for each tier, buying it once eligible and affordable. Defaults to the second tune. Add `--veteran` to switch to the alternate post when earned. |
| `--strategy=refit`, `--strategy=switch` or `--strategy=save` | Keep the starter, change ships as funds allow, or reserve the next hull’s price. Record ports, purchases and crew changes under `yard`. |
| `--lost-gear` | Visit both halves of each [lost upgrade](#lost-gear) and give new finds socket priority. |
| `--shipyard` | On `everwake` with `--overworld`, generate the first-chain campaign used by `npm run preview:ships`. Add `--samples` for the importable save. |
| `quiet` or `--harpoons` | Sail quietly with powder still available, or train the watch and forbid powder in battle. These can be combined. |
| `all`, `oaths`, `--salvage` | Include optional routes, take island oaths, or seek the six deep fittings. |
| `--party=hooks` or `--party=lamps` | Change the preferred landing party. |
| `--next-tide` | Carry the fleet through a second campaign. |
| `--harbour` or `--harbour=first` | [Restore Lantern Isle](#restoring-lantern-isle) after each chain with what the ship’s upgrades leave, or before buying upgrades. Prints each repair with the purse before and after. |
| `--deeds` | Do the [deeds ashore](#deeds-ashore) instead of fighting the first sentry. |
| `--starter` | Land with the bare starter deck. Without it the captain has the small deck a fresh preview begins with. |

The crew campaign browser check takes `--shots`. Use `--flat` for painted combat or `--webgl1` to test older graphics on the voyage and land as well. Its `--late` option uses the guardian and Leviathan files. Add `--convoy` with samples from the full route.

## Standalone card preview

For the separate [Four Bells mockup](../../tools/browser/mockups/four-bells/README.md), run `node tools/browser/mockups/four-bells/standalone.mjs --serve` and open its printed link. Choose **Fleet → Six-sea voyage** to unlock the same seven hulls over six duels. Use **Sea trials** to compare any ship and sea immediately. Movement comes entirely from cards. This is a separate test collection with free refits and rewind.

Append `#gear` to compare hulls. Each hull supplies two specific cards. Choose a weapon and a fitting for two more pairs. Pick your own six orders, then compare **Ship first** and **Orders first** to see your opening hand. Confirm with **Use deck** to return to Fleet.

To feel the difference, try the [Whaler and Storm Brig openings](../../tools/browser/mockups/four-bells/README.md#compare-two-ships) against the same opponent. The Whaler chains quiet hits. The Brig repairs its guns and builds Wake for its next volley.

Append `#cards` to explore all 122 naval designs. Use `#chain` to jump into a guided combo or try **Orders → Chain fire → Load → Use deck** with **Reef Cutter** on the **Shattered Coast**. Play **Pump out → Reef run → Scattershot → Splinter storm** to see how two hits chain together.

Use **Fleet → Build deck** between voyage fights. Pick a local reward after each victory. **Bring aboard** adds an extra copy to this voyage. **Learn only** keeps the deck lean. Earn signatures through ship wins and legendary manoeuvres through challenges. The deck’s **Log** tracks both. Use **Log → Export** to take your collection and saved decks to a different preview address. The current voyage stays in its tab.

## Station combat in existing saves

To generate the 27 station campaign saves in `shots/crew/`, omit **both** `--bells` and `--signals`. Either flag enables card combat. The first command replaces matching sample files. The last two checks exercise the original station campaign.

```sh
node tools/sim/fleet.mjs everwake all oaths --overworld --samples
npm run check:fleet
npm run check:fleet-late
```

For the original lane benchmark run `node tools/sim/seaTrials.mjs 12`.

<details>
<summary>How to play a station fight before switching</summary>

- **Position.** Red fire stays locked on the announced lanes. Move clear or brace. Chain shot and the Mist flask cancel red fire. Amber manoeuvres can still hit. Evade their marked lane or interrupt them with a precise harpoon.
- **Breakers.** Turn or shift to meet a crest with an intact bow. Riding it removes eight Wake and gives one extra crew next round. Moving completely clear avoids the crest, though a guardian’s drag still pulls on the hull. Brace to absorb it.
- **Armour.** Open the plating with a harpoon on the weak point or a broadside with all three lanes aligned. Fire follow-up shots before the next round restores the plate.
- **Falling chains.** The violet lane stays dangerous through fog. The first loud discharge adds six force to that round’s fall. Shift clear, use quiet weapons or call **Muffled salvo** before firing a broadside.
- **Stations.** Train techniques at a secure dock and assign one to each station on a hull. Tap a working station in battle to call its crew. Each technique works once per fight. You can call one per round in addition to playing fitting cards.
- **Damage.** A snared helm makes shifting more expensive. Flooding disables guns and leaks hull. A broken bow disables the harpoon. Tap a damaged station to mend it or use **Damage control** to clear every fault and recover hull.
- **Noise.** Calm changes to Stirred at 34 Wake and Close at 70. Orders marked ! can reach 100. A breach can steal a killing blow. Cut cargo to escape or risk six hull to keep it. During the final confrontation, a breach costs ten hull instead. The warning uses the loudest possible roll.
- **Cards.** Active fittings spend crew and charges. Play up to two each round. Use **Hand** to compare charges, crew, incoming damage and the possible Wake range. The gold row plays the card straight away. Charges refresh every fight. Passives share the same slots. One inlay costs eight pearls plus silver and gives one extra charge per fight.
- **Failure.** A tow or defeat returns you to Lantern Isle with the fleet and bank intact. Sinking leaves half your cargo, rounded up, at the wreck. Sail to the lost cargo and recover it before another laden ship sinks. Cargo cut loose is gone. See **Last watch** at the dock or in **Log → Record** for the decisive damage, upgrade suggestions and directions back to the wreck.

</details>
