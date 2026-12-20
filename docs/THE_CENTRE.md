# The Six Lands and the Centre

**Status:** Draft (2026-11-29), not approved. Built so far (2026-11-30): the first land's pass and its guardian, the Stair-warden (§4.1), in the world as it is: at the middle of the north-east edge of the present radius-85 map, with no second land behind it. See "The first guardian" in `TECHNICAL.md` for what was built and where it departs from this draft. The first land's sanctuary now stands by its south-west wall, across the map from the pass (§4.2 has later lands entered at their far rim, which is the same idea).
**Extends:** [`EXPLORATION_REWORK.md`](EXPLORATION_REWORK.md) §9.3 ("Lore and the centre") and the "chunk-based and expandable" long-term world of [`GAME_DESIGN.md`](GAME_DESIGN.md), which it replaces with a bounded one: seven large hexes.
**Keeps:** every rule of the Wake, sites, rooms, the script, research and battles as they are in the first land.
**Changes:** the present world becomes the first of six lands; its tools, anomalies and lore are dealt out across all six; the world gets an end.
**Decided (2026-11-29):** six lands round a central one; each land has its own sanctuary; the lands are crossed in a fixed order, anticlockwise; each pass is held by a guardian that must be beaten to cross, and no tool is needed for it.
**Still open:** §14, above all whether each land bends the Wake (§5) or only looks and plays differently.

---

# Part A — The six lands

## 1. The problem
The world has no shape beyond "further out is harder". Nine lore fragments point at a centre that can't be reached, the rim is a wall with nothing behind it, and after the Deep Frontier there is nowhere new to go. The game needs a destination and a long road to it.

## 2. The shape of the world
Seven large hexes: six lands in a ring, and the **Hollow** in the middle.

```
          ┌───────┐
      ┌───┤ Watch ├───┐
      │ Song      Thread │
      ├───┐ HOLLOW ┌───┤        anticlockwise:
      │ Sleep     Stone │        Stone → Thread → Watch →
      └───┤  Mouth ├───┘        Song → Sleep → Mouth → in
          └───────┘
```

- **Every land touches the centre.** One edge of each land's rim faces it, and from high ground in any land that horizon is the same: dark, with no skyline. It is sighted like a site, with one hint that never changes: "Nothing, where there should be hills."
- **Each land touches two others.** The edge to the next land is always the rim edge beside the dark one. Walking the ring anticlockwise keeps the centre on your left, and the wardens' rule for it is the first thing cut on every sanctuary stone: *keep the dark on your left hand.*
- **The order is fixed.** A pass opens only from the land before it. The first land has a pass on its other side too, shut from beyond (§4.4).
- **The player starts in the first land** knowing none of this. The Map shows one land until a pass is crossed; then it gains a second page, the ring, with the lands reached drawn in and the rest blank.

## 3. The lands
Each land is named for one of the six word marks, has its own sanctuary, its own three rings (tiers by distance from *its* sanctuary), one guardian on the way out and one tool to earn.

| # | Land | Mark | Country | The pass out | Its guardian (§4.1) | Its tool | Anomaly at home here | The company |
|---|---|---|---|---|---|---|---|
| 1 | **Stone** | ▲ | the world as built: grass, forest, hills, ruins | a cliff stair | the Stair-warden | Climbing rope | Stillwater | forty set out |
| 2 | **Thread** | ◊ | river country: braided water, causeways, reed beds | a tunnel | the Weaver | Lantern | Hollow Light | the first graves |
| 3 | **Watch** | ◬ | high moor and standing towers, long sight lines | a fog-choked gorge | the Watcher | Filter mask | Mirefog | the company splits |
| 4 | **Song** | ◈ | drowned forest, lakes with islands | a causeway over a strait | the Drowned Bell | Raft | Drift | the barges are lost |
| 5 | **Sleep** | ◡ | snow and bare rock, everything still | a high col | the Keeper of the Col | Climbing picks | all four, small | Hale goes on alone |
| 6 | **Mouth** (hollow) | ◌ | ash-coloured downs falling towards the dark | none: the way is in (Part B) | none (§7) | none | none; the land itself | Hale's last camp |

- **One tool per land, and none of them opens a pass.** The five tools that exist today all sit in the first land. Here each is researched in a different land, from that land's materials and its anomaly's sample, so every land has something to build. Tools do what they do now: open terrain, event options and gated sites, in every land, so going back to an earlier land with a later tool finds new things. Crossing a border never needs one.
- **The lore follows the company.** The ten fragments and the lead chain are spread along the ring, about two to a land, so the story is told in the order it happened. The ledger's count runs down as you go.
- **Size.** Draft: radius 55 a land (the present world is 85), so the six together are about two and a half times today's map, and a land is crossed in a handful of expeditions.

## 4. Crossing

### 4.1 The guardians
Every pass is held, and the **guardian** is the only gate: beat it and you go through. No tool, key or word is asked for. *(Changed for the first land, 2026-12-12, at the owner's request: the cliff stair is sealed, and two of the three keepers of its seals must be beaten before the Stair-warden can be fought. See "The keepers of the stair's seals" in `TECHNICAL.md`. Whether later lands have keepers of their own is open. Since 2026-12-19 the seals also hold the land beyond the first keep, harder but never shut, until they are broken: "Sealed ground" in `TECHNICAL.md`.)* The pass can be walked up to from the first day in a land, and the guardian looked at, which is how the player learns what "strong enough" will mean.

- **One fight, in the battle scene, by the battle rules.** A guardian shows its intent like any enemy and has a pattern to learn, in two or three phases that change as its health falls. It fights alone, or calls lesser things.
- **Strength means two things.** What is permanent (upgrades, known techniques, relic slots, tools) and what this run has built (the deck, the relics, the pouch). A guardian is tuned so that neither alone is enough: a fresh wanderer with every upgrade loses, and so does a lucky run by a new one.
- **It is the end of an expedition, and the Wake decides how hard.** More sites on the way means a better deck and a higher Wake, and a guardian gains something for each band (as a hold gains a wave). How much to gather before going up to the pass is the land's last decision.
- **You can leave.** Fleeing and the Smoke Bomb work. The guardian is back at full health next time. Dying leaves your remains at the foot of the pass.
- **Beaten once, beaten for good.** The pass stays open. The guardian drops a relic of its own, found nowhere else, and teaches a technique. The player can go home and make the crossing fresh on a later expedition.
- **The guardians are the wardens' work, still doing their job.** They are not beasts of the Wake: they are what was set to keep people on the right side of each border, and each fights the way its land behaves.

| Guardian | How it fights (draft) |
|---|---|
| **The Stair-warden** (Stone) | a great husk: raises a ward every third turn that must be broken before it lands; the plain lesson in block and burst. As built, the ward also stops its bleeding, and hurt, each ward grows its attack. Since 2026-12-16 that is the first of three phases: then it wears the marks of the three seals, and last it answers the last thing you do |
| **The Weaver** (Thread) | ties two cards in your hand together, so playing one plays (and pays for) both; cuts loose when struck hard |
| **The Watcher** (Watch) | guards against whichever kind of card you played most last turn; rewards a mixed deck |
| **The Drowned Bell** (Song) | every attack you play adds to its toll, and it strikes for the toll; quiet turns let it fade |
| **The Keeper of the Col** (Sleep) | puts a card to sleep each turn (it stays in hand, unplayable, until you are hit); a long, cold fight |

There are five, one for each border. The Mouth has none, and neither has the Hollow: after five guardians, the quiet is the point (§7).

### 4.2 You arrive at the far edge
A pass is on the rim, so a new land is entered at its Deep ring, its hardest, with its sanctuary some 55 hexes inward and unlit. The first crossing of each land is therefore a run *inward*, towards a home you have never seen, with the Wake you brought with you. This is the expedition arc turned round, and it should be the most tense hour in each land.

To keep it fair:
- **The pass stays open once its guardian has fallen (§4.1),** so the crossing need not be made hurt, on the same expedition as the fight.
- **A waystone stands within 6 hexes of each side of every pass.** Attune it and later expeditions start there at Wake 10.
- **The new land's rings are scaled so its Deep ring is no harder than the last land's Deep ring.** Each land's Inner and Mid are harder than the land before; the walk in gets easier as the player nears the sanctuary, which is the wrong way round on purpose.
- **Dying in a land whose sanctuary is unlit** wakes you at the last sanctuary you lit. Remains work as now.

### 4.3 The sanctuaries
Each sanctuary is found cold: its ward is down, and enemies walk through it. Each has one scene, **relighting it**, different in every land (a hold; a warden door; something to carry there; a choice about what was left behind). Relit, it is a home for good:
- expeditions can set out from any lit sanctuary;
- its stone teaches the land's mark, and shows the wardens' rule (§2);
- it has its own look and its own remains of whoever was last there. Draft: Stone is intact; Thread was the company's base, with their stores; Watch was abandoned mid-meal; Song is half under water; Sleep is kept by something that is not a warden; Mouth was never finished.

What is carried between lands: everything permanent (tools, research, insight, upgrades, marks, known relics and techniques, lore, leads). What is per land: the map, walked ground, world changes, waystones, the sites.

### 4.4 The shut pass
The ring closes: the sixth land borders the first. In the first land there is a pass on the clockwise side that is plainly a pass and can't be opened, sighted early with the hint "A gate in the hills, barred from the far side." Walking the whole ring and opening it from the Mouth makes a short way home, and shows the player the first land's sanctuary from behind.

## 5. What changes in each land
**Draft, and the biggest open question (§14.1).** Besides new country, enemies and scenes, each land bends the one rule the player trusts, so that arriving means relearning.

| Land | The Wake here |
|---|---|
| Stone | as now |
| Thread | your trail wakes: walked ground costs *more* Wake than new ground, so every way home must be a new one |
| Watch | being seen is what wakes the land: travel costs little, but each enemy that notices you adds Wake, and towers see far |
| Song | noise wakes it: battles and gathering cost double, and a turn spent standing still lets a little of it go |
| Sleep | it starts each expedition at Surging and *falls* with each shrine relit; nothing else lowers it |
| Mouth | the land is listening: travel costs half, and sites and battles double. Walk, and touch nothing |

Each twist is one line in the tuning table, not a new system. None is explained: the bar's words change a little in each land, and the sanctuary's stone says something that makes sense afterwards. The sixth land's twist is practice for the rule of the Hollow (§8).

**The lighter version:** leave the Wake alone everywhere and let country, enemies and scenes carry the difference. Less distinctive, far less to tune.

## 6. What a land needs
A budget, so the work can be judged before it is started:

| | Per land |
|---|---|
| Terrain | 2–3 new terrain kinds or re-coloured ones, its own generation weights |
| Scenes | about 20 site events, 6 travel events, 2 unique lore scenes, the sanctuary's relighting |
| Enemies | 2–3 of its own, and 2–3 carried over and renamed in stats only |
| Pass | its landform and one scene |
| Guardian | one, with 2–3 phases, its own relic and technique, a model and a picture |
| Sanctuary | its look, its stone's line, what was left there |
| Art | scene pictures and figure models for the above |

Five new lands at that size is about 150 scenes, 12–15 enemies and five guardians: roughly twice everything written so far. Hence §13: build one land and judge it.

---

# Part B — The Hollow

## 7. What the centre should do
1. **Answer one question and ask a bigger one.** The player learns why the land sleeps. They do not learn what is sleeping.
2. **Pay off what the player has learned, not what the character has earned.**
3. **Settle the two accounts by a rule the player can test.** The keeper wrote that the song has not stopped; Hale wrote that there is no singing. Both told the truth.
4. **Change the world for good.**
5. **Stay quiet.** No boss with a health bar the size of the screen. The centre is the stillest place in the game.

## 8. The rule: walk softly
The way in is on the Mouth's dark edge: a stair cut into the lip, sighted from 10 hexes.

**What the Hollow holds depends on how awake the land is when you go down.**

| The Wake on the stair | The Hollow is |
|---|---|
| Quiet or Stirring (under 50) | **kept**: the wardens are stone, and the song can be heard |
| Restless or above | **stirred**: the wardens move, and there is no sound at all |

That is the whole rule, and it is never said. Hale came at the end of a forty-strong march and heard nothing. The keepers, who never left their stones, were told it had not stopped. Three fragments carry the hint: Hale's tally, the vow's "walks unseen", and the line cut over the stair, "walk softly".

Reaching the stair under 50 takes a waystone start, a known route and touching nothing on the way, which is what the Mouth's own rule (§5) has been teaching. A first visit will usually be a stirred one, and the player then has a reason to come back and a puzzle about what to do differently.

**Inside, the Wake holds still.** Nothing in the Hollow raises or lowers it. The bar shows a sixth word, **Listening**, in place of its band.

## 9. The descent
The Hollow is one site with four fixed rooms, using the "going deeper" rule of ruins and caves, with one way on from each. The player can turn back from any room.

### 9.1 The lip
*Forty bedrolls, laid out in rows, and none slept in.*
- *Count them.* The count is forty-one.
- *Search the captain's tent.* A reliquary pick. Stirred: a fight first (two of the kept).
- *Read the roll nailed to the post.* Every name crossed out but one, and here it can be read (§11).
- *Go down.*

### 9.2 The stair of the kept
*They stand on every step, facing down, each with a hand on the shoulder of the one below.*
- **Kept:** they are stone. Walk between them.
- **Stirred:** they turn round. A battle against three of the kept (§10), or *Run the stair* (health for speed, a gamble described in words).

### 9.3 The last door
A warden door with six hollows.
- *Say six words*: the lands' words in the order they are walked. Four orderings are offered, as at any door. The right one opens it without a sound. A wrong one costs what a door costs and shuts this way until the land next turns over.
- *Break it* (stirred only: when kept, the stone has no seam). A hold of four turns as the kept come down behind you.
- *The crack beside it* (Climbing picks). Health, no fight, always open.

Nobody who has walked the ring is locked out: the answer is the road they took.

### 9.4 The heart
*The stair ends at an edge. Below it the dark has a surface, and the surface rises and falls, very slowly, about once for every ten of your breaths. Five other stairs come down to the same edge, one from each of the lands.*

Fragment 10 is read here, and has two texts:

> **Kept.** *You hear it before you see them: one note, held by more voices than you can count, none of them taking a breath. They are standing in it to the waist. It is not a song to send anything to sleep. It is a song to cover the sound of something breathing, so that it will not hear itself and wake.*

> **Stirred.** *There is no sound here at all. Not the wind, not your own feet. They are standing in it to the waist with their mouths open. Whatever they are doing, the quiet is what it makes, and you have been walking through that quiet since the day you set out.*

## 10. The kept
One new enemy, met only here.

| | |
|---|---|
| **Pattern** | *Holds* (no act; takes half damage), *holds*, then *lays a hand on you*: no damage, but your next turn has 1 less energy for each of the kept that touched you |
| **Health** | high; they are stone |
| **Dies** | never. At 0 health it goes still for 3 turns, then stands again. The fight ends when all are still at once, or when you leave |
| **Loot** | none |

A fight about tempo, not damage.

## 11. The choice
Made once per world, at the heart. The game asks twice, in the scene's own words, before it is final.

| Option | Needs | What changes, for good |
|---|---|---|
| **Take up the note** | a kept Hollow | Every land settles: the Quiet band runs to 34 instead of 24, and each land's twist (§5) is halved. Part of you stays: maximum health −4. Every sanctuary's stone hums, faintly |
| **Wake it** | nothing | The breathing stops. Every land's dark edge opens and every pass opens both ways; the kept walk the lands as enemies; every band starts 10 Wake sooner and all rewards are a tier richer |
| **Climb back up** | nothing | Nothing changes. Fragment 10 is kept. The choice is still there next time |

Neither ending is marked as the good one. The wardens' sleep cost every one of them, and Hale thought "it does not sleep the way they meant it to".

**Left unanswered:** what is sleeping (never seen, named or drawn); whether the wardens were right; and the forty-first name, which is the one cut small on the back of the first sanctuary's stone, where it has read only "a name, worn" since the first minute.

---

# Part C — Building it

## 12. Technical shape
- **One land in memory at a time.** Each land is its own world (its seed derived from the world seed and the land's number) with its own coordinates round its own sanctuary, so hex maths, tiers, pathfinding and rendering are unchanged. The ring exists only as the land's number and the Map's second page.
- **A land definition** (data): its mark, terrain weights, event and enemy pools, its Wake modifiers, its tool and pass, its rim edges (dark, next, previous).
- **Saved per land:** map memory, walked ground, world changes, waystones. Saved once: everything permanent. Save version bump; older saves are refused, as now.
- **The first land must be thinned:** four tools, three anomaly kinds and most of the lore move out of it. Its research table and gated sites change with them.

## 13. Build order
| # | Task | Depends on | Notes |
|---|---|---|---|
| L01 | Lands in the engine | W14 | Land definitions; a world per land; per-land saves; the first land rebuilt as land 1 at its new size, with only its own tool and anomaly; the dark edge and the shut pass sighted |
| L02 | The pass and the crossing | L01 | The pass scene; guardian fights (phases, a gain per Wake band, beaten for good) and the Stair-warden; arriving at the far rim with the Wake carried; waystones by the pass; ring scaling (§4.2) |
| L03 | Cold sanctuaries | L02 | Unlit state, the relighting scene, setting out from any lit sanctuary, the stone's lines, the Map's ring page |
| L04 | **Thread**, the second land | L03 | Its country, about 20 scenes, 2–3 enemies, the Weaver, Hollow Light and the Lantern, its Wake rule (if §14.1 says so) |
| — | **Playtest gate** | L04 | Does crossing into Thread feel like arriving somewhere new? Does the run inward frighten? If not, stop and rethink before writing four more lands |
| L05–L08 | Watch, Song, Sleep, Mouth | gate | One land each, in order |
| L09 | The Hollow | L08 | Rooms, the kept/stirred rule, "Listening", the kept, the six-word door |
| L10 | The choice | L09 | Fragment 10, the three options and their permanent effects |

L01–L04 are a vertical slice, like W01–W05 were.

## 14. Open questions
1. **Does each land bend the Wake (§5)?** Recommended: yes, but decided at the gate after Thread, where one twist can be felt before five are written.
2. **Land size.** Radius 55 is a guess. Smaller lands make the ring quicker and the content denser.
3. **The ring marks.** The script calls the ring round a sanctuary "outer", counted from a centre the old design never placed. With a real centre that reads oddly. Simplest: swap the words so the ring nearest each sanctuary is "inner".
4. **What the first land loses.** Thinning it is the one change here that makes the present game smaller before it makes it bigger. Since tools no longer open passes, the cheap alternative is to leave all five in Stone as they are; the later lands then have no research goal of their own unless new tools are designed for them.
5. **Is the choice final?** Draft: yes, once per world, confirmed twice.
6. **The under-50 threshold** for a kept Hollow is a guess from the draft Wake rates. If simulation finds it out of reach, raise it before weakening anything else: the rule matters more than its number.
7. **The cost of the note.** −4 maximum health is a draft.
