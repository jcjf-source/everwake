# Everwake — Naval Combat Ideas (The Drowned Reach)

These are the early proposals from `expansion-1`. The [sailing duels](../../tools/browser/mockups/sea-duel/README.md) tried three ways to circle an opponent. The [private campaign](PLAYTEST.md#what-to-try-in-combat) now uses Four Bells. Players spend crew on cards that steer, fire and repair during a 3D pass. On land they still use the expedition deck and [weapon](../COMBAT_OVERHAUL.md).

See the [combat checklist](ROADMAP.md#2-combat-depth) for what is built and what remains open. The votes and recommendations below describe the original design exercise.

---

## 1. Design Constraints & Goals

- **Distinct from land combat:** Island encounters already use the Lantern Bar (cards + weapon + Glow). Naval combat should feel like captaining a vessel on a waking ocean rather than repeating land combat with a second HP bar.
- **Turn-based & deliberate:** No real-time pressure while idle; tap/click friendly on both desktop and 390×844 mobile browsers.
- **Readable & deterministic:** Fits Everwake's "show, then do" previews, per-turn save/reload, seeded randomness, and headless Node.js simulation bots (`tools/sim/`).
- **Ties into Drowned Reach systems:** 6 vessel classes (Makeshift Skiff → Ancient Ark), 10 Harbour components (Hull, Sails, Rudder, Harpoon, Cannons, Lantern, Cargo hold, Armour plating, Diving bell, Figurehead), both sea monsters (Kraken, Reefstalker, Stormcaller, Leviathan) and enemy vessels/boarders (Corsairs, Ghost Galleon, Drowned Admiral), weather/currents, and **The Wake**.

---

## 2. Games Researched

| Lineage | Reference Titles | Core Mechanics Studied |
|---|---|---|
| **Roguelike Space Sims** | *FTL: Faster Than Light*, *Cobalt Core*, *Breachway*, *Lonestar*, *Crying Suns*, *Starsector*, *Star Traders: Frontiers* | Reactor/pip allocation, subsystem targeting & damage control, 1D evasion/alignment tracks, hardware-as-deck, lane energy-clash math, Soft/Hard Flux & venting, 5-band range ladders, hex fleet positioning. |
| **Naval & Maritime Roguelikes** | *Abandon Ship*, *Sunless Sea*, *Nantucket*, *Seablip*, *Sail Forth* | Age-of-sail crew/station triage, flooding & fires, lantern firing arcs & dread, wind gauge & momentum, whaling/monster-hunting turns. |
| **Tactical / Tabletop / Hybrid** | *Into the Breach*, *Shogun Showdown*, *Wildfrost*, *Slice & Dice*, *Dicey Dungeons*, *Cosmoteer*, *Captain Sonar*, *Barotrauma*, *Battlestar Galactica Deadlock* | Exact telegraphing, tick-based initiative & interrupts, custom station dice, modular 2D ship-grid adjacency, dual-layer surface/abyss sonar, WEGO simultaneous impulse plotting. |

---

## 3. Multi-Agent Evaluation & Voting Results

Sixteen distinct naval combat concepts were evaluated independently by a **5-agent design panel**, each casting a Borda-count ranked Top 10 ballot (Rank 1 = 10 pts down to Rank 10 = 1 pt; 50 pts max per concept):

- **Sys** — Systems & Combat Designer (mechanical depth, component synergy, boss variety)
- **UX** — UX & Mobile Tactician (390px readability, tap ergonomics, "show, then do" previews)
- **Atm** — Atmosphere, Theme & World Designer (nautical dread, monsters + ghost ships, The Wake)
- **Sim** — Roguelike Space-Sim Veteran (50-run replayability, risk/reward, emergent stories)
- **Eng** — Engineering & Scope Pragmatist (plain JS/Canvas 2D, deterministic saves, `tools/sim/`, incremental shippability)

### Full Standings (Top 10 Highlighted)

| Rank | Concept | Score | Ballots | Sys | UX | Atm | Sim | Eng |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| **1** | **Cobalt-Track Broadside & Evasion** | **38** | 4/5 | 10 | 10 | — | 9 | 9 |
| **2** | **Turn-Based Station & Damage Control (FTL Pips)** | **32** | 5/5 | 4 | 1 | 9 | 10 | 8 |
| **3** | **Sea-Swell Timeline & Interrupt Queue** | **25** | 4/5 | 8 | 8 | — | 3 | 6 |
| **4** | **Lonestar Energy-Clash Lanes** | **24** | 4/5 | 6 | 9 | — | 6 | 3 |
| **5** | **Compass-Dial Facing & Lantern Arc** | **23** | 3/5 | 9 | — | 10 | 4 | — |
| **6** | **Range-Band & Wind-Gauge Duel** | **21** | 5/5 | 3 | 5 | 4 | 2 | 7 |
| **7** | **Sail-Strain / Flux Push-Your-Luck** | **19** | 5/5 | 2 | 3 | 3 | 7 | 4 |
| **8** | **Quiet vs. Loud Wake-Tied Ordnance** *(tie)* | **17** | 4/5 | 1 | 4 | 7 | — | 5 |
| **9** | **Crew & Station Dice Pool** *(tie)* | **17** | 4/5 | 5 | 6 | — | 5 | 1 |
| **10** | **Ship-as-Deck & Helm Bar** *(tie)* | **17** | 2/5 | — | 7 | — | — | 10 |
| 11 | Modular Ship-Grid & Flood Control | 15 | 2/5 | 7 | — | — | 8 | — |
| 12 | Dual-Layer Surface & Abyss | 9 | 2/5 | — | — | 8 | 1 | — |
| 13 | Two-Act Naval Softening → Boarding Climax | 8 | 2/5 | — | — | 6 | — | 2 |
| 14 | On-Map Hex Naval Skirmish | 5 | 1/5 | — | — | 5 | — | — |
| 15 | Harpoon Tether & Tension Tug-of-War | 4 | 2/5 | — | 2 | 2 | — | — |
| 16 | WEGO Simultaneous Plot & Resolve | 1 | 1/5 | — | — | 1 | — | — |

---

## 4. Top 10 Voted Naval Combat Ideas

### 1. Cobalt-Track Broadside & Evasion — **38 pts**
- **Inspirations:** *Cobalt Core*, *Starsector*
- **Core Loop:** Combat takes place on a 5–7 tile horizontal sea-lane. Your ship spans 2–4 contiguous tiles (Bow, Midships, Stern), each mapped to an installed component (Harpoon, Broadside, Armour Plating, Rudder, Cargo Hold). Enemies telegraph exact column attacks (tentacle slams, cannon arcs, whirlpools). Each turn you shift left/right or turn to dodge red columns, absorb unavoidable blows on an armoured tile, and align weapon tiles with enemy weak spots.
- **Strengths:** Ultra-clean "show, then do" previews; huge 55–75px tap targets on 390px phones; tiny deterministic state (`{ pos, length, facing, slots[], telegraphs[] }`) for `tools/sim/`; makes vessel classes physically distinct (nimble 2-tile Skiff vs. 4-tile Galleon/Ark).
- **Caveat:** Needs strong nautical presentation (waves, rigging, Wake tension) so it doesn't feel arcade or sci-fi.

### 2. Turn-Based Station & Damage Control (FTL Pips) — **32 pts** *(Unanimous 5/5)*
- **Inspirations:** *FTL: Faster Than Light*, *Abandon Ship*
- **Core Loop:** Zero cards. Each turn you allocate a finite pool of **Crew / Wind Pips** (4–6) across ship stations (Helm, Sails, Harpoon, Cannons, Bilge Pump, Lantern). Enemies damage specific stations—causing Flooding, Fire, Tangled Rudder, or Cracked Mast—while you target enemy anatomy (Maw, Tentacles, Sails, Hull).
- **Strengths:** Sharpest contrast to land card combat; rich emergent triage (*"bilge is flooding and mast is cracked"*); pure integer state that scales cleanly from 3 stations (First Playable) to 10 Harbour components.
- **Caveat:** Stacking 6+ player stations alongside multi-part enemy anatomy needs careful mobile grouping on 390×844 screens.

### 3. Sea-Swell Timeline & Interrupt Queue — **25 pts**
- **Inspirations:** *Shogun Showdown*, *Wildfrost*
- **Core Loop:** A visible 1–6 tick **Swell Timeline** runs across the top of the battle. Every ship station and enemy intent has a cast speed (Harpoon = 1 tick, Rudder = 2, Broadside = 4, Kraken Slam = 5). Actions resolve in timeline order; Chain Shot, Ramming, or Wave-Knockback slides enemy icons *back* on the timeline to interrupt charges or desync multi-enemy volleys.
- **Strengths:** 100% deterministic and compact on mobile; hovering Chain Shot visibly shifts an enemy icon from Tick 3 to Tick 5 before confirming; makes multi-part bosses rich timing puzzles.
- **Caveat:** Can feel slightly abstract without strong visual/audio nautical framing.

### 4. Lonestar Energy-Clash Lanes — **24 pts**
- **Inspirations:** *Lonestar*, *Dicey Dungeons*
- **Core Loop:** Each turn the ocean deals a pool of typed/numbered **Wind & Tide Tokens** (Gust, Swell, Ember, Calm). You slot them into your ship's components across 3 vertical lanes (Bow, Midships, Stern). Winning a lane's power clash sends a shockwave of damage/effects through; losing lets the monster's attack land.
- **Strengths:** Three wide ~120px columns fit portrait mobile screens naturally; bold `9 vs 7` arithmetic previews; huge component/figurehead build-crafting ceiling totally separate from land deckbuilding.
- **Caveat:** Less atmospheric dread than spatial/damage-control models, and token-to-slot combinatorics add solver work for `tools/sim/`.

### 5. Compass-Dial Facing & Lantern Arc — **23 pts**
- **Inspirations:** *Sunless Sea*, *Starsector*
- **Core Loop:** A top-down radial compass rose centered on your ship. Enemies orbit in 4–6 sectors (Fore, Port, Starboard, Aft) at Close or Far range. Spend Rudder to rotate your hull—presenting armoured flanks to incoming hits, swinging Broadsides or Bow Harpoons onto targets, and sweeping your **Lantern Beam** into dark sectors to expose submerged/fog-hidden intents (at the cost of raising Wake).
- **Strengths:** Peak Everwake nautical aesthetic (compass rose + Lantern); unifies Rudder, directional Armour, weapon arcs, and Wake/information warfare for both encircling Krakens and raking Ghost Galleons.
- **Caveat:** Radial hit targets are tighter on 390px phones, and hidden fog intents complicate pure deterministic previews.

### 6. Range-Band & Wind-Gauge Duel — **21 pts** *(Unanimous 5/5)*
- **Inspirations:** *Star Traders: Frontiers*, *Wooden Ships & Iron Men*
- **Core Loop:** A 5-band distance track: **1: Grapple/Board ↔ 2: Ram & Harpoon ↔ 3: Broadside ↔ 4: Chase Guns / Lantern ↔ 5: Horizon / Escape**. Each turn you contest the **Wind Gauge** (momentum/initiative) to close or open distance. Weapons only fire in their optimal bands; Band 1 enables boarding and Band 5 enables clean escape.
- **Strengths:** Minimalist `{ band, wind }` state, effortless portrait mobile layout, trivial bot evaluation, and naturally unifies weather, weapon ranges, boarding, and fleeing.
- **Caveat:** Needs rich per-component abilities or damage control so the 5-band ladder stays deep across 6 regions.

### 7. Sail-Strain / Flux Push-Your-Luck — **19 pts** *(Unanimous 5/5)*
- **Inspirations:** *Starsector* (Soft/Hard Flux)
- **Core Loop:** Aggressive ship actions (over-canvasing, heavy broadsides, bracing huge waves, arcane cannons) build **Hull Strain / Listing** (0–100%). High Strain amplifies firepower and evasion, but hitting 100% triggers **Capsizing** (heavy hull damage + lost turn). Choosing **Heave-To / Steady** vents all Strain safely, leaving you immobile and unshielded for one turn.
- **Strengths:** Thrilling turn-by-turn push-your-luck tension; trivial scalar state; maps directly to the `Capsizing` status already in [DROWNED_REACH.md](DROWNED_REACH.md).
- **Caveat:** Best used as a **resource axis** layered onto a core combat board rather than as a standalone system.

### 8. Quiet vs. Loud Wake-Tied Ordnance — **17 pts** *(tie)*
- **Inspirations:** Everwake's *Wake* system, *Sunless Sea*
- **Core Loop:** Every naval action has a **Quiet** option (Harpoon, Ram, Drift, Lantern Ward — 0 Wake, modest output) and a **Loud** option (Blackpowder Broadside, Depth Charge, Storm Bell — huge output, spikes Ocean Wake and risks drawing deeper horrors). *(Expanded in Section 7 below.)*
- **Strengths:** Deeply bespoke to Everwake; turns every battle turn into a macro expedition gamble with near-zero extra UI complexity.
- **Caveat:** Functions as a **macro cost/risk layer** that elevates any underlying tactical combat frame.

### 9. Crew & Station Dice Pool — **17 pts** *(tie)*
- **Inspirations:** *Slice & Dice*, *Dicey Dungeons*
- **Core Loop:** Each installed ship component/station adds a custom 6-sided **Station Die** (Gunner, Helmsman, Harpooner, Bosun, Lookout). Each turn you roll 3–5 dice (with 1–2 rerolls) and assign faces to enemy intents, repairs, or manoeuvres. Harbour upgrades reforge individual die faces.
- **Strengths:** Ultra-tactile, fast, mobile thumb-zone friendly, zero card-hand clutter, and great Harbour progression.
- **Caveat:** Reroll RNG introduces stochastic EV into `tools/sim/` and softens pure deterministic previews; tone feels lighter than Everwake's brooding dread.

### 10. Ship-as-Deck & Helm Bar — **17 pts** *(tie)*
- **Inspirations:** *Breachway*, Everwake's *Lantern Bar*
- **Core Loop:** Your ship has its own lean 8–12 card deck built *exclusively* from installed ship components (no land deck bloat), paired with a **Helm Bar**: *Trim Sails*, *Brace Hull*, and a *Vessel Signature Skill* fueled by Momentum/Wind instead of Glow.
- **Strengths:** Maximum reuse of `src/systems/battle.js`, `battleHand.js`, exact `preview(action)`, and `tools/sim/battleBots.mjs`—fastest path to First Playable.
- **Caveat:** Feels closest to land combat, losing some of the "captaining a ship" contrast.

---

## 5. Honourable Mentions (#11–#16)

- **#11 Modular Ship-Grid & Flood Control (15 pts)** — *Cosmoteer* / *Backpack Battles* 2D ship layout grid (3×5) with adjacency synergies (e.g., Powder next to Cannons = +damage, but chain-explodes if breached). Huge Harbour build-crafting appeal, but heavy 2D editor scope for mobile.
- **#12 Dual-Layer Surface & Abyss (9 pts)** — *Captain Sonar* / *Barotrauma* 2-layer cross-section (Surface vs. The Deep) with sounding pings and depth charges. Great thalassophobic horror for sea monsters, narrower for surface Corsairs/Ghost Galleons.
- **#13 Two-Act Naval Softening → Boarding Climax (8 pts)** — 2–4 turn naval approach/broadside phase that optionally transitions straight into existing land combat on deck (carrying over ship-inflicted debuffs) for superior salvage.
- **#14 On-Map Hex Naval Skirmish (5 pts)** — Fights directly on the 3D ocean hex map using reefs, whirlpools, and currents as live cover. Seamless with sailing, but couples combat tightly to world rendering and breaks standalone `tools/sim/battles.mjs`.
- **#15 Harpoon Tether & Tension Tug-of-War (4 pts)** — *Nantucket* / *Moby-Dick* physical tether line with Slack → Taut → Straining → Snap/Capsize gauge. Iconic for leviathans, awkward against ships.
- **#16 WEGO Simultaneous Plot & Resolve (1 pt)** — *BSG Deadlock*-style 2–3 impulse plotting and simultaneous execution. Strong naval geometry, high UI and bot-branching complexity.

---

## 6. Panel-Recommended Killer Hybrids

Because several top-ranked ideas are **core spatial/turn boards** (#1, #2, #5, #6) while others are **resource or macro risk layers** (#7, #8), the panel independently converged on four standout hybrids:

1. **Cobalt-Track (#1) + FTL Station & Damage Control (#2)** *(Space-Sim Veteran)*  
   Your 2–4 tiles on the 1D wave-lane *are* your physical ship stations (Bow Harpoon, Midships Broadside/Bilge, Stern Helm/Sails). Allocate Crew/Wind Pips to shift, fire, or pump water—deciding which station absorbs an unavoidable Kraken slam.
2. **Cobalt-Track (#1) + Quiet vs. Loud Wake Ordnance (#8)** *(UX & Mobile)*  
   Zero extra UI clutter on 390px screens: slide your ship along the 1D lane to dodge telegraphs, then weigh Quiet harpoons/rams against Loud broadsides/depth charges.
3. **Compass-Dial Lantern Arc (#5) + Quiet vs. Loud Wake Ordnance (#8)** *(Atmosphere & World)*  
   Both *light* (sweeping the Lantern Beam into fog sectors) and *sound* (firing cannons) stir The Wake, turning every sea fight into gothic survival tactics.
4. **Cobalt-Track (#1) + Modular Ship-Grid (#11)** *(Systems Designer)*  
   Each column of your Harbour-customized ship grid maps directly to one tile on the 1D wave-lane, uniting deep ship-building with a crisp mobile spatial loop.
5. **Cobalt-Track (#1) + Ship-as-Deck & Helm Bar (#10)** *(Engineering Pragmatist)*  
   Reuse the existing pure-state card/bar engine and bot harness while adding one lightweight 1D wave-lane primitive so positioning and vessel length transform naval turns with minimal rewrite.

---

## 7. Deep Dive: Quiet vs. Loud Actions & Mid-Combat Leviathan Intrusion

A key refinement from design discussion: **Loud naval actions should add an *unknown, variable* amount of Wake—and stir the ocean *during* combat, not just after.**

This aligns directly with Everwake's core rule in [GAME_DESIGN.md](../GAME_DESIGN.md) (*"The Wake is told in words, never as a number"*): players should never be able to safely math out an exact 99.9 Wake threshold.

### Qualitative Noise Profiles (Instead of Exact `+Wake` Numbers)
Actions display a **sound profile** rather than a deterministic integer:

| Sound Profile | Examples | Wake Impact |
|---|---|---|
| **Silent** | Oars, trimming sails, harpoon thrusts, boarding, patching leaks, bracing | **None** (0 Wake) |
| **Low** | Dropping anchor, ramming, sweeping the Lantern beam | **Slight, tight variance** |
| **Loud** | Chain shot, swivel guns, depth charges | **Moderate, unpredictable variance** |
| **Thunderous** | Full blackpowder broadside, arcane storm bell | **Heavy, wide variance** |

- Rolls use the seeded RNG so saves remain reproducible, while hiding the exact delta from the player.
- **Regional / depth acoustics:** Firing cannons in the *Shattered Coast* shallows carries less far than firing over the *Black Abyss* or during a *Blood Tide*.

### Mid-Combat Escalation & "The Shadow Below"
Rather than waiting until the fight ends to apply noise (as Zone 1 spells do), loud ordnance stirs the sea **live during the battle**, communicated through escalating sensory tells rather than a meter:

1. **Calm** — Normal swells.
2. **Stirred** — *"A low groan carries through the keel."*
3. **Close** — *"The water darkens beneath the hull. Even the enemy hesitates."* (Final warning to go silent or disengage.)
4. **Breached** — **The Leviathan intrudes mid-combat.**

When the Leviathan intrudes during another fight, it can **ruin the engagement in dramatic, emergent ways**: scattering or swallowing the smaller enemy, slamming a tentacle across the battlefield, and forcing an immediate fight-or-flight crisis. Choosing whether to fire a thunderous broadside to finish off a wounded Ghost Galleon when the sea is already restless becomes a genuine push-your-luck gamble.

### Build & Vessel Synergy
This naturally creates two distinct naval playstyles at the Harbour:
- **Quiet Hunter** *(Hunter's Cutter + Harpoon + Rudder + Boarding)* — Stalks deep waters and kills monsters silently without ever rolling the abyssal noise die, trading raw burst damage for stealth and positioning.
- **Loud Brawler** *(Ironclad Galleon + Cannons + Armour)* — Ends fights in two thunderous volleys and accepts the risk of waking something worse, or invests in dampening **Figureheads / Rituals** to muffle the echo.
