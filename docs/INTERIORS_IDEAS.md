# Ruins and caves as their own spaces: compiled ideas

Compiled 2026-12-14 from six research passes: the current code, architecture options, prior art in other games, ruin interiors, cave interiors, and the crossing itself (transition, camera, light, sound, UI). This is an ideas document, not a plan. Stages 0, 1 and 3 of section 2 are built since for caves (sections 11, 12 and 13), and stage 2, ruins, after them (section 14); nothing else here is.

Costs: **S** about a day, reusing an existing piece. **M** a few days, a new module and tests. **L** a week or more, touching the save, the renderer or the turn pipeline. **[new]** marks lore or rules that are not in the repo today.

---

## 1. Where things stand

- A ruin or cave is one site hex. Using it opens a scene dialog with 2 to 4 text rooms ("going deeper"), up to three previewed ways on at +3 Wake each, ending in a heart room. So the interior loop already exists as a menu; the question is whether to give it a place, and what the place adds.
- Ruins also have a ring of 1 to 6 wall hexes (all 6 and a keep piece for a great ruin). The walls are visual only.
- Content already written: 16 ruin scenes and 3 hearts, 7 cave scenes and 3 hearts, warden doors, lore scenes, and 27 painted room pictures in `assets/rooms/`.
- A world has roughly 53–59 ruins (18–24 great) and 20–35 caves.
- Recorded decisions point the other way and would need revisiting:
  - `TECHNICAL.md:265`: cave interiors are deferred.
  - `TECHNICAL.md:1253`: doors and rooms are events "rather than a new kind of place".
  - Standing decision 8: a scene option costs no turn.
  - `AI_RULES.md` asks for approval before major architecture changes.
- The closest design on record is `THE_CENTRE.md` §12, "one land in memory at a time". Interior work overlaps with it.

**Things that make this easier than it sounds**

- Movement, pathfinding, fog memory and the enemy roster already accept any world-shaped object of any size.
- The renderer draws whatever frame it is handed, and refills when the frame's source changes.
- The battle panel already runs a second 3D hex scene built from ruin pieces.
- The player's lantern is a real point light; a night look exists; fog of war has three states.
- Reusable pieces: the crossing veil, the fall's camera push and gloom, the stone-throw probe, per-hex anomaly rules, the Heartfall chase, the waystone hold, battle terms.

**Where the code assumes one world**

- About 35 files read `game.world` and about 25 read `player.position`, which is a bare hex with no notion of which space it is in.
- Tier, enemy strength, reward tier and door watchwords all come from distance to the sanctuary.
- Scenes, guards and scene-spawned enemies are tied to overworld hexes.
- The save holds one world, one memory, one change list and one roster, and validates each against the regenerated world.
- `main.js` (2,535 lines) captures `world`, `player` and `memory` throughout.

---

## 2. How to build it

### Options compared

| Option | What it means here | Verdict |
|---|---|---|
| A. Swap `game.world` for an interior world | Reuses movement, fog and AI as they are, but every system that reads the sanctuary, pass, tiers or rim needs an interior answer; validators double | Too wide: about 35 files |
| B. Pocket space in the same coordinates | Interiors as hexes outside the map's hexagon | Rejected: every distance rule leaks (tiers, sighting, Hound rings, shelter search, the Map) |
| C. Full "spaces" keyed by id | Every system takes a space; the save becomes a map of spaces | The right shape when a second land is built; over-built for now |
| D. Seamless on the overworld | Bigger ruin footprints with walkable insides | Ruins only; no darkness, no sense of leaving, no caves |
| **E. One-slot interior mode** | A third modal state, `game.interior`, beside `game.battle` and `game.scene` | **Recommended** |

### The recommended shape (E)

- `game.interior` holds the site's hex, the position inside, its own fog memory, the delve depth, the doorways and the finished chambers.
- **`player.position` stays at the entrance.** Every overworld rule then holds without change: the save's standing check, scene reach, tiers, reward tier, the tally, and remains landing at the door on a defeat.
- The layout is a pure function of world seed and site hex, generated lazily on entry and memoised. World generation and the POI and enemy layouts are untouched. It gets its own layout version and golden-fingerprint test.
- Stepping into a chamber opens the existing scene for that room. The "way on" pick becomes walking to a doorway that shows the room's hint.
- Fights go through the scene's existing battle effect, so no interior roster is needed at first.
- Two new actions (move inside, leave) and one more mode gate. While inside, the enemy AI, Hound, travel legs and anomalies do not run; the clock, weather and Wakestorm countdown do.
- The interior is expedition state: cleared on leave, defeat, return and set-out. The save gains one nullable part, well under 1 KB.
- Rendering reuses the main WebGL canvas with a swapped frame. Do not add a third context; the battle already holds a second.
- Because layouts come from the seed, two players on the same daily seed find the same rooms.

### Stages

0. **Prototype, no game state.** The generator with tests, plus a dev page that draws a generated cave. Settles whether hex slabs read as an interior and what a refill costs on a phone.
1. **Caves only.** Enter, walk, chambers open their scenes, leave; save and restore; the fuzz bot enters and walks, with a counter proving saves were made inside. Existing terrain ids, no new art.
2. **Ruins and great ruins**, with layouts shaped by the ring, and the keepers' keeps.
3. **Feel.** Floor and wall terrain, Lantern sight, ambience, the transition, journal and Map entries.
4. **Roaming enemies inside** (optional).
5. **Persistent interiors, or promotion to full spaces** when a second land is built (optional).

### Two cheaper routes that skip the engine work

- **Diorama rooms (M).** Keep the room-by-room delve, but draw each room as a small 3D diorama of the ruin's own pieces in the second GL scene the battle uses, with the ways on as visible doors. No free movement. A cheap test of whether "entering" feels different, and nothing is wasted if the hex interior follows.
- **The delve map (M) [new].** Keep the event panel, but draw the cave as a branching tunnel-and-chamber graph you path through, with dark nodes hidden until lit. Gives route choice and "which way back" without a second world.

### Risks

- **Three nested modes.** Interior, scene and battle multiply the states a save can be in, and the fuzz only protects what the bot reaches.
- **`main.js` closures** are the largest practical work item.
- **Pace.** Delving is instant today; walking adds turns, and the sims were tuned without it.
- **Wording.** Room texts narrate movement the player will now do by walking.
- **Looks.** Mountain slabs may draw ridges and snow as cave walls. New terrain ids touch all three renderers.
- **Lifecycle.** Every exit path must clear the interior.
- **Taps.** Walls taller than mountains would break tap picking, which searches only three rows towards the camera (inferred).

---

## 3. Lessons from other games

Sources are in the prior-art research; the judgements are that pass's own.

- **Seamless buys curiosity; instanced buys mood and commitment.** Tears of the Kingdom's caves make players look at every cliff differently. Instanced interiors get a controlled ruleset. The cost of instancing is disconnection, and the games that avoid it tie the inside back to the outside physically.
- **The threshold is partly a sound event.** TotK's sound team had to define the dividing line and trigger music changes on it.
- **Show the reward before the door.** Hades and Slay the Spire preview what a path holds. Everwake's "see it before you go" pillar agrees.
- **Authored rooms beat generated ones.** Enter the Gungeon, Spelunky and Skyrim all use hand-made rooms on a constrained structure. Bloodborne's chalice dungeons, the clearest failure, leaned hardest on generation.
- **Loops, not trees.** Unexplored composes cycles: a long safe route against a short dangerous one, or a lock on one path with its key on another.
- **Players notice repeated details before repeated walls** (Skyrim's kit talk). Vary contents and rules, not architecture.
- **Small dungeons are forgiven when brief and always paying** (Elden Ring's catacombs against its legacy dungeons).
- **Retreat must be possible** (Darkest Dungeon), and **the way out can be the cost** (Deep Rock Galactic's climb to the pod).
- **Danger you avoid, not fight,** works underground (Minecraft's Warden).

**What follows for Everwake**

- Keep interiors small: a pocket of roughly 8 to 25 floor hexes for an ordinary site.
- Space must add what a menu cannot: a way back that costs something, a second way out, something to sneak round, a visible change of light and sound.
- Don't let the interior become a safe bubble from the Wake.
- Spend hand-made effort on the three fallen keeps and let ordinary ruins stay short.
- Don't build a general dungeon generator first.

---

## 4. The crossing: entrance, transition and being inside

These apply to ruins and caves alike. Most of the entrance, transition and audio ideas work even if the interior stays a text scene.

### The entrance on the overworld

1. **A doorway piece that means "this goes down" (S).** Always put a stair, crypt or arch in an enterable ruin's hex, with a warm glow inside; a spent place goes dark. Readable from 8 hexes.
2. **The mouth tells the kind (S–M).** Tracks, bones, glitter, mist or script on the cave model, matching the existing hints one for one.
3. **Walk in, no prompt (S).** The entrance hex's preview reads "Enter the Fallen watchtower · some Wake"; the context button says Enter, not Search.
4. **The guard stands in the doorway (S).** Winning the fight is what opens the way, and the fight's backdrop is the door.
5. **The threshold scene stays (S).** Today's first scene becomes the look inside; "Leave it be" still works.
6. **The mouth that breathes with the Wake (M).** Some caves roll out mist only from Restless, and the richest room is reachable only then.
7. **Night doors (M).** A few doors show their marks only by moonlight. This would be the first rule to read the day's light, which is a design change.
8. **Depth on the Map and in the journal (S).** "2 of 3 rooms", "sealed door".
9. **The outside remembers (S).** A gate stands open once its winch is turned; a lit beacon shows from afar; an exit found from below appears on the surface map.
10. **The outside plan is the inside plan (S–M).** The ring's walls seed the wings; stairs or a crypt piece mean an undercroft; an arch or altar means a surface-only ruin that stays a single scene. Not every ruin needs an interior.

### The transition

| Option | What it is | Length | Cost |
|---|---|---|---|
| Plain veil | The crossing veil with the place's name | 1.2–2.0 s | S |
| Push into the dark | The fall's camera close-in and edge gloom, aimed at the door, then black | about 1.7 s | S–M |
| Held breath | Black, three echoing footsteps and a drip, then the lantern comes up | 1.5–2.0 s | S |
| Iris | A radial mask closing on the lantern | 0.9 s | S |
| Descending stairs | The wanderer sinks below the slab as the camera drops | 2.5 s | M–L |
| Wake threshold | Black, gold rules, "Tap to go down" breathing; waits for the player | Player-paced | S |

11. **Push into the dark, then the held breath (S–M).** The recommended default, about 2.2 s, skippable by tap. It must use a plain div veil, since the map stops animating under a dialog.
12. **The lantern is the wipe (S).** The lantern is the last thing lit going in, and the room appears out of it on arrival, in the player's own lantern colour.
13. **The wake threshold for great places only (S).** The title screen's motif at fallen keeps, warden doors and the cliff stair.
14. **Leaving is faster and brighter (S).** One second, a warm bloom at the door, the map turned to face away from it.

Loading is not a concern: nothing is fetched, and the pool builds, shader compile and terrain refill should fit in half a second of black (inferred).

### Camera

15. **The dark is the ceiling and the walls (M).** Draw solid rock the way unknown hexes are drawn now: a low dark slab. No ceiling to cut away, nothing to occlude; a cave is the lit floor inside black.
16. **A closer, lower indoor camera (S).** About 7 hexes across where the overworld fits 11, with a squash between the map's and the battle's. Needs a small fix: panning ignores a custom squash.
17. **Turn the map on entry (S)** so the door is at the bottom of the screen and corridors never run behind near walls.

A true cutaway (lowering near walls as the player moves) is L and not recommended. The existing ghost outline already shows figures hidden behind standing pieces.

### Light and atmosphere

18. **An interior mood for the existing lights (S–M).** Sun near zero, a dim sky, black backdrop, lamp reach raised.
19. **Sight is the darkness (M).** Fog of war is what the light reaches: sight 2 without the researched Lantern, 4 with it. Brightness is then only a look and never hides information.
20. **Three grades by lights alone (S each).** Cave: cold blue-green, drip mist. Ashlar: warm dust, a shaft of the day's sun through a broken roof. Cloister: pale, ivy green.
21. **Mist and motes from the weather pass (M).**
22. **A fixed pool of three or four point lights** for braziers and crystals, parked at zero, with no point-light shadows (inferred constraint).

### Sound

23. **Muffle the surface, don't silence it (S).** Hearing the storm you walked out of, dulled, sells "inside" better than any picture.
24. **Echo on footsteps and blows (S–M).** Longer for caves, shorter for ruins.
25. **Drip and cave-air beds; the music steps back to about 30% (M).**

### UI

26. **Name card on arrival (S).** "Fallen watchtower · The first hall · I of III".
27. **The Home line becomes the way out (S–M),** with an edge marker for the door. The Wake bar stays visible; it is the reason to leave.
28. **Depth pips beside the turn chip (S).**
29. **No interior map for small places;** hand the Map dialog the interior grid only for large ones (S or M).

### Time and continuity

30. **You come out later (S once steps cost turns).** Twenty turns inside is five hours: go in at dusk, come out to night and rain.
31. **Followers stop at the door (S),** as they stop at the sanctuary ward.
32. **Saving inside** needs only the position and what was taken, since the layout comes from the seed. The land's turnover (1 in 4 emptied sites) can then reshuffle layouts for free.

### Accessibility and touch

33. **A "Brighter interiors" setting (S).** Costs the player nothing if darkness never carries information.
34. **Reduced motion:** no push, no turn easing, no lamp ramp; black, the name, the room.
35. **No lightning flashes inside.** Keep doors and interactables clear of the bottom HUD on a portrait phone.

---

## 5. Ruin interiors

### Identity

36. **Kept ground (M) [new rule].** Inside a ruin, steps don't wake the land; noise does. The Wake bar gives way to the house's own small clock (hushed, stirring, roused), fed by loud spells, fights, forced doors and sprung traps. It rehearses the Hollow's "walk softly" rule without stating it.
37. **The husk on watch keeps the house quiet (M) [new].** Kill it for the mastery and the house rouses. Rob the place around it, or fell it last and run.
38. **Two builders, two sets (S) [new lore].** Ashlar pieces are the secular holds: arms, stores, fights. Cloister pieces are the order's houses: marks, relics, wards, the dead. Every ruin makes a legible promise from the skyline.
39. **The Company was here first (S).** Doors barred from inside, a tally scratched by Hale, a cold camp in the nave; more of it the deeper you go.

### Layout and pieces

40. **Size:** about 15–25 floor hexes for a small ruin, 40–70 for a great one.
41. **Existing scenes become feature hexes (S).** The cellar stair, sentry, dry well, cold altar, ossuary and strongroom open when you step on them. About 20 scenes of content on day one.
42. **Three levels by tier (M).** A roofless ground floor open to weather and daylight; a dark undercroft or crypt; a tower top for great ashlar ruins. One level in the Inner Wilds, two in Mid, three in Deep.
43. **New pieces, in order of value (M as a batch).** Door or portcullis; flagstone floor; stair-down hatch; collapsed section; brazier; sarcophagus or niche; lever or winch; bookshelf or lectern; standing mail or statue. Arcades and piers already work as see-through walls.
44. **A small kit on a few authored graphs.** A dozen room templates per set and three or four layouts per type; one or two unique hearts per tier.

### Mechanics

45. **Light as a resource (M).** Lighting a brazier opens a room and lifts the "In the dark" term there for good. But wisps draw in light, so lit rooms attract them and dousing starves them.
46. **Probe for traps with thrown stones (S–M).** The existing stone-throw reveals pressure plates and springs them from afar.
47. **Watchword doors as real doors, with the inscription somewhere in the same building (S).** Nothing says the two are linked; the player joins them unaided.
48. **All five tools open indoor routes (S each).** Rope down a shaft, picks over a collapse, the raft across a flooded level, the mask through bad crypt air, the Lantern in the dark.
49. **Keys and mechanisms kept local (M).** A key on the sentry, a winch for the portcullis, a sluice that drains or floods the cistern level. Each puzzle is solved inside one building.
50. **Ward-lines and pocket fields (S–M).** A threshold enemies can't cross makes a safe room; a Stillwater cistern, a Mirefog crypt, a Hollow Light chapel.

### Enemies and encounters

51. **The standing dead (M).** Skeletons at their posts don't notice you. They rise post by post as the house's clock climbs, or when you take from their niche. The room is a readable threat map before anything moves.
52. **Patrols with a shown route (M).** A husk walks a fixed loop with its path drawn; you time doors around it. Stealth with no hidden information.
53. **Indoor fight terms (S).** "In the doorway": only the first enemy acts each turn. "Under the vault": loud cards are twice as loud. "Lit hall": no dark, and wisps start channelled.
54. **Keeper keeps that teach the weakness (L; M for one).** Relight the Iron-keeper's forge and the fight starts with it burning. Cut the Thorn-keeper's root-stock and Regrowth is halved. Use a ram on the Stone-keeper's hall to open the fight off balance.
55. **New variants (M each) [new].** A bell-husk whose ward raises the house's clock. A reliquary wisp bound to a lit altar. A statue that is stone while the house is hushed (use sparingly: it spends some of the Hollow's surprise).
56. **A back way into a fallen keep (S–M) [new].** Arrive behind a keeper and fight on "Ready for it" terms.

### Rewards and lasting change

57. **Reset a stitch-stone (M) [new].** The heart of some cloister ruins holds a fallen ward-stone. Resetting it makes the land nearby wake more slowly for good.
58. **The beacon (S–M).** Lighting it permanently sights every site within reach, and its fire shows on the overworld.
59. **A cleared ruin becomes a hold (M).** A hearth where camp costs no Wake, a place to secure insight, a sure storm shelter.
60. **Ruin-only finds (S–M).** A scriptorium that reads an inscription or teaches a mark; a warden's cell to swap a technique in the field; an order key that opens one class of door in every ruin.
61. **Opt-in harder returns.** When a site turns over, show that it has: a tougher layout and a richer heart. Cleared interiors otherwise stay cleared.

### Archetypes

62. **Ashlar:** watchtower (vertical; beacon), gatehouse (portcullis and winch), barracks (drill-yard heart), waystation (Company layer), king's hall (strongroom).
63. **Cloister:** chapel (cold altar, bell), scriptorium (marks), ossuary (the watching dead), physic garden (a courtyard to heal in), rotunda.
64. **By tier:** Inner is open to the sky with skeletons and one lock. Mid adds an undercroft, a husk on watch, a warden door, a mechanism. Deep has three levels, part-flooded or already roused. Entering at Surging finds the dead already up.

---

## 6. Cave interiors

### Identity and structure

65. **Rock as walls, dark as roof (M, art).** A sculpted set of stalagmites, flowstone, roots and dripping ledges, baked like the ruin sets. Wet stone glints only where the lantern reaches.
66. **Organic carving (S–M).** Thresholded noise, a few smoothing passes, worm tunnels between chambers, a flood fill to guarantee a way through. Nothing is straight, which is the contrast with a ruin.
67. **Hand-made heart chambers stamped into the cave (M).** The pool, hoard and gallery are authored; the way to them varies.
68. **Levels by tier (M).** One, two or three, joined by shafts. The Rope makes a drop two-way; without it the drop is one-way.
69. **Squeezes (S).** One-hex crawls a bear can't follow you through, and that you can't flee back through quickly.

### Darkness and light

70. **Eyes in the dark (S).** Creatures beyond the light show only as paired eyes. You know something is there but not what.
71. **Glow is the lamp's fuel underground (M) [new link].** Battle Glow carries between fights in a cave and sets the light radius. Spending it on a skill dims your way out.
72. **Shutter the lantern (S).** Beasts notice you only from close, but you see one hex and can't see drops.
73. **Lights that stay lit (S–M).** Warden lamps and crystals you kindle are saved, so a cave you have worked through is brighter next expedition.
74. **Thrown light (S).** A Hollow Light sample or torch thrown up to 3 hexes lights a chamber for a few turns and draws what lives there.
75. **Wisps drink light (M).** A cave wisp dims your lamp on the map as well as in the fight; kill it and the chamber floods with what it held.

### Mechanics

76. **Echo (M) [new].** Footsteps add little Wake, but noise builds an Echo, told in words, that wakes sleepers in this cave and is added to the Wake when you surface.
77. **Sleeping dens (S–M).** Bear, boar and wolves shown asleep. Your route and your Echo decide whether you pass, rob the nest or wake them.
78. **Mining veins (M) [new resources].** Crystal, ore and glowcap found only underground; each strike is loud. They feed new research.
79. **Cave-ins you can read (M).** Cracked-roof hexes are marked. Noise brings them down, closing a tunnel or opening a new one for good.
80. **Underground water (M–L).** Streams to wade, sumps to dive at a health cost, water that rises with rain. Weather is a pure function of the turn, so an attentive player can see it coming.
81. **Bad air (S–M).** Mirefog pockets in low galleries; the flame turns blue and shrinks before it hurts. The Filter mask answers it.
82. **Anomaly caves (S).** Drift as wind tunnels that push you; Stillwater caverns where nothing follows.
83. **Chalk and fixed rope (S) [new].** The cave's map is remembered only where you marked it; elsewhere it fades between expeditions.

### Enemies and encounters

84. **The den-mother (S–M) [new].** A champion bear asleep on the hoard, with tunnels sized so you can rob her quietly.
85. **Bat cloud (S–M) [new].** A crow-flock reskin that bursts out when lit and knocks Glow off the lamp.
86. **The pale listener (M) [new].** A blind hunter that ignores light and moves only when you make noise.
87. **Ambush tells (S).** Drips, a shifting bone pile, ripples. They keep the Ambushed term fair.
88. **The water that stood up (L) [new boss].** Corran's log: "The water stood up. I will not write down what was in it." An underground lake in the Deep Frontier answers it.

### Rewards

89. **Galleries and inscriptions as places (S).** The painted gallery teaches a technique as you walk its wall; lore sits at the end of side passages.

### Archetypes

90. One generator with different weights (S each, plus art):
    - **Beast den** (Inner): one level, sleepers; teaches light and noise.
    - **Spring cave** (near rivers): water, a second mouth.
    - **Crystal grotto** (Mid): self-lit by Hollow Light, wisps, the Lantern's sample.
    - **Bone cave** (Mid and Deep): skeletons, armour.
    - **Root cave** under dense forest [new].
    - **Deep fissure** (Deep or Picks-gated): vertical, rope, bad air.
    - **Ice cave** above the snow line [new]: slides using Drift's push.
    - **Hollow mouth** (Deep, unique): script, humming, the waking stone.

---

## 7. Interiors that change the map

The strongest cure for interiors feeling cut off from the world.

91. **Through-caves (M–L).** Two mouths, one beyond a mountain range or river. The spring scene already says it "comes out on a hillside far from where you went in". Once walked, it is a road under the map and a way past a wall before the tools exist.
92. **The heart opens a short way back.** Each room deeper lengthens the walk out; reaching the heart unbars a door near the mouth. "Go deeper or leave" becomes a position, not a button.
93. **Warden undercrofts (M).** Behind the cave's warden door, worked stone joins a ruin's cellar. The cellar stair and dry well scenes already exist on the ruin side.
94. **The wardens' way (L) [new].** Undercroft passages link two ruins. Opened from both ends, they are a permanent shortcut. "We are the thread", made literal.
95. **Clearing changes the surface.** A cleared ruin as a hold or sighting point, a cleared cave as an open pass.

---

## 8. Set pieces

96. **Sheltering from the Wakestorm inside (S–M).** Caves and ruins already shelter you. Inside it plays as dust falling, the lamp guttering and a muffled roar overhead, with an unexplored passage beside you. In a ruin, the red sky shows through the rose window and the dead stir. Mostly wired already; the strongest set piece available.
97. **The house wakes behind you (M).** Fell the watch-husk or lift the reliquary and the building rouses room by room from the heart outwards. You run for the door two hexes ahead of it. Reuses the Heartfall chase.
98. **The lights go out.** Glow hits zero three levels down, and you walk out by memory with eyes on both sides.
99. **The Hound waits at the mouth (S–M).** It can't follow, so it paces outside, heard through the muffle. You surface at Breaking and its eyes are in the disc of daylight.
100. **Coming out somewhere new.** You surface beyond the mountains to the tier announcement and a wide reveal.
101. **The floor gives (M).** A collapse drops you into the dark undercroft away from the stair.
102. **The Iron-keeper's armoury.** Rows of empty mail on stands, and one of them turns its head.
103. **The listening well (S) [new].** A shaft in a rotunda. Come hushed and you hear one held note from very far down; come loud and there is nothing.
104. **The waking stone as a chamber (M).** Each heartbeat pulses light through the whole cave and shows its map for an instant.
105. **Another lantern, seen (S–M).** The rival wanderer scene, but first as a second light moving behind the arcade.

---

## 9. Where the research disagrees

These are open decisions, not settled points.

- **What the Wake does inside.**
  - Prior art: it must keep running, or the interior becomes a safe bubble.
  - Ruins: steps cost nothing; a house clock tracks noise (idea 36).
  - Caves: steps cost little; Echo is added on surfacing (idea 76).
  - Architecture: no Wake per step, each chamber costs what a room costs now, so balance is unchanged at first.
  - Several ideas (30, 96) need steps inside to be turns even if they raise no Wake.
- **How big.** Prior art says 8–25 hexes. The cave pass suggests radius 6–12, which is far larger. The ruin pass suggests 15–25, or 40–70 for great ruins.
- **Generated or authored.** Prior art warns against a general generator. The cave pass wants organic carving. A middle path: authored chambers and a few authored graphs, with carving only for a cave's connecting passages.
- **Getting lost.** Chalk and fading cave maps (idea 83) pull against "see it before you go" and the advice never to hide the ways on in a maze.
- **Where remains fall.** At the door (falls out of the recommended architecture, and recovery doesn't mean clearing the place again) or at depth (the recovery run is a cave run).
- **Persistence.** The recommended first stages keep nothing per site. Lights that stay lit, opened shortcuts, holds, beacons and through-caves all need per-site state, which is a later stage.
- **Enemies that move inside.** Sleepers, patrols, the standing dead and the pale listener need a roster inside, which the architecture defers to stage 4. Much of the excitement sits behind that stage.
- **Hunted at the door.** Either pursuers give up when you enter, or entry is refused while hunted. The Hound especially.
- **New lore.** The builder split (38), stitch-stones (57) and how far ruins may foreshadow the Hollow (55, 103).
- **Does every site get one?** Letting small or arch-only ruins stay a single scene protects the pace of an expedition.

---

## 10. A suggested order

Each pass picked its own first five; this merges them.

1. **Prototype first, two spikes.** The dev page that draws a generated cave, and a Node-only round trip of a hand-built `game.interior` through the save and fuzz. Together they retire the two biggest unknowns before any UI.
2. **The threshold, on today's text scenes.** Entrance pieces, walk-in, the push into the dark, the muffled surface and the name card (ideas 1, 3, 11, 12, 23, 26). Cheap, and it shows how much of the feeling is transition alone.
3. **One-level caves as small pocket spaces,** with existing scenes as chambers and the threshold scene kept (stage 1).
4. **Light is sight, with eyes in the dark** (ideas 19, 70). This is the cave's identity, and it is cheap.
5. **A noise rule** in the game's own voice: Echo for caves, kept ground for ruins (ideas 76, 36), with sleeping dens and the watch-husk as its first tenants.
6. **The Wakestorm sat out inside** (idea 96).
7. **Ruins,** starting with one keeper's keep as a bespoke interior: the Iron-keeper's armoury (ideas 54, 102).
8. **Through-caves and the heart's short way back** (ideas 91, 92), once per-site state exists.

If the pocket space proves too costly at step 1, diorama rooms or the delve map deliver steps 2, 4 and 5 at a fraction of the price.

---

## 11. What the first prototypes found (step 1, 2026-12-14)

Both spikes are built. Nothing in the game entered a cave at this point; section 12 is what came next, and the fuzz's `--interiors` and the three-field state described here are replaced by it.

**What exists**

- `src/world/interiorGen.js`: a cave's layout from the world seed, the site's hex and its rooms. A mouth at the foot, one chamber per room going up the screen, the last the heart, one-hex tunnels, sometimes a squeeze that makes a loop, a few alcoves.
- `tools/browser/interior.html` (listed at `/tools/`): the cave drawn by the game's own terrain renderer, fog and tilted view. Tap the floor to walk. `tools/browser/interior.mjs` screenshots it.
- `src/systems/interior.js`: `game.interior` as `{ at, position, memory }`, with going in, stepping, leaving, and its save form.
- `tools/sim/fuzz.mjs --interiors`: the bot walks every cave it comes beside, and the save is checked at each step.

**The save**

- The shape holds. `player.position` staying at the entrance meant no existing save check had to change.
- Long fuzz, 6 seeds × 3 strategies × 4 expeditions: 29 caves walked, 634 saves made inside restored, 97 forks played on from inside, no failures.
- The save has an `interior` part only while inside, so a save made on the map is unchanged and `SAVE_VERSION` did not move. The real feature should bump it and always write the part.
- Which chambers were entered is not stored: it is read from walked ground. Stage 1's "chamber done" (its scene finished) is a different fact and will need storing.

**Size**

| Rooms | Radius | Floor hexes (least / middle / most) | Steps to the heart (least / middle / most) |
|---|---|---|---|
| 2 | 6 | 14 / 20 / 29 | 9 / 9 / 15 |
| 3 | 7 | 17 / 29 / 41 | 11 / 12 / 22 |
| 4 | 8 | 26 / 37 / 56 | 13 / 16 / 30 |

Today's caves have 2 or 3 rooms, so a visit is about 9 to 12 steps in and the same out. That is 18 to 24 turns of walking where there are none now, which is the pace question in section 9 made concrete. (As built, section 12, a step inside is not a turn.)

**How it looks**

- **Mountains as rock do not work.** Their peaks hide one-hex tunnels and the wanderer at the mouth, and from above the cave reads as a valley in a range.
- **Flat-topped slabs work.** Mountains drawn without their peaks stand 0.7 of a slab over the floor: the cave reads as a passage cut into rock, and nothing is hidden. This is the bench's default.
- **Rock drawn as unknown ground is the wrong way up.** The dark slab is lower than the floor, so the floor becomes a causeway. Idea 15 needs a wall that is dark and taller than the floor, which means a new terrain kind.
- **No rock at all** reads as a path over a void: legible, but not a cave.
- **The lantern alone is too little light.** With the day's light fully shut out, known floor beyond the lamp's 2.5 hexes is black while sight is 3. Either the lamp's reach is raised to match sight, or some sky light is kept (the bench's `dim`, 60% shut out, is its default).
- The closer, lower camera works with flat rock.

**What it costs to draw**

- A step redraws in 0.3 to 1.5 ms of script on a desktop (169 hexes at most).
- The page's first draw takes 0.8 to 0.9 s, which is the shaders and model pools being made for the first time. In the game those already exist when a cave is entered, so entering should cost one refill; that was not measured here.
- Not measured on a real phone, only in headless Chrome at a phone's size.

**One renderer hook**

`glTerrain.js` takes `frame.inside` (0 to 1), which shuts out the sun, the fill light and most of the sky's light. The map never sets it.

**Open after this**

- The pace: whether 18 to 24 walked turns per cave is wanted, or caves should be smaller still.
- A wall terrain (dark, flat, a slab or so over the floor) and a floor terrain.
- Lamp reach against sight.
- Ruins have no layout yet.

## 12. Stage 1 as built (2026-12-14)

Caves are walked into in the game. How it works is in `docs/TECHNICAL.md` ("Cave interiors"); this is what was decided and found.

**Decided in building**

- **Entering is the old Search.** Same action, turn, Wake and guard; the button says Enter. Nothing is spent by entering.
- **The first chamber reached holds the cave's own find**, whichever chamber that is; each later one is a room, the last the heart. No content was written.
- **The "way on" pick is gone inside.** Walking to the next chamber is the choice. A shut door seals what is left.
- **The world waits, and walking takes no time.** A step inside is not a turn and adds no Wake (decided the same day, after the first build made a step a turn: a cave should not cost turns to be in). No enemy moves and nothing falls. A turn spent inside (an item used, a wait) passes as anywhere.
- **Leave is free and only at the mouth.** A cave left with a chamber opened is spent; left untouched, it can be entered again.
- **The save** always has an `interior` part (null on the map), and stores which chambers were opened and with what. `SAVE_VERSION` 45.

**Found**

- Long fuzz, 6 seeds × 3 strategies × 4 expeditions: 20 caves gone into, 617 saves made inside restored (91 with a scene up, 214 in a fight), 91 forks played on, no failures. Fewer caves than the prototype's 29 because the bots now choose: the cautious bot leaves most caves be.
- Flat slabs at 60% of the day's light shut out read as a cave in the game as on the bench.
- On a phone the cave shares the middle of the screen with the Pack and Log buttons; a chamber can sit under them. The camera may want to sit lower inside (stage 3).
- A fight inside shows the outdoor backdrop of the cave's door. It needs its own (stage 3).
- The pace question of section 9 was answered for turns: a step inside costs none, so a cave takes the one turn it always did and the balance sim's clock is as it was. Whether the walk itself is worth making is still open: nobody has played it by hand.

## 13. Stage 3 as built, for caves (2026-12-14)

Built before stage 2 (ruins), so it covers caves only. How it works is in `docs/TECHNICAL.md` ("Cave interiors: feel"); this is what was decided and found. Ideas used: 11, 12, 14 to 19, 23 to 26, 34, 35, and 8 in part.

**Decided in building**

- **Sight is by line of sight, not a radius.** Idea 19 gave the numbers (2, and 4 with the Lantern). A plain radius of 4 showed most of a small cave through the rock from its mouth, so rock stops the light. The walls of lit floor are shown with it, so lit floor never borders the unknown.
- **The unknown is rock.** Section 11 found the low dark slab "the wrong way up". Unknown hexes now stand as high as the walls, and the land's cloud banks are left out, so a passage not yet seen is one more piece of wall.
- **Darkness hides nothing that is known.** Remembered floor stays drawn, dim. Only ground never seen is dark.
- **A tap into the dark walks towards it,** to the nearest seen floor. Without this, two hexes of sight meant a tap every two steps on exactly the right hex.
- **The crossing takes its action under black.** Enter and Leave fade first, then the turn is taken, then the cave is shown. Nothing of the rules waits on the picture: bots and tests take the same actions with no veil.
- **The weather outside is still heard,** dulled (idea 23), and thunder with it, with no flash (idea 35).
- **The journal says how far in, the site says it after.** Nothing is kept per cave beyond that line: stage 5 is still where persistence would start.

**Found**

- The fuzz was unchanged by the new sight: 20 caves gone into, 617 saves made inside restored, 91 forks, no failures.
- On a phone-size screen the cave with two hexes of sight sat under the Log button. The wanderer now stands in the middle of what the side columns leave free; the browser check passes there with touch taps.
- A fight in the cave's light reads well with the wanderer's lantern as the only strong light.

**Not built from this stage's ideas**

- A "Brighter interiors" setting (33), depth pips (28), mist and motes (21), a pool of other lights (22), turning the map on entry (17: the mouth is already at the foot).
- The way home line as the way out (27): the mouth has its arch mark and the place card.

**Open**

- Nobody has heard the sounds or played it by hand. Two hexes of sight without the Lantern is the number most likely to need changing.
- Ruins (stage 2) will need their own wall and floor terrain, light grade and echo; the hooks (`frame.inside`, `unknownHeight`, `lamp`, `ambience.set({ inside })`) take numbers, not a cave.

## 14. Stage 2 as built: ruins (2026-12-14)

Every ruin with a scene is walked into, great ruins and the keepers' keeps included. The rules are the cave's (section 12) and so is most of the feel (section 13); how it works is in `docs/TECHNICAL.md` ("Ruin interiors"). Ideas used: 10, 38 in part (built against worn), 40, 41, and the "loops, not trees" lesson of section 3.

**Decided in building**

- **A ruin is built where a cave is worn.** Every room is a whole hexagon of seven hexes, every way between rooms a doorway one hex wide, and the walls stand to one height. Nothing wanders.
- **A court, not a tunnel.** The door opens on a court that holds nothing. The rooms open off it, so from the court the wanderer sees the doorways and chooses which to walk to. This is what replaces the "way on" pick for ruins: a choice made by looking, not from a list.
- **The heart is straight across from the door.** Door, court and heart lie on one line (the nave). Any room may still be walked first, and the first holds the site's own scene, as in a cave.
- **The plan follows the walls outside** (idea 10). The door is on a side with no wall over it. Wings are built towards the standing walls first. A wall with no wing over it has a three-hex cell under it. A ruin of one wall is a court and little else; one of five is most of a house.
- **Rings to walk.** Two wings side by side share a doorway, and so does a wing beside the heart, so most ruins have more than one way round.
- **A great ruin is a ring larger,** and its heart is a hall of seventeen hexes with two piers standing in it.
- **Three hexes of sight, four with the Lantern.** A ruin is half open to the sky, so the Lantern matters less than under ground. Three hexes is what shows the middle of each wing from the middle of the court.
- **More of the day's light** (a third shut out, against a cave's six tenths), the music left as it is, the weather nearer and brighter in the ear, no drip, and a step that comes back once and soon.
- **What was upon the wanderer waits at the door.** An enemy beside the wanderer no longer starts its fight on the turn they go in, and no travel event opens on it (section 9, "hunted at the door": the pursuers wait). This holds for caves too, where it was a gap: such a fight would have been a save the game refused.
- **A held ruin is entered once its guard is down,** as it was searched before. Nothing of a keep is its keeper's own yet (idea 54).

**Size**

| Ruin | Radius | Floor hexes | Steps from the door to the heart |
|---|---|---|---|
| Two rooms (one to five walls) | 5 | 23 to 32 | 6 |
| Three rooms (one to five walls) | 5 | 30 to 36 | 6 |
| Great, three rooms | 6 | 46 | 7 |
| Great, four rooms | 6 | 50 | 7 |

Measured over 300 seeds each. A ruin is about the size of a cave of the same depth (section 11), and the heart is nearer the door: 6 or 7 steps against a cave's 9 to 12.

**Found**

- Long fuzz, 6 seeds × 3 strategies × 4 expeditions: 127 caves and ruins gone into (101 of them ruins), 3807 saves made inside restored (671 with a scene up, 1292 in a fight), 544 forks played on, no failures.
- Balance sim against the code before (`npm run sim -- --seeds 20`, 120 expeditions a strategy, the same seeds): the cautious bot falls on 0.8% of expeditions (was 3.3%) and banks 52.0 insight (was 47.9); the greedy bot falls on 16.7% (was 20.8%) and banks 74.0 (was 71.6); the rusher falls on 37.5% (was 30%) and banks 96.4 (was 109.6), with one site fewer an expedition (4, was 5). The bots now walk to the nearest room while above 60% health where they used to take the first way on offered, so some of this is the bots and some is noise at this size; the rusher's fall is the one to watch.
- Walked in headless Chrome at desktop and phone size, a small ruin and a great one: Enter, the name card, a reload inside, taps to the first room, its scene, a reload on the scene, Leave. No console errors.
- With paving and wall tops near one colour the plan did not read; the walls are now paler than the floor.
- Most tests that searched a ruin and expected its scene at once had to walk in first (`tests/helpers/interior.js`).

**Not built from this stage's ideas**

- Three levels by tier (42), new pieces (43), light as a resource (45), traps, keys and mechanisms (46 to 49), the standing dead and patrols (51, 52), indoor fight terms (53), keeps that teach the weakness (54).
- A light grade for each set (20), and weather drawn inside (it is heard only).

**Open**

- Nobody has played a ruin by hand or heard it.
- The way-on pick is now dead in play: every site with rooms is walked. The code is still there.
- Ruin scene texts were written for a menu of rooms; some narrate a walk the player now makes.

## 15. Interiors come alive (2026-12-15)

Built as four tracks side by side (the air, the marks and moments, the fall, the fights), then put together. How it works is in `docs/TECHNICAL.md` ("Interiors come alive"). Ideas used: 20, 21, 22, 26, 27, 28, 53, 70, 87, 97 and 101 (adapted), and parts of 96 and 104.

**Decided in building**

- **Nothing new hides anything.** The air is additive; the eyes show only what is true (a room whose scene can fight, or with a bones tell), and before any room is opened the site's own scene is one pair of eyes, since it goes to whichever room is entered first.
- **The fall is by rings, not rooms** (idea 97 adapted). One ring of floor per step from the heart; the first ring waits so any shortest way out keeps two rings in hand. Being caught throws the wanderer towards the door and ends the fall; idea 101's drop into an undercroft is not built.
- **Escaping is worth one more place explored,** and nothing else: you were the last to see it.
- **Four indoor terms** (idea 53): In the dark, In the narrows (only the foremost enemy acts), Under the vault (loud cards count double), Lit hall (no dark, 1 Glow).
- **The Home line is the way out inside** (idea 27), with an edge badge when the door is off the screen.

**Found**

- Fuzz, 6 seeds × 3 strategies × 4 expeditions, everything together: 126 places gone into (101 ruins), 3628 saves inside restored (642 with a scene up, 1207 in a fight), 511 forks, 59 places came down and all were outrun (the bots run straight out, so "caught" is covered only by unit tests and a browser script), no failures.
- Balance sims on each track alone moved within noise. The fall's +3 insight per escape lifts the cautious and greedy bots' insight a little.
- A ruin court's air costs about 0.25 ms a frame; a cave's no measurable change.
- "In the narrows" is rare: it needs two enemies and a tight cave hex. "Lit hall" needs a light kindled first, which the bots almost never do.

**Open**

- Nobody has played a fall, or heard the new sounds. The 20% harm, the chances and the shake on every ring are untuned.
- Eyes can move as rooms are opened (what each would hold changes); honest, but may read as twitchy.
- Rubble in a ruin is the wall terrain, so it reads as wall more than heaped stone; no 3D rubble art.
- No air in fights inside; no rain through the shaft; a great ruin's heart hall has no shaft of its own.

## 16. Interiors are built (2026-12-15)

Built as four tracks side by side (ruins, caves, the picture, mechanisms), then put together. How it works is in `docs/TECHNICAL.md` ("Interiors are built").

**Decided in building**

- **Walls are cut away by the turn of the map,** never faded: a tall piece stands only where no floor is behind it.
- **The dark is empty.** What is unknown is not drawn inside, rather than drawn as rock.
- **No mechanism is ever needed.** Gates bar a cell and a short cut; every room can be walked to without the winch.
- **The odds are told.** The sleeper's chance of waking is on the button, and a reload does not change it.

**Found**

- Fuzz: 300 visits to caves with a sleeper, 192 stepped up to (47 left, 78 robbed, 29 woken, 38 set on), 45 winches turned, no failures. Four falls of 186 were never outrun: in each the wanderer had died in the heart's fight and the fall was announced afterwards. That is fixed.
- Balance (20 seeds): defeats moved 5% to 7%, 15% to 22% and 36% to 33% for the cautious, greedy and rusher bots. Deaths inside fell from 9 to 1 and those outside rose from 58 to 72, which looks like changed routes; it was not proven.

**Open**

- Nobody has played a gate or a sleeper by hand, or tried the new detail on a real phone.
- About one bot visit in seven walked every chamber of a cave without passing its den.
- The bots never took a fled sleeper's find in the fuzz; a browser script and unit tests cover it.
- From straight ahead, a gate on the court's left or right side is seen edge on; turning the map shows it.
