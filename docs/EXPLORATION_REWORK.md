# Exploration Rework — Sites, Choices, the Wake and Research

**Status:** Approved (2026-11-28). Being built in the order of §13; W01–W13 are done, and the playtest gate after W05 passed (2026-11-28): the ruins scenes stay as they are. §15 records the open questions and the ones already settled. Since W06 the Wake is the game's only clock, and the stamina, night and threat rules of the earlier expedition rework are gone.
**Revises:** the earlier expedition rework's stamina and fatigue, threat, loot and progression (that document was removed after W07; it is in git history), and the POI sections of [`GAME_DESIGN.md`](GAME_DESIGN.md).
**Keeps:** the hex world, fog and walked ground, battle scenes with gear cards and charged cards (G07–G08, G11), distance tiers (G10), blueprints and sanctuary crafting (G12–G13), versioned saves (Task 13), and every design pillar in `GAME_DESIGN.md`.
**Removes:** stamina, fatigue, day parts, hunger, nights, the camp screen and night ambushes (G05, G09). The Wake (§5) is the only clock.

---

## 1. The problem
The current expedition has a lot of systems and few decisions.

- **Every step looks like every other step.** Moving one hex and paying stamina is bookkeeping. The player rarely chooses *between* things, they just walk.
- **Places are slot machines.** Search → roll a weighted table → "stone ×3". Nothing to decide, nothing to read, nothing to remember.
- **Loot doesn't change play.** Wood, stone and herbs only feed more of the same cards.
- **There is no question to answer.** Nothing in the world asks the player to wonder what happened, or what is further in.
- **Pressure is slow attrition.** Fatigue, food and threat erode the run quietly. There is no moment where the player has to get out *now*.
- **Getting home is the dullest part.** A return means walking back over known ground.

## 2. What we want an expedition to feel like
The reference points are mechanics, not content: a run that builds to a climax and a base that grows from what you haul out of it (*Pacific Drive*); short scenes with a few visible options and a choice of rewards (*Slay the Spire*); a hostile place with rules you learn, finds with a catch, and dead people's notes that lead somewhere (*S.T.A.L.K.E.R.*).

**Rework pillars** (in addition to the ones in `GAME_DESIGN.md`):
1. **Every stop is a choice.** Arriving somewhere puts two or three options in front of the player, each with a different cost or risk.
2. **See it before you go.** Destinations show on the horizon with a hint of what they hold, so the player plans a route instead of wandering.
3. **Loot changes how you play.** The best finds bend the rules, and most of them come with a catch.
4. **The land has rules you learn.** Anomalies and events reward knowledge carried between expeditions. The player gets better, not only the character.
5. **An expedition has an arc.** Calm at the start, tense in the middle, a dash for the exit at the end.
6. **Growth opens the map.** Progression unlocks *places*, not only bigger numbers.

## 3. The loop
1. **Sanctuary.** Pick a **lead** (§9) or a **research target** (§10). Craft cards, choose relics, set out from the sanctuary or from an attuned waystone (§8).
2. **Travel.** Click a sighted **site** (§4). The route shows its Wake cost, and the path walks itself. A leg can be interrupted by an enemy, an anomaly or a **travel event** (§5).
3. **Site.** An **event** with choices (§6): a fight, a gamble, a tool check, a clue, then a **pick 1 of 3** reward (§7).
4. **Push or extract.** **The Wake** (§5) climbs with every leg and every site and never falls on its own. The player weighs the next site against the way out. There is no resting: past a point, the Wake makes staying out impossible.
5. **Extract** by walking into the sanctuary ward or by holding a **waystone** while it opens (§8).
6. **Home.** Research what you brought back (§10). That unlocks tools that open gated parts of the world, plus relic slots and other permanent gains. Set out again.

Death loses what you carried. It never loses knowledge, research, attuned waystones, leads or the map (§11).

---

## 4. Sites and sighting
A **site** is any place with an event: today's POIs (ruins, camp, chest, shrine, cave) plus the new kinds this rework adds (§6.4). Resource nodes stay as they are and are not sites.

**Sighting.** A site can be seen from further away than the terrain around it:

| Site | Sighted from | What the player sees through fog |
|---|---|---|
| Ruins, waystone | 8 hexes (hills +2) | a silhouette and its type |
| Camp | 6 hexes | smoke, or "a cold hearth" once it's been visited |
| Cave | 5 hexes | a dark mouth in the rock |
| Shrine | 6 hexes | a pale stone |
| Anomaly field | 4 hexes | a shimmer, with no exact hexes until studied (§9.2) |

Sighting uses a line-of-sight check against `blocksSight` terrain, so hills and clearings matter. "Hills +2" means the player standing on hills (W05). Chests aren't sighted from afar. A sighted site is pinned on the map even if the ground around it is still unknown. Tapping it routes to the mapped hex nearest it.

**Hints.** Each sighted site shows one line chosen from its event: "Voices, or wind through stone." "Something metal catches the light." "Fresh tracks lead inside." The hint is true but incomplete. Its job is to make two sites feel different before the player commits.

**Route preview.** Clicking a site, or any hex, shows the path and its **Wake cost** (and, beyond Breaking, the health it will cost) before the player confirms. It also marks any known anomaly on the route. Pathfinding avoids anomalies the player has studied.

## 5. The Wake
One number replaces stamina, fatigue, day parts, hunger, nights and threat. **The Wake** is how strongly the land has woken around you. It only goes up while you're out, and it resets to 0 when you extract. There is no camping and no resting. An expedition ends because the Wake gets too strong to stay, or because your health runs out first.

### 5.1 What raises it
| Gain | Draft value |
|---|---|
| Travel | +1 per 4 move-cost onto new ground, +1 per 8 on walked ground (tracked as a fraction, so short hops still count) |
| Resolving a site | +3 when it is opened (searched, opened or read), whatever is chosen; some options add more or take some away |
| A battle | +2 when won, +4 when fled |
| Gather | +1 |
| Events | as written: "The bell rings out across the valley. (+10 Wake)" |

Walked ground stays cheaper, so known paths home stay cheap, as they are today. A few things lower the Wake (killing the Hound, a rare event, a relic), but nothing lowers it by much, and the player can never wait it out. Two are the player's to choose (2026-12): slaying the beasts the Wake brought (WAKE.slainSettle each, the fight's own Wake counted first) and leaving a site be (WAKE.leaveSettle, forgoing it); neither takes it below WAKE.settleFloor (two thirds) of the expedition's peak, so the clock still runs one way over an expedition.

### 5.2 Bands
| Band | Wake | Effect (built on the G09 threat table) |
|---|---|---|
| Quiet | 0–24 | the world as generated |
| Stirring | 25–49 | enemies notice you from 1 hex further; darker travel events join the pool |
| Restless | 50–74 | an extra spawn appears beyond sight after each site; wolves run in pairs; skeletons leave their ruins; waystone holds have a second wave; enemies +1 damage |
| Surging | 75–99 | enemies +3 damage; anomaly fields grow by one ring |
| **Breaking** | 100+ | **the Hound** (§5.3) hunts you; travel events are hostile; site rewards are doubled; **the land starts to hurt you** (§5.4); waystone holds have a third wave |

The HUD shows the Wake as a bar with the band marks. Crossing a band gets a readout line and a short screen effect, because it's meant to be noticed.

### 5.3 The Hound
At 100, one Hound is placed at the edge of sight (once per expedition; W10). It moves every turn, never leashes and gets stronger the deeper it is (tier scaling, as for other enemies). Killing it is possible but costly. It drops a guaranteed relic and sets the Wake back to 85, which buys a little time but not much. The usual answer is to run for a waystone or the ward.

### 5.4 Past Breaking: why you can't stay
The Wake has no cap. From 100 on, travel costs health as well as Wake: **1 health per 4 move-cost, +1 for every 10 Wake above 100**. At 100 a walk home over known ground is survivable. At 130 the same walk costs four times as much health, and every site visited makes it worse. The bar shows the health cost of the route home once Breaking is reached.

This is the "get out now" moment. A greedy player can push into Breaking for the doubled rewards, but only with a short way out planned. A player who reaches 130 far from a waystone is going to die.

### 5.5 Health is the second limit
With no rest, health only comes back from items (herbs, food, rations and potions, which all still heal), from events (Stillwater, §6.2) and from relics and cards (Weeping Stone, Herbal Surge). Every fight therefore costs something for the rest of the run, and a heal in a reward pick is a real option.

### 5.6 Travel events
Each leg of travel has a chance of a **travel event**: 15% plus 1% per 4 Wake, checked every 6 move-cost of new ground (walked ground: every 12). A travel event is a short event (§6) with one or two options, such as a hurt traveller, a strange light, a collapsed bridge, a cache under a cairn or tracks to follow. Some are free gifts, and from Stirring on some are hazards. They stop the auto-walk, and the route stays planned.

### 5.7 What's cut
| Current system | Becomes |
|---|---|
| Daily stamina, the doubling on new ground, nightfall | the Wake (walked ground stays cheaper) |
| Fatigue, the Endurance upgrade | cut: the Wake does the job of making long runs harder. Endurance's place is taken by the Ward Charm research (§10.1) |
| Day parts, days and nights | cut; the report records the peak Wake and the sites visited instead |
| Hunger, supper | cut: food and rations are healing items only |
| Threat levels | Wake bands (§5.2) |
| Camping, the camp screen, night ambushes | cut. The ambush rules (G09) are reused for the Wake band spawns and for waystone holds |

---

## 6. Events
Events are the heart of this rework. Each site holds one event, and resolving it marks the site done. Some events chain into a follow-up on the same site or set up a lead elsewhere.

### 6.1 Shape
Events are data (`src/data/events/*.js`), resolved by a pure module (`src/systems/events.js`) that takes the game state and a seeded RNG and returns effects. Rendering and UI stay separate (`src/ui/eventPanel.js`).

```js
{
  id: 'wiredCorpse',
  sites: ['ruins', 'camp'],          // where it can appear
  tiers: ['inner', 'mid'],            // distance tiers it can appear in
  minWake: 0,                         // optional band gate
  unique: false,                      // true: once per world (lore, set pieces)
  hint: 'Something metal catches the light.',
  text: 'A man sits against the wall, long dead, a satchel in his lap. A thin wire runs from its strap into the rubble.',
  options: [
    {
      label: 'Cut the wire',
      requires: { tool: 'knife' },     // shown greyed with the need, if unmet
      outcomes: [{ weight: 1, text: 'The wire parts cleanly.', effects: [{ reward: 'satchel' }] }],
    },
    {
      label: 'Pull the satchel free',
      risk: 'Something may be waiting for that.',
      outcomes: [
        { weight: 2, text: 'It comes loose.', effects: [{ reward: 'satchel' }] },
        { weight: 1, text: 'A hiss, then fire.', effects: [{ damage: 5 }, { reward: 'satchel' }] },
      ],
    },
    {
      label: 'Read the note pinned to his coat',
      outcomes: [{ weight: 1, text: '"Ashford cache. Split oak, east of the drowned chapel."', effects: [{ lead: 'ashfordCache' }] }],
    },
    { label: 'Leave him be', outcomes: [{ weight: 1, effects: [] }] },
  ],
}
```

**Requirements** can name a tool, an item and count, a relic, a piece of knowledge (a studied anomaly, a lore entry), or a minimum health. An unmet option is **shown, greyed, with what it needs** ("Rope: climb down"). That shows the player what research would open up.

**Risk text** describes a gamble in words, never as a percentage. Players learn the odds by playing.

**Effects:** `reward` (a pick, §7), `items`, `heal`, `damage`, `wake`, `battle` (enemies plus arena modifiers, then continue), `relic`, `card`, `blueprint`, `lead`, `lore`, `reveal` (radius), `study` (an anomaly), `chain` (to a follow-up event), `spawn` (an enemy on the map).

**Selection:** a site's event is drawn by seed from the pool for its type, tier and Wake when the player first discovers the site (sighted from afar or its hex seen; not at world generation, so Wake gates can apply), and saved on the site. Drawing it on discovery rather than on arrival (W05) is what lets the hint (§4) come from the event. Non-unique events don't repeat within an expedition. Unique events appear once per world.

### 6.2 Three examples
**The Bell Tower** (ruins, mid, unique). *The tower still has its bell. The rope is rotten but it would take one pull.*
- *Ring it.* +15 Wake. Every site within 10 hexes is sighted at once, and their hints show.
- *Climb it* (needs Rope). Reveal a radius of 8, and find a relic at the top.
- *Search the base.* A normal pick of 3.

**Stillwater Pool** (anomaly site, any tier). *The water doesn't ripple when you drop a stone in.*
- *Wade in.* The pool heals you fully, and the Wake rises by 20 while you're in it.
- *Fill a flask.* Gain a **Stillwater Sample**, a research input (§10).
- *Throw in something you don't need.* Lose one item, and gain one random charged card of the same tier.

**The Last Camp of Wren Hale** (camp, inner, unique, the first lore event). *A bedroll, a cold fire, a journal. The last page is torn out.*
- *Read the journal.* Lore 1, and a lead to the torn page.
- *Take his pack.* 2 rations and a healing potion.
- *Both.* Lore 1, the lead and the pack, but it takes a while: +8 Wake, and roll a travel event.

### 6.3 Pool size
For the vertical slice (§13), write 8 ruins events. For the full build, aim for at least 6 per site type per tier, about 15 travel events, and 10–12 unique set pieces carrying the lore.

### 6.4 New site types
| Site | Where | What it's for |
|---|---|---|
| **Waystone** | 1–2 per tier ring, on high ground | extraction and fast travel (§8) |
| **Anomaly field** | a cluster of 3–7 hexes, more of them deeper in | relics inside; the rules are something to learn (§9.2) |
| **Wreck / fallen explorer** | anywhere, more on old routes | lore, leads, and gear with a story |
| **Gated site** | behind a tool gate (§10.2) | richer events and unique set pieces |

---

## 7. Rewards
### 7.1 Pick 1 of 3
Most good outcomes give a **reward pick**: three cards drawn from a named pool for the site's tier, and the player takes one (or skips). That replaces the current single roll on a find table. The choice should usually be between kinds of thing: a heal or a charged card or a relic, not three piles of stone.

| Pool | Draws from |
|---|---|
| `satchel` | healing items, other consumables, one charged card |
| `cache` | consumables, charged cards, one gear item |
| `reliquary` | two relics and one charged card |
| `materials` | wood / stone / herbs bundles, one research sample |

Materials are still worth having: they craft cards (G13) and feed research (§10).

### 7.2 Relics
Relics are carried items that change the rules. The player has **relic slots** (2 to start, raised by research). A relic in the pack but not slotted does nothing. Most relics have a catch.

**Unidentified relics.** A new relic shows its upside only. The catch is "???" until it shows itself (the first time it applies) or until the relic is researched at the sanctuary. After that, every copy of it in this world is known.

| Relic | Upside | Catch |
|---|---|---|
| Glass Moth | anomaly fields show their exact hexes | +1 Wake per leg |
| Hollow Coin | each reward pick shows 4 options | the first battle of each expedition starts with an extra enemy |
| Grave Lantern | sight +2 | enemies notice you from 1 hex further |
| Iron Seed | +6 max health | the Wake starts each expedition at 15 |
| Weeping Stone | heal 2 after each battle | can't flee from battles |
| Thornknot | enemies that strike you take 1 damage | herbs and potions heal half |
| Still Hourglass | resolving a site adds no Wake | the Hound comes at 80, not 100 |
| Ember Tooth | charged cards have +1 charge when found | lose 1 health after each battle |

Relics are lost on death, like the pack. Researching one makes it known and can unlock a permanent improvement (§10).

W04 built the four relics that work before the Wake and anomalies exist: Hollow Coin, Weeping Stone, Thornknot and Ember Tooth. The Weeping Stone's catch shows itself at the start of its first fight, the Hollow Coin's at the first fight of an expedition, the Thornknot's at the first halved heal, and the Ember Tooth's after its first fight. The Ember Tooth's hurt never takes the player below 1 health. W06 left the Wake's relics for later; W10 built the Iron Seed (its maximum health changes as soon as it is slotted or unslotted, and its catch shows when an expedition starts with it) and the Still Hourglass (its catch shows when the Hound comes early). The Glass Moth comes with W11, and the materials pool's research sample with W13 (built).

---

## 8. Extraction: waystones
Walking home still works. Waystones are the alternative, and they're how a deep run ends with a bang instead of a long walk back.

- **Touching** a waystone not yet attuned **attunes** it for good: an event and a line of text, no fight, and the expedition goes on. (Until the reach-the-pass change the first hold attuned it, and a hold won ends the expedition, so a run could buy at most one forward base, with itself.)
- **Activating** an attuned waystone starts a **hold**, the way home from it: a battle scene on the waystone's hex in which enemies arrive in waves for a set number of battle turns (draft: 6). W09 settled the number of waves at 1 in the Quiet and 1 more per Wake band (Breaking: 5), one enemy each, as a draft for W14; that made a hold past Restless all but hopeless, so it is now 1 in the Quiet and Stirring, 2 at Restless and Surging and 3 at Breaking. Survive, and the waystone opens and returns you to the sanctuary, keeping everything. Smoke Bomb and fleeing end the hold without extracting.
- **Once attuned**, the sanctuary's set-out screen can start an expedition from any attuned waystone, with the Wake starting at 10. That is what makes the deep tiers reachable without a long walk back over the Inner Wilds every time.
- Activating at Wake 0–24 is cheap (1 wave) and at Breaking it is a real fight. Pushing deeper makes the way out harder too.

The hold reuses the battle scene (G08) with a turn counter and arrival waves. It is the one new battle mode in this rework.

## 9. Mystery
### 9.1 Leads
A **lead** is a note, a reading or a rumour that points at a place. It's stored permanently in the journal and survives death.

- A lead marks a **search circle** on the map (radius 2–3), not an exact hex: "Split oak, east of the drowned chapel."
- Inside the circle, the hidden site is revealed when the player is within 1 hex of it, or at once with the right relic. (W12 built the reveal by distance. The relic is not built yet: no relic in §7.2 does it, and W13 left it for a later relic.)
- A lead's site holds something better than its tier usually allows: a unique event, a blueprint, a relic or a lore entry.
- The sanctuary's set-out screen lists open leads, so a lead is also a goal for the next expedition.

### 9.2 Anomalies
Anomaly fields are clusters of hexes with rules. Before an anomaly is **studied**, its field shows only as a shimmer, and its exact hexes and its rule are unknown. It is studied by an event option, a research project or the first time its rule affects the player. After that its journal entry is filled in, its hexes show and pathfinding avoids them.

| Anomaly | Rule | Inside |
|---|---|---|
| Drift | stepping in pushes you 1–2 hexes along its current | relics where the currents meet |
| Stillwater | no enemy enters; each step costs +3 Wake | samples, a guaranteed heal |
| Hollow Light | reveals radius 6 around it while you stand in it; draws every enemy within 8 | caches |
| Mirefog | enemies can't see you; −1 health per 2 steps without a Filter Mask | the richest relics |

**Probing:** the player can throw a stone (1 stone, no Wake; W11 made it take a turn) at a hex within 3. If the hex is part of an anomaly field, the probe shows it. That gives stone a use in the field, and makes crossing an unknown field a careful, step-by-step business.

**Heartfall (2026-12-11; research, the six concepts and the panel's vote: `tools/browser/mockups/anomalies-rework/index.html`).** The "Inside" column above is replaced: what a field holds is its **Heart**, and taking it is the field's whole danger and its whole reward.

| Field | Heart | In the socket (rank I / II) | Caught in its waking ground |
|---|---|---|---|
| Drift | Wind-knot | walked ground costs half the Wake / none | thrown 2 hexes back towards the heart |
| Stillwater | Unrippled | the Wakestorm does half its harm / none | +6 Wake |
| Hollow Light | Noon-seed | sites within 10 / 16 hexes sighted at setting out | every beast within 14 comes |
| Mirefog | Mire-breath | beasts notice you from 1 / 2 hexes less | the heaviest harm (a Filter Mask takes most of it) |

- **State by the Wake.** Asleep below Restless (the scene opens, and says so; nothing is spent by looking), lit from Restless, blazing at Breaking or while a Wakestorm is coming. A heart that still holds its Heart is a shelter from the storm. A Heart lifted blazing is rank II.
- **The lift** is one option on the heart's card, with its prize and its price written on it. It spends the site, adds 15 Wake, sets every beast within 8 hunting and looses the Hound.
- **The run.** The field's own rule ends; its ground wakes in rings from the heart, one a world turn, starting 2 turns behind you and reaching 6 hexes. A world turn that ends on waking ground costs 15–25% of maximum health by kind, and can kill. A fight, won or fled, costs a ring. Routes keep off waking ground and the ring it takes next; the map shows both; the line under the Wake bar says how far behind it is.
- **The ending.** Home: kept for good, and set in the sanctuary's socket if that is empty (one Heart is set at a time, changed only at home). A second no better than the one owned pays 12 insight. A defeat: it lies with your remains and comes back with them. A turned-over heart (the land's turnover) holds a Heart again.
- Left for later from the vote: Wonders built from Hearts, and fields that breathe.

### 9.3 Lore and the centre
The lore runs as about 10 numbered **fragments**, found in unique events, leads and research. Taken in order, they answer one question and point to one place deep in the Frontier.

**Premise** (adopted 2026-11-28):
> The shrines were built by an order that put the land to sleep. The sleep is ending: that is the Wake, and it stirs wherever people walk. Years ago an expedition company went to find out why. Their camps, wrecks and notes are scattered across the Wilds, getting thicker towards the place they were heading. None of them came back.

The last fragment is a **set piece site** in the Deep Frontier, gated behind two tools. It doesn't need to end the game, but it should change something in the world (for example, a new tier opens beyond it, or the Wake bands shift).

---

## 10. Progression: research
### 10.1 Research replaces most of insight
Between expeditions the sanctuary's **Workshop** lists research projects. Each needs **specific inputs** brought home: a relic, a sample, lore, materials. When it's done it unlocks something permanently. That gives each expedition a concrete personal goal ("I need a Stillwater Sample") and keeps the reason to return alive.

| Project | Needs | Unlocks |
|---|---|---|
| Climbing Rope | 6 wood, any lore (W13: one fragment of any kind, since only one is found in ruins) | **Rope**: cliff and chasm sites; "climb" options |
| Lantern | 4 stone, a Hollow Light sample | **Lantern**: deep cave rooms; "in the dark" options |
| Filter Mask | 6 herbs, a Mirefog sample | **Filter Mask**: Mirefog is safe to walk |
| Raft | 10 wood, a Drift sample | **Raft**: cross deep water (today unwalkable) |
| Climbing Picks | 8 stone, Rope, lore 4 | **Picks**: cross mountains (today unwalkable), slowly |
| Ward Charm (2 levels) | 6 wood, 4 stone; then 8 stone, 4 herbs, lore 3 | Wake from travel −15% per level |
| Relic case | any 2 researched relics | relic slots +1 (twice) |
| Study (per relic) | the relic | the relic is known; some unlock a sanctuary item |
| Study (per anomaly sample) | the sample | the anomaly is studied |

### 10.2 Tool gates
Tools are kept permanently (they aren't lost on death). Each one opens **terrain** and **event options**:

- Deep water and mountains become crossable, with the Raft and the Picks. Today they are walls, and they become parts of the map you couldn't reach before.
- Gated sites (§6.4) sit behind them, holding richer events and lore.
- Every event can have tool options (shown greyed until owned), so early runs keep showing the player what's out of reach.

This respects the `GAME_DESIGN.md` pillar that progression unlocks capabilities rather than hard-gating the world: everything in the Inner and Mid Wilds can be reached with no tools, and gated sites are extras.

### 10.3 What's left of insight
Insight stays as a small currency for the stat upgrades Survivor, Cartographer, Pathfinder, Scavenger and Bandolier. Endurance is cut along with stamina (§5.5). Insight is earned by discovery: new site types, events resolved, lore, anomalies studied and tiers reached. It's no longer earned per hex mapped, so it rewards finding things rather than covering ground.

## 11. Death
- **Lost:** the pack, the pouch, relics carried (slotted or not).
- **Kept:** the map, walked ground, attuned waystones, tools, research, leads, lore, studied anomalies, known relics, blueprints, insight.
- **Your remains:** where you died becomes a site for the next expedition, holding the pack and relics you had (not the pouch). If you reach it before dying again, you get them back. If you die before reaching it, the newer remains replace the older ones. That gives a defeat a reason to go back out. *(Changed 2026-12-12 after a playtest: every set of remains is kept, a fall leaves all its unsecured insight with them, and attuned waystones make insight safe; see `TECHNICAL.md` → "Insight in the wild".)*

## 12. Combat changes
The battle rules (G07) and scene (G08) stay. What changes is when fights happen and what's at stake:

- Fewer random roaming fights. More fights come from events, with modifiers the event describes ("in the dark: sight 1", "on the bridge: no flanking", "the ceiling is coming down: 4 turns").
- The **waystone hold** (§8) and the **Hound** (§5.3) are new.
- Relics change battle rules (Weeping Stone, Thornknot), which gives the deck more ways to build.
- Charged-card loot moves into reward picks (§7.1).

---

## 13. Build order
The first five tasks are a **vertical slice**. They test whether events and choices make the game fun before the larger systems change. Stop after W05 and playtest.

| # | Task | Depends on | Notes |
|---|---|---|---|
| W01 | Event engine | — | done 2026-11-28: pure module, data shape §6.1, requirements, weighted outcomes, effects, chains; seeded; tests |
| W02 | Event panel | W01 | done 2026-11-28: HTML panel, greyed requirement options, outcome text; keyboard and touch |
| W03 | Ruins events | W02 | done 2026-11-28: 8 events for ruins (inner + mid); ruins use events instead of find tables; deep ruins keep theirs until W08 |
| W04 | Reward picks and relics | W03 | done 2026-11-28: pick 1 of 3 (§7.1); Hollow Coin, Weeping Stone, Thornknot and Ember Tooth, unidentified until their catch applies; 2 slots; the sentry and the cold altar hold reliquaries |
| W05 | Sighting and hints | W03 | done 2026-11-28: sites seen from range (§4) and pinned in the fog, hint lines, a route towards a sighted site with the current costs; a site's event is drawn when it is discovered |
| — | **Playtest gate** | W05 | passed 2026-11-28: one ruins visit makes the player stop and think, so the events stand |
| W06 | The Wake | W05 | done 2026-11-28: replaces stamina, fatigue, day parts, hunger, nights, camping and threat (§5), with the bands' Quiet-to-Surging effects, doubled finds and the health cost past Breaking; the Wake bar; the camp screen and Endurance removed; ruins options with Wake costs; save format 13 |
| W07 | Travel events and auto-walk | W06 | done 2026-11-28: travel event checks (§5.6) and 7 starter travel events; a walk towards a sighted site goes on in legs until it is in reach; legs stop for a travel event or a band crossed, and the walk never takes a step that would kill you past Breaking (§5.4); save format 14 |
| W08 | Events for every site type | W06 | done 2026-11-29: 6 camp, 5 chest, 6 shrine and 6 cave events across the tiers, 4 for deep ruins; the travel pool filled to 16, hostile at Breaking; shrines open scenes, their reveal an option at each |
| W09 | Waystones and the hold | W06 | done 2026-11-29: 1 waystone in the Inner Wilds and 2 in each other tier, on high ground; the hold (6 turns, 1 wave in the Quiet and 1 more per band); attunement kept through death; set-out from an attuned waystone at Wake 10; save format 15 |
| W10 | The Hound | W06, W09 | done 2026-11-29: the Hound at Breaking (80 with the Still Hourglass), at the edge of sight, never leashing; slain, a relic and the Wake back to 85; the Iron Seed and the Still Hourglass |
| W11 | Anomalies and probing | W06 | done 2026-11-29: 2/3/4 fields per tier, 3–7 hexes, each with a heart event for its kind; the four rules, Surging's growth, studying (an event, or the first time a rule applies), probing with a stone, journal entries, routes round known ground; the Glass Moth |
| W12 | Leads, lore and remains | W08 | done 2026-11-29: 10 lore fragments (9 findable; the 10th is the set piece's), in 5 unique site events and at lead sites; 4 leads in a chain (search circle radius 3, site 6–16 hexes away in the lead's tier, revealed within 1 hex, searched for its scene); remains of the last defeat (pack and relics, not the pouch), recovered from beside them; open leads and remains listed at the sanctuary; save format 17 |
| W13 | Research and tools | W11, W12 | done 2026-11-29: the Workshop (§10.1: seven projects, relic and sample studies); five tools, the Raft and the Picks opening deep water and mountains to the player only; tool options in events; a sample per anomaly kind (hearts, the materials pool); gated sites (1 mid, 2 deep, in deep water or mountains) with picks a tier richer; insight by discovery only (§10.3); save format 18 |
| W14 | Simulation and tuning | W13 | extend `tools/sim/` for the Wake and holds; set the draft values |

### Save compatibility
Not kept while the game is early (decided 2026-11-28): a task that changes what is saved bumps the save version, and older saves are refused with a reason. Revisit when real players have saves worth keeping.

## 14. How we'll know it's working
Playtest questions, for the gate after W05 and again after W14:
- At a site, does the player **pause** before choosing? Do different players choose differently?
- Does the player **plan a route** between sighted sites rather than heading for the fog at random?
- Does the player bring up a **relic or a lead** when describing their run afterwards?
- Does the Wake make the player **nervous** by the second half of a run? Does the run end with a dash for the exit at least some of the time?
- Does the player **want to set out again** with a specific goal in mind?

Simulation targets (W14), to be checked with `npm run sim`:
- A first expedition visits 4–6 sites before a cautious player extracts.
- A cautious player reaches Breaking in under 10% of runs, and a greedy one in about 40%.
- Nobody survives to Wake 140: past Breaking, every route home becomes deadly within a few sites.
- On a typical run, health and the Wake each end about as many expeditions as the other, so neither one is the only limit that matters.
- A waystone hold at Restless is won by a cautious build about 85% of the time.
- Each research project needs 1–3 expeditions aimed at it.

## 15. Open questions
1. ~~**Turn granularity in travel.**~~ Settled (W07, 2026-11-28): auto-walk moves one hex per turn, so enemy reactions and the pipeline stay as they are, at 100 ms a step (220 ms with a glide since the larger-world pass).
2. ~~**Camping.**~~ Settled (2026-11-28): no camping. The Wake rising past Breaking is what forces a return (§5.4).
3. ~~**The premise.**~~ Settled (2026-11-28): the premise in §9.3 is adopted.
4. ~~**Gather.**~~ Settled (2026-11-28): resource nodes and Gather stay as they are, with +1 Wake per gather (§5.1).
5. ~~**Insight.**~~ Settled for now (2026-11-28): insight stays for the stat upgrades (§10.3). W13 made it earned by discovery only (places, sites opened, lore, anomalies studied, tiers); its amounts are W14's to tune.
6. ~~**Relic catches.**~~ Settled for now (2026-11-28): a catch stays hidden until it first triggers or the relic is researched (§7.2). Revisit if playtests find it unfair.
