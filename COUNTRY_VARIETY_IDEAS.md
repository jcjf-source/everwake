# Everwake — Swarmed Ideas for Country Gameplay Variety

This document consolidates five specialist design reviews (Systems & Rules, Progression & Economy, Expedition Loops, Combat & Loot, and Principal Game Director / Anti-Bloat Critic) focused on eliminating the monotony across Everwake’s seven countries:

1. **The Greenwood** (inner — wolves, Greymane; blood / bleed)
2. **The Emberwood** (mid — endless autumn, rustantlers, The Red Hart; telegraph charge / block break)
3. **The Drownmoor** (mid — black water & moss, mirelurks, Old Sallow; hold / grip / shroud)
4. **The Barrow Downs** (mid — heather & mounds, wights, The Barrow King; drain / unrested revive)
5. **The Ashen Waste** (deep — warm ash & dead fire, cinderlings, The Kilnheart; stoke / heat / burst / fireborn)
6. **The Pale Reach** (deep — snow & one set of tracks, rime-wolves, Old Winter; chill / hand-size / Glow burn-off)
7. **The Gloamwood** (deep — bioluminescent caps, gloamcaps, The Pale Moth; spores / Guard brush-off / Glow punish)

Everything below is grounded in the current codebase and preserves Everwake’s core pillars: quiet/melancholic tone, turn-based deliberation, hex-grid navigation, mobile-first tap ergonomics, and *"what a choice does is shown before it is read."*

---

## 1. Why All 7 Countries Feel Identical Today (Codebase Diagnosis)

Today, a country in `src/data/countries.js` is roughly **90% visual/audio skin + 1 unique beast + 1 one-time lord + ~6 prose scenes**. Nearly every mechanical, economic, and navigational system ignores `world.countryAt()` and keys solely on the three distance tiers (`inner`, `mid`, `deep`).

### The 5 Structural Sameness Bugs

1. **Zero economic or build-targeting reason to choose Country A over Country B:**
   - `REWARD_POOLS` / `drawPick` (`src/data/rewards.js`, `src/systems/rewards.js`) and `GEAR_LOOT` / `rollGear` (`src/data/gearLoot.js`) roll purely by `tier` (`inner`, `mid`, `deep`).
   - `drawDeckPick`, `discoverable`, `learnableTechniques`, and `teachTechnique` (`src/systems/deck.js`) ignore `country`. Worse, `buildLean` pulls post-fight picks toward tags already in your mastered starter deck—so crossing a border actively reinforces your Greenwood deck instead of evolving it.
   - All 6 Insight Stone upgrades (`src/data/upgrades.js`), 11 Workshop projects (`src/data/research.js`), and the linear Company Ledger (`src/data/ledger.js`, `40 → 1270` lifetime insight) are country-blind. You can grind Greenwood insight to unlock Deep Frontier relics and blueprints.
   - The 7 Lord Trophies (`src/data/trophies.js`) mostly dump flat numbers into `NO_EFFECTS` / `playerStats` (`+6 HP`, `+1 atk/def/focus`, `+1 pouch`, `+1 stealth`, `20 stride`) and apply a uniform `CALM = 25%` step-Wake discount (`src/systems/lords.js`).

2. **Identical macro-geography, site ratios, and anomaly ecology:**
   - `src/world/poiPlacement.js` uses uniform `CELL = 7`, `CELL_CHANCE = 0.85`, `TYPE_WEIGHT` (`ruins: 1`, `camp: 1`, `chest: 0.8`, `shrine: 0.88`, `cave: 1.6`), `LOOKOUTS.each = 2`, `HOLD.perTier`, and `GATED.perTier`. `dress` in `src/data/countries.js` only swaps walkable terrain, never opening or closing routes, and `src/world/resourceNodes.js` uses a flat `NODE_DENSITY = 0.035`.
   - `src/world/anomalyPlacement.js` (`pickKind`) weights Drift / Stillwater / Hollow Light / Mirefog strictly by `tier`. Countries do not own their thematic anomalies or research samples (`mirefogSample`, `hollowLightSample`, etc.).

3. **Identical expedition clock, weather, camp, and waystone rules:**
   - `src/systems/wake.js` (`stepWake`, `chargeOf`, `settleWake`, `hurtRate`), `src/systems/wakestorm.js`, `src/systems/camp.js`, and `src/systems/waystones.js` run identical math everywhere (aside from the flat `-25%` `calmOf` after a lord dies).
   - `src/systems/weather.js` (`weatherAt(seed, turn)`) is strictly global—the same sky covers the volcanic ash desert, frozen tundra, and sunken bog simultaneously.

4. **Generic Wake spawns, Waystone holds, and site-event dilution:**
   - `LINEUPS` (`src/data/encounters.js`) and `HOLD.foes` (`src/data/expeditionTuning.js`) are purely tier-based and **never spawn `country.beast`**.
   - Even with `COUNTRY_WEIGHT = 4` in `src/systems/events.js`, each country only has ~2 site scenes (many marked `unique: true`, so seen once per save). After 1–2 visits, >90% of ruins, camps, chests, shrines, and caves roll from the exact same generic tier pools.

5. **Nothing forces a strategic shift at a border:**
   - `terrainBattleRules` / `fightTermsOf` (`src/systems/battleFlow.js`) read tile `terrain` and `SITE_TERMS`, never `country`.
   - Only 40–45% of guards (`holds: 0.4–0.45`) and a slice of roamers are the country’s signature beast. Everything else is the same loop: walk → tap sites → spend 2 cards + Attack/Guard → bank at waystone → buy the same 6 upgrades and 8 Mastery slots.

---

## 2. A. Progression, Upgrades & Meta-Economy

### A1. Rule-Bending Lord Trophies ("The Seven Mantles") & True Calming
**Files:** `src/data/trophies.js`, `src/systems/lords.js`, `src/systems/battleFlow.js`, `src/data/relics.js` (`BATTLE_RULE_DEFAULTS`)

Strip flat stats (`+1 atk`, `+6 HP`, etc.) out of Lord Trophies—or pair them with a catch-free **permanent rule change**—so *which Lord you hunt first* becomes a strategic build decision rather than a flat power checklist.

| Country | Trophy | Rule-Bending Effect | Cross-Country Payoff / Tactical Role |
|---|---|---|---|
| **The Greenwood** | Greymane’s Pelt | *Pack-Sense:* Your first strike against a Bleeding or Exposed foe is Quick (doesn’t count toward the 2-card limit), and pursuing beasts drop chase 2 hexes sooner (retains +1 stealth). | Rewards tempo early; helps kite Deep Frontier packs. |
| **The Emberwood** | The Burning Tine | *Stag’s Rebuke:* Whenever your Block/Ward fully absorbs an enemy attack, rebound 4 damage and apply Exposed 1 (alt: +1 Glow on full block). | Punishes Barrow-wight counters & Rime-wolf bites; empowers Guard decks. |
| **The Drownmoor** | Sallow’s Heartwood | *Deep Roots:* Immune to Drift displacement and Hold (`grip`) longer than 1 turn; Guard clears 2 stacks of *any* debuff (Bleed, Chill, Spores), not just Spores. | Huge counter into Pale Reach & Gloamwood. |
| **The Barrow Downs** | The King’s Ring | *Crowned Resolve:* Once per battle, lethal damage leaves you at 1 HP with Ward 10 and clears debuffs—mirroring `Unrested`. *(Alt: felling a foe with 4+ overkill settles Wake −2.)* | Safety net vs. Kilnheart burst / Heartfall escapes, or ties combat to the Wake clock. |
| **The Ashen Waste** | The Last Coal | *Live Ember:* Spending Glow (Skills or Kindled cards) also applies Burn 3 and purges all Chill on you. *(Alt: first Kindled card each fight costs 0 Glow.)* | Directly cracks Old Winter’s Chill and Barrow Downs’ `Unrested` dead. |
| **The Pale Reach** | Winter’s Claw | *Rime-Edge:* Your first Block or Ward gained each turn persists as Ward (up to 4), and weather never reduces sight or sighting range. *(Alt: Camp costs 0 Wake.)* | Mitigates Kilnheart spikes and Pale Moth’s Glow-punish; stabilizes storms/fog. |
| **The Gloamwood** | A Pale Wing | *Hushed Light:* Spells add 0 Wake (`loud` ignored; lighter option: `spellHush: 1`), and once per fight you may dim Glow (spend all Glow → draw 1 & gain 4 Ward per Glow). | Neutralizes Pale Moth’s anti-Glow blast and enables silent high-Wake spell runs. |

**Explicit Cross-Country Counter-Triangles:**
- **Mid Triangle:** *Emberwood* (Burn/Stagger) cracks **Barrow Downs** (`Unrested`) → *Barrow Downs* (Ward/Sunder/Relic-Brazier) cracks **Drownmoor** (`sink`/`shroud`/drain) → *Drownmoor* (Heartwood/cleansing/Ward) cracks **Emberwood** (`breaks: 14–16` charges without bleeding out).
- **Deep Loop:** *Ashen Waste* (Glow/Burn) cracks **Pale Reach** (burns off Chill) → *Pale Reach* (persistent Ward / technique preservation) cracks **Gloamwood** (wins without hoarding Glow) → *Gloamwood* (silent spells / Focus burst) cracks **Ashen Waste** (`balk: 18` checks & `Fireborn` Burn-immunity).

**Architecture note:** `game.progress.trophies` already persists as lord IDs and activates immediately on victory—zero new save keys required.

---

### A2. Country Charters — Splitting the Linear Ledger
**Files:** `src/data/ledger.js`, `src/systems/ledger.js`

Replace the monotonous global `LEDGER_STEPS` bar (`40 → 1270`, grindable entirely in the Greenwood) with a slim core Ledger (backgrounds & starting stores) plus **7 Country Charters**—three compact mastery milestones per country (`progress.charters[countryId]`):

- **Rank I — Surveyed** *(enter country + clear 2 sites or attune its Waystone)* → Unlocks that country’s **signature Relics** and **Charged Card Blueprint** into the pool.
- **Rank II — Mapped** *(defeat 3 regional beasts or read 2 local lore/shrines)* → Unlocks a **permanent Country-Local Mastery** inside that country + 1 country technique added to `progress.techniques`.
- **Rank III — Calmed** *(slay the country’s Lord)* → Upgrades flat `CALM = 25%` into a **country-specific pacification state**.

| Country | Rank I (Relics / Blueprint) | Rank II (Local Mastery) | Rank III (Calmed State) |
|---|---|---|---|
| **Greenwood** | `Hollow Coin` / `Bandage` | Wolves/boars detect 1 hex closer here | Sites yield +1 food/herbs; first 4 steps off sanctuary ward cost 0 Wake |
| **Emberwood** | `Ember Tooth` / `Whirlwind` | Dense autumn forest costs 1 less move/Wake | Setting out from an Emberwood waystone grants +2 Block in your first fight |
| **Drownmoor** | `Weeping Stone` / `Mire-Salve` | Hidden Mirelurks reveal exact hexes at normal sight | Mirefog fields shrink and never grow at Surging Wake |
| **Barrow Downs** | `Standing Stone`, `Whetted Shard` / `Ward Stone` | Barrow doors reveal 1 wrong watchword automatically | Waystone Holds here have 1 fewer wave |
| **Ashen Waste** | `Coal Heart`, `Cinder Glass` / `Fire Flask` | Free stone-probing on rocky ash | Rocky ground yields +1 stone on first pass and halves Wake |
| **Pale Reach** | `Iron Seed`, `Still Hourglass` / `Sleep Dust` | Snow/storms never cut site sighting range here | Securing insight at a Pale Reach waystone banks 100% |
| **Gloamwood** | `Glass Moth`, `Hush Bell`, `Crow Feather` / `Thunderstone` | Anomaly fields show exact borders | Lifting a Heart here grants +1 extra lead turn before rings wake |

---

### A3. Geographic Deckbuilding & Targeted Loot Tables
**Files:** `src/data/gearLoot.js`, `src/data/gearAffixes.js`, `src/data/rewards.js`, `src/systems/deck.js`

Give players concrete build-driven reasons to route into a specific country rather than treating all Mid or all Deep countries as interchangeable.

#### 1. Lightweight Weight Bias (Zero New Items Needed)
Add a `lootBias` block to `COUNTRIES` and apply a `2.5–3×` weight multiplier in `sampleByRarity` (`deck.js`), `rollGear` (`gearLoot.js`), and `drawPick` (`rewards.js`). Surface it on the Map panel as a crisp 1-line brief once scouted (e.g., *"Rich in: Bleed · Herbs · Mirefog"*).
- **Emberwood:** `guard` / `followUp` techniques (`bulwark`, `entrench`, `plantFeet`, `shieldBash`, `guardBreak`, `overhead`), `bracing`/`heavy` riders, wood/food.
- **Drownmoor:** `bleed` / `control` / retain (`slip`, `bideTime`, `bindWounds`, `firstVerse`, `siphon`, `resound`), `rending`/`prying` riders, herbs, `herbalSurge`/`smokeBomb`.
- **Barrow Downs:** `expose` / execute / burst (`rupture`, `unravel`, `hollowLight`, `pinDown`, `finisher`), `reaching`/`reckoning` gear, higher reliquary weight.
- **Ashen Waste:** `burn` / pain / burst (`kindle`, `flare`, `searingBrand`, `wildfire`, `grit`, `bloodFrenzy`), `searing`/`embers` riders, `fireFlask`/`thunderstone`, stone.
- **Pale Reach:** `flurry` / draw / energy (`foresee`, `readTheBeast`, `catchBreath`, `surge`, `flurry`), `trimmed`/`bright` riders (Glow to burn off Chill), `wardStone`/`keenOil`.
- **Gloamwood:** `spell` / `kindled` / quiet (`kindledRend`, `kindledBulwark`, `kindledCinder`, `hush`, `cairn`, `lowGuard`), `hallowed`/`echoing` gear, `lampOil`/`sleepDust`.

#### 2. Country-Exclusive Gear Rider / Link & Base (Optional Deeper Layer)
| Country | Exclusive Rider / Link | Exclusive Non-Legendary Base |
|---|---|---|
| **Greenwood** | *Bloodied* (link, weapon/charm): after Attack, if target is Bleeding, gain 1 Glow. | **Briar Spear** (weapon; `bleedPlus: 1`, Reach attack, Bleed skill) |
| **Emberwood** | *Iron-shod* (rider, armor/offhand): Guard grants Thorns 4 this turn. | **Antler Buckler** (offhand; `guardPlus: 2`, `thorns: 2`, `riposte` + `bash`) |
| **Drownmoor** | *Sunken* (link, armor/offhand): after Guard, Keep 1 extra card this turn. | **Willow-root Staff** (weapon; `spellHush: 1`, spell Skill `siphon`) |
| **Barrow Downs** | *Grave-forged* (rider, weapon): Attack deals +3 to foes under half HP (clears `Unrested`). | **Barrow Greatsword** (weapon; high atk, `exposePlus: 2`, heavy-cleave Skill) |
| **Ashen Waste** | *Kindling* (link, weapon/offhand): after Skill, next card doesn’t count toward 2-card cap. | **Slag-iron Hammer** (weapon; `burnPlus: 2`, `attackBurn: 2`, Burn-burst Skill) |
| **Pale Reach** | *Frost-bitten* (rider, weapon/charm): spending Glow draws 1 card (once/turn). | **Rime-glass Lantern** (offhand; `glowStart: 1`, `steadyBreath`, Glow spend → +2 Block) |
| **Gloamwood** | *Gutter-wick* (link, charm/offhand): while holding 0 Glow, strikes and spells deal +3. | **Moth-silk Cloak** (armor; `startWard: 4`, `guardGlow: 1`, `slip` + `hush`) |

#### 3. "Country-Tempered" Technique Drops
Packs, Elites, and Lairs can drop a technique pre-marked with a 1-word regional badge (stored like `plus`):
- **Greenwood (*Blooded*):** strikes also apply Bleed 2.
- **Emberwood (*Ironbound*):** also grants +3 Block.
- **Drownmoor (*Mire-kept*):** gains `Retain` (doesn’t consume your Keep slot).
- **Barrow Downs (*Grave-honed*):** +4 damage vs. foes below half HP (bypasses `Unrested`).
- **Ashen Waste (*Cinder-struck*):** gains a `Kindled (1 Glow)` rider (expanding Kindled beyond 3 cards).
- **Pale Reach (*Rime-quick*):** first play each fight is `Quick` (ignores 2-card limit).
- **Gloamwood (*Hushed*):** `loud` −1 (min 0) and grants +1 Glow.

---

### A4. Zero-Bloat Country Spoils & Deterministic Forge Infusions
**Files:** `src/data/items.js`, `src/systems/sanctuaryPrep.js` *(see Trade-Off Note in Section 7)*

Keep `wood`, `stone`, `herbs`, and `food` universal—do not dilute ground gathering. Optionally introduce **7 Country Spoils** (exactly 1 per country, dropped only by regional beasts and held/gated sites, ideally auto-banked into a compact Forge ledger on return so they never eat pack slots) to turn Armoury `temper` from RNG into **deterministic Country Infusions** plus one belt card:

1. **Greenwood — *Grey Sinew*:** Infusion `attackEdge`/`firstQuick` | Card: *Snare-Wire* (Stagger + Bleed, 0 Wake).
2. **Emberwood — *Heart-Amber*:** Infusion `guardFree`/`attackStagger` | Card: *Pitch-Flask* (Burn + Exposed, loud).
3. **Drownmoor — *Sallow-Sap*:** Infusion `guardWard`/`skillBrace` | Card: *Mire-Salve* (Mend + clear Spores/Chill + Ward 4).
4. **Barrow Downs — *Grave-Bronze*:** Infusion `attackReach`/`attackExpose` | Card: *Grave-Bell* (Lull/Sunder + stops `Unrested`).
5. **Ashen Waste — *Live Slag*:** Infusion `attackBurn`/`glowStart` | Card: *Cinder-Charge* (Burst Burn + Splash).
6. **Pale Reach — *Rime-Glass*:** Infusion `steadyGlow`/`blockPlus` | Card: *Frost-Shard* (Ward 8 + Draw 1, Retain).
7. **Gloamwood — *Lantern-Spore*:** Infusion `spellAttack`/`secondGlow` | Card: *Moth-Dust* (Focus +2 & next spell silent / ignores `shroud`).

---

### A5. The Seven Alcoves (Sanctuary Departure Rites) *or* Country-Born Campfire Implements
**Files:** `src/data/research.js`, `src/systems/sanctuaryPrep.js`, `src/systems/camp.js`

Pick **one** high-visibility touchpoint (either Sanctuary Prep or the Field Campfire) so conquering a country permanently adds *verbs*, not passive resource drips.

#### Option 1 — Seven Country-Bound Sanctuary Stations ("The Seven Alcoves")
Each unlocks once you enter that country and bring back its Spoil/lore; you choose **1 Departure Rite** before setting out:
- **Greenwood — *The Hunting Post*:** Pay 10 Insight to track 1 site kind or beasts in a chosen country. *Rite:* First battle starts with foes Exposed 2.
- **Emberwood — *The Smokehouse*:** Cure food/herbs into Smoked Rations (+1 starting Glow next fight). *Rite:* Camp costs 0 Wake once this run.
- **Drownmoor — *The Bog-Still*:** Brew Antidote Tonic (1-use belt card immune to Bleed/Spores/Hold for one fight). *Rite:* Shallow water & Mirefog cost −1 moveCost and no HP.
- **Barrow Downs — *The Relic-Brazier*:** Hush **one slotted Relic’s catch** for the next expedition (e.g., `Coal Heart` without `+1 enemyDamage`). *Rite:* Start every fight with Ward 5.
- **Ashen Waste — *The Kiln-Forge*:** Salvage a Rare/Epic item to extract its Rider/Link and weld it onto worn gear in the same slot. *Rite:* Start every fight with +1 Glow.
- **Pale Reach — *The Frost-Cairn*:** Preserve **1 expedition technique** into your next expedition. *Rite:* First 2 turns of Wakestorm deal 0 harm.
- **Gloamwood — *The Moth-Bell*:** Halve `HOLD.setOutWake` from attuned waystones and preview Hold wave counts. *Rite:* Sites within 12 hexes of your starting waystone reveal type and guard.

#### Option 2 — Seven Country-Born Campfire Implements
Crafted from regional Spoil + lore; each unlocks 1 unique **Campfire Rite** usable in *any* country (plus a tiny field verb):
- **Greenwood — *Snare-Kit*:** *Dress the Catch* (+6 HP & 1 Ration at half camp Wake). Field: 1 wood places a 2-turn pursuit snare.
- **Emberwood — *Pitch-Torch*:** *Burn the Brush* (2 wood → **−12 Wake**).
- **Drownmoor — *Reed-Sieve*:** *Distill Sap* (2 herbs → +1 charge on every pouch card).
- **Barrow Downs — *Brass Rubbing-Plate*:** *Study the Rubbings* (learn a Glyph + hone 1 run technique).
- **Ashen Waste — *Slag-Tongs*:** *Field-Temper* (2 stone → +2 weapon atk or +2 armor def for the run).
- **Pale Reach — *Frost-Satchel*:** *Bury a Snow-Cache* (cache 2 items or 1 relic so they return home even if you die!).
- **Gloamwood — *Spore-Lantern*:** *Feed the Glow* (reveal POIs/anomalies within 8 hexes without alerting beasts + start next fight with +2 Glow).

---

### A6. Calmed-Waystone Border Boons (World-Seed Macro-Strategy)
**Files:** `src/core/game.js`, `src/systems/lords.js`, `src/systems/waystones.js`

Because `src/world/countries.js` arranges Mid and Deep countries differently on every seed, let attuned Waystones inside a **calmed** country become **Forward Staging Camps** that grant a **Neighbor’s Boon** carried into adjacent unconquered lands:
- **Greenwood:** First 5 steps into any Mid country add 0 Wake.
- **Emberwood:** Immune to first Chill each fight + first attack applies Burn 2.
- **Drownmoor:** Ignore first anomaly hex triggered this run; start first fight with Ward 6.
- **Barrow Downs:** +1 extra charge on your first belt card.
- **Ashen Waste:** Start every fight with +1 Glow until returning to Inner Wilds.
- **Pale Reach:** First 10 Wake gained on the expedition is ignored.
- **Gloamwood:** First 2 fights add 0 Wake (`battleWake` negated).

---

### A7. Insight Stone Capstones & Country-Tempered Anomaly Hearts
**Files:** `src/data/upgrades.js`, `src/data/anomalies.js`, `src/systems/hearts.js`

- **Country-Keyed Capstone Ranks (Rank 3):** Keep the 6 core Insight upgrades clean, but gate each final rank behind a specific country and turn it into a **rule transformation**:
  - *Pathfinder III (Greenwood):* Engaging an unaware foe grants `firstQuick: 1`.
  - *Wayfarer III (Emberwood):* +1 Insight every 8 new hexes; first 3 new hexes/run cost 0 Wake.
  - *Survivor III (Drownmoor):* Food and healing potions also clear Bleed, Spores, and Chill.
  - *Bandolier III (Barrow Downs):* Touching an attuned waystone restores 1 pouch charge (once/run).
  - *Scavenger III (Ashen Waste):* Bonus spoil drop chance + +50% Insight from salvaged gear.
  - *Cartographer III (Gloamwood):* Sighted sites reveal exact type and whether a Lord/Keeper/Beast guards them.
  - *Optional 7th Stone — Resolve (Pale Reach):* Start every run with a 4-damage Frost-Ward buffer (refreshes at Camp).
- **Country-Tempered Hearts:** Stamp a secondary bonus onto each Heart based on the country where you lifted it (`progress.hearts[kind]` stores `{ rank, tempers }`), rewarding daring Heartfalls in Deep countries instead of farming Inner fields:
  - *Greenwood:* +2 HP when passing a Waystone | *Emberwood:* +1 Follow-up damage | *Drownmoor:* +1 starting Ward | *Barrow:* +1 damage vs. Block | *Ashen:* +1 Burn applied | *Pale:* −1 Wake on Holds/Camp | *Gloam:* +1 Turn-1 Focus.

---

## 3. B. Exploration Rules, Clock, Weather & World Rhythm

### B1. The Seven Laws of Wake (Country-Specific Wake Economy)
**Files:** `src/systems/wake.js`, `src/data/countries.js`

Extending `docs/THE_CENTRE.md` §5 to the seven countries on the current map: each country bends *what raises Wake and what settles it*. Automatically reflected in `routeEstimate`, `homeEstimate`, and `planningCost`—zero new UI meters. Slaying the Lord halves the *penalty* side while keeping the upside.

| Country | Law Name | Core Twist | Strategic Shift |
|---|---|---|---|
| **Greenwood** | *Baseline* | `newGroundCost: 4`, `walkedCost: 8`, `site: 3`, `battle: 2`. | Clean yardstick every player learns first. |
| **Emberwood** | *Crackle of Dry Leaves* | Walked ground gives **no Wake discount** (`walkedCost: 4`), *but* `forest` hexes cost −25% Wake (alt: loud spells/open campfires +3 Wake, `settleWake` +50%). | Out-and-back spokes waste Wake; carve wide forest loops and extract via waystones. |
| **Drownmoor** | *Still Water, Loud Splashes* | `shallowWater` & lowlands cost **half Wake**, *but* sites, gathers, and fights cost **+50% Wake** (fleeing +2 extra). | Glide silently across huge stretches; bypass minor sites and commit only to high-value stops. |
| **Barrow Downs** | *Respect the Mounds* | Footsteps cost **−25% Wake** (alt: unwalked +25%, hills sighting +3), *but* opening sites costs **+2 Wake** while `leaveSettle` settles **9 Wake** instead of 6. | Scout widely, loot selectively, leave lesser barrows undisturbed. |
| **Ashen Waste** | *Keep Moving Over Embers* | 3+ consecutive pure movement steps grant **−30% step Wake**; stopping for sites/fights resets it (+2 heat Wake). *(Alt: at Restless 50+, `rocky` ticks `hurtCarry` unless Masked.)* | Encourages committed deep raids to one target (Waystone/Kiln/Heart) over grazing. |
| **Pale Reach** | *The One Track* | Unwalked snow costs **+50% Wake**, *but* **walked snow costs 0 Wake**! | First expedition blazes one disciplined snow-road; every future run sprints it free. |
| **Gloamwood** | *Disturbed Spores* | Slaying beasts settles **0 Wake**, *but* `forest`/`denseForest` canopy costs **−35% Wake**. *(Alt: `glowStart: 1`, ending fights at 4+ Glow adds Wake.)* | Stealth and canopy-hugging replace fighting-to-settle. |

---

### B2. Seven Faces of the Wakestorm
**Files:** `src/systems/wakestorm.js`, `src/ui/wakestormText.js`

Keep the universal 12-turn warning and `nearestShelter` arrow, but transform **what the storm is, what shelters you, and what aftermath it leaves**:

- **Greenwood (*The Green Breath*):** Standard storm—shelter in `cave`, `ruins`, or `waystone`; kills transient beasts; −25 Wake.
- **Emberwood (*The Crown-Gale*):** Falling burning boughs make forests lethal; **shelter is open ground (`grassland`, `hills`, `shallowWater`) or `waystone`**. *Aftermath:* Reveals 2 extra gatherable spots nearby or settles −30 Wake.
- **Drownmoor (*The Surge-Tide*):** Caves flood (unsafe!); **shelter is high ground (`hills`, `rocky`) or `waystone`**. *Aftermath:* Receding water maps all sites within 8 hexes.
- **Barrow Downs (*The Calling of the Mounds*):** Ruins pour out the storm (unsafe!); **shelter is `waystone` or `cave`**. *Aftermath:* Weathering at a waystone calms the Downs (−35 Wake); otherwise nearby roamers shift toward ruins.
- **Ashen Waste (*The Kiln-Draught*):** Searing downdraft—**only `cave` and `ruins` give full shelter** (`waystone` halves harm). *Aftermath:* Cooled crust halves travel Wake in the Waste for 15 turns.
- **Pale Reach (*The Flash-Freeze*):** Standing still freezes you, *but* **moving during the final 3 turns shaves 25% harm per step** (caves/camp/waystones shelter fully). *Aftermath:* Freezes `deepWater` within 8 hexes walkable for 15 turns!
- **Gloamwood (*The Spore-Fall*):** Caught in the open deals only 20% HP harm (0% Masked), *but* **veils unwalked mapped hexes within 6 hexes** and adds +10 Wake; weathering in shelter triggers a **bioluminescent flash sighting every site within 14 hexes**.

---

### B3. Living Microclimates (Country-Interpreted Weather)
**Files:** `src/systems/weather.js`, `src/render/weatherArt.js`

Keep the deterministic global `wet` / `murk` curves (zero extra save state; `weatherForecast` stays intact), but let each country **interpret weather differently**:
- **Greenwood:** Standard Drizzle / Rain / Fog / Storm.
- **Emberwood (*Leaf-Squall*):** `rain` and `storm` grant **double hush (`+2/+3`)**—bad weather becomes the premier stealth window.
- **Drownmoor (*Swell & Peat-Reek*):** `rain`/`storm` makes lowland `grassland` boggy (+1 moveCost unless Rafted); `fog` drops enemy detection to **1 hex everywhere**.
- **Barrow Downs (*Barrow-Haar*):** More frequent fog where **Wights gain +1 detectRange instead of losing it**; `clear` skies grant **+1 bonus sight** across open heather.
- **Ashen Waste (*Ashfall & Ember-Gale*):** `rain` becomes Ashfall (−20% step Wake, −1 sight); `storm` becomes Ember-Gale (bare `rocky` hexes add +1 Wake/heat unless Masked or covered).
- **Pale Reach (*Whiteout*):** `fog`/`storm` drops sight to `MIN_SIGHT` (2) and adds +1 moveCost on *unwalked* hexes, *but* beasts drop to detectRange 1 and **walked trails stay normal cost**.
- **Gloamwood (*Spore-Bloom*):** `rain` *inverts* visibility—wet caps flare for **+1 sight and +2 site sighting**, with **0 hush**. Players time scouting runs for the rain!

---

### B4. Anomaly-Country Affinity & Resonance
**Files:** `src/world/anomalyPlacement.js`, `src/systems/anomalies.js`

1. **Native Affinity:** Weight ~70% of anomaly placements toward thematic countries (Drownmoor → Mirefog/Stillwater; Gloamwood → Hollow Light/Mirefog; Ashen Waste → Stillwater/Drift; Pale Reach → Hollow Light/Drift/Stillwater; Barrow Downs → Drift/Stillwater; Emberwood → Drift), while keeping all 4 Hearts obtainable across the world. Hunting a specific Research sample becomes an intentional raid into a specific country.
2. **Resonance Twists** (added once studied; core rule untouched):
   - *Emberwood × Drift (Thermal Updraft):* Pushing you 1–2 hexes also triggers a **5-hex sight pulse** on landing.
   - *Drownmoor × Mirefog (Deep Peat):* Hides you **and drops step Wake to 0 inside** (masked Mirefog becomes silent stealth highways).
   - *Barrow Downs × Stillwater (Barrow-Hush):* Ends pursuit (`hunting → returning`) for every Wight/beast chasing you.
   - *Pale Reach × Stillwater (Black Ice):* Slides you 1 extra hex along your movement vector for **0 Wake**.
   - *Gloamwood × Hollow Light (Lantern-Chain):* Permanently marks the heart of the nearest unfound anomaly or site in the Gloamwood.
   - *Ashen Waste × Drift (Cinder-Squall):* Scatters hunting enemies 1 hex away while carrying you.

---

### B5. Country-Shaped Camp & Waystones
**Files:** `src/systems/camp.js`, `src/systems/waystones.js`

#### Camp Twists + 1 Regional Evening Option
- **Greenwood:** Standard (5 Wake open / 2 sheltered). Option: *Listen to the birds* (pin nearest unvisited site within 10 hexes, 0 extra Wake).
- **Emberwood:** Dry leaves make open fires costly (**7–8 Wake**; sheltered normal 2), *or* **Camp Cold** (+1 Wake, half heal). Stronger rest/extra hone option, or *Watch the leaves fall* (`readied` next fight).
- **Drownmoor:** **No camping on wet grassland or shallow water**—only hills, rocky, ruins, caves, or stilt-huts. Option: *Steep moor-reeds* (1 herb → Healing Potion or +1 pouch charge).
- **Barrow Downs:** Cold vigil in open heather (**0–3 Wake**, half heal, full hone/glyph); camping inside ruins/barrows invites a **quiet midnight visitor** (share 1 food for Technique/Glyph insight, or keep watch for −8 Wake).
- **Ashen Waste:** Ground is already warm—**2 Wake anywhere**! Option: *Bake in the ash* (1 food → +12 HP + starting Ward/Block next fight).
- **Pale Reach:** Open snow requires **2 wood** (else 0 heal from frost), or grants a 12-turn *Warmed* buff; caves/vents/thawed waystones heal to full. Option: *Let snow fill your tracks* (−8 Wake).
- **Gloamwood:** Real fire draws the canopy (+9 Wake), so camps are always **Fireless under a cap** (+2 Wake). Option: *Collect cap-oil* (refill 1 pouch charge or bottle `lampOil`/`sleepDust`).

#### Waystone & Extraction Twists
- **Greenwood (*Quiet Stone*):** Baseline 6-turn wave hold.
- **Emberwood (*Scorched Stone*):** Shorter **4-turn hold** with 1 chip heat damage/turn; stays **hot for 1 expedition** after extraction (cannot launch from it next run).
- **Drownmoor (*Tidal Stone*):** 1 fewer wave normally (or clear roots first). **Twist:** Activating during **Rain** or a **Wakestorm warning** skips enemy waves entirely—just a 2-turn endure as high water sweeps you home.
- **Barrow Downs (*Witnessed Stone*):** Never summons packs—calls a **single 1v1 Barrow Champion** (or opens immediately if you speak a learned **Warden Glyph**). Securing insight settles −6 Wake once/run.
- **Ashen Waste (*Draft-Stone*):** Fight a 5-turn cinderling hold *or* **Feed the Draft** (burn 1 charged card or 3 materials) for **instant zero-combat extraction**. Launching here starts at Wake 18–20.
- **Pale Reach (*Frozen Stone*):** Iced shut on first touch—must **Thaw** once (3 wood, fire card, or adjacent Camp). Permanently thawed, it becomes a warm +4 HP refuge (7-turn holds).
- **Gloamwood (*Moth-Lit Stone*):** Attuning reveals a 10-hex beacon. On extraction, choose **Extract in the Light** (+1 wave, +25% bonus insight) or **Hood the Stone & Extract in the Dark** (lighter hold, `dark` modifier).

---

### B6. Trail Memory & Living Ground
**Files:** `src/systems/landShift.js`, `src/systems/wake.js`, `src/world/worldChanges.js`

- **Pale Reach (*Scent on the Snow*):** Your last 10 steps remain visible; Rime-wolves crossing within 2 hexes pick up your trail and hunt along it.
- **Drownmoor (*Sinking Stepping-Stones*):** Stepping onto `shallowWater` without a Raft sinks that hex for the rest of the expedition (no retreating through the exact same tile).
- **Emberwood (*Leaf-Covered Roads*):** Between expeditions, falling leaves reset `walked` status in Emberwood (map sight and discovered sites stay kept).
- **Ashen Waste (*Cracked Crust*):** Steps crack cooled crust for 3 turns—roamers refuse to cross it (temporary firebreaks!), though stepping back on your own cracked hex costs 1 HP.
- **Barrow Downs (*Hollow Roads*):** Ancient sunken tracks linking pairs of barrow sites give walked-ground Wake discounts on first visit, but Wights patrol them.
- **Gloamwood (*Bioluminescent Footprints*):** Canopy sight is tight (−1), but stepped hexes glow for 8 turns, leaving a trailing ribbon of live vision behind you.

---

### B7. Living Sovereignty (Active Lord Pressure While Alive)
**Files:** `src/systems/lords.js`, `src/systems/bands.js`, `src/systems/sighting.js`

While a Lord lives, it exerts map-level pressure from Stirring/Restless onward; slaying it permanently transforms the country:
- **Greymane (Greenwood):** *Alive:* Restless+ wolves howl (+1 detectRange). *Slain:* Wolves stay wary even at Restless.
- **Red Hart (Emberwood):** *Alive:* Burning hoof-marks point toward The Burning Oak; forest ambushes deal +1 atk. *Slain:* Walked-ground discounts return.
- **Old Sallow (Drownmoor):** *Alive:* Surging+ `shallowWater` costs +1 moveCost (unless Rafted). *Slain:* `shallowWater` drops to moveCost 1 permanently.
- **Barrow King (Barrow Downs):** *Alive:* Opening sites near slain roamers can stir a transient Wight. *Slain:* Mounds stay quiet; opening sites costs −1 Wake.
- **Kilnheart (Ashen Waste):** *Alive:* **Breaking begins at Wake 90** inside the Waste. *Slain:* Kiln cools—Breaking shifts to **110**.
- **Old Winter (Pale Reach):** *Alive:* Surging+ −1 sight; periodic fresh track points to The White Den. *Slain:* Reach clears (+1 permanent sight).
- **Pale Moth (Gloamwood):** *Alive:* Wake 50+ beasts ignore weather hush; Hollow Light draws +2 further. *Slain:* All Gloamwood sites gain +2 sighting permanently.

---

### B8. Country Sensory & `probe` (Stone-Throw) Signatures
**Files:** `src/systems/anomalies.js` (`probe`), `src/systems/expedition.js`, `src/systems/sighting.js`

Zero new buttons—elevates existing sight and the 1-stone, 0-Wake `probe`:
- **Emberwood (*Rustling Canopy*):** Faint rustle hints 1 hex beyond sight whenever a beast stands in forest.
- **Drownmoor (*Ripple & Raft*):** Probing `shallowWater` splashes and **lures beasts from 6 hexes (pulling 2 steps)**; Raft reduces detection −1 afloat.
- **Barrow Downs (*Long Heather Sight & Echo*):** Hills grant **+2 sight**; probing a site hex reveals whether a guard holds it.
- **Pale Reach (*Silent Snow*):** `probe` never lures enemies; dark silhouettes of beasts/sites sight +2 hexes further against snow.
- **Ashen Waste (*Heat-Haze & Mask*):** Haze cuts sighting −1 unless Masked (+1 sight and 2-hex cluster `probe`).
- **Gloamwood (*Spore-Flare & Lantern*):** Probing disturbs glowing spores, lighting a **2-hex radius for 3 turns** (turn-based flare!); Lantern cancels canopy sight penalty.

---

## 4. C. Sites, Interiors, Objectives & Dynamic World States

### C1. Seven Ways to Meet a Lord (Multi-Step Spatial Approaches)
Replace *"climb lookout → walk to center → click fight"* with persistent regional rituals:
- **Greenwood (*The Wardens’ Round*):** Directly reachable from day 1, *or* visit 2 small Dog-Graves / Boundary Stones first to call Greymane out alone instead of with roused pack-mates.
- **Emberwood (*Flushing the Red Hart*):** The Hart roams between 3–4 scraped Antler-Trees shedding bare-tree trails; corner it directly or bank 2 smoldering mounds so it beds down at the Burning Oak (caught at a disadvantage).
- **Drownmoor (*Raising the Causeway*):** The Sunken Tree sits on an island ringed by `deepWater`. Haul up at least 2 of 3 guarded **Weir-Winches** (persisting across runs) to permanently expose a dry plank-and-mud causeway.
- **Barrow Downs (*Dismissing the Court*):** 3 flanking **Court Barrows** (*Treasurer*, *Herald*, *Watchman*). **Wall Up** (stone → permanently silences that courtier) or **Rob** (richer loot → fiercer King who keeps that buff).
- **Ashen Waste (*Opening the Flues*):** The Kiln sits inside a scorching radius-4 **Heat-Ring**. Open 3 **Warden Flue-Gates** to permanently shrink the ring (waking cinderlings drawn to the draft).
- **Pale Reach (*Following the One Set of Tracks*):** Lookouts can’t pierce the whiteout around the White Den. Follow one continuous winding trail of **hearth-wide bear tracks** (**0 Wake** in the prints; steep Wake & flanking rime-wolves off them).
- **Gloamwood (*Putting Out the Approach*):** 4–5 **Hanging Lamp-Posts** surround the Lantern Hollow. Each lit lamp boosts the Pale Moth’s radiance/detection; snuff them across runs to weaken it and calm the dark, or leave them lit for a richer payout.

---

### C2. One Signature Landmark / Map Mini-Activity Per Country
**Files:** `src/world/poiPlacement.js`, `src/world/worldChanges.js`

- **Greenwood — *Warden Boundary Stones*:** Sight-linked pairs; walking from one to its twin without triggering a hunt grants *Quiet Stride* (next 8 steps cost 0 Wake).
- **Emberwood — *Smoldering Charcoal Mounds*:** Break open now (instant wood/stone, +5 Wake, risk waking rustantler) *or* **Bank with Turf** (−4 Wake, 0 loot now) so a *later* expedition harvests guaranteed cured fuel (`fireFlask`, `keenOil`, blueprints).
- **Drownmoor — *Dredge-Chains*:** Multi-pull push-your-luck (up to 3 pulls, +2 Wake each). Pull 1 reads the weight/feel; Pull 2 surfaces it; Pull 3 lands the chest—or let go before a mirelurk climbs up.
- **Barrow Downs — *Marked Name-Stones*:** *Recut a Worn Name* (permanently quiets 3-hex Wake), *Copy the Roll* (reveals nearby barrows + insight), or *Strike a Name* (summons hallowed wight duel for reliquary gear).
- **Ashen Waste — *Glass-Fused Craters*:** Visible-on-hover loot under black glass; breaking in needs Picks (or HP) and rings like a bell (alerts every beast within 6 hexes)—pre-planned smash-and-grab heists.
- **Pale Reach — *Breathing Vents*:** Geothermal steam holes that heal +3 HP and clear chill, *but* inhale every 4th world turn (+3 Wake if lingering)—rhythmic vent-hopping.
- **Gloamwood — *Leaning Lantern-Stalks*:** *Trim* (casts a 5-hex directional revealed cone exposing hidden gloamcaps) or *Hood* (dims a 3-hex stealth pocket: −1 sight, −2 detect, −5 Wake).

---

### C3. Country POI Weight Ratios (Zero New Assets)
**File:** `src/world/poiPlacement.js` (`TYPE_WEIGHT`)

Multiply existing `TYPE_WEIGHT` per country so map rhythm feels distinct before a single battle starts:
- **Barrow Downs:** `2.2×` ruins, `1.8×` shrines, `0.3×` camps (ancient necropolis: delve-heavy, low supplies).
- **Emberwood:** `2.0×` camps, `1.6×` chests, `0.5×` caves (hunters’ autumn wood).
- **Ashen Waste:** `2.2×` caves, `0.4×` camps (vaulted ash wastes).
- **Drownmoor:** `2.0×` shrines, `0.3×` caves (sunken altars).

---

### C4. Country-Differentiated Interiors (Caves & Ruins)
**Files:** `src/world/interiorGen.js`, `src/systems/mechanisms.js`, `src/systems/collapse.js`

- **Greenwood:** Baseline caves/ruins, occasionally featuring a **Root-Crack** shortcut directly back outside.
- **Emberwood (*Smoldering Timber*):** Opening chambers/winches ticks up a **Smoke Gauge** (cuts interior sight to 1 and deals 1 chip damage/step)—fast *"pick 2 rooms and exit"* delves.
- **Drownmoor (*Flooded Floors & Sluices*):** Low hexes hold waist-deep water (+1 Wake/step); **Sluice-Valves** drain side-vaults to reveal sunken strongboxes (and wake pool dwellers).
- **Barrow Downs (*Processional Burial Halls*):** Linear galleries lined with silent dead alcoves—robbing grave-goods wakes the seated wight *behind you* blocking the exit.
- **Ashen Waste (*Vitrified Glass Tubes*):** Black glass walls reflect light (+3 sight down straight halls), *but* any fight, winch, or Pick swing rings through the glass and wakes *every* sleeper in the cave.
- **Pale Reach (*Thin Ice Bridges*):** One-way tiles that crack into impassable rifts behind you—plan your loop before stepping in.
- **Gloamwood (*Living Caps & Closing Doors*):** Self-lit interiors (no Lantern needed!) with **Spore-Lungs** (+2 Wake unless bypassed/Masked). Opening the heart causes the exit mouth to **heal shut from the outside in**.

---

### C5. Dynamic Between-Expedition Shifts (`landShift.js`)
**File:** `src/systems/landShift.js`

Replace uniform `25%` site turnover:
- **Greenwood:** Standard 25%. *Post-lord:* wolves stay wary.
- **Emberwood:** *Leaf-Drift* buries 1–2 walked segments while uncovering a fresh cache. *Post-lord:* wildfire camp penalty vanishes; banked charcoal yields double.
- **Drownmoor:** *Shifting Waterline* nudges 2–3 shallow-water crossings each run. *Post-lord:* *"the water is only water"*—flooded interiors drain.
- **Barrow Downs:** *Unquiet Mounds*—robbed unsealed barrows may spill a roaming wight next run until walled up or King falls. *Post-lord:* roaming wights cease.
- **Ashen Waste:** **0% `landShift` (no wind)** until a Flue-Gate opens or Kilnheart falls—then wind blows ash clear in one dramatic world reset exposing fresh relics/craters.
- **Pale Reach:** *Fresh Snowfall* strips `walked` status after 2 runs away (except Warm Tracks and thawed waystones). *Post-lord:* frost camp penalty ends.
- **Gloamwood:** **45% fast regrowth**; snuffed lamp-posts slowly relight over 2–3 runs while Pale Moth lives. *Post-lord:* glowing-dust traps vanish, true stealth night settles.

---

### C6. Optional Non-Lord "Burdens & Pilgrimages"
Mirroring `src/systems/heartfall.js` (carrying a physical object that reshapes the walk home):
- **Greenwood — *The Strayed Ward*:** Escort a lost traveller/hound back to sanctuary while keeping Wake below Restless.
- **Emberwood — *Carrying a Live Coal*:** Iron pot cooling every 5 turns unless fed 1 wood; deliver hot to the Sanctuary forge—**or haul it all the way to the Pale Reach to instantly thaw a Frozen Waystone!**
- **Drownmoor — *Laying the Plank-Road*:** Spend 1 wood on adjacent `shallowWater` to lay a permanent dry **Plank** (`worldChanges`), gradually building your own bog highway across expeditions.
- **Barrow Downs — *Returning the Grave-Goods*:** Carry named Barrow Cups/Brooches found in *other* countries back to their pinned mound to quiet Wake and earn discounted Mastery / Warden Techniques.
- **Ashen Waste — *The Named Jars*:** Heavy labelled Ash-Jars (+1 Wake every 6 steps) delivered to the Scribe Desk fill the lost-village registry for steep insight/yields.
- **Pale Reach — *Hitching the Company Sledge*:** Double loot haul to a thawed waystone or home at +1 moveCost/step (drop harness if ambushed).
- **Gloamwood — *Filling the Hollow Lamp*:** Walk past glowing caps to charge `0 → 3` (bigger sight *and* bigger detection/Wake); return at 3 to bottle Hollow-Light supplies, or snuff mid-run to vanish.

---

## 5. D. Combat Identity, Encounter Ecology & Pouch

### D1. Country-Keyed Wake `LINEUPS` & `HOLD.foes`
**Files:** `src/data/encounters.js`, `src/data/expeditionTuning.js`

Preserve the prime `LINEUP_COUNT = 5` stride table so fights never repeat, and build synergistic Wake/Hold compositions around each country’s signature beast:
- **Emberwood:** `['rustantler', 'crows']` (chips block before Gore), `['rustantler', 'boar']`, `['rustantler', 'wolf', 'wolf']`.
- **Drownmoor:** `['mirelurk', 'wisp']` (energy-starved grip while wisp channels), `['mirelurk', 'adder', 'adder']`, `['mirelurk', 'crows']`.
- **Barrow Downs:** `['wight', 'husk']` (warded `Unrested` test), `['wight', 'skeleton', 'crows']`.
- **Ashen Waste:** `['cinderling', 'cinderling', 'husk']`, `['cinderling', 'boar', 'cinderling']` (weaponize stoked Cinderling `Embers` death-bursts to blow up the Husk/Boar!).
- **Pale Reach:** `['rimewolf', 'bear']` (chill cuts hand before massive blow), `['rimewolf', 'rimewolf', 'wisp']` with long-leash relay pursuit.
- **Gloamwood:** `['gloamcap', 'wisp']` (`drinksLight` punishes spells while spores force Guard), `['gloamcap', 'gloamcap', 'adder']`.

---

### D2. Ambient Country Combat Terms & Tool Counters
**Files:** `src/data/battleModifiers.js`, `src/systems/battleFlow.js`

Plug 1 ambient rule per country directly into `fightTermsOf` / `BATTLE_MODIFIERS` (using existing pre-fight warning badges and `unlessTool` counters—zero new UI):
- **Greenwood (*Scent of Blood*):** Whenever a combatant starts a turn Bleeding, gain +1 Glow.
- **Emberwood (*Iron Stance*):** Fully blocking an attack empowers your next strike (+3).
- **Drownmoor (*Muffled Mist* + `bogged`):** `spellHush: 1`, Keeping requires Guard this turn; optional `bogged` (`slowStart: 1` on wet ground, avoided on hills/ruins or with **Raft**).
- **Barrow Downs (*Thin Veil* + `hallowed`/`vault`):** Once/fight, felling cleanly (spell, Burn, or overkill ≥ 3) makes your next card cost 0 and Quick.
- **Ashen Waste (*Kiln Heat* + `choking`):** 2 non-Quick cards grant +1 Glow; from Turn 4 onward all combatants gain +1 Might/Rage/turn. Optional `choking` (`drawLess: 1` turn 1, undone by **Filter Mask**).
- **Pale Reach (*Biting Wind*):** Turn 1 and every 3rd turn, draw 1 fewer unless spending 1 Glow.
- **Gloamwood (*Mothlight* + `dark`):** Start with +1 Glow and Guard gives +1 Glow, *but* ending a turn at 3+ Glow adds 2 Spores. Optional canopy `dark` modifier undone by **Lantern**!

---

### D3. Country-Flavored Elites & Seven Aspects of the Hound
**Files:** `src/data/elites.js`, `src/systems/hound.js`

- **1 Signature Elite Affix per Country** (guarantees a country-rolled Rider/Link drop):
  - *Greenwood:* **Blood-scented** (+2 atk while you bleed).
  - *Emberwood:* **Battering** (breaks leftover block on unblocked hits).
  - *Drownmoor:* **Bog-bound** (`Cornered` + Grip 8 on turn 1).
  - *Barrow Downs:* **Deathless** (grants `Unrested` to non-wights).
  - *Ashen Waste:* **Slag-cored** (grants `Embers` death-burst + `fireborn`).
  - *Pale Reach:* **Rime-coated** (plain Attacks without Glow apply Chill 1).
  - *Gloamwood:* **Lantern-eater** (steals 1 Glow on unblocked hits).
- **Country-Touched Hound:** Inherits the aspect of the country where Breaking triggers (*Ash-Hound* stokes/vents, *Mire-Hound* grips, *Barrow-Hound* drains/revives, *Rime-Hound* chills, *Moth-Hound* punishes Glow)—**and crossing a border mid-chase shifts its aspect**. Drops a guaranteed Epic Link or Country Charm from that country.

---

### D4. Regional Pouch & Charged-Card Ecosystem
**Files:** `src/data/cards/charged.js`

Drop 1 signature charged card per country from its regional beast/packs/chests (creating cross-country supply raids!):
- **Greenwood — *Wolfbane Poultice* (0, Quick, 2 chg):** Mend Bleed; next strike applies +4 Bleed.
- **Emberwood — *Iron Brace* (0, Quick, 2 chg):** +8 Block; if an enemy breaks on it, gain 2 Glow.
- **Drownmoor — *Peat Flare* (1, 2 chg):** 5 spell damage, breaks Grip immediately, 0 Loud.
- **Barrow Downs — *Salt & Iron* (1, 2 chg):** Strike +3; on kill prevents `Unrested` and heals 3.
- **Ashen Waste — *Quench Flask* (0, Quick, 2 chg):** Strip **all Rage** from an enemy and deal it as damage (huge vs. Cinderlings, Kilnheart, Enraged elites, and Keepers!).
- **Pale Reach — *Tallow Wick* (0, Quick, 2 chg):** Gain 2 Glow, draw 2 cards, burn off Chill.
- **Gloamwood — *Spore Jar* (1, 2 chg):** Expose 3 and Burn 3 to all enemies, 0 Loud.

---

## 6. Seven-Country Identity Matrix

| Country | Wake / Travel Law | Storm & Camp Twist | Combat / Loot Pull | Waystone & Lord Arc |
|---|---|---|---|---|
| **Greenwood** | Baseline yardstick | Standard shelter & camp | Bleed / starter tools / *Bloodied* | Quiet Stone; Dog-Graves to call Greymane alone; calms wolves |
| **Emberwood** | No walked discount; forest cheaper; big `settleWake` | Crown-Gale (shelter = open); loud open fires | Guard / Follow-up / Thorns / *Iron-shod* | Scorched Stone (4-turn, hot); Antler-Trees / Charcoal Mounds |
| **Drownmoor** | Cheap lowland travel; costly sites/fights | Surge-Tide (caves flood; hills safe); dry camp only | Bleed / Control / Herbs / Mirefog / *Peat Flare* | Tidal Stone (skips waves in Rain!); Weir-Winches / Plank-Roads |
| **Barrow Downs** | Cheap steps; costly sites; big `leaveSettle` | Calling Mounds (ruins unsafe); ruin camp visitor | Expose / Heavy / Reliquaries / *Grave-forged* | Witnessed Stone (1v1 Champion or Glyph); wall/rob 3 Court Barrows |
| **Ashen Waste** | Stride discount while moving; Restless+ rock hurts | Kiln-Draught (caves/ruins only); 2-Wake warm camp | Burn / Skill / Stone / *Quench Flask* | Draft-Stone (sacrifice item to extract); 3 Flue-Gates / 0% shift |
| **Pale Reach** | Unwalked +50%; **walked snow 0 Wake** | Flash-Freeze (freezes water); open camp needs wood | Flurry / Glow / Ward / *Tallow Wick* | Frozen Stone (thaw once → warm refuge); follow bear tracks / Sledge |
| **Gloamwood** | Kills don’t settle; canopy −35%; rain = +sight | Spore-Fall (veils map); fireless camp under caps | Spells / Kindled / Hollow Light / *Gutter-wick* | Moth-Lit Stone (light +25% insight vs. dark); snuff Hanging Lamps |

---

## 7. Creative Tensions & Anti-Bloat Guardrails ("Traps to Avoid")

1. **Country Spoils vs. Inventory Purity (Trade-Off):**
   - *Case for:* 7 Country Spoils enable deterministic Forge Infusions and concrete hunting targets.
   - *Risk:* Extra currencies/materials bloat mobile inventory and invite grindy backtracking.
   - *Recommended middle ground:* Either skip new materials completely (use **Country Loot Weight Bias** + country-bound existing anomaly samples) **or** auto-bank Spoils on return into a compact 7-icon Forge ledger that never occupies pack slots.

2. **No Secondary Survival Meters:**
   - Do **not** add a Cold bar in Pale Reach or Heat bar in Ashen Waste. Violates *"The Wake is the expedition’s one clock"* and clutters mobile HUDs. Bend **Wake, Health, Sight, Glow, and Camp** instead.

3. **No Prose Treadmill:**
   - `src/data/events/countries.js` already holds ~890 lines of strong writing. Text differentiates a 10-second popup; **rules, site ratios, loot biases, and Wake twists** differentiate the other 19 minutes of play.

4. **Slow, Never Shut:**
   - Never make an entire country immune to a mastered build archetype. Reward local tactical habits (Guard, Glow-spending, hex choice, researched tools) and tempt players with targeted loot.

5. **Shown Before It Is Read:**
   - Hidden biome math feels like bugs or RNG. Every country rule must surface in existing previews: `routeEstimate` for Wake/HP deltas, `nearestShelter` for Wakestorms, `campWakeOf` / Hold prompts, pre-fight `terms` badges, and a concise 2-line Map card (*Land Rule* + *Rich in*).

6. **Preserve Traversal Parity:**
   - Avoid creating miserable "skip countries" by stripping Waystones, camps, or healing. Every country should differ in *tempo and preparation*, not punishment.

---

## 8. Suggested Phased Rollout

### Wave 1 — Instant Macro Variety (Zero Save-Schema Changes, ~150–200 LOC)
- **Seven Laws of Wake** (`src/systems/wake.js`) + **Seven Faces of the Wakestorm** (`src/systems/wakestorm.js`).
- **Country Camp & Waystone twists** (`src/systems/camp.js`, `src/systems/waystones.js`).
- **Country POI ratios** (`src/world/poiPlacement.js`), **Anomaly binding** (`src/world/anomalyPlacement.js`), and **country-keyed Wake `LINEUPS` & `HOLD.foes`** (`src/data/encounters.js`, `src/data/expeditionTuning.js`).
- **Country Loot & Technique weight bias** (`src/data/gearLoot.js`, `src/data/rewards.js`, `src/systems/deck.js`) + concise 2-line Map card (*Land Rule* + *Rich in*).

### Wave 2 — Progression & Build Pull
- **Rule-Bending Lord Trophies** & **country-specific Calming / Living Sovereignty** (`src/data/trophies.js`, `src/systems/lords.js`).
- **Country Charters** splitting the linear Ledger (`src/data/ledger.js`).
- **Outdoor Battle Terms** tied to Lantern / Filter Mask / Raft (`src/data/battleModifiers.js`, `src/systems/battleFlow.js`).
- **Regional Charged Pouch Cards** (`src/data/cards/charged.js`) + **Living Microclimates** (`src/systems/weather.js`).
- **Anomaly Resonance** & **country `probe` twists** (`src/systems/anomalies.js`).

### Wave 3 — Bespoke Loop Transformations
- **Seven Ways to Meet a Lord** (multi-step spatial approaches).
- **Country-Differentiated Interiors** (`src/world/interiorGen.js`, `src/systems/mechanisms.js`, `src/systems/collapse.js`).
- **Signature Landmarks & Optional Burdens** (Plank-Roads, Charcoal Mounds, Sledge, Live Coal, Hollow Lamp, etc.).
- **Insight Stone Capstones**, **Country-Tempered Hearts**, and **Sanctuary Alcoves or Country Campfire Implements**.
