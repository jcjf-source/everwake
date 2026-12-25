# The Drowned Reach roadmap

**Next up** — a [Lantern Isle that works like the Cairn](#6-harbour-restoration): a 3D place you turn and tap, from the layouts in the [harbour studies](../../tools/harbour/README.md). The [first-hour playtest](#first-hour-playtest) goes on beside it. Try [the Broken Span](PLAYTEST.md#the-broken-span) in the private preview on `main`. The public game stays locked at the overlook.

This is the checklist for the expansion. Check a box when the feature works in the named build and has been tested. If only part works, give the remainder its own open box. Record measurements in the [playtest guide](PLAYTEST.md) and link them here.

## Which build has what?

On 23 December 2026, `main` gained the [combat](#2-combat-depth), [ship progression](#3-ship-progression), [living ocean](#4-living-ocean) and [island](#5-island-diversity) updates. All five private starts now use [card combat](PLAYTEST.md#what-to-try-in-combat) for new Four Bells encounters. On 24 December 2026 it gained [ways out of danger at sea and six seas that sail differently](#4-living-ocean), [longer patrols and strikes stopped on the turn they fall](#2-combat-depth), [a shorter road ashore](#5-island-diversity), a guided [first hour](#first-hour-playtest), endings for the islands and music for each sea. The [harbour studies](../../tools/harbour/README.md) are separate prototypes. The [phone build](PLAYTEST.md#start-here) can be published at an unlisted address beside the public site. The public game never links to it.

| Start on `main` | Reach content |
|---|---|
| Public game, on GitHub Pages and `npm start` | Walk down the cliff stair after the Stair-warden. Turn back or return to the sanctuary at the overlook. |
| `npm run preview:reach` | Start at Lantern Isle with a small land deck. Sail all six seas, follow the missing keepers, hail 18 signals, improve ship cards, fight with Four Bells, land with the expedition deck and hunt the Leviathan. |
| `npm run preview:combat` | Start at Salt Steps. Watch a charged strike build, stop it on the turn it falls, send a boarding party and set up the next hand. |
| `npm run preview:ships` | Compare two builds in free sea trials at the Sunken Crown. |
| `npm run preview:ocean` | Try a dangerous crossing, a bypass and a rescue at Widow’s Knot. |
| `npm run preview:islands` | Start at Lowtide. Find the unlit lantern under the Broken Span and explore the new island trails. |

Open the printed local link for the [first voyage](PLAYTEST.md#start-here). Checkmarks below refer to that private campaign unless a different build is named.

## 1. Ocean integration

- [x] Carry the blood sea, eclipse, three chained pillars, ship wakes and breaking waves from the cliff into the voyage. Add surf and rigging sounds. Support the sailing map, Waterline, combat and the Abyss lookout.
- [x] On `main`, add [spectrum waves, foam lace and reflected light](https://github.com/jcjf-source/everwake/pull/255) and keep the Waterline camera above high crests.
- [x] Combine the renderer with the first voyage on `main`. Keep the opening route, signal boats, saved courses and public lock intact.
- [x] Sail the [squall crossing](PLAYTEST.md#from-the-waterline) on seed `dawn`. Check all three Waterline views and the transition to combat in Chrome with high quality, reduced motion at low quality and the painted fallback.
- [x] Run the sea up the beaches with wet sand, wash and foam, break surf round passing islands and carry the Reach's painted interface kit into every screen (2026-12-24).

## 2. Combat depth

In the first playtest, checking aiming circles crowded out decisions about attacking and defending. Now a weapon’s result depends on the cards, crew, gear and enemy intent. The crew sails a different path as the orders change. For the next test, watch whether players can predict a turn and explain when they would give up a hit to protect a station.

- [x] Deal five cards in [Four Bells](PLAYTEST.md#what-to-try-in-combat). Spend crew to attack, defend, boost or repair across four bells. Preview the result and watch the ships sail the pass in 3D.
- [x] Give rivals declared courses, attack patterns, armour, station targets and phase changes. Let quiet shots, powder, damaged stations and crew assists change the next decision.
- [x] Resolve victory, withdrawal, rescue and interrupted battles on the voyage. Keep [station combat](PLAYTEST.md#station-combat-in-existing-saves) available to older saves.

The original [Salt Steps playtest](PLAYTEST.md#try-the-corsair-at-salt-steps) and [campaign runs](PLAYTEST.md#testing-the-12-hour-goal) passed on `feat/reach-combat-depth` on 23 December 2026. The following changes passed again that day on `feat/reach-card-orders`.

- [x] Give all twelve rivals a [charged attack](PLAYTEST.md#interrupting-a-strike). Show the warning, the counter and damage after guard. Change the Leviathan’s counter each phase.
- [x] Board six kinds of ship once per fight. Open boarding with a hit, Hooked, a Deck hand or a grapnel. Send bow crew to cancel fire or gunners to raid the magazine. The landing party stays separate.
- [x] Chain bow and gun hits across hands with Hooked and Exposed. Check the forecast, interrupted fights, replays, a damaged station and a single prize after boarding.
- [x] Count a strike's counter only on the turn it falls, and show it with the enemy's armour and next attack on the board. After a loss, name the strike that sank the ship (2026-12-24).
- [x] Give the Timber Queen, the Furnace ships and the Reef Hydra [a rule of their own](PLAYTEST.md#interrupting-a-strike), make patrols beyond the first sea last longer and give weak cards a second use (2026-12-24).
- [x] Rebalance the voyages that got stuck (2026-12-24). Patrols in the Verdigris Deep hit less hard on a first tide, and a pair of last guards that beats a captain [leaves one behind](PLAYTEST.md#losing-a-landing). All 34 automated voyages with the small deck and all 16 with the bare starter now [reach the end](PLAYTEST.md#the-road-ashore).
- [ ] Help a captain who never spends a drill or strengthens the launch. None of 16 automated ones finished: single guards and fortress captains stop them.
- [x] Replace aiming and distance checks with attack, defence and buff cards. Preview incoming damage, guard, station danger and Wake. Test the [updated opening](PLAYTEST.md#try-the-corsair-at-salt-steps), free sea trials, older saves and [guardian difficulty](PLAYTEST.md#ship-and-land-trials).

## 3. Ship progression

- [x] Offer [seven ships in three tiers](PLAYTEST.md#building-a-fleet), with two starters, two Tier II hulls and three Tier III hulls. Remember each ship’s deck, refits and equipment.
- [x] Supply card pairs from the hull, weapon and deck fitting. Let the player choose six more orders. Earn signatures, legendary manoeuvres, regional cards and guardian relics.
- [x] Unlock [one of two card upgrades per hull](PLAYTEST.md#which-card-to-tune) at the first secure outpost. All 14 options are free to switch at a secure dock.
- [x] Support eight shared systems, 40 fittings, charged parts, weapon grades, station techniques, officers, banners and figureheads. Recover deep wreck fittings and spend drills on the launch or land deck.

The following two items passed on `feat/reach-ship-progression` on 23 December 2026. The [first-hour playtest](#first-hour-playtest) still needs a new player.

- [x] After tuning, choose [one of three roles](PLAYTEST.md#ship-roles) and unlock a second crew post for each. [Compare two builds](PLAYTEST.md#try-two-builds-at-the-sunken-crown) of the same hull against the same opponent before spending silver.
- [x] Give all seven hulls distinct role cards, put [six rare treasures](PLAYTEST.md#lost-gear) on optional routes and [compare refitting, switching and saving](PLAYTEST.md#refit-switch-or-save) across nine automated campaigns.

## 4. Living ocean

- [x] Sail smoothly over a hidden grid. Plot, redirect and stop in either sailing view. Forecast contacts, steer around reefs and run quiet to reduce Wake.
- [x] Move squalls as miles pass. Show mist, approaching threats and patrol ranges. High Wake risks pursuit and breaches. [Each sea](PLAYTEST.md#local-rules) changes how a captain fights.
- [x] Let players spot and [hail 18 signals](PLAYTEST.md#signals-at-sea) along routes. Choose a guide or sailor, salvage a workshop or challenge a false light. Resume the original course.

The following two items passed the [Widow’s Knot playtest](PLAYTEST.md#try-the-living-ocean-at-widows-knot) and [campaign checks](PLAYTEST.md#living-ocean-campaign-checks) on `feat/reach-living-ocean` on 23 December 2026.

- [x] Forecast lightning and hull loss. Stop before a hit, bypass it or break away. Sail with currents and around [twelve whirlpools](PLAYTEST.md#reading-the-water). The great vortex at the eye remains scenery.
- [x] Show six roaming hunters chasing cutters from the boat. Plot an interception, earn a rescue reward or slip past. Foreshadow the Leviathan with a moving silhouette and dangerous wake. Only sailed miles advance the threats.

The next three passed their unit and browser checks on 24 December 2026. The seas' differences still need a player's opinion.

- [x] Name [every way out of a danger](PLAYTEST.md#at-the-helm) with its price: go round, break away or run quiet. Name a patrol on the course with what it pays, and offer one stop worth making on the way.
- [x] Make [the six seas sail differently](PLAYTEST.md#local-rules): how far patrols hear, how sound carries, how much it rains.
- [x] Let the Leviathan [surface](PLAYTEST.md#reading-the-water) once after the third chain, and widen its wake as the chains break.

The next two came on 25 December 2026.

- [x] Make the whirlpools and the great vortex hollows in the sea that ships go down into, and paint the vortex's pillars like those behind the pier at Lantern Isle.
- [x] Put the Leviathan under the map's water, seen through the waves and hidden by land.

## 5. Island diversity

- [x] Generate 42 destinations beyond Lantern Isle. Land at a mooring, walk on visible hexes, use the expedition deck and return to the same ship.
- [x] Follow six missing keepers on the Shattered Coast. Choose four outposts in any order (three in each later sea), fight through the Sunken Crown and face the Keeper of the Shoals.
- [x] Give islands stories, supplies and oaths. Field twelve sentry types and six captains. Add bounties, regional legends, wreck salvage, dives and escorts.

The [island playtest](PLAYTEST.md#the-broken-span) came to `main` from [`feat/reach-island-diversity`](https://github.com/jcjf-source/everwake/tree/feat/reach-island-diversity). Settlements are ruins. Beyond Lantern Isle the only shelter is what a crew can make for itself.

- [x] Expand twelve coastlines, preserve their approaches and give them inland trails. Identify the six ruins and six dungeons from the water. Earlier saves keep their original coastlines.
- [x] Offer [one choice per sea](PLAYTEST.md#six-island-stories) with two routes and two rewards. Completing objectives can bypass defenders. An oath still requires every fight.
- [x] Walk each dungeon by lamp oil. Find a relic and two hidden caches. Restore an interrupted descent, retreat or try a different path.
- [x] Meet occasional wanderers whose lanterns lost their glow on the descent. Rescue Nell, find a potential first mate in each sea and read their accounts in the Log. A cleared island gives your crew a safe anchorage.

The next three came on 24 December 2026.

- [x] Shorten the road ashore. After the first sea three docks open the fortress, and one sentry is enough on an ordinary island. With 18 or more land cards a sentry gives a swap, a hone or silver.
- [x] On new voyages, give each island its own line-up, raise the guards' strength by sea and offer [a deed](PLAYTEST.md#deeds-ashore) instead of the first sentry on 19 plain islands. Older voyages keep their guards.
- [x] Give every island an ending, each later sea a thread to follow and each fortress a trace of the missing keepers. Read them together in **Log**.

## 6. Harbour restoration

- [x] Explore Lantern Isle, visit the shipyard, repair a hull, bank cargo, buy gear and take a pilot between secure docks. Recover lost cargo after a sinking.
- [x] Light 18 convoy beacons to shelter approaches. These persist across tides. The 18 optional sea signals reset each tide.
- [x] Write the rules for restoring Lantern Isle and show the work on the island (2026-12-24). Five places have two steps each and the great lamp comes last: 2,930 silver, 250 pearls and 12 drills in all. Each step has a use on the next voyage, and roofs, windows and the lamp's beam change with it. Covered by unit tests and `npm run check:isle`.
- [x] Put the restoration on a [**Harbour** page](PLAYTEST.md#restoring-lantern-isle) at the dock, with its services at sea, on beaches and under **Crew** (2026-12-24). `npm run check:harbour` plays it on three phone shapes.
- [x] Sort the ship's pages into [five tabs](PLAYTEST.md#finding-your-way-round-the-ship), with one list of leads in place of seven and one line on what to buy (2026-12-24).
- [x] Make Lantern Isle a [place like the Cairn](PLAYTEST.md#lantern-isle-in-3d), in 3D, turned and tapped, with its buildings as the way in to their services (2026-12-24). It follows Lantern Steps, one of three [harbour studies](../../tools/harbour/README.md). `npm run check:isle-home` plays it on four screen shapes.
- [ ] Try it on a physical phone: frame times, warmth, and whether its quiet sound can be heard.
- [x] Give the ruined lighthouse a restoration path and a navigation benefit (2026-12-24). Its lens charts each sea's signals, its beam lights the fortresses and the great lamp widens every beacon's shelter from 7 to 10 miles.
- [ ] Keep the outlying islands uninhabited apart from stranded wanderers or crews as the harbour grows.

## 7. Campaign balancing

### First-hour playtest

- [x] Guide the first pass at Gull Rock with cards from the actual hand. Record active play and milestones in **Log → Active time**. Run [two automated first-chain routes](PLAYTEST.md#first-playtest).
- [x] Name the next task on the compass, on land and at the dock, and light the button that does it. Stop at the first light, coach the first three turns of the first sea fight and explain each new step once (2026-12-24).
- [ ] Time a new player for 45–60 minutes. Use the [playtest record](PLAYTEST.md#playtest-record) to capture their furthest port, when they can predict hull loss and station damage before resolving and their first decision to tune, switch ships or save for gear.
- [ ] Repeat on a physical phone. Check whether the player can spot a threatened station, choose between powder and a quiet shot, and recover from a bad hit. Compare frame times and controls with desktop.

### Full voyage

- [x] Break six chains across Salt, Storm and Bone. Defeat six [regional guardians](PLAYTEST.md#crossing-the-six-seas), including the Drowned Admiral. Finish the four-phase Leviathan, reveal the stair at daybreak and start a stronger tide.
- [x] Benchmark [naval and land builds](PLAYTEST.md#testing-upgrade-pressure). Run [full-chart and powder-free campaigns](PLAYTEST.md#testing-the-12-hour-goal) through the ending.
- [x] Find a use for late silver: [restoring Lantern Isle](#6-harbour-restoration) (decided 2026-12-24, priced from [silver per sea](PLAYTEST.md#silver-per-sea)). Whether the prices feel right still needs a player: an automated captain who upgrades the ship first pays for most repairs too late to use them.
- [ ] Tune upgrade pressure, resource income and encounter variety across all six seas. Compare quiet and loud builds, a refitted starter and later hulls. Record the first repeated winning sequence and the first deliberate breach.
- [ ] Time first-time players on the main route and on an exploration-heavy run. Assess the **12+ hour goal** on the latter. Capture where the next upgrade stops changing decisions.

## Campaign foundations and release checks

- [x] Keep the first land and Reach maps independent while sharing the character and expedition. Save both sides of the stair, migrate format 52 saves and keep the preview separate from the public save.
- [x] Validate seeded landings and routes. Support [export, import and reload](PLAYTEST.md#start-here) at sea, in combat, ashore and after a wreck.
- [ ] Before any release, repeat the full trip from a real first-land save on the combined build. Check the return to the pass and recovery after a reload. Public access stays locked until a separate release decision.

The [project roadmap](../ROADMAP.md#the-lands-and-the-centre) records milestones. The [original design](DROWNED_REACH.md#15-implementation-roadmap) preserves earlier targets, including ideas outside these seven priorities. The [technical notes](../TECHNICAL.md#zones-and-the-active-map) describe the implementation.
