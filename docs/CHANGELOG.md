# Everwake — Changelog

This file records notable project changes, newest first. There are no releases yet, so everything is under Unreleased; each entry's date is in `docs/ROADMAP.md` and the git history.


## Unreleased

### The model showcase shows the walks
- **The Wanderer and the Hound walk** in the model showcase (`tools/browser/mockups/models/`): a Walk switch in the top bar walks them on the spot in their cards, and the inspector has the same switch with a pace slider (a tenth of the game's pace to one and a half times it). Models that walk carry a `walk` tag.
- **They are the game's walks**, not copies: the wanderer's carriage comes from `render/gait.js` (given a glide along a row of hexes) and its legs, arms and staff from the figure shader's own GLSL (`render/glFigures.js` now exports it as `WALK_GLSL`); the Hound's comes from `render/enemyWalk.js` and `stanceWeights`. Turned off, the wanderer walks to the end of its hex and the Hound slows to a stop, as in the game.
- **The inspector's wireframe and shadow move with the model** (a walk, and the Stair-warden's circling stones, which used to stop under the wireframe).
- **Known:** the lantern and hem lines of the shader are copied into the page (a few lines; the game's have the idle sway mixed in). The wanderer's idle life at rest (the glance, the shifting weight) is still not shown.
- **Seen** in headless Chrome stills of the cards and the inspector, walking and stopped; not watched in motion.

### The adder is a sculpt, and it idles
- **The adder is the sculpted one**: an olive snake in two heavy coils with a pale belly, its neck reared in a curve and its head held out level, in place of the scripted one, on the map and in a fight. As tall as it was (its health bar sits at 0.52). Its amber eyes still glow a little.
- **Lying there, it has its idle**: the sculpt's own (the neck and head, 4.8 seconds round), in place of the breathing stretch. With reduced motion it lies still.
- **How:** `tools/blender/bake_adder.py` bakes `Models/adder/adder.glb` (one rigged mesh of five bones with an `Idle` action; no walk) to `tools/blender/baked/adder.json`, as the Hound's bake does without the walk: decimated once at rest with its bone weights (11,698 to 2,400 triangles), written at the idle's first frame and at the frame furthest from it (`sway`). The amber of the eyes glows (`glow_of`). `build_models.py` `build_adder` uses the baked file, or the scripted adder without it. `render/figureModels.js` `STANCES.adder` is a track of one place with the sway. The pack is about 90 KB larger (2.5 MB).
- **Known:** the poses are the model's, not the figure's, so two adders in sight sway in step. It does not walk: the sculpt has no such action, so on the map it appears on its next hex as before.
- **Seen in stills** (the bake's previews, the gallery, a fight), not yet in motion.

### The Hound is a sculpt, and it walks
- **The Hound is the sculpted one**: a gaunt black werewolf on two legs under a bone-white wolf's skull, a ridge of pale spines down its back, bare ribs, a ragged kilt and long pale claws, in place of the scripted oxblood one, on the map and in a fight. As tall as it was (its health bar sits at 1.28). Its eyes still burn ember.
- **Standing, it has its idle**: the sculpt's own, about four seconds round, in place of the breathing stretch. With reduced motion it stands still.
- **How:** `tools/blender/bake_hound.py` bakes `Models/hound/Everwake-Hound.glb` (one rigged mesh with an `Idle` and a `Walk` action) to `tools/blender/baked/hound.json`, as the Stair-warden's bake does: decimated once at rest with its bone weights (17,574 to 3,400 triangles; `bake_stair_warden.py` `low_body` now takes the hand bones' names), then written at the idle's first frame and at the frame furthest from it (`sway`). The eyes are the only red on the sculpt: a palette colour that red glows (`glow_of`). `build_models.py` `build_hound` uses the baked file, or the scripted Hound without it. `render/figureModels.js` `STANCES.hound` is a track of one place (standing) with the sway.
- **On the map it walks from hex to hex** instead of appearing on the next one: it turns the way it is going, its legs and arms go round the sculpt's walk, it eases into the walk as it sets off and out of it as it stops, and its health bar goes with it (its intent ring lies on the hex it is going to). On a chase each step is added to its way, so it keeps going at the wanderer's pace without stopping on each hex, and hurries if it falls more than a hex and a half behind. A move of more than one hex, or a Hound that has just come into sight, is not walked. With reduced motion it appears on its hex, as before. Other enemies still appear on theirs: their models have no walk.
- **How the walk is made:** the bake samples the `Walk` action at eight even times (`walk0` … `walk7`), on the spot (what the hips travel is taken out), as eight more poses on the same triangles. `STANCES.hound.walk` lists them; `stanceWeights(spec, stance, t, walk)` takes a share of the two poses either side of where the walk is (`phase`, 0…1) by how much it walks (`amount`), and that much less of the idle's sway. `render/enemyWalk.js` (new, pure but for what it remembers: `createEnemyWalks().sample(enemies, now, { pace, motion })`) keeps where each walking enemy is drawn and gives those on the move `{ from, to, k, phase, amount }`; `main.js` `enemiesNow` puts it on the frame's enemies as `motion` and repaints while any moves; `render/figurePlace.js` `mapFigures` places the figure and gives it its `walk`, `render/glFigures.js` passes it to the model's poses, and `render/enemyArt.js` moves the bar. `WALKERS` (enemyWalk.js) says which enemies walk and how many rounds of the walk a hex.
- **One round a hex** (`WALKERS.hound.rounds`): two footfalls, the wanderer's own count. The sculpt's stride is a third of a hex (`STANCES.hound.walk.stride`, printed by the bake), so its feet slide; three rounds a hex at the wanderer's pace would be a scurry.
- **The pack** is about 630 KB larger with the Hound's ten poses (2.4 MB).
- **To look at it:** `tools/browser/gallery.html?keys=hound&size=200&turn=0&walk=<0 … 1>` holds it at a point of its walk; `node tools/browser/hound-walk.mjs <dir>` (new) puts a Hound four hexes off, walks the wanderer away from it and takes a run of pictures.
- **Seen in stills** (the bake's previews, the gallery at four points of the walk, pictures of it between hexes in the game), not yet in motion: the pace, the sliding feet and the stop want a look by eye.

### The Stair-warden is a sculpt, and it moves
- **The Stair-warden is the sculpted one**: dark plate edged in pale gold, a tall crested helm with a lit visor, a rune-cut tower shield on its left forearm, a great hammer in its right hand and four rune stones circling its head, in place of the scripted husk, on the map and in a fight. As tall as it was (its health bar sits at 1.84).
- **In a fight it takes a stance for what it means to do.** Raising its ward, it steps forward on its left foot and leans in behind the shield, held square out in front. Meaning to strike (the hammer, the blow, the sweep), it draws back onto its right foot, turns its hammer shoulder away and lifts the hammer back over it. It moves from one to the other over about half a second, through standing; the hammer goes up in an arc out to its side. It keeps the pose's tint (cold on guard, reddened for a heavy blow) and still surges forward to hit, but is no longer set back and squashed on guard, nor stepped out of the line to attack: the model does that itself.
- **Standing, it has its idle**: a slow shift of the weight (the sculpt's own, six seconds round), and the stones circling. With reduced motion it stands still, in its stance at once.
- **How:** the first model with poses. `tools/blender/bake_stair_warden.py` bakes `Models/stair-warden/Stair-Warden-v5.glb` (rigged, with an idle) to `tools/blender/baked/stairWarden.json` in eight poses on the same triangles: the body is decimated once at rest with its bone weights (3,200), so the rig still moves the small mesh; the shield, hammer and stones are set where their bones have them (4,455 triangles in all). The sculpt's hammer hand is open, so the script closes it round the haft before anything else (`GRIP`: the hammer lies across the palm, sunk a little into it, held near the end of the haft so the pommel just shows behind the fist; the fingers curl over it and the thumb is turned to hook round the near side, so the haft leaves the fist between the thumb and the forefinger). In the block the shield arm hangs as low as it goes, so the face shows over the shield's top. The shield is reshaped about the arm that carries it: what is above the arm is 0.6 of its sculpted height and what is below 1.4 (`SHIELD_ABOVE`, `SHIELD_BELOW`). The shield hand is closed the same way (`LEFT_GRIP`), and the shield, which the idle tips forward about 11 degrees, is stood upright about that hand (`SHIELD_TIP`). The block and the wind-up are posed by the script (the dials are `BLOCK` and `WINDUP`). The wind-up is two hinges: the arm lifts forwards from the shoulder, straight for the first 45 degrees, then the elbow bends as it goes on up, until 45 degrees are left between the forearm and the upper arm and the hammer is back over the shoulder; `up1` to `up4` are places on the way. `build_models.py` makes the poses shape keys and the pack carries them as morph targets (it is about 610 KB larger: 1.8 MB). `render/glbLoader.js` reads them, `render/figureModels.js` `STANCES` says how they lie along a track, `render/figurePlace.js` `BATTLE_STANCES` which stance a battle pose asks for, and `render/glFigures.js` `tick` moves the model there. The stones circle in the figure shader (`ORBIT`).
- **To look at a pose:** `tools/browser/gallery.html?keys=stairWarden&size=125&stance=<-1 … 1>` (−1 the block, 0 standing, 1 the wind-up), or the bake's `--preview <dir>`, which renders every pose.
- **Known:** it does not swing: it strikes with the hammer still lifted, and brings it down as it goes back to its ward. The poses are the model's, not the figure's, so two Stair-wardens would stand alike. Seen in stills (the gallery and a fight, on guard and about to strike), not yet in motion.

### The fog's clouds in Firefox on Android
- **The cloud banks at the edge of unknown ground are built pixel by pixel** (`render/fogArt.js` `cloudPixels`), not painted with the canvas's radial gradients and `source-atop`. Firefox on Android drew the painted ones as solid white squares with blue specks, which stacked into a blocky white wall over the unknown ground. The sums are the same, so the clouds look as they did elsewhere (against Chrome's painted sprites: alpha within 2 of 255, colour within about 5). The sprites are plain canvases where there is a page, not `OffscreenCanvas`.
- **Not yet confirmed on the phone that showed it:** the cause is read from a screenshot and the code.

### Enemies attack upright
- **An enemy no longer tips towards you** when it means to attack (`attack`, `heavy`) or as it strikes (its lunge): it still steps towards you, swells and reddens for a heavy blow, and surges forward to hit. A whole sculpt tipped over its feet looked silly. The wanderer still tips into its own blow, and the other stances (rocked back when open, low when asleep) and a fall are as they were (`render/figurePlace.js` `BATTLE_POSES`, `poseAt`, `battleFigures`).

### The bear is a sculpt
- **The bear is the sculpted one**: a heavy brown bear on all fours, head low, in place of the scripted one, on the map and in a fight. As tall as it was.
- **How:** `tools/blender/bake_bear.py` bakes `Models/bear/bear-low-poly.glb` (one static mesh, already low in triangles, so it is only decimated a little: no thinning or skin) to `tools/blender/baked/bear.json`. `build_models.py` `build_bear` uses the baked file, or the scripted bear without it.

### The wolf is a sculpt
- **The wolf is the sculpted one**: a lean grey wolf standing, head up and ears pricked, paler on the muzzle, chest and legs, in place of the scripted one, on the map and in a fight. As tall as it was (its health bar sits at 0.74). Its eyes no longer glow. The Hound is still the scripted one.
- **How:** `tools/blender/bake_wolf.py` bakes `Models/wolf/wolf.glb` (one static mesh, already low in triangles) to `tools/blender/baked/wolf.json`, as the bear's bake does: decimated a little to 2,400, no thinning or skin, its colours as read. `build_models.py` `build_wolf` uses the baked file, or the scripted wolf (`build_canine`) without it.

### The boar is a sculpt
- **The boar is the sculpted one**: a dark, bristle-backed wild boar, head low, with pale tusks and a tufted tail, in place of the scripted one, on the map and in a fight. As tall as it was (its health bar sits at 0.71).
- **How:** `tools/blender/bake_boar.py` bakes `Models/boar/boar.glb` (one static mesh, already low in triangles) to `tools/blender/baked/boar.json`, as the bear's bake does: decimated a little to 2,600, no thinning or skin, its colours as read. `build_models.py` `build_boar` uses the baked file, or the scripted boar without it.

### The skeleton is a sculpt
- **The skeleton is the skeleton warrior**: helm, gorget, ragged kilt and greaves, a notched sword in its right hand and a round shield on its left arm, in place of the scripted one, on the map and in a fight. As tall as it was (its health bar sits at 1.12).
- **How:** `tools/blender/bake_skeleton.py` bakes `Models/skeleton/skeleton-warrior.glb` (one static mesh) to `tools/blender/baked/skeleton.json`, as the wanderer's bake does: thinned, wrapped in one skin (the sculpt is loose shells that stop the decimator near 27,000 triangles), decimated to 3,600, its colours lifted for the game's light. `build_models.py` `build_skeleton` uses the baked file, or the scripted skeleton without it.

### The husk is a sculpt
- **The warden husk is the reliquary husk**: a blank stone mask with one slit, a bronze crescent behind its head, a stone breastplate over mail with a rune plate that glows pale violet, and a ragged skirt, in place of the scripted one, on the map and in a fight. As tall as it was (its health bar sits at 1.2). It stands behind the Iron-keeper's tower shield, a little smaller, planted on the ground before it, with both hands resting on its top. The Stair-warden and the keepers' fallbacks are still built from the scripted husk.
- **How:** `tools/blender/bake_husk.py` bakes `Models/husk/husk-reliquary.glb` (one static mesh) to `tools/blender/baked/husk.json`, as the skeleton's bake does: thinned, wrapped in one skin, decimated to 3,600, its colours lifted for the game's light; the rune plate's colour is marked as glowing (`glow_of`). The sculpt has no bones and holds its arms out from its sides, so the bake turns each arm's vertices about the shoulder, the elbow and the wrist to bring the hands to the shield (`pose_arm`; the joints are `ARM`, measured from the sculpt), before the skin is wrapped round it. The shield is `Models/Ironkeeper/iron-keeper-shield.glb`, a part of its own (420 triangles). To tune: `SHIELD_SCALE`, `SHIELD_Y`, `SHIELD_TILT`, `HAND_AT`, `HAND_DIR`, `ELBOW_POLE`. `build_models.py` `build_husk` uses the baked file, or the scripted husk without it.

### The wanderer's arms go with its walk (prototype)
- **On a walk the arms move too.** The lantern arm swings from the shoulder against the leg on its side, bending a little at the elbow as it comes forward, and the lantern hangs from the hand and swings on a little past it (its light on the ground goes with it). The staff walks with the other leg: lifted and swung forward, set down ahead, and passed as the body goes by. Standing, in a fight, with `?move=off` or `?move=piece`, and under reduced motion, they hold still, as the legs do.
- **How:** as the legs, in the figure shader (`render/glFigures.js` `ARM_GLSL`), from the same `stride`. `render/figureModels.js` `markSoft` marks the arms and the staff in the spare sign of `aSoft.x` (`ARMS`, measured from the baked sculpt).
- **To tune:** `CARRY` in `render/glFigures.js` (how far the arm swings, the elbow, the lantern's own swing, how far the staff tips and how high it is lifted).
- **Fixed on the way:** the staff's foot was marked as cloth and trailed with the cloak's hem.
- **The lantern is held further out in front** (it hung at the side, by the left boot): the lantern arm is turned forward at the shoulder and the elbow in the model itself (`render/figureModels.js` `HOLD`, `holdLantern`), so the map, a fight and the portrait all have it. `LANTERN_AT` and `SWING_PIVOT` follow from `HOLD`; the numbers the bake prints now go in `LANTERN_SCULPTED`.
- **To look at a pose:** the model gallery takes `?stride=<phase in turns>,<amount>` and `?turn=<degrees>` (`tools/browser/gallery.html`).
- **Known:** the mantle over the shoulders does not move with the arms; the outline behind trees and the shadow keep the standing pose, as with the legs. Seen in posed frames, not yet in motion on a phone.

### The wanderer's legs walk (prototype)
- **On a walk the wanderer steps**: each leg swings from the hip, bends at the knee as it comes forward, and keeps its boot near level at the ankle, with a push off the toe. One step a hex; the feet come together where the walk stops. Standing, in a fight, with `?move=off` or `?move=piece`, and under reduced motion, the legs hold still.
- **There is no skeleton.** The figure shader turns the legs' vertices about three points (`render/glFigures.js` `STRIDE`, `LEG_GLSL`); `render/figureModels.js` `markSoft` marks the legs in the spare sign of `aSoft.z` (`LEGS`: the joints and where the legs lie, measured from the baked sculpt); `render/gait.js` gives the `stride` (phase and amount). The stride is one uniform (`uStride`), as there is one wanderer and the shader has no attribute to spare.
- **To tune:** `STRIDE` (the angles, the knee's timing, how level the boot stays), `GAIT.strideHexes` (2: a step a hex; 1: two) and `GAIT.strideEase`.
- **Known:** the back boot comes through the cloak at the end of a step, and a thigh through the front of the skirt; the knee guards shear a little over the bend; the legs' shading does not turn with them; the outline behind trees and the shadow keep the standing pose. Seen in posed frames, not yet on a phone.

### A scene's picture on a phone held sideways
- **A scene keeps its picture on a short screen** (a phone on its side, 844×390; any window under 500px tall). It used to be hidden there. The picture now stands down the left third of the panel, the whole height, and the title, the story and the options are a column to its right; only that column scrolls, so the picture stays whole.
- **Options are one column there** (two were too narrow beside the picture). A find or a way on shows its small picture at the left of its tile.
- **The arrival** starts at the title on such a screen: the picture-alone beat is for a picture that fills the panel (`ui/eventPanel.js playIntro`).
- **Under it:** the short-screen block for the event panel in `css/hud-craft.css`; the rules that hid the picture are gone from `css/main.css`.
- **A pick of cards shows the cards there** (a technique, one to master, to hone or to cut): each tile has its card small at the left, cut off under its name, with the tile's words beside it. They used to be titles alone.
- **A name too long for a small pick card ends in "…"** (upright phone too): it used to be cut mid-letter, the ellipsis rule having no effect on the name band's grid (`css/polish.css`).
- **Not changed:** the sanctuary report still drops its picture on a short screen.

### The sims: a whole game, faster, and a number tried without editing it
- **The expedition bots play for the game's goal.** Once a bot has the build for it, an expedition sets out for the nearest keep still held, and with two seals broken for the stair and its warden (`tools/sim/policy.mjs` `campaignGoal`). The report says what the expeditions set out for, the seals broken by each expedition, how the keeper and Stair-warden fights went, and the expedition the stair opened. Six expeditions are rarely enough: `npm run sim -- --expeditions 16`. `--no-endgame` plays as before.
- **`npm run sim` is nearly four times as fast:** runs are played on every core up to 8 (`--threads`), and the explorer asks the Workshop what it wants once for each choice of target. The records are the same on any number of threads.
- **`--set NAME.path=value` on every lab** tries a tuning value for one run (`npm run sim:battles -- --keepers --set ENEMY_TYPES.thornKeeper.health=120`; `--set ?` lists what can be set). Nothing on disk changes, and the tables say what they were played with (`tools/sim/overrides.mjs`).
- **`--baseline file`** (`npm run sim`): the headline numbers beside those of an earlier `--json` run.
- **Fixed: an opened stair could close again.** When the land turned over between expeditions, the pass had the same one chance in four as any spent site of being new again, which brought the Stair-warden back to be fought a second time (the sim's bots did, three times in one world). The pass never turns over now (`systems/landShift.js` `turnsOver`; `tests/passStaysOpen.test.js`). Nothing was given twice: the warden's relic is not given to one who carries it.
- **Found on the way, not fixed:** the threat word reads every keeper as "beyond you" for nearly any build, though the lab's built deck beats all three, so the bots go by their build instead.
- **First numbers** (6 worlds, 14 expeditions): the greedy and rusher bots break two seals in 4 of 6 worlds, by about the eighth expedition, and open the stair in 2 of 6; the cautious bot never breaks two (three seals between its six worlds). Keeper fights: 26 won, 1 lost, 2 fled of 29; Stair-warden fights: 6 won of 6 (some of them the same warden again, the stair having closed: these numbers are from before that was fixed).

### The Stair-warden: 187 health
- **The Stair-warden has 187 health (was 170).** At 170 a merely upgraded wanderer with no deck won half its fights in the lab (the reader bot, quiet Wake); the aim is 20% or less. At 187 (100 seeds): starter 0%, upgraded 5%, geared 22%, a built deck 100% quiet and 83% at Breaking. Its ward is unchanged: a larger one (22 and 28) halved a built deck's wins at Breaking.
- **Lab:** a `sealed` deck in the main table: the built deck with what two keepers of the stair's seals give (two epic techniques, +1 attack, +1 armour). It beats the warden every time, losing 3 health quiet and 11 at Breaking, so the warden is still too easy for a wanderer who has broken two seals and plays well. Not changed here.
- The older figure of 98% for an upgraded wanderer was from before the lab fixes of PR #103.

### A loot bench
- **For development: `tools/browser/loot.html` opens any find by hand.** Choose where it is found (a chest, ruins, a cave, a camp, a shrine, an anomaly, a lead, on the way, after a fight), what it gave (a strongbox, a reliquary, a satchel, materials), how far out, and the best thing inside, and the game's own panel opens it, with its sounds; gear that arrives with no pick shows its title over the map. It can run at a half, a quarter or a tenth of the speed and on phone-sized screens, and lists what the opening was planned to be beside what happened and when. Nothing in the game changed.

### The keepers of the stair's seals
- **The cliff stair is sealed.** Three lesser wardens keep its seals, each in a fallen keep: a great ruin in the Mid Wilds or beyond, far from the other two. The three keeps are on the map from the first day, like the stair, and the Map names them. **Two of the three keepers must fall before the Stair-warden can be fought**; at the stair, *Go down the stair* says how many seals are broken. A keeper beaten stays beaten.
- **Each keeper has a very large pool of health, and one kind of harm that goes through it quickly.** The **Stone-keeper** (190 health; the nearest) neither bleeds nor burns and halves spells, but a single strike of 10 or more does half as much again. The **Thorn-keeper** (140) grows back 8 health every turn, unless it is bleeding. The **Iron-keeper** (150; the farthest) can't bleed and its mail turns blades (armour 3); spells and Burn go through. The wrong kind still wins, slowly, and each keeper hits 2 harder every time its pattern comes round.
- **What a keeper gives:** its seal, an epic technique or better, a mastery, and a piece of gear as a champion leaves. **The third seal is not needed:** with it broken too, the Stair-warden comes to its fight a fifth of its health short.
- **A new quest,** "Break two of the stair's seals" (60 insight), between coming home and the Stair-warden.
- **Under it:** `data/enemies/types.js` (`keeper: true`; traits `standingStone`, `regrowth`, `emptyMail`; `rage` on a `wait` or `counter` step), `systems/keepers.js`, `world/enemyPlacement.js` `keeperSites`, the `seals` requirement (`data/events.js`), `systems/pois.js` `knowKeeps`. Nothing new is saved: the seals are read from which keepers have fallen. `SAVE_VERSION` 44 and `ENEMY_LAYOUT_VERSION` 8: older saves are refused.
- **Lab:** `npm run sim:battles -- --keepers` plays the three against decks built round plain blows, Bleed and spells, and decks with no plan. The matching deck wins in about half the turns. Known: a deck with nothing but Bleed can't beat the Iron-keeper, and the Stone-keeper falls to any deck that strikes.
- **Not yet:** the keepers' figures are built in code, not in the Blender pack; the expedition bot does not seek the keeps; the Stair-warden's own numbers are unchanged (and still too easy: `claude/combat-balance-review.md`).
- **Fixed on the way:** the browser check counted two quests in the Log where there were already three (`tools/browser/check-world.mjs`); it counts four now.

### A door that shuts ends the visit
- **The wrong words at a warden door no longer leave a way further in.** The door took its toll and shut, but a ruin or cave with more rooms then offered "Further in" all the same. Now the visit ends there (`systems/sites.js` `chooseOption`).
- **A door that shut is marked on the Map, and the outcome says so:** "The door is marked on your map: it will hear you again on your next expedition" (also in the readout). On the Map it reads "Shut door (next expedition)"; from the next expedition, and for any door found and left unopened, "Unopened door". An opened door has no mark (`systems/script.js` `doorsToTry`, read from the site's recorded event and its uses, so nothing new is saved).

### The menu's music plays on into a new world
- **Starting a new world from the main menu no longer cuts the title track off.** It plays on from where it is, once through, as the world's first track; the calm tracks take turns after it as before. A rising Wake or the Hound still takes its place at once. Continuing a save is unchanged: the title track gives way as the menu goes (`audio/music.js` `setTitle(false, { linger: true })`, asked for by main.js `startNewWorld`).

### Finds are opened: a sealed box, and a fanfare by rarity
- **A cache and a reliquary come shut.** The pick opens on a box whose wax is the colour of the best thing inside, with a line that says how good and never what ("Violet wax on the lock: something that changes how you fight."). **Break the seal** opens it; a legendary seal takes three taps.
- **One opening, five sizes.** A plain box opens in a blink. From rare up there is a light from the box in the rarity's colour and its name over it; an epic lid rattles first and has rays behind it; a legendary has the most of all. Then the choices come in one after another, the best last and brightest. A tap or a key during a rare opening or better skips to the choices and takes nothing.
- **A satchel has no box**, but when something in it is better than plain its choices come in the same way.
- **Each rung has its sound** (`audio/sfx.js`: the seal's knock, rattle and break; a note, three notes, a bell under a chord, a bell and a horn).
- **Gear that arrives with no pick** (an elite's piece, a find) is titled over the map in its rarity's colour, and from rare up is heard as an opened one is.
- With reduced motion the seal is still broken, and the choices are simply there.
- Not built: light on the map where a find lies (finds are given at once, so nothing lies there), the music dipping for a legendary, and a line in the Log.

### Quests pay more, and a third: defeat the Stair-warden
- **The cliff stair leads down**, to what lies under the land (the next area, not yet made): its scenes, hints, readout and button say so ("Go down the stair", "Descend", "An empty stair, going down into the dark", "the way down is clear"). Its art and model are unchanged.
- **A new world's goal now reads "Find the way down"** (was "You must defeat the Stair-warden"), over the map and in the readout (`ui/worldFx.js GOAL`).
- **Beat a site guard** and **Be home before the Wake breaks** now bank **+40 insight** each (was +10).
- **Defeat the Stair-warden** is a third quest, done when the cliff stair's warden falls and the pass opens, for **+100 insight** (`systems/quests.js` `warden`, finished by `passOpened`). Its line in the Log: "It holds the cliff stair, the way out of this land. Follow the wisp to find it."

### A held site's card says the fight, and the rest is a tap away
- **The place card of a held site is short**: who holds it and how the fight reads ("Adder · a fair fight"), then tags: the place's terms of battle by name ("Hallowed ground") and **★ Master a technique**. Each tag opens to its rules on a hover, a tap or focus (another tap, a tap elsewhere or Escape puts it away). A held site shows no hint (`ui/poiText.js placeCard`, lines with `about`; `ui/hud.js placeTag`; `.place-tag` in css/main.css).
- **The place card has an action column**: its main button, and under it, smaller, everything else to do here (Gather, Return, a second place…), so a site in reach is one panel above the Wake bar, not a stack of rows. On an upright phone they stand beside the main button, a drawn one by its picture alone; on a phone on its side, in the card's one line. With no site in reach, the row above the Wake bar is as before (`ui/hud.js showActions`, `.hud-button--sub`).
- **On an upright phone the Log stands beside the Pack**, their foot at the middle of the screen, so a place card rising from the foot never covers them, and neither do the words told over the map.

### The Log sits under the Pack, and a new world points to it
- **The Log button moved from the view column to the left edge**, a smaller medallion under the Pack, labelled Log (`.hud-log`, `.hud-button--log`).
- **On each new world, until its Log is opened**, the Log glows and a gold tag beside it says "Your quests are here" (`#log-callout`, `data-call`; seen key `shown:log:<seed>`). It is off under "Show everything".

### A new world: who sets out and the seed, then straight into the Outer Wilds
- **New world opens the new-world screen** (`#newworld-dialog`, ui/newWorldPanel.js): the wanderer (cloak, lantern, background) and the world's seed, shown locked until **Edit** unlocks it with Random and Today's world beside it. **Set out** asks first if a world would be replaced, then crosses ("Entering the Outer Wilds") straight onto the map. A new world no longer opens on the sanctuary; the tent still changes the wanderer between expeditions.
- **Continue is only there with a save**, and goes straight on: to the sanctuary between expeditions, to the map mid-expedition. With no save, New world leads the menu (Begin is gone).
- **The Menu's World section** is now the current seed and **New world…**, which opens the same screen (the seed box, Random, Today's world and Replace world moved there). The Menu has a Close button.
- The recovery screen's New world opens the same screen.
- Browser checks: `passMenu` (tools/browser/cdp.mjs) and check-events go through New world and Set out when there is no save; check-world checks the menu without Continue, the locked seed and Edit, and that Set out lands on the map, not the sanctuary.

### The wake screen, Continue that names its world, and a damaged save over the menu
From the title-flow mockups (design A, "lit painting", chosen): every visit opens on the menu, which waits to be woken before it shows its choices.
- **The wake screen.** Once the game has loaded, the bar along the foot gives way to "Tap or press any key", with the name in the middle of the darker painting. The first tap or key (anywhere; not Escape, Tab or a modifier, and not the sound switch) wakes it: the light comes up, the name rises to the top and the choices come. That tap is also what starts the title track. Escape does nothing while it waits. `data-waking` on `#start-dialog`, `#start-wake` and the wake handlers in index.html's inline script, which sends `everwake-woken`; `.title-wake` and the centred name (`translate` by `cqh`) in css/title.css.
- **Continue is the way in**, larger and in gold with its lines always drawn, and under it which world and where it stands: "Misty-tarn-417 · expedition 3 under way" (`describeWorldLine`, ui/saveText.js; `describeContinued` is built on it). Begin, in a new world, has no line.
- **A damaged save opens over the menu.** After the wake, the menu stays up with no choices (`data-held`, `startPanel.hold()`) and the recovery screen (the game's own dialog, as before) opens over it, with **New world** focused as the way on; its note leads with that. Download, Try again and Import are still there.
- The menu can no longer be closed by Escape while it waits or is held (Chrome closes a dialog opened at load even when `cancel` is prevented): it is opened again.
- Browser checks: `passMenu` (tools/browser/cdp.mjs), check-world and check-events wake the menu first; check-world checks the wake screen (the prompt focused, no choices) and that a tap wakes it.

### The main menu on an Android tablet
Reported from a 10-inch Xiaomi tablet in Chrome: the main menu flickered badly (the map in play was fine). Not reproduced here (headless Chrome is steady), so this is the likely cause removed, to be confirmed on the tablet.
- **The map is not shown under the menu** (`:root:has(.start-dialog[open]) .world-canvas`, css/title.css): its WebGL canvas was redrawn behind an opaque full-screen menu. It is visible again the moment the menu starts to go.
- **The painting has no filter, and its drift is the compositor's**: the light is taken down by the shade over it (a flat fifth of black, in place of `brightness(0.8)`; the slight desaturation is gone), and each painting is a layer of its own (`will-change`), drawn once.

### Remains that wait, insight that grows, waystones that keep it
From a playtest: you either went back to the sanctuary often, or went far, fell, raced back to your remains and fell again when you reached them.
- **Every set of remains is kept.** A new fall leaves its own remains and no longer destroys the older ones, so falling on the way back loses nothing they held. Each is marked on the map and listed at the gate; remains on the same hex are taken back together.
- **Insight grows with the Wake.** A find is worth more the more awake the land is when you make it: +25% Stirring, +50% Restless, +100% Surging, +150% Breaking. It starts from nothing with each expedition.
- **A fall banks nothing of its own.** All the insight an expedition earned and had not made safe lies with your remains (it was half banked, half left). Insight taken back from remains is safe from then on.
- **Attuned waystones keep your insight.** Touching one (attuning it, holding it, or the new **Secure insight** button: a turn, no Wake) makes everything earned so far safe from a fall.
- **The status panel shows it**: "Insight 23 · 10 safe · finds +50%". The report says what was safe, what lies with your remains and what the Wake added.
- **Insight is told as it is earned.** A turn whose finds earn insight ends its readout with it, the Wake's part named: "+7 insight (2 for the Wake)". Crossing into a band says what finds are worth from there: "Finds are now worth +50% insight".
- Saves: format 43 (older saves do not load). Tuning: `INSIGHT_RULES` in src/data/expeditionTuning.js. Code: systems/leads.js, systems/waystones.js, systems/expedition.js, systems/progression.js; tests `tests/insight.test.js`, `tests/leads.test.js`. None of it has been played by hand.

### The Wake in a fight, a darker Hound, no shapes on the sanctuary
- **The Wake's meter is at the top of a fight**: the map's own bar (its band, fill and marks), so a fight does not hide how awake the land is. Centred over the picture on a wide screen (with its lean, "Quiet · beginning to stir"); a row under the title on an upright phone; small, beside the turn, on a phone on its side, where the enemies' names stand at the top. It flashes on a band crossing as the map's does. `#battle-wake` (index.html), a second `createWakeBar` with the meter alone (`home` is now optional, ui/wakeBar.js), `showWakeBar` (main.js), `.battle-wake` (css/hud-craft.css).
- **The Hound is a deep oxblood**, not a bright crimson (it read as comical): skin 70,12,18 (was 132,34,38), and its dark parts, mane and snout to match; the eyes and claws are as they were. Changed in the model file's materials (assets/models/everwake-figures.glb), in `tools/blender/build_models.py` and in the fallback (render/figureModels.js). The `.blend` file was not rebuilt (no Blender here): the next build from the script gives the same colours.
- **No gold shape is drawn over a sanctuary landmark**, hovered or open (`.ss-hit` keeps no fill or stroke, and an open station has no gold drop shadow; css/sanctuary.css). The pointer, the label's lift and the dimmed rest of the painting still say which it is.

### A Heart carried is told plainly
- **A chip at the foot of the status panel** while you carry a Heart: its gem in the Heart's colour, "Carrying the Unrippled" and "Bring it home to keep it". A hover, a tap or keyboard focus opens a card: what it is, what to do (carry it to sanctuary ground), what it does once kept, how near the waking ground is, that the Hound hunts you, and what a fall does to it.
- The line under the Wake bar reads "the Hound hunts you · bring it home to keep it" (was "the Hound knows · get it home").
- Code: `anomalyText.carriedHeartCard`, `hud.showCarried`, `#carried` (index.html), `.hud-carried` (css/main.css).

### News of gear
- **Gear has its own sound** when it comes (metal set down, then two notes), in place of the general reward notes.
- **A rare piece or better is given a title over the map**: "Rare gear · in your pack" and its name, in gold. Common and uncommon pieces have none.
- **The Pack button has its gold dot for any new gear**, and the piece is tagged "New" under Spare gear, until the Pack has been opened and closed. (A reload forgets what was new.)
- Out on an expedition only. Code: `src/ui/gearNews.js` (`gearCounts`, `gearGained`), `worldFx.gearMoment`, the `gear` sound (audio/sfx.js), `isNew`/`onClose` on the Pack (ui/inventoryPanel.js).

### The Wakestorm's last turns
- **From 5 turns out the ground shakes and does not stop** until the Wakestorm strikes, harder each turn (the map only: the HUD keeps still). The readout says so at 5 turns ("The ground begins to shake"), with a heartbeat as at 3 and 1. A reload keeps it shaking.
- **The strike's flash takes a couple of seconds**: the screen whites out, red at its edges, over half a second and clears over two more (fainter under shelter). It was a tenth of a second.
- Walking still stops when the Wakestorm is announced and when it strikes, as before. `WAKESTORM.shake`, `ui/quake.js` (`rumbleOf`, `rumble`, `stormFlash`), css/motion.css.

### The Log
- **The Journal is now in the Log**, a dialog in the Pack's look with its tabs down the left side: **Quests** and **Journal**. The view column's Journal button is the Log button (`#log-button`, `#log-dialog`; `src/ui/logPanel.js`, was `journalPanel.js`; `css/log.css`).
- **The quests have left the status panel** (top left) for the Log's Quests tab: a plate each, with its advice and what it pays, ticked gold and kept once done (they used to vanish). The tab shows how many are still to do, and the Log button has a gold dot until a new wanderer has opened it once.
- The Log opens on Quests while any is to do, and on the Journal after that; once you choose a tab it opens on that one. The Journal tab holds what the dialog did: the summary, Still to search, the wardens' marks and what happened; its panel scrolls, the dialog keeps one height.
- Code: `ui/questText.js questLog` (was `questTracker`); `hud.showQuests` and the `.hud-quest*` styles are gone. The browser check opens the Log, reads the quests and changes tab.

### Heartfall: anomalies reworked
- **Every anomaly field's heart now holds a Heart**, and lifting it is the field's danger and its reward. The Heart sleeps while the land is quiet, is lit from Restless and blazes at Breaking or while a Wakestorm is coming. Looking at a heart spends nothing; the lift is one option on its card, with the price written on it.
- **Lifting wakes the field.** Its ground wakes ring by ring behind you (two hexes' lead, six rings), a turn caught in it costs 15–25% of your health and does its kind's harm (thrown back, more Wake, every beast called, or the heaviest hurt), every beast near comes, the Hound is loosed, a fight costs a ring, and every leg adds Wake. The map shows the waking ground and the ring it takes next; the line under the Wake bar says how far behind you it is; routes keep off it.
- **A Heart carried home is kept for good**, and one at a time is set in the sanctuary's socket (the Armoury): the Wind-knot (walked ground wakes the land half as much), the Unrippled (the Wakestorm does half its harm), the Noon-seed (sites within 10 hexes sighted at setting out), the Mire-breath (beasts notice you from 1 hex less). One lifted while it blazed is rank II and does more. A Heart that falls with you lies with your remains and comes back with them.
- **A heart that still holds its Heart shelters you from the Wakestorm.**
- **New models**: each kind of heart has its own (a ring of shards round a knot of air; stones hanging over a black pool; a broken stone ring with a seed of light; ribs over a mound of bones), dim asleep and bright when lit, and an empty crater once lifted. The old crystal cluster is gone. `tools/blender/build_models.py`, `src/render/figureModels.js`.
- The hearts' old finds (a heal, caches, relic picks without a cost) are gone; a lift still gives a relic pick. Samples cost Wake. Saves: format 42 (older saves do not load).
- Code: `src/systems/heartfall.js`, `src/systems/hearts.js`, `src/data/anomalies.js`, `src/data/events/anomaly.js`; tests `tests/heartfall.test.js`. The research, the six concepts and the vote: `tools/browser/mockups/anomalies-rework/index.html`.

### The open sea
- **A large body of water now reads as the sea, not a wide lake.** Out from every shore it goes on darkening for six hexes, to a navy no lake has (`SEA_CALM`, `SEA_STORM`, `OPEN_RINGS`); the depth runs on smoothly, where it used to step in bands the shape of the hexes. The edge of what is known is no longer drawn as a shore: the sea runs dark into the fog.
- **A long swell crosses it** out of the west, in sets, light on its crests and dark in its troughs, higher in a storm (`swell`). Where the wind is on it a few crests break into white horses, many in a storm.
- **Surf rolls in on its shores**: broken lines of foam that come in with the waves and die at the edge.
- A pond, a river or a narrow sound has none of this: only water with open water near it is the sea's (`aSea`). All three water qualities take the colour and the swell; Low has no white horses. src/render/glTerrain.js; `tests/waterSurface.test.js`.

### The second polish pass
Five reviewers (map and HUD; events and picks; battle; sanctuary and menus; the visual system and wording) on main at 5cae15f, from 80 tour screenshots; one implementer. Their full findings, and what was left for later, are in the project doc `claude/everwake-polish-review-2.md`.
- **Map and HUD.** The Pack and the heals no longer lie over the quest list: they stay under the status panel's foot (`--info-bottom`, set by ui/hud.js; `.hud-pack`, css/main.css). On an upright phone the view buttons stand beside the status panel, not under the action buttons and hints, and the heals go two across. Full health is a quiet red and low health the full brick. Zoom and turn are drawn icons like the rest of the column. The Menu button's icon is its right size on a phone; the short-landscape sizes that hud-craft.css had cancelled are said again. Camp, Wait, the Home line and a hint's "Got it" are finger-sized; the hint's button is a carved plate. The Home line's rule is as wide as its words; the Wake bar's quarter marks are ticks at its foot, clear of the band's name. A phone's readout takes two lines, so a route's cost is not cut off. The heal buttons' pictures are ringless, as the Pack's and Gather's. The quest reward is not a smeared bold italic.
- **Events and picks.** A phone's pick starts just under the kicker (65px were empty above the title); the four cards of "Make room" are their proper size on a phone (they were 41px wide). An option's chips, risk line and "Needs…" line are at `--fs-s`; the side word at `--fs-xs`. "Take nothing" is a solid quiet plate again (dashes mean "maybe" or "locked") and finger-sized; a locked option's words are greyed. Wording: "Take none · +2 health, +2 insight" (was "Skip (+2 HP, +2 insight)"); a find of one thing does not repeat its name before what it does; a room's title has no full stop; the satchel says what it is.
- **Battle.** Health numbers read on their bars (5.3:1 and 4.6:1; were 3.4:1 and 2.3:1). The phone's rail holds Keep, so the hand no longer lies over it. A lifted card on a phone is large enough to read (`peekScale`, ui/handLayout.js). The three moves' numbers are one size on a phone and fill the weapon card on a wide screen. Flee, "rests" and the pile labels are readable; a refused Flee looks refused. Charge pips are pewter, not little Glows; a long pouch name ends in an ellipsis before them. The blurred gold halos are gone from plates, badges and piles; a selected enemy keeps its gold edge and an elite alone has a gold name. Small labels are 11px or more.
- **Sanctuary and menus.** The tent's label no longer lies over the report card's buttons (and no longer takes their clicks). The chosen background is a lit bronze plate, not a gold slab; a row's buttons are slate plates, as in the Pack. The Pack's rules text is at `--fs-s`, its passive line is shown whole, and its small labels are on the scale. "Balanced" is whole in the Graphics choice. Badges, hints and "new best" pills no longer collide on the stones; an open station's thumbnail has no name tags; a phone's Set out is opaque. Small buttons are finger-sized on touch screens.
- **Wording.** British spelling in what the player reads: Armour, defence. "Pouch" for the pouch (not "belt"); relic "slots" (not "sockets"); "2 uses" (not "2u"); "Today's world"; "Materials and samples"; colons in place of the two dashes.
- **Music and sound is in the Menu**, a row under Volume ("On" / "Off"), not a lit button in the map's view column (`#music-toggle`, index.html; `showMusicButton`, main.js).
- **The Armoury's rows are built as every other station's** (`makeRow`, ui/sanctuaryPanel.js `renderArmory`): a temper's cost as chips with what you hold, green or red; a piece's name in its rarity's colour; what salvage gives as chips; Equip the button and Salvage the quieter one beside it, both named for a screen reader. A piece that cannot be tempered further says "fully tempered" once.
- **Numbers in the display face keep their place.** Crimson Text had no tabular figures (its "1" is narrow; in Bold no two digits are one width), so `tabular-nums` did nothing on a serif number. `tools/fonts/add-tnum.py` added ten one-width digit glyphs and a `tnum` feature to each of the four files; running text is unchanged.
- **Tokens, where a literal was a token's exact value** (no change on screen): 73 literals now name their token (`--craft-obsidian`, `--tone-gain` / `--tone-loss`, `--ink`, `--gold-300` / `-500` / `-700`, `--parchment`, `--fog`, `--danger-500`, `--card-face`, `--r-xs` / `--r-sm` / `--r-pill`, `--dur-fast`), and a battle card's drop shadow, written out eleven times, is `--elev-card` (css/main.css). Left as literals: battle.css's `#090e0c` (the card tool pages load battle.css without hud-craft.css, where `--craft-obsidian` is defined), and every near-match (the creams, the 4px and 5px corners).
- Tests: `tests/clarity.test.js`, `mystery.test.js`, `pass3.test.js`, `handLayout.test.js`, `items.test.js`, `gear.test.js` follow the new strings and the lift.
### The water mirrors the sky
- **The sun no longer lies on the water as a hard patch.** The water was polished almost to a mirror (roughness 0.07), so the sun showed only where a wave faced it exactly: white specks that came and went as the map turned, and flat colour everywhere else. Open water is now ruffled (roughness 0.17 where it lies glassy to 0.3 under a gust, `fRoughness`), so the sun spreads into a broad, soft path of glitter (`glint: [0.07, 0.4]`).
- **Every wave mirrors a little of the sky** (`fLight`, `SKY_GAIN`): Fresnel by the wave's slope, paler towards the horizon, warm towards the sun, in the hemisphere light's colour (`uSkyCol`, `uSunCol`), so it greys in a storm and warms as the Wake climbs. From every side the water now has a sheen.
- The sparkles come in a wide band about the sun's path (power 9, was 48). All three water qualities; no new texture or pass. src/render/glTerrain.js.

### Thunder you can hear
- **Thunder was lost under the rain.** It played on every strike, but its roll was white noise kept under about 340 Hz, which has little power left in it, and each burst died within a second: rendered offline over a storm's rain it raised the level by about 3 dB for one second, then nothing. The roll's bursts are now raised (`RUMBLE_GAIN`), last (long falls), and come one after another along 3 to 5.5 s; every strike also has a tear through the middle of the hearing (a band from about 1 kHz down to 240 Hz), so it carries on small speakers; the crack of a near strike is louder. The same render now stands about 7 dB over the rain in its first second and rolls for some three. src/audio/ambience.js `thunder`, `rumble`.

### A sighted site stands in the fog
- **A site sighted from afar is no longer a glyph in a dashed ring**: its model stands in the fog where it will stand once the ground is seen, sunk a little into the fog, dimmed and hazed, with banks of fog over all but its top (`SIGHTED` and `mapFigures`, src/render/figurePlace.js; `drawFogOverSites`, src/render/fogArt.js). A great ruin shows its keep; a camp's fire and a shrine's rune still glow. Nothing of the ground round it is shown: no ruin's walls, no guardian.
- **The fog lies thicker** behind its edge (`DEEP_ALPHA`, `BEHIND_ALPHA`, src/render/fogArt.js), **and is shaded**: each bank is pale where the light falls on it, from the upper left, and dark underneath (`SHADING`). **The unknown hexes under it are fainter** (`UNKNOWN_HAZE`, `unknownVeil`, src/render/tiltRenderer.js).
- Tapping it and walking towards it are as before. Zoomed far out, or in the flat view, where sites are glyphs, the dashed ring and glyph remain.

### Small fixes
- **The Pack and Gather pictures have no ring**: a painted icon was a square with its own dark ground on a round ringed plate, and its corners stood out past the ring. It now sits straight on the button, faded out at its edges, lightened onto the plate and drawn a little larger (112% on the Pack, 124% on Gather); loose stone has a tighter fade, which hides the shaft of light painted behind it. A drawn (SVG) icon keeps its ringed plate, and the item buttons are as they were (`.hud-button__icon:has(> img.icon-art--img)`, css/hud-craft.css). A Gather button no longer shows its resource's colour as a ring.
- **No gold buttons**: the button a screen is for (Continue, Set out, Equip, New world, Replace world) is a dark bronze plate with a diagonal sheen and a bar of brass down its left, as a scene's Continue already was (`.hud-button--primary`, css/hud-craft.css). The red button that confirms replacing a world is the same plate with its bar in red.
- **A walk no longer stops when a site is found or sighted** (src/core/game.js: a discovery is not an interrupt). The readout names what the walk has found until it ends ("Sighted Cold hearth…"), and it is in the journal as before. Enemies, events on the way, the Wake's bands, storms, the Hound, leads and anomalies still stop a walk.
- **No gold ring round what is in reach**: a resource or site the player can use from where they stand is lit a little instead, brighter and a touch warmer (`IN_REACH`, src/render/figurePlace.js), and the place card's button says the rest. `drawGatherTargets` and `drawInteractTargets` are gone. Where the map shows glyphs, not models (zoomed far out, or the flat view), nothing marks them.
- **The last outcome no longer shows under the next scene**: an outcome that listed what it did (say "−1 food") stayed on screen, with a Continue that did nothing, when another scene opened (css/clarity.css: the `data-told` layout applied to the hidden outcome too). tools/browser/check-events.mjs checks it.

### The Pack is a table; scenes open under a painted banner
- **The Pack is laid out as a table** (css/pack.css, src/ui/inventoryPanel.js; mockup in tools/browser/mockups/pack-redesign): the worn kit round a portrait of the wanderer, relics under it, spare gear beside it, the deck below that, and a shelf of supplies, materials and the pouch at the foot. Health, attack, defense and focus are tiles in the header, with Close beside them.
- **Selecting a spare piece previews its deck** before it is worn: the cards it would add and the ones it would take away, the count of each, and Equip or Cancel.
- **On a phone** the table is one column, the portrait over the slots; the title and Close share the first row and the stats take the next.
- **A scene opens under an illustrated banner** (src/ui/sceneBanner.js): a picture for the kind of site or for the event itself (assets/banners, 77 images), with motes and mist over it; the drawn silhouette (src/render/sceneArt.js) shows while it loads or where there is none. The prompts and the generator are tools/art/banner-prompts.json and tools/art/generate-banners.mjs.

### Ruins of every size
- **No ruin stands alone in its hex any more**: every ruin's broken walls stand over some of the six hexes round it, its `ring` (`ruinRing`, src/world/poiPlacement.js; `ruins.ring`, src/data/pois.js): one to five of them in a row, by hash, so a ruin covers two to six hexes, and all six for a great ruin (seven hexes, as before). The same wall pieces as a great ruin's (`ruinPieces`, src/render/figurePlace.js); a ring of fewer than four hexes has no gap in it, so each of its hexes shows a wall.
- **Which ruins are great is unchanged**, and so are their keep, names, extra room and guard. A smaller ruin keeps the small model in its own hex. A ruin hemmed in by water, cliffs, the rim, the stair or resource nodes takes the longest row that fits (one rolled great with a blocked ring comes out at up to six hexes, not seven).
- A ring hex is open ground as before: only the middle hex is the site. No lead's site falls on any ruin's ring (`world.ruinRingAt`, now for every ruin). On the world map a ruin's glyph grows with its ring.
- POI layout 9: the sites are where they were (the golden fingerprint is unchanged); only the rings are new.

### The wanderer has more life
- **The wanderer walks as a figure, not a sliding statue, by default**: a low arc and a soft landing on every hex with a puff of dust, a lean into the walk, an eased turn, and the lantern swinging on its handle (the `?move=both` prototype is now the default; `?move=off` is the old slide, and `?move=` still shows the switch that cycles the styles).
- **Its cloak moves**: the hem trails behind a walk, swishes with each footfall, swings forward and settles when the walk stops, and stirs in the wind (more in a storm).
- **Standing still, it is not still**: its weight shifts from foot to foot, the lantern sways and its flame wavers (and its light on the ground with it), and now and then the hood turns to look to one side. In a fight it keeps a little of this.
- None of it with reduced motion. No new model or rig: the cloak, hood and lantern are marked on the existing figure and moved in its shader (docs/TECHNICAL.md, Motion).

### A new game starts at the sanctuary; setting out crosses into the Outer Wilds
- **A new world opens on the sanctuary screen**, before anything has happened: the card says "Expedition 1 · ready", the tent is where the look and background are chosen, and there is nothing at the hearth yet. Set out begins the first expedition (`isWaiting`, `holdAtSanctuary`, `departFirst` in src/core/game.js; `expedition.waiting` in the save, allowed only on expedition 1 under way). A reload before setting out comes back to the sanctuary. The wanderer dialog that opened on a new world is gone: the tent does its work.
- **Setting out fades to black, says "Entering the Outer Wilds", and fades in on the map** (src/ui/crossingVeil.js, a modal veil over the sanctuary). It plays on every set out; a tap or a key moves past the words; with reduced motion there is no fade. The new world's goal and an expedition's title wait until the map is in view.

### The sanctuary is a place
- **The standing stones fill the screen** (Sanctuary A from the pack and sanctuary mockups): the sanctuary under the sky of the Wake's peak, with six stations standing in it, each with a button saying what is ready there and a count when something can be done: the Wanderer's tent, the Workbench, the Insight stone, the Armoury, the Hearth and the Gate (src/render/sanctuaryScene.js, src/ui/sanctuaryPanel.js, css/sanctuary.css). The tabs are gone.
- **Tools you build appear in the scene**: the rope and lantern at the workbench, the mask and picks on the armoury rack, the raft by the tent, each tagged "Built". The fire flickers and the insight stone's rune breathes (not with reduced motion).
- **An arrival card** says how the expedition went in a line and four tiles (a new best brought forward), with Full report and Dismiss. **The full report is at the hearth.**
- **A station opens at the side** with its picture, its stores and its lists; the scene stays behind it, darkened, the station lit. Back to the stones, or Escape. The workbench now holds crafting as well as research and study; the armoury holds gear, relics, the pouch and mastery; the gate holds the open leads, where to set out from, and Set out.
- **Insight, wood, stone, herbs and lore** are shown over the scene.
- **On a phone** the stations are a grid of buttons over the scene and Set out stays at the foot; an open station takes the whole screen. On a phone on its side a hint takes the arrival card's place.
- The workbench and armoury open as they are needed, as the tabs did; their first-time hints are reworded.

### Great ruins
- **Some ruins are a fallen stronghold**: a broken keep in the site's own hex and its curtain wall over the six hexes round it, standing lengths, tumbled ones, gaps and columns, chosen by hash (`ruinPieces`, src/render/figurePlace.js; models `ruinsKeep`, `ruinsWall`, `ruinsWallLow`, `ruinsColumn` in tools/blender/build_models.py and the GLB). Only the middle hex is the site: the ring stays open ground, and the walls keep to the far side of each hex so whoever stands there shows. On the world map a great ruin's glyph is larger, with a tower.
- **Which ruins** (`ruins.great`, src/data/pois.js; `isGreat`, src/world/poiPlacement.js): about 30% of ruins in the Inner Wilds, 45% in the Mid Wilds and 60% in the Deep Frontier, at least 6 hexes from the sanctuary, and only where all six hexes round it are dry, walkable and clear of resource nodes, the rim and the stair. About a quarter of all ruins come out great. They have names of their own ("Fallen keep", "Old king’s hall").
- **Worth the climb:** a great ruin goes one room deeper (`roomsOf`, src/systems/sites.js) and always has a guard (src/world/enemyPlacement.js). No lead's site falls on its ring (`world.ruinRingAt`).
- POI layout 8, enemy layout 7: worlds lay out differently, as with any layout change.

### No empty ground under the fight on an upright phone; charged cards stack and drag
- **Where the screen's width sets the figures' size, they stand as low as their plates allow**, just over the weapon strip, and the room left over is sky under the title, not bare ground between the fight and the controls (`lineupTiltView`, src/render/battleArt.js). Wide screens and sideways phones, where the height sets the size, are unchanged. `--fight-lift` is gone.
- **A charged card is picked up and dragged as a hand card is**: past a few pixels a press on the belt is a drag, and the hand takes the card (`pickUp`, src/ui/battleHand.js): it grows to full size and trails, swings and tilts with the pointer on the same springs as a hand card; let go over the fight (over an enemy, where it needs one) it is played; a tap still plays it (src/ui/battlePanel.js `dragStart`, the belt drag). The hand's drag and the belt's share one start, move and drop. `--drag-pouch` in tools/browser/battle-shot.mjs shows one.
- **The charged cards stack, not fan**: two to a row on a wide screen, then row over row, each showing its name strip; one to a row on a phone (css/weapon.css `--per-row`).
- **Cut's damage and "+1 Glow" sit in the slim strip's column** on an upright phone, not across the weapon's name.

### The fight's controls hold two corners
- **The bottom edge reads in the order a turn goes:** weapon card, draw pile, the turn's dock, the hand, the discard pile, End turn (`.battle-dock`, css/weapon.css "two corners"). End turn is the one big button, in the bottom-right corner, with Keep small over it.
- **Energy and Plays are one dock** at the hand's left end: pewter energy pips and their count over the two Plays sockets, on every screen (the orb is gone).
- **Flee is small and dim at the top right**, away from End turn.
- **The charged cards are tucked behind the weapon card's top edge**, their names and charges showing, not a loose row over the fight.
- **A phone held upright:** the weapon is one slim strip over the hand, and a rail at the foot holds draw, the dock, discard, and Keep over End turn; the fight is a size larger. **A phone on its side:** the hand is raised so the cards' text shows.
- Chosen from five mockups, after four agents researched layouts and three voted: tools/browser/mockups/combat-layout/ (open its index.html).

### The weapon card stands tall, and the fight's plates go flat
- **On a wide screen the weapon is a tall card in the bottom-left corner**, as in the mockup: its move's picture on top, its name and note, the three moves stacked and the Glow cage up its spine (`cardPicture`, src/ui/cardFace.js; css/weapon.css). Energy is a row of pewter pips beside Plays over the hand ("1 /3 energy"); the draw pile stands over the discard on the right. Phones are unchanged.
- **A card's text is centred** across and between its name and its foot, so long text grows up and down alike.
- **Cut doesn't show its sum against armour** ("6-1"); its label still says it.
- **Health bars are square and flat**, in the fight and on the map (the Wake meter's corners match).
- **Use item, Flee, Keep and End turn are one kind of button**, slate plates in the display face.

### The weapon is a card, and the fight's controls lose their gloss
- **The bar stands on a card of the weapon in hand:** its picture and name ("Hunting knife · one a turn"), its three moves, and the lantern's Glow as a cage of embers on its spine (`#battle-weapon`, css/weapon.css). On a phone it is the row over the actions; on a phone on its side, the left corner.
- **Used says which:** the move done reads "done" and wears a seal; the others read "rests" and go dark. Short of Glow stays a plate that says what it needs, not grey.
- **Glow shows what will happen to it:** a gain is a hollow ember, a spend is hatched, and when an enemy's blow would get through at the end of the turn, the top ember is cracked in advance ("1 at risk if you are hurt" in its label). It has a count.
- **The card plays are two sockets**, filled as a card lands ("Plays", was "Cards").
- **Matte, and warm only for Glow:** slate plates with a stripe of their kind in place of the red, blue and gold slabs; energy is pewter; End turn is slate while you can act and parchment when nothing is left, with no pulse.
- **Type made consistent** (a sweep of what every screen renders): Keep, Kindle and Use in End turn's face and size; the names of things (places in the Journal, rows in the Pack and the wanderer picker) in the display face as the Pack's gear already was; the Journal's section heading as the Pack's; the weapon card's labels (Glow, Plays, "One a turn") at the type scale's smallest size, not 8.5–11px; the map's "?" lead mark in Crimson Text; the title's weight the one the font ships.
- **A card's numbers are plain text:** "Deal 5", "Block 3", "Bleed 3" in the card's own text, not large, bold and red, blue, violet or gold; the word says what each is.
- **A card's block line reads word first, "Block 4"** (was "4 block"), like Deal, Ward and Bleed, so two lines side by side never run together ("Deal 4" and "4 block" read as "Deal 44 block").
- **Cards:** short of energy, a card's picture drains and its gem goes to ink, with "needs 2" on it; the turn's two cards played, it fades, with "2 of 2 played"; no outlines on either. Kept, Kindled and linked are edges, not glows; rarity keeps its ring without the bloom.

### A card in the hand says its numbers in its text
- **No chips on the picture** in the hand. A card's text opens with a line for each thing it comes to now on the selected enemy, worked out: "Deal **4**" (red; purple for a spell; a skull if it fells), "**5** block", "Ward **3**", "Bleed **3**", "Expose **2** turns" (`aboutLines`, `setCardNumbers`, src/ui/cardFace.js; css/clarity.css `.battle-card__line`). The lines stand at the left, where the fan never covers them.
- **The words under them are what the lines don't say:** "Strike, and Bleed 3." leaves nothing; "Strike; +2 attack for each Bleed on the enemy." leaves its second half; a Follow-up, a Kindled extra and next turn's are never taken for said; a sentence it can't read stays whole. Outside a fight (a pick, the Pack) a card reads as written.
- Three numbers, or two and a sentence, go two abreast (`data-dense`); a name over 12 letters is set smaller on one line in the hand, so it doesn't cover them.
- The pouch belt's small cards have no text and keep their chips.
- **No foot line on any card** (it said its rarity and kind: "rare technique", "charged · 2 uses"). Its rarity is in its gem, its cost's ring and its edge; its kind in its name strip's colour; a charged card's uses in the belt's pips. The text takes the room.
- Mockups of the three looks tried: tools/browser/mockups/card-numbers/ (`battle-shot.mjs --js file` runs a script in the page first).

### The plates lose their box, and names stand over heads
- **No plate.** Under a figure there is a bare health bar, its icons and (when there is one) what it will do; the framed box is gone (css/battle.css `.battle-plate`, css/polish.css). What the box's edge said is on the bar's edge: gold for the selected enemy and an elite, a glow for a heavy blow and for a turn that would kill you.
- **Names over heads** (`nameLiftOf`, src/render/battleArt.js; `placePlates`, src/ui/battlePanel.js `--lift`): each enemy's name stands over its model and the mark of what it will do, by its own height. You have no name. Where a scene has no room over the heads, every name goes over its health bar instead (`.is-names-low`), and the figures are made up to a fifth smaller before that happens (`lineupTiltView`).
- **The picture runs under the title** (`.battle-arena` fills the stage; `lineupTiltView` `top`): the figures are fitted under it as before, and the names use its height. `PLATE_ROOM` 140 → 88.
- Mockups of the three looks tried: tools/browser/mockups/plates/ (`battle-shot.mjs --css file` lays a stylesheet over the page).

### Statuses and traits on a plate are icons
- **The plates** (src/ui/battlePanel.js `fillPlate`, css/battle.css `.battle-tag--icon`): under the health bar a status is its glyph and its number with no word (Bleed 3 is a drop and a 3), as Armour already was; a tap or a hover still says what it does, and the spoken label keeps the word. An elite's affix badge keeps its words ("Grows +1").
- **Traits** (`tagTrait`, `tagGlyph`, src/ui/battleText.js): Thick hide, Brittle, Scatter and Provoked each have a glyph (src/ui/glyphs.js), ringed and first in the row. Dodging has its own glyph (`dodge`); it shared Block's.
- **A plate says only what the number over the head can't.** A plain attack's line ("Attacks · 11") is gone (`battleEnemies` `plain`); a blow with a Bleed, a ward to break, a parry, a guard and a wait keep theirs. Your own plate (`battleThreat` `plate`) says "It would kill you" and what a counter sends back, no longer "24 coming"; the full words stay in `text` and on the plate's `data-coming` (tools/browser/check-world.mjs reads it).

### Charged cards on the belt are cards
- **The belt** (src/ui/battlePanel.js, css/battle.css `.battle-belt-card`): each charged card is a small card face (art, cost, numbers, name) with a pip under it for each charge, a spent one hollow. They were short text bars.
- **Sizes:** 84px beside the bar on a wide screen, two abreast, a Bandolier's third and fourth in a second row over them; 58px in a row over the Glow on a phone; 46px with no name on a phone on its side. A row too wide for its room overlaps as a fan (`--n`, `--belt-w`).
- `tools/browser/battle-shot.mjs --pouch a,b,c,d`: more than two named buys the Bandolier, so a full belt can be seen.

### The expedition sim's bots fight properly, and start fights
- **Battles** (tools/sim/policy.mjs `battleChoice`): the turn is now the reader's search (`readerChoice`, tools/sim/battleBots.mjs), which plays every order of the bar, the Skill and the cards on copies of the fight, so a trait, a counter and a Skill are weighed as they fall. The danger rules (heal, Smoke Bomb, Flee) and the pouch's hard-fight rule stay. The old list of rules pressed Guard whenever a blow was coming, so in a fight with several enemies it never used the Attack or the Skill: two crow flocks 23% won (now 100%), a bear and crows 1% (100%).
- **The map** (`createExplorer`): it sets on a wary beast (`shiesFrom`, reading "beneath you") beside it, and walks up to one in sight within 3 hexes, at 70% health or more.
- **`npm run sim`, 16 seeds × 4 expeditions:** defeats cautious 11% → 6%, greedy 42% → 25%, rusher 78% → 45%; fights lost 3.0% → 1.3%, 4.7% → 1.9%, 11.8% → 3.7%; about a third more fights (the rusher nearly twice: it lives to go further). The earlier figures said more about the bots than the game.

### Items, cards and enemies in their own files
- The definitions moved out of the three big data modules into data-only files: `src/data/items/` (supplies, weapons, armour, offhands, charms, legendaries), `src/data/cards/` (gear, techniques, spells, charged) and `src/data/enemies/types.js`. `items.js`, `battleCards.js` and `enemies.js` join the lists, freeze and check them, and export what they did, so nothing that imports them changed.
- No rule or number changed: the battle, card and expedition sims print what they printed. Ring mail and the later armour now sit with the other armour in `ITEM_IDS`.

### Sidestep is Dodge, for 2 energy, and it exhausts
- **Dodge** (was Sidestep): "The next attack against you this turn misses. Exhaust." for 2 energy (honed: 1; was 1 and 0). One Sidestep was worth about 15 points in the battle lab: it is played on the biggest blow an intent shows, so a higher cost alone changed nothing (the card limit binds, not energy). Exhaust made it a once-a-fight save: the smoke pot (two) went from +8.1 to −0.1 and the hunter's leathers from +4.5 to +1.4.
- **Fights are harder**, as chosen: the starting deck and ring mail each carry a Dodge, so the plain `--riders` kit costs 41% of its health a fight (was 35%) and wins 88% (was 91%). The weapons with little to hide behind lost most: the bloodletter (−14), the warden's rod (−18) and the spear (−12), left for the playtest.
- Saves: game save 41, battle save 15 (the card's id changed).

### The new gear measured, and four pieces brought into line
- **`--riders`** has a row for every base piece in its slot (`weapon:`, `armor:`, `offhand:`, `charm:`), and build rows: a spell, Bleed, Burn and Expose build, each with the pieces made for it swapped in, so a charm like Red thread is measured where it does something.
- **Pitch hook** (cut +12.7 → +8.4, as the ash staff): Brand ×1 and Hack ×2 (was Brand ×2, Hack), Burn 1 on its Attack (was 2), Douse for 4 Glow (was 3). Searing can now roll on it.
- **Bloodletter** (+14.3 → +6.2): Drink Deep deals 4 (honed 6; was 5 and 7) for 4 Glow (was 3).
- **Quarterstaff** (−18.3 → +1.5): Lunge ×3 and Bash (was Lunge ×2, Brace ×2), and Turning Staff strikes too: "Strike, 6 block, and Stagger for 1 turn" (honed: +2 attack, 9 block).
- **Ashen robe** (−32.8 → −12.0; −3.7 in a spell build): defense 2 (was 1) and a Sidestep. One Sidestep is worth about 15 points in these fights, so the armour and off-hands without one read low, and the smoke pot (two) reads high.
- **Still low, left for the playtest:** the warden's rod (−11 against the ash staff in a spell build), book of marks (−11 there), the torch (−15 in a Burn build), and the cinder locket, watcher's bead and weighted net (−5 to −6 in their builds). Moth wing's worth is its quiet, which the battle lab doesn't count.

### Faster battle sims (same tables)
- **`cloneBattle`** (systems/battle.js): a copy of a live battle, built from its live state in one copy without `restoreBattle`'s checks, and sharing the battle's rules (they never change). A battle's inner methods are now Symbol-keyed properties, not WeakMap entries or a property deleted after the first turn: both were slow across the millions of copies a bot's search makes. The bots' look-ahead uses it, and its last option plays on the position itself rather than a copy. A 20-seed `sim:battles` on one thread: 62s before, 19s now.
- **The fight pool** (tools/sim/pool.mjs, fightWorker.mjs): `sim:battles` (every table) and `sim:cards` play their fights on worker threads and put each result back in its place, so the tables are byte for byte what they were. `--threads n` (default: every core up to 8, past which it gains nothing; `--threads 1`: no workers). On an 8-core machine a 20-seed `sim:battles` takes about 5s (62s before) and `--riders --seeds 10` about 15s (222s).
- **`--riders`** plays each distinct kit once (a link's rider alone is the base of several rows), and **`--adaptive`** stops each row once its verdict is clear: 20 seeds, then 10 more at a time, until the cut is 2.5 SE outside its band or 1.5 SE inside both edges (a row with no band: its error under 1 point), at most `--seeds`. The table gains a seeds column. A 100-seed `--riders`: 148s, or 94s with `--adaptive` and every verdict the same.

### Eight more weapons (data only; not yet tuned)
- **Physical:** the **Maul** (Crush, attack 4; Bash ×2; skill Ring the Bell for 4 Glow: strike every enemy and Stagger each), the **Pitch hook** (Hook, 2; Brand ×2, Hack; Douse for 3: Burn 3 and it takes its Burn at once; its Attack adds Burn 2), the **Quarterstaff** (Thump, 2; Lunge ×2, Brace ×2; Turning Staff for 2: 6 block and Stagger; 1 more Glow to start a fight), the **Javelins** (Throw, 2; Stab ×3; Volley for 2: strike twice, 2 to every other enemy; its Attack can't be countered).
- **Magic:** the **Duelling blade** (Touch, 2; Slash ×2, Probe ×2; Through the Gap for 2, a spell that grows with Exposed; after Attack the next strike deals 2 more), the **Sickle** (Reap, 2; Hack ×2, Slash; Harvest for 3, a spell on every enemy with Bleed 2 each), the **Bloodletter** (Nick, 2; Stab ×2, Let Blood: lose 2 health for 2 Focus; Drink Deep for 3, a spell that heals what it deals), the **Warden's rod** (Tap, 1; Veil ×2, Stilling Sign, Attune; Still Word for 3, a quiet spell with Ward 3; Spell hush 1). Six of the fourteen weapons now use magic.
- **Where they drop:** the quarterstaff, javelins and pitch hook from the Inner Wilds; the maul, duelling blade and sickle from the Mid Wilds; the bloodletter and warden's rod only in the Deep Frontier.
- **Loot:** an affix that would add nothing to its base (a rider the weapon already has, as high) is never rolled on it.

### Four more off-hands and four more charms (data only; not yet tuned)
- **Off-hands:** the **Kite shield** (defense 2; Hold Fast, Bash), the **Weighted net** (Probe; Exposed enemies take 1 more), the **Smoke pot** (Sidestep ×2), the **Book of marks** (Veil, Attune).
- **Charms:** the **Red thread** (Bleed +1), the **Cinder locket** (Burn +1), the **Watcher's bead** (Exposed enemies take 1 more), the **Moth wing** (Spell hush 1).
- **Where they drop:** the smoke pot, net, red thread and watcher's bead from the Inner Wilds; all eight from the Mid Wilds; the kite shield, book, locket and moth wing most often in the Deep Frontier.

### Five more armour pieces (data only; not yet tuned)
- The **Hide vest** (defense 1; Brace ×2, Sidestep; thorns 1), **Hunter's leathers** (defense 1; Sidestep ×2, Brace, Stab), the **Scale coat** (defense 3; Brace ×2, Hold Fast ×2, and no Sidestep), the **Ashen robe** (defense 1; Brace ×2, Veil, Attune; Focus 1 to start a fight), the **Lantern-bearer's coat** (defense 1; Brace ×3, Sidestep; Guard gives 1 more Glow).
- **Where they drop:** the vest and leathers from the Inner Wilds; the scale coat, robe and coat from the Mid Wilds, most often in the Deep Frontier. Armour is about a quarter of the gear found again (24%, 24%, 22% by tier), as it was before the new weapons.

### Balance review fixes (the lab and bots; no sims run)
- Five read-only reviewers checked the tuning pass (findings in the Everwake project, `claude/combat-balance-review.md`). The measurement mistakes they found are fixed; the game changes they suggest wait for sims.
- **Kindled Bulwark** is back to Ward 3, **Kindled Cinder** to Burn 5 (honed: Burn 5, kindled Burn 8).
- **Lab:** a rate a turn (Skill, Guard) is over the turns played, not End turns; the ring-mail builds (geared, built, upgraded, chained, and their cards and holds kin) have its Guard +1; `--riders` prints each cut with a standard error and calls LOW or HIGH only past 2 of them (`~` inside the noise), adds two elite fights (a vengeful bear, a warded skeleton), combination rows and legendaries in a deep rolled kit, runs 100 seeds by default, and takes `--bot`; `--ab A B` is the committed A/B.
- **Bots:** a Glow pip is worth nothing once the fight is over, nor the top 2 pips (they would only spill over the cap). The expedition policy Guards first when blows are coming, then the Skill, and won't Guard into a Provoked enemy showing an attack unless the blow would kill.
- **`compare.mjs`** flags a win rate that rises more than 5 points (▲), says which way each row moved, leaves out gaps where spam wins under 10%, and checks the Restless holds' health lost.

### Loot that changes what you do
- **Riders.** Ten new prefixes change what the bar does: **Rending** (an Attack past block adds Bleed 3 to an enemy that isn't bleeding), **Searing** (Burn 2), **Prying** (an Attack Exposes an enemy that held block, for 2 turns), **Reaching** (an Attack can't be countered), **Heavy** (3 more on a Staggered enemy), **Bracing** (Guard gives 1 more when you hold no block), **Hallowed** (Guard gives Ward 1), **Trimmed** (Guard gives 1 more Glow), **Bright** (start each fight with 1 more Glow), **Echoing** (a Skill that kills gives 1 Glow back).
- **Links.** Four new suffixes tie the bar to the next card: **the vigil** (after Guard your next card costs 1 less and doesn't count), **the opening** (after Attack your next striking card deals 3 more on its first hit), **embers** (your second card each turn gives 1 Glow if it cost 2 or more), **the reckoning** (after your Skill your next block card gives 5 more). A piece holds one rider and one link at most, a link only with a rider; two pieces with the same rider or link count once.
- **Rarity is what a piece carries**: common nothing, uncommon number affixes only, rare a rider, epic a rider and a link, legendary a hand-made piece. A piece that was rare for two levels of Keen is now uncommon.
- **Five legendaries**: the **Twin-wick charm** (Attack and Guard in one turn, but neither gives Glow; +1 block on block cards and Guard), the **Storm lantern** (an off-hand, defense 2: Guard gives 4 more block and you don't lose Glow when hurt; it gives a Bash and a Brace), the **Gambler's knuckle** (three cards a turn, 1 more energy and 1 more card drawn), the **Knotted cord** (keep two cards, the second doesn't cost a draw; +1 block), the **Emberblade** (a weapon: attack 3, its Attack, "Sear", is a spell of 3 power that armour and counters don't touch; skill Fell for 3 Glow; Slash, Spark ×2, Brand). They are never rolled: the stair-warden always leaves one, and a champion's piece is one 1 time in 5. They can't be tempered, and salvage as well as a piece with six levels.
- **Gear rolls by grade.** Inner Wilds: a rider 1 time in 10. Mid Wilds: a rider 3 in 10, a rider and a link 1 in 10. Deep Frontier: a rider 9 in 20, both 1 in 4. An elite's piece always has a rider, a champion's a rider and a link. Tempering adds only number affixes.
- **Kindled cards**, three rare techniques of the Mid Wilds: **Kindled Rend** (Strike, Bleed 3; kindled, Bleed 4), **Kindled Bulwark** (12 block; kindled, and Ward 3), **Kindled Cinder** (a spell of 3 and Burn 3, loud; kindled, Burn 5; honed, Burn 5 and kindled Burn 8). Played with 1 Glow they spend it and play kindled.
- **Set the Spear** (the spear's Skill) gives 6 block now and 6 next turn (was 4 and 4; honed 8 and 8, was 5 and 6).
- **On the screen.** Each bar button shows its riders and links in a short line ("+Bleed 3", "next −1"), and their full sentences in its label and in its toast when refused. A card that will kindle glows amber and says "−1 Glow"; a card a link would boost glows teal and says "−1 cost", "+3" or "+5 block". A **Kindle** switch stands beside Keep while a Kindled card is in hand, to keep your Glow. Twin-wick: the hint and status line say which of Attack and Guard is left. The Armory and the Pack say a piece's rarity; every rider, link and legendary is said wherever gear is listed. A refused third card says "the turn's cards are played".
- Save format 40 (battle saves 14): older saves are refused. A fight saved in mid-turn keeps the links waiting for a card and the hand cards played.
- **Tuning (before → after, why),** measured with `npm run sim:battles -- --riders` (30 seeds, the reader bot, cut in points of fight cost against the plain piece; bands: rider 2–6, link 3–8, legendary 6–15; Kindled 1–1.6 times its base):
  - Rending Bleed 2 → 3 (+0.5 → +6.0); Prying Expose 1 → 2 turns (−0.6 → +1.7: an Expose for 1 turn lapsed before the next turn); Heavy 2 → 3 (+0.2 → +0.7); Bracing 2 → 1 (+8.1 → +3.3); the opening 2 → 3 (+2.1 → +2.3); the reckoning 3 → 5 (+0.3 → +3.4).
  - The vigil: "free" → "costs 1 less" (+9.9 → +9.2). An A/B with the cut alone (the card still counted) measured 0.0: the value is the card that doesn't count.
  - Twin-wick, Knotted cord: + blockPlus 1, so neither is a step down from the iron ring they replace (twin-wick −1.8 → +7.4, cord −1.4 → +6.9). Storm lantern: defense 1 → 2, Guard +4, a Bash and a Brace, so it is a buckler and more (−10.8 → +8.7). Gambler's knuckle: "draw one fewer" dropped, 1 energy and 1 card added (−16.4 → see the final table): with the energy two cards already use, a third card was worth nothing.
  - Kindled Bulwark Ward 3 → 1 and Kindled Cinder Burn 5 → 4 were tried and **reverted** after the balance review: the ratios behind them (×3.4, ×4.3) had denominators inside the noise, and Burn 4 adds only 1 damage over the base (Burn loses a third a tick), Ward 1 at most 1. They are judged now on kindled-vs-base in `sim:cards`, not on a ratio.
  - Set the Spear 4 + 4 → 6 + 6: the spear's Skill was pressed on 14% of turns, under the 20–60% band; now 27%.
  - Tried and dropped (the main table, 60 seeds, rows out of band against the baseline: 17 untuned): Attack −1 (21 rows), Guard 3 (18, and the spam-to-reader gap shrank), bear health −10% with skeleton +10% (18). Guard stays 4, Attack 0, enemy health unchanged.
- **Still out of band**, as corrected by the balance review (2026-12-08; `claude/combat-balance-review.md` in the project), with the tuner's first explanations struck where they were wrong:
  - The main table: 19 of 47 rows (100 seeds) once a win rate that rises is flagged too: 11 easier, 8 harder or longer. Mean change a row: reader win +2.0 points, health lost −0.22.
  - **The Stair-warden got much easier**, unseen at first because only a falling win rate was flagged: upgraded 51 → 98%, geared 40 → 71%, starter 1 → 16%, built at band 4 71 → 86%. Neither a new nor an upgraded wanderer should beat it. Not yet tuned.
  - Bears are harder, but not "because each Guard provokes": the reader Guards on 0–2% of turns against a plain bear. Its rage penalty (`RAGE_BLOWS`, added to the bots with steps 1–3, not in the baseline bot) makes it pass up Guard and take the blows, and Guard is no help against a bear by design.
  - The enraged, vengeful bear champion (built 42 → 4%) is a rules problem, not a bot limit: every style collapsed (attacker 3%, neutral 12%, defender 2%). Attack and the Skill are answered, Guard provokes, and two cards a turn leave no room for block. Needs a rule change (one of: vengeance doesn't answer the bar Attack; Guard doesn't provoke; `KEPT_APART.from` 2 → 3).
  - The built deck's longer fights come from the two-card limit (it ends 62–70% of turns with energy left), not from Cleave becoming the sword's Skill.
  - Skeletons are easier by design (their parry, then attack, tells you which button to press); warded husks take longer; crows are harder (the free Attack takes the scatter penalty).
  - The Skill rates first reported (14–59%) were divided by End turns, which a won fight's last turn lacks, so short fights read high. The sword is under band in most matchups. Fixed in the lab; not yet rerun.
  - Glow is plentiful by rule, not only through the bot: End turn gives a pip whenever energy is left, which is nearly always, so about 1.8 a turn comes in, and the Skill is limited by the bar. The Glow riders (Trimmed, Bright, Echoing, embers) and the Storm lantern's own rule are worth about 0. Every charm rider is a Glow rider. Leading fix: End-turn Glow only with 2 energy left. Not yet tuned.
  - At 30 seeds a rider's cut is good to about ±2–3 points, the width of a band: Prying (+1.7), Reaching (+1.6), the opening (+2.3), Rending (+6.0) and Searing (+6.8, never tuned) can't be called. The early A/Bs used a different wanderer (plain kit 18.3 against 24.5) and no committed script.
  - A rider takes a number affix's place in a roll, and is often worth less than one (+1 block was worth 8–9 points), so an elite's rare piece can be worse than an uncommon. The legendaries reach their band through the block and Guard added to them, measured against plain pieces, not the deep gear they replace. The Gambler's knuckle has no drawback left. Not yet tuned.

### Glow and weapon skills (the rules and the screen; the bots and the tuning follow)
- **Glow.** Your lantern holds 0 to 5 Glow and starts each fight with 2. Attack gives 1, Guard gives 1, and ending a turn with energy left gives 1. The first blow to reach your health each round takes 1 (a counter's answer too; later blows that round take no more). Bleeding doesn't.
- **Each weapon has a skill**, played from the bar in place of Attack or Guard, for Glow and no energy: the knife's **Double Cut** (strike twice, 2 Glow), the short sword's **Cleave** (strike an enemy at +2 and every other at −1, 2 Glow), the hatchet's **Fell** (strike at +5, 3 Glow), the spear's **Set the Spear** (4 block now and 4 next turn, 2 Glow) and the ash staff's **Ashbolt** (a spell, 6 damage, loud, 2 Glow). A skill isn't one of your two cards, gives no Glow, and a Twin Fang doesn't double it.
- **Decks.** Cleave, the hatchet's heavy blow and Set the Spear are no longer cards in the deck: the short sword gives Slash ×3 and Lunge, the hatchet Hack ×3, the spear Thrust ×3. The hatchet's card "Chop" is renamed "Fell" (Chop is its Attack).
- Save format 39 (battle saves 13): older saves are refused. A fight saved in mid-turn keeps its Glow.
- **The bar has a third button**, your weapon's skill: its name, what it would do to the selected enemy, and the Glow it costs ("2 Glow"), or "needs 3 Glow" when you are short. It is shown and done like Attack and Guard (press or hover to see it on the plates, let go to do it; key S). Bare-handed there is no skill and the bar is two buttons.
- **Glow pips.** Five pips over the bar show your Glow; a tap says the rule. Whatever is shown marks the pips it would give or take. Attack and Guard say "+1 Glow", and End turn says "+1 Glow" while energy is left.
- **A one-time hint** explains Glow the first time you gain some, and the log says each gain and loss.
- **Weapons say what they do in a fight** wherever they are listed (the Pack, a find's choices, the Armory): the name of their Attack, and their skill with its Glow cost.
- On a wide screen the pouch belt now stands at the right end of the bar, so a tall enemy plate no longer runs under it.
- The save format is unchanged by the screen: 39 (battle saves 13).
- Not yet: the bots that use the skill, and the tuning; these are the plan's starting numbers (step 3 of `docs/COMBAT_OVERHAUL.md`).

### One button, two cards (the rules and the screen; the bots and the tuning follow)
- **The bar.** Each turn you may Attack (a plain strike, named by your weapon) or Guard (4 block) once, for nothing. The basic Strike, which cost 1 energy and hit 1 softer, is gone.
- **Two cards a turn** from a hand of four. Ten cards are **Quick** and don't count (Surge, Grit Your Teeth, Read the Beast, Second Wind, Stab, Flick, Momentum, Feint, Catch Your Breath, Foresee); nor do pouch cards or items.
- **Keep a card.** Ending your turn you may keep one unplayed card; you draw one fewer for it. Retain cards still stay besides.
- **Gear.** Each weapon and armour gives 3 of its staple card, not 4, and a deck can be cut to 5. A buckler adds 2 to Guard and ring mail 1.
- **"+1 energy on the first turn" is now "your first card each fight doesn't count"** (hare's foot, the quickening suffix, the Wayfinder, the Wind Vane, high ground, "Ready for it", the flurry mastery).
- **Follow-up** counts the Attack as a strike, so its bonuses are smaller: Press On +2, Echo +3, Killing Rhythm +3 (each 1 more honed).
- Save format 38 (battle saves 12): older saves are refused. A fight saved in mid-turn keeps the bar used and the cards played.
- **On the screen.** The bar holds two buttons: the Attack (wide, red, with what it deals and how that adds up; no energy pip, it is free) and **Guard** (blue, "+4"). Press or hover Guard and the plate under you says what would then still be coming ("12 coming → 8"). Once either is used both read "used", and a tap says so.
- **Two pips** ("Cards") over the bar empty as you play; a tap on them says the rule. A third card is greyed and says "two cards played". Quick cards wear a "Quick" flag, and a card your gear or the ground makes free of the count wears "Uncounted".
- **Keep** stands by End turn. Press it and tap a card to keep it; once your two cards are played it is on by itself, and a tap on any card left in your hand marks it. The card wears "Kept", and End turn reads "End turn · keep Brace". Tap the card again (with Keep on) to let it go.
- **Keys:** G Guard and K Keep join A, 1–9, ← →, E.
- The log names the plain attack by your weapon ("Chop: the wolf takes 5") and the bar's block "Guard"; it no longer says "Strike". Lines that said "each card that strikes it" say "each strike on it" (Exposed, off balance, counters, Thick hide, Scatter, Vengeful), and Provoked and Broken walls name Guard beside block cards, since the bar counts for all of them.
- A first-time hint tells Keep the first time two cards are played; the first-fight hint tells the new turn.
- Not yet: the bots that Guard and keep, and the numbers' tuning; everything here carries the plan's starting numbers (step 2 of `docs/COMBAT_OVERHAUL.md`).

### Honest numbers in a fight
- **An Attack button**, red, above your hand, named by your weapon (Cut, Swing, Chop, Jab, Rap). It says what it will deal to the enemy you have selected and how that adds up ("6 + 3 exposed − 2 armour"), and what it costs.
- **One enemy is selected**: the first, until you tap another (or press ← →). Every number on a card is now what it comes to on that enemy, armour and weaknesses counted, with a skull when it would kill and a chip for a status it gives.
- **Show, then do.** Press, hover or focus a card or a button and the plates show what it would do: an enemy's health "→ 43" with the part it would lose, and under you what would still be coming ("13 coming → 9") and what a counter would send back. Let go on it to do it; slide off and nothing happens. A card can still be dragged onto an enemy. The second tap to pick a target is gone.
- **Keys:** A the Attack button, 1–9 a card, ← → the enemy, E End turn; Enter does what is focused.
- **Nothing is greyed out without a reason.** A card or button you can't use still takes a tap, and says why ("needs 1 energy").
- **Your turn ends when you end it.** It no longer ends by itself when your energy runs out: End turn lights up instead.
- Each enemy's plate always says what it will do, and shows its armour as a chip.
- **A turn that would kill you says so, in full.** "13 coming · it would kill you" at 7 health, not "7 coming", so a block card shows how far it gets you ("13 coming → 8"). The warning also shows when it is a counter's answer to what you are about to play, or your own bleeding, that would end you.
- On a phone held sideways the hand rests lower (a card you press still rises whole), so the plates are clear of it. A plate that grows tall lifts the line of figures rather than sliding under the belt.
- The Attack button's sum takes a second line instead of being cut short. Belt cards are a full tap tall under a finger. A card's spoken label says what it would deal to the selected enemy.
- No rule of battle changed, and saves are as they were (step 1 of `docs/COMBAT_OVERHAUL.md`).

### Quests, in place of "Before you go far"
- A new wanderer has two quests: **Beat a site guard** and **Be home before the Wake breaks**. Each is done once, for good, and banks **+10 insight** at once (a fall later doesn't take it back). They are tracked at the foot of the status panel (top left), out of the map's middle: a box each that ticks gold with a pop when it is done, the reward as a chip, and under each a line of advice ("Tap a site on the skyline to walk there…", "Every step, gather and fight wakes the land."). On a phone held upright it is just the two quests. The tracker stays while an expedition is under way and goes once both are done.
- A quest done is told over the map in gold ("Quest done · +10 insight"), in the readout, and as a chip on the expedition's report.
- The brief card and its Got it button are gone. Save format 37 (`progress.quests`): older saves are refused.

### Backgrounds you press, not buttons beside them
- On the wanderer picker each background is a raised tile pressed whole: no more Choose / Chosen button. The one chosen is lifted, gold through and glowing, with a check in its well; the others stand proud in the dark; a locked one is sunk into the page. They are a radio group, as the swatches are (arrow keys move the choice). The cloak and lantern swatches are domes now, the chosen one lifted on a gold ring.

### Locked backgrounds step back
- When choosing a wanderer (a new world, or the sanctuary's Wanderer tab), a background not yet opened is greyed and set back, with a small lock before its name and a faint Locked button; where it opens ("Opens in the Company's Ledger at 40 insight…") is faded with the rest. One that can be chosen has a gold edge, so the choosable ones stand out.

### The turn in the middle of the screen, a loading bar, and smoother frames
- **The turn, central and gold.** Whenever the turn moves on over the map, it fades in above the wanderer in the heading face: "TURN" between thin gold rules, the number in gold, and under it "+6 turns" once a walk is more than a step. It counts up with each step and fades a second after the last (`hud.showTurnBanner`, `clockText.turnBannerText`). Not under a dialog, not on a load, and it waits while a moment (the goal, a band crossed) has the middle of the screen. Reduced motion: the fade alone. The small "+N turns" cue by the Wake bar is gone (the chip there still shows the turn).
- **A loading screen** on first opening the page: the name, a gold bar with a sheen, and what it is doing ("Reading the old maps…", "Raising the hills…"). Inline in `index.html`, so it is up on the first paint; `src/main.js` moves it on at each stage of starting (`everwakeLoading.to`), it creeps between stages so it never looks stuck, fills and fades once the map's first frame is drawn, and steps aside at once if starting fails.
- **Smoother:** the frame benchmark (`tools/browser/perf.mjs`) shows the game's own work per frame and per step no slower than before the clarity and polish passes, so the cost was in painting. Removed or cheapened: the paper grain blended over every moving card; the large blurred shadows on battle plates, which move every frame (now a small shadow, on their own layer); the drop-shadow in a played card's flash; the playable rim's blur; and a hint that measured the page on every refresh while it was up (a forced layout on each step of a walk; on the map it now sits in the bottom stack and measures nothing).
- `tools/browser/tour.mjs`: `FRAMES=1` times the frames while sweeping the pointer over a battle's hand (headless numbers are noisy: compare runs, not devices).

### The polish pass: one look, and the turns where you look
A five-part review of the interface as a whole (map and HUD, scenes and picks, battle, sanctuary and menus, the visual system) after the clarity pass. No save format change.

- **The turns sit by the Wake.** The turn is a chip beside the way home ("Turn 394"); the panel at the top says only the expedition. After a walk or a deed of 3 turns or more, **"+6 turns"** rises over it, stays a moment and fades (`clockText.turnsCue`, `hud.turnsPassed`); never for a step by hand, a load or a new world; a second replaces the first. Finished walks say turns, not steps.
- **The display face loads.** "Cormorant Garamond" was named but never loaded, so headings fell back to Palatino, Georgia or Times by device. Crimson Text (SIL OFL, `assets/fonts/`, cut to Latin, 4 weights, ~134 KB) is bundled and preloaded.
- **Hints never cover what they're about:** docked in the page under a scene's title or the sanctuary's tabs, under the battle's top bar, or above the Wake bar on the map (they covered titles and the Wake bar).
- **Shared tokens** on `:root`: a gold scale, creams and reds (32 near-duplicate golds, 13 creams and 15 reds folded in), five corner radii (47 values mapped), three elevations and a focus glow, three durations and easings, caps tracking (17 rules), one primary gradient, one disabled opacity. One focus ring for the keyboard; one hover.
- **Battle:** a card's number is a coin like its cost; the name sits on a band of the card's kind and the picture in a bevelled window, on a faint paper grain; playable cards have a gold rim; a played card flashes and holds where it lands, and the discard pile pulses as it takes it; health bars are glossy with a pale trail of what was just lost; **"Your turn" / "The wolf's turn"** ribbons as the turn passes; plates are framed tokens and keep their intent words only for riders; the damage coming at you is a heart, not a map pin; emblems have an inner highlight; Flee is quiet, Use item hides when there is nothing to use, End turn is a plaque; the phone hand keeps its ends on screen; the vignette is lighter.
- **Scenes and picks:** pick tiles align from the top; phone pick cards show name, picture and cost; numbers in a pick's detail are one line per change; marks line up (and sit in the corner on a phone); Take nothing is a quiet button (dashes mean "maybe"); technique titles drop the rarity; the risk line is in the scene's serif.
- **Sanctuary:** rows are cards with their glyph in a well, lit when affordable; buttons you can press are gold-tinted and Learn shows its insight as a chip; Prepare rows share the headline grammar; chosen waystones and backgrounds are a gold rule, not a "Chosen" button; the report leads with its numbers; one chip style; phone tabs are one scrolling row; Set out stays on one line with its expedition under it.
- **HUD and menus:** an "on" toggle (music) is lit, not filled gold; the status panel keeps one width; the readout is plain text ("Welcome back to Everwake · expedition 2 under way", no repeated band); phone actions are a list; map buttons in two groups; the Wake bar keeps one height; the Pack label in the interface face; Graphics is one joined control; gold text selection; the journal names a place's kind before it, not in brackets.
- **Icons:** the elite star, the charge pips, the Wakestorm mark, the weather's cloud and umbrella and the outcome bullet are drawn, not font characters.
- **Not done:** End turn doesn't pulse when nothing is playable (the turn already ends by itself then); music stays on the map rail; the scene arrival keeps its own timings (the script is timed to them); a toned-down red at full health.
- Tests: `tests/clarity.test.js` (the turns cue, the ribbons, the welcome line).

### The clarity pass: what a choice does is shown before it is read
Playtesters clicked through events, couldn't read combat or affixes, and found upgrades wordy. Five reviews (events, combat, upgrades, the first hour, visual hierarchy) agreed: the information players need to decide was hidden in prose or small text, and everything was shown at once. No save format change.

- **Event options show their outcomes as chips** (`ui/eventText.js optionChips`): what you get (green), what it costs (red), the Wake (amber, in words, never a number), a fight (ember), settling (blue). A chip only some outcomes have is a dashed **maybe** chip: a gamble shows what may happen, never how likely. A follow-up scene is only "More to it". Each option also wears its kind in a word (Risky, Fight, Uses, Leave) under its mark. Leaving a site be now says "The land settles" as a chip.
- **A scene met before is folded** to its one-line hint, with "Read it all" to unfold it. An option that leads straight to a find no longer has an outcome screen of its own: what it did heads the pick, as big coloured lines. Every other outcome shows its changes first and big, its words after.
- **Affixes are badges that say what they do** ("Hits back 3", "Grows +1", "Loud ×2", "Re-blocks 5"), gold, with their own glyph; a tap says the affix, what it does and how to fight it. **They are named when they act**: "Enraged +1 attack", "Warded +5 block", "Vengeful: hits back", and Hushed finally shows ("Loud ×2", "Hushed: twice as loud"). Loud cards float "Loud".
- **No surprise elites on the first expedition:** an elite holds back like a wary beast; the fight is the player's choice. The first time each affix is met, a hint says what it does and how to fight it.
- **The fight's terms stay on screen** as pills under the turn (In the dark, Cornered, Ready for it, Cover, High ground); a tap explains each. They were only ever in a hidden message.
- **Cards show what they come to now**, big on their picture's left where a fanned hand still shows it: damage (with attack, Might or Focus), hits, block, Ward (`battle.cardNumbers`). Keywords (Reach, Retain, Exhaust, Ward…) keep their word on the face and move their explanation to a hover note, and to the hint line when a card is picked up.
- **Plates:** an elite's long name wraps instead of being cut off; a narrow plate keeps its intent line (the Bleed rider is no longer lost on phones); statuses wear glyphs, and Exposed, Staggered and Asleep have colours. The elite mark is ★ (◆ was also the charge pip and a bullet).
- **Upgrades lead with what they do:** "+4 → +8 max health", "10% → 20% less Wake on new ground", the name and level small under it, the flavour on hover. Workshop rows lead with what the tool opens up ("Fight in the dark with your full hand…") and show costs as chips with what you have, green or red; crafting costs too.
- **Picks:** a hone shows only what changes ("Block 5 → 8", "Energy 2 → 1", "Spell damage 4 → 6"); a cut what it does to the deck ("Deck 12 → 11 · Brace 2 → 1 copy"); a mastery the places ("Mastered 3 → 4 of 8"), not the card's text again; materials and samples how many you'd have and what they are for; a technique the build it fits ("Technique · Bleed ×2"). Pick intros are one line.
- **Taught as it is met** (`ui/firstTime.js`, `ui/hints.js`, `ui/hintText.js`): one hint, in large type, the first time of the first fight, each affix, the Wake's first rise, bleeding, the first scene, the first technique pick, the camp, the sanctuary, and each sanctuary tab as it opens. Hints never block play and sit over a dialog's picture, not its buttons. What a player has seen is kept in the browser, not the save, so a new world doesn't teach them again. The Menu has **Show everything** and **Teach me again**.
- **Held back until needed:** the sanctuary opens on Report, Insight and Wanderer; the Workshop and Prepare appear once there is something to do in them (or from the third expedition), with a gold dot the first time. Resources show once carried (no row of noughts); the weather line once weather has first taken something away; Wait once an enemy has hunted you (or from the second expedition). The brief is three short lines and no longer mentions the Hound.
- **Type:** about 55 font sizes are now six steps (`--fs-xs` … `--fs-xxl`); chips, plate numbers and statuses are at least `--fs-s`; card text never drops below 11px; disabled buttons are readable (opacity 0.72, was 0.55).
- **Glyphs** (`ui/glyphs.js`): one line-drawn mark per thing counted (damage, block, Bleed, health, insight, the Wake, each affix…), in `currentColor`, with `chipNode`/`chipRow`. Styles for all of the above are in `css/clarity.css`.
- **Browser checks:** `?all=1` shows everything and no hints for the session (the world check uses it); `?teach=1` starts as a newcomer whatever the browser has seen. `check-events.mjs` accepts an option going straight to its pick.
- Tests: `tests/clarity.test.js` (chips over every event, the seen store, hints, badges, terms, keywords, hone diffs, picks, upgrade and Workshop headlines, glyphs, card numbers); updated `enemies`, `elites`, `deck`, `mastery`, `crafting`, `brief`.

### A tap in the fog walks you towards it
- Tapping an unmapped hex no longer only says "Unexplored": it previews a route to the reachable mapped hex nearest it, and a second tap (on the same fog, or on that hex) travels. Routes still cross mapped hexes only, and the hex tapped is never named or targeted, so nothing hidden leaks.
- Nearest means the nearest ring, and on that ring the hex whose centre lies closest to the tap, then the cheapest route, so a far tap heads the way it points rather than along a grid line. There is no limit on how far away the tap can be (a sighted site still looks 12 rings out).
- Already as near as the map goes, it still says "Unexplored". While travelling, a fog tap whose nearest hex is where the walk is going only stops; one in another direction stops and previews the new way.
- `movement.js planTowards` takes `maxReach` and `preferNearest`; `moveIntent.decideTap` uses them for unmapped hexes.
- Tests: `tests/fog.test.js` (second tap travels, a tap 25 hexes off picks the nearest hex by distance, travelling taps), `tests/gathering.test.js`, `tests/sighting.test.js`.

### Music that rises with the Wake
- Two new recorded tracks. The calm pair still take turns in the Quiet; **"The World Stirs"** plays at Stirring, **"The World Stirs More"** at Restless, and "The Wrong Victory" now waits for Surging and Breaking (it came in at Restless). Each change is the same four-second crossfade (`audio/music.js setTense(level)`, `tracks.high` a list).
- Not listened to: the change is in which file plays when, checked by reading only.

### The goal, told once
- A new world tells its wanderer what they are there to do: **"You must defeat the Stair-warden"**. It is a title over the map once who sets out has been chosen, and the readout's line until the first tap (in place of the hint on how to move, which is back after it).
- **Once per world:** when a world is made (the first visit, or Menu → World), not on setting out on a later expedition and not when a saved game is continued (`ui/worldFx.js GOAL`, `GOAL_MOMENT`; main.js `beginNewWorld`).
- On a phone held upright there is no room for the title and the brief ("Before you go far") at once: the brief waits until the title has passed, and the title is a little smaller there so it takes two lines.
- A new world or an imported save takes down a title left over from the world before (`adopt`).
- It is named as the game names it everywhere else.
- Tests: `tests/worldFx.test.js`, `tests/momentCard.test.js`; the browser check starts a new world and checks the title waits behind the wanderer, is then on screen over no control on all four viewports, and that a continued game is not told it.

### The December review: fights worth having, places that differ
A seven-part review of the game (cards, enemies, pacing, sites, world, rewards, feel) against one complaint: battles are a chore after the first couple, and the sites feel identical. Its ten most-voted changes, in the order it ranked them. **Saves from before this do not load** (save format 36): enemies, fights and scenes changed shape.

- **Beasts beneath you keep their distance.** A plain roaming beast that reads "beneath you" notices you and does not hunt: "The wolf sees you and keeps its distance", and travel is not stopped. The fight is yours to start, with a new **Attack** button when one is beside you (`attack` action, `systems/enemies.js shiesFrom`, `attackOptions`). Elites, champions, site guards, the beasts the Wake brought and the Hound are never wary. In the simulation 57% of fights had been a lone enemy reading "beneath you", won 544 times in 545.
- **The Wake brings line-ups, never the same twice running.** Its extra spawns are now written groups (`data/encounters.js`): a pair at Restless (a husk's ward over a wisp's channel, a boar behind a flock), three at Surging, by distance tier. Each expedition walks its table so that five sites in a row meet five different line-ups. Wisps, husks and bears are met this way from the Mid Wilds on. (It replaces "a wolf comes with a second".)
- **The place sets the terms of its fight** (`data/battleModifiers.js`). A scene's `battle.modifiers`, in the data format since W01 and never used, are real: **in the dark** (draw 1 fewer; a Lantern undoes it), **cornered** (no fleeing), **ambushed** (1 less energy on the first turn), **ready for it** (1 more). 22 scene fights are tagged. The fight with a site's **guard** takes its kind of site's terms: a cave is dark, a camp's keeper is caught sleeping for a turn, a chest's watcher ambushes, a shrine is hallowed (Focus 2, quieter spells), ruins give cover (+1 block a card). Told on the place card, on a scene option that is sure to fight, and as the battle starts.
- **One trait per beast** (`data/enemies.js trait`), a chip on its plate: crows **Scatter** (each card after the first that strikes them in a turn deals 2 less), a boar's **Thick hide** (the first card each turn meets 4 more block; spells, Bleed and Burn go round), a bear is **Provoked** (+1 attack for each block card played while it shows an attack), a skeleton is **Brittle** (a single hit of 10 or more does half as much again). Previews and the threat reading count them.
- **Lone beasts are shorter fights.** Wolf 46 → 32 health, adder 52 → 30, crows 46 → 30, boar 66 → 48; a wolf's second bite is a lunge, 1 harder. In the battle lab a starter's fight with a lone wolf goes from 3.4 turns to 3.0, an adder from 4.0 to 2.0, crows from 4.0 to 3.0; a boar stays at 4.5 (its hide). These are type numbers, so a wolf, adder, crow or boar holding a site is lighter too (still ×1.3).
- **The mark of what a place holds.** A way further in, and the place card of a site whose kind is familiar, says the best it can pay and whether some way through it comes to a fight: "Holds a relic · a fight" (`systems/events.js prizeOf`, `ui/poiText.js prizeText`).
- **Fights pay different things.** A lone plain beast pays supplies (a pick from the satchel pool), and every third such win a technique; a pack, a guard, an elite or a fight a scene started always pays a technique. A beast's readout says which before the fight.
- **The trade.** A technique taken after a plain fight is followed by one more pick: a gear card of your choice to put out of the deck for it, or keep them all. An elite's or a guard's technique adds on top.
- **No room twice, and the last room is a heart.** Rooms entered are not offered again in the same expedition while others fit (66 repeats in 593 scenes before), and the last room of a ruin or a cave is drawn from six new scenes that are never a first scene: the strongroom, the drill yard, the cistern; the still pool, the hoard, the painted gallery.
- **Rarer techniques for pushing on.** A technique pick reads as one distance tier further out at Restless and two at Surging, and from Restless the one not yet known may be of the next tier (never a legendary short of the Deep Frontier). After three picks running with nothing rare in them, the next holds a rare.

**Measured** (`npm run sim`, 10 seeds × 4 expeditions, bots that do not know the traits and never press Attack): cautious 214 → 159 battles, defeats 13% → 18%; greedy 428 → 429 battles, defeats 40% → 53%. Packs are where the danger is, as before; the far-country trios were lightened once for it and the boar's charge left as it was. **It needs playing and tuning**: the line-ups, the trait numbers and how many beasts read "beneath you" were set by reading and by these runs.

**Not done from the review's wording:** wisps and bears still do not roam in the generated world (that would change every world's layout), and "collapsing: four turns" is not one of the terms (it needs a new end to a battle).

Tests: `tests/spoils.test.js` (new), and additions to `enemies`, `bands`, `battle`, `guards`, `sites`, `battleScene`. The save fuzz loads every save made in play.

### Holding a waystone is fair again
- **Fewer waves late on:** a hold had one wave in the Quiet and one more for each band (Breaking: 5), and the enemies pile up over its six turns, so past Restless a hold was all but lost: about 1 in 4 won at Surging and almost none at Breaking with the inner build. Now it is 1 wave in the Quiet and Stirring, 2 at Restless and Surging and 3 at Breaking (`HOLD.wavesByBand`, `data/expeditionTuning.js`).
- **Measured** with a new hold lab (`npm run sim:holds`: the reader bot, each tier's build from the battle lab, at full health and at 70%): at Restless and Surging holds are won 99–100% of the time for about a fifth to a quarter of your health (Surging was won 20–75% of the time, Restless cost about half), and at Breaking 80–100% for about half to two-thirds of it (was 0–30%).
- **The sim's bots** now take a waystone home up to Surging (two waves at most), not only below it (`tools/sim/policy.mjs HOLD_BELOW`).

### Browser tools: one way to open a saved game
- Five tools (`check-world`, `check-events`, `perf`, `tour`, `battle-shot`) each had their own copy of "clear storage, write the save, open the page, press Continue", with different waits. They now call `session.openSave(key, save, { url })` in `tools/browser/cdp.mjs`, which waits for the start screen instead of assuming it, and the session also offers `until` and `click`. No fixed 1.2 s wait is left in `check-events`.
- **`npm run check:events` was failing on the last commit** (2 of its checks, on both viewports it plays a ruin on): after turning back from the way further into a ruin, the readout said "You take nothing" and the check still expected the option's label. Turning back now reads "You turn back for the open air" (`ui/eventText.js`), and the check expects that.
- The walk was profiled again after the terrain work: nothing stands out (the largest single function is about 6 ms of a 93 ms step), so no further change was made there.

### The way home in one press
- The Wake bar's **Home line is a button** away from the sanctuary: pressing it plans the walk home exactly as a tap on the sanctuary would (the route drawn, its Wake told), and a second press, or a tap on the route, walks it. On a map this size the sanctuary is seldom on screen. It is plain text again on sanctuary ground and where there is no known route (`ui/wakeBar.js` `walk`, main.js).
- The browser check presses it twice from out past the ward: the first plans ("Route to Sanctuary · 8 steps · some Wake"), the second walks.

### Today's world
- **Menu → World → Today's** fills in the day's seed (`day-2026-12-03`): the same map for everyone who starts it that day, counted in UTC so it turns over at one moment everywhere (`world/seed.js dailySeed`, `isDailySeed`). The Menu says when the current world is today's, or an earlier day's. A seed is still just text: nothing about saves changes.
- The seed and its buttons wrap on a narrow screen.
- Tests: `tests/world.test.js`.

### Phones: larger figures in a fight, a tidy clock, a report that scrolls whole
- **Fights:** on a narrow screen the line-up is fitted across the people standing in it, not the spare ground at each end (`render/battleArt.js lineupTiltView`, `LINEUP_END_ROOM`): figures, rings and plates are about a quarter larger against three foes on a 390 px phone and more against one. Wide screens were limited by height and are unchanged.
- **The HUD's clock** no longer wraps with a stray dot beside Camp and Wait: on a phone, either way up, "Expedition 1" has "Turn 114" under it (`ui/hud.js showClock`; the text read out is the same).
- **The sanctuary report's summary** (several lines on a phone) is the head of the Report tab and scrolls with it, so the other tabs get the room. On a phone on its side it had been hidden; it is shown there now.

### A journal that says what is left, and no more q and r
- **Still to search:** the Journal opens on the places known and not yet done with (something left to take, or a waystone not attuned), nearest first, each with the way to it from where you stand ("Mountain cleft (cave) · 19 hexes to the south · guarded"). The nearest five are listed and the rest counted. Tapping one looks at it, as tapping an entry does (`ui/journalAgenda.js`, `ui/journalPanel.js`).
- **No coordinates in what a player reads:** journal lines ("Sighted Mountain cleft (cave)"), the readout's place names ("Stepped to Shallow water"), a hex looked at and unexplored ground no longer carry "q −80, r 79". The Menu’s "Hex coordinates" setting puts them back (`placeLabel`, `describeSelection` and `describeUnexplored` take `{ coords }`).
- The Journal's list of what happened takes the height the rest leaves it, so the dialog itself never scrolls.
- Tests: `tests/journalAgenda.test.js`; the pinned lines in `tests/text.test.js`, `fog`, `sighting`, `waystones` and `guardian` updated.

### A map with bearings
The Map dialog showed the explored patch with no sense of where it lay, and said "you are at q −75, r 60".
- **In words:** "2% of the land mapped · You are 23 hexes south-east of the sanctuary, in the Inner Wilds · The pass is 159 hexes to the north-east" (`ui/bearings.js mapSummary`, `bearingOf`, `whereFrom`, `wayTo`: eight compass points, north up the screen).
- **Landmarks:** the sanctuary, the pass and every attuned waystone are named on the map when they are in the picture, and pointed to from its edge with their distance when they are not ("The pass · 159" with an arrow) (`bearings.landmarkMarks`, `render/mapMarks.js`).
- The map takes the height its words leave it, so the dialog no longer scrolls on a phone.
- Tests: `tests/bearings.test.js` (bearings, the summary, marks at the edge, labels kept in the picture and off each other).

### A title for the moments that matter
The big beats of an expedition were one more line in the readout. Each now has a title over the map for about three seconds.
- **Which:** a tier of the wilds entered ("You cross into · The Mid Wilds"; in gold with "Farther than you have ever been" the first time any expedition reaches it), the Wake crossing into Restless, Surging or Breaking, a Wakestorm warned and breaking, the Hound coming and the Hound dead, the pass opened, a waystone attuned, and setting out ("Expedition 3"). When a turn holds several, the weightiest is shown (`ui/worldFx.js momentOf`, `MOMENT_ORDER`).
- **How:** words on the land with a soft dark behind them and no box, clear of the HUD and of the wanderer: under the HUD's box on a tall window or a phone held upright, beside it on a short window or a phone on its side (`ui/momentCard.js`, `#moment`). It takes no taps and stops nothing. A moment that comes during a fight or a scene waits until the map is back in view. It is hidden from screen readers: the readout already says the same thing and is the live region. With reduced motion it is there, then gone.
- Tests: `tests/worldFx.test.js`, `tests/momentCard.test.js`; the browser check crosses into Restless and checks the title is on screen, covers no control, takes no taps and passes, and that setting out shows "Expedition 2".

### The map has sounds
Only fights had sound effects. Out on the map every turn is now heard, quietly, on the music's switch and volume.
- **Footsteps** by the ground stepped onto (soft, hard on hills, rock and mountains, wet in water), on alternate feet. **Things done:** a gather, a site sighted, a site opened, a choice made in a scene, a reward taken, a relic, something kept for good, a camp made, a stone thrown at an anomaly, healing. **News:** an enemy noticing you, the Wake crossing a band (a toll, lower the further it has gone), a new tier, the Hound's howl, the pass, setting out and coming home, a fall on the road.
- `ui/worldFx.js worldSounds(action, events, ctx)` (pure) turns a turn's events into at most one of each sound; `audio/sfx.js` has the 19 new voices (notes in D, like the score). In a fight only the news about the expedition is left to it, half a second after the blow.
- **Levels:** `npm run sounds` renders every effect off line in headless Chrome and prints its peak, loudness and length. Footsteps peak near −32 dB, about 20 dB under a strike (−10.5); the band toll is the loudest new sound at −17 dB, just under a lost fight. **They have been measured, not listened to.**
- Tests: `tests/worldFx.test.js`; `tests/battleFx.test.js` already plays every name through a stand-in audio context.

### Faster map: terrain kept between repaints
A repaint refilled every terrain mesh and rebuilt the water's geometry, so a drag or a walked step paid for the whole land each frame.
- **Terrain is filled a little past the screen and kept** (`render/glTerrain.js terrain(frame)`): a repaint whose hexes are all inside what is already filled, with the same fog (`mapMemory.revision`), weather and level of detail, only moves the camera and the figures. main.js offers the wider area as `frame.wider()`; `terrainPadding(size)` is 2–6 hexes by zoom.
- **The water is one indexed mesh filled in place** (`waterSurfaceArrays(waters, isLand, into)`): 19 points and 24 triangles a hex, each shared point worked out once, into buffers that are kept and grown, not rebuilt.
- `world.js` keys its site and anomaly lookups by number, not by a string built per hex.
- Headless Chrome on this machine, script ms a frame, before → after: dragging at the default zoom 6.3 → 2.8, at minimum zoom 15.6 → 3.7, at maximum 3.0 → 1.1. A walked step 285 → 85 ms (steps are 220 ms apart, so a walk had been using all of the main thread). Start-up is unchanged at about 0.7 s. The picture is the same.
- Tests: `tests/waterSurface.test.js` (the indexed layout, seams, filling in place, the padding).

### Measuring: the benchmark fixed, a picture tour
- **`npm run perf` measured nothing** since a new world began on the wanderer picker: its drags landed on that dialog and it reported 0.05 ms a frame. It now loads a prepared, widely explored game and prints start-up, drags at three zooms and a walked route; `--profile` lists the hot functions for the drag and the walk.
- **`npm run tour -- <folder>`** (`tools/browser/tour.mjs`): the greedy sim bot plays a few expeditions on a seed through the real pipeline and saves at each kind of moment it meets (a scene, each kind of pick, a fight, a pack fight, the map at Restless and Breaking, the sanctuary early and late); each save is then opened in headless Chrome and photographed, with the Map, Journal, Pack and Menu and every sanctuary tab. About 4 minutes for two viewports; `VIEWPORT` and `ONLY` narrow it.

### Technique and mastery choices readable on an unfolded phone
- **Blank technique tiles:** on a touch screen on its side, 501–760 px tall and at least 621 px wide (an unfolded phone), one rule hid the cards and a later one hid the words, so a technique tile showed only its number. It shows its name, cost and text again (`css/main.css`).
- **Mastery:** the introduction was long enough to push the techniques off a phone's screen. It is two sentences now, and a technique to master is shown as its card alone where there is room (a rank-up keeps its words; rank III also says what the card does).
- **Fit:** cards never grow wider than their tile, the picture over a pick is shorter on a narrow screen, and the gap it left on a screen on its side is gone.
- Checked in headless Chrome at 14 sizes from 360 × 780 to 960 × 340; not on a real foldable.

### Ordinary fights last longer and cost something
Ordinary fights lasted 1–3 turns and cost next to nothing; guards and champions were walls.
- **Roaming enemies** have about twice the health and a point less attack on most (health/attack: wolf 22/8 → 46/7, boar 40/11 → 66/10, skeleton 24/9 → 46/8, adder 16/6 → 52/5, crows 18/5 → 46/5, bear 52/12 → 68/12, wisp 40/17 → 56/16, husk 36/8 → 56/8). The Mid Wilds add +8 health and +1 damage (was +10 and +2), since three-foe packs there were otherwise out of reach; the Deep Frontier is unchanged, and so are the Hound and the Stair-warden.
- **The wisp shields itself:** each of its two channels takes up 8 block until its next turn, so it can't be burst before its blast (a waiting step may now carry `block`; the plate says "+8 block").
- **Exposed and off balance count once a card**, on its first hit, not on every hit: a card that strikes five times no longer gains the bonus five times. **Might** still counts on every hit: it is your own strength, added to your attack before armor as the weapon's is, and armor is taken from every hit too.
- **A smaller step to guards and champions:** a guard has 1.3× its kind's health and +3 attack (was 1.75× and +4), an elite 1.4× (was 1.5×), a champion 1.6× (was 1.8×). Rallying is for creatures under 56 health (was 30), so wolves, skeletons, adders and crows still rally.
- **No enraged, vengeful champion before the Deep Frontier** (`data/elites.js KEPT_APART`): the pair rolls the next affix instead. No deck the lab has beat it in the Mid Wilds.
- **Saves from before won't load** (save format 35).
- Battle lab (`npm run sim:battles`, 200 seeds, before → after): a starter deck against the five inner kinds lasts 1.0–3.0 → 3.6–5.5 turns for the reader bot, and costs it 0.0–2.4 → 0.8–3.7 health (mean 0.8 → 1.9); the spam bot loses 0.0–11.9 → 5.0–9.7 (adder 0 → 9.7, crows 1.6 → 7.5). The neutral style bot (100 seeds) loses 0.0–2.6 → 2.1–8.2 (mean 1.1 → 4.8). Wisp (geared): 2.5 → 3.8 turns, spam loses 0.5 → 10.5. Packs: seasoned wolf+wolf 3.4 → 5.9 turns, boar+crows reader 100% → 97% (15.3 lost); geared wolf+wolf+boar in the Mid Wilds reader 99% → 93%. Guards: starter vs skeleton guard spam 1% → 0%, reader 7.8 → 4.7 lost; geared vs skeleton guard (mid) spam 21% → 84%, bear guard (mid) 5% → 52%, built vs bear guard (deep) 5% → 26%. The Stair-warden rows are unchanged.
- Sim (4 seeds × 4 expeditions, before → after): battles cautious 96 → 78, greedy 142 → 188, rusher 99 → 153; healing items used cautious 44 → 47, greedy 96 → 137, rusher 148 → 230; defeats cautious 0% → 0%, greedy 44% → 38%, rusher 88% → 81% (4 seeds: noise either way).
- Tests: `tests/battle.test.js` (once a card; the wisp's veil), `tests/elites.test.js` (kept apart).

### Reach the pass: waystones attune on a touch, Wayfarer, and the road to the pass on the report
- **Waystones attune on first touch:** using a waystone not yet attuned attunes it for good: a line of text ("Old waystone hums under your hand and is attuned · later expeditions can set out from it"), no fight, no Wake, and the expedition goes on. The hold is now the way home from an attuned stone: using one starts the hold as before. The button reads "Attune waystone", then "Hold waystone", and the place card says what each does (`src/systems/waystones.js touchWaystone`, `src/ui/poiText.js`). Before, attuning took winning a hold, and a hold won ends the expedition, so a run could buy at most one forward base, with itself.
- **Wayfarer** (a new insight upgrade, 40 / 80): each level takes 10% off the Wake of a step onto ground never walked (walked ground is unchanged; it stacks with the Ward Charm, rounded per step) (`src/data/upgrades.js`, `src/systems/wake.js stepWake`).
- **Towards the pass:** the tally keeps how near the expedition came to the pass (`passNearest`). The report has a tile for it ("N hexes from the pass"), noting the nearest any expedition has come when an earlier one came nearer, and marking it a new best when this one came nearest. The tier thresholds are unchanged.
- **Fix:** a fall on the turn a site's scene opened (the Wakestorm striking as it opened) left the scene open into the next expedition, and if the land had turned the site over, that save would not load. Found by `npm run fuzz` (sim-5, rusher). An expedition's end now closes any open scene.
- **Saves:** format 34 (the tally's and every report's `passNearest` is checked). Older saves are refused.
- **The sim:** the bots touch waystones they pass to attune them, as they would any site (attuned ones and the pass are still skipped). Heading home by a waystone not yet attuned, they touch it first and then hold it. They buy Wayfarer with the other upgrades. The table has a `to pass` column (median nearest to the pass).
- Sim (8 seeds × 8 expeditions, before → after): set-outs from a waystone: cautious 16 → 36, greedy 0 → 41, rusher 3 → 9 (of 64 each). But the reach did not grow: median farthest is cautious 40 → 40, greedy 56.5 → 57, rusher 95 → 92; Deep Frontier reached 5% → 2%, 20% → 19%, 61% → 59%; median nearest to the pass 127.5, 118.5, 104 hexes. Defeats: cautious 3% → 2%, greedy 23% → 27%, rusher 61% → 75% (rusher sets out from deep stones at Wake 10 more often; 8 seeds is noisy). Wayfarer was bought by every run by the end (level 1 or 2). Setting out further forward is now common, yet the bots still explore by the cheapest frontier, so most of their extra start is spent going sideways rather than on to the pass: the bots' routing, not the cost of the road, looks like the main limit now.

### A fall costs half the insight
- **A defeat banks half:** a defeat banked all the insight the expedition earned, so falling cost little. Now it banks half, rounded down, and the rest lies with your remains (`src/systems/expedition.js finishExpedition`, `fallenShare`). Take the remains back on a later expedition and that insight comes back too. It is banked, and counted in the Company's Ledger, when that expedition ends, and it is never halved again (`src/systems/leads.js`, `tally.recovered`). Newer remains replace older ones, and the insight they held is lost with the old pack. A fall inside the ward leaves no remains (as before), so that half is lost. Remains with an empty pack are still left when they hold insight.
- **The ledger counts what was banked:** each report's `insight` adds `banked`, `left`, `lost` and `recovered`. The balance and the ledger take `banked` (`src/systems/ledger.js`).
- **Words:** the fallen report says "Half your insight lies with your remains (19); reach them and it comes home." (or "… is lost with your pack" after a fall in the ward). The insight tile now shows the insight banked, with a note on what was left behind. The insight line reads "+18 insight (half of 37 earned, 19 with your remains)". Taking the remains back says "19 insight comes back to you, banked when this expedition ends", and the journal and the sanctuary's Open leads line name the insight (`src/ui/expeditionText.js`, `src/ui/leadText.js`).
- **Saves:** format 33 adds `remains.insight`, the report's `insight.banked` and `tally.recovered`. The save checks refuse any of them that is malformed.
- **Sim:** the insight column is now the insight banked, and a new line gives the insight earned, banked, left, lost and taken back (means).
- Sim (8 seeds × 8 expeditions, before → after). Cautious: insight banked 53.6 → 55.4 an expedition (means), Ledger by the 8th expedition 432.5 → 447.5 (median), defeats 3% → 2%. Greedy: 80.1 → 70.4, Ledger 677.5 → 557.5, defeats 23% → 31%. Rusher: 74.2 → 99.2, Ledger 518 → 810.5, defeats 61% → 38%.
- **Reading the sim numbers:** the bots don't weigh insight, and the first expedition plays out the same before and after. The runs only part from the second expedition on (different ledger steps and upgrade timing), so the after numbers move mostly by chance. A better guide is to replay the before records under the new rule: cautious 53.6 → 53.6, greedy 80.1 → 80.0 and rusher 74.2 → 70.8 an expedition; rusher's Ledger by the 8th expedition goes 518 → 506. The cost is small for the bots because they go back for their remains first thing and recover them after 31 of 36 defeats. For them the halving mostly defers insight rather than losing it.
- Tests: `tests/leads.test.js` (half banked, the rest left, taken back and banked whole, older remains' insight lost, a fall in the ward, insight-only remains, save checks), with `tests/ledger.test.js` and `tests/presentation.test.js` updated.

### Saves are checked as they are made
- **A save that would not load is never written:** `writeSave` restores each save (on the game's own world, so nothing is regenerated) before storing it. One that would be refused is not written, the last good save stays, and the error panel shows "Save refused" with the reason, since it is a bug in the game rather than a storage problem (`src/systems/saveSlot.js`, `src/main.js autosave`).
- **The save fuzzer is a standing check:** `tools/sim/fuzz.mjs` plays the sim bots through the real turn pipeline and restores every turn's save. It fails on a refused save, a round trip that differs, a restored game that plays on differently, or a stuck battle or scene. `tests/saveFuzz.test.js` runs a short pass in `npm test` (about 5 s; its runs catch both bugs fixed below), and `npm run fuzz` runs a longer one (6 seeds × every strategy × 4 expeditions: 28,975 saves, no failures).
- **CI:** `.github/workflows/test.yml` runs `npm test` on Node 20 for every pull request and push to main.

### Two saves that would not load
Found by a save/restore fuzzer that ran the sim bots through the real turn pipeline (seeds sim-1 and sim-5). In both cases autosave wrote a state that `restoreGame` refuses, so the next reload landed on the recovery screen.
- **A fight on the turn a scene opens:** an enemy beside the player could engage on the same turn as an `interact` that opened a scene, leaving a battle under a scene waiting for a choice (refused by `sceneProblem`). Winning that fight also skipped the spoils, so the technique pick was lost without a word. Enemies now hold off on the turn a scene opens and act on the next one (`src/systems/enemies.js createEnemyReaction`).
- **A follow-up inside a delve:** a room that chains to a follow-up (the sealed door into the vault) left the delve's last room naming the door, so the save check refused the vault as "not a room of its site". The check now accepts a follow-up the last room chains to (`src/systems/sites.js chainsFrom`).
- Tests: two regression tests in `tests/sites.test.js`.

### The sim plays a little more like a player
- **Waystones are left alone:** the explorer opened every waystone it passed, and a hold won ends the expedition, so 40 of 144 expeditions (8 seeds × 6, every strategy) ended without the bot ever choosing to turn home. It now skips waystones and the pass, both in reach and when picking where to go (neither is ever spent, so they pulled it forever) (`tools/sim/policy.mjs skippedSite`).
- **Only enemies in sight are avoided:** the bots routed around every enemy on a known hex. The game routes around those in sight only (`src/main.js enemyInfo`), so the bots now do the same (`seenEnemyAt`).
- Sim (8 seeds × 6 expeditions, before → after): cautious turns 178.5 → 205, defeats 4% → 2%; greedy peak Wake 79 → 100, Breaking 38% → 65%, turns 329 → 530.5, mapped 520.5 → 743, defeats 17% → 21%; rusher turns 385.5 → 451, Deep reached 48% → 52%, defeats 46% → 48%. Every return is now one the bot chose (Wake, harm or health).
- **A waystone as the way home:** heading home, a bot leaves by a known waystone nearer than the sanctuary (its hold fought, which attunes it) when it is in good health (`holdHealth`) and would reach it below Surging (three waves at most) (`exitPlan`). Holds reached at Wake ~100 were lost a third to half of the time, so they are not taken then.
- **Setting out from a waystone:** each expedition sets out from the attuned waystone farthest from the sanctuary (`setOutFrom`).
- **Remains:** the bots go back for the pack and relics left where they last fell, first thing, when they can reach them, and take them back (`recoverRemains`).
- **Leave it be:** at a site's first choice a bot leaves it be (the Wake settles) when its Wake is within `leaveAt` of turning home, or under half health with nothing safe to take, unless the site holds something the Workshop wants (`sceneChoice` with a `strategy`).
- **The report:** where expeditions set out from and how they came home, waystone holds (outcome, health and Wake at their start), sites left be, and remains recovered.
- Sim (8 seeds × 6 expeditions, after the above): cautious turns 205 → 245.5, sites 5 → 6, defeats 2% → 8%; 12 of its expeditions set out from an inner waystone and 9 came home by one (holds won 9 of 9, at Wake 60); 43 sites left be. Greedy and rusher turn home too late to reach a waystone below Surging, so they never use one: a waystone is only an exit for a careful player as tuned. Remains recovered after 3 of 3 (cautious), 11 of 11 (greedy) and 19 of 22 (rusher) defeats. Greedy defeats 21% → 25%, rusher 48% → 52% (8 seeds: a few points either way is noise).

### Mastery ranks and disciplines
- **Ranks:** beating a guard can now rank up a technique you have mastered, beside the techniques to master: **II** starts it honed on every expedition, **III** (second nature) frees its place among the eight and counts twice towards its disciplines. A technique that can't be honed goes from I to III. Honing a mastered technique on the road still takes it to II. A guard is worth fighting after all eight places are full.
- **Disciplines:** three points in a style (each mastered technique counts once towards each of its build tags, rank III twice) hold its discipline, and every battle starts with its edge: Bleed +1 (bleed), thorns 2 (burn), Exposed +1 (expose), block +1 (guard), +1 energy on the first turn (flurry, follow-up), +2 Focus (spells), 3 Ward (control).
- The sanctuary's Mastered list shows each technique's rank, the places taken and the disciplines; the mastery pick tags a rank-up "Rank up".
- Sim (8 seeds × 6 expeditions, the bots ranking up once four are mastered): by the end of a run most mastered techniques are rank II or III (greedy: 30 of 38 at III), the deck stays thinner (2.2–2.9 mastered at setting out, was 2.6–4.1), defeats are about as before; a discipline is held in few runs (guard most often), since the bots don't choose by style.
- Tests: `tests/masteryRank.test.js`.

### What lasts: kept for good, and the Company's Ledger
- **Kept for good:** the report opens on what the expedition kept for good, as gold chips (techniques learned and mastered, waystones attuned, marks, inscriptions, leads, lore, relics' catches, anomalies studied, blueprints, a tier entered for the first time ever, the pass opened). In the field the line that tells of one shows in gold.
- **The Company's Ledger:** lifetime insight, never spent (counted from the history, so old saves keep theirs). A bar to the next of 12 steps (40 to 1270), each opening something for good: Soldier, Wayfinder and Warden-taught (now held back; Hardy and Hunter stay open), the Bandage, Whirlwind, Fire Flask and Thunderstone blueprints, six relics two at a time (Twin Fang, Coal Heart; Red Thread, Crow Feather; Glass Moth, Standing Stone), and stores every expedition sets out with (an extra day's rations, an extra healing potion). The wanderer picker shows a held background as Locked, with the step that opens it.
- Sim (8 seeds × 6 expeditions): the median run passes its first step on the 1st expedition and 3.5–6 by the 6th (cautious 3.5, greedy 5, rusher 6); an expedition passes none 21–46% of the time; it keeps 1–4 things for good (mastery most often, then anomalies, relics, tiers and waystones).
- Tests: `tests/ledger.test.js`.

### The simulation, brought up to date
- **Charged cards:** "charges used per battle 0" was a median over every fight, most with no charged card in hand. The bots did spend charges, but only about one fight in five with a pouch, keeping them for a last kill or a crowd. They now spend them in hard fights (`tools/sim/policy.mjs hardFight`: guards, elites, champions, the Hound, guardians, three foes or more, a strong pack, or at half health), Might, Ward and sleep included: a charge is spent in about a third of fights with a pouch.
- **The Workshop:** the bots research every project level they can between expeditions (before crafting), study relics and the samples no project wants, gather materials for the next project, and take anomaly samples at the fields' hearts when a project needs one.
- **The report:** a `research` column, a `charges:` line (spent, brought home, lost to a defeat) in place of the median, and lines for what was researched (and by which expedition) and studied.
- Tests: `tests/simBots.test.js`.

### Less road, more choices
- **A fifth more sites** (`world/poiPlacement.js`: `CELL_CHANCE` 0.7 → 0.85, `SAME_TYPE_SPACING` 9 → 8; POI layout 7, enemy layout 6 as the guards follow). Over six sim worlds, 171 → 205 sites and 22 → 27 in the Inner Wilds; the mean gap to the nearest site is 7.3 → 6.7 hexes. **Saves from before won't load** (a different world generator): start a new world.
- **A third fewer travel events:** 8 in 100 per check in the Quiet, 16 at Wake 50, 24 at Wake 100 (was 12, 22, 32). Sightings of the new sites make up some of the stops.
- **Walks glide:** on a walk the figure glides level from hex to hex with no footstep hop, at a slower and steadier pace (280 ms a hex on open ground, 40 more per point of move cost up to 400; was 220 + 60), and the camera trails it a little more softly (follow 260 → 380 ms). A single step by hand keeps a smaller hop (0.1 → 0.06 of a hex).
- Sim (8 seeds × 3 expeditions): more sites an expedition (cautious 4 → 5, greedy 5 → 7.5, rusher 4 → 5) without more turns (greedy 316 → 283).
- `check-world.mjs` uses the nearest ruins however far (the `everwake` seed's first ruins are now 32 hexes out).

### The Wake can be settled
- **Slaying the beasts the Wake brought** (transient enemies: its spawns after a site, those a scene brings; never the Hound) settles it by `WAKE.slainSettle` (4) each, the fight's own Wake counted first: a fight that slays one lowers the Wake on the whole (`systems/battleFlow.js endBattle`, source `slain`).
- **Leaving a site be:** at a site's first choice, the event's own way of walking away (or, where it has none, a new last option, "Leave it be") forgoes the site and settles the Wake by `WAKE.leaveSettle` (6), more than opening it cost. It ends the site: no way on into deeper rooms. The option says "The land settles" (`systems/sites.js eventFor`, `LEAVE_OPTION`, effect `settle`, source `leave`). Not on a travel event, a lead, a pass or a later room.
- **The floor:** neither takes the Wake below `WAKE.settleFloor` (two thirds) of the expedition's peak (`systems/wake.js settleWake`, `wakeFloor`). Events, the Wakestorm and the Hound lower it as before, with no floor.
- Sim (8 seeds × 3 expeditions): expeditions run longer and further (greedy 231 → 316 turns; rusher reaching the Deep 17% → 42%), with fewer defeats for the rusher (79% → 58%).
- Tests: `tests/wake.test.js`.

### Smoother on phones (Firefox especially)
- **Steady animation pacing:** the map's water, wind and weather (30 a second), the scene banner (20) and the battle scene's water were paced with `now - last >= 1000 / fps`. Display frames don't land exactly on that interval (Firefox rounds frame times to the millisecond: 33 ms against 33.3), so frames were dropped unevenly, 30 a second becoming a jerky 20–30. `core/frameGate.js` lets a frame come a little early and times the next from when this one was due, so the beat is even on 60 and 120 Hz screens.
- **Fewer pixels where they don't show:** the weather canvas (rain, mist, cloud, redrawn 30 times a second over the whole screen) is drawn at up to 1.5 device pixels per CSS pixel (was 3), and on touch screens the WebGL terrain at up to 1.5 (was 2).
- `check-world.mjs` waits for the sanctuary screen's entrance before tapping its Workshop tab (a faster frame made the tap land mid-animation).
- Tests: `tests/frameGate.test.js`.

### The wanderer's portrait is its model
- **The picker's portrait** (new-world dialog and the sanctuary's Wanderer tab) is now rendered from the same 3D model as on the map: hood, pack, staff and lit lantern, in the chosen cloak and lantern, turned three-quarters to the viewer (`render/wandererPortrait.js`, one small shared WebGL renderer). Where WebGL can't be had it falls back to the 2D figure as before.

### Later scenes, and a run worth showing off
- **Scenes that wait for later expeditions:** an event may name a `minExpedition` (2 at the earliest), and is drawn only from that expedition on (`systems/events.js eventCandidates`, given the expedition by sites and travel). Seven to start (`data/events/later.js`), built on a wanderer who keeps coming back: from the 2nd, *Your own cold fire* (travel) and *Another lantern* (a rival wanderer, ruins or camp); from the 3rd, *The risen watch* (ruins: three of the dead on the walls), *Something follows you* (travel, a bear that has learned your way out) and *The shrine that rose* (unique); from the 4th, *The waking stone* (unique, a cave: a relic for a great deal of Wake, or calm the land) and *The lost caravan* (camp). A site keeps the event drawn when it was sighted, so they turn up at sites found from then on. Two have room pictures (`ui/iconArt.js`).
- **Highlights on return:** the report opens on the run's **heaviest blow** (and the card that struck it) and the **toughest foe felled** (the guardian above a champion, an elite, a site's guard, then by health). The tally keeps them (`bestHit`, `felled`; `enemyDefeated` now says the foe's affixes, and whether it was a guard or the guardian).
- **New bests:** a tile that beats every expedition before it (hexes from home, places explored, hexes mapped, fights won, insight), and a heavier blow than ever, wears a gold edge and a *New best* badge (`ui/expeditionText.js reportBests`, `reportHighlights`). None on the first expedition.
- Tests: `tests/highlights.test.js`; `tests/events.test.js` checks every later scene waits for its expedition.

### Polish: the hand, the picker, the cave
- **Every card's name shows in a full hand** on a wide screen: the cards are sized so five fit with two-thirds of each showing (`ui/battleHand.js`, not below 150 px), and the energy orb is 112–160 px (was 0.95 of a card, over 200 px), which gives the hand the room.
- **The wanderer picker** rules Set out off from the list, and the list fades at its foot, so a row cut off reads as more below. On a phone held upright each background keeps its button beside its words; on its side the summary is dropped so the list has room.
- **The cave** is a hill of rock with two shoulders and a lintel over a dark mouth facing the near edge, not a boulder.

### Spells keep pace, and the wanderer is yours
- **Spells were left behind** when base attack went 2 → 4: a strike gained 2, a spell nothing. Now the wanderer has a **Focus of 2** of their own (`PLAYER_BASE.focus`), so every fight starts with Focus 2 (shown in the battle status line) and every spell deals 2 more. Gear and relics' `startFocus` adds to it. The pack's stats line shows Focus.
- **Measured** (`npm run sim:cards`, 30 seeds, mean worth): Spark −1.2 → −0.2, Cinder +0.2 → +1.5, Echo +0.1 → +1.2, Resound +0.2 → +0.8, Unravel −1.1 → −0.1, Hollow Light −0.6 → 0.0; Slash −0.9 and Cross Cut +0.3 unchanged. Spells now edge the strikes they compete with, and still pay in noise.
- **Then a little stronger:** base Focus 3 (every spell +3). Spark +0.1, Cinder +2.0, Echo +1.7, Resound +1.2, Pull the Thread +0.7 (Slash −0.9, Cross Cut +0.3, Flurry +1.3). Thread of Sparks, whose every hit gains the Focus, was +4.4: it is now 2 damage twice (honed 3 times), +2.3 (honed +4.4, beside a honed Flurry's +4.0).
- **Noise on the card:** "Loud.", "Very loud." and "Deafening." are picked out on the card's face (`ui/cardFace.js aboutParts`), in ember, deeper red, and a red badge.
- **The wanderer** (`data/wanderer.js`, `systems/wanderer.js`): a **cloak** (6 colours) and a **lantern** (4 colours, which also light the ground) for the 2D and 3D figure, and a **background**, a small innate gift: Hardy (+4 maximum health, the default), Hunter (+1 attack), Soldier (+1 defense), Warden-taught (+2 Focus) or Wayfinder (+1 sight). Kept for good in `progress.wanderer`.
- **Chosen before setting out:** a new world opens on the wanderer dialog, and the sanctuary has a **Wanderer** tab. The look changes at once; the background is taken on at setting out (`player.background`) and can't be changed mid-expedition.
- Save format 32. `tools/sim/cards.mjs` works again (rations are no longer packed for battle) and its fighters strike at the current attack; the sim bots start fights with the base Focus.
- Tests: `tests/wanderer.test.js`; older tests expect a Hardy wanderer's 28 health. Browser check: the new-world dialog, a choice, and the pack's stats.

### A fall before the expedition ends
- **On a defeat the map shows the wanderer going down** where they fell (`render/fall.js`): a sway, a topple forward, the lantern out. The camera glides in and closes on them as the edges darken, the HUD is put away, and the screen goes dark before the sanctuary screen opens with the report. With reduced motion the figure is shown down, held, and faded.
- Tests: `tests/fall.test.js`; the browser check loses a battle at 1 health to see it.

### Faster fights
- **The turn ends by itself** when nothing is left to play (no energy, nothing free in hand), a beat (0.55 s) after your last card: long enough to see it land, or to flee instead.
- **A quicker rhythm:** enemies act 0.18 s apart (was 0.26 s), and the new hand is dealt at most 0.5 s after End turn (was 0.9 s).
- **Bigger hits:** your base attack is 4 (was 2), so the starting kit strikes at 6. Every enemy has +1 attack to keep fights dangerous.
- **Measured** (`npm run sim:battles`, a new wanderer, 40 fights each): actions per fight fell from 11 to 7 (wolf), 15 to 11 (boar), 20 to 11 (skeleton), 20 to 14 (two wolves), and most End turns are now automatic. Adders and crows usually fall in one turn. Expeditions (`npm run sim`, 30 seeds × 6): defeats 3% → 4% (cautious), 27% → 23% (greedy), 61% → 51% (rusher); without the enemies' extra attack it was 3%, 14%, 47%, and with +2 it was 7%, 29%, 65%.
- Browser check: with no energy left the turn ends by itself.
### Healing items have roles, and the pack has room for only so many
- **Food and rations are eaten on the road, not in a fight.** In a battle a **healing potion** is the one thing that heals (still 12).
- **Herbs no longer heal.** They are a material, carried home to craft Herbal Surge, Bandage and the rest, and for research. (The herb-wife on the road still trades two for a potion.)
- **The pack holds at most 6 food, 4 rations and 3 healing potions.** Gathering stops when full (no turn passes); finds, loot and rewards beyond it are left behind, and the log says so. A full stack shows in gold on the HUD. Wood, stone, herbs and samples have no limit.
- Thornknot's catch is now that potions heal half (herbs no longer heal).
- **Measured** (`npm run sim`, 30 seeds × 6 expeditions, normal bots): defeats rose from 3% to 4% (cautious), 27% to 31% (greedy) and 61% to 67% (rusher). The normal bots never gathered past 6 food and 6 herbs, so for a **hoarder** (bots that gather up to 40, 20 seeds × 4): 24% to 29% (greedy) and 71% to 79% (rusher). The bots now stop gathering what the pack can't hold.
- Tests: carrying in `tests/gathering.test.js`; the battle, item, relic and bot tests follow the new rules.
### The weather and the Wakestorm can be heard, and felt
- **Rain you can hear:** a drizzle is a light patter of single drops; rain fills in to a steady wash; a storm is heavy rain under gusting wind. Fog has only a low stir of air. The sound fades from one to the next as the weather changes, and is quiet at the sanctuary.
- **Thunder** follows each lightning flash in a storm: a crack and a long roll when it falls close, a low rumble a few seconds later when it is far off.
- **The Wakestorm:** when the sky reddens the land draws a long breath and the ground trembles; a low drone and a heaving breath grow through the warning; at 3 and 1 turns left a heartbeat and a jolt; when it strikes, a huge exhale and the whole screen shakes (less under shelter). Phones that can vibrate buzz on a strike in the open.
- All of it is synthesised (no audio files), on the same switch and volume as the music, and quieter during a battle. With reduced motion set nothing shakes or vibrates; the sound is unchanged.
- Tests: `tests/ambience.test.js`.

### Fewer travel events
- **Travel events come about a fifth less often:** each check is now 12% plus 1% per 5 Wake (was 15% plus 1% per 4), so 12% in the Quiet, 22% at Wake 50 and 32% at Wake 100 (was 15%, 27% and 40%). Checks still come every 6 move-cost of new ground and every 12 on walked ground.
- **Measured** (`npm run sim`, cautious bots, 12 seeds × 4 expeditions): walks are stopped about 9 times per 100 steps, down from 11. Travel events fell from 3.5 to 2.8 per 100 steps; sighting a new site (3 per 100) is now the commonest stop.

### Waystones say they take you home
- **A waystone's place card now warns, in gold,** before you activate it: *Activate to hold the stone: live through it and it carries you home with everything you carry, ending this expedition*. The button's full name says it too. Before, nothing said that winning a hold ends the expedition, and in the Quiet (a single enemy) it felt as though touching the stone sent you home.
- Tests: `tests/waystones.test.js` checks the warning.

### Healing beside the Pack
- **Herbs, food, rations and healing potions are a column above the Pack** on the left edge, each as wide as the Pack button: the drawing of what it uses and what it heals ("+5"). The name is in its tooltip and read out in full. With healing to show, the column starts just under the status panel; on a phone on its side the buttons sit two by two above the Pack, at the bottom left.

### Told what guards are worth
- **A brief on setting out**, until your first technique is mastered: sites on the skyline hold what you came for; beat a site's guard to master a technique, which starts in your deck on every expedition after; every step, gather and fight wakes the land, and when it breaks the Hound hunts you. It sits above the Wake bar for the first 12 turns of an expedition, or until put away with **Got it**.
- **Held sites say it too:** the place card adds, in gold, *Beat it to master a technique: it starts in your deck on every expedition after*; the readout says *beat it to master a technique*, and so does the fight button's full name. Nothing is promised once there is no room left to master another.

### Stone, herbs and berries stand in the world
- **Gathering spots are things on the ground**, not marks over the hex: a heap of grey stones, a clump of herbs with pale flowers, berry bushes hung with red berries. They stand in the front right of their hex, turned each their own way, and trees keep off them. A spent spot shows what was taken: the stones gone, leaving scraped earth and a few chips; the herbs cut down to stalks; the bush bare of berries.
- **The ring round one you can gather** lies on the ground at its foot.
- Deadfall and fish keep their marks for now; zoomed far out, every spot is still a coloured dot.

### The Pack on the left, resources as pictures
- **The Pack is a drawn rucksack** on its own button at the left edge, halfway down (the view buttons' mirror on the right); on a phone on its side, where the status panel fills the left, it sits at the bottom left.
- **Carried resources are small pictures with their counts** in the status panel (logs, stones, herbs, berries), each named in its tooltip and read out in full; what you have none of is greyed.

### A visual pass
Every screen the browser checks reach was looked over at four sizes (desktop, large desktop, phone upright and on its side). Fixed:
- **Battle, phone upright:** the four actions (Strike, Use item, End turn, Flee) stand in two rows of two beside the orb, so none breaks its words onto two lines.
- **Battle, enemy plates:** a long name ("Skeleton") shrinks to fit its plate instead of running under the next one's, when enemies stand side by side on a small screen.
- **Sanctuary tabs, phone:** each tab is as wide as its word, so the chosen tab no longer runs into the next and nothing is cut short.
- **Sanctuary rows, phone:** research, upgrades and crafting give their text the whole width, with the button under it, instead of a narrow column beside it.

### Pictures for gathering and for what you are offered
- **Gather buttons are larger, with a picture** of what the spot gives, on a round plate ringed in the resource's colour: logs from deadfall, stones, herbs, berries, fish. Items used from the HUD (eating, drinking) show theirs too.
- **Pick tiles that are not cards now show what they are** in place of the plain diamond: the supplies (one thing, or two overlapping), the rarest piece of gear (by its base: a sword, a hatchet, a buckler, a cloak, an iron ring…), each relic its own (the Hollow Coin, the Weeping Stone, the Glass Moth, the Crow Feather…), and, going further in, a picture of the room each way leads to, drawn to match its line: a stair going down into the dark, a still figure in a gateway, a well with something glinting at the bottom, candles on a cold altar, skulls set into the walls, a chapel roof above black water, a watchtower's fire-basket, tracks in the mud at a cave mouth, crystals in the rock, eyes in the dark, and more (all 19 rooms of ruins and caves; any other way on is a plain arch). On a phone the picture sits beside the text, as a card does.
- 46 icons and 19 rooms in all, drawn in the card art's flat, faceted style from its parts (`src/ui/iconArt.js`); the dev gallery shows them (`/tools/browser/card-art.html?icons=only`).

### The Wake bar keeps its height
In the last third of a band the bar says more ("Stirring · growing restless"), and on a narrow screen that pushed the way home onto a second line, so the bar grew. Now the meter has its own line and the way home the line under it, neither ever wrapping (cut short with "…" if it must be; the whole line is in its tooltip and read out), so the bar is one height whatever it says. The lean ("growing restless") is a quieter part of the meter's line. On a phone on its side the bar stays one row and the bottom stack keeps clear of the view buttons; the Gather button is compact there.

### A wisp on the wind towards the stair
The Stair-warden is far off, with nothing to say which way. Now and then (the first a little while after the map is shown, then every minute or so, never on a steady beat) a faint wisp of mist blows across the map towards the cliff stair: a few long, faint red strands drifting slowly across, over about thirteen seconds. It is meant to be noticed in time, not at once.
- It points the true way wherever you stand and however the map is turned.
- Only out on an expedition, only while the pass is held, and not within 8 hexes of it (it is in sight by then). A dialog in the way puts it off a few seconds; it is never lost to one.
- With reduced motion it does not travel: a still wisp fades in and out, lying the way to the stair.
- `?wisp=now` brings the first one at once (a testing aid).

### Water that never reads as a pattern
The sun's glitter lay evenly over all the water, like a texture. Now:
- **Wind patches (cat's paws):** broad patches where the wind is roughening the water drift downwind across it, with glassy stretches between. The fine ripples and the sparkles gather in the rough patches and fade on the glassy ones.
- **Waves in groups:** six wave trains, spread about the wind's way, each rising in some places and dying away in others as its groups move on; their crests are warped at two scales so none runs straight for long.
- **No grid:** each layer of noise is turned before the next, so the square grid value noise is built on never lines up and shows.
- The storm, reduced motion and the shore are as before.

### The water, deeper
- **Colour from depth:** each point of the water knows how deep it is (shoaling smoothly to known land) and takes its colour from light absorbed with depth, red first: green-blue in the shallows, dark blue in the deep. Kept dim, so the glints have room under the tone mapping.
- **Waves that stay on the ground:** four wave trains cross at no simple ratio, their phases warped by noise so no pattern repeats, with fine ripples on top. They are built in the world and turned to the view, so they no longer swing round with the screen when the map is turned. Near a shore a train runs in towards it, and the water calms right at the edge.
- **Crisper glints:** open water is polished (rough only where there is foam), and the sun's glare is held under a soft ceiling instead of being cut off flat, so a glint keeps its shape. The sparkles twinkle only along the sun's path on the water.
- **Warm light through the crests** when the map is turned to look towards the low western sun.
- **Foam** washes in and out along known shores only (a shore hidden in fog is never given away), broken up, and is matte; in a storm the waves run faster and higher and their crests break into thin whitecaps.
- With reduced motion the water is still, with nothing half-drawn.

### Nicer water
- **One body of water:** all the water in view is one surface, not a floor of hex tiles. Every point of it takes its depth colour and its distance from the shore from where it is in the world, so the depth, the pale shallows, the foam and the shimmer all run on across hex edges with nothing to show where one hex meets the next. (The hexes stay underneath, a hair lower, for the water's sides where it meets fog or the map's edge.)
- **The low sun glitters on it:** two wave trains cross under fine ripples, with a clearer reflection and a few sparkles that come and go. Fewer in a storm.
- **Light plays on the shallows:** a faint, warped caustic shimmer near shore.
- **Foam laps** in and out along known shores, broken up, with a wet sheen at the water's edge.
- Storms still darken it and whip up caps. With reduced motion it all holds still.

### Every card has its own picture
Each of the 106 battle cards now shows a small drawn scene in place of the glyph its kind shared (slash marks for every attack, a shield for every block…): a sword at the end of its swing for Slash, a shield set square with a blow breaking on it for Brace, the wanderer stepping aside as a blow passes through where they stood for Sidestep, a moon and sleep for The First Verse, a flask of fire for Fire Flask. They are drawn flat and faceted like the figures, lit from the upper left, on the colour of the card's kind, and show wherever a card is: the hand, picks, the Pack.
- A long one-word name ("Thunderstone") no longer widens a card: it hyphenates.
- A dev page shows every card: `npm start`, then `/tools/browser/card-art.html`.

### A bigger battle screen
- **The running text is gone from the screen:** the line under the fight ("You have 3 energy: play cards…", what just happened, why a card can't be played) is now read out to screen readers only. The figures, their plates and badges, and the floating numbers say what happens.
- **The fight fills the screen:** the arena runs under the hand and the actions, which are drawn over it; the figures are framed in the part above them (`lineupTiltView` and `lineupView` take a `cover`, measured by `coverOf` in ui/battlePanel.js).
- **Everything you press is larger:** cards (`cardWidth`: up to 31% of the width or 28% of the height, 96 to 236 px), the energy orb, the draw and discard piles, and the Strike, Use item, End turn and Flee buttons.
- **The energy orb is a glass sphere of liquid gold,** filled to the share of this turn's energy left. Its surface laps (two turning waves, still with reduced motion) and drains as you play. On a wide screen it is about as wide as a card.
- **On a wide screen the actions stand in one column** at the bottom right, End turn largest and lowest, so the hand has room to fan out. The piles are half a card wide.
- **The whole card shows:** a resting card stands fully above the bottom edge, with a gap under the middle one (`HAND_SHOWS` 1, `HAND_FOOT` 0.16 of a card's width) so the outer, lower cards' foot line shows too. The hand takes all the width between the two corners, centred in it.
- The browser check drags a card at the enemy's height, not the canvas's middle.

### The Pack holds things
The Pack dialog now looks like a pack with slots in it, not a list.
- **Worn:** four slot tiles (weapon, off-hand, armor, charm), each with its picture, name in its rarity colour, what it gives, the cards it adds, and Take off. An empty slot is a dashed outline.
- **Carried:** a bag of cells, four to a row (two on a phone), padded with empty cells. Each shows a picture, how many, what it does, and its button; the full text is in its label and tooltip.
- **Pouch:** the charged cards themselves, in card-shaped slots up to the pouch's size, each with Drop; an empty slot is a card-shaped hole.
- **Deck:** the cards themselves, small, with how many and a Mastered badge.
- Relics are a list as before.

### Off-hand pieces and charms
The off-hand and charm slots now have things to wear. None is in the starting kit; they are found like other gear, rolled with affixes.
- **Off-hand pieces** give a card or two and a little besides:
  - **Buckler:** +1 defense; Bash (strike, −1 attack, and Stagger for 1 turn) and Brace.
  - **Parrying dagger:** +1 attack; two Stabs (strike, −2 attack, costs nothing).
  - **Torch:** +1 attack; two Brands (strike, and Burn 2; loud).
  - **Ember stone:** start each fight with Focus 1; one Spark.
- **Charms** give no cards, only one small passive:
  - **Hare's foot:** +1 energy on the first turn.
  - **Bronze token:** start each fight with Ward 3.
  - **Iron ring:** +1 block from block cards.
  - **Bone talisman:** an enemy that strikes you takes 2.
- **Three new gear cards:** Bash, Stab and Brand. They are honed like the others.
- **Charms take prefixes too:** Cruel, Stalwart and Barbed now go on a charm, so a charm can carry up to three affixes like any piece ("Barbed bronze token of warding").
- **The small slots roll one affix fewer** than a weapon or armor from the same place, never down to none. Without this, a full set of four Mid Wilds pieces was worth twice a weapon and an armor.
- **Where they turn up:** everywhere gear does. Off-hands and charms are in every tier's gear table, the Ember stone and the two stronger charms from the Mid Wilds on.
- **Measured** (battle lab, `--gear`, 40 seeds, the neutral bot; a new wanderer with nothing learned). Mean cost of the ten lab fights:

  | Wearing | Weapon and armor | All four slots |
  |---|---|---|
  | Inner Wilds gear | 58% | 53% |
  | Mid Wilds gear | 52% | 36% |
  | Deep Frontier gear | 45% | 35% |

- **One to watch:** a full four-slot set from the Mid Wilds or farther, with nothing learned, beats the Stair-warden about one time in three (35%), against 8–10% for a weapon and armor alone. That takes four lucky finds, but it is more than the warden's retune meant to allow.
- Each piece alone, with a sword and mail: the Iron ring and Bronze token help most; the Torch first made things worse (two cards and nothing else) and was given +1 attack. Martial off-hands still cost a staff-and-cloak spell deck a little. The lab bot plays worse with the Bone talisman against skeletons: it trades into their parries, since each answer now hurts them too.
- What chests and enemies hold changed again, so older saves don't load (save format 31).

### The Stair-warden retuned
It had become easy to beat without a built deck: two honed masteries won about half the time, and Deep Frontier gear with nothing learned two times in five. Bleed went straight past its ward and armor, and gear or Survivor levels could simply outlast it.
- **Raising its ward stops its bleeding.** Bleed still hurts it, but it can't be stacked to wear the warden down on its own.
- **Hurt, it grows angrier.** Below half health, each ward it raises also adds 2 to its attack for the rest of the fight, so a slow fight that only outlasts it is lost. A deck that breaks the ward and hits hard finishes before this counts for much.
- Its intent says both ("its bleeding stops", "+2 attack for the rest of the fight"), and the log and the battle floats show them when they happen.
- **Measured** (battle lab, 40–60 seeds; the neutral bot unless the reader is named):

  | Who | Before | After |
  |---|---|---|
  | a new wanderer, 2 honed masteries | 48% | 0% |
  | a new wanderer, 4 honed masteries | 48% | 0% |
  | a new wanderer, 8 honed masteries | 80% | 58% |
  | a new wanderer, 8 chosen masteries honed | 85% | 48% |
  | a new wanderer in Deep Frontier gear | 40% | 8% |
  | a new wanderer in a champion's gear | 50% | 20% |
  | every Survivor level, the gear's cards (reader) | 35% | 3% |
  | Mid Wilds deck (reader) | 33% | 5% |
  | a built deck (reader) | 100% | 95% |
  | a built deck, second Wake band (reader) | 83% | 78% |
  | a built deck, fourth Wake band (reader) | 47% | 43% |

- **What that says:** what the lab asks of the warden holds again. A new wanderer or upgrades alone don't beat it, and a built deck does, less surely the later it comes. Eight honed masteries still beat it about half the time, which is a long road to have walked.
- A guard step may now carry `staunch` and `rage` (data/enemies.js); nothing else uses them yet.

### Gear is found, rolled for where you find it
Every place that used to give a plain sword or mail now gives a piece of gear rolled for its tier, with affixes.
- **Where it turns up:** the gear choice of a cache pick; chests, ruins, caves and deep camps; skeletons and warden husks.
- **Elites and champions always leave a piece of their own,** as well as their usual loot: an elite's has at least one affix and is rolled as Mid Wilds gear; a champion's has at least two and is rolled as Deep Frontier gear.
- **Farther out, it is richer:**
  - Inner Wilds: mostly one affix at level 1, and a plain piece about one time in three.
  - Mid Wilds: mostly two affixes, level 1 or 2.
  - Deep Frontier: never plain, two affixes most often, up to three, and the top levels.
- **Rarity shows.** A piece is common (plain), uncommon, rare, epic or legendary by how much it carries, in the same colours as cards. A pick says "Rare gear" and colours the name; epic and legendary picks glow. The Pack colours each piece's name.
- **A piece has at most two prefixes and one suffix,** so names stay readable ("Keen serrated ash staff of quickening"). Only the first word is capitalised.
- **What chests and enemies hold has changed,** so older saves don't load (save format 30).
- **Measured** (battle lab, `--gear`, 40 seeds, the neutral bot): a new wanderer with nothing learned, in a weapon and an armor. Cost is health lost plus healing used as a share of starting health, a loss counting 150%.

  | Wearing | Mean cost of ten fights | Mid Wilds bear guard, won | Stair-warden, won |
  |---|---|---|---|
  | knife and jerkin (the kit) | 70% | 23% | 0% |
  | plain sword and mail (what used to be found) | 63% | 25% | 0% |
  | Inner Wilds gear | 57% | 43% | 20% |
  | Mid Wilds gear | 52% | 53% | 35% |
  | Deep Frontier gear | 43% | 70% | 40% |
  | a champion's gear | 44% | 60% | 50% |

- **What that says:** gear now makes a wanderer stronger the farther out it comes from, and every tier beats what the tables used to give. It also makes **the Stair-warden easier still**: rolled gear alone, with nothing learned, beats it one time in five from the Inner Wilds and two in five from the Deep Frontier. With honed mastery on top it will be easier again. The warden has not been retuned here. Mid Wilds gear first measured no better than Inner Wilds gear (56% against 57%), so its table was made richer (more two-affix pieces, level 2 as often as level 1) before these numbers.
- **Checked in the page:** a deep camp's cache pick offering a legendary piece, and the Pack with rolled pieces carried and worn, on a desktop and a phone screen.

### Gear built from parts, and gear that changes a fight
The ground for varied loot (how it is found is the entry above).
- **A piece of gear is a base and up to three affixes.** A "Keen short sword of quickening" is a short sword with Keen and quickening. Its name, its numbers and its rarity all come from its parts.
- **Two pieces can now differ.** A keen short sword and a plain one are different items in the pack; two with the same parts stack.
- **Gear can change a fight, not just attack and defense.** What worn gear may give:
  - more energy each turn, or on the first turn only;
  - more cards each turn;
  - more block from block cards;
  - Focus from the start of each fight (spell power);
  - Ward from the start of each fight;
  - thorns, more Bleed applied, more damage to Exposed enemies.
- **Nine affixes to begin with**, each with two or three levels: Keen, Serrated, Cruel, Sturdy, Stalwart, Barbed, and "of quickening", "of the marks", "of warding". Each goes only on some slots (Sturdy on armor and off-hand pieces, not on a sword).
- **The Pack says what it does:** a worn piece lists everything it adds, and the line at the top adds "In a fight: …" with the total from everything worn.
- **Relics and gear add up** where they change the same thing.
- **To try it:** start a new world with `?debug=gear` in the address. Five built pieces are put in the pack.
- Saves keep working (no save-format change), including one made in the middle of a fight.
- **Not built:** any off-hand piece or charm.
- **Not measured:** none of the affixes' numbers have been through the battle lab. They are placeholders until the loot is built.
- Checked in the page: the Pack with two built pieces worn, on a desktop and a phone screen.

### Two more places to wear gear: off-hand and charm
- The wanderer now has **four gear slots**: Weapon, Off-hand, Armor, Charm. The Pack lists all four.
- **The two new ones are empty and nothing goes in them yet.** No off-hand piece or charm exists, and none is found, crafted or given. They are the ground for the loot to come.
- What each is for: an **off-hand** piece may bring battle cards of its own and add attack or defense; a **charm** brings no cards.
- Nothing about a fight or the starting kit changed.
- Saves keep working (no save-format change): an older save loads with the new slots empty.

### The Bandolier says what it does
- Its description read "the battle pouch holds another card", which could be taken for a sixth card in hand. It now reads: "Carry one more charged card (the found and crafted ones) on an expedition. Your hand in a fight stays at 5." What it does is unchanged.

### A mastered technique keeps its hone
Honing was lost with every expedition, mastered or not, and nothing said so until it was gone. Now a hone can be made to last, and the end of an expedition says what went with it.
- **Hone a technique you have mastered and it is honed for good.** It starts honed in your deck on every expedition from then on, through a return and through a defeat.
- **It works the other way round too:** master a technique while it is honed this expedition, and it is mastered with its hone.
- **Every other hone is still this expedition's only:** on your gear's cards, and on techniques you have not mastered. A run's deck is still a run's.
- **Said before you choose:** the hone pick marks a mastered card "Hone for good" and says "Mastered: it stays honed for good"; the mastery pick shows a honed technique with its + and its honed text. The Pack's deck list says which hones will last and which will not.
- **At the sanctuary,** the Mastered list shows a honed one as "Rend+" with what it does honed, and tells you of the others that a hone would stay.
- **Forgetting** a mastered technique gives up its hone with it.
- **The end of an expedition says what went with it:** a new row, "Gone with the expedition: 3 techniques, 2 hones" (left out when nothing was).
- Saves keep working (no save-format change): an older save has no hones kept.
- **Measured, not played** (battle lab, the neutral bot, 40 seeds, a new wanderer with nothing but masteries; cost is health lost plus healing used as a share of starting health, a loss counting 150%):

  | Mastered | Mean cost of ten fights | Mid Wilds bear guard, won | Stair-warden, won |
  |---|---|---|---|
  | nothing | 70% | 23% | 0% |
  | 2, plain | 72% | 65% | 5% |
  | 2, honed | 60% | 90% | 48% |
  | 4, honed | 60% | 88% | 48% |
  | 8, plain | 73% | 28% | 13% |
  | 8, honed | 43% | 95% | 80% |

- **What that says:** mastery now makes a wanderer stronger, which plain mastery did not. It also says **the Stair-warden is now too easy to reach**: a wanderer in starting gear with two honed masteries (Rend and Find the Gap, both common) beats it about half the time, and with eight, four times in five. Bleed is most of it: it goes past the warden's ward and armor. The warden has not been retuned here.

### The end of an expedition, the Wake rising, and the weather turning
Three things that used to be a cut or a list now happen in front of you. No rules changed.
- **The expedition's end is a screen, not a report.**
  - At its head, a picture of **the sanctuary's standing stones and hearth** under the sky of the highest the Wake went (green dusk when Quiet, red when Breaking), with "Back at the sanctuary" or "You wake at the sanctuary". After a defeat it is drained of colour.
  - **Eight tiles with icons** in place of the first seven rows: how far from home, turns, the Wake at its peak (in its band's colour), places explored, hexes mapped, fights won, the deepest tier, and **the insight earned**, brightest and last.
  - The tiles **arrive one after another and their numbers count up** when the screen opens; the insight tile glows as it lands.
  - Under them, only the rows with something to say (a row that read "none" or "nothing" is left out; how it ended and what you kept always stay), with the things in them as **chips**. After a defeat, what was left where you fell is struck through in red.
  - Nothing of the report was dropped: every fact is a tile, a row, or was empty.
- **The Wake bar shows a rise.** The fill grows to its new length, and the stretch just gained is lit and fades over a second and a half, with a brief glow on the bar. A fall (a new expedition, a Wakestorm passing) just settles.
- **The weather turns by degrees.** A change comes in over about three and a half seconds: the look going fades as the look coming builds, so rain thickens into a storm, fog rolls in, and clear skies return gradually. With the 3D terrain, a storm's dark light and faster water come and go over about two and a half seconds, and the sky behind the land darkens with them.
- **Reduced motion:** all three are still. The tiles are simply there with their numbers, the bar changes at once, and the weather cuts as before.
- **Not changed, and still a cut:** the colour of the water itself when a storm begins or ends (it is rebuilt with the map), and the flat 2D map's storm tint.
- **Checked in the page:** the report after a return and after a defeat; the real Wake bar driven through a rise and a fall; and a game loaded one turn before the weather changes, with the weather canvas sampled as it builds (clear to drizzle, and rain to storm). The land's storm light changing by degrees ran without error in that check but was not measured or looked at on its own.

### A parry you can see your way through
The rule has not changed: a parrying enemy answers each strike, and the answer lands on whatever block you hold, so **block first, then strike** costs you nothing but block. The screen now says so. Before, the plate read "answers 4" whether you held block or not, and nothing changed when you played one.
- **The plate follows your block:** "Parrying · answers 4" with none; "Parrying · answers 4 · blocked" once your block covers the answer; "· 1 gets through" when it covers only part.
- **The mark over its head** shows what the answer would cost you now, and turns green at 0.
- **The line under the fight** says how while something stands ready ("It answers each strike: play block first and the answer lands on your block"), and says when you can ("Your block covers its answer: you can strike").
- Ward and a dodge count as block does, here as in the rule.
- The same words are in the enemy's label for screen readers.
- **Checked in the page:** a parrying skeleton before and after a Brace.

### The sanctuary by the south-west wall
The sanctuary no longer stands in the middle of the map. It stands by the **south-west wall, straight across from the pass**, so the whole land lies between where you start and where you are going, and there is no short way to the guardian.
- **Where:** the middle of the south-west edge, 12 rings in from it (past the rim, with open ground on every side), on the nearest grassland of the main land. The pass is now about **157 hexes** away (it was about 85).
- **The tiers moved with it,** because they are measured from the sanctuary. The Mid Wilds begin **35** hexes out (was 25) and the Deep Frontier **80** (was 55). That keeps each about the share of the map it had: in the default world 26 sites are in the Inner Wilds, 61 in the Mid Wilds and 116 in the Deep Frontier. A tier is now a band across the land, not a ring round its middle.
- **More waystones:** 1 in the Inner Wilds, **4** in the Mid Wilds (was 3) and **6** in the Deep Frontier (was 4), plus the one by the pass. The road is twice as long, and waystones are how its far end is come to fresh.
- **Bears and wisps** roam from 35 and 28 hexes out (were 25 and 20), as the Mid Wilds do.
- A map too small for a pass keeps its sanctuary in the middle.
- Saves from before this change are refused (save format 29): the world's layout has changed.
- **Measured, not played** (expedition sim, 6 seeds × 5 expeditions): the cautious bot reaches the Mid Wilds on 23% of its expeditions and the greedy one on 47%; neither reaches the Deep Frontier in five. The rusher reaches the Deep Frontier on 30% and dies on 80%. The furthest any expedition typically gets is 27 to 69 hexes, so **the pass, at 157, is many expeditions away**: nobody in the sim came near it. Whether that is the right length for the journey has not been judged by hand.
- Not changed: the Wake's rates. The first walk the whole way across would cost about 70 Wake on new ground and half that on ground already walked.

### Actions where they belong: a place card, and healing by the health bar
Everything you could do used to sit in one row of equal buttons at the bottom of the screen. It is now in three places, by what it is.
- **The place card.** Beside a site, a card at the bottom centre says what it is and where ("Ruins · to the west"), its name, who holds it and how that fight reads in its colour ("Held by a Skeleton (beyond you)" in red), or what is left of it, then its hint, with **one main button**: Fight skeleton, Search ruins, Climb stair.
- **Healing is beside the health bar,** top left, as small buttons that say what they give ("Herbs +5", "Rations +4", "Healing potion +11"). As before, they are there only when you are hurt and carry something.
- **Camp sits beside Wait.** Like waiting, it is something you can do anywhere, so it no longer takes a row at the bottom.
- **Under the card,** only what is left: gathering from a node in reach, returning at the sanctuary, a lead's site.
- **Phones:** the card stacks its button under its words and keeps to the left, clear of the view buttons; on a phone on its side it is styled as one line (name, who holds it, button), which was not looked at.
- Nothing about what the buttons do has changed, nor their accessible names.
- **Checked in the page** on a desktop and a phone-sized screen, beside a held ruins while hurt. Both browser checks pass.

### Measured: what mastery is worth
No rule changes. Two tools were taught to measure mastery, and the answer is that **as built it does not make a wanderer stronger**, for the bots.
- **Battle lab:** `npm run sim:battles -- --mastery` plays a new wanderer's deck with 0, 2, 4 and 8 techniques mastered against guards and the Stair-warden. **Expedition sim:** `--no-mastery` makes the bots decline every mastery pick, and the report gains the techniques each expedition set out with, the guards beaten, and the fights for held sites.
- **In the lab** (neutral bot, 60 seeds; cost is health lost plus healing used, as a share of starting health, a loss counting 150%), the mean cost over ten fights:

  | Deck | Mean cost | Inner bear guard, won | Mid Wilds bear guard, won | Stair-warden, won |
  |---|---|---|---|---|
  | nothing mastered | 70% | 53% | 22% | 0% |
  | 2 common techniques | 71% | 92% | 60% | 7% |
  | 4 | 76% | 88% | 47% | 3% |
  | 8 | 71% | 78% | 32% | 13% |
  | 8 chosen to work together | 70% | 82% | 38% | 3% |
  | *what if:* the same 8 commons, honed | 42% | 100% | 95% | 80% |

- **Why:** a mastered technique is one more card in a ten-card deck. Fights get shorter (about 12 turns down to 7), but the four block cards come to hand less often, so easy fights cost more than before (a wolf guard: 7% of health with nothing mastered, 18% with eight). The first two masteries help most against the bears, which punish slow fights; after that each one thins the deck further.
- **Mastering only block** makes easy fights nearly free and loses to the bear guards almost every time: too slow.
- **In the expedition sim** (12 seeds, 8 expeditions, with mastery against without): defeats 6% against 5% for the cautious bot, 29% against 27% for the greedy one, 70% against 77% for the rusher; battles won 98%, 95% and 89% either way. Nothing here is outside what a dozen seeds would give by chance.
- **Pacing is as hoped:** the bots beat a guard on 0.6 to 0.8 expeditions in every one and set out with 4 to 5 techniques mastered by the eighth expedition, so the eight places take a dozen expeditions or more to fill.
- **The what-if row** is not a rule: it shows that the same eight techniques in their honed forms nearly halve what fights cost, and overshoot: a 24-health wanderer then beats the Stair-warden four times in five. So "mastered means honed" is the lever, and all eight at once is too much of it.
- The bots play each turn well and choose masteries blindly (the first offered). A person choosing with a plan may get more from it. None of this has been played by hand.

### Forgetting a mastered technique
A mastery chosen early is no longer for ever.
- **At the sanctuary, on the Prepare tab,** a new list shows what you have mastered ("Mastered · 2 of 8"), each with a **Forget** button. With nothing mastered it says how to earn one.
- **Forgetting frees the place.** The technique no longer starts in your deck, and the place can be filled again the way any is: by beating a guard and mastering something from your deck then. Nothing is refunded, so a swap costs you a guard's fight.
- **It asks twice.** The first press arms the button ("Forget for good?") and says what it will do; the second does it. Pressing anything else lets it go.
- **Only between expeditions.** Out in the wilds your deck is what you set out with.
- **You still know it.** A forgotten technique can turn up after fights as before, and can be mastered again.
- **Once all eight are used,** forgetting one is how the next guard can teach you again.
- The mastery pick's words now say so, in place of "this is for good".
- Saves keep working (no save-format change).
- **Checked in the page:** the list, arming, letting go, forgetting two in a row and the save after each. Found and fixed there: the first press was being undone at once, because the list is drawn again before the click reaches the rest of the screen.

### Mastery: what beating a guard leaves you with
Beating a site's guard now gives something you keep for good, so coming back stronger is real.
- **Master a technique.** After you beat a guard and take (or leave) the fight's technique, a second pick comes up: **master one technique in your deck**, or none. Up to three are offered, the one you have just taken among them.
- **A mastered technique starts in your deck on every expedition from then on**, through a return and through a defeat. A new wanderer sets out with ten cards from their gear; each mastery is one more that is yours from the first turn.
- **It is for good.** There is no unlearning one yet, so the pick says so, and "none" is always there.
- **Eight at most** (`MASTERY.most`), so the deck you set out with stays one you chose. Each technique can be mastered once. After the eighth, guards give their fight's technique pick and their site, as before.
- **Only guards give it.** Not a roaming beast, an elite that roams, a scene's fight or the Stair-warden. Fleeing or falling gives nothing.
- **You need something to master.** The pick draws from the techniques in this expedition's deck, so a guard beaten before you have taken any technique offers only the one from its own fight; take none there and there is nothing to master.
- **Told where you look:** a guard's readout says "Beat it and you can master a technique for good", and the Pack's deck list marks a mastered card ("mastered: it starts in your deck on every expedition").
- **Fights read easier as you master more:** the threat word counts the techniques in your deck.
- Saves keep working (no save-format change): a save from before has mastered nothing.
- **Not measured, not played:** no lab run was made with decks that start with mastered techniques, so how much eight masteries change the early game is not known. The eight is a first guess.

### Guards that hold their ground, and how a fight reads
The first step towards feeling weak at the start and stronger with each expedition: things you can see and can't yet beat, that wait for you.
- **Guards.** About half the sites in the world are now **held** by an enemy standing beside them: 99 of 201 in the default world (6 in the Inner Wilds, 24 in the Mid Wilds, 69 in the Deep Frontier). Ruins, caves, camps, shrines and chests can all be held; before, only ruins had guards. Waystones, anomalies and the pass are as they were.
- **A guard never comes for you.** It doesn't notice you, chase you or leave its site, whatever the Wake. Tap it and it "holds its post". The beasts that roam (133 of them) still hunt as before.
- **The fight is yours to start.** At a held site the button reads **Fight skeleton** instead of Search. That starts the battle and uses nothing of the site, with no Wake for opening a site. Flee and the guard holds again, keeping its wounds until the expedition ends. Beat it and the site is yours to use as usual.
- **A guard is the strong one of its kind:** 1.75 times the health and 4 more attack than a roaming one, and it can be an elite or a champion on top of that.
- **Some are out of reach on day one,** on purpose. A bear can hold a cave in the Inner Wilds though bears roam only further out.
- **How a fight reads.** Every enemy now shows one of four words in its readout, worked out from its strength against yours **as you are now**: *beneath you*, *a fair fight*, *dangerous* or *beyond you*. A held site says it too: "Trapper's camp · held by a Crow flock (dangerous)". There are no enemy levels: the same skeleton reads "beyond you" on a first expedition and "a fair fight" once you are stronger, and everything reads harder while you are hurt.
- **The wilds get harder faster.** Mid Wilds enemies have +10 health and +2 damage (was +6 and +1); Deep Frontier ones +22 and +4 (was +12 and +2).
- **Gone:** skeletons no longer leave their ruins for other ruins from Restless. Every skeleton the world places holds a site now, and a guard stays put.
- Saves from before this change are refused (save format 28).
- For development: the battle lab plays guards (`skeleton:guard`), and the expedition sim's bots leave a guard alone when it reads beyond them, or dangerous while they are hurt.
- **Measured, not played** (battle lab, the neutral bot, 8 seeds; cost is health lost plus healing used, as a share of starting health): a new wanderer beats an Inner Wilds wolf guard for 5% and a skeleton guard for 15%, a crow-flock guard for 50%, and loses to a bear guard about one time in ten at a cost of nearly all its health when it wins. In the Mid Wilds the same wanderer pays 67% for a skeleton guard and loses to a bear guard six times in ten. A Mid Wilds deck pays 25% for that skeleton, and beats the bear guard nine times in ten at the cost of all its health and most of its healing. The bots play each turn close to perfectly, so a person should expect worse.
- **What the word gets wrong:** it is an estimate, not a simulation. Against the lab it puts fights in the right order most of the time, but it reads warden husks about a step too easy and flocks unevenly. It has not been checked against a person's play.
- **Not in this slice:** nothing you keep for beating a guard beyond the usual technique pick, loot and the site. Permanent rewards for guards are the next step.

### The first guardian: the Stair-warden
The land now has an end to reach. At the middle of the world's north-east edge a **stair is cut through the rim**, and a guardian holds it: the **Stair-warden**. Beating it is the goal of this slice of the game. The design is `docs/THE_CENTRE.md` §4; this builds its first guardian and its pass, and nothing else of the six lands.
- **Where:** a stair of rocky ground runs through the rim's sea or mountains to the pass, which stands in the rim wall. It can be walked to with no tool. Where the rim was sea, the stair has cliff on either side.
- **Known from the first day.** The pass is pinned on the map from turn 0, as a site sighted from afar is ("The old road ends at The cliff stair (pass) · 85 hexes north-east"), so there is always somewhere to be going. Tap it to walk towards it.
- **Quiet ground.** No enemy lives within 6 hexes of the pass and no other site stands beside it. A **waystone** stands within 8 hexes of it, so once attuned, later expeditions can start there and come to the fight fresh.
- **Its scene.** Stand at the top of the stair and **Climb**: fight it, watch it from below (which tells you how it fights), or go back down. Looking and leaving cost nothing but the turn and the Wake of any site, and the scene can be opened as often as you like.
- **The fight.** 170 health, and a rhythm of three turns: it **raises a ward** (18 block), **brings its hammer down from behind the ward** (attack 23, against your armor), then swings plainly (attack 13). **Break the ward before the hammer falls and the blow never comes**; a piercing blow goes past the ward and leaves it standing. If you can't break it, block it. Under half health it wards harder (24 block), the hammer is heavier (attack 27) and its swing becomes a sweep of two blows.
- **The Wake decides how hard.** A guardian has its own numbers wherever it stands (no distance tier, never an elite), and gains 2 attack for each Wake band above Quiet. It can't be put to sleep.
- **You can leave.** Flee and it is back on its stair, whole, the next time. Fall, and the expedition ends as any other.
- **Beaten once, beaten for good.** The pass opens and stays open. It gives a technique of epic rarity or better to pick, teaches a technique for good, and drops its own relic, the **Warden's Seal** (you start each fight with Ward 8; each expedition starts at Wake 10). No pick offers the Seal until the pass is open; after that, one lost with the pack can be found again.
- **Then the game says so:** "This is as far as Everwake goes for now: the land beyond the stair is not yet made." You can go on playing in this land.
- **Seeing it:** the stair and its posts are a model on the map, with the warden standing on it, twice the height of anything else, until it falls. The scene has its own picture, and another once the stair is empty.
- Saves from before this change are refused (save format 27): the world's layout has changed.
- For development: the battle lab plays the warden (`stairWarden`, and `stairWarden:band2` for it at a later Wake band) against four decks. The expedition sim's bots leave the pass alone.
- **Measured, not played** (battle lab, 30 seeds, the reader and neutral bots): a new wanderer never beats it. With every upgrade but no deck built this run, 27% to 40%. With a Mid Wilds deck, 23% to 37%. With a built Deep Frontier deck, every time at a Quiet Wake (losing 8 to 13 of 36 health), 80% to 93% at Restless and about half the time at Breaking. A bot that plays every attack and never reads the ward wins 3% of the time with the built deck. None of this has been played by hand, and nobody has yet walked the 85 hexes to it.

### Slower going on hard ground
A walk now slows on ground that costs more to cross, so a forest feels like a forest. Open ground is as before, a step every 220 ms; ground of move cost 2 (sand, forest, hills, rocky ground) takes 280 ms a step, cost 3 (shallow water, dense forest, deep water by raft) 340 ms and cost 4 (mountains with the Picks) 400 ms. The wanderer's glide slows to match, on a walk and on a step by hand.
- Pacing only: a step is still one turn, and the Wake, routes and saves are unchanged. Ground you have walked before is no quicker to cross (it is cheaper in Wake, not in time).
- Reduced motion: steps still snap, at the same slower pace.
- **Not played:** the numbers are a first guess. A long walk through forest takes about a quarter longer than before.

### A walk that flows
Walking a route stopped and started on every hex, and the camera stood still and then swept across. Both are smoother now; the pace (a step every 220 ms) and the rules are unchanged.
- **The wanderer keeps moving.** On a walk you ease in on the first hex, cross the ones between at a steady pace and ease out on the last. Before, every hex was its own start and stop, with a short wait between.
- **The camera follows a walk**, a little behind you, and settles when you arrive. Pan the map by hand and it lets go until your next walk. A single step still only recentres near the edge of the view.
- Reduced motion is as before: steps and the camera snap.
- No save change.
- **Measured, not played:** stepping the new glide at 60 frames a second over a six-hex walk, the wanderer never stands still between hexes (13 frames before) and its fastest is 1.3 times the steady pace (2.2 before). Whether it feels right has not been judged by hand.

### Simulation bots use healing items
- **Battle labs** (`sim:battles`, `sim:cards`): fighters now carry healing items (the expedition's starting kit of 2 rations and a potion; more for the later decks in the battle lab), and every bot can use them.
  - Spam drinks its biggest heal at a third of its health.
  - The reader and the styles weigh an item like any other play, priced at 90% of what it heals (it would heal as much after the fight, for no energy). So they drink when a blow can't be met otherwise, or when they would use nearly all of it, and never at a scratch.
  - `fight` reports the items used and what they healed. The battle lab gains an `items` column, and both labs take `--no-items`.
  - In the card lab, healing still counts as damage taken, so a card's worth is unchanged except where items turn a defeat into a win.
- **Expedition sim:** the bot never ate its rations (8 of 160 in 80 greedy expeditions), and in a fight it only reached for potions and herbs. On the map it now eats food and rations before herbs, keeping potions for under 40% health; in a fight it uses its biggest heal. Its report gains a `healing items used` line.
- **What changes:** in the battle lab (reader, 40 seeds), the built deck now beats the enraged, vengeful champion bear 98% of the time (23% without items), using about 4 items. The geared deck still can't beat it. The wolf+wolf+boar pack goes from 90% to 100%. Expedition defeats barely move (cautious 5% → 3%), as that bot already drank potions and ate herbs.

### The Wakestorm
Once an expedition the land lets out its breath: a **Wakestorm**, after STALKER's emissions.
- **When:** when the Wake reaches Surging, or in about one expedition in three somewhere in Restless. Fixed by the world and the expedition, so a reload never moves it.
- **Warning:** the sky turns red and travel stops. It strikes in **12 turns**. Under the Wake bar: "Wakestorm in 8 turns · nearest shelter: a cave, 3 steps", saying "(too far)" and pulsing when you can't make it. Battle turns don't count down.
- **Shelter:** sanctuary ground, or a cave, ruins or waystone you have found.
- **The strike:** sheltered, it passes. Caught in the open you lose **60% of your maximum health**, rounded up, and it can kill (the report says "The Wakestorm brought you down"). Either way the beasts the Wake brought die in it and **the Wake falls by a band**.
- **Measured, not played** (expedition sim, 20 seeds × 4 expeditions, bots taught to run for shelter in reach): the cautious bot is never hurt by it and loses 6% of expeditions (8% before). The greedy bot loses 33% (29% before), 2 of them to the Wakestorm. The rusher loses 69% (75% before): the Wake it settles keeps the Hound away longer. Tried first at 70% harm with a 10-turn warning, the greedy bot lost 51%.
- Saves keep working (no save-version change).

### Weather
The wilds now have weather: **clear, drizzle, rain, fog and storm**. It changes about every 14 turns and builds through drizzle and rain to a storm rather than all at once. It is the same over the whole map, and it is set by the world and the turn, so a reload never rerolls it.
- **Rain:** sight 1 hex shorter; enemies must come 1 hex closer to notice you; sites are sighted from 1 hex closer.
- **Fog:** sight 2 hexes shorter, sites sighted from 3 hexes closer, enemies notice you from 1 closer.
- **Storm:** sight 1 shorter, enemies notice you from 2 closer, sites sighted from 2 closer.
- **Drizzle** only looks like weather. Sight never drops below 2 hexes.
- **Seeing it:** each kind is drawn over the map (a fine drizzle, rain under cloud shadows, fog banks rolling over the land, the storm's dark sky and lightning). The weather and what it does show under the Wake bar ("Fog · much shorter sight; far sites are hidden"), and a change is told in the readout ("Fog rolls in", "The rain eases to a drizzle"). It doesn't stop travel.
- Over many turns it is clear about 41% of the time, rain 20%, drizzle and fog 15% each, storm 9%.
- Reduced motion: the weather is drawn still and without lightning. `?weather=storm` (or clear, drizzle, rain, fog) still holds the look for screenshots.
- No save change.

### Card combat: combos and builds
Card fights had too few reasons to play one card before another or to build a deck round an idea. Three changes:
- **Payoffs scale with stacks.** Twist the Blade is +2 attack for each Bleed on the enemy (was +5 if it bled at all), Press the Gap +3 for each turn of Exposed it has left (was +4), Searing Brand 2 more for each Burn (was 6). Burn now loses a third each turn (rounded up) instead of half, so it is worth stacking too.
- **Follow-up**, a new keyword: a card with Follow-up is better if you have already struck this turn (a card that strikes, a spell, or the basic Strike). A card in hand glows gold while its Follow-up is in force, and the damage preview counts it. Six new techniques: **Press On** (common: Strike; Follow-up +3), **Momentum** (0 energy: Strike −2; Follow-up gain 1 energy), **Flowing Cut** (Strike twice −1; Follow-up draw), **Step Back** (Strike −1; Follow-up 4 block), **Killing Rhythm** (epic: Strike twice +1; Follow-up +5 on each and draw) and the spell **Echo** (3 damage; Follow-up 4 more). Press On is known from the start.
- **Picks lean towards your build.** Each card belongs to the builds its effects say (bleed, burn, expose, guard, flurry, spell, control, follow-up). A technique pick offers a card more often the more it shares with the techniques already in this expedition's deck, up to three times as often, so a run finds its shape. Gear cards don't count.
- Saves keep working: a battle saved mid-turn before this change has nothing struck yet.
- **Measured, not played:** in the battle lab (neutral bot, the starter deck), two Rend with two Twist the Blade now cost 0.8 health a fight against the bare deck (2.5 before), two Cinder with two Searing Brand 0.6 (1.5), two Find the Gap with two Press the Gap 1.8 (3.4), and four Slash 3.7. Two Press On with two Momentum gain 0.3. A payoff card without the cards that set it up is no better than before.

### Champions, and three more affixes
Above the elites there are now **champions**: a handful in each world (five to ten in the three worlds counted), none in the Inner Wilds. A champion has 1.8 times its usual health and **two** affixes, and the technique offered for beating one is **epic or better**.
- **Seeing one:** two gold rings and a crown on the map; tapping it gives "Champion Bear (Enraged, Warded)" and what each affix does. In a fight it is "Champion Bear", on a brighter plate with both affixes as tags.
- **Wakeful:** it can't be put to sleep or Staggered. No stalling it.
- **Hushed:** while it stands, your loud cards are twice as loud. A deck of spells pays for the fight on the map.
- **Rallying:** two more of its kind join the fight as it begins, already at half health. Only creatures that run in company rally (wolves, skeletons, adders, crows); a boar, a bear, a wisp or a husk never does. Flee and come back, and the same company is still there: no more come.
- **Vengeful answers at half strength** (it was its attack less 4), so the answer no longer outgrows what a big creature's own blows do.
- **Enraged stops at +5.** Without a limit, an enraged champion bear could not be beaten at all.
- **Plate tags are shorter** ("Enraged +1", "Vengeful ↩3"), so two fit; the whole sentence is in the enemy's label for screen readers.
- Saves from before this change are refused (save format 26).
- **Measured, not played:** against a deck built for it (spells, reach, a few rares) the battle lab's bots beat most champions every time, and a warded, wakeful bear nine times in ten. An **enraged, vengeful champion bear** is still beaten only 13% to 40% of the time: it is the hardest thing in the world short of the Hound, and may be too hard. The bots never use healing items and see one turn ahead. Hushed changes nothing a bot can see (its cost is the Wake).

### Elite enemies (first pass)
Some enemies are now **elites**: the same creature with half as much health again, one **affix** that changes what the fight asks of you, and a better reward.
- **Which ones:** about one placed enemy in five, a little more further out, and none within 12 hexes of the sanctuary. It is fixed by the world: the same wolf is an elite every expedition. The Wake's extra spawns, a scene's enemies and the Hound are never elite.
- **Enraged:** its attack grows by 1 after each of its turns. A slow, careful fight is a losing one.
- **Warded:** it starts behind 5 block and takes it up again after each of its turns. Break it (Guard Break, Unravel), go through it (Piercing Thrust) or outlast it.
- **Vengeful:** every card or Strike that hits it and leaves it standing is answered at once, whatever it is showing. Block first, strike with Reach, or use a spell.
- **The reward:** the technique offered after beating one is **rare or better**, and one you have not met if the ground can teach one (a tier further than a plain fight shows).
- **Seeing one:** on the map an elite stands in a gold ring with a gold gem over its health bar, whether or not it has noticed you. Tapping it names it ("Enraged Wolf (elite)") and says what its affix does. In a fight its plate is gold, with the affix first among its tags.
- **Aiming a spell or a blow with Reach** at a countering enemy no longer shows an answer that wouldn't come.
- An affix is idle while its enemy sleeps.
- Saves from before this change are refused (save format 25).
- For development: the battle lab plays elite matchups (`wolf!enraged`), and `battle-shot.mjs` takes `--elite affix|any` and `--map`.
- **Measured, not played:** in the battle lab the careful bot wins 78% against an enraged bear where it wins every time against a plain one, and playing every attack loses to a vengeful skeleton every time. Warded mostly makes a fight longer. None of this has been played by hand.

### Many more cards, and the wardens' craft
The card set goes from 27 to 97: 72 techniques (was 16), 13 gear cards (was 6) and 12 charged cards (was 5). Every gear card and technique has a honed form.
- **Spells.** A spell deals its own power, not your weapon's. Armor does not turn it, and a countering enemy does not answer it, so spells are the way through a parry. Most are **loud**: the fight's noise is added to the Wake when the fight is over, so magic is paid for on the map. Spell cards have a pale frame and a flame.
- **Burn** starts hard and halves each turn (Cinder, Kindle, Wildfire); Flare and Ember Storm set it off at once. **Sleep**: The First Verse, The Long Sleep and Sleep Dust put an enemy out for a turn or two, whatever it showed. The Hound will not sleep.
- **Lasting gifts.** **Might** (strikes deal more for the rest of the fight), **Focus** (spells do) and **Ward** (block that is not lost between turns).
- **Cards for a quiet turn.** Catch Your Breath, Bide Your Time, Plant Your Feet and Foresee give energy, cards or block at the start of your next turn: something to do while an enemy stands ready to counter.
- **New ways to build.** Break block (Guard Break, Unravel, Break the Line), set off Bleed (Rupture, Bleed It Out), punish Exposed (Press the Gap), stack block (Entrench, Stand Like Stone), pay in health (Grit Your Teeth, Blood Frenzy, Blood Price), heal by striking (Siphon, Hollow Out).
- **Reach.** A spear's Thrust, and Long Reach, are not answered by a counter.
- **New gear, each with its own cards:** the hatchet (Hack, Chop), the spear (Thrust, Set the Spear), the ash staff (Spark, Attune) and the warded cloak (Veil). They turn up where swords and mail do.
- **New charged cards:** Bandage, Throwing Axe, Ward Stone, Keen Oil, Lamp Oil, Sleep Dust and Thunderstone, found and craftable like the others.
- **Finding techniques.** A new game knows the common techniques of the body and three spells (Cinder, Stone Sign, Pull the Thread). After a fight won, the third technique offered is one you have not met, of a tier the ground allows; taking it learns it for good. Shrines, doors and the campfire still teach.
- Saves from before this change are refused (save format 24).

### Rarity, and a first balance pass
Every card is now **common, uncommon, rare, epic or legendary** (27, 34, 22, 9 and 5 of them).
- **On the card:** a gem at the top right in the rarity's colour (grey, green, blue, purple, gold), cut and glowing from rare up; the rarity named on the foot line and coloured along the bottom edge; a gold rim on a legendary. In the hand, where cards overlap, the cost coin wears the rarity as a ring. Screen readers hear the rarity with the card's name.
- **In what you are offered:** technique picks are drawn by rarity. In the Inner Wilds a common is thirty times likelier than a legendary, card for card; in the Deep Frontier five times. Epics need the Mid Wilds and legendaries the Deep Frontier to be found at all.
- **At the start:** a new game knows the 12 common techniques of the body and the three spells. Feint is now uncommon, so it is found, not known.
- **Two new legendaries:** Second Wind (free: heal 5, 2 energy, 2 cards) and The Unmaking (a spell for 3: break its block, then 18 damage). With A Thousand Cuts, The Long Sleep and Storm of Threads that makes five.
- **Ward costs more than block.** It was block that lasts at block's price. Stone Sign 5 → 4, Hush 3 → 2, Cairn 10 → 8, Stand Like Stone 6 → 5, Ward Stone 8 → 6.
- **Toned down:** Siphon 4 → 3 damage (it heals what it deals), Cinder 4 → 3 damage, Kindle Burn 6 → 5, Open a Vein Bleed 5 → 4, Plant Your Feet 6 → 5 block, Throwing Axe 3 → 2 uses.
- **Catch Your Breath** costs 1 and gives 2 energy next turn (it was free for 1: always right to play, so never a choice).
- **Brought up:** The First Verse costs 1 (was 2), The Long Sleep 2 (was 3), Storm of Threads 4 damage a hit (was 3), A Thousand Cuts −1 attack (was −2), Break the Line +4 (was +3), Shower of Sparks 3 damage (was 2), Blood Frenzy costs 2 health (was 3).
- **How it was measured:** `npm run sim:cards` adds two copies of each card to a plain deck and plays the same fights with and without it. It is a first pass by a bot that sees one turn ahead: cards that need a partner (Flare, Rupture, Focus) and what loudness costs on the map are judged by eye, not measured.

### Intents you can see
What an enemy meant to do was a small badge and a sentence to read. Now it shows in how the enemy stands, in a mark you can tell by its shape, and on your own health.
- **Enemies carry themselves for what they mean to do.** One about to strike steps out of the line towards you and tips forward; a heavy blow comes further out, larger and reddened, straining to go. A boar winding up draws back low and trembles. A wolf circling paces a loop with its flank to you. A parrying skeleton turns side on and goes cold and still. A wisp swells and brightens as it draws in light. A roaring bear rears.
- **A mark over each head, by shape.** A red blade pointing at you for an attack, larger the more of your health it would take, and beating when it is a heavy one. A steel shield for a counter or a guard. A green burst for an enemy off balance. An amber ring that fills as a wait runs out, with the turns left.
- **What it comes to, on you.** Over your own head is the total coming this turn past the block you hold, and the part of your health bar it would take is striped and pulsing. Play a Brace and it shrinks; cover all of it and the mark turns to a shield. A turn that would kill you says so.
- **Aiming at a countering enemy** shows what its answer would cost you, beside you, before you let go.
- **Plates say it in a few words** ("Charges · 15", "Parrying · answers 6", "Circling · takes +2"); the whole sentence is still read out to screen readers.
- With reduced motion the poses and marks are there and nothing moves.
- For development: `node tools/browser/battle-shot.mjs out.png skeleton,boar,wolf` screenshots a battle against chosen enemies.

### Fights that ask for a different turn (first pass)
Playing every attack and then whatever block was left won every early fight. This pass makes what an enemy shows matter.
- **Counters.** Some enemies take up a stance: a skeleton stands ready to parry, an adder coils, the Hound's hackles rise. While it shows, each card of yours that strikes it and leaves it standing is answered at once, on your own turn. The answer lands on the block you have, so block first and then strike, strike something else, or wait it out. Bleed doesn't set it off. The badge over the enemy is a steel "↩" with the damage.
- **Openings.** A wolf circling and a boar gathering itself are off balance: blows on them deal 2 more while they show it (a green "+2" badge). That is the turn to spend everything on attacks.
- **Heavier blows.** A boar's charge adds 4, not 2. A bear's roar adds 3. The Hound hits for 12.
- **Longer fights.** Every enemy has more health (a wolf 22, a boar 40, a skeleton 24, a bear 52, the Hound 70), so a pattern comes round more than once.
- **Block is worth its energy.** Brace gives 5 (honed 8), Hold Fast 10, Bulwark 12, Riposte 5, Steady Breath 4, Lunge 3 with its strike, Herbal Surge 4.
- **Two new techniques.** Shield Bash (known from the start): a strike that adds the block you hold. Low Guard (taught further out): 4 block and Stagger for a turn.
- **Measured:** `npm run sim:battles` fights each matchup with a bot that only attacks and one that reads intents. Before, the attack-only bot lost about a third of its health to a boar or a skeleton and always won; now it loses half to a boar, most of it to a skeleton (and one fight in seven), and three fights in four against a boar with crows.
- Saves from before this change are refused (save format 23).

### A scene arrives
- **The picture first.** When a scene opens, the place's picture fills the panel for a moment, then draws up to its place at the top.
- **Then the title, then the words.** The place's name and the scene's title show, and the scene's text comes in word by word at a reading pace, with a breath at each comma and full stop. The options arrive when the text is done.
- **Skip it any time:** a tap, a click or any key goes straight to the options, and chooses nothing.
- A scene that follows another in the same panel (going further in) starts at its title. Picks and outcomes are as before. With reduced motion a scene is simply there.

### Scenes with a face
- **Every scene has a picture.** At the head of the panel, the place you are at is painted as a dusk landscape: broken columns for ruins, a tent and its fire for a camp, a cave mouth, a chest on a rock, a shrine's stele with its rune alight, a waystone, an anomaly's crystals, a cairn by the road, a blade in the ground after a fight. The ridges behind it are the terrain's (trees, mountains, open water), and each place always looks the same.
- **The sky is the Wake's:** green dusk and stars while the land is Quiet, amber as it grows Restless, red at Breaking.
- **It moves a little:** a camp's fire flickers and throws sparks, runes breathe, mist drifts along the ground and fireflies rise. With reduced motion it is a still picture.
- **The place is named** over the picture ("Ruins · Fallen watchtower"), and each kind of place has its own colour for the panel's edge, rule and outcome.
- **Options are marked by what they are:** crossed blades where a fight is certain, a warning where a risk is named, a key where you have what it asks, a lock where you don't, a way out for leaving. Nothing the option's own words don't say is given away: a fight that only might happen is not marked.
- **Outcomes are coloured:** what you gained, what you lost, how the land stirred.
- On a phone held sideways there is no room for the picture; the place's name stays.
- **Taking a find goes straight on.** The screen that repeated what you had just taken ("You pack it away", then Continue) is gone: the tile you chose lights for a moment, the others fall back, and you are on to what follows or back on the map. The readout still says what you took. It is only shown when there is more to tell (a fight starts, or you fell).

### A larger, themed interface
- **Everything is bigger.** Text, buttons and panels are sized from the screen: the same as before on a phone, and up to about a third larger on a desktop monitor. Panels are wider (the sanctuary, the Pack, the Journal and the Map most of all).
- **One look throughout:** dark slate panels with a gold edge, serif headings over a fine rule, gold for the main action of each panel, and scrollbars to match.
- **Choices are large.** A scene's text is set like a page of a book, and each option is a tall button with its number, its risk and what it needs.
- **Picks are tiles, and cards are cards.** After a fight the techniques on offer are shown as the cards themselves, side by side; a find's choices (a relic, supplies, a charged card, a way further in) are tall tiles that say what kind of thing each is. On a phone they stack, each card beside its text.
- **The status panel:** health is a bar with its number on it, over the expedition and turn with Wait, and what you carry with the Pack. It pulses when health is low.
- **The Menu** (top right) replaces the Seed and Coords buttons: the volume, hex coordinates (which also show your own position), the world seed and the save. The volume slider left the side of the map.
- **The sanctuary has tabs:** Report, Insight, Workshop and Prepare, with Set out always in reach below. The report is in two columns on a wide screen.
- **Battles:** larger name plates, messages and action buttons; End turn is the gold button.
- Fix: loading into a battle no longer shows the "Welcome back" line as the battle's message.

### Motion
- **Panels arrive and leave.** Every menu rises into place as the map dims behind it, and sinks away when closed; its heading rule draws itself. The start screen and the sanctuary come in more slowly; a battle fades in over the map.
- **Scenes unfold.** A scene's text comes first, then its options one after another. A pick's tiles are dealt in, and a tile lifts towards the pointer with its card coming up out of it. An outcome's lines follow one another.
- **Small things answer.** Buttons lift under the pointer and sink when pressed, and the gold ones catch the light; Set out glows slowly. Tabs slide their page in. What you can do here pops up when it changes, and a new line in the readout settles in.
- **Bars fill.** Health and the Wake move to their new value instead of jumping.
- With reduced motion set, none of this happens: everything is simply there.

### Figures in 3D
- **You, the enemies and the places you find stand on the land in 3D.** Where the map is drawn with WebGL, the wanderer (cloak, pack, staff and a lantern that lights the ground round it), each of the nine enemies, the ruins, camps, chests, shrines, caves, waystones, anomaly hearts and the sanctuary's standing stones are low-poly models, lit by the same sun and casting shadows like the trees.
- **They show what has happened:** an emptied chest stands open, a spent camp's fire is out, a shrine's rune goes dark once read, an attuned waystone's bands glow, and a site with nothing left is dimmer.
- **They move like things in the world:** you face the way you last walked; an enemy that has noticed you turns to face you; creatures breathe, and crows and wisps hover. With reduced motion they hold still.
- **Nothing hides them:** trees and rocks keep clear of a place's model, and you and any enemy show as a pale outline where trees or a hill stand in front.
- **Battles too:** you and the enemies face each other on the ground you fight on, larger than on the map. A figure that is struck lights up and rocks back.
- The marks stay as before, now placed on the models: health bars above each enemy, its intent ring on the ground round it, a site's glint above it and the gold ring on the ground at its foot.
- Zoomed far out, and without WebGL (`?view=tilt`, `?view=flat`), the figures are drawn flat as before.
- For development: `tools/browser/gallery.html` shows every model on a strip of ground (`node tools/browser/gallery.mjs <out.png>` screenshots it).

### Recorded music
- **Three recorded tracks** are now the game's music. "Abandoned Camps" and "The Unresolved Fifth" take turns in normal play, each fading into the other as it ends. Once the Wake is past half (Restless and on), "The Wrong Victory" fades in over them, and the calm track waits where it was until the Wake is low again.
- The music button, and pausing when the page is hidden, work as before. The generated music is still there underneath: it plays until the first track has loaded, and if a track cannot be loaded.
- Tracks are fetched when first needed, so the game starts as quickly as before.
- **A volume slider** under the music button sets how loud the music and the battle sounds are. It is remembered.

### WebGL terrain
- **The main map's land is drawn in 3D.** Slabs of land with soil sides are lit by a low sun and cast shadows; forests are thicker, with pines and broadleaf trees that sway; mountains are broken rock with snow on the high peaks; water ripples, pales towards the shore and laps foam along it. Colours, heights and the fog are the game's own, and everything else on the map (sites, routes, enemies, you) is drawn as before, in the same places.
- **Storms** (`?weather=storm`) turn the light cold, lean the trees in gusts and roughen the water.
- **The map turns.** Drag with the right mouse button (or hold Shift and drag), twist with two fingers, or use the two new turn buttons, which step a sixth of a turn. Everything on the map turns with it and taps still land where you see them. The light stays put, so turning shows the shaded side of the hills and trees.
- **Battles are fought on the same ground.** The battle scene shows the land you are standing on in 3D, seen at the same angle as the map: a fight in a forest is in a clearing among the trees, one by the water has the water moving beside it. Cards, enemies and everything you tap work as before.
- **Faster to drag** when a lot of land is on screen.
- Where WebGL is not available the map is drawn as before; `?view=tilt` asks for that, and `?view=flat` still draws it flat. The Map dialog and battles are unchanged.
- Adds three.js (one vendored file; still no build step).

### Richer ground
- **Deeper colours.** Grass, forest floor and hills are darker, fuller greens; sand, rock and soil are warmer.
- **Earth under the land.** In the tilted view the sides of a slab of land show soil under the grass instead of a darker green.
- **More than one colour to a hex.** Lighter, darker, drier and lusher ground runs in bands through the hexes and on into the next, so the land reads as a landscape under the grid. This replaces the blobs that lay over hex edges.
- **Mountain ranges.** In the tilted view, peaks next to each other join: lower peaks stand between them, and peaks deep in the mountains are taller.
- **Grass in two greens.** Grassland has more clumps, some in the light and some in shade. Trees are darker and less blue.

### Varied ground
- **Colour drifts across the land.** Ground is lighter and darker in soft patches a few hexes across, and lusher or drier in wider sweeps, instead of each hex picking its own shade.
- **Patches lie over hex edges.** Pale and dark washes cross the border between two hexes of the same ground, on the map, in the Map dialog and under a battle. They never spill onto other terrain or onto ground not yet seen.

### The battle table
- **Battles fill the screen.** The fight takes the upper part, on ground that runs to the edges. Each figure has its name, a health bar and its statuses under it, and an enemy says what it will do.
- **Large cards, held in a fan.** The hand runs along the bottom edge: parchment cards with their cost, a picture, their text and their kind, overlapping and turned as cards are in a hand. A card you point at (or press, on a phone) comes up out of the fan, upright and larger.
- **Cards move like cards.** A dragged card leaves the hand, which closes the gap; it trails the pointer and swings and tilts with the movement. Lifted clear of the hand it glows when letting go would play it. A played card flies to what it was played on, then to the discard pile; new cards are dealt from the draw pile.
- **A card you can't afford can still be picked up.** It goes back, and the scene says why.
- **Energy and the piles are things on the table:** an energy orb and the draw pile to the left of the hand, the discard pile and the four actions to the right (in a row above the hand on a phone).
- Tapping a card and then an enemy still works, and so do the keyboard and the choice buttons. With reduced motion set, cards are simply where they belong.

### Card feel
- **Drag a card to play it.** Onto an enemy when there are several, or just out of the hand when there is only one thing it can do. Tapping still works, and so do the keyboard buttons.
- **Damage preview.** While a card is aimed or dragged, each enemy it could strike shows what it would take, with a mark when the blow would fell it.
- **Cards lift** when you hover, focus or aim them.
- **Floating numbers and a hit pause.** Damage, block, heals and statuses rise from whoever they land on. Your own blow holds for a moment first (longer for a heavy one). The enemies' acts play out one after another instead of all at once, and the scene stays for the last blow before a battle closes.
- **Sounds,** synthesised like the music: a different one for a strike, a heavy strike, a blow turned, block, a dodge, a heal, a status, energy, a draw, being hit, a roar, an enemy falling, and the end of a fight. The music button now switches both.
- **Frames:** techniques have a green edge; charged cards a gold double line with their uses as pips.
- With reduced motion set, nothing moves or waits; sounds still play if they are on.

### Mystery and pace: the wardens' script, going deeper, the camp
- **The wardens' script.** Nine marks: three for the rings of the land and six words. Some shrines carry an inscription you can copy into your journal; the journal shows it as marks and reads whatever you have since learned. Marks are learned for good at primer stones, from a translator's notes, behind a warden door and by the campfire.
- **Warden doors** in some ruins and caves show one mark and ask for three words. Four are offered. The right ones open it; wrong ones cost Wake and health and shut it until your next expedition. The answer is written somewhere else, in marks.
- **The lore holds back.** Eight fragments were rewritten so that none states why the land wakes. The pieces are still there.
- **Hints wait.** A kind of site shows only its general look from afar until you have opened two of that kind.
- **The land turns over.** Each new expedition, every site you had emptied has a 25% chance of holding a new scene. You are told how many changed, not which.
- **The Wake is in words.** The bar shows the band and whether it leans towards the next, and moves in steps. Route and Home costs read "a little", "some", "a good deal" or "a great deal" of Wake, with "into Restless" when a band would be crossed. Health costs stay exact. `?debug=wake` brings the numbers back.
- **Going deeper.** Ruins and caves have two or three rooms. After each, up to three ways on are offered by their look alone; each costs Wake and is a tier richer. Or you leave.
- **The camp.** A Make camp button, once an expedition: some Wake at once, then one of rest, honing a card, or learning a mark.
- **Not done** from the same list: anomaly fields that move, a map that grows unreliable, gear wear and quirks, route planning at the sanctuary, and a dash to the stone after a hold.
- Old saves are refused (save format 22).

### Combat rework: energy, statuses, new enemies and a deck that grows
- **Energy and a hand of 5.** Each turn you have 3 energy and draw 5 cards. Play as many as you can pay for, then press End turn; the enemies act only then. Strike and Use item cost 1 energy.
- **Block is a pool.** Block soaks up damage point for point until your next turn, and stacks. Armor still takes 1 or 2 off every blow, so it matters most against many small hits.
- **Statuses:** Bleed (damage at the start of the bearer's turn, 1 less each turn), Exposed (blows on it deal 2 more), Staggered (its blows deal 2 less). Enemies can make you bleed.
- **Keywords:** Exhaust (gone for the fight once played) and Retain (stays in hand at the end of the turn).
- **Five new enemies,** each with a pattern of its own: the adder (a bleeding bite), the crow flock (three hits a turn), the bear (roars and grows stronger), the wisp (two turns of warning, then a very heavy blast) and the warden husk (wards every enemy with block; guards ruins in the Mid Wilds and beyond). Bears and wisps keep to the Mid Wilds and beyond.
- **Patterns for the old ones:** a wolf attacks twice then circles; in a pack each enemy starts a step further along its pattern. The Hound mauls every third turn, which makes you bleed.
- **Techniques:** 14 new cards that are not gear. After every fight won you may take one of three into your deck for the rest of the expedition. Six are known from the start; the other eight are learned for good at certain shrines and camps, and can turn up from then on.
- **Honing and cutting:** new scenes at shrines, camps and caves let you hone a card (every copy becomes its better form, shown as "Slash+") or cut one out of your deck (never below 6 cards). The Pack dialog lists your deck.
- **The run deck ends with the expedition,** whether you return or fall. What you keep is the wider pool of techniques.
- **Six new relics** that shape a deck: Twin Fang, Coal Heart, Red Thread, Standing Stone, Crow Feather and Whetted Shard, each with its catch.
- **Numbers:** enemies have about twice the health they had and hit harder, since you now play about three cards a turn. The starting kit gives 10 cards (Slash ×4, Lunge, Brace ×4, Sidestep). Charged cards cost 0–1 energy and were strengthened to match.
- **Balance, roughly tuned:** in a short simulation (4 seeds × 4 expeditions) the cautious player lost 6% of expeditions, the greedy 19% and the rusher 50%. A lone enemy costs 1–6 health with the starting deck; a pair costs 7–16. W14 still owns the fine tuning.
- Not done: choosing a starting loadout at the sanctuary.
- Old saves are refused (save format 21, battle save version 7; the enemy layout changed).

### Combat is just combat: no arena
- **A battle has no positions any more.** No hex arena, no stepping, no reach, no cover and no edge to flee from: it is you against a line of enemies. Every card can strike any enemy, and every enemy that means to strike you does.
- **Intents carry the fight.** Each enemy shows what it will do next, with the damage. A wolf attacks every turn. A boar gathers itself (nothing), charges (attack +2), then attacks, and round again. A skeleton guards and attacks in turn. A hurt wolf sometimes guards.
- **Cards:** Lunge is now a strike with +1 defense. Sidestep makes the next blow against you this turn miss altogether (best against one big hit; Brace is better against several). Cleave and Whirlwind strike every enemy. Piercing Thrust and Fire Flask no longer have a range, and Fire Flask's splash hits every other enemy.
- **Basic actions:** Strike, Use item and Flee. Step is gone. Flee works from anywhere, but the enemies do what they show first, so a blow may land as you go (and can defeat you). A Smoke Bomb still gets you away at once, which is now what it is for.
- **The Wake's longer boar charge** (Restless and up) is a harder charge in battle: +1 damage.
- **The scene** shows you and the enemies in a line on the ground you are fighting on, each with its intent; tap an enemy to target it.
- **The simulation's fighter** was rewritten for the new rules. In a short run (4 seeds × 4 expeditions) fights came out deadlier than before: cautious 13% of expeditions lost (was 0%), greedy 44% (was 25%). Numbers are untuned; W14 owns that.
- Old saves are refused (save format 20, battle save version 6).

### The larger world
- **The world is bigger:** radius 85 instead of 40, about 4.5 times the land. The Mid Wilds now start 25 hexes out and the Deep Frontier 55, so reaching the far side of the map is a real undertaking, and attuned waystones matter for getting there.
- **Broader land:** lakes, ridges, forests and rivers are about half as wide again, so a region takes a while to cross.
- **A natural edge:** the map ends in open sea, or a wall of mountains where the land runs high, instead of a void. Not even the Raft or the Picks get you through it.
- **More to find further out:** waystones 1/3/4 by tier (was 1/2/2), anomaly fields 2/5/8 (was 2/3/4), gated sites 0/2/3 (was 0/1/2).
- **Travel you can see:** a walk steps every 220 ms (was 100), and the wanderer glides from hex to hex with a small footstep; the camera glides when it recentres. Reduced motion keeps the snap.
- **Fading fog:** in the world view, hidden hexes now dim ring by ring and vanish four rings past the mapped ground, instead of the whole hidden map showing as dark slabs.
- **Zoom:** the world view zooms out to 0.6 at most (was 0.4); the Map dialog is the overview.
- Old saves are refused (save format 19).

### W13: Research and tools
- **The Workshop** on the sanctuary screen: seven research projects, each needing specific things brought home. What you have of each need is shown against it, and research is done between expeditions, like crafting.
  - **Climbing rope** (6 wood, 1 lore fragment read) opens "climb" options.
  - **Lantern** (4 stone, a Hollow light sample) opens "in the dark" options.
  - **Filter mask** (6 herbs, a Mirefog sample): Mirefog still hides you but no longer hurts.
  - **Raft** (10 wood, a Drift sample): deep water can be crossed (move cost 3).
  - **Climbing picks** (8 stone, the rope, 4 lore read): mountains can be crossed, slowly (move cost 4).
  - **Ward charm**, two levels (6 wood and 4 stone; then 8 stone, 4 herbs and 3 lore): the Wake from travel goes down 15% per level.
  - **Relic case**, two levels (2, then 4 relics known): one more relic slot per level.
  - Materials and samples are used up. Lore, research and known relics are only needed, not spent. Tools and research are kept through death.
- **Studies:** a relic you carry whose catch you don't know can be studied to learn it (you keep the relic). An anomaly sample can be studied to learn its kind (the sample is used up), with a journal entry.
- **Samples:** four new items, one per anomaly kind. Every anomaly heart gives its kind's sample (fill a flask, take a shard of the light, a jar of the current, a vial of fog), and the materials reward pick now offers one.
- **Tool options:** new options for every tool: a lantern passage behind the bone pile, roping down to the crystal vein's glow (a Hollow light sample) and up the tower stair, poling a raft into the drowned chapel, climbing into the collapsed hall with the picks, and searching the Mirefog heart behind your mask. Options needing a tool name it ("Needs Filter mask").
- **Gated sites:** one place in the Mid Wilds and two in the Deep Frontier stand out in deep water (a shrine) or among mountains (a cave), at least two hexes from anywhere you can walk without tools. Only the Raft or the Picks gets you beside them, and their reward picks draw from the next tier out.
- **Insight** is now earned by discovery only: places found (5), sites opened (3, was 2), lore fragments read (8), anomaly kinds studied in the field (6) and tiers reached (5). Hexes mapped and enemies defeated no longer earn any.
- The readout says when a tool lets you cross a hex ("move cost 3 with your raft").
- Fix: a long note on a Pack, Prepare or Workshop row no longer squeezes the row's text into a narrow column.
- **Saves:** format 18 (research, and the Wake carried in fortieths so the Ward charm's 15% can be counted). POI layout version 3 (gated sites). Older saves are refused.
- Tests: `tests/research.test.js` (10 tests); the browser check researches the rope on the sanctuary screen.

### Music
- **Everwake has its own music**, composed by rule and synthesised in the browser (no audio files). A soft pad, a bass and a bell-like melody with a long reverb, in 4-bar phrases that resolve. Each world has its own melodies.
- It follows the game: warm and slow in the sanctuary; on an expedition the key darkens and the tempo rises with the Wake's band (Dorian, then Aeolian, then Phrygian at Breaking), with a low heartbeat from Surging; faster with drums in a battle. Moods change at the next bar.
- A **music button** (♪) joins the view buttons; on or off is remembered. It starts on your first tap or key press (browsers block sound before that), is off by default if you prefer reduced motion, and pauses while the tab is hidden. On a landscape phone the view buttons are now two columns.
- The melody bells are softer: they stay at or below A5, with gentler overtones, a slower strike, a low-pass filter, and higher notes played quieter.
- Tests: `tests/music.test.js` (3 tests).

### W12: Leads, lore and remains
- **Lore:** the story of the land comes in ten numbered fragments: the order of wardens who put the land to sleep, and the Corran Company, who went to find out why it is waking. Nine can be found now, in five unique scenes (Wren Hale's camp in the Inner Wilds, a paymaster's desk in mid ruins, two shrines and a cave mouth deep in) and at lead sites; the tenth belongs to the set piece still to come. Each fragment is written in your journal, and lore read counts as knowledge for event options.
- **Leads:** some scenes give a lead, a note or a reading that points at a place. A dashed search circle (radius 3) appears on the map, and the place is hidden somewhere inside it. Come within a hex of it and it shows (a walk stops there); **Search** it to open its scene, which holds more than its tier usually gives: lore, a blueprint, a relic pick or the next lead. Four leads now, in a chain from Wren Hale's torn page to his last camp.
- **Your remains:** when you fall, the pack and relics you had stay where you fell (not the pouch). On a later expedition, step beside them and **Take back** everything. A newer defeat replaces older remains.
- **The sanctuary** lists your open leads and your remains, with where they lie, before you set out. The Map dialog shows the circles too.
- Leads, lore and remains are kept through death.
- **Saves:** format 17 (lore, leads and remains). Older saves are refused.
- Tests: `tests/leads.test.js` (10 tests).

### W11: Anomalies and probing
- **Anomaly fields:** two to four in each tier, 3–7 hexes each, of four kinds. **Drift** pushes you one or two hexes along its current. **Stillwater** keeps every enemy out, but each step inside adds 3 Wake. **Hollow Light** maps the land within 6 hexes and draws every enemy within 8. **Mirefog** hides you from enemies (even the Hound), but every 2 steps in it cost 1 health. From Surging every field grows by one ring.
- **A shimmer** marks a field you haven't understood yet, once its heart is seen or sighted (from 4 hexes). **Studying** a kind, at a field's heart or the first time its rule catches you, shows its fields' hexes for good, writes it in the journal, and makes routes go round them.
- **Throw a stone:** select a hex within 3 and throw a stone at it (1 stone, a turn, no Wake) to test whether it is field ground.
- **Each field's heart** has a scene of its own: the still pool that heals you, relics where the currents meet, caches in the light, and the richest relics in the fog.
- **New relic:** the **Glass Moth** shows every field's exact hexes (catch: every leg of travel adds 1 Wake).
- **Saves:** format 16 (anomaly knowledge). Older saves are refused, and the world's places change (anomaly hearts are new).
- Tests: `tests/anomalies.test.js` (10 tests).

### W10: The Hound
- **The Hound** comes for players who stay out too long. Once per expedition, when the Wake reaches Breaking (100), it appears at the edge of your sight and starts hunting. It moves every turn, never gives up and is stronger the deeper it is. It can't follow you onto sanctuary ground, but it waits outside.
- **Killing it** is possible but costly. It drops a relic and sets the Wake back to 85, which buys a little time. The usual answer is to run for a waystone or the ward.
- **New relics:** the **Iron Seed** (6 more maximum health; catch: each expedition starts at Wake 15) and the **Still Hourglass** (opening a site adds no Wake; catch: the Hound comes at 80).
- Tests: `tests/hound.test.js` (7 tests).

### The tilted view is the default
- The main map is now drawn with the tilted view. `?view=flat` brings back the flat view. The Map dialog stays flat.
- `npm run check:browser` checks the tilted view; `EVERWAKE_VIEW=flat` checks the flat one. Both pass.

### W09: Waystones and the hold
- **Waystones** stand on high ground: one in the Inner Wilds and two each in the Mid Wilds and the Deep Frontier. They are sighted from 8 hexes (10 from hills) and drawn as a tall stone with a ring that glows once attuned.
- **Activating** a waystone starts a **hold**: a battle on the stone that lasts 6 turns while enemies arrive in waves, one wave in the Quiet and one more for each band (Breaking: five). The battle shows "Hold the stone: turn 2 of 6 · 2 more to come". Hold it, and the stone carries you home with everything you carry. Flee, and the hold is over and you stay out.
- **Attuning:** the first activation attunes the waystone for good, even through death. The sanctuary screen then has a **Set out from** list: the sanctuary, or any attuned waystone, starting at Wake 10.
- Waystones are never used up, and activating one adds no Wake of its own.
- **Saves:** format 15 (attuned waystones, and a hold under way). Older saves are refused, and the world's places move (waystones are new), so start a new world.
- Tests: `tests/waystones.test.js` (11 tests): placement, wave counts and timing, the hold's battle rules and save, activating and extracting, fleeing, attunement, set-out and saves.

### W08: Events for every site type
- **Camps, chests, shrines and caves** now open a scene with choices, as ruins do: 6 camp, 5 chest, 6 shrine and 6 cave events, spread across the Inner Wilds, Mid Wilds and Deep Frontier. Camps are about food, rest and other people’s leftovers; chests about getting them open; caves about the dark; shrines about the order that put the land to sleep.
- **Deep Frontier ruins** have four events of their own (the drowned chapel, the ossuary, the collapsed hall, the beacon) instead of their find table.
- **Shrines:** reading one is still how you map the land around it, now as one option among others: rest, a blueprint, a relic, or quieting the Wake a little.
- **Travel events:** the pool has 16 (was 7): more gifts in the Quiet, more hazards from Stirring, and two hostile ones at Breaking that only offer costs to choose between.
- **Fix:** a battle in tight terrain could leave the player with no action at all. Boxed in, with nowhere to step and no enemy beside you, you can now always flee.
- Tests: W08 coverage and scene tests (`tests/sites.test.js`), the travel pool at Breaking (`tests/travelEvents.test.js`), the boxed-in battle (`tests/battle.test.js`); tests of the find tables use `tests/helpers/findsOnly.js`.

### Prototype: tilted view and storm (URL flags, visual only)
- **`?view=tilt`** draws the main map with a tilted camera: thick slab tiles with sides, standing trees, rocks and snow-capped peaks, and water as one surface below the land, shaded from shallows to deep water, with ripples and foam along the shores. Unknown ground is a low dark slab, so the fog still hides the terrain. Tapping accounts for height, and pans and pinch zooms follow the tilt. The Map dialog keeps the flat view.
- **`?weather=storm`** adds a storm over the map on its own canvas: dark sky, drifting cloud shadows, mist, rain and lightning, at 30 frames a second, paused behind dialogs and still with reduced motion. With `?view=tilt` the land turns colder, trees and grass lean and the water is choppier. No effect on play.
- Both can be combined (`?view=tilt&weather=storm`). Without them nothing changes.
- **Moving water and trees** (`?view=tilt`): the water now ripples, glints and laps foam at the shores, and trees sway, each on its own beat (harder and gustier in a storm). Forests mix pines with round broadleaf trees; dense forest stays dark pines; trees cast soft shadows. The water's depth colours blend more smoothly. Water, trees and weather have their own canvases and redraw about 20 times a second (30 in a storm), so the map itself still only redraws when something changes. All of it holds still with reduced motion.
- Tests: new `tests/tiltView.test.js` (11 tests) and `tests/weatherArt.test.js` (1 test).

### Clean-up: documentation for the new direction
- **Removed** docs the exploration rework made obsolete (all in git history): `docs/EXPEDITION_DECK.md`, `docs/EXPEDITION_REWORK.md`, the finished gameplay task files (`docs/gameplay/`), the finished prototype task files (`docs/tasks/00–13`) and the old `docs/README.md`.
- **Kept decisions:** the gameplay review decisions still in force moved to `TECHNICAL.md` → "Standing decisions" (same numbers), and code comments now cite them there.
- **Rewritten:** `GAME_DESIGN.md` describes the Wake, sites, events, relics and research instead of stamina, nights and threat. The roadmap folds G01–G15 into one line, and the README describes the game as it plays now. TECHNICAL.md drops the notes on the removed on-map combat actions.

### W07: Travel events and auto-walk
- **Travel events.** Every 6 move-cost of new ground (12 on walked ground, none on sanctuary ground) there is a check: 15% plus 1% per 4 Wake. A hit opens a short scene where you stand and stops the walk; the rest of the route stays planned. Opening one adds no Wake; its options may. Seven starter events (`src/data/events/travel.js`): a hurt traveller, a light in the grass, a cairn, fresh tracks, a fallen traveller, and from Stirring two hazards (something pacing you, a grave wind). W08 writes the full pool. Events met this expedition aren't met again while others fit.
- **Auto-walk.** Tapping a sighted site twice now walks all the way: each leg goes to the edge of your map nearest it, and the walk carries on as the fog lifts until the site is in reach. After a stop, one tap on the site walks on. Steps are quicker (100 ms).
- **Leg interrupts.** A walk also stops when the Wake crosses into a band, and past Breaking it halts before a step that would take the last of your health ("Halted after …"). A step by hand still can.
- Fixed: after a stop, the readout named the terrain of a sighted site's unmapped hex. It now names the site.
- **Save format 14:** the expedition's travel checks and the events met, and travel scenes (`travel: true, key`).
- Tests: new `tests/travelEvents.test.js` (10 tests; 428 in all). The browser check gains an auto-walk flow and a travel scene reopened on load.

### Clean-up: less compatibility and testing while the game is early
- **Saves:** only the current format (13) loads; an older save is refused with "start a new world". The migrations for formats 5–12 are gone, along with older versions of the map memory, world changes, enemy and battle save parts. Save checks now only stop a damaged save from crashing the game. Old report rows (days, nights, stamina, ambushes) are gone.
- **Browser check:** `npm run check:browser` is now a smoke test (about 280 lines, down from about 2,500): layout, a step, Wait, a route, a reload, a ruins scene, a battle, the dialogs, Return and Set out, on four viewports. It checks that things happen, not exact text.
- **Tests:** compatibility, corruption and fuzz tests for saves are gone, and the per-module text tests are replaced by `tests/text.test.js` (a few checks per module). 418 tests.
- **Docs:** `TECHNICAL.md` drops the notes on removed systems (the movement deck, stamina, nights, threat).

### W06: The Wake
- **One clock.** The Wake replaces stamina, fatigue, days and day parts, hunger, nights, camping and threat. It starts at 0 on every expedition and only rises: +1 per 4 move-cost onto new ground, +1 per 8 on walked ground (counted in eighths, so short hops add up), +3 for opening a site, +2 for a battle won, +4 for one fled, +1 per Gather. Nothing costs Wake on sanctuary ground, and nothing is ever refused for it. Waiting neither raises it nor lowers it.
- **Bands.** Quiet (0–24) is the world as generated. Stirring (25): enemies notice you from 1 hex further. Restless (50): an extra beast appears beyond sight after each site (wolves in pairs), boars charge from further, and skeletons leave their ruins. Surging (75): enemies hit 1 harder. Breaking (100): finds from sites are doubled, and every step costs health (1 per 4 move-cost, 1 more per 10 Wake above 100). Health at 0 from the Wake is a defeat ("fell to the Wake"). Crossing a band is said in the readout and flashes the bar.
- **The Wake bar** replaces the stamina bar: the Wake with marks at each band and a colour per band, and the Home estimate ("Home +6 Wake", and past Breaking "· −9 health"). Route previews show their Wake and, past Breaking, their health cost. The HUD line reads "Expedition 2 · turn 14".
- **Gone:** the Camp button, the camp screen, the nightfall prompt, supper and hunger, night ambushes, and the Endurance upgrade (a save that owned it gets its insight back). Scavenger now means a Gather raises no Wake. Food and rations only heal.
- **Ruins scenes** weigh time and noise: a clatter at the sentry, sitting in the garden, shoring up the tower stair and taking both from the vault add Wake. Kneeling at the cold altar takes 3 away.
- **Reports** show the peak Wake instead of days, nights and stamina; older reports keep theirs. Journal entries are stamped with their turn, and exported saves are named by expedition.
- **Save format 13:** the Wake (`wake`, `wakeCarry`, `hurtCarry`) and the tally's `peakWake`. Older saves load: an expedition under way is ended as a return (the pack is kept; a battle or scene under way is dropped), and Endurance is refunded.
- **Debug:** `?debug=calm` (in place of `?debug=stamina`) puts the Wake back to 0 after every turn.
- The simulation turns home by the Wake (cautious when it would reach home at 60, greedy at 100, the rusher at 110 or when the way back costs too much health). First numbers: cautious visits 5 sites and never reaches Breaking, greedy reaches it on half its expeditions. Tuning is W14's.
- Tests: new `tests/wake.test.js`, `tests/bands.test.js` (from the threat tests) and `tests/wakeRoute.test.js` (from the stamina route tests); `tests/progression.test.js` rewritten for the Wake; the stamina and night tests are gone (444 in all). The browser check's stamina, camp and ambush flows are replaced by one Wake flow.

### W05: Sighting and hints
- **Sites are seen from afar.** Ruins from 8 hexes (10 when you stand on hills), camps and shrines from 6, caves from 5, if no dense forest or mountain is in the way. Chests are still found only when their hex comes into sight. A sighted site is pinned in the fog as a faded glyph in a dashed ring. The land around it stays unknown.
- **Hints.** Sighting a site says what it looks like: a ruins' line comes from its event ("Something stands very still in the gateway."), and other sites have a line per type ("A pale stone.", "A cold hearth." once a camp is used). The hint also shows when you inspect the site. A site's event is now drawn when you discover it, so the hint is true.
- **Route towards a sighted site.** Tapping one previews a route to the edge of your map nearest it, with its stamina cost. Tap again to go.
- Sighting a site interrupts travel and is written in the journal ("Sighted …").
- Tests: new `tests/sighting.test.js` (8 tests); the discovery tests follow sites being seen earlier.

### W04: Reward picks and relics
- **Pick 1 of 3.** A scene's find is now a choice. A satchel offers a heal, supplies and a charged card; a cache offers supplies, a card and gear; a reliquary offers two relics and a card; materials offer wood, stone or herbs. You can also take nothing. The panel says what each choice does and warns when your pouch is full.
- **Relics.** Four of them, each with a catch: the Hollow Coin (finds offer a fourth choice; the first fight of each expedition brings one more enemy), the Weeping Stone (+2 health after each fight; you can't flee), the Thornknot (enemies that strike you take 1; herbs and potions heal half) and the Ember Tooth (charged cards you find have one more use; lose 1 health after each fight, never below 1). A catch shows as "???" until it first applies. After that it is known for the rest of the world.
- **Slots.** Two relics can be slotted. A found relic takes a free slot, else it is carried. Slot or unslot them in the Pack (no time passes). Relics are kept on a return and lost on a death.
- The sentry's iron box and the cold altar's offerings are now reliquaries.
- **Save format 12:** relics carried and known, a battle's relic rules (battle version 4), a scene paused on a pick, and sighted sites (map memory version 3). Format 11 saves load.
- The simulation takes a heal from a pick when hurt, else the first choice.
- Tests: new `tests/relics.test.js` (14 tests), plus a pick save test in `tests/sites.test.js`. `npm run check:events` now takes a pick in the real ruins scene.

### W03: Ruins events
- **Ruins hold scenes now.** Searching ruins in the Inner and Mid Wilds opens an event instead of rolling a find: eight scenes (`src/data/events/ruins.js`: the cellar stair, the sentry, the walled garden, the dry well, the cold altar, the tower stair, the trapped wolf, the sealed door and its vault). Each puts two to four options in front of the player: a find against the map, health against safety, a fight for a better find, or giving up wood, food or a potion for something else. Tool options (Rope, Lantern) are shown greyed for research to come.
- **How a site gets its event** (`src/systems/sites.js`): drawn by seed the first time the ruins are searched, and recorded in the world. Events met this expedition aren't drawn again while others fit. One search spends the ruins; the scene can't be left unanswered, and only its options are accepted until it ends. Taking an option isn't a turn.
- **Effects in play:** items given and taken, heal (up to full), damage (a defeat at 0), rewards, charged cards, blueprints, the land mapped around the site, an enemy appearing beside it, a battle (win it and the rest of the outcome follows; flee and it's lost) and follow-up scenes. Until W04, a reward is one roll of the ruins' find table. There's no Wake yet (W06), so options are weighed by health, fights, the pack and the map.
- **The panel** tells what an outcome actually did (a heal capped at full, a card left behind when the pouch is full), says **Fight** when a battle follows, and reopens on a reload mid-scene. The readout and the journal record the scene.
- Deep Frontier ruins, and ruins already searched in an older save, keep their find tables.
- **Save format 11:** the event of each site (world changes version 3) and the scene under way. Format 10 saves load unchanged.
- The simulation takes the first option it can (a safe one when hurt), until W14 tunes it for events.
- Tests: new `tests/sites.test.js` (12 tests; 442 in all). `npm run check:events` now also plays a real ruins scene (open, reload, outcome, readout, a fight) on a desktop and a phone viewport.

### W02: Event panel
- **Event panel** (`src/ui/eventPanel.js`, text in `src/ui/eventText.js`): a modal scene with the event's title, text and every option. An option the player can't take is greyed and dashed, with what it needs ("Needs Rope", "Needs 12 health (you have 8)"); it stays focusable, and taking it only says what it needs. A gamble shows its risk in words. After a choice the panel shows the outcome's text and what it did, then **Go on** (a chain to a follow-up scene) or **Continue** (the scene ends).
- **Keyboard and touch:** 1–4 take an option, arrow keys move between them, Enter or Space take the focused one; Escape goes on from an outcome but never leaves a scene unanswered. Options are full-width buttons at least 44px tall, in two columns on short landscape phones.
- **Preview:** `?debug=event` opens the panel on two sample events (`src/data/debugEvents.js`) when the page loads. Nothing is applied to the game. Events still don't appear in play until W03.
- Tests: new `tests/eventText.test.js` (9 tests; 430 in all). New browser check `npm run check:events` (keys, taps, chains and layout on the four standard viewports).

### W01: Event engine
- **Design:** `docs/EXPLORATION_REWORK.md` is approved, and its tasks (W01–W14) are in the roadmap.
- **Event data and checks** (`src/data/events.js`): the shape of a site event (options, requirements, risk, weighted outcomes, effects, follow-up chains), with checks that refuse a malformed event or set at load. The game's event set is empty until W03.
- **Event engine** (`src/systems/events.js`): draws a site's event by site, tier and Wake (unique events once per world, no repeats within an expedition while others fit), lists each option with what it still needs, and resolves an option to its outcome. It is seeded and has no side effects.
- Nothing changes in play yet: W02 adds the event panel and W03 the first ruins events.
- Tests: new `tests/events.test.js` (12 tests; 421 in all).

### G15: Simulation and tuning pass
- **Expedition simulation:** `npm run sim` plays 50 seeded worlds × 6 expeditions with three strategies (cautious, greedy, frontier-rusher) through the real game, and reports nights, hexes mapped, new hexes per day, depth, defeats and their causes, charges, and insight. Options: `--seeds`, `--expeditions`, `--strategy`, `--spend free`, `--json`. The output is the same on every run.
- **Tuning:** the battle pouch holds 2 cards to start (was 3), Piercing Thrust costs 3 wood and 3 stone to craft (was 2 and 2), Herbal Surge costs 4 herbs (was 3), and each distance tier reached earns 5 insight (was 8). Everything else stays as drafted. The *draft* marks in `EXPEDITION_REWORK.md` are closed, and its status is Built.
- **Fix:** a battle starting in a cramped arena (a spit of shallow water in a lake, with no free open ground nearby) no longer crashes the game. A fighter stands in the shallows instead.
- **Saves:** a save from this branch with 3 cards in the pouch and no Bandolier is now refused ("the pouch holds more than 2 cards").
- Tests: a cramped-arena test, and the crafting, pouch and progression tests follow the new values (409 tests). The browser check passes on all four viewports.
- Not yet done: the manual playtest (three expeditions in the browser on desktop and portrait phone, including a death and a return with crafting).

### G14: Upgrades, report and save checks
- **Endurance** (new upgrade, 3 levels, 30 / 60 / 100 insight, draft): +4 stamina every day per level. Day 1 starts higher, and each dawn takes fatigue from the higher figure.
- **Bandolier** (new upgrade, 2 levels, 35 / 70 insight, draft): the battle pouch holds one more card per level. The room is there at once, so you can craft into it before setting out.
- **Scavenger** still adds to every gather, and now also makes a Gather cost 2 stamina instead of 3, at any level. Survivor, Cartographer and Pathfinder are unchanged.
- The sanctuary shows the new effects ("+4 stamina a day", "+1 card in the pouch", "+1 per gather, Gather costs 2 stamina"). As before, every upgrade is in force from your next expedition.
- **Report:** new "Stamina spent" and "Charged cards used" ("Whirlwind ×3, Fire Flask ×1") rows, and the Battles row counts night ambushes ("2 won · 1 night ambush"). Older reports show the rows they had.
- **Insight for going deep:** +8 insight (draft) for each distance tier beyond the Inner Wilds you reach, shown as "depth" in the breakdown. Nights earn no insight, so a safe camp in the ward can't be farmed.
- Ending an expedition now clears fatigue and hunger as well as threat.
- **Saves:** format 10. A save is refused, with its reason, if it holds more stamina than the day, a day beyond what your upgrades allow, a pouch beyond its capacity, or between expeditions a battle, a pending dawn, threat or fatigue. **Saves from before the battle scene (formats 1–4) no longer load**: start a new game. Format 5 saves (the version on `main`) and later still load.
- **Clean-up:** `deckTuning.js` is now `expeditionTuning.js`, and `stride.js` / `strideText.js` are `stamina.js` / `staminaText.js`.
- `docs/GAME_DESIGN.md` now describes the stamina, night, battle and crafting loop.
- `?debug=stamina` (testing aid): refills the day's stamina after every turn. The browser check uses it for flows about other things.
- Tests: new `tests/progression.test.js`, including saves from every stage and a fuzz pass over the new checks (408 tests in all). The browser check runs with the new upgrades, report rows and save rules on all four viewports.

### G13: Sanctuary crafting
- **Prepare before you set out:** the sanctuary screen has a Prepare section above Set out. It lists every blueprint you know, with the card's uses, its cost against what your pack holds ("1 / 1 wood · 2 / 2 herbs"), and a Craft button. Crafting takes the materials from your pack and puts a fresh card in your pouch at full uses: "You craft a Smoke Bomb (1 use) from 1 wood and 2 herbs · it is in your pouch". It takes no time and is saved at once.
- The button is disabled, with the reason, when you lack materials ("need 1 herbs") or the pouch is full. The pouch is shown below it ("Pouch · 2/3 cards"), with a Drop button per card to make room.
- Crafting happens only between expeditions, so materials must be carried home: another reason to return rather than fall.
- **Report:** the next expedition's report lists what you crafted before setting out ("Crafted before setting out").
- **Saves:** format 9 (with G12) keeps the cards crafted since the last expedition ended.
- Tests: new `tests/crafting.test.js` (394 tests in all). The browser check stages a return with herbs and wood, crafts a card by keyboard (desktop) or touch (phones), checks a disabled card, drops one, crafts another and sets out with both in the pouch, on all four viewports.

### G12: Card loot and blueprints
- **Charged cards in the world:** ruins, camps, chests and caves can hold a charged card. Tier 1 cards (Herbal Surge, Smoke Bomb) can turn up anywhere, tier 2 (Piercing Thrust, Whirlwind) from the Mid Wilds out, and the Fire Flask only in the Deep Frontier. Skeletons sometimes carry a Smoke Bomb. Find tables are version 3, so finds in places not yet searched change.
- A found card goes into your pouch at full uses: "You find a Herbal Surge (2 uses) · into your pouch". With the pouch full you leave it: "You find a Fire Flask · your pouch is full, so you leave it". Drop a card in the Pack dialog to make room.
- **Blueprints:** lasting recipes for charged cards, kept through defeat. You start knowing Herbal Surge and Piercing Thrust (draft). About one shrine in three teaches one you don't know, from its tier and below, and Deep Frontier ruins rarely hold one: "You learn to make Smoke Bombs". With nothing left to learn, they give nothing. The Journal records each blueprint and where you learned it.
- **Report:** new "Cards found" (and left behind) and "Blueprints learned" rows.
- **Saves:** format 9 adds the blueprints you know and the card tally. Older saves know the two starting blueprints.
- Tests: new `tests/loot.test.js`. The browser check finds a card on a fixed seed, leaves one behind with a full pouch, and reads a shrine that teaches a blueprint, on all four viewports.

### G11: Battle pouch and charged cards
- **Charged battle cards:** scarce, strong cards with 1–3 uses each, carried in a **pouch** of 3 cards (draft) beside the gear cards that never run out. The draft set (all drafts):
  - Herbal Surge: heal 4 and +2 defense (2 uses);
  - Smoke Bomb: flee from any hex (1 use);
  - Piercing Thrust: reach 2, +1 attack, ignores defense (3 uses);
  - Whirlwind: every enemy beside you, +1 (2 uses);
  - Fire Flask: reach 3, +2, and 1 damage to each enemy beside the target (1 use).
  Each card also has a tier and a craft cost, ready for G13.
- **In battle** each pouch card is shuffled into the draw pile as its own card. Each play spends a use. With uses left it comes round again in the same fight. At 0 it is gone: "Fire Flask is spent". When the battle ends, the pouch keeps the uses left. The hand shows them on the card and in its name ("Whirlwind · 2 uses"), with a gold edge.
- **Endings:** a defeat loses the pouch with the pack. A return keeps it, uses and all. A new game starts with an empty pouch.
- **The Pack dialog** lists the pouch ("Pouch · 2/3 cards"), with a Drop button per card. Dropping takes no time and is saved ("You drop Whirlwind · 2 uses").
- **Fix (landscape phones):** carrying more (food from a battle, say) made the inventory line long enough to push the Pack button under the stamina bar, where it couldn't be tapped. On short screens the Pack button now comes before the inventory line.
- **Testing aid:** `?debug=pouch` fills the pouch on a new game (Fire Flask, Whirlwind, Herbal Surge). G12 and G13 add the real ways to get cards; it stays as a testing aid.
- **Saves:** format 8 adds the pouch, and a battle under way saves each card's uses. Older saves load with an empty pouch. Unknown cards, impossible uses, an overfull pouch and a battle that doesn't match the pouch are refused.
- Tests: new `tests/pouch.test.js` (378 tests in all). The browser check opens a `?debug=pouch` game's Pack dialog and drops a card. It then fights a saved battle with the debug pouch, checks the uses shown, plays the Fire Flask to 0 and wins, on all four viewports.

### G10: Distance tiers
- **The wild has three rings:** the Inner Wilds (up to 14 hexes from the sanctuary), the Mid Wilds (15–28) and the Deep Frontier (29 to the edge). A place's tier comes from its distance and is never saved.
- **Tougher enemies farther out:** an enemy whose home is in the Mid Wilds has +2 health and +1 damage, and in the Deep Frontier +4 and +2 (drafts). This shows on the map ("Wolf · health 10/10") and in battle. The enemy layout is unchanged, so saves keep the same enemies.
- **Richer finds farther out:** ruins, camps, chests and caves have a find table per tier. The Inner Wilds keep today's tables and rolls. The Mid Wilds and the Deep Frontier give more materials, and potions and gear more often. Places you have already searched stay searched (find tables are version 2).
- **"You enter the Mid Wilds":** the first step into a farther tier on an expedition says so in the readout. The report has a new "Deepest" row ("the Mid Wilds").
- **The Map dialog** draws each tier's ring as a faint gold line along the ground you have mapped.
- **Saves:** format 7 adds the deepest tier reached. Older saves take it from the farthest distance reached.
- Tests: new `tests/tiers.test.js`. The browser check steps into the Mid Wilds (the readout mirror includes the tier event), checks it is announced only once, and checks the ring on the Map dialog by sampling pixels on all four viewports.

### G09: Threat levels and night ambushes
- **Every night the wild grows more dangerous.** Threat rises by 1 each night and goes back to 0 when the expedition ends:
  - **1:** enemies notice you from 1 hex further (never beyond your sight);
  - **2:** an extra beast appears each dawn somewhere beyond your sight;
  - **3:** those wolves come in pairs, and boars charge from 4 hexes;
  - **4:** skeletons leave their ruins and keep watch beside another ruin nearby, a different one each night;
  - **5 and up:** enemies deal +1 damage per level above 4.
- **Night ambushes:** each night may bring an enemy to your camp: none on sanctuary ground, 10% in the woods, 20% on open ground, 35% beside ruins or a cave, plus 5% per threat level (at most 90%; drafts). A skeleton comes beside ruins, otherwise a beast that suits the ground. The battle can't be avoided and comes **before dawn**: you fight on tonight's health, and if you win or flee, dawn breaks as usual. A defeat is the usual defeat.
- **The camp screen** shows tonight's threat and what it brings ("3 after tonight: wolves now hunt in pairs, and boars charge from further") and the ambush chance in words ("low (15%)", "none").
- **The dawn report** has a threat line ("Threat 2: more beasts now roam beyond your sight"). An ambush reads "Ambush! A wolf finds your camp in the night", and the battle scene opens.
- **Saves:** format 7 saves a dawn still waiting on an ambush battle, so a reload mid-ambush still ends with the right dawn. It also saves the night's extra enemies (removed when you return) and each battle enemy's strength. Format 6 saves still load.
- Tests: new `tests/threat.test.js` (363 tests in all). The night tests use a seed whose nights 1–4 are quiet. The browser check camps into a forced ambush on a fixed seed: the camp screen rows, the battle opening with the night's report, a reload mid-ambush, and the win ending with the usual dawn, on all four viewports.

### Stamina and fatigue (replaces the movement deck: G02–G04 and G06)
- **Daily stamina instead of movement cards.** Each expedition day starts with a stamina meter: 28 on day 1 (`BASE_STAMINA`). Steps, Gather and Search/Open/Read spend it directly. There is no deck, hand, stride pool or card to play, so travel never stops to ask for a card.
- **Costs are unchanged from G03:** a step costs the terrain's move cost, doubled on ground you have never walked (grass 2, forest 4; walked: 1, 2). Gather and Search cost 3. Sanctuary ground is free, and eating, equipping, fighting, waiting and camping cost nothing.
- **Fatigue:** every night adds 4 fatigue, and each dawn grants 28 − fatigue stamina (4 less again if you went hungry), never below 8. Rest at camp (2 food besides supper) clears tonight's fatigue. Returning to the sanctuary clears fatigue, threat and the night count.
- **Nightfall** comes when your stamina can't pay for the cheapest step, Gather or Search in reach. The camp screen opens by itself, as in G05. Its rows now show fatigue after tonight and the stamina at dawn, with and without Rest.
- **The day clock follows stamina spent:** morning, afternoon and evening are the thirds of today's stamina, and night is nightfall.
- **The stamina bar** replaces the hand bar. It shows a meter ("Stamina 24/28"), fatigue ("Fatigue −4"), the Home estimate ("Home 14 stamina (4 short today)") and, at nightfall, a Make camp button. Route previews read "Route to Ruins · 5 steps · 9 stamina (3 short today · you have 6)". Travel that runs out says "Out of stamina after 3 of 6 steps … make camp to continue".
- **Removed:** movement cards (Walk, Trek, Climb, Forage, Wade, Second Wind, Scout, Weary) and their effects, card finds on new ground, card loot in ruins, chests and shrines, and the report's cards rows. Find tables are back at version 1.
- **Saves:** format 6 stores `fatigue`, `stamina` and `dayStamina` on the expedition, and no deck. Versions 1–5 still load: fatigue is 4 per night camped, the day gets what such a dawn grants, and stamina left is the old stride pool if it held any, else the whole day. The tally's stride becomes stamina, and cards and finds are dropped.
- Tests: 337 total. Deck, card-find and hand-bar tests were removed or rewritten for stamina. The browser check now compares the stamina bar with a mirror game on all four viewports. It plays a free ward step and a paid step, previews a route longer than today's stamina, runs out mid-route and refuses a step, then camps and walks on. The camp flow plays a spent day into nightfall.

### G08: Battle scene
- **Fights are battle scenes now.** An enemy that reaches you (or a boar that charges you) starts a battle instead of striking, and every other hunting enemy within 2 hexes joins in. Travel stops. The readout says "The wolf attacks · Battle with the wolf", and the battle scene opens over the map.
- **The scene:** the radius-3 arena around you, drawn with the map's own terrain, you and the enemies where you stood. Each enemy shows its health and what it will do next ("will attack: 3 damage", "will charge", "will guard", "will close in"), on the arena and in a list. Below that: your 3 battle cards, and Strike, Step, Use item and Flee. Tap a card or action, then a highlighted hex (or a button: everything works by keyboard too). Cancel or Escape drops a choice; nothing closes the scene but the battle's end. Tapping an enemy with nothing chosen describes it.
- **Battle turns** are one turn each and cost no stride; your movement hand is untouched, and the world map holds still while you fight. Items used in a battle come out of your pack.
- **After a battle** you are back on the hex where it started. **Won:** the fallen are gone from the map and their loot is in your pack ("Battle won · you take 2 food"). **Fled** (only from the arena edge): the enemies keep their wounds and turn home, and they won't turn on you again until you have left and come back. **Defeated:** the usual defeat: the expedition ends, the pack is lost and the sanctuary screen opens.
- **Removed:** Task 10's on-map Attack, Defend and Flee buttons and actions, and parting strikes. Use/Eat stays on the map.
- **Enemies heading home** no longer turn back when they see you, and settle at home only once you are out of their notice.
- **Saves:** format 5 saves a battle under way, so a reload resumes it with the same hand, and the tally's battles. Older saves load with no battle.
- **The report** has a "Battles" row: "1 won, 1 fled".
- **Phones:** the scene fits a portrait phone with large cards; on a landscape phone the arena sits beside the controls.
- Tests: new `tests/battleScene.test.js` (379 tests total). On-map attack, defend, flee and parting-strike tests were removed or rewritten as battles. The browser check fights a battle from the approach to the win (arena taps, keyboard, choice buttons, a reload mid-battle, layout per viewport), flees one from the edge, and loses one into the sanctuary screen.

### G07: Battle rules
- **A pure battle module** (`src/systems/battle.js`), not yet connected to the game (that is G08): a radius-3 hex arena copied from the world (woods give cover; water and mountains block), starting positions clamped into it, a battle deck from the gear worn, 3 cards a turn, one card or basic action per turn, then every enemy carries out the intent it showed.
- **Battle cards** (`src/data/battleCards.js`; gear lists its cards in `items.js`): Hunting knife: Slash ×3, Lunge. Padded jerkin: Brace ×2, Sidestep. Short sword: Slash ×3, Lunge, Cleave. Ring mail: Brace ×2, Hold Fast, Sidestep.
- **Basic actions** are always there: Strike (a weak attack), Step, Use item, and Flee from an arena edge.
- **Intents:** attack, charge (boars, in a clear line), defend (slow skeletons on odd turns; a hurt enemy now and then), move (closing in). Carried out as shown: an attack on someone who stepped away misses.
- Damage uses the Task 10 formula with cover and block; outcomes are won (with loot), fled or defeated. Versioned save and restore.
- Tests: the data, the arena, determinism, every card and basic action, every intent, cover and blocking, fleeing only from the edge, the three outcomes, the save round trip, refusals and a fuzz pass (375 tests total). The game and the browser check are unchanged by it.

### G06: Finding movement cards
- **New ground can hold a card:** the first time a hex is ever walked there is a 12% chance (seeded by the world and the hex) of a movement card, chosen by the ground: Wade by water and rivers, Climb on hills and rocky ground, Scout beside ruins, Walk or Second Wind on grassland, Walk elsewhere. It goes to the discard pile, so it comes up on a later draw: "You find a Wade card · into your discard pile (2)". Walking a hex again, or on a later expedition, finds nothing.
- **Places:** ruins can hold a Scout card and chests a Second Wind (rare entries in their find tables), and reading a shrine has a 1-in-4 chance of a Scout.
- Found cards last for this expedition only: the next expedition sets out with the starting deck. The tally and the report count them ("Cards found: 1 Wade").
- Saves: format 4 adds the tally's cards found (older saves count none).
- Tests: the same result for the same hex, about 12% of hexes, the ground rules, a first walk only, into the discard pile, cleared after a defeat or a return, place loot, and saves. The browser check mirrors finds in its expected readouts.

### G05: Nightfall, camp and the nightly tick
- **Night falls when nothing is left to pay for:** once the pool can't pay for the cheapest step or a Gather or Search in reach, and no card in hand can be played, night falls. The camp screen opens by itself, the hand bar says "Night has fallen" with a Make camp button, and the Camp button beside the clock turns gold. Waiting is refused. Night never forces itself on sanctuary ground, where acting is free.
- **Camp at any time:** the new Camp button (beside Wait) opens the camp screen: where you camp (woods, open ground, beside ruins or a cave, sanctuary ground), supper and the food left, the Weary count after tonight, the hand at dawn, and the ambush chance ("—" until G09). Make camp takes one turn and no stride. Not yet, Escape or the backdrop close it.
- **Every night is harder:** supper eats 1 food (food, then rations); with none you lose 2 health and go hungry (one card fewer at dawn), and hunger can bring you down. A Weary card is shuffled into the deck and threat rises by 1 (used from G09). At dawn the hand is discarded, unspent stride and the day's effects are lost, and a new hand is drawn.
- **Rest:** on the camp screen, Rest costs 2 food besides supper and one card at dawn, and takes a Weary card out, so you grow no wearier that night.
- **The dawn report** in the readout: "Night 1 · you make camp · Supper: 1 ration (1 food left) · You grow wearier (1 Weary) · Day 2 dawns: 5 cards".
- **The day clock follows the hand:** the day is the nights camped + 1, and the part (morning, afternoon, evening, night) is the share of today's playable cards played; night is nightfall. Turns stay the internal step. The expedition report's time reads "4 days, 3 nights camped · 41 turns".
- **Returning home** clears Weary cards, threat and the night count: the next expedition starts with the restored starting deck.
- **Saves:** format 3 adds the nights, threat and hunger; the deck (version 3) adds today's counts. Version 2 saves load on day 1 of their expedition.
- Tests: nightfall exactly when nothing is affordable (steps, walked ground, Gather, free Gather, sanctuary ground), the day clock, camping early, supper order, hunger costing health and a card and causing a defeat, Weary each night, Rest and its refusal, the return clearing everything, camp sites, the camp screen text, and saves mid-day and at camp (355 tests total). The browser check plays a spent day into nightfall: the camp screen against a mirror, its layout, Not yet, waiting refused, the bar's Make camp, camping by keyboard or tap, the dawn report and new hand, a reload mid-day, and camping early.

### G04: Hand bar and route preview
- **The hand bar:** a panel at the bottom of the screen always shows your stride ("Stride 7 · Climb: 4" while Climb's stride is in use), the deck and discard counts, the Home estimate, and one card per card in hand with its name, stride and effect ("hills ½", "+1 Gather", "+2 sight"…). Tap a card to play it. Weary shows but can't be played. It replaces G03's plain stride line and buttons.
- **Routes show what they cost:** "Route to Ruins · 5 steps · 9 stride, about 2 cards (you have 3 stride + 4 cards)". If even your whole hand can't cover it: "not today: 5 stride short". The same goes for routes to a resource node.
- **Home estimate:** how much stride it takes to get back to the sanctuary along the cheapest route over mapped ground (walked ground is cheaper). It updates after every step: "Home 14 stride, about 2 cards".
- **Short on stride while travelling:** when travel stops because the next step costs more than you have, the bar suggests a card (the smallest that covers it, else the largest): "Play Walk +6 and go on". One tap plays it and travel carries on. Tap a different card instead and travel carries on just the same. The game never plays a card for you.
- **Phones:** on a portrait phone the bar fits under the map with large cards. On a landscape phone it is one row that keeps clear of the view buttons (compact layouts come with Task 14). The view now also follows you before you walk under the bar.
- **Accessibility:** cards have names such as "Walk, 6 stride. A steady day on foot.", take keyboard focus, and keep focus nearby after a card is played.
- Tests: route stride on new, walked and mixed ground matching what walking spends, Climb in the pool, card counts, "not today", the Home estimate after every step and with no route, the suggested card, and stop, play and resume (338 tests total). The browser check compares the whole hand bar with a mirror game, checks the layout on all four viewports, checks route previews with their stride, and plays the suggested card to resume travel.

### G03: Stride costs
- **Moving, gathering and searching now cost stride.** Each expedition sets out with the starting deck (8 Walk, 2 Trek, 1 Climb, 1 Forage), a hand of 5 cards and an empty stride pool. Play a card from the hand to add its stride to the pool; actions spend it.
- **What things cost:** a step costs the terrain's move cost, **doubled on ground you have never walked** (grass 2, forest 4, dense forest 6; walked: 1, 2, 3). Gather and Search/Open/Read cost 3. Eating, equipping, fighting, fleeing, returning, waiting and playing cards cost nothing. **Sanctuary ground is free**: steps onto it, and gathering or searching from it.
- **Card effects:** Climb halves hills and rocky ground while its stride lasts. Wade makes shallow water cost as grassland while its stride lasts. Forage gives one free Gather. Second Wind draws a card. Scout gives +2 sight for the rest of the day. Weary can't be played.
- **Playing a card is not a turn:** the clock doesn't move and enemies don't react.
- An action you can't pay for is refused and nothing happens: "needs 4 stride, you have 1 · play a card". **Travel stops when stride runs out** and keeps the rest of the route: play a card and tap the destination again. Travel never plays cards for you (one-tap auto-play comes in G04).
- **Routes are planned to be cheapest in stride**, so they prefer ground you have walked. The route preview now says "route cost" instead of "terrain cost".
- Every move and gather is still exactly one turn, and enemies act as before.
- **For now:** the stride line ("Stride 4 · deck 7 · discard 2") is plain text in the status block, and the hand is a row of plain buttons above the actions. G04 brings the proper hand bar and the route-cost readout. There is only day 1 so far: when the hand is spent, the expedition can go no further from the sanctuary until G05 adds nights.
- The expedition tally counts stride spent and cards played.
- **Saves:** the save format is now version 2 and includes the deck. **Older saves still load**: they get a fresh deck for the current expedition.
- Tests: costs on new and walked ground, the sanctuary, Climb, Wade and Forage only while they last, refusals that change nothing, playing cards, travel running out, stride-cheapest routes, the deck in the save round trip, and old saves (329 tests total). The browser check now gives flows that aren't about stride a saved game with plenty of stride, plans routes by stride as the page does, and adds a stride flow from a real empty pool. It passes on all four viewports.

### G02: Movement deck core
- **The movement deck exists as a module, with nothing connected to it yet.** It is groundwork for the expedition deck: G03 makes actions spend stride and G04 shows the hand. Play is unchanged.
- Eight movement cards: Walk (6 stride), Trek (10), Climb (6, hills and rocky ground cost half while its stride lasts), Forage (3, one free Gather), Wade (4, shallow water costs as grassland while its stride lasts), Second Wind (4, draw another card), Scout (2, +2 sight) and Weary (no stride, can't be played). The effects are recorded as data; later tasks carry them out.
- Every deck tuning number is in one file (`src/data/deckTuning.js`): the starting deck (8 Walk, 2 Trek, 1 Climb, 1 Forage), a hand of 5, Gather and Interact at 3 stride, a 12% find chance, and the drafted nightly and threat values.
- The deck draws hands, plays cards, discards, reshuffles the discard pile when it runs out, and adds and removes cards. Every shuffle is seeded by the world seed, the expedition and the day, so the same game always deals the same cards.
- Stride is kept in portions, one per card played, and the oldest is spent first, so Climb's and Wade's effects last exactly as long as their stride. Overspending is refused.
- The deck has its own versioned save form, which refuses unknown cards, bad stride and card counts that don't add up.
- Tests: card data, deterministic draws, reshuffles, Weary hands, spending across portions, the save round trip and its refusals, and fuzz passes (309 tests total). The browser check passes unchanged.

### G01: Walked ground
- **The game now remembers every hex you have stood on**, on every expedition, separately from what you have seen. This is groundwork for the expedition deck: later, ground you have walked will be cheaper to cross (G03), and new ground is where you find cards (G06). Movement and turns are unchanged for now.
- A hex counts as walked when you end a step there (a move, fleeing, returning, or waking at the sanctuary after a defeat) and where each expedition sets out. Seeing a hex does not count.
- Walked ground is kept through defeats, returns and new expeditions, and saved with the map. A new world starts fresh.
- **Older saves still load.** Their walked ground starts empty except for the hex you stand on.
- Debug only: add `?debug=walked` to the URL to see faint footprints on walked hexes.
- Tests: walked-ground storage, the route-walking rule, round trips, old saves, refusals and fuzzing (285 tests total). The browser check passes unchanged.

### Task 13: Saving and loading
- **Autosave:** the world is saved in this browser after every turn, when you set out, when you learn an upgrade, and when a new world begins. Reloading the page puts you back exactly where you were: mid-expedition, hunted if you were being hunted, or at the sanctuary screen between expeditions.
- **What is saved:**
  - the world's seed (the map is regenerated from it, identically);
  - spent resource nodes and used places;
  - the map you have explored, the journal, and the clock;
  - every enemy's position, health and state (the fallen stay fallen);
  - your position, health and pack;
  - the expedition under way, the reports of past ones, insight and upgrades.
- **Start screen:** when a save exists, the page opens on **Welcome back** with the world, expedition, time, progress and when it was saved. Choose **Continue** (or press Escape), **New world** or **Import save**. A link naming a different world no longer replaces your save: the start screen mentions it, and New world offers that seed.
- **Replacing a world needs confirmation:** creating a new world or importing a save opens **Replace this world?** / **Load this save?**. It says what will be erased (seed, hexes mapped, places, insight, upgrade levels, expedition) and that it cannot be undone. It offers **Export save first**. **Keep my world** has focus.
- **Export and import:** the Seed dialog has a **Save** section with the save status, **Export save** (downloads a .json file) and **Import save** (loads one after checking it and asking first). The sanctuary screen has a **World & save** button for the same dialog between expeditions.
- **Damaged saves:** if the save cannot be loaded, a recovery screen says why. Nothing is deleted, and the game does not save over it until you choose:
  - **Download damaged save**;
  - **Try again**;
  - **Import save**;
  - **New world**, which keeps the damaged save as a backup in the browser.
- **Saving problems are visible:** if the browser blocks storage or it is full, a red note under the title says the game is not being saved. The last good save is kept.
- Saves are versioned and fully validated on load, including whether they fit the world they name. A save from a different world generator or a newer version is refused with a reason.
- Tests: save format round trips (including playing on in lockstep after a reload), regenerated baseline, persisted world changes, sight restored without new mapping, every validation refusal and a fuzz pass, the storage slot (empty, damaged, blocked, full, writes that do not stick), export, and text (277 tests total). The browser check adds a saving-and-loading flow on two viewports: autosave, the start screen, confirmations, a link to another world, reloading between expeditions, export, import (bad and good files) and the damaged-save recovery.

### Task 12: Expeditions, the sanctuary and permanent upgrades
- **Expeditions:** the game starts on expedition 1. An expedition ends in one of two ways:
  - **Return:** a **Return** button appears on sanctuary ground (the sanctuary and its six neighbours) once you have set off. It takes one turn and ends the expedition. You keep everything you carry and wear.
  - **Defeat:** at 0 health you wake at the sanctuary and everything you carried and wore is lost.
- **Expedition report:** the sanctuary screen opens with the report:
  - steps and the farthest point reached;
  - turns and the time of day at the start and end;
  - hexes mapped;
  - places discovered and explored;
  - what you gathered and found;
  - enemies defeated, by kind;
  - how it ended, and what you kept or lost.
- **Insight**, earned from exploring and the same for either ending: 1 per 5 hexes mapped, 5 per place discovered, 2 per place explored, 3 per enemy defeated.
- **Upgrades** are learned at the sanctuary with insight and last for good, from your next expedition:
  - **Survivor:** +4 maximum health per level (3 levels).
  - **Cartographer:** +1 sight radius per level (2 levels).
  - **Pathfinder:** enemies notice you 1 hex closer per level, never less than 1 (2 levels).
  - **Scavenger:** +1 from every gather per level (2 levels).
  Each shows its effect now and next, and a Learn button that is disabled with the reason when it can't be bought.
- **Set out · expedition N** starts the next expedition. No turn passes; the world clock carries on.
  - You start at the sanctuary at full health.
  - After a return, you carry your kept pack, topped up to the starting rations and potion, with the knife and jerkin worn if a slot is empty.
  - After a defeat, you start with the basic kit.
  - Enemies still alive go home healed and unaware. Enemies you defeated stay gone.
- **What survives:** the world and its seed, your map, the journal, spent nodes and used places, insight and upgrades all carry over.
- The sanctuary screen replaces the Task 10 defeat notice. Escape does not close it; Set out does. Between expeditions every action is refused (no turn passes).
- Tests:
  - upgrade data, insight and its formula;
  - returning (refusals at no cost, report, pack kept, insight);
  - setting out (pack kept and resupplied; nothing else reset; one expedition at a time);
  - defeat (pack lost; map, journal and world changes kept; basic kit);
  - enemy reset, with the fallen staying fallen;
  - the tally of places, uses and finds;
  - buying upgrades (refusals, maximum);
  - each of the four upgrade effects;
  - the Return button, and the text.
  255 tests in total.
- **Browser check:**
  - The defeat flow now checks the sanctuary screen against a Node mirror: report rows, insight, upgrade buttons, fit on screen, touch-sized buttons, and that Escape doesn't dismiss it. It then sets out with the basic kit and checks that survivors are home and the fallen stay fallen.
  - A new flow on all four viewports walks 12 hexes out on a quiet route and back, presses Return, checks the report, learns Survivor, and sets out with 28 health and the kept pack.

### Task 11: Inventory, equipment and consumables
- **One inventory for everything.** Gathering, POI finds, enemy loot, consumables, equipment and the UI all read and write the same `player.inventory` (`{ items, equipped }`). Items are defined in `src/data/items.js`, which replaces `src/data/consumables.js`.
- **Items:** wood and stone (materials); herbs (+5), food (+3, gathered), rations (+4, packed at the sanctuary) and the healing potion (+12) are consumables; the hunting knife (+2 attack) and short sword (+3) are weapons; the padded jerkin (+1 defense) and ring mail (+2) are armor.
- **Starting kit:** you set out wearing the hunting knife and padded jerkin, carrying 2 rations and 1 healing potion. Bare-handed stats are now attack 2 and defense 0, so the kit gives the same attack 4 / defense 1 as before. Attack and defense are always derived from what is worn.
- **New actions, one turn each, through the turn pipeline (enemies react):** `equip { item }` (what it replaces goes back into the pack) and `unequip { slot }`. `use { item }` now covers every consumable. Refusals cost nothing: `notEquipment`, `noItem`, `alreadyEquipped`, `badSlot`, `emptySlot`, `notUsable`, `fullHealth`.
- **Pack dialog** (the Pack button beside the inventory line): health, attack and defense; what is worn, each with **Take off**; everything carried, with what it does and an **Eat / Use / Drink** or **Equip** button. A button that cannot be used now is disabled, with the reason beside it ("full health", "worn"). The dialog stays open after an action and shows the outcome ("You equip the short sword (hunting knife put away) · Attack 5 · Defense 1"). On short landscape phones it drops its title and note and scrolls as one panel.
- **Loot:** chests, ruins, camps and caves can now hold healing potions, rations, short swords and ring mail. Fallen enemies leave loot straight in your pack ("The wolf falls · you take 2 food"): beasts give food; skeletons carry a potion, a short sword or ring mail. Like a chest's contents, each enemy's loot is fixed by the seed (`enemyPlacement.rollLoot`).
- While hurt, the action row offers every carried consumable (Eat rations, Drink healing potion, …).
- The HUD inventory line still lists the four gathered resources only, so it never covers the map on small screens. Supplies, loot and gear are listed in the Pack.
- Tests: item and loot-table data, weighted picks, inventory equip and unequip, the starting kit and stats, equip/unequip through the pipeline (turn cost, swaps, changed blows, the log), an enemy striking while you change armor, 14 refused item actions at no cost, healing potions and rations, seeded enemy loot reaching the inventory, the Pack view model, context Use buttons, and item text (238 tests total). The browser check now drinks the potion from the Pack mid-fight, checks the loot readout and inventory line after the kill, and runs a Pack flow on all four viewports (fits the screen, touch-sized buttons, disabled Drink at full health costs nothing, Take off and Equip take a turn each and change the stats). Its route picker now avoids destinations that a recentre would put under the HUD.

### Task 10: Combat and defeat
- Fights happen on the hex map, one turn at a time, through the same turn pipeline: you act, then every enemy reacts. Nothing happens while you are idle.
- You now have **health** (24), shown under your position as "Health 22/24" with a bar that turns red when low. Your attack is 4 and defense 1.
- Blows are fixed, not rolled: attack − defense, at least 1. **Cover:** whoever stands in forest gets +1 defense, in dense forest +2. A boar's charge hits 2 harder.
- When an enemy is beside you, combat buttons appear above the readout (before any Search or Gather buttons):
  - **Attack wolf ↗ 3**: one per enemy beside you, with the direction and the damage the blow will deal. A struck enemy that was unaware or heading home turns to fight. At 0 health it falls ("The wolf falls"), frees its hex and is gone.
  - **Defend +2**: +2 defense against every blow that turn (shown while something in sight is hunting you).
  - **Flee ←**: step to the safest neighbouring hex (away from every enemy in sight, toward the sanctuary on ties). The enemies you fled from lose that turn.
  - **Use herbs +5** / **Eat food +3**: while hurt; uses one item and one turn.
- **Parting strike:** walking away from an enemy beside you lets it strike as you go ("The wolf strikes as you pull away: 2 damage · health 20/24"). Flee avoids this.
- Enemy blows are real: "The wolf attacks: 2 damage · health 22/24", "(defended)" and "(cover)" when they apply. The readout after a combat action lists the turn's events in order, and every event goes into the turn log.
- No fighting from sanctuary ground (enemies cannot reach you there). Ending a turn on sanctuary ground while hurt restores 2 health.
- **Defeat:** at 0 health you fall ("You fall to the boar · you wake at the sanctuary, wounds tended"). A **Defeated** notice opens; you are back at the sanctuary with full health, and every enemy that was hunting you heads home. What you carried is kept for now: Task 12 decides what a defeat costs and adds the expedition report.
- Every refused combat action costs nothing and says why (too far, no enemy there, nothing hunting you, nowhere to flee, already at full health…). Only valid buttons are shown.
- Boars now have defense 1 (was 2) and skeletons 2 (was 3), so a fight takes 3–5 blows.
- Tests: terrain cover, blow formula, attacking (turn cost, event order, counterattack, a full fight to the enemy's fall, freed hex), refused attacks (too far, empty, unseen, off map, malformed, from the sanctuary) at no cost, Defend (one turn only; against a charge), the parting strike, Flee (no strike, enemy loses its turn, never next to another enemy, refused when not engaged or cornered), consumables (healing, cap, refusals), defeat (to the sanctuary, healed, items kept, hunters return, later enemies do not act, travel interrupted), sanctuary recovery, idle, and text (226 tests total). The browser check now fights: it takes a real blow, checks the health line and the combat buttons (labels, fit, touch size), Defends, Flees, retreats and recovers at the sanctuary, goes back and kills the wolf with the Attack button, then waits beside a boar until defeated and checks the defeat notice, on four viewports, mirroring every turn with a Node game.

### Task 09: Enemies and basic AI
- The wilds now hold three kinds of enemy, placed from the seed (`src/world/enemyPlacement.js`); each map has around 35–45:
  - **wolves** in woods and hills: they notice you from 4 hexes and chase a long way;
  - **boars** in grassland and forest: they hit hardest, charge from 3 hexes along a straight line, and won't leave their ground;
  - **skeletons** beside most ruins: slow (they move every other turn) but persistent.
  No enemy lives within 10 hexes of the sanctuary.
- Enemies act only after you do. Each successful action (a step, Wait, Gather, Search) gives every enemy one turn; nothing moves while you are idle or when an action is refused.
  - An unaware enemy stays home until you come within its detection range.
  - It then hunts you. It moves one hex per turn over walkable ground, around mountains, deep water and other creatures.
  - It attacks only when beside you.
  - It gives up and walks home if you get far enough away, leave a boar's territory, or reach the sanctuary.
  - The sanctuary and the six hexes around it are safe ground that enemies never enter.
- Being noticed or attacked interrupts travel, and the readout says what happened: "A wolf has noticed you · 3 hexes north-east", "The wolf gives up the chase", "The boar turns back to its ground".
- **Combat is not part of this task.** An attack is passed to a combat handoff that Task 10 will fill in. Until then it does nothing, and the readout says so: "The wolf attacks (combat not implemented yet: no damage)".
- Enemies take up their hex: you can't step onto one, routes go around the ones you can see, and a route an enemy steps onto stops with "Route blocked by the wolf at …".
- Enemies are drawn only while in sight:
  - each archetype has its own figure: a grey wolf, a humped brown boar with a pale tusk, a bone-white skeleton;
  - when zoomed out they become coloured tokens (wedge, block, diamond);
  - a red health bar sits above each one;
  - a ring shows its intent: amber while it hunts you, red when it is about to strike or charge, dashed grey while it heads home.
- Tapping an enemy inspects it without taking a turn ("Wolf · health 8/8 · hunting you · Aggressive pursuit: …"). Readouts about a hex with an enemy in sight include it.
- Tests: archetype data, placement (deterministic, in habitat, guards beside ruins, clear of the sanctuary, one per hex, independent of map size, golden fingerprint), detection range, approach and attack only when adjacent, the combat handoff, pathing around walls and waiting when cut off, leash and territory disengagement, returning home, the boar's charge, the skeleton's pace, occupancy, nothing moving while idle or on refused actions, travel interruption, intent, tap and route behaviour, and text (206 tests total). The browser check walks to the nearest enemy, is interrupted when it notices, waits for its attack, inspects it, checks that nothing moves while idle, and retreats to the sanctuary until it gives up. Every turn is compared against a Node game run through the same pipeline, on four viewports. The other flows choose routes that wake no enemy.

### Task 08: Points of interest and discovery journal
- The world now holds five kinds of point of interest, placed from the seed to fit the land (`src/world/poiPlacement.js`):
  - **ruins** on hills, rocky ground and hilltops;
  - **abandoned camps** on grassland or in forest beside water;
  - **chests** tucked into woods, rocks and dunes;
  - **shrines** in forest clearings and on rises;
  - **cave mouths** on rocky ground or hills at the foot of mountains.
  Each map has about 50, spread out (at least 4 hexes apart, 9 for two of the same kind), never on water, a resource node, or within 3 hexes of the sanctuary. Each place has its own name ("Fallen watchtower", "Trapper's camp", "Mossy strongbox", "Wayshrine", "Dark hollow" and others).
- **Discovery:** a place is discovered when it first comes into sight. The readout names it and gives its bearing ("Discovered Broken chapel (ruins) · 4 hexes north-east"), travel stops there (one tap resumes), and the discovery goes into the journal. Places in sight of the start are discovered at once.
- **Interaction:** standing on or next to an undepleted place shows a context button before any Gather buttons: **Search ruins / camp / cave**, **Open chest**, **Read shrine**. Each use is an `interact` action costing one turn:
  - ruins hold 2–3 searches; camps, chests, caves and shrines one;
  - searches and chests yield resources from the place's find table (chests the most); what each use yields is fixed by the seed, not rolled when you open it;
  - a shrine maps the land within 7 hexes of it and discovers any places there.
  The readout reports the outcome ("Opened Mossy strongbox (chest): found 2 herbs, 3 food").
- Used places stay used: each use is a persistent world change, so leaving and coming back finds the camp searched and the chest open. The world-changes save form is now version 2 (version 1 still loads).
- Places are drawn in the upper left of their hex once mapped: broken pillars, a tent, a chest, a carved stele with a pale rune, a dark arch in rock. A gold glint marks one with something left; a used-up one is dim (an opened chest shows its lid up, a read shrine's rune goes dark). Zoomed out and on the Map they are diamonds in their kind's colour. Places you can use right now get a gold ring.
- New **Journal** button (book icon) under the Map button. It opens a dialog listing discoveries and outcomes, newest first, with the day and time of day, and a summary ("3 places discovered · 1 explored"). Tapping an entry closes it and centres the view on that place. Opening it stops travel, like the Map.
- Readouts about a mapped hex with a place name it and its state ("· Broken chapel (ruins) · 2 searches left", "· opened").
- The Gather row is now a general row of context actions (`#context-actions`).
- Cave interiors are not part of this task: a cave mouth is searched once from outside.
- Tests: POI data validation, terrain rules, placement (deterministic; terrain-appropriate; spaced; off nodes; clear of the sanctuary; every kind present over 20 seeds; independent of scan extent; golden fingerprint), seeded finds, discovery (at start, on sight, once only, interrupting travel and resuming), interactions (turn cost, finds, multi-use ruins, shrine reveal, refusals at no cost, staying used after a revisit, save round trips), the journal save form, and text (179 tests total). The browser check now covers the Journal, walking to and searching a camp, its state on revisit, picking a Journal entry, a route interrupted by a discovery, and reading a shrine on seed `shrine-64`, on four viewports. Its readout mirror now includes POI notes, discoveries and day-part changes.

### Task 07: Resource nodes and gathering
- The wilderness now holds resource nodes of four resources: **deadfall** (wood), **loose stone** (stone), **herb patches** (herbs), and **berry bushes** or **fish shoals** (food; fish only in water). Where they appear follows each terrain's resource suitability: wood in forests, stone on rocky ground and mountains, and so on. About one hex in ten holds a node, never the sanctuary. Placement is generated from the seed and each hex's coordinates (`src/world/resourceNodes.js`), so the same world always has the same nodes.
- Nodes are drawn as small marks in the lower right of their hex (crossed logs, stones, sprigs, berries, a fish) once the hex is mapped. They appear as coloured dots when zoomed out, and as a faint dashed ring once spent. Nodes you can gather right now get a gold ring.
- **Gather** buttons appear above the readout, one for each node in reach: on your hex ("here") or a neighbouring hex (with an arrow showing its direction). Each gather is a `gather` action costing one turn: it adds the node's yield (2 wood or stone, 1 herb or food) to your packs and uses up one of its 2–4 gathers. The readout says what you got and what is left ("Gathered 2 wood from deadfall · 1 gather left").
- A new inventory line under the clock shows what you carry ("Wood 2 · Stone 0 · Herbs 1 · Food 0").
- Depletion is a persistent world change (`src/world/worldChanges.js`), separate from the generated world, so a spent node stays spent when you leave and come back. Nodes do not regrow yet. A versioned save form is ready for Task 13.
- Nodes on hexes you cannot enter (stone on a mountain, fish in deep water) are gathered from next to them:
  - tapping one next to you says it is in reach;
  - tapping a far one previews a route to the nearest hex beside it ("Route next to …"), and a second tap walks there;
  - if there is no mapped way to reach it, the readout says it is blocked.
- Readouts about a mapped hex with a node name it and what is left ("· Deadfall (wood) · 2 gathers left", or "picked clean"): inspecting, stepping, route previews, arrival, and picks from the Map dialog. The Map legend gained a resource key.
- Invalid gathers (too far, spent, nothing there, unmapped, off the map) are refused by the turn pipeline and cost no turn. The UI only offers gathers that are valid.
- An action's own events now come first in its turn's events (the gather, then any day-part change), and the log records gathers.
- Tests: node placement (deterministic, terrain-appropriate, independent of order and map size, golden fingerprint), gather turn cost, inventory and log, depletion and refusals at no cost, gathering from a neighbouring or impassable hex, staying spent after a revisit, event order, world-changes save round trip and malformed saves, tap intent on nodes (in reach / approach / blocked / spent / fog), and text (156 tests total). The browser check now walks to a node, gathers it until spent (turn, inventory and readout each time), revisits it, and walks next to a mountain node on seed `shore-42`, on four viewports. Readouts it mirrors include node notes.

### Task 06: Action turns and world clock
- Every player action now goes through one turn pipeline (`src/core/game.js`): validate → apply → advance the clock → enemy/environment reactions → update fog of war → log → save hook. Invalid actions change nothing and cost no turn; nothing happens while you are idle.
- Actions (`src/core/actions.js`): **move** (one adjacent walkable hex) and **wait**, one turn each. Moving costs one turn per hex whatever the terrain; terrain cost still decides which route is planned. Each step of a route is its own move action and turn.
- New world clock (`src/core/clock.js`): turn count with four day parts (morning, afternoon, evening, night) of 12 turns each; the game starts on day 1, morning. A versioned save form is ready for Task 13.
- The status area now shows your position and, below it, a clock chip ("Morning · day 1 · turn 0") with a day-part mark (sun, low sun, dusk, crescent). When a day part changes, the readout says so ("Evening draws in", "Day 2 dawns"). Day parts have no gameplay effect yet.
- New **Wait** button next to the clock: one turn passes where you stand. It is disabled while travelling.
- Reactions can interrupt travel after a step (for encounters, Task 09); travel then stops with "Interrupted after …", and one tap on the destination resumes.
- The player's move counter is gone: the clock's turn count replaces it.
- Tests: action costs (move and wait cost exactly one turn), invalid actions cost nothing and run no later stage, pipeline order, interrupts, day-part boundaries and events, the log cap, one turn per hex on routes (not terrain cost), blocked steps, idle time, clock save round trip and clock text (142 tests total). The browser check reads the turn from the clock and covers Wait, idle time, free inspection and previews, one turn per route hex, Wait disabled during travel, the clock reset on a new world, and the status-area layout, on four viewports.

### Task 05: Fog of war and map memory
- The world starts hidden. Only hexes within 4 steps of you (hex distance) are revealed at the start, and each step reveals the hexes that come into sight.
- Every hex is unknown, remembered or visible. Unknown hexes are not drawn at all, so neither their terrain nor anything on them shows. Hexes you have seen but are no longer in sight stay mapped under a dim veil, and hexes in sight are drawn in full.
- Soft banks of mist sit along the edge of the explored area, spilling about half a hex over it, with a fainter ring behind. The map fades into cloud instead of ending in hard hexagon edges. The clouds don't move, stay put while panning, and depend only on which hexes are mapped, so they reveal nothing.
- The sanctuary, and later points of interest, appear only once their hex has been seen, and stay on the map after that. Moving things (enemies, Task 09) will be shown only while in sight; that rule is in place and tested.
- Routes only cross mapped hexes, so a route preview never reveals hidden terrain. Tapping an unmapped hex says "Unexplored · … · not on your map yet" without naming its terrain. A mapped hex that can only be reached through unmapped land is reported as cut off ("…by water, mountains or unmapped land").
- New **Map** button (below Centre) opens an overview of everything you have mapped, fitted to the explored area. It shows what is in sight, what is remembered, you, and the sanctuary, with a count of hexes explored. Tap a mapped hex to close the map and centre the view on it. Opening the map stops travel; one tap on the destination resumes.
- Map knowledge is stored as player state with a compact, versioned save form (a bitset of known hexes, about 820 characters for the full map) and validated restore, ready for persistence (Task 13). It is not saved yet: reloading starts a fresh map.
- Tests: reveal boundary (ring 4 seen, ring 5 not), reveal on movement, memory kept, map-edge clipping, landmark versus moving-entity visibility, save round trip and malformed saves, fog-aware routes and taps, a generated-world walk, the map framing, and the renderer drawing only known hexes and veiling remembered ones (125 tests total, including where the fog-edge clouds are placed). The browser check now mirrors map memory. It checks the reveal boundary by tapping, reveal on a step, pixel brightness going unknown → visible → remembered, and the Map dialog, on four viewports.

### Task 04: Tap-to-move and hex pathfinding
- The player now starts on the sanctuary, drawn as a hooded wanderer with a lantern (a ringed token when zoomed out). A status line under the title shows your position and move count.
- Tap a neighbouring walkable hex to step onto it at once. Those hexes have a faint rim.
- Tap a farther hex to preview a route: a dashed line to a ringed destination, with step count and terrain cost in the readout. Tap the same hex again to travel. You move one hex every 150 ms and never jump; the camera recentres when you near the edge of the view.
- Tapping during travel stops it. Tap the destination again to resume the rest of the route, or tap another hex to plan a new one. **Escape** stops travel, or clears a planned route.
- Impassable hexes (mountains, deep water) and walkable hexes cut off from you get a red cross and an explanation. Nothing moves and no move is counted.
- Each step is validated (on the map, adjacent, walkable). A route that becomes blocked stops at the last good hex.
- Added hex A* (`src/world/pathfinding.js`): terrain move costs as weights, impassable tiles excluded, hex-distance heuristic, deterministic tie-breaking.
- The **Centre** button now recentres on the player. The Task 01 gold rim around the selected hex's neighbours is replaced by the rim around hexes you can step to.
- Tests: hand-drawn small maps (detours, terrain-cost choices, enclosed goals, deep vs shallow water), A* checked against Dijkstra on 150 random maps, generated-world routes checked against flood fill, plus step validation, travel (stop, retarget, blocked mid-route) and tap handling (113 tests total). The browser check now covers stepping, previewing, stepwise travel, interrupt/resume, retargeting, Escape, and impassable/unreachable feedback on four viewports.

### Task 03: Deterministic terrain generation
- Added a seeded PRNG and coordinate hash (`src/core/rng.js`), seeded gradient noise (`src/world/noise.js`), and seed handling (`src/world/seed.js`: validation, normalisation, memorable random seeds such as `misty-tarn-417`).
- Added terrain definitions (`src/data/terrain.js`): deep and shallow water, sand, grassland, forest, dense forest, hills, rocky ground, and mountains. Each has walkability, a move cost, a sight modifier, whether it blocks sight, and wood/stone/herbs/food suitability, and a validator checks them.
- Added a layered generator (`src/world/worldGen.js`): elevation with masked mountain ridges, lakes with shallow margins, one-hex-wide connected rivers, moisture-driven forests, and sand and rocky transitions. Local smoothing rules remove isolated tiles. Every tile is a pure function of seed and coordinate.
- Added `src/world/world.js`, which builds the radius-40 map and places the sanctuary on open grassland near the centre, in the largest walkable region, with all six neighbours walkable.
- The map now renders terrain colours with elevation shading and procedural details (trees, peaks, hill contours, pebbles, ripples, sand, grass tufts), plus a sanctuary marker of standing stones and a hearth. Details are simplified below 18px and hidden below 11px.
- Added a **Seed** button in the top bar. It opens a dialog showing the current seed, with a seed field, **Random**, **Cancel**, and **Replace world**. Invalid seeds are rejected with a message. The seed is kept in the URL (`?seed=`), so reloading or sharing the link reopens the same world.
- The readout now shows the terrain, move cost (or "impassable"), and distance from the sanctuary. **Centre** returns to the sanctuary when nothing is selected, and the view opens centred on it.
- Renamed the "Coordinates" button to "Coords" to fit the seed button on phones. Labels now have a dark halo for legibility on pale terrain. Hex borders are thinner when zoomed in.
- Batched terrain paths no longer call `closePath()`, which was the main frame cost with thousands of hexes on screen.
- Added PRNG, noise, seed, terrain-definition, determinism, order-independence, plausibility, and sanctuary tests (93 tests total).

### Task 02: Canvas renderer and camera
- Added a camera (`src/render/camera.js`) with pan, cursor-anchored zoom (0.4×–2.5×), world-bounds clamping, and centre-on-hex positioning (ready for following the player).
- Desktop: drag to pan and use the mouse wheel to zoom. Mobile: drag with one finger and pinch with two. Small jitters under 10px still count as taps, and drags or pinches never select a hex.
- Added + / − / Centre buttons as an alternative to the wheel and pinch. The zoom buttons are disabled at the zoom limits.
- The demo grid grew to radius 40 (4,921 hexes). Only on-screen hexes are drawn, fills are batched by colour, and coordinate labels hide when hexes are too small to read.
- The wheel, pinch and Safari gesture events never scroll or zoom the page.
- Added camera, culling, wheel and pinch maths tests (76 tests total).

### Task 01: Hex grid math and selection
- Added `src/world/hex.js`: axial/cube coordinates, six neighbours, distance, cube rounding, pointy-top hex↔pixel conversion, corners, and range queries.
- Replaced the placeholder title scene with a rendered 91-hex grid (radius 5) with subtle tone variation, fitted to the viewport.
- Click or tap selects a hex, and its six neighbours get a faint rim. Clicking it again, or empty space, clears the selection. Mouse hover is highlighted.
- Added a **Coordinates** toggle that draws `q,r` on every hex, and a readout showing the selected hex's q, r, s and its distance from the centre.
- Hit-testing uses CSS pixels and the same view transform as rendering, so it stays accurate at any viewport size and device pixel ratio.
- Added unit tests for geometry, conversions, hit-testing across viewports, grid membership, and the readout (39 tests total).

### Task 00: Project setup and runnable shell
- Added a static app shell (`index.html`, `css/main.css`, `src/main.js`) with a full-screen, DPR-aware canvas and an atmospheric placeholder title scene (layered misty ridges, stars, rising moon).
- Added an on-screen error panel for uncaught errors, unhandled rejections, and startup/render failures. Errors are still logged to the console, and the panel has a working Dismiss button.
- Made the layout responsive for phone portrait/landscape, tablet, and desktop. The play area doesn't scroll the page.
- Added a zero-dependency dev server (`npm start`), unit tests (`npm test`), a favicon, `.nojekyll`, and a root README with run and GitHub Pages instructions.

### Documentation
- Initial game design and development documentation scaffold.
- Defined exploration roguelite vision, hex movement, turn-based actions, persistent seeded world, death progression, and prototype milestones.
