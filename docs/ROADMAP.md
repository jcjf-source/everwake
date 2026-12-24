# EVERWAKE — Roadmap

Task files are executed one at a time. Mark a task complete only after its acceptance criteria are tested. Keep the game runnable after every task.


## Milestone 0 — Project baseline
- [x] Task 00: Project setup and runnable shell (2026-11-27)

**Exit criteria:** browser opens the app; repository structure and run/deploy instructions exist.

## Milestone 1 — Hex foundation
- [x] Task 01: Hex grid math and selection (2026-11-27)
- [x] Task 02: Canvas renderer and camera (2026-11-27)
**Exit criteria:** grid draws, pans/zooms, and tile picking remains accurate.

## Milestone 2 — World and exploration
- [x] Task 03: Deterministic terrain generation (2026-11-27)
- [x] Task 04: Click-to-move and hex A* pathfinding (2026-11-27)
- [x] Task 05: Fog of war and exploration map (2026-11-27)
**Exit criteria:** explore a repeatable map and reveal/remember terrain.

## Milestone 3 — Turn-based game loop
- [x] Task 06: Action/turn clock (2026-11-27)
- [x] Task 07: Resource nodes and contextual interactions (2026-11-27)
- [x] Task 08: Points of interest and discoveries (2026-11-27)
**Exit criteria:** actions consume turns and exploration provides tangible rewards.

## Milestone 4 — Threats
- [x] Task 09: Enemy entities and basic AI (2026-11-27)
- [x] Task 10: Tactical combat and defeat handling (2026-11-27)
**Exit criteria:** encounter, fight, flee, and lose health reliably.

## Milestone 5 — Expedition progression
- [x] Task 11: Inventory, equipment, consumables (2026-11-27)
- [x] Task 12: Death, expedition summary, permanent upgrades, sanctuary return (2026-11-27)
- [x] Task 13: Persistence and save safety (2026-11-27)
**Exit criteria:** complete multiple expeditions in one persistent world and progress between them.

## Milestone 6 — Usability and deployment
- [ ] Task 14: Responsive UI, polish, accessibility pass (includes compact landscape-phone layouts for the Wake bar, the event panel, the battle scene and the sanctuary Prepare section: `TECHNICAL.md` standing decision 13)
- [ ] Task 15: GitHub Pages deployment verification
**Exit criteria:** usable on desktop and mobile browser, documented deployment, no blocking errors.

## Gameplay: Expedition deck and rework
- [x] G01–G15 (2026-11-28): walked ground, battle rules and scenes, distance tiers, the battle pouch and charged cards, card loot and blueprints, sanctuary crafting, upgrades and the report, and the simulation. The movement deck, stamina, nights, camping and threat they also built were replaced by the exploration rework. Their task files were removed after W07 (see git history); the decisions still in force are in `TECHNICAL.md` → "Standing decisions". G15's manual playtest notes are left to the playtest after W14 (`EXPLORATION_REWORK.md` §14).

## Exploration rework
The design is `docs/EXPLORATION_REWORK.md` (approved 2026-11-28), and its §13 is the task list: each row there is the task's scope. It replaces stamina, fatigue, nights and threat with the Wake (W06), and POI find tables with events and reward picks (W03–W04). W01–W05 are a trial on ruins only, followed by a playtest gate before W06 starts. Do Task 14 after this work, or keep it to parts it doesn't touch.
- [x] W01: Event engine (2026-11-28)
- [x] W02: Event panel (2026-11-28)
- [x] W03: Ruins events (2026-11-28)
- [x] W04: Reward picks and relics (2026-11-28)
- [x] W05: Sighting and hints (2026-11-28)
- [x] Playtest gate (after W05; passed 2026-11-28)
- [x] W06: The Wake (2026-11-28)
- [x] W07: Travel events and auto-walk (2026-11-28)
- [x] W08: Events for every site type (2026-11-29)
- [x] W09: Waystones and the hold (2026-11-29)
- [x] W10: The Hound (2026-11-29)
- [x] W11: Anomalies and probing (2026-11-29)
- [x] W12: Leads, lore and remains (2026-11-29)
- [x] W13: Research and tools (2026-11-29)
- [ ] W14: Simulation and tuning
**Exit criteria:** arriving at a site means choosing between options with different costs and risks. Rewards are picked, and relics change how a run plays. The Wake gives every expedition a rising arc and forces a return. Research opens new parts of the world.

## Presentation
Done outside the numbered tasks; each has its own entry in `docs/CHANGELOG.md` (entries from before December 2026 are in `docs/CHANGELOG_ARCHIVE.md`).
- [x] WebGL terrain, figures in 3D, motion and recorded music (2026-11-29)
- [x] A larger, themed interface (2026-11-29)
- [x] Scenes with a face, and a scene's arrival: the picture, the title, then the words (2026-11-29)

## Combat depth
Started from play: fights were won by playing every attack and then whatever block was left. No task files; the changelog entries are the record.
- [x] Fights that ask for a different turn: counters, openings and block worth playing (2026-11-29)
- [x] Intents you can see: stances, marks by shape, and what is coming on your own health bar (2026-11-29)
- [x] The wider card set: 97 cards, spells and loudness, Burn, sleep, Might, Focus and Ward, new gear and charged cards, techniques found after fights (2026-11-29)
- [x] Rarity (common to legendary) on the card and in what is offered, and a first balance pass (2026-11-29)
- [x] The card lab and the styled bots (`npm run sim:cards`, `npm run sim:battles -- --styles`) (2026-11-29)
- [x] Elite enemies: one affix, more health, a rare technique or better (2026-11-29)
- [x] Champions (two affixes, an epic technique or better) and the affixes Wakeful, Hushed and Rallying (2026-11-29)
- [ ] **Playtest gate.** None of the above has been played by hand; everything known about it comes from the bots. Play a run to the Mid Wilds before tuning further.
- [ ] Tuning the labs point at, to settle after the playtest:
  - (2026-12-02: no longer rolls in the Mid Wilds, see below) an enraged, vengeful champion bear may be unbeatable (the bots beat it 13% to 40% of the time);
  - elite boars: deaths to boars doubled for two of the three expedition bots;
  - Stone Sign and Siphon are the strongest cards of their rarity; Warded and Hushed do little that can be measured;
  - cards that need a partner (Flare, Rupture, Entrench, the Focus cards) have not been tested with one;
  - elites are scarce in the Inner Wilds (0 to 4 in the worlds counted).
- [x] The expedition simulation's bots "never spent a charged card" (2026-12-02): the line was a median, and most fights have no charged card in hand; they did spend, but only about one fight in five with a pouch, because the policy kept charges for a last kill or a crowd. They now spend them in hard fights (`policy.mjs hardFight`), research and study in the Workshop between expeditions, and take anomaly samples a project wants. The report gives charges spent, brought home and lost, and the Workshop's progress.
- [x] Ordinary fights last longer and cost something (2026-12-02): roaming enemies have about twice the health, Exposed and off balance count once a card, the wisp shields itself while it channels, guards and champions are a smaller step up, and an enraged, vengeful champion no longer rolls before the Deep Frontier. Player cards are to be rebalanced next, against the longer fights.
- [ ] Look at the technique pick on screen with rarity on the card faces (only the hand has been checked).
- [ ] The aim preview still shows a counter's answer for a spell or a blow with Reach when a card is dragged at a lone enemy.

**Exit criteria:** a fight asks for a decision each turn, a deck can be built towards something, and a marked enemy on the map is a choice worth weighing.

## Feeling weak, then strong
Started from play (2026-11-30): with a full loop in place, the start should feel weak and each expedition a little stronger. No task files; the changelog entries are the record.
- [x] Guards that hold their sites and never chase, a threat word in place of enemy levels, steeper distance tiers (2026-11-30)
- [x] Mastery: beating a guard lets you master a technique, which then starts in your deck on every expedition; eight at most (2026-11-30)
- [x] Forgetting a mastered technique at the sanctuary, which frees its place to be earned again (2026-11-30)
- [x] Measured mastery in the battle lab and the expedition sim (2026-11-30): as built it does not make a wanderer stronger, because each mastered technique thins the deck
- [x] A mastered technique keeps its hone, so mastery makes a wanderer stronger (2026-11-30). Each hone has to be spent on it, which is the smaller dose
- [x] Retune the Stair-warden against honed mastery and rolled gear (2026-11-30): its ward stops its bleeding, and hurt, every ward adds 2 attack. Two honed masteries now lose to it, and Deep Frontier gear alone wins 8%; a built deck still wins 95%
- [x] Off-hand and charm gear slots, empty (2026-11-30)
- [x] Gear built from a base and affixes, and passive effects from gear (2026-11-30). Nothing gives a built piece yet
- [x] Gear loot: rolled for the tier where it is found, in caches, finds and enemy loot; elites and champions always leave a piece; rarity shown (2026-11-30). Measured in the lab: each tier is worth more than the last
- [x] Off-hand pieces and charms to wear (2026-11-30): four of each, rolled with one affix fewer than a weapon or armor
- [ ] The Stair-warden and a full set of gear: four Mid Wilds or Deep Frontier pieces with nothing learned beat it about one time in three
- [ ] Play it: the guard premium, the tiers and the threat word's bounds all come from the battle lab's bots

## Feel and variety
- [x] The landmarks (2026-12-15): a model for each of the seven lairs and for the lookouts, with light and air of their own; sites dressed by country; map marks for both
- [ ] Look at the landmarks on a real phone: frame times were taken on a desktop only, and the largest (the Burning Oak, 16,400 triangles) takes about a third of a second to carve the first time
Started from play (2026-12-01). No task files; the changelog entries are the record.
- [x] Healing items with roles, and a pack that holds only so many (2026-12-01)
- [x] Faster fights: the turn ends itself, a quicker rhythm, bigger hits (2026-12-01). The turn that ends itself went again on 2026-12-07 (below)
- [x] A fall before the expedition ends (2026-12-01)
- [x] Spells keep pace (base Focus 3), and the noise words marked on the cards (2026-12-01)
- [x] The wanderer: cloak, lantern and a background with a small gift, chosen before setting out (2026-12-01)
- [x] Later scenes: events that wait for a later expedition (2026-12-01)
- [x] Highlights on return: the heaviest blow, the toughest foe, and new bests (2026-12-01)
- [ ] Play it: the backgrounds' gifts and the later scenes' prizes come from reading, not from the labs

## Ten passes (2026-12-03)
A review of the whole game in passes: look (screenshots from `npm run tour`, numbers from `npm run perf`), pick the change worth most, make it, check it. No task files; the changelog entries are the record.
- [x] Measuring: the benchmark fixed (it had been dragging a dialog), and a picture tour of a bot's expeditions
- [x] Performance: the terrain kept between repaints, the water filled in place (drag at minimum zoom 15.6 → 3.7 ms, a walked step 285 → 85 ms)
- [x] Sound out on the map: footsteps by ground, things done, and the expedition's news
- [x] A title over the map for the moments that matter
- [x] The Map with bearings: where you are in words, and the sanctuary, the pass and attuned waystones named or pointed to
- [x] The Journal: what is still to search, nearest first; no raw coordinates in what a player reads
- [x] Phones: larger figures in a fight, the HUD's clock, the report's summary
- [x] Today's world: a seed shared by everyone each day
- [x] The way home in one press, from the Wake bar
- [x] Code: the browser tools share one way to open a saved game (`cdp.mjs openSave`)
- [ ] `src/main.js` is still one 1,970-line `boot()`; its imports are a positional list matched by hand. Worth a task of its own
- [ ] Listen to it: the new sounds' levels were measured in headless Chrome, never heard
- [ ] Play it: the title cards' timing, the larger phone fight and the Home button were checked in headless Chrome only

## The December review (2026-12-05)
Seven reviewers, one per part of the game, read the code, ran the simulators and looked at comparable games; they made 49 suggestions and voted. The ten most-voted are built; the changelog entry is the record.
- [x] Beasts beneath you keep their distance, and the Attack action
- [x] The Wake's line-ups, never the same twice running
- [x] The place sets the terms of its fight (scene modifiers, and a guard's by its kind of site)
- [x] One trait per beast: Scatter, Thick hide, Provoked, Brittle
- [x] Lone roaming beasts are shorter fights
- [x] The mark of what a place holds, on a way further in and on a familiar site
- [x] Fights pay different things: supplies from a lone beast, a technique from the rest
- [x] The trade: a technique can push a gear card out of the deck
- [x] No room twice in an expedition, and a heart as the last room (six new scenes)
- [x] Technique rarity climbs with the Wake, with a pity after a dry run
- [ ] Play it and tune it: defeats rose in the simulation (cautious 13% → 18%, greedy 40% → 53%); the bots do not know the traits and never start a fight
- [x] Teach the sim's bots the traits and the Attack action (2026-12-08): the turn is the reader's search, and the explorer sets on wary beasts. Defeats in the sim fell (cautious 11% → 6%, greedy 42% → 25%, rusher 78% → 45%)
- [ ] Wisps and bears roaming in the generated world (changes every world's layout)
- [ ] The other 39 suggestions (the review's report lists them)

## Clarity (2026-12-06)
Playtesters clicked through events, couldn't read combat or affixes, and found upgrades wordy. A five-part review (events, combat, upgrades, the first hour, visual hierarchy) and its suggestions, all built:
- [x] Event options show their outcomes as chips (sure and maybe); scenes met before fold to their hint; outcomes show their changes first, and an option that leads to a find goes straight to it
- [x] Affix badges that say what they do, named when they act (Hushed included); no surprise elites on expedition 1; a hint per affix the first time
- [x] The fight's terms on screen; cards show their numbers; a keyword glossary; plates that keep their intent and names
- [x] Upgrades as "now → next"; Workshop and crafting rows lead with what they do, costs as chips; picks say only what changes
- [x] First-time hints, a seen store per browser, Show everything / Teach me again; sanctuary tabs, resources, the weather and Wait shown once needed
- [x] A six-step type scale and a floor for decision text; one glyph set
- [ ] Watch new players again: do they read the chips, and are the hints the right ones at the right time?
- [ ] Hints for what is still taught nowhere: the Hound, anomaly fields, leads, warden doors

## Polish (2026-12-07)
A five-part polish review after the clarity pass, built:
- [x] The turn by the Wake and "+N turns" after a long walk
- [x] The display face bundled; hints placed clear of what they explain
- [x] Shared tokens (colour, radii, elevation, motion, focus, hover, buttons); drawn marks for font characters
- [x] Battle: coins, framed kinds, a play's resolve, damage trail, turn ribbons, plates, buttons
- [x] Scenes, picks, sanctuary, HUD and menus finished
- [ ] Play it on a phone and a desktop by hand: the ribbons' and the cue's timing, the hint docking
- [ ] Shadows still have many one-off values beyond the three elevations
- [x] The Wake in a fight, a darker Hound, no shapes on the sanctuary (2026-12-11): the Wake's meter at the top of a fight; the Hound a deep oxblood; no gold shapes over the sanctuary's landmarks
- [x] The Log (2026-12-11): the Journal and the quests in one dialog in the Pack's look, tabs down the left; the quests are off the status panel

## The sanctuary as a place (2026-12-10)
Sanctuary A from the pack and sanctuary mockups.
- [x] The scene with six stations, built tools as layers, the arrival card, stations opening at the side, phone layout
- [ ] Painted art: one sanctuary scene with each built tool as its own layer, and a close painting per station (the vector art is a stand-in)
- [ ] Play it by hand on a phone and a desktop: are the stations found, is the arrival card enough before the hearth?

## The opening, and a sanctuary that keeps count (2026-12-15)
Asked for by the owner: the start and the sanctuary were bland beside the rest; make them engaging, introduce things slowly, epic and RPG in feel.
- [x] The opening of a new world: five beats over the sanctuary at night, once per player, skippable
- [x] The ring's six stones (`systems/saga.js`), read from quests and keepers; marks in the scene, a strip on the card, the road ahead at the gate
- [x] Coming home in three parts (arrival, rite, home); the place's voice; one thing to do next, with a light on it
- [x] Stations one a visit, in shadow until uncovered; setting out names the expedition and the next stone
- [x] A moving hearth that grows with the Ledger, fireflies, colour returning after a fall
- [ ] Play it by hand on a real phone: the rite's pace, whether Continue is found, whether one station a visit feels slow by the third return
- [x] Keepsakes and sounds (2026-12-16): a candle at the stone's foot for each lord fallen, the set Heart as a light over the armoury, and sounds of their own for the rite and the opening
- [ ] Not done: lore read shown in the scene; the opening for a short landscape phone was only looked at, not tuned; the new sounds were built and tested to play, but not listened to (no audio in the build environment)
- [ ] Known from before and not touched: on a short landscape phone the stores bar still lies over the Insight stone's label (UI pass 3, item 6)

## Heartfall: anomalies reworked (2026-12-11)
Research, six concepts, a five-judge vote and mockups: `tools/browser/mockups/anomalies-rework/index.html`. Heartfall won on every card.
- [x] Hearts, the lift, waking ground, the Hound loosed, endings (home, remains), the sanctuary's socket and the four powers; saves 42
- [x] A model for each kind of heart, by its Heart's state, in place of the crystal cluster
- [ ] Play it by hand: is a lead of two hexes fair on rough ground, and is rank II worth waiting for Breaking?
- [ ] Tune from play: the harm by kind, the ring count, what the Hearts do (the numbers are first guesses; the sims' bots lift when they can but do not plan for it)
- [ ] Left from the vote: Wonders built from Hearts; a first small field near the sanctuary to teach it; "the field reaches this hex before you do" on a route's preview

## Insight in the wild (2026-12-12)
From a playtest: expeditions went home often, or went far, fell, and fell again at the remains. Researched first; the changelog entry is the record.
- [x] Every set of remains is kept; the Wake boost on insight; a fall leaves all unsecured insight with the remains; insight made safe at attuned waystones; the status panel's insight line; saves 43
- [ ] Play it by hand: do the boost and the waystones change when you turn for home, and is a fall that banks nothing too harsh before the first waystone is attuned?
- [ ] Tune from play: the boost by band, and whether a waystone should keep all the insight or a share (`INSIGHT_RULES`)
- [ ] Left from the research: a short protection on taking remains back; paying at the sanctuary to have far remains brought home

## The title flow (2026-12-12)
Mockups of three looks for the wake screen, the menu and the damaged save; design A chosen.
- [x] The wake screen (any tap or key), Continue naming its world, the recovery screen over a held menu with New world focused
- [x] New world through the new-world screen (the wanderer, the seed locked until Edit, Set out straight onto the map); Continue only with a save, straight to the sanctuary between expeditions
- [ ] Try it on the Android tablet: the name's rise and the light coming up are transitions on the menu that flickered there

## Finds opened (2026-12-12)
Mockups of four directions for looting and a fanfare ladder; A (the sealed box) and the ladder chosen.
- [x] A cache and a reliquary come sealed: wax in the best rarity's colour, Break the seal (three taps for a legendary), an opening sized by rarity, the choices in with the best last; sounds for each rung; gear with no pick titled and heard in its rarity
- [ ] Not built: light on the map where a find lies, the music dipping for a legendary, a line in the Log
- [ ] Listen to the new sounds on real speakers and a phone; their loudness has only been measured
- [ ] The other directions, if wanted: sealed picks (B), unread gear (C), the lower tray (D)

## The living wilds (2026-12-15)
Made so that the open land feels as much of a place as the ruins do. No task files; the changelog entries are the record.
- [x] Seven countries: look, sounds, stories, beasts; arrivals, names on the HUD and the Map
- [x] Seven lords in lairs, with trophies, calm countries and the Hunts tab; lookouts
- [x] Beasts with ideas of their own, and packs
- [ ] Play it by hand: every number comes from the battle lab's and the sim's bots
- [ ] Look at it on a real phone: the new trees, air and models were timed on a desktop only
- [ ] Wake spawns still go by tier, not country

## Cave interiors (2026-12-14)
The ideas and the stages are in `docs/INTERIORS_IDEAS.md`.
- [x] Stage 0, prototypes (2026-12-14): the layout generator, the bench, the state and its save
- [x] Stage 1, caves only (2026-12-14): Enter, walk, chambers open their scenes, Leave; saved and restored; the bots walk caves and the fuzz counts saves made inside
- [ ] Play a cave by hand on a phone: is the walk (9 to 12 steps in, no turns) worth making, and is two hexes of sight without the Lantern a pleasure or a chore?
- [x] Stage 2, ruins (2026-12-14): every ruin with a scene is walked into as a cave is, great ruins and the keepers' keeps with them (once the guard is down); a built layout shaped by the walls standing round the site (a court, wings, a heart across from the door; a great ruin's heart is a hall); paving and standing walls of their own, more of the day's light, three hexes of sight; a hall's step and no drip; a fight inside on paving; the journal and the Map say how far in
- [ ] Play a ruin by hand: does a court with its doorways in view read as a house, and is choosing which wing to walk first a choice worth having?
- [x] Give each keeper its own gate and inner hall (2026-12-19). The ram house, root chapel, armoury and first landing at the stair lead into giant fights with a low camera.
- [ ] Left from stage 2 are distinct lighting for ashlar and cloister, visible weather inside a ruin, and sculpted wall and door pieces for ordinary rooms.
- [ ] The way-on pick (`rooms` pool, "Further in") is no longer reached in play, since every site with rooms is walked: take it out of `sites.js`, the event panel, the bots and the save check
- [x] Stage 3, feel (2026-12-14), for caves: floor and wall terrain of their own and the unknown drawn as rock; sight by the light (2 hexes, 4 with the Lantern, stopped by rock); the crossing in and out (the dark, the cave's name, the light opening from the lantern); drip, cave air, echoing steps, the weather muffled and the music stepped back; a chamber as the backdrop of a fight inside; the journal's "Walked" entry and the site's state on the Map; the wanderer stood clear of the Pack and Log buttons
- [ ] Listen to a cave on real speakers and a phone (the drip, the air, the echo on a step, the muffled rain and thunder): they have been built and run, not heard
- [x] Interiors come alive (2026-12-15): motes, cave mist, lights that flicker and breathe, a beating heart and a shaft of daylight in a ruin's court (red in the Wakestorm); living marks, an edge badge to the way out, the heart's first sight, bursts and sounds for rooms and nooks, depth pips, the Home line as the way out; places that come down behind you once their heart is opened; indoor fight terms (In the dark, In the narrows, Under the vault, Lit hall); eyes in the dark
- [ ] Play a fall by hand: is two rings' lead the right tension, is 20% the right harm, and does a `near` shake on every ring tire?
- [ ] Left from stage 3's ideas: a "Brighter interiors" setting; rain falling through the shaft; air in fights inside; "In the narrows" is rare (two-enemy fights inside are few)
- [x] Interiors are built (2026-12-15): ruins with laid floors, walls in runs, arches and furnished rooms, cut away by the turn of the map; caves of continuous rock that fade into the dark; a composed camera; a fall seen coming; barred gates, a winch and a strongbox in ruins, a sleeping beast in caves
- [ ] Play the gates and the sleeper by hand: is the winch worth its Wake +2, are the stated odds tempting, and is the greedy bot's 15% to 22% defeats noise or a price too steep?
- [ ] Try a fully seen ruin (about 240 to 280 figures) and a cave walk on a real phone: the cost was measured on a desktop only
- [ ] The scene art does not show the sleeping beast
- [ ] Stages 4 and 5 (optional): enemies that roam inside; interiors that persist

## The lantern bar (2026-12-07)
The combat overhaul, `docs/COMBAT_OVERHAUL.md`: four steps, each shipped alone.
- [x] Step 1, honest numbers (2026-12-07): a selected enemy, show then do, the Attack button named by the weapon with its sum, plates that always say the intent, the turn ended by hand. No rule changed
- [ ] Step 2, one button, two cards: Attack or Guard once a turn, two cards, a hand of four, keep. Built with the plan's starting numbers (2026-12-07): the rules, saves, and the screen (Guard, the card pips, Keep). Bots and sims done and a first tuning pass made (2026-12-08); what was then still out of band is in `docs/CHANGELOG.md`, "Loot that changes what you do"
- [ ] Step 3, Glow and weapon skills. Built with the plan's starting numbers (2026-12-07): the rules and saves (Glow, the five skills, the decks without them). and the screen (the skill button, the Glow pips and what a shown action does to them, "+1 Glow" on Attack, Guard and End turn, the hint, weapons naming their Attack and skill in the Pack, finds and the Armory). Bots and sims done and a first tuning pass made (2026-12-08); what was then still out of band is in `docs/CHANGELOG.md`, "Loot that changes what you do"
- [ ] Step 4, loot that changes what you do: riders, links, legendaries, kindled cards. Built with the plan's starting numbers (2026-12-07): the rules (ten riders, four links, five legendaries, three Kindled techniques), rarity by what a piece carries, grades in the gear rolls with elite and champion floors and legendary drops, saves (40 / 14), and the screen (a rider line on each bar button, cards marked lit or linked, the Kindle switch, rarity words in the Armory and Pack). Bots and sims done and a first tuning pass made (2026-12-08); what was then still out of band is in `docs/CHANGELOG.md`, "Loot that changes what you do"
- [ ] Play steps 1 and 2 by touch, mouse and keyboard (Keep above all: is it found without the hint?)
- [ ] Tuning left from the balance review (2026-12-08), in the order of `docs/COMBAT_OVERHAUL.md` §9. Rerun the sims first: every table from then predates later combat changes. To settle: the Glow riders (Trimmed, Bright, Echoing, embers) measured at about 0, and the enraged, vengeful champion (`KEPT_APART.from` is still 2)
- [ ] An independent review of steps 2 to 4: preview against act for every option, each rider and link against its text, degenerate lines (quick-card loops, energy that never binds)
- [ ] Small things noted on 2026-12-08, most not rechecked since: no float or sound for Glow gained or lost (`battleFx`); an enemy plate's previewed health missing from its aria-label; Set the Spear's button showing only this turn's block; card tags hidden by the next card in the fan; toasts over the foot of the enemy plates on a sideways phone

## The lands and the centre
[The Six Lands and the Centre](THE_CENTRE.md) is the original draft for six lands around a central one. Only the Stair-warden from that draft is built. The remaining guardians in that plan wait for combat playtesting. The Drowned Reach explores an alternative second land beyond the pass.

**[The Drowned Reach roadmap](expansion1/ROADMAP.md)** tracks the seven priorities, completed features by build and remaining playtests. A [Lantern Isle that works like the Cairn](expansion1/ROADMAP.md#6-harbour-restoration) is next, beside the [first-hour playtest](expansion1/ROADMAP.md#first-hour-playtest). The public game stays locked at the overlook.

The milestones below record when features first became playable. See the [campaign guide](expansion1/PLAYTEST.md) for the current rules and the [original design](expansion1/DROWNED_REACH.md) for earlier proposals.

- [x] The first guardian (2026-11-30): the pass at the middle of the north-east edge, its stair, the Stair-warden and its scene, the Warden's Seal.
- [x] Walk the cliff stair to the Drowned Reach overlook (2026-12-21). The open pass can be revisited on later expeditions and in existing saves. The walk ends above the sea.
- [x] [Skiff playtest](expansion1/DROWNED_REACH.md#skiff-playtest) (2026-12-21). Chart a crossing, fight with four crew on seven lanes, land and bank the haul. This standalone trial has two sea states and five opponents.
- [x] [Drowned Reach campaign playtest](expansion1/PLAYTEST.md) (2026-12-21). Sail six seas, take a landing party ashore with the expedition deck, build a fleet and fight the four-stage Leviathan. Includes optional convoys, dives, oaths, legends and a stronger second tide. The captain’s log measures active play by activity and milestone.
- [x] [Steer on the overworld](expansion1/PLAYTEST.md#at-the-helm) in the local preview (2026-12-21). Sail over a hidden sea grid, change course under way, spot patrols and wrecks, walk ashore and sail home. The chart is optional.
- [x] Carry the view from the cliff into the campaign (2026-12-22). The red sea, eclipse, chained pillars, breaking waves, vessel wakes and creatures continue across the map, the Abyss lookout and the Waterline cameras. Steer directly in either sailing view. Each guardian frees a chain. The last fight changes the sky and the sea.
- [x] [Build around the ship](expansion1/PLAYTEST.md#building-a-fleet) (2026-12-22). Inspect each hull, train six station techniques, fit from 40 parts, recover six deep wreck fittings, light 18 convoy beacons and equip the launch for deck battles. Preview threats at sea and ashore. Practise a turn against the live salvo in the station combat guide.
- [x] [Test upgrade pressure](expansion1/PLAYTEST.md#testing-upgrade-pressure) (2026-12-22). The earlier station battles use breakers, drag, armour and falling chains. Twelve sentries and six captains defend the islands. Automated trials cover under-equipped and veteran crews, deliberate quiet play, a refitted skiff and a second tide.
- [x] [Mock up circling sea battles](../tools/browser/mockups/sea-duel/README.md) (2026-12-22). Compare Rings, Free helm and Tide gates in a separate playable duel.
- [x] [Bring Four Bells into the private campaign](expansion1/PLAYTEST.md#what-to-try-in-combat) (2026-12-22). Plot four card orders, sail a 3D pass and return to the same voyage. Rivals announce their moves and target stations. Keep an interrupted fight, claim one prize, land with the expedition deck and bring a ship home for repairs.
- [x] [Build a deck on each hull](expansion1/PLAYTEST.md#building-a-fleet) (2026-12-22). Fit pairs, learn regional cards, earn signatures and legendary manoeuvres, improve weapons and socket guardian relics. The automated first chain includes eight sea victories and fifteen land fights on the standard route.
- [x] Merge the private campaign into `main` (2026-12-22). The public game still ends at the overlook. Only the local preview opens the harbour.
- [x] [Follow the missing keepers](expansion1/PLAYTEST.md#first-playtest) in the private preview (2026-12-22). Try the first turn at Gull Rock and read the notes at any four of six outposts. The compass returns to unfinished beaches after a rescue or a detour.
- [x] [Tune a ship card](expansion1/PLAYTEST.md#which-card-to-tune) (2026-12-22). Securing the first outpost unlocks a free, reversible choice on all seven hulls. The improved card stays with the hull and never takes one of the six order slots.
- [x] [Hail ships between islands](expansion1/PLAYTEST.md#signals-at-sea) (2026-12-22). Three optional lights per sea offer a survivor, a workshop and a chance to fight for a passage. Complete a set for a regional rare card or silver.
- [x] [Reconcile the expansion plans](expansion1/ROADMAP.md) (2026-12-23). The [first-hour, physical phone and full campaign checks](expansion1/ROADMAP.md#7-campaign-balancing) stay open there.
- [x] [Combine the first voyage and ocean on `main`](expansion1/ROADMAP.md#1-ocean-integration) (2026-12-23). Use the private preview for hails, hull tuning and Four Bells. The regular game still ends at the overlook.
- [x] [Deepen Four Bells combat](expansion1/ROADMAP.md#2-combat-depth) on `feat/reach-combat-depth` (2026-12-23). Interrupt a charged strike, send a boarding party and set up the next hand with a bow or gun hit. Try [Salt Steps](expansion1/PLAYTEST.md#try-the-corsair-at-salt-steps) in a fresh local campaign.
- [x] [Replace aiming with attack, guard and boost cards](expansion1/PLAYTEST.md#what-to-try-in-combat) on `feat/reach-card-orders` (2026-12-23). Show incoming damage and the threatened station. Let the crew sail the 3D pass automatically. Keep existing fights on their original rules.
- [x] [Expand ship progression](expansion1/ROADMAP.md#3-ship-progression) on `feat/reach-ship-progression` (2026-12-23). Pick one of three roles per hull, post a sailor, hunt six lost upgrades and [play two builds side by side](expansion1/PLAYTEST.md#try-two-builds-at-the-sunken-crown). All three fleet strategies finished the campaign on three seeds.
- [x] [Living ocean](expansion1/ROADMAP.md#4-living-ocean) on `feat/reach-living-ocean` (2026-12-23). [Try Widow’s Knot](expansion1/PLAYTEST.md#try-the-living-ocean-at-widows-knot). Ride a current, dodge lightning, plot around a whirlpool, rescue a cutter or slip through the Leviathan’s wake.
- [x] [Island diversity](expansion1/ROADMAP.md#5-island-diversity) on `feat/reach-island-diversity` (2026-12-23). [Land at Lowtide](expansion1/PLAYTEST.md#the-broken-span), find a wanderer whose lantern lost its glow and explore twelve larger islands. Each sea pairs a ruined landmark with a dungeon and offers two routes through its story.
- [x] Bring [sections 2–5](expansion1/ROADMAP.md#which-build-has-what) together in the private campaign on `main` (2026-12-23). Verify the public overlook, both return routes and the separate local preview.
- [x] [Guide the first hour](expansion1/ROADMAP.md#first-hour-playtest) in the private campaign (2026-12-24). The compass names the next task on land and at the dock, a coach stays for the first three turns at sea and each new step is explained once.
- [x] [Give the crossing choices](expansion1/PLAYTEST.md#at-the-helm) (2026-12-24). Every danger names its ways out with their price, a course offers one stop worth making and the six seas sail differently. The Leviathan surfaces once after the third chain.
- [x] [Make sea fights clearer](expansion1/PLAYTEST.md#interrupting-a-strike) (2026-12-24). Stop a strike on the turn it falls, read armour and the next attack on the board, and meet rivals with rules of their own.
- [x] [Shorten the road ashore](expansion1/ROADMAP.md#5-island-diversity) (2026-12-24). Three docks open a later sea's fortress and one sentry is enough on an ordinary island. New voyages have varied guards and 19 deeds.
- [x] Give the private campaign an ending for every island, a thread for each later sea, music for each sea and saves that survive an update (2026-12-24).
- [x] [Restore Lantern Isle](expansion1/PLAYTEST.md#restoring-lantern-isle) from a Harbour page at the dock (2026-12-24). Five buildings and a great lamp, each with a use on the next voyage.
- [x] [Sort the ship's pages into five tabs](expansion1/PLAYTEST.md#finding-your-way-round-the-ship), with one list of everything still to sail for (2026-12-24).
- [x] Ease the places where voyages got stuck: patrols in the fifth sea and pairs of last guards (2026-12-24).
- [ ] **Next:** make Lantern Isle a 3D place to turn and tap, like the Cairn, from the layouts in the [harbour studies](../tools/harbour/README.md).
- [x] The goal told on a new world (2026-12-06): "You must defeat the Stair-warden", as a title over the map and in the readout, once per world
- [x] The keepers of the stair's seals (2026-12-12): three minibosses, each in a fallen keep known from the first day, each with a very large pool of health and one kind of harm that goes through it quickly (plain blows, Bleed, spells and Burn). Two of the three must fall before the Stair-warden can be fought; the third leaves it a fifth short of its health. Numbers from the battle lab only (`npm run sim:battles -- --keepers`)
- [ ] Play the keepers by hand on a phone: is each weakness read from its chip and its first turns? Is the wrong deck slow, and not shut out?
- [x] Sealed ground (2026-12-19): one keep in each Mid Wilds country, the order by seed; the land beyond the first keep is sealed (its beasts hit 2 harder and re-block 4) until one seal opens the Mid Wilds and two the deep. `docs/TECHNICAL.md`, "Sealed ground"
- [ ] Play sealed ground by hand: is it read before the first fight there? Does it push toward the first keep without walling off the map? Tune `SEALED` from play
- [ ] Sealed ground: a reward for braving it (richer finds or insight), and the Map showing which countries are sealed
- [x] The Stair-warden to 187 health (2026-12-12): the upgraded, no-plan deck is back under 20%
- [x] Warden husks keep to the Mid Wilds and beyond, and are much stronger (2026-12-14): 88 health, 13 attack and a hammer blow; alone one costs more than a bear, and it comes with one light enemy at most
- [ ] Play a husk that holds a ruin by hand: is 125 health a fight worth coming back for, or a slog (10 turns by the lab)?
- [x] The Stair-warden in three phases, on a stage of its own (2026-12-16): the ward, the three seals, the last watch; 220 health; no phase can be skipped
- [ ] Play the Stair-warden by hand, on a computer and a phone: is the last watch read from its plate in its first turn? Its numbers come from the battle lab only
- [ ] The Stair-warden against a deck that has broken two seals (the lab's `sealed` deck wins every time, at almost no cost), and again with a fifth off for the third seal
- [ ] The keepers in the Blender pack (`tools/blender/build_models.py`): they are built in code for now (`render/figureModels.js`)
- [x] The countries' beasts and lords with mechanics of their own, packs, and a fuller land further out (2026-12-15)
- [x] Rebuild the Barrow King and Barrow-wight models and their sword poses for the map and battle (2026-12-18)
- [ ] Play each lord by hand: their numbers come from the battle lab only. Is the Barrow King too steep for a deck with neither spells nor big hits?
- [ ] The Wake's line-ups by country (`data/encounters.js LINEUPS` still go by distance tier)
- [x] (2026-12-16) The names and marks over two of a pack that stand one behind the other overlap (`render/battleArt.js WEDGE_SLOTS`)
- [ ] Teach the expedition bot the keeps and the stair (`tools/sim/policy.mjs`): the expedition sim never fights a keeper
- [ ] Play the walk to the pass and the fight by hand; its numbers come from the battle lab only
- [ ] Approve or revise the rest of the draft
- [ ] Break it into tasks

## Exploration and navigation (2026-12-16)
- [x] Give each of the seven countries a horizon.
- [x] Support inspection by hover or touch and hold. Put desktop shortcuts in the menu.
- [x] Show the whole realm and explored ground in the atlas. Track journeys and known sites without revealing hidden ground or spending a turn.
- [x] Restore the Pack portrait on Canvas and keep ceremony taps from opening a station.

## Music and polish (2026-12-16)
- [x] Seven orchestral pieces: ordinary fights, keepers and lords, the Stair-warden's three phases, its fall, and one for the road; a list of every track in the Menu; volumes of their own for music and sounds.
- [x] A pass over battles, the world's look, the map's controls and the screens between fights.
- [ ] Check music and the Stair-warden's sound effects together on phone speakers and headphones during a full playthrough.
- [ ] Try it on a real phone, and in Firefox and Safari: all checks were in headless Chrome.
- [ ] Six enemies on an upright phone are still crowded; the atlas is dense on the smallest phones; the save warning is cut short at 568 by 320.
- [ ] Outside a ruin's walls, lit earth still ends in hard hex edges; the flat 2D view keeps plain fog colours.

## Returning to the sanctuary and the music of the lands (2026-12-16)
- [x] Match the carvings to the painted standing stones. Show saved progress on the opening painting.
- [x] Improve the wanderer picker and the sanctuary stations, including upgrade previews, costs and targeted honing.
- [x] Build three permanent additions to the clearing and preview their rewards on the route home.
- [x] Give each land, the sanctuary and each late Wake band its own music. Keep the hunt theme and match playback loudness across the catalogue.
- [x] Build The Cairn as a playable 3D sanctuary with six stations, construction previews, permanent improvements, mobile controls and a painted fallback.
- [x] (2026-12-16) Reorchestrate all 22 pieces outside the title and the Hound pursuit. Give each country a distinct voice and carry the cello, plucked strings, deep drums, horns and choir through the Wake and battles.
- [x] (2026-12-16) Give the Cairn a view of the pass for each Wake band. Carry the wind through the trees, the gate banner, fire, mist and water, with weather sounds under the music.
- [x] (2026-12-17) Bring the weight of *Awakening of the Deep* to all 22 arrangements. Give the solo voice and cello room to lead into a full choir, brass and low drums. Preserve the title and pursuit.
- [x] (2026-12-17) Restore the opening bar of all five battle recordings in play and in the Menu. Check the joins, resumes and changes of Warden phase at full music volume.

## Small phone battles (2026-12-17)
- [x] Fan the cards along the bottom in portrait, keep the pouch and turn controls clear, and let a player hold a card to read it, tap to play or drag to a target. Check short screens, larger hands and a resize during battle.
- [x] Remove numbered icons from the hand, weapon, piles and previews. Keep costs and effects readable in text, including when discounts or play limits change mid-turn.

## Faster on phones (2026-12-17)
- [x] Draw less for the same picture: one draw a frame, only what is in sight, lights and water that show, quicker start-up; with tools that compare two builds pixel by pixel.
- [ ] Try it on real phones in Chrome and Firefox, and read the frame rate there.

## Mobile map (2026-12-17)
- [x] Fit the Wake, Home and turn count in one slim row on phones and tablets. Keep the full touch target, route costs, weather warnings and cave exit visible.

## Battle feedback (2026-12-17)
- [x] Explain Hushed on the first loud card only. Keep the effect and the badge through later turns and reloads.

## Map fog (2026-12-17)
- [x] Keep the edge of explored ground and 2D weather soft after a fight. Check panning on phones and tablets at minimum, normal and maximum zoom.

## Touch after combat (2026-12-17)
- [x] Stop a touch on Flee from also activating the map control under it. Keep the next tap available.

## Finding remains (2026-12-17)
- [x] Mark every recovery hex with a small light and arrow. Keep the marker in place through rotation and zoom, distinguish nearby graves on the recovery buttons and clear each marker when its pack is recovered.

## Earned power: epics, insight and the pouch (2026-12-18)
- [x] Short of the Deep Frontier an epic is a lord's, keeper's or champion's prize; no legendary there.
- [x] A guard proves a technique; the Insight stone masters it for insight by rarity; a road hone lasts the expedition.
- [x] Mastery under the Insight stone, with a line for what insight holds.
- [x] The pouch: refilled on a safe return, its better cards for insight, the belt lights the card that answers the turn, a dangerous fight says what the pouch holds.
- [ ] To watch in play: whether paying to master feels like a tax in the first two expeditions; whether health upgrades are starved (the bot's health stays at 32 through expedition 8); the mastery prices.
- [ ] Not built: a move for each lord that only a charged card cancels (lords can't be put to sleep; the belt's answers cover their heavy blows); counting tempers in the stone's line (they are not tracked).

## What stands against spells, and a word that reads the build (2026-12-18)
- [x] A Shrouded elite affix beyond the Inner Wilds (spells do half), a shrouded turn for the Mirelurk and Old Sallow, a Wisp that drinks light, and Cinderlings and the Kilnheart that can't be made to burn.
- [x] The threat word reads the build: spells, Burn, rarer and honed techniques, and the rules of gear and relics.
- [x] `npm run sim:power`: every fight's cost and the build as the expeditions go by.
- [ ] Not done, for the owner to choose: how early a build's strong pieces arrive (epic techniques and gear in the Inner and Mid Wilds), and an affix that caps what one turn can take from an enemy. A flat raise of mid and deep enemies was measured and left out: it falls on the weak deck.
- [ ] Not checked in a browser: the Shrouded badge and glyph, the shrouded turn's chip, "Won't burn" on a Cinderling.

## Ruin encounters (2026-12-18)
- [x] Replace the tower stair with the patrol map. Show the table in the room and in the illustration, and keep the map reveal, risks and costs.
- [x] Give each ruin encounter a place indoors. Match the furnishings, hint, illustration and choices in all 21 scenes, including the vault and barred cell.
- [x] Fix each room's encounter on entry, keep the heart in its hall, and show danger only where a fight can happen. Preserve current saves and the warden door's free return.

## Progression and the seven countries (2026-12-18)
Started from play: the wanderer is very strong early, the cave and ruin loop of loot and event grows tiresome, and there are seven lands still to cross. Research, measurements and compiled ideas are in `docs/PROGRESSION_IDEAS.md`. Nothing is built.
- [x] Measured: how often a scene has been seen before (two ruin scenes in three by expeditions 3 to 4), rooms against the scenes that can fill them, what each country's beast and lord cost three single-style decks, and techniques known and countries entered by expedition
- [x] A panel's top three ideas for one new thing on the map in each country, from a ballot of 90
- [ ] For the owner to choose: the trial country and which idea goes in; schools (each technique first met in one country); whether each lord should ask for a deck, as the keepers do; more ruin scenes or fewer rooms in the deep
- [ ] Not built: the seen-before readout in the expedition sim, and preferring a scene not yet met in this world (tested in a local copy only)
- [ ] None of it has been played by hand: every number is the bots', and the panel's judges were agents, not players

## Wildsongs in the Mid Wilds and Deep Frontier (2026-12-19)

- [x] Give all six countries beyond the Greenwood a distinct activity in the open, with a different second challenge and an invitation that can be followed through fog.
- [x] Teach six permanent powers, a second rank for each, a second voice for reaching the deep and a third for completing the set. Give answered places a lasting use as Wakestorm shelters.
- [x] Put the clues, controls and rewards on the map, in Songs and in the expedition records. Check both ranks, saves, the ordinary turn rules and touch controls across map views.
- [ ] Playtest how often people follow a call, return for the second verse and spend a voice to push farther. The automated runs check playability and saves. They cannot measure the surprise of a first encounter.

## Coming home by waystone (2026-12-20)
- [x] Show the stone opening after a successful hold and name the sanctuary before the report appears. Save the return immediately, allow a tap or key to skip and show a still with reduced motion.

## The threat word for a finished deck (2026-12-20)
- [x] Read the Stair-warden's last watch the way it is played, the block that Guard and the Skill add, and a card more drawn, so a wanderer who can beat the Warden no longer sees it as beyond them. Keep the lab's fit, and check against the wanderers who really reach it.
- [ ] Play it: whether "dangerous" and "beyond" on the stair match how the Warden feels by hand.

## Clarity when proving techniques (2026-12-20)
- [x] Distinguish an expedition copy from a proof and a rank-up. Show proven cards and their next step at the Insight stone. Prevent repeat proofs, including when resuming a reward.

## Safe returns and mastery copies (2026-12-20)
- [x] Let a safe return bring up to two different unmastered techniques on the next trip. Protect proofs on defeat and prevent recovery from doubling basic supplies.
- [x] Limit unmastered techniques to one copy. Choose one to three starting copies of each mastered technique at the Insight stone.
- [x] Offer one named insight reward for a proven technique carried into a guard reward. Keep the proof and the other reward choices available.

## Map performance and Firefox rendering (2026-12-20)
- [x] Reduce offscreen draws, shadow work, model copies and repeated water and fog calculations while retaining the existing graphics settings.
- [x] Check phone-sized touch and desktop views, fix animated figure shaders on Firefox and add an optional on-device frame meter.

## Flaring, Embers and Keeper Halls (2026-12-20)
- [x] Apply Rending and Searing after a damaging Flaring Attack, including when spending Glow clears Chill.
- [x] Count each death, loot drop and Embers burst once across area attacks, secondary strikes and splash.
- [x] Ignore late Cancel, Turn back and Pack events after a Keeper Hall closes and allow the next visit to proceed normally.

## Terrain bonuses and fight conditions (2026-12-20)
- [x] Match field notes and combat hints to the actual terrain and fight rules. Show when High ground and Ready for it have been used and distinguish extra plays from energy.
- [x] Test card limits, energy, cover, fight conditions, stacking and saved battles. Use the map's sight radius for enemy detection and the placement of new group leaders.

## A pass over the whole game (2026-12-24)
- [x] Review rules, saves, screens, the Drowned Reach, rendering, audio and the build. Fix the plain faults with tests; the [changelog](CHANGELOG.md) lists them.
- [x] Meet the sea with beaches in the Reach and put its painted kit on every screen.
- [x] Give the starting kit no salvage, change relics only at safe places, and point new wanderers to their first three quests.
- [x] Ask which game to keep when it is open in two tabs, say a failed save on every screen, and load the rest of a save when a voyage in it can't be read.
- [x] Keep the first-task card clear of the map's titles and the healing buttons on phones. Open without checking every picture again after the first visit.
- [x] Decide what late silver is for in the Reach: [restoring Lantern Isle](expansion1/ROADMAP.md#6-harbour-restoration). The building work is listed there.

## Rules for task execution
1. Read `GAME_DESIGN.md`, `TECHNICAL.md`, `AI_RULES.md` and `ROADMAP.md`. A task's scope is its line in this roadmap; there are no separate task files.
2. Work only on the selected task and its necessary dependencies. If a dependency is missing, stop and report it rather than building unrelated features.
3. Test the behavior, not only the code. Use existing tests and add focused tests where appropriate.
4. Update this roadmap, technical notes, and changelog when changes are completed.
5. Do not mark a task done until acceptance criteria are satisfied.
6. Keep the app runnable at each stopping point.
