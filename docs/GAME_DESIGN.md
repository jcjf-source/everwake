# EVERWAKE — Game Design Document

**Working title:** EVERWAKE  
**Genre:** Turn-based, hex-grid exploration roguelite  
**Platform:** Browser (desktop and mobile), static hosting compatible with GitHub Pages  
**Status:** Prototype design; details may evolve

## Vision
Everwake is an exploration game set in a vast world that exists independently of the player. The player begins relatively weak at a sanctuary and ventures into wilderness to map, discover, gather, and take risks. Expeditions may end in retreat or death; permanent knowledge and selected progression make the next expedition more capable. The world does not reset on death.

**Design pillars**
1. Curiosity is the primary motivation: the horizon should invite exploration.
2. A coherent world: geography, biomes, ruins, settlements, and encounters should make sense together.
3. Turn-based and deliberate: no real-time pressure while idle; meaningful actions advance the world.
4. Risk and return: the player decides how far to push before heading home.
5. Persistent discovery: maps, knowledge, and world changes survive expeditions.
6. Accessible interaction: tap/click hexes; no WASD required.

**Core loop:** Explore on the day's stamina → camp when it runs out (food, fatigue, rising threat, maybe an ambush) → fight in battle scenes with gear cards and charged cards → decide whether to push deeper → return or die → spend insight, craft cards from what you carried home → set out again.

The detailed rules and their numbers are in [`EXPEDITION_REWORK.md`](EXPEDITION_REWORK.md) (which revises [`EXPEDITION_DECK.md`](EXPEDITION_DECK.md)), with the decisions taken while building them in [`gameplay/README.md`](gameplay/README.md). This document gives the shape of the game; where they differ, those documents win.

## World
- A single seeded world persists across expeditions. The same seed and coordinates produce stable terrain.
- The long-term design is chunk-based and expandable in every direction; prototype scope may use a bounded region if the architecture permits later expansion.
- Generate terrain in coherent layers: elevation and water flow; temperature/moisture; biome; terrain and vegetation; landmarks; structures; creatures and events.
- Initial terrain: grassland, forest, dense forest, water, shallow water, hills, mountains, sand, rocky ground, ruins. There are no roads.
- Points of interest should fit their surroundings. Ruins may be on defensible terrain; caves in rocky/mountainous regions; settlements near water and fertile land.
- World seed is displayed and retained. New-world creation must confirm before replacing an existing world.

## Hex movement and map
- Use axial hex coordinates `(q, r)` and six neighbors.
- Tap/click a neighboring tile to move one step. Tap a farther reachable tile to request a path; pathfinding moves one hex per turn, never teleports.
- Use hex-aware A* pathfinding. Cancel/re-target paths with another click.
- Movement stops or pauses when interrupted by an encounter, obstruction, or meaningful event.
- Camera follows player, supports pan and zoom. Tile selection must remain accurate at every zoom.
- Fog has three states: unknown, remembered, currently visible. Previously seen areas remain dimly mapped.
- Initial visibility is a simple hex radius; later modifiers may include terrain, elevation, weather, time, skills, and equipment.

## Turn-based rules
- No real-time simulation while idle.
- A player action resolves first, then advances turn/time and allows relevant enemies/environment to react. Every action is one internal turn through the same pipeline, so enemies react, the log, the expedition tally and the autosave stay in step.
- **Daily stamina pays for actions.** A step costs the terrain's move cost, doubled onto ground never walked (walked ground is cheap, so known paths home stay cheap). Gather and Search / Open / Read cost 3 (Gather 2 with Scavenger). Eating, equipping, fighting, fleeing, waiting, camping and returning cost nothing, and so does anything done on sanctuary ground. An action stamina can't pay for is refused and costs nothing.
- Path movement takes one turn and one step's stamina per hex, and stops when the next step can't be paid for; the rest of the route stays planned.
- **Time of day follows stamina:** morning, afternoon and evening are thirds of today's stamina. **Night** falls when stamina can't pay for the cheapest action in reach. There is no forced march: the only way on is to make camp.
- **The night** (one camp action): supper eats one food (none: hunger damage, and tomorrow is shorter), fatigue grows, threat rises, and the camp site sets the chance of an **ambush**, a battle fought on tonight's health before dawn. Resting costs extra food and clears tonight's fatigue. **Dawn** refills stamina to the day's ceiling minus fatigue (and minus a hunger penalty), never below a floor; unspent stamina is lost.
- **Threat** grows each night and makes the wilds harder: enemies notice you from further, extra beasts appear beyond your sight at dawn, wolves run in pairs, skeletons leave their ruins, and at high threat enemies hit harder. Returning to the sanctuary clears threat, fatigue and the night count.

## Player and expedition
- The player has health, daily stamina and fatigue, attack, defense, inventory, equipment, a battle **pouch** of charged cards, discoveries, blueprints and permanent upgrades.
- Starts at the sanctuary with modest supplies and basic gear.
- **Distance tiers:** the Inner Wilds, the Mid Wilds and the Deep Frontier are rings by distance from the sanctuary. Further out, places hold richer finds and rarer charged cards, and enemies (by their home's tier) have more health and damage. Entering a tier for the first time is announced, and the Map shows the rings.
- The expedition report records distance and the deepest tier reached, days and nights, stamina spent, hexes mapped, places, resources gathered and found, enemies defeated, battles won and fled, night ambushes, charged cards crafted, found, left behind and used, blueprints learned, how it ended, and what the pack held.
- Returning keeps the pack and the pouch. Death loses both, but never the world or permanent knowledge.

## Combat
- An enemy that reaches you starts a **battle scene**: a separate turn-based fight on a radius-3 hex arena around where it began, with the terrain under it (cover and obstacles matter).
- Each battle turn you play a card from your hand or take a basic action: Strike, Step, Use item, or Flee (free from the arena's edge). Enemies show their intent and act after you.
- The battle deck is your **gear's cards**, which never run out, plus each **charged card** in the pouch. A charged card has 1–3 uses for the whole expedition: every play spends one, and at 0 it is gone. Gear cards and the basic actions mean a fight is never a soft-lock.
- Enemies you flee from turn back, so the battle doesn't restart on your next step. Winning drops each enemy's loot, which may include a charged card (a full pouch leaves it behind).
- Enemy archetypes: wolf (aggressive pursuit, packs at high threat), boar (charge, high damage), skeleton (slow, persistent, ruin-associated).
- AI is understandable and deterministic: detect, approach, attack when adjacent, disengage when the target leaves range. Every roll and shuffle is seeded.
- Combat is readable, not animation-heavy.

## Gathering, objects, and locations
- Initial resources: wood, stone, herbs, food. Nodes are terrain-appropriate, gatherable, and can deplete.
- Initial POIs: ruins, abandoned camp, cave, chest, shrine. Interaction costs a turn and stamina and produces real state changes. Finds can include charged cards, and a shrine may teach a blueprint.
- Prototype cave can be a small separate map with an exit, enemy, and reward; defer if scope threatens core stability.
- Discoveries and lore can be recorded in a journal.

## Inventory and equipment
- Basic item list, quantities, use/equip actions. No drag-and-drop requirement initially.
- Consumables include healing potion and food. Starter weapon and armor are simple.
- Carry capacity can be implemented simply or deferred, but displayed values must be functional.

## Death and permanent progression
- At zero health, show the expedition report and return the player to the sanctuary.
- Defeat loses the pack and the pouch. The world seed, map knowledge and walked ground, discoveries, blueprints, insight, upgrades and persistent world changes are kept.
- **Insight**, the progression currency, rewards exploration more than fighting: hexes mapped, places discovered and explored, enemies defeated, and each distance tier beyond the Inner Wilds reached. Nights earn nothing, so camping safely can't be farmed. A return and a defeat earn the same insight.
- **Upgrades** (bought at the sanctuary between expeditions, in force from the next set-out, never lost): Survivor (maximum health), Cartographer (sight), Pathfinder (stealth: enemies notice you from closer), Scavenger (more from each gather, and Gather costs less stamina), Endurance (more stamina every day, and fatigue is taken from the higher figure), Bandolier (the pouch holds more cards).
- Progression unlocks capabilities rather than hard-gating the world. Dangerous areas may be attempted early.

## Sanctuary
- A safe starting point and return destination: its ward costs no stamina, enemies don't enter it, and a camp there is never ambushed.
- Between expeditions the sanctuary screen shows the last report, the insight balance and the upgrades, and a **Prepare** section: craft charged cards from known blueprints with materials carried home, into the pouch (crafting needs room there), or drop a card to make room. Then set out.
- Future facilities: map room, library/bestiary, healer, smith, storage, merchants, other explorers.

## Interface and visual direction
- Atmospheric, quiet, mysterious, natural, slightly melancholic. Avoid bright generic MMO fantasy.
- Muted greens, moss, slate, earthy browns, desaturated blues, parchment, restrained gold accents.
- World view is the primary focus; hex borders subtle, terrain varied, layered vegetation/objects/entities/fog.
- Canvas renders world; HTML/CSS handles panels and accessible controls.
- UI: health/status, time/day, seed, contextual actions, inventory, map, character, journal, event log.
- Desktop and mobile responsive. Touch targets usable. No emoji as primary world art.
- Use procedural canvas/vector artwork if no art assets; keep style consistent.

## Prototype definition of done
A player can open the browser game, start or continue a seeded world, move by tapping/clicking hexes, explore generated terrain with fog of war, gather resources, find a point of interest, encounter and fight an enemy, die or return, receive permanent progress, and start another expedition in the same world. Saving survives browser closure. Every visible control works. No core mechanic is merely a placeholder.

## Deferred scope
Do not attempt full infinite world, complex NPC simulation, deep crafting (beyond the sanctuary's blueprint crafting), large quest chains, extensive lore, multiplayer, backend, elaborate animations, or hundreds of item/enemy types in the initial prototype. Add these only after the core loop is fun and stable.
