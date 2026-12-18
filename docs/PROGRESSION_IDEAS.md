# Progression and the seven countries: research, measurements and compiled ideas

Compiled 2026-12-18 from four passes made in one evening: outside research, measurement with the game's own tools, a brainstorm of one new thing for each country, and a vote on a wider pool of ideas by a panel of agents. This is an ideas document, not a plan. **Nothing here is built.**

The measurements were taken at main 09f16d5. The three merges since (PRs #205 to #207) do not touch scenes, techniques, lords or world generation.

Costs: **S** about a day, reusing an existing piece. **M** a few days, a new module and tests. **L** a week or more, touching the save, the renderer or the turn pipeline.

**Contents**
1. The problem, and the finding
2. What was measured
3. What other games do
4. What to change in progression
5. One thing of its own for each country
6. For the owner to choose
7. Limits
8. Tools used
9. Sources
10. Appendix: the whole ballot

---

## 1. The problem, and the finding

From the owner, after play (2026-12-18): techniques and items pile up in the early wilds until the wanderer is very strong; after a while the cave and ruin loop of loot and event grows tiresome; and there are seven lands still to cross. "Seven lands" was read as the seven countries of the present world. The same answer applies to the six-land ring in `THE_CENTRE.md`.

**The finding.** A country changes what you see and what you fight. It does not change what a place asks of you, what it pays, or what deck it wants. The loop is learned once, in the Greenwood, and then repeated. Four gaps, each measured below:

1. **Too few ruin and road scenes for how many are met,** and fewest where the map is biggest.
2. **Every scene is played the same way:** one panel, five kinds of button, a pick of three.
3. **No country asks anything of the deck.** Only the keepers do.
4. **What a country gives is set by its tier,** so the first mid country gives what all three would, and nothing pulls a player sideways.

---

## 2. What was measured

### 2.1 Where the game is (six generated worlds, mean)

| | Greenwood | Emberwood | Drownmoor | Barrow Downs | Ashen Waste | Pale Reach | Gloamwood |
|---|---|---|---|---|---|---|---|
| Walkable hexes | 1,901 | 1,876 | 1,800 | 1,975 | 3,152 | 3,062 | 3,142 |
| Sites | 25.5 | 28.7 | 25.5 | 29.2 | 46.5 | 45.2 | 42.8 |
| Ruins | 5.3 | 6.3 | 4.0 | 10.8 | 13.2 | 10.7 | 6.2 |
| Caves | 3.8 | 3.0 | 2.7 | 3.3 | 6.5 | 4.5 | 3.3 |
| Ruin and cave rooms | 19 | 27 | 18 | 43 | 66 | 51 | 32 |

- About 243 sites a world. The three deep countries hold 55% of the land and 55% of the sites.
- The terrain already gives each country a mix of its own: the Barrow Downs is ruin country (10.8 ruins, 2.2 chests), the Gloamwood chests and shrines (12.3 and 6.5), the Pale Reach camps and ruins (10.7 each).

### 2.2 Rooms against the scenes that can fill them

| | Sites | Rooms | Scenes that can fill a room | Rooms a scene |
|---|---|---|---|---|
| Ruins, inner | 5.3 | 11.5 | 10 | 1.1 |
| Ruins, mid | 20.7 | 68.8 | 12 | 5.7 |
| Ruins, deep | 30.5 | 107.0 | 9 | 11.9 |
| Caves, inner | 3.7 | 7.3 | 7 | 1.0 |
| Caves, mid | 9.0 | 18.0 | 8 | 2.3 |
| Caves, deep | 14.5 | 43.5 | 7 | 6.2 |

The further out, the more rooms and the fewer scenes. (A site's first scene draws from a slightly wider pool.)

### 2.3 How often a scene has been seen before

Expedition sim, 16 runs (cautious and greedy, 8 worlds each), 10 expeditions a run. A scene come back to at the same place is left out.

| Share of scenes met that the run had met before | Exp 1 | Exp 2 | Exp 3 to 4 | Exp 5 to 7 | Exp 8 to 10 | Met in ten expeditions | Different |
|---|---|---|---|---|---|---|---|
| Ruins | 6% | 30% | 63% | 71% | 80% | 38.9 | 14.6 |
| Caves | 0% | 7% | 20% | 44% | 48% | 10.1 | 6.6 |
| Camps, shrines, chests | 0% | 11% | 35% | 38% | 56% | 28.6 | 18.5 |
| Travel events | 3% | 29% | 55% | 59% | 77% | 51.7 | 22.1 |

- **This is the tiresome feeling, as a number.** By the third expedition two ruin scenes in three are ones already played.
- **Ruins and the road, not caves.** A run meets four ruin scenes for every cave scene, and travel events repeat as much as ruins.
- **The pool is used up, not badly dealt.** 15 ruin scenes can appear in the Inner or Mid Wilds; a run meets 14.6 different ones in ten expeditions. Nine ruin scenes in ten were met in the inner and mid countries, where every expedition begins.

### 2.4 Does a country ask for a different deck?

Battle lab (`sim:battles -- --wilds --decks striker,bleeder,caster --seeds 60`), the reader bot. Cost is health lost plus healing used, as a share of health; a loss counts 150%.

| | Striker | Bleeder | Caster |
|---|---|---|---|
| Rustantler, on guard | 16% | 11% | 17% |
| Mirelurk, on guard | 6% | 10% | 19% |
| Wight, on guard | 26% | 9% | 15% |
| Cinderling, on guard | 27% | 25% | 46% |
| Rimewolf, on guard | 23% | 20% | 46% |
| Gloamcap, on guard | 24% | 14% | 37% |
| Red Hart | 29% | 24% | 45% |
| Old Sallow | 47% | 20% | 74% |
| Barrow King | 46% | 16% | 37% |
| Kilnheart | 115% | 85% | 128% |
| Old Winter | 110% | 59% | 117% |
| Pale Moth | 105% | 59% | 134% |
| Stone-keeper | 38% | 122% | 156% |
| Thorn-keeper | 130% | 15% | 108% |
| Iron-keeper | 148% | 150% (never won) | 45% |

- **The keepers sort the three decks three ways. The six lords sort them one way:** the bleeder is cheapest against every lord, at about half the next deck's cost against four of them (Old Sallow, the Barrow King, Old Winter, the Pale Moth).
- **The Barrow dead do not bite.** They are written to be finished by a spell, Burn or a blow with some to spare, yet a wight on guard costs the bleeder 9% and the caster 15%.
- A lone country beast costs the striker and the bleeder 12% or less.
- So a country asks for a different button on some turns (Guard, Glow, one hard blow). It asks nothing of the deck.

### 2.5 What is known, and how far a run gets

Expedition sim, 24 runs (3 strategies × 8 worlds), 10 expeditions a run.

| After expedition | 2 | 4 | 6 | 8 | 10 |
|---|---|---|---|---|---|
| Techniques known of 81 (median) | 26 | 32 | 37 | 46 | 49 |
| Countries entered beyond the Greenwood (median) | 1 | 2 | 2 | 3 | 3 |
| Runs that have entered all three mid countries | 0 | 4 | 10 | 11 | 13 |
| Runs that have entered any deep country | 6 | 6 | 7 | 13 | 15 |

- Half the techniques are still unmet after ten expeditions. What fills early is the eight mastery places: a median of 4 mastered after expedition 4 and 9 after expedition 8 (the sim after PR #203).
- A run sees about three of the six countries beyond the Greenwood in ten expeditions.

### 2.6 What a country gives

Scenes, counted from `src/data/events` (157 in all, 54 tied to a country):

| | Scenes | Belonging to one country |
|---|---|---|
| Ruins | 21 | 0 |
| Caves | 20 | 2 |
| Camps | 17 | 5 |
| Shrines | 17 | 4 |
| Chests | 7 | 2 |
| Travel events | 51 | 32 |
| Lairs | 9 | 9 |

- **A country's own writing is on the road and at the lair.** No ruin scene belongs to a country. Only the Ashen Waste and the Pale Reach have a cave scene of their own, one each.
- **Pay is by tier, never by country.** `rewards.js`, `gearLoot.js` and `deck.js` do not read the country. Of 251 reward effects in the scenes, 212 (84%) are a cache, reliquary or satchel pick.
- **Techniques are met by tier.** 81 techniques (51 of the body, 30 spells). 16 are known from the first day; 65 are to be learned: 10 of tier 1, 35 of tier 2, 20 of tier 3. Any mid country can show all 35 of tier 2 for the first time (`discoverable` in `systems/deck.js`).
- **The furthest prizes are the plainest.** The three deep lords' trophies are +1 attack, +1 defense and +1 focus.
- The Wake's line-ups and spawns still go by tier, not country (open on the roadmap).

### 2.7 Every scene is played the same way

- **One panel for all 157:** a picture and a few lines, then buttons. Almost nine in ten have three or four (98 have three, 40 have four).
- **A button is one of five things:** walk away, pay a sure cost for a sure gain, take a gamble, start a fight, or a choice greyed out until a tool or item is carried.
- **Most end the same way:** 119 of 153 (leaving out follow-ups) can end in a pick of three. Ruins 20 of 21, caves 18 of 20.
- **What is played differently:** the two warden doors, the four Heart lifts (a chase on the map), the lairs and the stair (a fight with a pattern), a waystone's hold, and the walk through a ruin or cave to reach its rooms.

So a ruin scene never met before is new words on a known choice. More scenes cut the repeats; they do not give the player anything new to do. That is what section 5 is for.

### 2.8 One fix tested: prefer a scene not yet met in this world

Today a draw avoids scenes met this expedition. A patched copy widened that to every scene met in the world, falling back when none is left.

| Ruins, seen before | Exp 2 | Exp 3 to 4 | Exp 5 to 7 | Exp 8 to 10 | Different in ten expeditions |
|---|---|---|---|---|---|
| Main | 30% | 63% | 71% | 80% | 14.6 |
| Patched | 28% | 52% | 60% | 80% | 16.1 |

About ten points for a few expeditions, then the pool runs out. Worth having; not the cure. (Caves: 20% to 7% in expeditions 3 to 4.) Not a controlled comparison: the patched runs meet different scenes and so go different ways.

---

## 3. What other games do

- **Boredom is a mastered pattern.** Koster: a player plays until the pattern is learned, then the game is dull. More content in the same pattern does not help; a new pattern does.
- **Elden Ring is the warning.** Its catacombs and caves vary in layout, yet players tired of them, and the complaint is one shared look and repeated end fights. Varied layout did not save a repeated frame and payoff.
- **Dead Cells: rooms are not shared between biomes.** A room made for the prison is never used in the sewers, and each biome has its own set of enemies, some met nowhere else. The developers give that rule as what makes each level its own place.
- **Hades: one design idea per biome, and enemies follow it.** Asphodel is islands in lava, so its enemies were each given a way over lava, which made them more mobile and forced different tactics from the player.
- **Into the Breach: each island has its own ground, enemies and rules,** and harsher conditions pay more. The player picks the order.
- **Darkest Dungeon: each region wants different preparation** (provisions, party, the harm it is weak to). The same game is also the warning for length: reviewers called its late campaign a rote grind.
- **Subnautica: what you need next is only found further out.** Progress materials are tied to deeper biomes, and growth is tools and reach, not weapons.
- **Tears of the Kingdom: caves hold creatures and materials found nowhere else,** and every cave holds one known token, so a cave is never empty of purpose.
- **Spelunky: level feelings.** A small chance of a special rule on a level, said in one line as it starts. Cheap variety laid over the same generator.
- **Options, not only numbers.** Writing on horizontal progression (more to choose from, not bigger numbers) carries two cautions: options must not feel useless, and it cannot wholly replace getting stronger.

---

## 4. What to change in progression

Nine ideas were raised in the first pass and tested in the second. What survived:

| Idea | Verdict | Why |
|---|---|---|
| A seen-before readout in the sim | **Do first** (S) | The acceptance test for everything below |
| Prefer the unmet scene | **Do** (S) | 2.8 |
| Schools: each technique first met in one country | **Do** (S to M) | Gap 4. An extension of `mayMeet` from PR #203 |
| A page for each country in the Log | Fold into schools | Nothing to count until schools exist |
| Each lord and its guards ask for a deck | **Do** (M, tuned in the lab) | Gap 3 |
| Ruin scenes where the rooms are | **Do** (M, writing) | Gaps 1 and 2 |
| One thing of its own on the map for each country | Section 5 | Gap 2 |
| Deep trophies that bend a rule | Later (S) | Few runs reach a deep lord |
| Prizes that change the land; site moods | Later | No evidence either way |
| A shelf of mastered techniques, eight chosen at the gate | Hold | With gap 3 open there is nothing to repack for |

### A. The readout, and prefer the unmet
- **The readout.** Record each scene opened in the expedition sim and print the seen-before share by expedition and kind of site. Six lines in `tools/sim/power.mjs` did it for this document.
- **Prefer the unmet.** Two lines, in `siteEventOf` and `roomsThatFit` (`systems/sites.js`), and one new saved list: rooms met in earlier expeditions are not kept today.

### B. Schools: where each technique is first met
A technique is met for the first time only in its school's country; once known it turns up anywhere, as now. The 10 of tier 1 stay in the Greenwood. Split by the cards' own tags:

| Country | Its craft | Tier-2 techniques first met there |
|---|---|---|
| Emberwood | Fire and the hunt (11) | Kindle, Flare, Searing Brand, Kindled Cinder; Hamstring, Scatter Them, Pin It Down, The First Verse; Read the Beast, Step Back, Surge |
| Drownmoor | The wall and the still mind (10) | Bulwark, Kindled Bulwark, Entrench, Plant Your Feet, Low Guard, Cairn; Grit Your Teeth, Siphon, Unravel, Foresee |
| Barrow Downs | The blade (11) | Open a Vein, Twist the Blade, Rupture, Kindled Rend; Flurry, Set the Edge, Flowing Cut, Song of Edges, Thread of Sparks; Overhead Blow, Long Reach |
| Any mid country | (3) | Hollow Light, Resound, Echo |

- **Effect:** the first mid country opens 13 or 14 tier-2 techniques, not 35.
- **A triangle, not a chain.** Each mid country teaches the next one's answer: the Emberwood's fire finishes the Barrow dead, the Barrow Downs' blade breaks the Drownmoor's hold, the Drownmoor's wall breaks the Emberwood's charge. Whichever country the seed puts ahead, its neighbour holds what helps. This only works once C is done.
- **No keeper is shut by it.** Rend and Cinder are known from the first day. The deck that goes through the Thorn-keeper is taught in the Barrow Downs, the Iron-keeper's in the Emberwood.
- **Deep, first cut by nature:** Ashen Waste 7 (Wildfire, Ember Storm, Finisher, Break the Line, Last Stand, Stand Like Stone, Second Wind); Pale Reach 7 (Killing Rhythm, Blood Frenzy, Bleed It Out, Reaping Arc, Deep Breath, A Thousand Cuts, Storm of Threads); Gloamwood 6 (Listen, Hollow Out, Blood Price, The Vow, The Long Sleep, The Unmaking).
- **The page:** in the Log beside Hunts, "The Barrow Downs: 4 of 11 of its craft, lord standing".
- Should need no save change (the known list is untouched). Not checked.

### C. Make each country's idea bite on the deck
The keepers are the pattern that works: the matching deck pays 15 to 45%, the others 108 to 156%. Give each lord and its country's guards a mark of the same kind at lower strength, by the rules the keepers were built to (slow, never shut; said on the plate). Drafts, from what each already does:

| Lord | What should go through | What is slow |
|---|---|---|
| Red Hart | Block: the charge breaks on it | Trading blows |
| Old Sallow | Steel in a burst: it breaks the hold | Spells (it sinks) |
| Barrow King | Spells and Burn: the dead stay down | Bleed: the dead do not bleed |
| Kilnheart | One heavy blow as it stokes | Burn (built), many small hits |
| Old Winter | Spent Glow, kindled cards | Big hands: Chill takes cards |
| Pale Moth | Quick steel | Spells and held Glow feed it |

**Lab target:** at a lord the matching deck pays about half what the others do; at its guards, a third less. Six lords should give six different cheapest decks. Today they give one.

### D. Scenes where the rooms are
- **Ruins first, mid first.** A run meets about 39 ruin scenes in ten expeditions and 15 are within its reach. For two in three to be new it needs about 26: ten or so more.
- **Three ruin scenes of its own for each mid country** (9) does most of that and gives each country's ruins a face. The Barrow Downs first: 37 ruin rooms a world, the most of the three.
- **Then the deep,** by rooms: Ashen Waste (66), Pale Reach (51), Gloamwood (32).
- **Then the road:** the Greenwood has 16 travel events for every expedition's first leg.
- The other lever is fewer rooms. A deep ruin has 3 (4 if great); the pool there is 9.
- **A limit on all of D (2.7):** new scenes are the same panel and the same five kinds of button. Some of each country's new scenes should be played another way: a door answered from what was learned, a chase, something done on the hexes of the room and not in the panel.

### Suggested order
1. A: the readout, then prefer the unmet.
2. B: schools and the page. Then `sim:power` for techniques known by country.
3. **One country as the trial.** Three ruin scenes of its own, its lord and guards tuned in the lab to C's target, and one idea from section 5. The Barrow Downs was the choice before the vote; the vote's cheapest winner is in the Greenwood.
4. **Playtest gate,** the one `THE_CENTRE.md` §13 sets for Thread: does crossing into the country feel like arriving somewhere new for an hour? If not, rethink before writing five more.
5. The other countries; then trophies, moods and lasting works. The shelf waits on the gate.

---

## 5. One thing of its own for each country

### 5.1 What an idea was held to
1. It happens **on the map**, not in the scene panel.
2. It asks for a **different behaviour**: a verb the other countries do not ask for.
3. It changes **what you pack or when you move**.
4. It is **told in one line on arrival and shown before it bites**. Slow, never shut.
5. **No new meter** where the Wake, the weather or the lantern can carry it.
6. It **grows from what the country already says** (its line, its beast, its lord, its scenes).
7. It can be read and played on a **phone**, one tap at a time.

### 5.2 How the panel was run
- **A first brainstorm** gave one lead idea and one or two others for each country: 18 ideas.
- **Round 1, five agents, each with a lens:** emergent rules; the world and its story; what the player feels; mechanics borrowed from other games; the cheapest change on a phone. Each gave three new ideas a country and was told not to repeat the first brainstorm. 105 ideas.
- **The ballot:** all of those, with near-duplicates merged so they would not split a vote. 90 ideas, 11 to 14 a country, with no names on them. It is the appendix.
- **Round 2, five fresh agents, each in a seat:** the player, the phone, the world keeper, the long game, the builder. Each ranked three a country (3, 2 and 1 points; 15 is the most an idea can score) and could object to one.

### 5.3 The top three for each country

**The Greenwood**
1. **The birds leave one way** (9 points: first for the phone, the long game and the builder). At the gate each expedition the birds fly toward one of the three mid countries. On that side of the Greenwood, and in that country, steps wake the land half as much today. Next expedition it is another side. *Asks for:* going out a different way each time. *Risk:* may point a new player at a country too hard.
2. **A grave where you choose** (7: four judges, none first). Company dead lie in every country, each with a tag. Carry one home and dig anywhere in the Greenwood. The Hound will not cross a grave and the Wake does not rise on one. Forty names; safe ground grows where you bury. *Asks for:* bringing something home from every country. *Risk:* the dead become a currency.
3. **The wolves' truce** (6: first for the player and the world keeper). The wolves remember across expeditions. Kill none and they stand off, then shadow you, and turn the Hound at the wood's edge; kill them and packs grow. Food left at the graves, in time, brings Greymane to walk beside you. Killing Greymane ends it. *Asks for:* sparing what you could easily kill. *Risk:* softens the Hound; a companion is costly to build.

**The Emberwood**
1. **Break the charge** (8: first for the phone and the builder, second for the player). A rustantler on the map lowers its head and marks its line of hexes a turn ahead. Step off the line or behind a trunk and the charge breaks on an oak, a wall or another beast, and the fight starts with it thrown. A thrown stone turns it. *Asks for:* standing your ground, then stepping aside. *Risk:* lines under trees on a small map.
2. **The Sweeper's Round** (5: three judges, none first). One shrine each expedition shows freshly swept from afar. Leave something from your pack on the stone. Next expedition the next shrine on the round is swept, and the sweeper has cleared a path to a place you had not found. *Asks for:* giving to someone you never see. *Risk:* a vending machine if the return is only loot.
3. **The wood will burn** (4, tied with "Nothing moves until you take"; placed third because it had a first choice, and one objection against two). Leaf drifts can be lit; fire runs with the wind, drives guards off, leaves a quiet road of ash and burns what a chest held. *Asks for:* using the land as a weapon. *Risk:* the biggest build (the builder objected).

**The Drownmoor**
1. **Haul the chain** (6: first for the player). Chains and bubbles mark things sunk in the black water. Each tap hauls a length and brings up more; each haul also draws a ripple, or the moss humps, one hex nearer in plain sight. Cut loose with what is up, or pull again. *Asks for:* knowing when to let go. *Risk:* still a gamble, spread over several taps.
2. **The water comes up** (5: first for the phone). Low ground floods after rain and drains in dry spells. High water cuts off islands; low water uncovers causeways and the richest sunken places. *Asks for:* reading the sky and timing the crossing. *Risk:* the builder objected: flooding ground breaks route planning and the remembered map.
3. **Root to root** (4: three judges). A lurk cannot take hold of you among dead trees. On open moss and in water it can. Tree hexes are marked as sure footing and routes prefer them. *Asks for:* crossing in short dashes. *Risk:* trees too sparse or too thick by seed.

**The Barrow Downs**
1. **He counts what you take** (8: first for the phone and the builder, second for the player). Every mound you rob adds one to the Barrow King's attack, for good, until he falls. His barrow's pin carries the tally from the first mound on. *Asks for:* facing the lord first, or robbing with the price in view. *Risk:* a lord fought first may be beyond a new player.
2. **Close the mound again** (6: first for the world keeper and the long game). A robbed mound is held again next expedition. Carry back what its heart gave you, or bury a relic or piece of gear of your own, and turf the door shut. It stays shut, its ground sleeps, and one seat at the King's court stays empty. *Asks for:* giving loot back. *Risk:* it stings unless a thinner court is felt.
3. **The dead answer a broken door** (5: first for the player). Opening a mound calls the keeper of every mound within four hexes. They walk to it in plain view and stand there a dozen turns. Open the poor one, slip away, and rob its neighbours. *Asks for:* choosing which door to open first. *Risk:* the world keeper objected: it breaks "guards hold their sites".

**The Ashen Waste**
1. **The crust bears you once** (6: first for the phone and the long game). Ground you have crossed this expedition shows cracked and dull red. Step on it again and you go through to the embers and lose health. Ash settles it by the next expedition. *Asks for:* never retracing; planning a loop. *Risk:* the world keeper objected: it turns the promise about walked ground upside down. It also fights the dash for shelter.
2. **The Eyes Open** (5: first for the builder). Every chest and shrine here bears a closed eye. Open the site and the eye opens: for the rest of the expedition each step within four hexes of it wakes the land more. *Asks for:* choosing the order you open things, with home in mind. *Risk:* teaches opening nothing until the walk out.
3. **Write in the ash** (4: first for the world keeper). Write a mark you know in the ash where you stand, and that hex obeys: one mark turns cinderlings back, one makes the hex a shelter, one quiets your step. Feet scuff it out. *Asks for:* using what you have learned of the script. *Risk:* marks are few and slowly learned.

**The Pale Reach**
1. **Call into the white** (7: four judges; first for the builder). Snow hides sites until you are almost on them. Call out, and every buried roof within five hexes answers and is pinned; every rimewolf within eight answers too, and now knows where you are. *Asks for:* trading quiet for sight. *Risk:* hiding sites takes away sighting from afar.
2. **The tarns are glass** (5, tied for second; first for the phone). All water is ice. Step on and you slide in a straight line to the far shore: one tap, one turn. The landing hex is shown first. Beasts will not follow onto deep ice. *Asks for:* aiming a slide. *Risk:* pathfinding; some seeds have little water.
3. **Under it, more snow** (5, tied for second; first for the long game). Sites lie under the snow in layers: the Company's, the wardens' below, something older under that. Dig a layer now, slow and loud, or leave a fire burning on it and find it melted open next expedition. *Asks for:* starting something and coming back. *Risk:* dull taps; a lot of writing.

**The Gloamwood**
1. **Shut the lantern** (8: first for the player and the world keeper). A button shuts the lantern. Dark, you see only what glows by itself and a beast must be beside you to notice. Lit, you see as usual and moths and wisps come. Chests and shrines need light, so each is a quick theft. *Asks for:* going dark. *Risk:* a dark map on a phone.
2. **Rings that open elsewhere** (6: first for the phone). Rings of caps stand in pairs. Step into one and you step out of its twin, perhaps across the wood, perhaps in another country. The first time is blind; after that the map draws the link. *Asks for:* stepping into the unknown once. *Risk:* free travel could gut the Wake's cost of distance.
3. **Shut the painted eyes** (4). Six shrines' eyes are painted open. Scrub one shut and the lights in a wide ring go down for good: the Wake climbs slowly there and the Moth never comes, but sites no longer show from afar. *Asks for:* changing the wood for good, at a price. *Risk:* lasting dark may hide what is not yet found.

### 5.4 Each seat's first choice

| | Player | Phone | World keeper | Long game | Builder |
|---|---|---|---|---|---|
| Greenwood | The wolves' truce | The birds leave one way | The wolves' truce | The birds leave one way | The birds leave one way |
| Emberwood | The wood will burn | Break the charge | The same week again | A brand from the Burning Oak | Break the charge |
| Drownmoor | Haul the chain | The water comes up | The moor breathes | Walk light | The mist thickens as it wakes |
| Barrow Downs | The dead answer a broken door | He counts what you take | Close the mound again | Close the mound again | He counts what you take |
| Ashen Waste | Warm ash | The crust bears you once | Write in the ash | The crust bears you once | The Eyes Open |
| Pale Reach | Six empty harnesses | The tarns are glass | One set of tracks | Under it, more snow | Call into the white |
| Gloamwood | Shut the lantern | Rings that open elsewhere | Shut the lantern | The map forgets this wood | The storm goes round the glow |

**Best on the whole ballot:** "The birds leave one way" for the long game and the builder; "The wolves' truce" for the player; "The tarns are glass" for the phone; "Close the mound again" for the world keeper.

### 5.5 What the vote says
- **Agreement is modest.** The highest score is 9 of 15. No idea was picked by all five. In the Drownmoor and the Pale Reach all five had a different first choice.
- **Cheap and plain won.** The phone and the builder agreed on three winners (the birds, the charge, the King's count). The player's first choice won only in the Drownmoor and the Gloamwood. For what a player would talk about, read the player's column.
- **Four of the placed ideas carry an objection:** the crust (walked ground), the broken door (guards hold their sites), the rising water and the fire (cost).
- **Little links one country to another.** Only "A grave where you choose" in the top three asks for something carried between countries, and only "The birds leave one way" sends the player sideways, which is the gap 2.5 measured.
- **The seven winners ask for seven things:** go out a new way; step aside; know when to let go; face the lord first; never retrace; call out; go dark.
- **Pairs the judges said ask for the same thing** (three or more judges each): watching a far light (the Drownmoor's false sites, the Gloamwood's false lights); never retracing (the crust, clean snow, ice that bears one crossing); spotting what changed on the map; sight shrinking with the Wake; a lure where you are not; weather that empties a lair; walking a round; laying the Company's dead to rest; Glow carried between fights. In none of these pairs did both ideas place.

### 5.6 The first brainstorm's lead ideas, and how they fared

| Country | Lead idea | Points | Place |
|---|---|---|---|
| Greenwood | The year still turns (a season each expedition) | 3 | Fourth; two objections (four looks for one country; ground that changes under the pathfinder) |
| Emberwood | The wood will burn | 4 | Third, tied |
| Drownmoor | The water comes up | 5 | Second |
| Barrow Downs | The dead have names | 2 | Sixth |
| Ashen Waste | The kilns want feeding | 0 | No vote |
| Pale Reach | One set of tracks | 3 | Fourth, tied |
| Gloamwood | Shut the lantern | 8 | First |

Each is in the appendix under its country.

---

## 6. For the owner to choose
1. Is "seven lands" the seven countries, or the ring of six lands and the Hollow?
2. Which country is the trial, and which of its three ideas goes in?
3. Should a country teach the next one's answer (the triangle) or its own?
4. Should Bleed stop being the cheapest answer to every lord? It means retuning six lords.
5. In the deep: more ruin scenes, or fewer rooms?
6. Is the shelf wanted, or is giving up a technique meant to cost something?
7. Should the sim readout and the prefer-the-unmet change go in a PR?

---

## 7. Limits
- **Bots, not people.** The seen-before table is 16 runs, the known table 24; single expeditions hold few scenes, so they are pooled. No playtest was made for any of this.
- **The three lab decks are not matched in strength.** The caster is weak throughout the deep; read each row of 2.4 across, not each column down. Why Bleed wins the lords was not looked into; long fights against large health pools is a guess.
- **Six worlds** for the counts in 2.1 and 2.2. A scene open to several kinds of site is counted under each in 2.6.
- **The technique split** in 4B was made by hand from the tags. Nothing was simmed with it, and 4C's marks are untuned drafts.
- **The patch** in 2.8 kept its memory in the sim, not in a save.
- **The judges are model agents told which seat to sit in.** They are not players, and five is a small panel. Two of the five seats (phone, builder) reward cheapness and plainness; a different panel would vote differently.
- **Each idea was judged on about fifty words.** None was costed, simmed or seen on a screen. The merging of the ballot was one editor's, and where several proposals became one entry the entry is broader than any one of them.
- **The outside pages** in section 3 were read through search extracts and a summarising tool. Forum posts are single opinions.

---

## 8. Tools used (local, not in the repo)
- `tools/sim/power.mjs` copied with two additions: `known` (the length of `progress.techniques`) in `buildOf`, and one record for each scene opened (id, place, kind of site, country, expedition) taken from `game.scene` after each action.
- A patched `systems/sites.js`: `used` in `siteEventOf` and `met` in `roomsThatFit` take every scene recorded or met in the world.
- Scripts that count sites and rooms by country and list techniques by tier and tag.
- The battle lab as it stands.

All can be rebuilt from this description.

---

## 9. Sources
- Koster, A Theory of Fun (slides): https://www.raphkoster.com/gaming/atof/theoryoffun.pdf
- Elden Ring side dungeons: https://comicbook.com/gaming/list/5-problems-elden-ring-2-needs-to-fix-to-truly-surpass-the-original/ and https://screenrant.com/elden-ring-repeated-bosses-dungeons-fights-bad-repetitive/ and https://steamcommunity.com/app/1245620/discussions/0/3183486955461681051
- Dead Cells level design: https://www.gamedeveloper.com/design/building-the-level-design-of-a-procedurally-generated-metroidvania-a-hybrid-approach-
- Hades level design: https://kotaku.com/hades-level-design-is-less-random-than-it-seems-1845254545
- Into the Breach: https://en.wikipedia.org/wiki/Into_the_Breach and https://www.pcgamer.com/uk/into-the-breach-preview
- Darkest Dungeon regions: https://darkestdungeon.gamepedia.com/Expeditions_Guide ; its grind: https://rpgamer.com/review/darkest-dungeon-review/
- Subnautica: https://feedme.design/designing-with-depth-how-subnautica-turns-the-ocean-into-its-greatest-threat and https://gamedeveloper.com/design/why-you-should-care-about-subnautica
- Tears of the Kingdom caves: https://zeldawiki.wiki/wiki/Cave
- Spelunky level feelings: https://spelunky.fandom.com/wiki/Level_Feeling/HD
- Progression, horizontal and vertical: https://gamedeveloper.com/design/the-fundamentals-of-game-progression and https://massivelyop.com/2025/04/03/vague-patch-notes-whats-so-hopeless-about-horizontal-progression-in-mmos/

---

## 10. Appendix: the whole ballot

All 90 ideas put to the panel, in the order they were on the ballot. Each: its id and name, the points it took (of 15) and any objection, the behaviour it asks for, how it works, and its main risk. An idea with no points took no vote.


### The Greenwood
- **GW1. The wolves learn your road.** (1 point) *Verb:* vary your way out; rest a worn road. *How:* Set out over the same ground expedition after expedition and a pack lies up on that road, its prints shown at setting out and the pack seen from afar. Go round over fresh ground or fight through. A road rested an expedition or two is forgotten. *Risk:* taxes the cheap walked road the game teaches.
- **GW2. The year still turns.** (3 points; objected to by the world keeper and the builder) *Verb:* come back at the right time. *How:* Only here, each expedition sets out in the next season. Spring floods shut fords; summer doubles forage; winter freezes water so it can be walked and shows tracks. Some places are only reached in one season. *Risk:* four looks for one country.
- **GW3. The Grove by the Graves.** (no points) *Verb:* carry a living cutting home and plant it. *How:* Each other country gives one cutting. Planted by the dogs' graves it grows each expedition and gives its country's gift as you set out. A cutting carried dies if the Wake reaches Surging. *Risk:* becomes one more upgrade list at home.
- **GW4. Carrion draws the pack.** (no points) *Verb:* kill in one place to empty another. *How:* A beast killed on the map leaves a carcass. Crows circle it, seen from far, and every wolf within eight hexes goes there and feeds for a dozen turns, leaving its ground empty. *Risk:* makes fighting pay twice for players already too strong.
- **GW5. The birds leave one way.** (9 points) *Verb:* go out by the side the birds chose today. *How:* At the gate each expedition the birds fly toward one of the three mid countries. On that side of the Greenwood, and in that country, steps wake the land half as much today. Next expedition it is another side. *Risk:* may point a new player at a country too hard.
- **GW6. The wolves' truce.** (6 points) *Verb:* spare the wolves, and the lord. *How:* The Greenwood's wolves remember across expeditions. Kill none and they stand off, then shadow you, and turn the Hound at the wood's edge; kill them and packs grow and notice sooner (a ration at a rent post pays for one). Food left at the graves, in time, brings Greymane to walk beside you. Killing Greymane ends it for good. *Risk:* softens the Hound; gives up the lord's trophy; a companion is costly to build.
- **GW7. Fallow ground.** (2 points) *Verb:* rest one side of the wood for a whole expedition. *How:* A spent site here comes back with a new scene only if you stayed six hexes clear of it for a whole expedition. Pass near and it stays spent. Its pin shows whether it is resting. *Risk:* the scene pool is small, so renewed sites may repeat.
- **GW8. A grave where you choose.** (7 points) *Verb:* bring the Company's dead home and bury them. *How:* Company dead lie in every country, each with a tag. Carry one home and dig anywhere in the Greenwood. The Hound will not cross a grave and the Wake does not rise on one. Forty names; safe ground grows where you bury. *Risk:* makes the dead a currency; safe ground may spread too far.
- **GW9. The birds tell.** (2 points) *Verb:* watch the canopy; choose grass or wood. *How:* Birds rise from the trees where something moves beyond your sight, and from the trees you walk under, where beasts then notice you from further. *Risk:* a small tell on a small map.
- **GW10. The road home stays awake.** (no points) *Verb:* come home by a road you can spare. *How:* Ground you crossed coming home at Surging or above stays Stirring next expedition, drawn as flattened grass. Beasts notice sooner there, but its emptied sites have turned over and pay more. Take it, or set out another way. *Risk:* reads as a penalty for getting home alive.
- **GW11. Walking the bounds.** (no points; objected to by the player and the long game) *Verb:* walk the old round, stone to stone, in order. *How:* Low stones ring the Greenwood. Touch each in turn within one expedition and Greenwood ground hardly raises the Wake, then and for a few expeditions after. Greymane walks the same round the other way. *Risk:* a chore owed before every real trip.
- **GW12. Something has moved.** (no points; objected to by the phone) *Verb:* notice what differs from the map you remember. *How:* Each expedition a few walked hexes differ from your remembered map: a stone standing that lay, a door ajar, crows over a site that turned over. Tap the odd hex to search it. Nothing is lost by missing one. *Risk:* small differences are hard to see on a phone.

### The Emberwood
- **EM1. Break the charge.** (8 points) *Verb:* stand until it commits, then step aside. *How:* A rustantler on the map lowers its head and marks its line of hexes a turn ahead. Step off the line or behind a trunk and the charge breaks on an oak, a wall or another beast: the fight starts with it thrown. A thrown stone turns it. Stay in the lane and you start struck. *Risk:* lines are hard to read under trees on a small map.
- **EM2. The same week again.** (3 points) *Verb:* learn one route by heart; decide whether to end it. *How:* Every expedition the wood is the same week: the same scenes, finds and guards on the same hexes, whole again; insight is paid only once. Only the Hart moves, a notch nearer your way in each visit. Kill it and the week ends: nothing here comes back. *Risk:* supplies can be farmed; feeds early power.
- **EM3. Dry leaves are loud.** (3 points) *Verb:* wait for rain, then walk your own trail. *How:* On dry leaves you are noticed two hexes sooner. Rain soaks them silent. Leaves you have trodden this expedition stay crushed and quiet, so the way back is safe; next expedition they have fallen again. The coming weather is told at the border. *Risk:* no button to wait for rain; players may push through.
- **EM4. The wood will burn.** (4 points; objected to by the builder) *Verb:* set fire, and mind the wind. *How:* Leaf drifts are fuel. With a torch, ember stone or a brand you can light one; fire runs with the wind along the drifts and burns out. It drives guards off, clears a quiet road of ash, and burns what a chest held; it can catch you. *Risk:* the biggest build; needs a wind; must stay readable.
- **EM5. The Sweeper's Round.** (5 points) *Verb:* leave a gift for someone you never see. *How:* One shrine each expedition shows freshly swept from afar. Leave something from your pack on the stone. Next expedition the next shrine on the round is swept, and the sweeper has cleared a path through the leaves to a place you had not found. *Risk:* a vending machine if the return is only loot.
- **EM6. Nothing moves until you take.** (4 points; objected to by the world keeper and the long game) *Verb:* walk and pin everything, then open only the best. *How:* It is always the last week, so walking wakes nothing here. Opening a site wakes the land three times as much. Map the whole wood for free; choose the two or three doors worth it. *Risk:* a free road to the deep countries weakens the Wake.
- **EM7. A brand from the Burning Oak.** (3 points) *Verb:* carry a live flame across country, out of the rain. *How:* Light a brand at the Oak. It fills your off-hand and dies in rain or deep water; the coming weather is shown. Carried to a cold shrine in any country it lights the lamp there for good, and your lantern fills at it. *Risk:* needs a forecast; a rained-out brand feels like bad luck.
- **EM8. The wood keeps hours.** (no points; objected to by the phone) *Verb:* learn its timetable; wait in a hide for the right hour. *How:* The Emberwood does the same things every expedition, keyed to the Wake's bands: at Stirring the herd waters, at Restless the stags gather at the Oak and leave their sites open. Hunters' hides let you watch and notch what you saw; the Red Hart is only met by waiting at one. *Risk:* players may never notice the pattern.
- **EM9. The fall thickens with the Wake.** (no points) *Verb:* come late, when the leaves fall thickest. *How:* Each Wake band brings the leaves down harder: sight and noticing both shorten a hex a band, for you and for beasts. At Surging you pass packs at arm's length but find sites only by walking onto them. *Risk:* undoes the Wake's threat in one country.
- **EM10. Something left on the bough.** (no points) *Verb:* give up a carried thing before going in. *How:* Hunters' trees at the wood's edge hang with knives, cups, a shoe. Hang a thing of your own and the wood owes you one: the next charge or gamble here goes your way. All of it waits in the Oak when the Hart falls. *Risk:* players hoard; the luck must be felt.
- **EM11. Fattening for no winter.** (no points) *Verb:* drop food to draw beasts off, or together. *How:* Every beast here is eating for a winter that never comes. Leave food on a hex: beasts nearby, guards too, go to it and eat for a few turns, leaving their sites. Two kinds at one bait fight each other. *Risk:* food is also healing; a strong player has plenty.
- **EM12. The leaves bury.** (no points; objected to by the player) *Verb:* sweep what you want kept; look again after a storm. *How:* A site sighted here is lost under leaf-fall after a time unless you sweep it, as someone swept the stone. A storm uncovers new ones. *Risk:* upkeep as a chore.
- **EM13. The burner's round.** (no points) *Verb:* find the smoke; cover it or let it burn. *How:* Thin smoke shows where a fire sleeps under the leaves. Cover it with turf as you pass, or leave it. By your next visit a fire left has burned a black clearing: quick bare ground, with what the leaves hid laid open or lost. *Risk:* smoke is easy to ignore.

### The Drownmoor
- **DR1. Walk light.** (3 points) *Verb:* leave most of what you carry at the edge. *How:* The moss bears a light traveller. Laden, or in heavy mail, you break through: more Wake, slower water, and a lurk's hold lasts longer. Stilt huts and dead trees keep what you hang there, for good, through a fall too. The pack says only "light" or "laden". *Risk:* sorting a pack on a phone is fiddly; shedding loot feels bad.
- **DR2. The water comes up.** (5 points; objected to by the builder) *Verb:* read the sky and time the crossing. *How:* Low ground floods after rain and drains in dry spells, a few hexes at a time. High water cuts off islands; low water uncovers causeways and the richest sunken places. The route preview says what will be under water. *Risk:* being cut off must be seen coming.
- **DR3. The moor breathes.** (3 points; objected to by the player and the phone) *Verb:* time each step to the breath; spot the odd one. *How:* Every few turns the whole moor breathes: moss rises, then sinks, in time. Step onto rising moss and it bears you; sinking moss holds you a turn. A hump that breathes out of time is not moss. *Risk:* counting beats on every step could tire.
- **DR4. Haul the chain.** (6 points) *Verb:* pull turn by turn; let go in time. *How:* Chains and bubbles mark things sunk in the black water. Each tap hauls a length and brings up more; each haul also draws a ripple, or the moss humps, one hex nearer in plain sight. Cut loose with what is up, or pull again. *Risk:* still a gamble, only spread over several taps.
- **DR5. Root to root.** (4 points) *Verb:* cross open moss in short dashes, tree to tree. *How:* A lurk cannot take hold of you while you stand among dead trees. On open moss and in water it can, and lurks are humps seen only from two hexes. Tree hexes are marked as sure footing and routes prefer them. *Risk:* trees may be too sparse or too thick by seed.
- **DR6. The tree that was not there.** (2 points) *Verb:* check the land against your map for what changed. *How:* Your map keeps every dead tree. Each expedition one willow stands where none stood: Old Sallow, who drifts a hex whenever you wade. Find the tree the map does not know, then give it room or hunt it. *Risk:* one changed tree is hard to spot on a small map.
- **DR7. The Company's barge.** (3 points) *Verb:* pole a boat; choose where to leave it. *How:* One barge went aground. Refloat it and pole it: afloat you take no steps, so the Wake does not rise, but you move a hex in two turns and cannot flee a fight. It stays wherever you tie it, this expedition and after. *Risk:* one boat left in the wrong place; could stop the clock.
- **DR8. The moor takes what stands still.** (no points) *Verb:* never end a leg on wet ground. *How:* Wet ground bears you while you move. Stop on it and you sink to the ankle; a second turn and you are held: the next step costs health and a fight begun there starts in a hold. Throw, camp and fight from dry ground. *Risk:* travel stops on its own; a forced halt feels unfair.
- **DR9. Lights that are not sites.** (no points; objected to by the world keeper) *Verb:* watch a far light before walking to it. *How:* Some sites sighted from afar on the moor are wisp-lights. A true site holds still; a false one sways a hex when watched for a turn, and leads onto lurk moss. Watching costs a turn; trusting costs the walk. *Risk:* breaks trust in sighting, the game's core promise.
- **DR10. The mist thickens as it wakes.** (3 points) *Verb:* climb and pin while Quiet, then walk from memory. *How:* Each Wake band above Quiet takes a hex off your sight here, and off what hunts you. Pins stay. So the looking comes first, while you can see, and the taking after, half blind. *Risk:* two hexes of sight late on may feel unfair.
- **DR11. Probe before you step.** (no points) *Verb:* carry stones; test the moss. *How:* A mirelurk is a hump of moss until it opens its eyes. A thrown stone wakes it from three hexes off, so you can go round or choose the ground. *Risk:* throwing a stone at every hump is tedious.
- **DR12. Causeways.** (1 point; objected to by the long game) *Verb:* build a dry road and keep it. *How:* Lay deadfall across a ford or pool and it stays for good: a dry way that the water and the lurks do not take. Wood has a use, and the moor fills with your roads. *Risk:* once built, the country is solved.

### The Barrow Downs
- **BD1. Fog empties the mounds.** (3 points) *Verb:* choose clear weather to cross, fog to rob. *How:* When fog comes down the dead leave their mounds and walk the open down, each seen going out and turning for home. Mounds stand open and unfought; the heather between is full of wights. The weather line says when fog is due. *Risk:* needs a forecast, or the fog is only luck.
- **BD2. The dead have names.** (2 points) *Verb:* read before you take. *How:* Each mound was closed with a name, cut on a stone on high ground nearby. Read it, say it at the mound, and its dead lie quiet: a room is yours with no fight. Rob it unnamed and what gets up follows you until you leave the Downs or give the thing back. *Risk:* could become a matching chore.
- **BD3. Close the mound again.** (6 points) *Verb:* give something up to shut a grave for good. *How:* A robbed mound is held again next expedition. Carry back what its heart gave you, or bury a relic or piece of gear of your own, and turf the door shut with a digger's spade. It stays shut, its ground sleeps, and one seat at the King's court stays empty. *Risk:* handing loot back stings unless a thinner court is felt; eleven mounds may be a chore.
- **BD4. The wind has a side.** (1 point) *Verb:* come at everything from downwind; choose where noise will carry. *How:* The wind blows one of six ways and the heather leans to show it. What is downwind of you notices you sooner, upwind later. A fight's noise carries downwind and opens every mound within four hexes. *Risk:* guards never notice, so it may matter rarely.
- **BD5. He counts what you take.** (8 points) *Verb:* face the lord first, or rob knowing the price. *How:* Every mound you rob adds one to the Barrow King's attack, for good, until he falls. His barrow's pin carries the tally from the first mound on. Come to him fresh into the Downs and he is at his weakest. *Risk:* a lord fought first may be beyond a new player.
- **BD6. What falls here gets up.** (3 points) *Verb:* finish every kill properly, or burn it. *How:* Anything you put down on the Downs lies marked where it fell and rises as a wight later, unless a spell, fire or a heavy blow ended it, or you spend a fire flask on the body. A sloppy road out is a guarded road home. *Risk:* decks without fire or weight pay a steady tax; bodies clutter the map.
- **BD7. The dead answer a broken door.** (5 points; objected to by the world keeper) *Verb:* choose which mound to open first. *How:* Opening a mound calls the keeper of every mound within four hexes. They walk to it in plain view and stand there a dozen turns, and their own mounds lie unheld. Open the poor one, slip away, and rob its neighbours while they are out. *Risk:* breaks "guards never leave"; skipping guards skips mastery.
- **BD8. Walk the round.** (1 point; objected to by the long game) *Verb:* circle a mound without a break to close it. *How:* Walk every hex round a mound in one unbroken circuit and it is closed for good, as the wardens closed them: its dead lie still and the Wake settles. Nothing is taken. A wight crossing your ring before it joins breaks it. *Risk:* six careful taps for no loot may feel like a chore.
- **BD9. Your own dead get up.** (no points; objected to by the builder) *Verb:* leave before you are weak; come back for yourself. *How:* Fall on the Downs and the nearest mound takes your remains. Next expedition what rises there wears your relics and plays your techniques. The Company's mounds show it first: their dead fight with Company cards. *Risk:* only bites after a fall, which strong players seldom have.
- **BD10. Kneel with the stones.** (1 point; objected to by the player) *Verb:* kneel still in the open while they pass. *How:* When the Wake climbs a band a horn sounds and the dead walk in file to the King. Tap yourself to kneel: they pass you as one more stone. Each turn kneeling wakes the land a little; kneel too long and rising costs health. *Risk:* holding still may feel like waiting, not playing.
- **BD11. Open down.** (no points; objected to by the phone) *Verb:* move from mound to mound. *How:* On the open down you are seen as far as you see. Mounds are the only cover: stand behind one and nothing beyond it notices you. *Risk:* line-of-sight rules are hard to read on a phone.

### The Ashen Waste
- **AW1. Walking charges.** (3 points) *Verb:* lead an enemy to where you want it to burst. *How:* A cinderling that sees you follows slowly, stoking as it comes. Where it falls, or when a thrown stone hits it, it bursts on the map: black glass beside it cracks open, a sealed site opens, beasts beside it burn. Lead one to a guarded ruin and it joins that fight against the guard. *Risk:* leading a follower is slow; its own fights go unfought.
- **AW2. The kilns want feeding.** (no points) *Verb:* carry something in and give it up. *How:* Cold kilns stand in the Waste's ruins. Feed one with fuel and loot hauled from other lands and it burns for good: a safe place (camp without Wake, storm shelter, insight secured) that burns gear into a better piece, or a relic's catch off. *Risk:* must not be a better Armoury; the haul must not be a slog.
- **AW3. Warm ash.** (3 points; objected to by the phone) *Verb:* read the ground's warmth and work out the safe hexes. *How:* Live ground lies under some ash and looks like the rest. The hex you stand on reads cool, warm or hot by how many neighbours are live; a thrown stone hisses on it; rain makes it steam and cools it. Stepping on it costs health. *Risk:* auto-routing must respect what you worked out.
- **AW4. The Eyes Open.** (5 points) *Verb:* choose the order you open things, with home in mind. *How:* Every chest and shrine here bears a closed eye. Open the site and the eye opens: for the rest of the expedition each step within four hexes of it wakes the land more. Leave yourself a blind road home. *Risk:* teaches players to open nothing until the walk out.
- **AW5. Quench it.** (no points) *Verb:* carry water in; put out what is still hot. *How:* A glow under the ash shows what is still hot: a seam, a red chest, a cinderling asleep. Pour a skin of water on it and it goes cold for good, with no fight and no burn. Water comes from rain or the Drownmoor. *Risk:* water is a new thing to carry.
- **AW6. Cinderlings come to heat.** (no points) *Verb:* light a fire where you are not. *How:* Cinderlings feel heat, not movement. Cold, you pass them at two hexes. A torch or ember stone carried, a Burn played, or your camp fire draws every one within six, guards too, until it dies. Spend your camp as bait. *Risk:* the one camp is precious; bait may never beat rest.
- **AW7. Write in the ash.** (4 points) *Verb:* write a mark you know where you stand. *How:* The ground has not been told; tell it. Write a known mark in the ash and that hex obeys: one mark turns cinderlings back, one makes the hex a shelter, one quiets your step. Feet scuff it out. *Risk:* marks are few and slowly learned.
- **AW8. The crust bears you once.** (6 points; objected to by the world keeper) *Verb:* never retrace; plan a loop before you step. *How:* Ground you have crossed this expedition shows cracked and dull red. Step on it again and you go through to the embers and lose health. Here the walked road is the bad one. Ash settles it by the next expedition. *Risk:* fights the dash for shelter in a Wakestorm.
- **AW9. Nothing here to eat.** (3 points) *Verb:* stock up in another country before coming in. *How:* No food, herbs or potions are found or gathered anywhere in the Waste. Its sites hold iron, stone and insight, and more of them. What heals you is what you carried in, so the pack sets how long you stay. *Risk:* a plain tax if the richer finds mean little.
- **AW10. The Kiln keeps shifts.** (no points; objected to by the player) *Verb:* work between the whistles; mask up or hole up. *How:* On shift the ash lifts toward the Kiln's flue: sight closes, breath costs health without the mask, iron is too hot to open. Off shift the Waste lies still. The whistle follows the weather's clock, so it can be forecast. *Risk:* waiting for off shift is dead time.
- **AW11. Hotter the longer it runs.** (2 points) *Verb:* turn and meet what hunts you at once. *How:* A cinderling that has seen you grows hotter each turn it chases you, and its mark on the map brightens. Meet it at once and it is cold. Run, and it arrives white-hot and bursts harder. *Risk:* punishes fleeing, the habit every other country teaches.
- **AW12. Walked ground has been told.** (2 points; objected to by the long game) *Verb:* draw cold lines and fight on them. *How:* Ground you have walked knows the fire is out and shows grey for good. A cinderling crossing it dims: it notices later and comes to the fight unstoked. Walk a ring round a site before opening it. *Risk:* after a few expeditions the whole Waste is tame.
- **AW13. The people on the road.** (2 points) *Verb:* lead fights away; leave the dead standing. *How:* Ash people line the old roads, the quiet quick way through. Wind fells them, and the only wind is yours: a fight, a spell or a burst within two hexes. One felled is gone for good and the road less quiet. *Risk:* you cannot always choose where a fight happens.
- **AW14. Cross it underneath.** (no points; objected to by the builder) *Verb:* travel under the land; dash between vents. *How:* The Waste has the most caves, and they link underneath. The surface is open with no shelter; below is dark and cool. You cross by cave and come up at vents. *Risk:* a big build; the surface goes unused.

### The Pale Reach
- **PR1. The tarns are glass.** (5 points) *Verb:* aim a slide; pick where you will stop. *How:* All water here is ice. Step on and you slide in a straight line to the far shore or until rock stops you: one tap, one turn, the Wake of one step. The landing hex is shown first. Beasts will not follow onto deep ice. *Risk:* pathfinding must handle slides; some seeds have little water.
- **PR2. One set of tracks.** (3 points) *Verb:* follow a trail, and cover your own. *How:* Snow keeps tracks. Theirs show where beasts went; yours bring the rimewolves; snowfall wipes both. One old trail crosses the whole country from cold camp to cold camp, and where it ends is the country's secret. *Risk:* the trail must not be a corridor.
- **PR3. The lantern is your warmth.** (2 points) *Verb:* keep the lantern lit; stop at fires. *How:* In the snow Glow carries between fights and every dozen steps takes one. At none, the next fight starts Chilled. Attack and Guard build it back; so do a camp fire and the breathing cave. The weapon's skill now costs you the road. *Risk:* rewards seeking fights.
- **PR4. When the snow comes down.** (no points) *Verb:* read the sky; be inside when it blows, or raid the den. *How:* Storms come often here and are forecast. In one you see two hexes and steps wake double; inside a ruin or cave it does not touch you. And Old Winter keeps the White Den only in clear weather: in snowfall he hunts the open Reach and the den stands empty. *Risk:* needs a forecast; stalling for weather costs Wake.
- **PR5. The Company's sledge.** (2 points; objected to by the player) *Verb:* drag a heavy prize home, slowly and in plain view. *How:* Sledges lie at the Company's buried camps. One carries what a pack cannot: strongboxes, a camp's stores, old remains. Dragging it wakes the land faster and it cannot cross rough ground. Drop it to fight or run; it waits where you left it. *Risk:* many slow taps of hauling.
- **PR6. Waiting for you to lie down.** (no points) *Verb:* stay well; turn home before you weaken. *How:* White wolves gather behind you, one more for each site you open, and sit when you stop. They never close while you are well. Below half health they stand up; lower, they come. Healing sits them down again. *Risk:* a second leash beside the Wake.
- **PR7. Clean snow is quiet.** (1 point; objected to by the world keeper and the long game) *Verb:* never retrace; come home by a different way. *How:* Land under unbroken snow does not hear you: a step onto clean snow raises no Wake. A step in any tracks, yours included, costs double. Snowfall between expeditions makes it clean again. So you loop. *Risk:* reverses the walked-ground rule; may make the Reach cheap.
- **PR8. Under it, more snow.** (5 points) *Verb:* dig down by layers, or leave a fire burning. *How:* Sites lie under the snow in layers: the Company's a yard down, the wardens' below, something older under that. Dig a layer now, slow and loud, or leave a fire burning on it and find it melted open, green and safe, next expedition. *Risk:* digging can be dull taps; a lot of writing.
- **PR9. Call into the white.** (7 points) *Verb:* trade quiet for sight: call, then read the echoes. *How:* Snow hides sites until you are almost on them. Call out, and every buried roof within five hexes answers and is pinned; every rimewolf within eight answers too, and now knows where you are. One tap, some Wake. *Risk:* hiding sites removes sighting from afar.
- **PR10. Six empty harnesses.** (3 points; objected to by the builder) *Verb:* commit to long straight runs; plan your lines. *How:* A sledge stands at the Reach's edge, its six traces pulled tight by nothing. Tap a direction and it runs straight over open snow, for one step's Wake, until trees, a site or a drop stops it. The dogs tire after a few runs. *Risk:* new movement and camera work; overshooting a site.
- **PR11. Loud brings the snow down.** (no points; objected to by the phone) *Verb:* fight quietly under slopes, or bury your hunters. *How:* A Loud card played beside high ground slides the snow one ring downhill when the fight ends. It buries packs, tracks and unopened sites alike; a buried site takes a turn and some Wake to dig. Loaded slopes are drawn ribbed. *Risk:* punishes spell decks, or makes avalanche machines.
- **PR12. Cairns for the Company.** (2 points) *Verb:* spend your stones to mark the dead. *How:* Raise a cairn over any Company camp you find, for three stones. It stands for good and shows from far off through snow and fog. The land wakes less along a line of them. Stones given to the dead are not thrown. *Risk:* reads as a discount, not as respect.
- **PR13. Ice bears one crossing.** (no points) *Verb:* cross once, and plan a different way home. *How:* Frozen water holds you once, then breaks behind you until the next storm mends it. Packs and the Hound must go round. Wading the broken water works, but the next fight starts Chilled. *Risk:* the route planner must explain why the known way home is gone.
- **PR14. Make your stand in a gap.** (no points) *Verb:* run to a narrow place before the pack arrives. *How:* Rimewolves come in twos and threes. Fight them on a hex hemmed by cliff or deep water and only the foremost can reach you. Such hexes are marked while a pack hunts you. *Risk:* open snow may hold too few narrow places.

### The Gloamwood
- **GL1. A light where you are not.** (3 points) *Verb:* make a lure, then go the other way. *How:* Everything here goes to the brightest light it can see. A stone thrown at a cap makes it flare for some turns; Glow poured into a cap blazes; a camp fire left burning shows the land round it. Beasts in sight walk to it. *Risk:* a cheap lure could make packs harmless.
- **GL2. Shut the lantern.** (8 points) *Verb:* go dark. *How:* A button shuts the lantern. Dark, you see only what glows by itself and a beast must be beside you to notice. Lit, you see as usual and moths and wisps come. Chests and shrines need light, so each is a quick theft. Brushed caps leave spores that glow on you for a while. *Risk:* a dark map on a phone.
- **GL3. The door heals shut.** (2 points) *Verb:* get in, take little, get out in time. *How:* Great caps wall in the richest chests. A blade cuts a door in a turn; it begins to heal at once, narrowing each turn in plain sight. Each thing taken inside costs a turn. Leave in time, or cut your way out and pay in health. *Risk:* a closing door is a countdown; needs walls that block.
- **GL4. Shut the painted eyes.** (4 points) *Verb:* put the wood's lights out, shrine by shrine. *How:* Six shrines' eyes are painted open. Scrub one shut, slow work, and the lights in a wide ring go down for good. There the Wake climbs slowly and the Moth never comes, but nothing glows, so sites no longer show from afar. *Risk:* lasting dark may hide sites not yet found.
- **GL5. More light than is safe.** (1 point; objected to by the long game) *Verb:* overfill the lantern while the Moth circles nearer. *How:* Glowing growth fills the lantern past five here. Each Glow over five is yours to spend in any country, but the Pale Moth, seen circling on the map, flies one ring closer for each. Get out of the wood overfull if you can. *Risk:* extra Glow makes a strong player stronger.
- **GL6. Caps nobody has named.** (no points) *Verb:* try unknown caps to learn what each does. *How:* Caps come in colours; what each does is fixed by the world and unknown until tried. Crushed, a cap acts on the hexes round you: sleep, light, a healing breath, a bloom of spores. Once tried, the journal names it for good. *Risk:* more items where loot already means little.
- **GL7. The storm goes round the glow.** (3 points) *Verb:* bring on the Wakestorm here, on purpose. *How:* The Wakestorm goes round what glows. Every cap-forest hex here is shelter. The storm still kills the beasts the Wake brought and settles the land, so this is where you push past Surging on purpose. *Risk:* the Wakestorm stops being a threat here.
- **GL8. What the lantern holds, shines.** (no points) *Verb:* spend your Glow before leaving a fight. *How:* Here Glow carries out of a fight and into the next. Each point lets you see a hex further and be seen a hex further; at five the moths gather. Leave dark and unseen, or bright and ready. *Risk:* a map rule set inside fights is easy to miss.
- **GL9. The map forgets this wood.** (3 points; objected to by the player, the world keeper and the builder) *Verb:* steer by lights you know, not by the map. *How:* The caps grow back over your road. Here alone walked ground is not kept: the fog closes behind you. Only shrines you have found stay on the map, each seen glowing from far off. *Risk:* breaks the promise that walked ground is kept.
- **GL10. False lights.** (no points) *Verb:* watch a far light before you walk to it. *How:* Chests glow here and are pinned from six hexes away. So is every wisp and gloamcap at rest, with the same pin. A chest's light is steady; a living one dims every other turn. One step, one look, then choose. *Risk:* a dimming pin is a small tell on a phone.
- **GL11. Wisps drink the lights out.** (no points) *Verb:* lead a wisp to the light you want gone. *How:* A wisp drifts to the brightest light near it and drinks it: a grove goes dark for the expedition, a lantern loses its Glow. Dark ground hides whoever stands on it. Walk a wisp to a lit crossing, then leave it. *Risk:* herding one drifting beast may be too slow.
- **GL12. Rings that open elsewhere.** (6 points) *Verb:* step into a ring to learn its twin. *How:* Rings of caps stand in pairs. Step into one and you step out of its twin, perhaps across the wood, perhaps in another country, with spores on you. The first time is blind; after that the map draws the link. *Risk:* free travel could gut the Wake's distance cost.
- **GL13. Never quite day.** (no points; objected to by the phone) *Verb:* read the wood's pulse; climb to see the sky. *How:* Under the caps the Wake's word is not shown. The wood's lights beat together instead, slow when the land is Quiet, quick as it wakes. Climb a great cap or a lookout to read the word again. *Risk:* hiding the one clock may feel unfair.
- **GL14. Paint with light.** (no points) *Verb:* place light where you want it. *How:* Glowing paste from the caps marks a trail you can follow in the dark, or wakes a painted eye. Light is something you put down and leave. *Risk:* a small idea; easy to ignore.
