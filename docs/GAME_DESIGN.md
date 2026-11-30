# EVERWAKE — Game Design Document

**Working title:** EVERWAKE  
**Genre:** Turn-based, hex-grid exploration roguelite  
**Platform:** Browser (desktop and mobile), static hosting compatible with GitHub Pages  
**Status:** Prototype design; details may evolve

## Vision
Everwake is an exploration game set in a vast world that exists independently of the player. The player begins relatively weak at a sanctuary and ventures into the wilds to map, discover, gather and take risks. Expeditions end in a return or a death; permanent knowledge and selected progression make the next expedition more capable. The world does not reset on death.

**Design pillars**
1. Curiosity is the primary motivation: the horizon should invite exploration.
2. A coherent world: geography, biomes, ruins, settlements and encounters should make sense together.
3. Turn-based and deliberate: no real-time pressure while idle; meaningful actions advance the world.
4. Risk and return: the player decides how far to push before heading home.
5. Persistent discovery: maps, knowledge and world changes survive expeditions.
6. Accessible interaction: tap/click hexes; no WASD required.

The exploration rework adds six more: every stop is a choice, see it before you go, loot changes how you play, the land has rules you learn, an expedition has an arc, and growth opens the map.

**Core loop:** Set out from the sanctuary → head for sites sighted on the horizon → at each site, choose between a few options with different costs and risks, and pick a reward → **the Wake** rises with every leg, site and fight, so weigh the next site against the way home → return or die → spend what you brought back → set out again.

The detailed rules, their numbers and the build order are in [`EXPLORATION_REWORK.md`](EXPLORATION_REWORK.md); what is built, and how, is in [`TECHNICAL.md`](TECHNICAL.md). This document gives the shape of the game; where they differ, those documents win.

## World
- A single seeded world persists across expeditions. The same seed and coordinates produce stable terrain.
- The long-term design is chunk-based and expandable in every direction; the prototype uses a bounded hexagon (radius 85) whose edge is a natural rim of sea and mountains that no tool crosses.
- Generate terrain in coherent layers: elevation and water flow; temperature/moisture; biome; terrain and vegetation; landmarks; structures; creatures and events.
- Terrain: grassland, forest, dense forest, water, shallow water, hills, mountains, sand, rocky ground, ruins. There are no roads. Deep water and mountains are walls until research gives the tools to cross them.
- Points of interest should fit their surroundings. Ruins may be on defensible terrain; caves in rocky/mountainous regions; settlements near water and fertile land.
- **Distance tiers:** the Inner Wilds, the Mid Wilds and the Deep Frontier are bands by distance from the sanctuary (from 0, 35 and 80 hexes). The sanctuary stands by the south-west wall of the map, so the land runs away from it to the north-east. Further out, sites hold richer rewards and enemies are stronger, by a good deal (+10 health and +2 damage in the Mid Wilds, +22 and +4 in the Deep Frontier). Entering a tier for the first time is announced, and the Map shows the rings.
- **Guards:** about half the sites are held by an enemy standing beside them, few near home and most far out. A guard never notices or chases you: the fight starts only when you use its site, and winning it leaves the site yours. A guard is stronger than a roaming one of its kind, and some near home are out of reach at first, to come back for.
- **Mastery:** beating a guard lets you master one technique in your deck, for good: it starts in your deck on every expedition after, whether you return or fall. Eight at most. A mastered technique keeps its hone: hone it once, on any expedition, and it starts honed from then on (every other hone lasts one expedition). At the sanctuary a mastered technique can be forgotten, which frees its place to be earned again from another guard. This is the main way a wanderer grows between expeditions.
- **How a fight reads:** there are no enemy levels. Every enemy, and every held site, shows a word for the fight against you as you are now: beneath you, a fair fight, dangerous or beyond you.
- The world seed is displayed and retained. Creating a new world asks for confirmation before replacing the old one.

## Hex movement and map
- Axial hex coordinates `(q, r)` and six neighbours.
- Tap/click a neighbouring hex to step. Tap a farther hex to preview a route and its Wake cost; tap again to walk it, one hex per turn, never teleporting. Tap during travel to stop, or another hex to retarget.
- **Sighting:** sites can be seen from further away than the land around them (ruins from 8 hexes, more from hills) if nothing blocks the line of sight. A sighted site is pinned in the fog with a one-line hint of what it holds. Tapping it walks towards it, leg by leg as the fog lifts, until it is in reach.
- **Hints wait for familiarity:** until two sites of a kind have been opened (ever, in this world), a site of that kind seen from afar shows only what any of its kind looks like ("Broken walls on the skyline"). After that it shows its own hint.
- Travel stops when something happens: an enemy notices you, a site is sighted, a travel event, the Wake crossing into a new band. The rest of the route stays planned.
- Hex-aware A* pathfinding over mapped ground only, so routes never leak what is hidden.
- Camera follows the player and supports pan and zoom; tile selection stays accurate at every zoom.
- **The goal:** at the middle of the world's north-east edge, straight across the map from the sanctuary and some 157 hexes from it, a stair is cut through the rim, and a guardian, the Stair-warden, holds it. It is on the map from the first day. Beating it opens the pass for good, and is as far as the game goes for now (`docs/THE_CENTRE.md` §4 is the design it starts).
- Fog has three states: unknown, remembered, currently visible. Ground you have walked is remembered as walked, and it is cheaper to cross again.

## Turn-based rules and the Wake
- No real-time simulation while idle. Every action is one internal turn through the same pipeline: the action resolves, then enemies and the land react, then sight and discovery update, then the game saves.
- **The Wake** is the expedition's one clock: how strongly the land has woken around you. It starts at 0 each expedition and only rises: with travel (more on new ground than on walked ground), with each site opened, with each battle, with each gather, and as events say. Nothing on sanctuary ground raises it. There is no resting and no waiting it out.
- **The Wake is told in words, never as a number:** the bar shows the band ("Stirring"), says when it leans towards the next ("growing restless") and moves in thirds of a band. A route or the way home costs "a little", "some", "a good deal" or "a great deal" of Wake, and says when it would cross into a new band. Health costs past Breaking are still given exactly.
- **Bands:** Quiet, Stirring, Restless, Surging and Breaking. Each makes the wilds harder: enemies notice you from further, darker travel events join, extra beasts appear after each site, enemies hit harder. At **Breaking** (100) every step costs health as well, more the higher the Wake goes, so staying out becomes impossible. Site rewards are doubled there, for the greedy.
- **Travel events:** every few steps of travel there is a chance (higher with the Wake) of a short scene on the way: a hurt traveller, a cairn, tracks to follow, and later, hazards.
- **Weather** comes and goes over the turns: clear, drizzle, rain, fog and storm, the same over the whole map, changing every dozen turns or so and building through rain to a storm rather than all at once. It only takes away, and lightly: rain shortens sight by a hex and lets you come a hex closer before an enemy notices you; fog takes two hexes of sight and hides far sites (they are sighted from three hexes closer); a storm takes a hex of sight and covers your steps by two. Drizzle changes nothing. The weather shows under the Wake bar, and its changes in the readout. It is a pure function of the world and the turn, so it is never saved and never random on reload.
- **The Wakestorm:** once an expedition the land lets out its breath. When the Wake reaches Surging (or, about one expedition in three, somewhere in Restless) the sky turns red and travel stops: it strikes in 12 turns. The bar says where the nearest shelter is (sanctuary ground, or a found cave, ruins or waystone) and whether you can reach it in time. Sheltered, it passes over you; caught in the open, you lose 60% of your maximum health, and it can kill. Either way the beasts the Wake brought die in it and the Wake falls a band, so surviving one buys time. Battle turns don't count down. It is the push-your-luck moment of an expedition: drop everything and run, or take one more site.
- Health is the second limit. With no rest it comes back only from items, events, relics and cards, so every fight costs something for the rest of the run.

## Sites, events and rewards
- **Sites** are ruins, abandoned camps, caves, chests, shrines, waystones and the hearts of anomaly fields, with wrecks to come. Each holds one **event**: a short scene with two to four options, each with a different cost or risk (a fight, a gamble, a tool or item check, the map, health against safety). An option you can't take is shown greyed with what it needs, which shows what research would open up. Risks are described in words, never as odds.
- **Going deeper:** ruins and caves have two or three rooms (more further out). When a room is done, up to three ways on are offered, each shown only by what can be seen of it from where you stand. Going on costs Wake and what lies deeper is a tier richer; or you leave.
- **The camp:** once an expedition you may make camp, anywhere off sanctuary ground and unhunted. The fire costs Wake at once. There is one evening in it: rest, hone a card, or sit with the marks you have copied and learn one.
- **The land turns over:** when a new expedition sets out, each site you had emptied has a one-in-four chance of having changed, with a new scene, as if never searched. You are told how many, not which.
- Most good outcomes give a **pick 1 of 3**: a heal, a charged card, a relic or supplies, rather than three piles of the same thing.
- **Relics** bend the rules, and most come with a catch that stays hidden until it first applies. Two can be slotted at once. Six of the thirteen shape a deck: a first strike each turn that lands twice, more energy, more cards, block that isn't lost between turns, heavier Bleed, deadlier Exposed.
- Resource nodes (wood, stone, herbs, food) are terrain-appropriate, gatherable, and deplete. Materials craft cards and will feed research.
- Discoveries are recorded in a journal.
- **Anomaly fields** are clusters of 3–7 hexes where the land has rules of its own: **Drift** pushes you along its current, **Stillwater** keeps enemies out but every step wakes the land, **Hollow Light** shows the land around and draws every enemy near, and **Mirefog** hides you but hurts. Until a kind is **studied** (at a field's heart, or the first time its rule catches you), a field shows only as a shimmer. Studied ground shows on the map, goes in the journal, and routes go round it. **Throwing a stone** (1 stone, no Wake) at a hex within 3 shows whether it is field ground. From Surging the fields grow by a ring.
- **Lore** comes in ten fragments, found in unique scenes and at lead sites: the order of wardens who put the land to sleep, and the expedition company who went to find out why it is waking. **Leads** are notes and readings that point at a place: a search circle appears on the map, the place shows when you come within a hex of it, and searching it gives more than its tier usually does, sometimes the next lead. The sanctuary lists the open leads before you set out.
- **The lore holds back.** No fragment states the premise. The scout's tally, the captain's dismissal of it, and two accounts of the centre that don't agree are left for the player to put together.
- **The wardens' script:** nine marks. Three name the rings the land was divided into (the distance tiers, counted from the centre out) and six are words. Each ring has a watchword of three words, fixed by the world. **Inscriptions** on certain shrines show a ring's mark and its watchword in marks; copying one puts it in the journal as marks, and the journal reads it with whatever marks you know by then, so a copy made on the first expedition becomes readable later. Marks are learned for good at a few places and by the campfire.
- **Warden doors** stand in some ruins and caves. A door shows one mark and asks for three words, offering four watchwords in plain words. The right one opens it (a reliquary, a technique and a mark). A wrong one costs Wake and health and shuts the door until the land next turns over. Nothing in the game says that an inscription answers a door, or which mark means which word: a player can learn the marks, or work them out.
- **Waystones** stand on high ground, one or two to each tier. Activating one starts a **hold**: a battle on the stone where enemies arrive in waves (one wave in the Quiet, one more for each band) for six battle turns. Hold it, and the stone carries you home with everything you carry. The first activation **attunes** it for good, and from then on an expedition can set out from it (at Wake 10).

## Combat
- An enemy that reaches you, or an event, starts a **battle scene**: a separate turn-based fight, you against a line of enemies. A battle has no positions: nobody moves, nothing is out of reach and the ground under the fight changes nothing.
- **A turn:** 3 energy and a hand of 5 cards. Play as many cards as your energy pays for, in any order, then end the turn; unplayed cards are discarded. Every enemy shows what it will do next (an attack and its damage, a guard, a ward, a roar, or the wait before a heavy blow) and does it when you end your turn. **Block** soaks up damage until your next turn; a dodge makes one attack miss. Two things an enemy shows are in force during your own turn: a **counter** stance answers each card that strikes it with a blow straight back (against the block you hold, so the order of play matters), and an enemy **off balance** takes more from every blow. So a turn is one of three kinds: block the heavy blow, leave the countering enemy alone, or spend everything on the opening. The basic actions are always there: Strike (1 energy), Use item (1 energy), End turn and Flee. Flee gets you away after the enemies have done what they show; a Smoke Bomb gets you away at once.
- **Playing a card:** tap it and then an enemy, or drag it: onto an enemy when there are several to choose between, or simply out of the hand when there is nothing to choose. While a card is aimed, each enemy it could strike shows the damage it would take (a kill is marked). Cards lift as you reach for them. Each kind has its own frame: gear plain, a technique green-edged, a charged card gold with an inner line and its uses as pips.
- **Elites:** some enemies the world places are elites: more health, a better technique for beating them, and one affix that asks for a different fight (Enraged: end it fast; Warded: break or pierce its block; Vengeful: block first, or use Reach and spells; Wakeful: it can't be slept or Staggered; Hushed: spells are twice as loud; Rallying: it brings two of its kind). They wear a gold ring on the map, so taking one on is a choice made before the fight, not a surprise in it. **Champions** are the tier above: a handful in each world, none near home, with far more health, two affixes, a crown on the map and an epic technique or better for beating one.
- **What is coming is shown, not only written:** each enemy stands for what it means to do (stepping out and leaning in to strike, drawn back to wind up, side on and still to counter, pacing when off balance), wears a mark whose shape says which kind of turn it is, and what all of it comes to is marked on your own health bar, shrinking as you block.
- **What happens is shown:** a struck figure lights up, your own blow holds for a moment before its number rises, and each enemy's act follows a beat after the last. Every kind of card and enemy act has its own short sound, on the same switch as the music. With reduced motion nothing moves and nothing waits.
- **Statuses and keywords:** Bleed (damage each turn, fading), Burn (more at first, halving each turn), Exposed (blows land harder), Staggered (the enemy hits softer), Asleep (the enemy does nothing); on you, Might and Focus (strikes and spells deal more for the rest of the fight) and Ward (block that lasts); Exhaust (gone for the fight once played), Retain (stays in hand), Reach (a counter can't answer it), Loud, and **Follow-up** (better if you have already struck this turn, so the order of a turn's cards matters; a card glows while its Follow-up is in force). Cards that pay off a status grow with it: more for each Bleed or Burn on the enemy, or each turn of Exposed it has left. Burn loses a third each turn.
- **Rarity:** every card is common, uncommon, rare, epic or legendary, shown by the gem on its face and named on its foot. Rarity is how strong a card may be and how seldom it is offered: commons are the plain tools you start with, legendaries are a handful of cards a deck can be built around. The further out a fight is won, the more the rare ones turn up; legendaries are only found in the Deep Frontier.
- **Spells** are the wardens' craft. A spell deals its own power, not your weapon's; armor doesn't turn it and a countering enemy doesn't answer it. Most are loud, and the fight's noise is added to the Wake when it is over: magic is strong, and the land hears it.
- **The run deck** is your gear's cards plus the **techniques** picked up on this expedition: every fight won offers one of three, or none. The offer leans towards the builds the deck already holds (bleed, burn, expose, guard, flurry, spell, control, follow-up), so a run finds its shape. Shrines, camps and caves can **hone** a card (every copy of it plays better) or **cut** one out. The run deck is lost when the expedition ends, by return or by death. What lasts is which techniques can turn up: a new game knows the common techniques of the body and three spells; after a fight won, one of the techniques offered is one not met before, of a tier the ground allows, and taking it learns it for good. Places in the world teach others. **Charged cards** in the pouch are shuffled in as well: each has 1–3 uses for the whole expedition. Gear cards and the basic actions mean a fight never soft-locks.
- Enemies you flee from turn back. Winning drops each enemy's loot, which may include a charged card.
- Enemy archetypes, each with its own pattern: wolf (two attacks, then it circles, off balance; weak alone, pairs from Restless), boar (gathers itself, off balance, then charges for a blow worth blocking, then attacks), skeleton (stands ready to parry, striking back at whatever strikes it, then attacks; ruin-associated), adder (a weak bite that leaves you bleeding if it gets through; coiled, it bites back), crow flock (three small hits a turn), bear (roars, and hits harder for the rest of the fight), wisp (draws in light for two turns, then looses it: kill it first), warden husk (raises a ward over every enemy; guards ruins further out). In a pack each enemy starts a step further along its pattern, so they don't all strike at once. The **Hound** comes for players who reach Breaking: it appears at the edge of sight, moves every turn and never gives up the hunt, though it can't follow you onto sanctuary ground. Killing it is possible but costly; it drops a relic and sets the Wake back to 85.
- AI is understandable and deterministic. Every roll and shuffle is seeded.
- Combat is readable, not animation-heavy.

## Inventory and equipment
- A basic item list with quantities and use/equip actions. No drag-and-drop.
- Consumables (herbs, food, rations, healing potions) heal. Starter weapon and armor are simple.
- A piece of gear is a base and up to three affixes ("Keen short sword of quickening"). Affixes add attack or defense, or change a fight: energy, cards, block, Focus, Ward, thorns, Bleed. Gear is rolled for where it is found (caches, chests, ruins, caves, skeletons, husks), richer farther out, and every elite or champion leaves a piece. Rarity (common to legendary) is how much a piece carries.
- Four gear slots: weapon, off-hand, armor and charm. The off-hand and charm are empty for now: no piece for either exists yet.
- The pouch holds charged battle cards (2 to start, more with Bandolier).

## Death and permanent progression
- At zero health the expedition ends with a report, and the player wakes at the sanctuary.
- **Lost on death:** the pack, the pouch and the relics carried. (The run deck is lost whenever an expedition ends.) **Kept:** the world, the map and walked ground, discoveries, attuned waystones, known relics, blueprints, known techniques, the marks learned and inscriptions copied, how familiar each kind of site is, lore, leads, studied anomalies, insight, upgrades and persistent world changes.
- **Your remains:** the pack and relics stay where you fell (the pouch doesn't). Reach them on a later expedition and you take them back. A newer defeat replaces older remains.
- **Insight**, earned by discovery (places, sites opened, lore, anomalies studied, tiers reached), buys the stat upgrades: Survivor (maximum health), Cartographer (sight), Pathfinder (enemies notice you from closer), Scavenger (more from each gather, and gathering raises no Wake) and Bandolier (a bigger pouch).
- **Research** in the sanctuary's Workshop turns what you bring home (materials, anomaly samples, lore read, relics known) into permanent tools and gains: the Climbing rope, Lantern, Filter mask, Raft (deep water) and Climbing picks (mountains), the Ward charm (less Wake from travel) and the Relic case (more relic slots). Relics and samples can also be studied. Tools open new terrain, event options and a few gated sites set out in deep water or among mountains, so progression unlocks places, not only bigger numbers. Progression never hard-gates the Inner and Mid Wilds: everything there can be reached with no tools.

## Sanctuary
- A safe starting point and return destination: its ward raises no Wake, and enemies don't enter it.
- Between expeditions the sanctuary screen shows the last report, insight and upgrades, and a **Prepare** section: craft charged cards from known blueprints with materials carried home, or drop a card to make room. Then set out.
- **Set out from:** the sanctuary, or any attuned waystone.
- The **Workshop**: research projects and studies (see Death and permanent progression).

## Interface and visual direction
- Atmospheric, quiet, mysterious, natural, slightly melancholic. Avoid bright generic MMO fantasy.
- Deep, natural greens, moss, slate, earthy browns, desaturated blues, parchment, restrained gold accents.
- The world view is the primary focus; hex borders subtle, terrain varied, layered vegetation/objects/entities/fog.
- Canvas renders the world; HTML/CSS handles panels and accessible controls.
- UI: health and status, the Wake bar (its band, in words) with the Home estimate, the seed, contextual actions, inventory, map, journal, and the event panel for scenes.
- Desktop and mobile responsive. Touch targets usable. No emoji as primary world art.
- Procedural canvas/vector artwork; keep the style consistent.

## Prototype definition of done
A player can open the browser game, start or continue a seeded world, move by tapping/clicking hexes, explore generated terrain with fog of war, see sites on the horizon and choose what to do at them, gather resources, fight an enemy, die or return, receive permanent progress, and start another expedition in the same world. Saving survives browser closure. Every visible control works. No core mechanic is merely a placeholder.

## Deferred scope
Do not attempt a full infinite world, complex NPC simulation, large quest chains, multiplayer, a backend, elaborate animations, or hundreds of item/enemy types. Add these only after the core loop is fun and stable.
