# The Drowned Reach roadmap

**Next up** — [Bring in the new ocean](#1-ocean-integration), [deepen naval combat](#2-combat-depth) and [expand ship progression](#3-ship-progression). Run the [first-hour playtest](#first-hour-playtest) alongside those three. Keep the public game locked at the overlook.

This is the checklist for the expansion. Check a box when the feature works in the named build and has been tested. If only part works, give the remainder its own open box. Record measurements in the [playtest guide](PLAYTEST.md) and link them here.

## Which build has what?

Checked on 23 December 2026. The branches share the [original campaign merge](https://github.com/jcjf-source/everwake/commit/c041ee9a9a50f420741885522fc11814436a100a).

| Build | Reach content |
|---|---|
| Public game, including GitHub Pages and `npm start` | Walk down the cliff stair after the Stair-warden. Turn back or return to the sanctuary at the overlook. |
| Private preview on both branches | Sail six seas, build a fleet, fight with Four Bells, go ashore with the expedition deck and hunt the Leviathan. |
| [`main` at 2589f4b](https://github.com/jcjf-source/everwake/tree/2589f4b14f2fe27bdf198b6fb45cd4ef34b41860) | Adds the new wave, foam and lighting renderer. |
| [`feat/reach-first-voyage` at cab9cfa](https://github.com/jcjf-source/everwake/tree/cab9cfa3d88b4fca02914169d83fbcd7c6fa2913) | Adds the missing keepers, first combat guidance, hull card tuning and 18 sea signals. Ocean integration is pending. |

Run `npm run preview:reach` on the feature branch for the [first voyage](PLAYTEST.md#start-here). Checkmarks below refer to that private campaign unless a different build is named.

## 1. Ocean integration

- [x] Carry the blood sea, eclipse, three chained pillars, ship wakes and breaking waves from the cliff into the voyage. Add surf and rigging sounds. Support the sailing map, Waterline, combat and the Abyss lookout.
- [x] On `main`, add [spectrum waves, foam lace and reflected light](https://github.com/jcjf-source/everwake/pull/255) and keep the Waterline camera above high crests.
- [ ] Bring that renderer into `feat/reach-first-voyage`. Keep the opening route, signal boats, saved courses and public lock intact.
- [ ] Sail from the quay through a squall and into a duel. Check the horizon, hull and camera at each change of view. Repeat with reduced motion, lower quality and the painted fallback.

## 2. Combat depth

- [x] Deal five cards in [Four Bells](PLAYTEST.md#what-to-try-in-combat). Spend crew to turn, fire or repair across four bells. The cards steer the ship. Preview the 3D pass, then resolve it with battle animation and sound.
- [x] Give rivals declared courses, attack patterns, armour, station targets and phase changes. Let quiet shots, powder, damaged stations and crew assists change the next decision.
- [x] Resolve victory, withdrawal, rescue and interrupted battles on the voyage. Keep [station combat](PLAYTEST.md#station-combat-in-existing-saves) available to older saves.
- [ ] Give enemies distinct attacks that build over multiple turns. Let the player see the warning and find a way to interrupt or evade the attack.
- [ ] Add ship-to-ship boarding with a choice about which crew to commit. The current boarding launch serves land battles.
- [ ] Add status effects and card combinations that reward planning across turns. Check that previews and resumed fights agree.

## 3. Ship progression

- [x] Offer [seven ships in three tiers](PLAYTEST.md#building-a-fleet), with two starters, two Tier II hulls and three Tier III hulls. Remember each ship’s deck, refits and equipment.
- [x] Supply card pairs from the hull, weapon and deck fitting. Let the player choose six more orders. Earn signatures, legendary manoeuvres, regional cards and guardian relics.
- [x] Unlock [one of two card upgrades per hull](PLAYTEST.md#which-card-to-tune) at the first secure outpost. All 14 options are free to switch at a secure dock.
- [x] Support eight shared systems, 40 fittings, charged parts, weapon grades, station training, officers, banners and figureheads. Recover deep wreck fittings and spend drills on the launch or land deck.
- [ ] Extend the first tuning choice into branching ship upgrades. Compare two builds on the same hull that use different cards and crew allocations.
- [ ] Give existing ship roles more specialised builds and rare gear worth changing course for. Test when players keep refitting a favourite, switch ships or save silver for the next tier.

## 4. Living ocean

- [x] Sail smoothly over a hidden grid. Plot, redirect and stop in either sailing view. Forecast contacts, steer around reefs and run quiet to reduce Wake.
- [x] Move squalls as miles pass. Show mist, approaching threats and patrol ranges. High Wake risks pursuit and breaches. [Each sea](PLAYTEST.md#local-rules) changes how a captain fights.
- [x] Let players spot and [hail 18 signals](PLAYTEST.md#signals-at-sea) along routes. Choose a guide or sailor, salvage a workshop or challenge a false light. Resume the original course.
- [ ] Give moving storms damage, visible warnings and escape routes. Add currents and navigable whirlpools. The great vortex at the eye is scenery.
- [ ] Let creatures roam beyond fixed patrol marks. Show distant encounters from the boat and foreshadow a roaming Leviathan. Advance threats with player actions.

## 5. Island diversity

- [x] Generate 42 destinations beyond Lantern Isle. Land at a mooring, walk on visible hexes, use the expedition deck and return to the same ship.
- [x] Follow six missing keepers on the Shattered Coast. Choose four outposts in any order, fight through the Sunken Crown and face the Keeper of the Shoals.
- [x] Give islands stories, supplies and oaths. Field twelve sentry types and six captains. Add bounties, regional legends, wreck salvage, dives and escorts.
- [ ] Build larger islands with distinct settlements, inland routes and dungeons. Vary the objectives beyond two sentries and a final guard.
- [ ] Give each sea a regional quest with its own decisions and rewards. Make coastlines and settlements recognisable from the water.

## 6. Harbour restoration

- [x] Explore Lantern Isle, visit the shipyard, repair a hull, bank cargo, buy gear and take a pilot between secure docks. Recover lost cargo after a sinking.
- [x] Light 18 convoy beacons to shelter approaches. These persist across tides. The 18 optional sea signals reset each tide.
- [ ] Restore Lantern Isle building by building. Give each repair a visible change and a useful service on the next voyage.
- [ ] Give the ruined lighthouse a restoration path and a navigation benefit. The existing lookout and convoy beacons serve separate purposes.

## 7. Campaign balancing

### First-hour playtest

- [x] Guide the first pass at Gull Rock with cards from the actual hand. Record active play and milestones in **Log → Active time**. Run [two automated first-chain routes](PLAYTEST.md#first-playtest).
- [ ] Time a new player for 45–60 minutes. Use the [playtest record](PLAYTEST.md#playtest-record) to capture their furthest port, when they can predict the striped finish at bell IV and their first decision to tune, switch ships or save for gear.
- [ ] Repeat on a physical phone. Check whether the player can spot a threatened station, choose between powder and a quiet shot, and recover from a bad hit. Compare frame times and controls with desktop.

### Full voyage

- [x] Break six chains across Salt, Storm and Bone. Defeat six [regional guardians](PLAYTEST.md#crossing-the-six-seas), including the Drowned Admiral. Finish the four-phase Leviathan, reveal the stair at daybreak and start a stronger tide.
- [x] Benchmark [naval and land builds](PLAYTEST.md#testing-upgrade-pressure). Run [full-chart and powder-free campaigns](PLAYTEST.md#testing-the-12-hour-goal) through the ending.
- [ ] Tune upgrade pressure, resource income and encounter variety across all six seas. Compare quiet and loud builds, a refitted starter and later hulls. Record the first repeated winning sequence and the first deliberate breach.
- [ ] Time first-time players on the main route and on an exploration-heavy run. Assess the **12+ hour goal** on the latter. Capture where the next upgrade stops changing decisions.

## Campaign foundations and release checks

- [x] Keep the first land and Reach maps independent while sharing the character and expedition. Save both sides of the stair, migrate format 52 saves and keep the preview separate from the public save.
- [x] Validate seeded landings and routes. Support [export, import and reload](PLAYTEST.md#start-here) at sea, in combat, ashore and after a wreck.
- [ ] Before any release, repeat the full trip from a real first-land save on the combined build. Check the return to the pass and recovery after a reload. Public access stays locked until a separate release decision.

The [project roadmap](../ROADMAP.md#the-lands-and-the-centre) records milestones. The [original design](DROWNED_REACH.md#15-implementation-roadmap) preserves earlier targets, including ideas outside these seven priorities. The [technical notes](../TECHNICAL.md#zones-and-the-active-map) describe the implementation.
