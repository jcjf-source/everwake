# EVERWAKE — Technical Notes

This document records implementation decisions. Decisions may evolve, but changes should be explained and recorded rather than silently rewritten.


## Target and constraints
- Static browser game suitable for GitHub Pages.
- Prefer plain HTML/CSS/JavaScript and Canvas 2D; avoid mandatory frameworks and build tooling until justified.
- No backend required for prototype.
- Desktop and mobile browsers are target environments.

## Proposed architecture (adapt to repository reality)
- `src/core/`: game state, actions, turn/time systems, seeded RNG.
- `src/world/`: hex math, chunk/region generation, terrain, world state, pathfinding, visibility.
- `src/entities/`: player, enemies, objects, resource nodes.
- `src/systems/`: combat, inventory, interactions, progression, persistence.
- `src/render/`: Canvas drawing, camera, input-to-world transforms.
- `src/ui/`: panels, buttons, log, contextual actions.
- `src/data/`: terrain, items, enemy definitions, upgrade definitions.
Names are suggestions; keep structure simple and consistent with the actual project.

## Current project layout (Tasks 00–13)
- `index.html` at the repository root is the entry point; `css/main.css` holds styles; `src/main.js` boots the app.
- `src/main.js` statically imports only `src/core/errorReporter.js`, then loads everything else with dynamic `import()`. That way a failure in any later module still appears on screen.
- `src/render/canvasSurface.js` sizes the canvas to its CSS box at `devicePixelRatio` (capped at 3) and sets the context transform so drawing uses CSS pixels. It repaints on resize and when `requestRepaint()` is called (at most once per animation frame). There is no continuous loop. `getSize()` returns the canvas box in CSS pixels.
- `src/world/hex.js`: all hex geometry (see "Hex grid" below). `src/world/hexGrid.js`: bounded hexagon membership (`has(hex)`). The map is radius 40 (4,921 hexes).
- World generation (Task 03): see "Deterministic procedural generation" below. `src/world/world.js` exposes `{ seed, radius, cells, has, tileAt, isWalkable, sanctuary }`, which is the world definition used by rendering and the HUD.
- `src/render/camera.js` (Task 02): pure camera functions.
  - **World space** is hex pixel space at `BASE_HEX_SIZE = 32`. The camera is `{ x, y, zoom, minZoom: 0.4, maxZoom: 2.5, bounds }`, where `(x, y)` is the world point at the viewport centre: `screen = viewportCentre + (world − camera) · zoom`.
  - **Functions:** `panBy`, `zoomAt` (keeps the world point under the cursor or pinch midpoint fixed), and `centerOn`/`centerOnHex` (follow-ready positioning for the player in Task 04). `cameraToView` produces the `GridView` that rendering and hit-testing share.
  - **Bounds:** the centre is clamped to `gridWorldBounds(radius)`, so the map edge can reach mid-screen but the map can't be lost.
  - **Initial zoom** fits about 11 hexes across the shorter side.
  - Resizing keeps the same world point centred.
- `src/render/gridView.js`: helpers for a `GridView { originX, originY, size }`: `hexToScreen`, `screenToHex`, and `visibleHexes(view, w, h, include, padding)`.
  - `visibleHexes` walks only the rows and columns that overlap the viewport (plus one hex of padding), so the cost scales with what's on screen, not with the grid size.
- `src/render/gridRenderer.js`: draws only the visible cells it is given.
  - Tiles are batched into one path per palette colour (9 terrains × 5 elevation shades, from `terrainStyle.js`). Corner offsets are computed once per frame, and outlines are stroked on the same batched paths.
  - Batched paths close each hex with `lineTo` rather than `closePath()`. In Chrome, `closePath()` on paths with thousands of subpaths cost about 8 ms/frame at minimum zoom.
  - Outlines are skipped below 10px hex size, and coordinate labels below 15px. Labels have a dark halo.
  - `src/render/terrainArt.js` draws procedural details, one batched path per mark type. Below 11px there are none; below 18px only simplified trees and peaks; full detail above that. It also draws the sanctuary marker at every zoom.
  - It also draws the neighbour rim, hover and selection highlights, and the `q,r` debug labels.
- `src/ui/pointerInput.js`: pointer events → canvas-local CSS pixels (`clientX - rect.left`), so device pixel ratio never affects picking.
  - **Pointers:** pointer capture keeps drags tracked off-canvas. A press-release within 10px (`TAP_SLOP`) is a tap; further movement becomes a pan, which never selects.
  - **Pinch:** a second touch starts a pinch (zoom about the midpoint, pan with the midpoint). After any multi-touch, nothing selects until all fingers lift. Lifting one finger mid-pinch continues as a pan.
  - **Wheel:** zooms about the cursor (line and page delta modes are normalised, and `ctrlKey` trackpad pinch is more sensitive). It always calls `preventDefault()` (non-passive listener), and Safari `gesture*` events are also prevented.
- `src/ui/hud.js`: the selection readout, the Coordinates toggle (`aria-pressed`), and the + / − / Centre buttons.
- `src/ui/staminaBar.js`: the stamina bar: today's stamina meter, fatigue, the Home estimate and the nightfall Make camp prompt (see "Expedition deck" → "Stamina and fatigue").
- Battle scenes (G08): `src/systems/battleFlow.js` (the world/battle bridge and `createCombatReactions`), `src/ui/battlePanel.js` (the scene dialog), `src/ui/battleText.js` (its text and choices), `src/render/battleArt.js` (the arena). See "Expedition deck".
- `src/data/battleCards.js`, `src/systems/battle.js` (G07): battle cards and the pure battle rules (connected to the game by G08).
- `src/systems/night.js` (G05): nightfall, camp sites, the camp preview, the nightly tick and the expedition's day clock. `src/ui/campText.js` and `src/ui/campPanel.js`: the camp screen and the night's text.
  - Zoom buttons step ×1.25 about the viewport centre and are disabled at the zoom limits.
  - Centre recentres on the player (Task 04; previously the selected hex or the sanctuary).
  - The readout is the single feedback line: the movement hint, the inspected hex, the route preview, travel progress, or why a hex cannot be reached. `#player-status` shows position; `#clock-status` shows the day part, day and turn (Task 06), with the Wait button beside it.
- `src/ui/worldPanel.js`: the Seed button and a `<dialog>` for a new world (typed or Random seed, Cancel, Replace world), with a Save section (status, Export save, Import save) since Task 13. Replace world never replaces anything by itself: it asks for confirmation first (see "Persistence"). The seed is also written to the URL query (`?seed=`) for sharing; the save, not the URL, is what a reload restores. With no save, a URL seed starts that world; an invalid or missing one falls back to a random seed.
- UI and view state (`hovered`, `selected`, `showCoords`, camera) live in `main.js`. They are not game state and are not saved. The current `world` object is replaced as a whole when a new seed is chosen.
- The Task 00 placeholder title scene (`placeholderScene.js`) was removed in Task 01 now that the grid is the main view.
- Error reporting: `window` `error` and `unhandledrejection` handlers, plus a `report()` function for caught errors, add entries to the on-screen `#error-panel`. They never call `preventDefault()`, and caught errors are also passed to `console.error`, so nothing is hidden from the console.
- `.app` uses `touch-action: none`, and `html, body` use `overflow: hidden`, so the play area doesn't scroll or zoom the page.
- Tooling: `npm start` runs `tools/serve.mjs`, a zero-dependency static server (ES modules can't load from `file://`). `npm test` runs `node --test`. There is no build step, and `package.json` has no dependencies.
- GitHub Pages: the repository root is served as-is. All asset paths are relative, and `.nojekyll` turns off Jekyll processing.

## Movement and pathfinding (Task 04)
- **Pathfinding** (`src/world/pathfinding.js`): `findPath(start, goal, { costOf, minCost, maxExpanded })` is a pure A* over the hex grid.
  - `costOf(h)` is the cost of *entering* `h`. Anything other than a finite number ≥ 1 is impassable, which also covers hexes off the map.
  - The heuristic is hex distance × `minCost` (1), so routes are optimal.
  - It uses a binary heap ordered by (f, h, insertion order), so results are deterministic.
  - It returns `{ found, path (start…goal), cost }`, or a `reason`: `blocked` (goal impassable), `unreachable`, or `limit` (the `maxExpanded` cap; kept for an unbounded world later).
  - A failed search on the radius-40 map explores at most the start's region, which takes a few ms.
- **Player** (`src/entities/player.js`): `{ position }` is expedition state. Elapsed time lives only in the world clock (Task 06). It is not saved yet.
- **Rules** (`src/systems/movement.js`):
  - `planRoute(world, from, to)` returns `here | outside | impassable | unreachable | ok`; the `ok` path excludes the start.
  - `checkStep(player, world, to)` is the one-hex step rule: on the map, adjacent, walkable. It changes nothing; the `move` action (Task 06) uses it and applies the step.
  - **Turn cost (decided in Task 06):** one turn per hex entered, whatever the terrain. A step also costs stamina (see "Expedition deck" → "Stamina and fatigue"), and the game plans routes by stamina (`planRoute(..., { stepCost })`); without `stepCost`, terrain `moveCost` weights the route.
- **Travel** (`src/systems/travel.js`): `createTravel({ step, onEvent, delay, schedule, cancel })` walks a path by calling `step` once per hex.
  - The first step happens immediately, then one every `STEP_DELAY_MS` (150 ms). The delay is presentation pacing only; nothing runs while idle, and no timer survives the end of travel.
  - Events: `step`, `arrived`, `stopped`, `blocked` (a re-validated step failed).
  - `stop()` interrupts between steps, and `start()` silently replaces an active route.
  - The timer is injectable, so tests drive it deterministically.
  - Each step is a `move` action through the turn pipeline (Task 06). A step result with `interrupt` (from a reaction) ends travel after that step with an `interrupted` event; the rest of the route stays previewed, as after a stop.
- **Tap intent** (`src/ui/moveIntent.js`): `decideTap(world, { position, preview, travelling }, hex)` is pure and returns `{ stop, action }`.
  - Idle taps:
    - your own hex: inspect it;
    - a walkable neighbour: step;
    - a farther hex: preview the route;
    - the previewed destination again: travel;
    - an impassable or unreachable hex: explain why;
    - off the map: clear.
  - While travelling, any tap stops first. Tapping yourself, the destination, or empty space only stops; other hexes are then handled as idle taps (retarget).
  - Distant moves always need a confirming second tap, on mouse and touch alike. There is no hover preview, because touch has no hover.
  - After a stop, the rest of the route stays previewed, so one tap resumes.
- **UI state** (`main.js`): `ui.preview`, `ui.noWay` and `ui.selected` are view state and are not saved. Readout strings come from `src/ui/travelText.js`, which the browser check mirrors.
  - **Camera follow:** after each step, the camera recentres if the player is within max(2 hexes, 18%) of a viewport edge.
  - **Centre** recentres on the player.
  - **Escape** acts like tapping empty space.
- **Fog (Task 05):** tap intent and route planning take map memory's `isKnown` (see "Fog of war and map memory").
- **Rendering:** `src/render/entityArt.js` draws the step rim, the route (dashed, pale for a preview and gold while travelling, with a dark underlay), the red "no way" cross, and the player. Overlay draw order: terrain, details, sanctuary, step rim, hover, selection, route, cross, player, labels, vignette.

## Fog of war and map memory (Task 05)
- **Storage** (`src/world/mapMemory.js`): `createMapMemory(radius)` keeps one byte per hex in the same dense layout as `world.js`: `FOG.UNKNOWN`, `REMEMBERED` or `VISIBLE`.
  - `observe(center, sightRadius = SIGHT_RADIUS)` demotes the previous visible set to remembered and marks every map hex within `sightRadius` (hex distance, `hexesInRange`) visible. It returns how many hexes were seen for the first time. `SIGHT_RADIUS` is 4.
  - It also offers `stateAt`, `isKnown`, `isVisible`, `knownCount`, `totalCount`, and `knownHexes()` (row order).
  - Sight is a plain radius: no line of sight. Terrain `sightModifier`/`blocksSight`, time of day and the Cartographer upgrade are later modifiers to the radius or to the observed set; storage does not change.
- **State model:** map memory is *player persistent state* (it survives death; see "State model"). `main.js` holds it beside `world` and `player` and replaces it when a new world is created.
  - `serialize()` returns `{ version: 2, radius, known, walked }`, where `known` and `walked` are base64 bitsets in row order (`walked` since G01; see "Expedition deck"). Visibility is not saved; it is recomputed with `observe(player.position)` after loading.
  - `restoreMapMemory(data, radius)` returns `{ ok, memory }` or `{ ok: false, error }` for a wrong version, a radius mismatch, bad base64 or a wrong length, and never half-applies. Nothing calls it yet (Task 13).
- **Update point:** the turn pipeline's visibility stage (`src/core/game.js`) calls `observe` after every successful action. A rejected action reveals nothing.
- **Entities:** `canSee(memory, { at, kind })`: a `landmark` (sanctuary, POIs) is shown once its hex is known; a `mobile` entity (enemies) only while its hex is visible. The renderer uses it for the sanctuary. Since Task 09, enemy drawing, readouts, tap intent and route avoidance use only enemies on visible hexes.
- **No leaks through movement:** `planRoute(world, from, to, { knows })` treats unknown hexes as impassable and returns `unexplored` for an unknown destination before it checks walkability. `decideTap` takes `knows` in its state and returns `{ kind: 'unexplored', at }`. Neighbours are always within sight, so single steps are unaffected. A known hex reachable only through unknown land reads as "cut off" until more is mapped.
- **Rendering** (`gridRenderer.js`, `frame.fog`): unknown hexes are skipped entirely, so only the background shows, and hidden terrain cannot be inferred from colour or outline. Remembered hexes get one batched veil (`REMEMBERED_VEIL`) drawn over terrain, details and the sanctuary. Overlays (route, player, highlights) are drawn above the veil. Without `frame.fog`, everything is drawn as visible.
- **Fog edge** (`src/render/fogArt.js`, drawn by `drawGrid` after the veil and before overlays):
  - `fogFrontier(cells, stateAt)` finds the unknown on-screen hexes next to known ones (`edge`, with the summed direction back toward the map) and the ring after them (`outer`). It works outward from the known cells, so a mostly unexplored screen stays cheap.
  - Four cloud sprites (soft radial blobs on a 128px offscreen canvas) are built once and stamped with `drawImage`: two puffs per edge hex, pushed toward the map so they spill about half a hex over it, and one faint puff per outer hex. Offsets, sizes and sprite choice come from coordinate hashes, so the clouds are static and stable.
  - Clouds are skipped below a 6px hex size, and where no canvas API exists (Node tests).
  - Placement depends only on knowledge, never on hidden terrain.
  - Drag cost at minimum zoom is about 0.45–0.65 ms script per frame (before the clouds: about 0.3).
- **Map dialog** (`src/ui/mapPanel.js`, `#map-button` in the view-control stack): an overview canvas drawn by the same `drawGrid`, with a view from `fitView(memory.knownHexes(), w, h, { maxSize: 16 })` (`gridView.js`; fits the explored area, capped so a small area is not blown up).
  - Tapping a known hex closes the dialog, selects that hex and centres the camera on it. Unknown hexes ignore taps.
  - Opening the map stops travel, because travel steps are timed and would otherwise continue behind the modal.
  - Below 500px viewport height the dialog drops its title and note so it fits without scrolling.
- **Cost:** a per-hex byte lookup while drawing, plus the fog edge (see above).

## Hex grid
- Use axial coordinates `(q, r)`; derive the third cube coordinate `s = -q-r` when needed.
- Neighbor directions: `(1,0)`, `(1,-1)`, `(0,-1)`, `(-1,0)`, `(-1,1)`, `(0,1)`.
- Hex distance: `(abs(dq) + abs(dr) + abs(ds)) / 2`.
- **Orientation: POINTY-TOP** (decided in Task 01). Rows are horizontal. `size` is the circumradius (centre to corner); hex width = `√3·size`, height = `2·size`.
  - Axial → pixel: `x = size·√3·(q + r/2)`, `y = size·1.5·r` (+y is down; (0,0) sits at the origin).
  - Pixel → axial: `q = (√3/3·x − 1/3·y)/size`, `r = (2/3·y)/size`, then cube rounding (`hexRound`).
  - Corners are at angles `60°·i − 30°`, so one points straight up.
  - Do not mix in flat-top formulas.
- `DIRECTIONS` index order is E, NE, NW, W, SW, SE (screen terms, pointy-top).
- Keep coordinate conversion, distance, neighbors, and tile picking in a dedicated module and unit-test them.
- A* should use hex distance as heuristic and terrain movement costs; blocked tiles are excluded.

## Deterministic procedural generation
- Use a seeded PRNG, not `Math.random()` directly in world generation.
- Derive per-region/chunk seeds from world seed plus coordinates so generation order does not change results.
- Separate generated baseline terrain from mutable world state (e.g., depleted node, opened chest, destroyed object).
- World generation should be reproducible from seed and coordinate.
- Prototype may use a bounded map; preserve coordinate-based generation seams and APIs to support chunking later.

### Implementation (Task 03)
- **Seeds** (`src/world/seed.js`): text up to 32 characters (letters, digits, space, `- _ .`), trimmed, with inner whitespace collapsed, case-sensitive. `seedToNumber` is FNV-1a plus a murmur finaliser (`hashString`).
- **Randomness** (`src/core/rng.js`): `createRng` (mulberry32) derives per-layer noise seeds in a fixed order. `hashInts(seed, a, b, c)` is the stateless coordinate hash behind noise gradients. `src/core/hash.js` remains cosmetic only (render jitter).
- **Noise** (`src/world/noise.js`): 2D gradient noise with 16 hashed gradients and quintic fade, and `fbm` octave sums. Samples are taken at the unit-size pointy-top hex centre, so the noise is isotropic on screen.
- **Layers** (`src/world/worldGen.js`, `createTerrainGenerator(seedNumber).tileAt(q, r)`):
  - Elevation is 4-octave fbm plus ridged noise (`(1−|n|)^4`) under a low-frequency mask, which gives mountain ridges in some regions only.
  - Water: deep below 0.315, shallow below 0.36.
  - Rivers are hexes on the negative side of the zero contour of a separate noise field that have a positive neighbour. That set is connected on a hex grid, giving one-hex-wide continuous rivers. Rivers are allowed below mountain elevation, so they rise at the peaks.
  - Moisture is its own fbm, wetter near rivers and on low ground.
  - Classification by elevation bands (sand shore, hills, rocky, mountains), then moisture (grassland, forest, dense forest, dry sand scrub). A small detail noise roughens band edges.
  - Local rules read only *raw* neighbour values, so they stay order-independent:
    - a tile matching none of its 6 neighbours takes the most common neighbouring terrain;
    - deep water next to land becomes shallow;
    - a river hex with no water neighbour reverts to its ground.
  - A raw-tile memo is only a speed-up; results never depend on it.
- **Tile** shape: `{ q, r, terrain, elevation, moisture, river }`. `GENERATOR_VERSION` (currently 1) must be bumped when output changes; a golden-fingerprint test guards this.
- **Sanctuary** (`world.js`): flood-fill the walkable regions and take the largest. Then scan hexes within 0.75·R in order of distance from the centre and pick the first grassland hex (falling back to any walkable land with cost ≤ 2) whose six neighbours are all walkable. Over 200 test seeds it always landed on grassland within 7 hexes of the centre and could reach at least 94% of walkable land.
- **Chunking later:** terrain needs no chunk seeds, because `tileAt` is already pure in (seed, q, r). A chunk is an axial block evaluated on demand, with `hashInts(worldSeed, cq, cr)` available for chunk-local features (POIs). Only sanctuary placement is global on the bounded map; an unbounded world would run the same search over a fixed spawn region around (0,0).
- **Generation cost** is about 15 ms for 4,921 tiles in Node on this machine.
- **No roads:** dropped from the design (2026-11-28). (Ruins are points of interest since Task 08.)
- **Deferred:** rivers are noise contours, not flow-simulated, so a river can occasionally loop or end inland at high ground.

## State model
Keep the distinction between:
- **World definition:** seed-driven terrain and initial entities.
- **Persistent world changes:** opened containers, depleted resources, changed objects, discovered POIs.
- **Player persistent state:** map memory, knowledge, upgrades, sanctuary state.
- **Expedition state:** carried loot, current position, temporary status, expedition statistics.
- **UI state:** selected tile, open panel, hover, path preview. UI state should not contaminate saved world state unnecessarily.

## Turn/action pipeline
Actions should be explicit and validated. Suggested pipeline: validate action → apply player action → advance turn/clock → enemy/environment response → update visibility → emit log/events → save. Ensure invalid actions do not consume a turn. Path-following invokes one movement action per step and can be interrupted.

### Implementation (Task 06)
- **Game state** (`src/core/game.js`): `createGame(world)` returns `{ world, player, memory, changes, journal, clock, log, enemies }` (`changes` since Task 07, `journal` since Task 08, `enemies` since Task 09): the player on the sanctuary, map memory with the start observed, the clock at turn 0. `main.js` holds one `game` and replaces it whole for a new world; its `world`/`player`/`memory` variables are shorthands for the game's parts.
- **Actions** (`src/core/actions.js`): plain objects `{ type, ...params }`. Each definition has `cost` (integer ≥ 1), `validate` (must not change anything) and `apply`. Current actions: `move { to }` (adjacent walkable hex), `wait`, `gather { at }` (Task 07), `interact { at }` (Task 08), and `attack { at }`, `defend`, `flee`, `use { item }` (Task 10), `equip { item }`, `unequip { slot }` (Task 11); each costs 1 turn. `validateAction` also rejects non-objects (`badAction`), unknown types (own properties only: `unknownAction`) and malformed targets (`badTarget`).
- **Not actions:** inspecting, previewing or planning routes, panning, zooming, the Map and Seed dialogs. They change UI state only and never take a turn.
- **Pipeline** (`createTurnSystem({ reactions, onSave, sightRadius }).perform(game, action)`):
  1. validate: on failure return `{ ok: false, action, reason }`; nothing changed, logged, reacted or saved;
  2. apply the player's effect;
  3. advance the clock by `cost`; a day-part boundary adds a `dayPart` event;
  4. reactions, in registration order: `(game, { action, turn, time, from, events })` (`from` and `events` since Task 10) may return `{ events, interrupt }`. They see the applied action and the new turn but the previous visibility. The first `interrupt` wins. `main.js` registers `createCombatReactions()`: the enemy reaction (Task 09) with real blows, then the player's condition (Task 10, `src/systems/combat.js`);
  5. visibility: `memory.observe(player.position)`;
  6. log: events appended to `game.log` (plain data, newest last, capped at `LOG_LIMIT` = 100);
  7. save: `onSave(game, result)` (`null` until Task 13).
  It returns `{ ok: true, action, cost, turn, time, events, revealed, interrupt }`.
- **Clock** (`src/core/clock.js`): `{ turn }` is the only time state. `timeOf(turn)` derives `{ day (from 1), part, partIndex, turnInPart }`. Four day parts (morning, afternoon, evening, night) of `TURNS_PER_DAY_PART` = 12 turns, so 48 turns a day (about half an hour per turn); turn 0 is day 1, morning. `advanceClock` reports `partChanged`/`dayChanged`. `serializeClock`/`restoreClock` give a versioned, validated save form (`{ version: 1, turn }`), not called yet (Task 13). Day parts have no gameplay effect yet; sight, enemies and events can read `timeOf` later.
- **Idle:** nothing advances time except `perform`. Travel's 150 ms step delay is pacing only: each step is a separate `perform`, and stopping leaves no timer.
- **UI:** `src/ui/clockText.js` formats the clock ("Morning · day 1 · turn 0") and events ("Evening draws in", "Day 2 dawns"); an action's events are appended to its readout line. The clock chip has a day-part mark (`data-part`). **Wait** is disabled while travelling (taps already stop travel; disabling avoids a button that does two things). There is no log panel yet; `game.log` is kept for the journal/log UI (Task 14).

## Resources and gathering (Task 07)
- **Data** (`src/data/resources.js`): `RESOURCES` (wood, stone, herbs, food) and `NODE_KINDS`: `deadfall` (wood), `looseStone` (stone), `herbPatch` (herbs), `berryBushes` (food, land only), `fishShoal` (food, water only). Each kind has `yield` (units per gather: 2 for wood and stone, 1 otherwise) and `uses` [min, max] (gathers before it is spent). `nodeKindFor(resource, terrain)` picks the kind; `validateNodeKind` is tested.
- **Placement** (`src/world/resourceNodes.js`, *world definition*): `nodeForTile(seedNumber, tile)` is pure.
  - A hex holds a node if `hash(seed, q, r, 1) < NODE_DENSITY (0.15) × the terrain's best suitability`.
  - The resource is drawn from a second hash, weighted by suitability (`TERRAIN[...].resources`), and `uses` from a third.
  - The sanctuary hex never holds one.
  - `createWorld` adds `resourceAt(h)`, `resourceNodes` (row order) and `resourceLayoutVersion` (`RESOURCE_LAYOUT_VERSION` = 1; a golden test guards it). The everwake map has 490 nodes (about 10%).
  - Nodes can sit on impassable hexes (mountain stone, deep-water fish).
- **World changes** (`src/world/worldChanges.js`, *persistent world changes*): `game.changes` records gathers taken per hex (`gathersTaken`, `recordGather`). Remaining = `node.uses − gathersTaken`; the generated node is never modified.
  - `serialize()` → `{ version: 1, gathered: [[q, r, taken], …] }` (sorted).
  - `restoreWorldChanges` validates it (version, shape, positive counts, no duplicates) and never half-applies. Nothing calls it yet (Task 13).
  - There is no regrowth: spent stays spent.
- **Inventory** (`src/systems/inventory.js`, *expedition state*): gathering adds to the one inventory with `addItem`. Since Task 11 it also holds equipment; see "Inventory, items and equipment (Task 11)".
- **Rules** (`src/systems/gathering.js`):
  - `nodeState(game, h)` returns `{ at, node, def, left }`.
  - `checkGather(game, at)` checks in this order: `outside`, `unexplored` (so nothing about an unmapped hex leaks), `noNode`, `tooFar` (more than `GATHER_REACH` = 1 hex), `depleted`.
  - `gatherFrom` records one gather, adds the yield, and returns a `gathered` event.
  - `gatherOptions(game)` lists the nodes in reach: own hex first, then neighbours in `DIRECTIONS` order.
  - `planApproach(world, from, target, { knows })` finds the cheapest mapped route to a walkable neighbour of `target`, or `null`.
- **Action:** `gather { at }`, cost 1 (`src/core/actions.js`). `apply` may now return `{ events }`; the pipeline puts the action's own events before the clock's `dayPart` event. Gathers go into `game.log`.
- **Tap intent:** `decideTap` takes `nodeAt` (a mapped hex with a node that has gathers left) and `travelTarget`. For an *impassable* hex with a live node:
  - `node` when adjacent (inspect; gather with the button);
  - otherwise `approach`: a preview `{ destination: approach hex, target: node, path, cost }`. Tapping the node again (`preview.target`) travels;
  - `blocked` when `planApproach` finds no route.
  A spent node there is plain `impassable`. Walkable node hexes keep the normal step/preview behaviour (you gather standing on them). While walking to a node, tapping it only stops. Stop/interrupt keeps `target` on the remaining preview, so one tap on the node resumes.
- **UI** (`main.js`, `hud.js`, `src/ui/gatherText.js`):
  - **Gather buttons:** `#gather-actions` holds one button per option ("Gather wood", plus "here" or a direction arrow; the accessible name spells out node, direction and gathers left). It is hidden when there are none and while travelling. The buttons are rebuilt only when the set changes, and a click still goes through the pipeline.
  - **Inventory:** `#inventory-status` shows "Wood n · Stone n · Herbs n · Food n" with colour dots (`itemText.inventoryEntries` since Task 11; it stays limited to the four resources so the line never covers the map).
  - **Readouts:** readouts about a mapped node hex append `nodeNote` ("· Deadfall (wood) · 2 gathers left" / "· … · picked clean"). After a gather, the readout is the turn's events (`clockText.describeEvents`).
  - **Layout:** `.hud-bottom` stacks the Gather row above the readout.
- **Rendering** (`src/render/resourceArt.js`):
  - **Glyphs:** a node glyph sits on a dark disc at (0.34, 0.4)·size from the hex centre, clear of the player figure. Glyphs are batched per kind.
  - **Zoom levels:** below a 12px hex they are coloured dots, and below 6px nothing is drawn.
  - **Spent nodes:** a faint dashed ring.
  - **Fog:** nodes are drawn after the sanctuary and before the remembered veil, only on mapped hexes (landmarks).
  - **Gather rings:** `drawGatherTargets` rings the nodes in reach after the step rim.
  - The Map dialog also draws nodes.
  - Drag cost at minimum zoom is unchanged (about 0.5–0.6 ms script per frame).

## Points of interest and the journal (Task 08)
- **Data** (`src/data/pois.js`): `POI_TYPES` ruins, camp, chest, shrine, cave. Each type has `names` (a place's name is picked by hash), `verb`/`done` (Search/searched, Open/opened, Read/read), `uses` [min, max] (ruins 2–3, the rest 1) and an `effect`:
  - `finds`: a weighted `finds` table of `{ resource: count }`. Every entry is non-empty, and `validatePoiType` is tested.
  - `reveal`: the shrine, with `revealRadius` 7.
- **Placement** (`src/world/poiPlacement.js`, *world definition*): axial cells of `CELL` = 7.
  - A cell proposes at most one POI (70% chance): it samples 6 hashed hexes and scores every type on each with `poiSuitability(tile, neighbours)`, times a per-type weight and hashed jitter. It proposes the best if the score is at least 0.45.
  - A proposal is dropped if a higher-priority proposal (hash, then cell order) lies within `MIN_SPACING` = 4, or a same-type one within `SAME_TYPE_SPACING` = 9. Only cells up to two away are read, so the result is order-independent and chunk-ready.
  - Allowed hexes: walkable, not water, no resource node, at least `SANCTUARY_CLEARANCE` = 3 from the sanctuary. So placement depends on the node layout and on the sanctuary (the sanctuary is global on the bounded map).
  - `createWorld` adds `seedNumber`, `poiAt(h)`, `pois` (row order) and `poiLayoutVersion` (`POI_LAYOUT_VERSION` = 1; a golden test guards it). The everwake map has 50 POIs. Placement adds about 5 ms to world creation.
  - `rollFind(seedNumber, poi, useIndex)`: what each use yields is a hash of (seed, hex, use), so it is part of the world definition. Opening a chest reveals it; it is not rolled at that moment.
- **Discovery** (`src/systems/pois.js` `discoverIn`):
  - A POI is discovered when its hex becomes known. "Discovered" therefore means "its hex is mapped", and there is no separate flag to keep in sync.
  - `mapMemory.observe` now also returns `newly` (the hexes seen for the first time), and `mapMemory.reveal(center, radius)` marks unknown hexes REMEMBERED without sight, returning `newly` too.
  - The pipeline's visibility stage passes `newly` to `discoverIn`. Its `discovered` events (`{ at, poi, name, from }`, nearest first) follow the reactions' events, and the first discovery sets `interrupt: { reason: 'discovery' }` unless a reaction already did. So travel stops when a POI is sighted. A discovery on a route's last step still reads as arrival.
  - `createGame` discovers what is in sight of the start at turn 0 (log and journal).
  - Shrine discoveries come from the action's own apply step and do not interrupt.
- **Rules:**
  - `poiState(game, h)` returns `{ at, poi, def, used, left }`.
  - `checkInteract` checks, in order: `outside`, `unexplored`, `noPoi`, `tooFar` (more than `INTERACT_REACH` = 1, as for gathering), `spent`.
  - `interactWith` records one use, then either adds the find to the inventory or reveals the shrine's radius and discovers what is there.
  - `interactOptions`: own hex first, then neighbours in `DIRECTIONS` order.
- **Action:** `interact { at }`, cost 1 for every type, so turn costs are uniform. Events: `interacted { at, poi, name, use, left, found? | revealed? }`, then any `discovered`.
- **World changes:** `recordPoiUse` and `poiUsesTaken`; remaining = `poi.uses − taken`. The save form is version 2: `{ version, gathered, pois }`. `restoreWorldChanges` still accepts version 1 (read as no POI uses).
- **Journal** (`src/systems/journal.js`, *player persistent state*): `game.journal`.
  - The pipeline's log stage records every `discovered`/`interacted` event with its turn (`record(events, turn)`).
  - It is not capped (it is bounded by the POIs on the map), unlike `game.log`.
  - `serialize`/`restoreJournal` give a versioned, validated form (turns in order, known types, hex and names). Nothing calls them yet (Task 13).
- **UI:**
  - `main.js` `contextOptions()` lists POI options, then gather options. `hud.showActions` builds one row (`#context-actions`, `hud-button--interact` / `hud-button--gather`), and `onAction(index)` sends `interact` or `gather` through the pipeline.
  - Readouts append `poiText.poiNote` after the node note.
  - Event text lives in `src/ui/poiText.js`, which `clockText.describeEvent` uses. Bearings are screen sectors (E, NE, NW, W, SW, SE) of the pixel offset from the player.
  - The **Journal** dialog (`src/ui/journalPanel.js`, `#journal-button` under Map) lists entries newest first, with day and day part. Tapping an entry closes the dialog, selects that hex and centres on it. Opening it stops travel.
- **Rendering** (`src/render/poiArt.js`):
  - **Glyphs:** a glyph sits on a dark disc at (−0.42, −0.2)·size from the hex centre, so it stays visible beside the player and opposite resource glyphs. A gold glint means uses are left; a used POI is drawn at 55% opacity, with an open chest lid and a dark shrine rune.
  - **Zoom levels:** below an 18px hex, POIs are type-coloured diamonds; below 4px nothing is drawn.
  - **Fog:** POIs are drawn after nodes and before the remembered veil, on mapped hexes only.
  - **Interact rings:** `drawInteractTargets` rings the POIs in reach.
  - The Map dialog draws POIs too and has a "Place" legend key.
  - Drag cost is unchanged against Task 07 (`npm run perf` on both builds, within noise).
- **Deferred:** cave interiors (a cave mouth is searched once from outside), items other than the four resources as loot (done in Task 11), and any use of journal knowledge for progression (Task 12).

## Enemies and AI (Task 09)
- **Data** (`src/data/enemies.js`): `ENEMY_TYPES` wolf, boar, skeleton. Each has `health`, `attack`, `defense` (for combat, Task 10), `detectRange`, `leashRange`, `moveEvery`, `attackRange`, an optional `territory` and `charge`, a `behaviour` line and a terrain `habitat`. `validateEnemyType` is tested. It requires `detectRange` ≤ the player's sight radius (4) and `leashRange` > `detectRange`.
  - **Wolf:** health 8, attack 3. Notices you at 4 hexes and gives up beyond 8. Lives in woods and hills.
  - **Boar:** health 12, attack 5, defense 1 (2 until Task 10). Notices you at 3 hexes. Gives up beyond 5 hexes, or when you are more than 5 from its home (`territory`). Charges from exactly 3 hexes along a straight hex line. Lives in grassland and forest.
  - **Skeleton:** health 10, defense 2 (3 until Task 10). Notices you at 3 hexes and gives up beyond 10. Moves only on even turns (`moveEvery` 2). Guards ruins.
- **Placement** (`src/world/enemyPlacement.js`, *world definition*): `placeEnemies(seedNumber, ctx)`.
  - **Beasts:** axial cells of `CELL` = 8. 45% of cells hold one. It goes on the best of 5 hashed hexes in the cell's interior, so beasts from neighbouring cells are at least 2 apart. Its archetype is the one whose habitat suits that terrain best, with hashed jitter.
  - **Ruin guards:** a skeleton beside 80% of ruins, on the first allowed neighbour from a hashed direction. A beast within `GUARD_SPACING` = 3 of a guard is dropped.
  - **Allowed hexes:** walkable, not water, no POI, and at least `CLEARANCE` = 10 from the sanctuary. So nothing within sight of the start can notice you there.
  - `createWorld` adds `enemySpawns` (`{ id, type, q, r }` in row order, where `id` is the index) and `enemyLayoutVersion` (`ENEMY_LAYOUT_VERSION` = 1; a golden test guards it).
  - The everwake map has 34 enemies: 9 skeletons, 11 wolves and 14 boars.
- **Roster** (`src/systems/enemies.js` `createEnemies`, *live world state*): `game.enemies` is `{ list, at(h), add(type, at), moveTo(enemy, h) }`.
  - Each enemy is `{ id, type, home, position, health, mode }`.
  - `at(h)` returns the living enemy on a hex. `moveTo` keeps the hex index in step.
  - It is saved whole since Task 13 (`serialize`, `restoreEnemies`), so a reload mid-chase resumes the chase. Between expeditions `reset()` sends every living enemy home, healed and idle; fallen enemies stay fallen (Task 12).
- **AI** (`createEnemyReaction({ attack })`, registered in `main.js`): every living enemy acts once per successful action, in id order. It acts after the player's action and the clock, and before visibility. Nothing runs on refused actions or while idle.
  - **`idle`** (at home): when the player comes within `detectRange`, it switches to `hunting`, emits an `enemyDetected` event and sets `interrupt: { reason: 'enemy' }`. It then acts in the same turn.
  - **`hunting`:** it may give up (`enemyDisengaged`, reason `distance`, `territory` or `sanctuary`) and switch to `returning`. Otherwise:
    - within `attackRange`, it attacks (calls `attack`; interrupts);
    - else, on its move turns, it moves one hex along an A* route (`findPath`, terrain move costs, `PATH_LIMIT` = 400 nodes). The route avoids other enemies, the player and the ward. If there is no route, it waits;
    - a charger at exactly `charge` hexes on a straight line with clear ground dashes `charge − 1` hexes and attacks with `{ charge: true }`.
  - **`returning`:** walks home the same way and becomes `idle` there. If it notices the player again on the way (and the player is not out of bounds), it switches back to hunting.
  - Being noticed and being attacked interrupt travel. A chase in progress does not.
  - **Sanctuary ward:** the hexes closer than `SANCTUARY_WARD` = 2 to the sanctuary (the sanctuary and its six neighbours). Enemies never enter them. A player inside the ward is never noticed, and stepping into it ends any chase.
  - **Occupancy:** at most one enemy per hex, and never on the player's hex. The `move` action is refused with `occupied` (no turn passes) for a hex with a living enemy.
  - `enemyIntent(game, enemy)` derives `idle | approach | charge | attack | return` from mode and positions. Intent is not stored.
- **Combat handoff:** `attack(game, enemy, { charge, parting, action })` returns events. The game passes `systems/combat.js` `enemyStrike` (Task 10). The default `stubAttack` (damage 0, `stub: true`) is kept so AI tests do not depend on damage.
- **Breaking off (Task 10):** reactions receive `from` (the player hex before the action). A hunting enemy that was within reach of `from`:
  - after a plain `move` out of its reach gets a **parting strike** (`parting: true`) and does not move that turn;
  - after `flee` loses its turn (no move, no attack).
  Once the player is at 0 health, no further enemy acts that turn.
- **Player-facing rules:**
  - `decideTap` takes `enemyAt` (visible enemies only). Tapping an enemy hex inspects it (`kind: 'enemy'`, no turn), even when it is adjacent.
  - `planRoute` takes `avoid`; the page plans routes around visible enemies.
  - If an enemy steps onto a route, that travel step is refused (`occupied`) and the readout says which enemy blocks it.
- **UI text** (`src/ui/enemyText.js`):
  - **Readout notes:** "· Wolf · health 8/8 · hunting you". The intents read "has not noticed you", "hunting you", "about to charge", "in striking range" and "heading back".
  - **Inspecting** an enemy also shows its archetype's behaviour line.
  - **Events:** "A wolf has noticed you · 3 hexes north-east", "The boar charges into you …", "The wolf gives up the chase", "The boar turns back to its ground", "The skeleton will not follow you into the sanctuary".
  - `clockText.describeEvent` routes `enemy*` events here. Enemy events go to `game.log`, not to the journal.
- **Rendering** (`src/render/enemyArt.js`, drawn after the route and the "no way" marker, before the player):
  - **Figures:** a wolf (lean grey profile, pointed ears, amber eye), a boar (brown and humped, with bristles and a pale tusk) and a skeleton (skull, ribcage, limbs).
  - **Zoom levels:** below a 14px hex they are type-coloured tokens (wedge, block, diamond). Below 4px nothing is drawn.
  - **Health bar:** a red bar above each enemy from a 10px hex.
  - **Intent ring** around the hex: amber while hunting, red when about to strike or charge, dashed grey when heading back, none while unaware.
  - Only enemies on visible hexes are drawn. The Map dialog shows none, because it is a map of remembered land. The step rim skips hexes with an enemy.
- **Browser check:** the general flows only choose routes that never come within any enemy's detection range (`quietPath`). Enemies therefore stay home, and the existing mirrors still hold. Idle enemies in sight appear in the expected readouts. `verifyEnemies` mirrors every turn with a Node game run through the real pipeline.
- **Deferred:**
  - enemy persistence and respawning (Tasks 12–13);
  - line of sight, and night or terrain effects on detection;
  - wandering while unaware;
  - packs;
  - enemies in the Map dialog.

## Combat (Task 10)
> **Superseded in part by G08** (see "Expedition deck" → "Battle scene"): fights are battle scenes now. The on-map `attack`, `defend` and `flee` actions, parting strikes and the combat buttons below are gone; blows, cover, defeat and sanctuary recovery remain.

- **Where:** `src/systems/combat.js` (rules), `src/data/consumables.js`, terrain `cover` (`src/data/terrain.js`), `src/ui/combatText.js`, `src/ui/contextActions.js`, `src/ui/defeatPanel.js`. There is no combat mode: an encounter is ordinary turns on the hex map, through the same pipeline.
- **Player stats** (`src/entities/player.js`): `player.health` / `player.maxHealth` (24) are expedition state. Attack and defense are not stored: `playerStats(player)` derives them from `PLAYER_BASE` plus worn equipment (Task 11: base 2/0, starting kit 4/1). Since Task 12 `maxHealth` is set at the start of each expedition from the base plus Survivor.
- **Blows** are deterministic: `damage = max(1, attack + charge bonus − (defense + cover + defend bonus))`.
  - `cover` is the defender's terrain: forest 1, dense forest 2, else 0. It applies to the player and to enemies.
  - Defend adds `DEFEND_BONUS` = 2 against every blow that turn (the enemy strike reads `action.type === 'defend'`; nothing is stored).
  - A boar's charge adds `CHARGE_BONUS` = 2.
  - Enemy stats were retuned: boar defense 1 (was 2), skeleton defense 2 (was 3). With base stats a wolf takes 3 blows, a boar 4, a skeleton 5.
- **Actions** (`src/core/actions.js`, one turn each; refusals cost nothing):
  - `attack { at }`: a living enemy in sight on a neighbouring hex. Refusals in order: `badTarget`, `outside`, `noEnemy` (also for unseen hexes, so nothing leaks), `tooFar`, `sanctuary` (no fighting from the ward: enemies never enter it, so it would be a free hit). An idle or returning enemy that is struck turns to hunt. At 0 health it is removed (`enemies.kill`, which frees its hex), emits `enemyDefeated` and never acts again. Dead enemies stay dead for now (respawning: Tasks 12–13).
  - `defend`: only while an enemy in sight is hunting you (`noThreat`).
  - `flee`: only while a hunting enemy is within its reach of you (`notEngaged`). `fleeTarget` picks the walkable, unoccupied neighbour farthest from every enemy in sight, which must be at least 2 from all of them (else `cornered`); ties go nearer the sanctuary, then cheaper ground, then `DIRECTIONS` order. See "Breaking off" under Enemies for its effect.
  - `use { item }`: herbs heal 5, food 3, capped at maximum health. Refusals: `notUsable`, `noItem`, `fullHealth`. `inventory.removeItem` was added. (Task 11 moved this to `systems/items.js` and extended it to every consumable.)
- **Reactions** (`createCombatReactions()`, registered by `main.js` and the browser check): the enemy reaction with `enemyStrike`, then `createConditionReaction()`:
  - at 0 health, **defeat**: the player is moved to the sanctuary with full health, every hunting enemy switches to `returning`, and a `defeated { at, id, enemy }` event is emitted (the felling blow is found in the turn's events, which reactions now receive as `ctx.events`). Since Task 12 a defeat also ends the expedition (see "Expeditions, progression and the sanctuary");
  - otherwise, ending a turn on sanctuary ground while hurt restores `SANCTUARY_RECOVERY` = 2 (`recovered` event).
- **Events:** `playerAttack`, `enemyDefeated`, `defended`, `fled`, `used`, `recovered`, `defeated`; `enemyAttack` now carries `parting`, `guarded`, `cover`, `health`, `maxHealth`. All go to `game.log`; none to the journal. Text: `combatText.describeCombatEvent` (routed by `clockText.describeEvent`), and `enemyText` words real blows ("The wolf strikes as you pull away: 2 damage · health 22/24").
- **UI:**
  - `#health-status` under the position line: "Health 22/24" over a bar (`--hp`), red border at a third or less; `role="meter"` with value attributes.
  - The context row (`src/ui/contextActions.js`, shared with the browser check): Attack per adjacent enemy (arrow and damage), Defend, Flee (arrow), Use/Eat while hurt, then POI and Gather buttons. Only valid options are shown, and each press still goes through the pipeline; a refusal is explained by `describeCombatRefused`.
  - The readout after a combat action is the turn's events ("You strike the wolf for 3 · wolf 5/8 · The wolf attacks: 2 damage · health 22/24").
  - Defeat: `main.js` drops any route, recentres on the sanctuary, sets the readout to the turn's events and, since Task 12, opens the sanctuary screen with the expedition report (the defeat dialog was removed).
  - Tapping an enemy still only inspects it (no turn); attacking is always a button, so a mis-tap never starts a fight.
- **Deferred:** loot and rewards from enemies (done in Task 11), defeat costs and the report (Task 12), enemy persistence and respawning (Tasks 12–13), ranged attacks, randomness in blows, elevation effects.

## Inventory, items and equipment (Task 11)
- **Data** (`src/data/items.js`, replaces `data/consumables.js`): `ITEMS` keyed by id, each with `name` (`plural` where it differs), `kind` and `about`:
  - `material`: wood, stone;
  - `consumable` (`verb`, `heal`): herbs 5, food 3, rations 4, healingPotion 12;
  - `weapon` (`attack`): huntingKnife 2, shortSword 3;
  - `armor` (`defense`): paddedJerkin 1, ringMail 2.
  The gathered resources keep their ids, so gathering is unchanged. `SLOTS` = weapon, armor; `slotOf(id)` is the item's kind when that is a slot. `validateItem` is tested. Loot tables (POI `finds`, enemy `loot`) are `[weight, { item: count }]`: `pickWeighted(table, u32)` rolls one, `validateLootTable` checks that the items exist, and `freezeLootTable` freezes one.
- **Inventory** (`src/systems/inventory.js`, *expedition state*): `{ items: { id: count }, equipped: { weapon, armor } }`. It is the single source of truth for everything carried. A worn item sits in its slot and is **not** counted in `items`. `equip(inv, id)` moves one unit in and returns the replaced id (which goes back into `items`); `unequip(inv, slot)` moves it out. `equipmentBonus` sums worn stats. `addItem` now refuses unknown ids. `createInventory(start)` takes a starting kit.
- **Starting kit** (`entities/player.js` `STARTING_KIT`): knife and jerkin worn, 2 rations and 1 healing potion carried. `PLAYER_BASE` is bare-handed (attack 2, defense 0), so the kit restores the Task 10 tuning (4/1).
- **Rules** (`src/systems/items.js`): three actions, each costing **1 turn** through the pipeline, so enemies react (changing gear mid-fight has a price):
  - `use { item }`: refusals `notUsable` (unknown, material or gear), `noItem`, `fullHealth`. The `used` event now also carries `left`.
  - `equip { item }`: refusals `notEquipment`, `noItem` (none spare), `alreadyEquipped` (the same item is already worn). Emits `equipped { item, slot, replaced, attack, defense }`.
  - `unequip { slot }`: refusals `badSlot` (own-property check), `emptySlot`. Emits `unequipped { item, slot, attack, defense }`.
  Checks change nothing, so a refusal costs no turn. `useOptions` (the context row's Use buttons) lists every carried consumable while hurt. `inventoryView(game)` is the Pack's whole view model (stats, slots with their unequip check, carried items in item order, each with a `use`/`equip` action and its check).
- **Rewards:** POI find tables now include potions, rations and gear (ruins, chests, camps, caves; `rollFind` uses `pickWeighted`; the placement layout is unchanged). Enemy types have `loot`: wolf food 1–2, boar food 2–3, skeleton a potion, short sword or ring mail. `enemyPlacement.rollLoot(seed, enemy)` hashes (seed, home hex), so loot is part of the world definition like a chest's contents. `attackEnemy` adds it to the inventory when the enemy falls, and `enemyDefeated` carries `loot`.
- **UI:**
  - `src/ui/itemText.js`: item nouns and bundles ("1 stone, 2 healing potions"; `poiText.describeFound` delegates to it), the HUD line, item events (routed by `clockText.describeEvent` before combat), refusals, and the Pack's lines and buttons.
  - `src/ui/inventoryPanel.js`: the **Pack** dialog (`#pack-dialog`), opened by `#pack-button` beside the inventory line. Every button is one pipeline action via `main.js` `onAction`. Buttons that fail their check are disabled, with a short reason beside them. The dialog stays open, re-renders and shows the outcome in `#pack-message`; focus returns to the same button (`data-key`). Opening it stops travel, and a defeat closes it before the defeat notice.
  - The Pack button sits in the status block rather than the right-hand icon stack: a sixth icon crowded the stack into the top bar at 844×390. On short screens the dialog hides its title and note and scrolls as one panel (no nested scrolling list).
- **Deferred:** carry capacity and weight (the design allows deferring it, and nothing displays it); dropping items; durability; crafting with materials; what a defeat costs in carried items (Task 12); saving the inventory (Task 13).

## Expeditions, progression and the sanctuary (Task 12)
- **State:**
  - `game.expedition` is *expedition state*: `{ number, status: 'active' | 'ended', startTurn, knownAtStart, tally }`.
  - `game.progress` is *player persistent state*: `{ insight, upgrades: { id: level }, history: [report…] }`.
  - `createGame` starts expedition 1 at turn 0.
  - Both are saved with the game (Task 13).
- **Pipeline:** stage 7 (`systems/expedition.js` `recordTurn`) adds each successful turn to the tally from its action and events:
  - steps (`move`/`flee`) and the farthest distance from the sanctuary;
  - `gathered`; `found` (POI finds and enemy loot);
  - `defeated` by type; `places` (`discovered`) and `explored` (`interacted`).
  - Hexes mapped is derived as `memory.knownCount − knownAtStart`. The start's own view does not count.
  - A `returned` or `defeated` event finishes the expedition. The result carries `ended` (the report) or null.
  - The save stage moved to 8.
- **Ending:** both endings are ordinary one-turn actions or turns, so enemies, logging and saving behave as usual.
  - **Return:** the `return` action (`checkReturn`) works on sanctuary ground (the ward) once the expedition has taken a turn. Refusals: `notAtSanctuary`, `notStarted`, `noExpedition`. It puts the player on the sanctuary hex.
  - **Defeat:** the Task 10 condition reaction still carries the player home. The expedition then empties the pack.
  - `finishExpedition` files the report: the tally summary, `outcome`, `cause` (enemy type), the `insight` breakdown, and `pack` (what was kept or lost).
  - It adds the insight to the balance and appends the report to `history`.
  - While an expedition is ended, `validateAction` refuses every action with `noExpedition`.
- **Loot rule:** returning keeps everything carried and worn. A defeat loses everything carried and worn.
- **Setting out** (`core/game.js` `setOut` → `beginExpedition`) takes no turn. The clock carries on.
  - It replaces `game.player`: on the sanctuary, at full health, with `maxHealthOf` (base + Survivor).
  - **Pack:** after a return, the kept pack is passed through `resupply`, which tops supplies up to the starting kit and wears kit gear in empty slots (a carried spare first). After a defeat, the pack is the starting kit.
  - `enemies.reset()` sends survivors home.
  - It observes the start with the current sight radius and discovers places in view.
  - The `setOut` event and any discoveries are logged.
- **Kept across expeditions:** the world and seed, map memory, the journal, world changes, fallen enemies, the clock, insight, upgrades and history.
- **Insight** (`systems/progression.js` `INSIGHT`) rewards discovery over fighting. It is the same for either ending:
  - 1 per 5 hexes mapped;
  - 5 per place discovered;
  - 2 per place use;
  - 3 per enemy defeated.
  A careful 24-turn walk out and back earns about 40.
- **Upgrades** (`src/data/upgrades.js`; costs rise per level; `validateUpgrade` is tested). Effects are derived from the levels owned (`effectsOf(game)`) and never copied:
  - **Survivor:** +4 maximum health per level (3 levels: 25/50/90).
  - **Cartographer:** +1 sight radius per level (40/80). The pipeline's visibility stage uses `sightRadiusOf(game)` unless `createTurnSystem` is given `sightRadius`. Detection ranges stay within sight.
  - **Pathfinder:** enemies' detection range −1 per level, never below 1 (30/60). `enemies.js` `detectRangeOf`.
  - **Scavenger:** +1 per gather per level (30/60). `gathering.js` `gatherFrom`.
  `checkBuy`/`buyUpgrade` work only between expeditions. Refusals: `unknownUpgrade` (own properties only), `onExpedition`, `maxed`, `tooCostly`. A refusal changes nothing. Bought levels apply from the next set-out.
- **UI:**
  - The context row offers **Return** last, on sanctuary ground once the expedition has begun (`contextActions`, `expeditionText.returnButton`).
  - When an expedition ends, `main.js` `showEnded` stops travel, closes the Pack, shows the turn's events in the readout, recentres and opens the **sanctuary screen** (`src/ui/sanctuaryPanel.js`, `#sanctuary-dialog`). It shows:
    - the report title and summary;
    - a row per stat (distance, time, hexes mapped, places, gathered, found, enemies, ending, kept/lost pack);
    - the insight breakdown and balance;
    - the upgrades (level, effect now and next, a Learn button disabled with a reason);
    - **Set out · expedition N**.
  - Escape is ignored: Set out is the only way back, since nothing can happen in the world meanwhile. Learning keeps focus on the button, or moves it to Set out once that button is disabled.
  - Text is in `src/ui/expeditionText.js`; `clockText.describeEvent` routes `returned`/`setOut`.
- **Deferred:**
  - saving progress and the expedition (Task 13);
  - sanctuary facilities (storage, healer, smith);
  - choosing what to take out of the kept pack;
  - an insight display outside the sanctuary screen;
  - enemy respawning.

## Rendering and input
- Canvas handles world rendering; DOM/CSS handles panels and UI controls.
- Camera transform must be shared by rendering and hit-testing.
- Render visible tiles/entities only (or a practical viewport subset).
- Use requestAnimationFrame for rendering only; game simulation remains action-based and pauses when idle.
- Handle resize, device pixel ratio, touch, mouse, wheel, and prevent accidental page scrolling in the play area.

## Persistence
- Prefer IndexedDB if saved state grows; localStorage is acceptable for small initial saves if schema/versioning and error handling are included.
- Use versioned save data. Validate data on load and handle malformed saves without deleting them automatically.
- Save after significant actions. Include world seed, persistent mutations, player permanent state, map knowledge, and active expedition state if design permits resume.
- Provide a deliberate reset flow and, when feasible, save export/import.

### Implementation (Task 13)
- **Storage:** one saved world in `localStorage` under `everwake.save` (a few KB: about 3.5 KB at the start, growing slowly with the journal and expedition reports). IndexedDB is not needed at this size. `src/systems/saveSlot.js` wraps it; the storage object is passed in, so tests use an in-memory stand-in.
- **Format** (`src/systems/persistence.js`): `{ format: 'everwake-save', version: 6, savedAt, world, clock, memory, sight, changes, journal, enemies, player, expedition, battle, progress, log }`. Versions 2–5 (G03–G08) carried a movement deck; version 6 replaces it with the expedition's `fatigue`, `stamina` and `dayStamina`. Versions 1–5 still load (see "Expedition deck" → "Stamina and fatigue").
  - **The world is not saved.** It is regenerated from the seed. `world` records the seed, radius, sanctuary and the four generator versions (terrain, resources, POIs, enemies). A save whose baseline would differ is refused rather than applied to a different map.
  - Each part uses its module's own versioned save form: clock, map memory (known-hex bitset; since G01 also walked ground), world changes, journal, and (new) the enemy roster `[[id, q, r, health, mode]…]`, whose type and home come from the world's spawns. The rest (player, expedition, progress, log) is plain data.
  - **Everything in the game object is saved, including an expedition under way:** a reload resumes exactly where the player stood, hunted or not. Travel in progress, route previews, the camera and selection are UI state and are not saved.
  - **Visibility:** `mapMemory.sight` (the radius of the last look) is saved, and `showSight` restores what was in sight without mapping anything. So a reload never reveals land or discovers places, even after Cartographer was bought between expeditions.
- **Validation:** `restoreGame` checks every part and how the parts fit together before building anything. It never throws (unexpected errors become a reason), never half-applies and never changes its input. Beyond each part's form it checks:
  - recorded gathers and place uses belong to a generated node/POI and do not exceed its uses;
  - journal entries name real places;
  - every spawn is listed once; living enemies stand on distinct walkable hexes outside the ward, and not on the player;
  - the player stands on walkable map ground with 1..max health; item, slot and upgrade ids are known; upgrade levels are within range;
  - the expedition number matches the report history (one report per finished expedition); between expeditions the player is at the sanctuary;
  - every report's turns and insight add up; the sight radius is one the player could have.
  A newer save format is reported as such ("made by a newer version").
- **Autosave** (`main.js` `autosave`): after every successful action (the pipeline's save stage), after setting out, after learning an upgrade, and when a new world or an imported save is put in play. A new world is saved at once. Every write is read back and compared. Loading never rewrites the save. A failed write (for example full storage) keeps the last good save, shows "Not saved · …" in the HUD and in the world dialog's status, and logs a console warning.
- **Opening the page:**
  - no save: a new world (URL seed or random), saved immediately;
  - a save: the **start screen** (`ui/savePanels.js`), with Continue (focused; Escape too), New world and Import save. If the link names another world, the start screen says so and New world offers that seed; the saved world is never replaced by a link alone;
  - between expeditions, Continue reopens the sanctuary screen with the last report (`refresh` keeps the sanctuary screen up whenever the expedition is over and no other dialog is open);
  - **a damaged save** (bad JSON, failed validation): the **recovery screen** gives the reason. It cannot be dismissed: if Chrome lets Escape close it (it was opened without a user gesture), it reopens. A throwaway world sits behind it and autosave is held, so the damaged save is never overwritten. The choices are: Download damaged save (raw text), Try again (reload), Import save, or New world. Replacing it first copies the raw text to `everwake.save.damaged`; if that backup fails, a second confirmation asks before going on without one;
  - **storage unavailable** (blocked site data, private modes that throw): the game runs unsaved and says so in the HUD and the world dialog.
- **Replacing a world** (new seed or import) always passes the **confirmation dialog**: it names what will be erased (seed, hexes mapped, places, insight, upgrade levels, expedition), says it cannot be undone, and offers Export save first. Keep my world (focused; Escape or backdrop too) changes nothing. "World & save" on the sanctuary screen opens the same dialog between expeditions.
- **Export/import:** Export downloads the save as pretty-printed JSON (`everwake-<seed>-day-<n>.json`). Import reads a chosen file (at most 5 MB), validates it with the same `parseSave`, shows what it holds in the confirmation, then puts it in play and saves it. A bad file is refused with its reason and changes nothing.
- **Tests:** `tests/persistence.test.js` covers:
  - round trips (fresh, mid-expedition then played on in lockstep, between expeditions with Cartographer bought, after a defeat);
  - a regenerated baseline (fresh world: same terrain, nodes, places, spawns, sanctuary);
  - depleted, used, mapped and journal state; player, pack, enemies (hex index) and log;
  - restored sight without new mapping;
  - each validation refusal; a fuzz pass (never throws, never mutates input);
  - the slot (empty, saved, damaged left untouched and set aside, blocked and full storage, writes that do not stick);
  - export; and the text.
  The browser check's "saving and loading" flow (two viewports) covers:
  - autosave per turn; the start screen with Continue and Escape;
  - New world with Keep my world, then confirmed; a link to another world;
  - reloading between expeditions; World & save over the sanctuary;
  - Export (the downloaded file parses); Import of a bad file, then a good one with its confirmation;
  - a damaged save: recovery screen, Escape, untouched, Download, Try again, New world with the backup kept.
  `load()` in the check clears site storage first unless `keepSave` is set, so the other flows still start from fresh worlds.
- **Deferred:** several save slots; noticing when another tab writes the same save (the last writer wins); IndexedDB; compressing the save.

## Expedition deck
The gameplay tasks in `docs/gameplay/` build the design in `docs/EXPEDITION_DECK.md`, as revised by `docs/EXPEDITION_REWORK.md`. Decisions made in review are listed in `docs/gameplay/README.md`.

> **The movement deck is gone.** "Stamina and fatigue" below replaced it after G08. The G02, G03, G04 and G06 notes are kept as history, and G05's notes are superseded in part. Where they disagree with "Stamina and fatigue", that section wins.

### Stamina and fatigue (replaces G02–G04 and G06)
- **State** (`game.expedition`): `stamina` (left today), `dayStamina` (granted at today's dawn) and `fatigue`, beside G05's `nights`, `threat` and `hungry`. `createExpedition` starts at `BASE_STAMINA` (28) and fatigue 0, so setting out after a return or a defeat clears all of it.
- **Tuning** (`src/data/deckTuning.js`, a stale name kept for now): `BASE_STAMINA`, `MIN_DAY_STAMINA` (8), `ACTION_COSTS` (gather 3, interact 3), `NEW_GROUND_MULTIPLIER` (2), `NIGHT` (supper food, hunger damage, `hungryStaminaPenalty` 4, `fatiguePerNight` 4, `threatPerNight`, `restFood` 2, `restStaminaPenalty` 0, `restFatigueCleared` 4) and G09's `THREAT`.
- **Costs** (`src/systems/stride.js`, pure): `stepStamina({ world, isWalked }, to)` is terrain `moveCost` × 2 onto a hex never walked, × 1 onto walked ground, 0 into the sanctuary ward and Infinity onto impassable or off-map hexes. `staminaCost(game, action)` prices `move`, `gather` and `interact` (0 from the ward); everything else costs 0. `planningCost` weights routes by stamina, with free steps planned as 1.
- **Pipeline:** `validateAction` runs the action's own checks, then `checkStamina`. A refusal is `noStamina` with `cost` and `stamina`, and costs nothing (no turn). `perform` calls `payStamina` before `apply`. The result carries `stamina` (spent), and the tally adds it. There are no zero-turn actions any more: `playCard` is gone.
- **Travel** stops before a step stamina can't pay for, with an `outOfStamina { done, total, cost, stamina }` event. The rest of the route stays previewed, so one tap after camping walks on.
- **Nightfall** (`night.js` `checkNightfall`): stamina < `cheapestAction` (the cheapest neighbouring step, or a Gather or Interact that passes its own checks). Never on sanctuary ground, in a battle or between expeditions. At nightfall a move is refused as `noStamina` and a wait as `nightfall`.
- **The nightly tick** (`makeCamp`), in order: `camped`; `supper` (as G05; with no food, hunger damage and `hungry`); `fatigue { added, total }`; `rested { eaten, cleared, fatigue, left }` if resting; `threat { level }`; the ambush placeholder (G09); `dawn { day, night, stamina, lost, hungry, rested, fatigue }`. At dawn `stamina = dayStamina = dawnStamina(fatigue, hungry, rest)` = max(`MIN_DAY_STAMINA`, `BASE_STAMINA` − fatigue − hungry penalty − rest penalty). Unspent stamina is lost (`lost`). Rest clears up to `restFatigueCleared` **after** tonight's fatigue is added, so resting keeps fatigue where it was.
- **The day clock** (`clock.js` `dayClock({ nights, stamina, dayStamina, nightfall })`): day = nights + 1. The part is `floor(spent × 3 / dayStamina)` (capped at evening), so morning, afternoon and evening are thirds of today's stamina, and night is nightfall. Waiting never moves it.
- **UI:** `#stamina-bar` (`staminaBar.js`, text from `strideText.js`) holds `#stamina-meter` (`role=meter`, `aria-valuenow/max/valuetext`, `data-low` at a third or less), `#fatigue-status` (hidden at 0), `#home-estimate` (`data-short` when today's stamina won't get you home) and `#stamina-prompt` with `#nightfall-camp` at nightfall. On short screens (≤ 500px tall) it shares a row with the action buttons and hides the prompt's text. The camp screen's rows are site, supper, food, fatigue (after tonight, and with Rest), stamina at dawn (and with Rest), and the ambush chance.
- **Saves:** format 6. `restoreGame` checks that `fatigue` and `stamina` are whole numbers ≥ 0 and `dayStamina` ≥ 1. `migrateExpedition` lifts versions 1–5: fatigue = nights × `fatiguePerNight`, `dayStamina` = `dawnStamina(fatigue, hungry, false)`, and stamina = the old stride pool's sum if positive, else `dayStamina`. The tally's `stride` becomes `stamina`, and `cards` and `foundCards` are dropped. Old reports keep their `stride` and `cards` counts.
- **Removed:** `src/data/movementCards.js`, `src/systems/movementDeck.js`, `src/world/cardFinds.js`, `src/ui/handBar.js`, `rollShrineCard` and card entries in find tables (`FIND_TABLE_VERSION` is back to 1), the Scout sight bonus, and their tests.
- **Tests:** `tests/stride.test.js` (costs, refusals, travel, planning, bar text), `tests/night.test.js` (nightfall, the clock, the tick, fatigue, hunger, Rest, saves and migration), and `tests/handBar.test.js` (route and Home estimates, bar text). `asciiGame(rows, start, { stride })` gives plenty of stamina by default. `stride: 0` gives none, and `stride: null` keeps the real `BASE_STAMINA` day.
- **Browser check** (`verifyStamina`): the bar against a full mirror game (text, aria values, fatigue, Home, prompt) and its layout per viewport; a free ward step and a paid step; then the mirror is saved with 6 stamina and continued. A route longer than that previews its shortfall, travel stops when stamina runs out (the camp screen opens by itself only if night has fallen), the rest of the route stays, a single step is refused, and after camping the route walks on. `verifyCamp` spends a day to nightfall in the mirror and checks the camp screen, Not yet, the bar's Make camp, the dawn, a reload mid-day and camping early. The other flows load with `PLENTY` stamina (`giveStamina`), so the day part stays morning; route previews are mirrored from the page's own stamina (`syncStamina`).

### Walked ground (G01)
- **Storage** (`src/world/mapMemory.js`): a second byte array beside the fog state, in the same dense row-order layout, records every hex the player has **stood on**. It has `markWalked(h)` (returns whether the hex is newly walked), `isWalked(h)`, `walkedCount()` and `walkedHexes()` (row order). Seeing a hex (`observe`, `reveal`, `showSight`) never walks it. Only a known map hex can be walked: `markWalked` ignores unknown and off-map hexes, so walked ground is always a subset of known ground.
- **One update point** (`src/core/game.js` `markStanding`): the hex the player stands on is marked right after the pipeline's observe stage on every successful turn. That covers a `move`, a `flee`, a `return` and the carry home after a defeat (the defeat reaction moves the player before observe runs). The same helper runs at the start of a game and on `setOut`, after their observe. A refused action marks nothing. Standing still marks nothing new, because the hex was marked when entered.
- **Persistent:** it lives in map memory, so it survives defeat, returns and new expeditions. A new world gets a new map memory, so walked ground starts again with just the sanctuary.
- **Save form:** map memory is version 2, `{ version: 2, radius, known, walked }`. The overall save format stays at version 1, because the part carries its own version. `restoreMapMemory` refuses walked data that is bad base64, the wrong length, or includes a hex that is not known. A version 1 map still loads with nothing walked, and `restoreGame` then marks the player's hex. The next autosave writes version 2.
- **Debug view:** `?debug=walked` passes `memory.isWalked` as `frame.walked` to `drawGrid`, which draws a faint pair of footprints on each walked known hex in one batched fill (`WALKED_DEBUG_FILL`), on the main view and the Map dialog. There is no player-facing art yet.
- **Not yet used:** stride costs (G03) and card finds (G06) will read it. Movement and turn costs are unchanged.
- **Tests:** `tests/fog.test.js` covers storage (seeing is not walking; walked ⊆ known), round trips with version 1 compatibility and refusals, a fuzz pass with random walks and scrambled bits, a generated-world route (exactly the entered hexes plus the start; refused moves mark nothing), and the debug overlay (drawn only when asked). `tests/persistence.test.js` covers persistence across flee, defeat, setting out, return and reloads; a new world; loading a version 1 save; refusals; and the memory part in the fuzz pass.

### Movement deck core (G02)
> **Superseded** by "Stamina and fatigue": the movement deck was removed.

- **Cards** (`src/data/movementCards.js`): `{ id, name, stride, playable, effect?, about }` for Walk, Trek, Climb, Forage, Wade, Second Wind, Scout and Weary, with `validateCard`. Effects are data tags: `halfCostOn` (terrain ids) and `shallowAsGrass` are **stride effects** that last while that card's stride lasts (`strideEffectOf(id)` returns that part of the effect). `freeGather`, `drawOne` and `sightBonus` happen once, on play. The deck module only stores effects. G03 and later tasks carry them out, so playing Second Wind doesn't draw a card yet.
- **Tuning** (`src/data/deckTuning.js`): `STARTING_DECK`, `HAND_SIZE`, `ACTION_COSTS`, `NEW_GROUND_MULTIPLIER`, `FIND_CHANCE`, `NIGHT` (G05) and `THREAT` (G09). The G05 and G09 values are the proposal's drafts, recorded now so those tasks don't add their own constants. The ambush odds per camp site, and the extra chance per threat level, are drafts we chose; the proposal gives no numbers.
- **Deck** (`src/systems/movementDeck.js`): `createDeck({ seedNumber, expedition, cards? })`. It is pure and has no DOM. It keeps three piles of card ids: the draw pile (index 0 is the top), the hand and the discard pile. A new deck is in a fixed starting order, and the first draw shuffles it (the opening shuffle). That is why the first hand depends on the day it is drawn. When the draw pile is empty, the discard pile is shuffled in. Each shuffle uses `createRng(hashInts(seed ^ salt, expedition, day, shuffleCount))`, where `day` is the day of the latest `drawHand`. `addCard(id, 'deck')` after the opening shuffle inserts the card at a seeded place, using `(…, day, -(insertCount + 1))`. Before the opening shuffle, the card just joins the pile that will be shuffled. `removeCard` looks in the discard pile, then the draw pile, then the hand. A deck holds at most 200 cards.
- **API conventions:** bad arguments (unknown ids, wrong types, a day going backwards) throw `RangeError`, because they are bugs. Game refusals (an unplayable card, overspending, a full deck, nothing to remove) return `{ ok: false, error }` and change nothing. `drawHand` doesn't discard the hand first. G05's dawn calls `discardHand` and then `drawHand`.
- **Stride pool:** a list of portions `{ stride, card, effect }`, oldest first, one per card played or `addStride(n, card?)` call. `spend(n)` takes from the oldest portion first and reports how much it took from each one. It refuses if the pool is short. `activeEffect()` is the oldest portion's stride effect. Portions are never merged, so Climb's half-cost applies exactly as long as its own stride. How a step that crosses from one portion to the next is costed is for G03 to decide.
- **Save form:** `{ version: 2, expedition, day, shuffles, inserts, total, deck, hand, discard, pool: [[card | null, stride]…], sight, freeGathers }` (version 1 had no `sight` or `freeGathers` and still loads with none). The world seed isn't stored, because the save already records it. `restoreDeck(data, seedNumber)` never throws, never changes its input and never half-applies. It refuses unknown card ids, a negative or fractional count, `total` not matching the piles, more than 200 cards, a hand on a deck that was never shuffled, and pool portions whose stride is less than 1 or whose card is unknown. A restored deck carries on with the same draws as the original. The game has saved its deck since G03.
- **Tests:** `tests/movementDeck.test.js` covers card data and `validateCard`, the tuning values, deterministic draws, a different order for a different day, expedition or seed, reshuffling, short hands, Weary hands, play, add and remove, spending across portions and refusals, the save round trip continuing identically, refusals, and two fuzz passes: random operations with invariants and a round trip at every save, and scrambled saves.

### Stride costs (G03)
> **Superseded** by "Stamina and fatigue": the costs carry over as stamina, and card effects and `playCard` were removed.

- **The deck in the game:** `game.deck` is the expedition's movement deck. `createExpeditionDeck(game, number)` (`src/systems/expedition.js`) builds the starting deck for (world seed, expedition), draws day 1's hand, and leaves the pool empty. `createGame` and `beginExpedition` (setting out) call it. There is only day 1 until G05 adds nightfall and dawn.
- **Costs** (`src/systems/stride.js`):
  - `stepStride({ world, isWalked, effect }, to)` is pure, so the browser check can call it with its own mirrors. A step costs terrain `moveCost` × `NEW_GROUND_MULTIPLIER` (2) onto a hex never walked, × 1 onto walked ground. It costs 0 onto the sanctuary ward (`inSanctuaryWard`: the sanctuary and its neighbours) and Infinity onto impassable or off-map hexes.
  - `strideCost(game, action)`: `move` uses `stepStride`. `gather` and `interact` cost `ACTION_COSTS` (3), or 0 when standing in the ward, and `gather` also costs 0 while a free Gather is left. Everything else costs 0.
- **Card effects belong to the stride in use when an action starts** (the oldest portion, `deck.activeEffect()`). That effect sets the whole price. If the portion runs out part way through paying, the rest comes from the next portion at that price. Climb: `ceil(cost / 2)`, at least 1, after the doubling. Wade: shallow water's base becomes grassland's (1) before the doubling (README decision 10).
- **Pipeline** (`src/core/game.js`, `src/core/actions.js`):
  - `validateAction` runs the action's own checks first, then `checkStride`. A refusal is `noStride` with `cost` and `pool`, and costs nothing.
  - `perform` calls `payStride` before `apply`, so the price is the one validated (before the step is walked). It uses a free Gather if one applies, else spends from the pool.
  - The result carries `stride`, and the tally adds `stride` and `cards` (counted from `cardPlayed` events). The report's summary has them too, and G10 will show them.
  - Turn costs are unchanged (README decision 8).
- **Actions that are not turns:** an action definition may have `cost: 0` (only `playCard` does). The pipeline then skips the clock and the reactions, so enemies don't act. It still observes (Scout's wider sight maps at once), logs, tallies and saves.
- **Playing cards** (`playCard { index }`, `checkPlayCard` / `playCard` in stride.js) emits `cardPlayed { card, stride, pool, drew?, sight?, freeGathers? }`. Weary is refused as `unplayable`, and a bad index as `noCard`.
  - **Second Wind draws from the draw pile only** (`deck.draw({ reshuffle: false })`). If it shuffled the discard back in, a played Second Wind could draw itself, or two of them each other, for endless stride.
  - **Day effects** live on the deck (`sightBonus`, `freeGathers`, saved with it) and are cleared when a hand is drawn for a later day. Scout bonuses don't stack: the largest counts. `sightRadiusOf` adds the bonus, and the save's sight limit allows for it (`MAX_SIGHT_BONUS`).
- **Travel** (`src/systems/travel.js`): a step refused with `noStride` ends travel with a `needStride` event (`at`, `cost`, `pool`), not `blocked`. main.js keeps the rest of the route as the preview, as after a stop, so one tap tries again. Travel never plays cards.
- **Planning:** `planningCost(game)` / `planningCostOf(ctx)` give `findPath` stride costs, using 1 where a step is free (the pathfinder needs finite costs ≥ 1). `decideTap`, `planApproach` and the resume-after-stop plan all take `stepCost`. Until G04 the preview showed that planning cost as "route cost"; since G04 it shows the exact stride (see below).
- **UI (G03 only; replaced by the hand bar in G04):** `#stride-status` shows `strideText.describeStride` (pool, deck and discard counts, the effect in use, free Gathers, sight bonus) in the status block. `#hand` is a row of plain card buttons (`handButtons`; Weary disabled) at the top of the bottom stack. On short screens (height 500px or less) the hand and the action buttons share a line. Refusals read `describeNoStride`, and travel running out reads `describeNeedStride`.
- **Saves:** format version 2 adds `deck`. `restoreGame` checks it with `restoreDeck` against the world seed and refuses a deck from another expedition. A version 1 save loads with a fresh `createExpeditionDeck` for its expedition, and its tally gets `stride: 0, cards: 0`. Reports filed before G03 may lack `stride` and `cards`; if present they must be whole numbers.
- **Tests:** `tests/stride.test.js` covers costs on new and walked ground, the ward, refusals that change nothing, spending and one turn per action, Climb and Wade only while their stride lasts (including an action that starts on the last of it), Forage, playing cards (no turn, no reaction, Weary, Second Wind, Scout), the starting deck, travel stopping with `needStride`, stride-cheapest routes against a Dijkstra reference, planning costs being valid for the pathfinder, and the text. `tests/persistence.test.js` covers the deck round trip playing on identically, version 1 saves, and bad decks. Tests of other systems give the player plenty of stride: `tests/helpers/stride.js` `giveStride`, and `asciiGame` by default (pass `{ stride: 0 }` for the real pool). The ascii maps gain `^` hills and `%` rocky ground.
- **Browser check:** flows that aren't about stride call `load(url, { stride: PLENTY })`. That saves a fresh game for the seed with 5000 plain stride, written from the open app page, then presses Continue on the start screen. Their Node mirror games get the same stride. The mirrors mark walked ground and plan with `planningCostOf`, as the page does. On short screens, the reserve for the bottom bar's extra action row is dropped, because actions share the hand's line there. `verifyStride` plays from a real empty pool: the stride line and hand against a mirror, a free step in the ward, a refused step beyond it, playing a card (no turn), the paid step, travel stopping when stride runs out, and the rest of the route kept.

### Hand bar and route preview (G04)
> **Superseded** by "Stamina and fatigue": the stamina bar replaced the hand bar. The Home estimate and route readouts remain, priced in stamina.

- **Route stride** (`src/systems/stride.js`, pure): `routeStride({ world, isWalked, portions }, path)` prices a path step by step as the pipeline will. Each step is priced by the effect of the oldest portion still holding stride when it starts, and stride is spent oldest first, on a copy of the pool. Once the pool is used up, the rest is priced as plain stride. It returns `{ stride, shortfall }`, with `shortfall` being the part the pool can't cover (Infinity for an unwalkable step). `cardsToCover(shortfall, hand)` counts the playable cards needed, largest stride first. Weary doesn't count. `routeEstimate(game, path)` combines the two with the pool.
  - **Why "about N cards":** a card not yet played may change prices (a Climb played before hills), so the count assumes plain stride. Stride already in the pool, effects included, is exact. Tests check the estimate against what walking the same path spends.
  - **Readout** (`strideText.describeRouteStride`): "9 stride, about 2 cards (you have 3 stride + 4 cards)", "… no card needed (…)", or "… not today: 5 stride short (…)". "Short" is what is still missing after the whole hand. "Cards" counts playable cards. Route and approach previews show this text in place of G03's "route cost N" (`describePreview` and `describeApproach` take the text).
- **Home estimate** (`homeEstimate(game)`): the cheapest route in stride from the player to the sanctuary, over **mapped** hexes, with walked ones cheaper (the planner's `planningCost`), priced with `routeEstimate`. "Known ground" in the task is read as "mapped", the ground routes can cross, because walked-only routes would often be dearer than a mapped route the player can take. Enemies aren't avoided, so the estimate doesn't jump about as they move. `{ status: 'home' }` on sanctuary ground, `noRoute` if none. Text: "Home 14 stride, about 2 cards", "Home 14 stride, in your pool", "Home: free from here", "Home: you are on sanctuary ground". It is worked out on every refresh (one A* over mapped hexes), so it updates after every step.
- **Hand bar** (`src/ui/handBar.js`, DOM only; text from `strideText`): `#hand-bar` sits at the top of the bottom stack and replaces G03's `#stride-status` and plain `#hand`. It shows:
  - the pool, with the stride in use when its card has a stride effect ("Stride 7 · Climb: 4", that card's stride left), free Gathers and the sight bonus. `aria-label` spells it out (`describePoolLabel`);
  - "Deck 7 · Discard 2", and the Home estimate;
  - one button per card: name, stride and a short effect tag (`cardTag`: "hills ½", "wading", "+1 Gather", "+1 card", "+2 sight", "no stride"). Accessible names read "Walk, 6 stride. A steady day on foot.". Weary is `aria-disabled` but focusable, so keyboard and screen-reader users can find it. Clicks on it are ignored. Between expeditions every card is `disabled`.
  - Cards are rebuilt only when the hand changes. When a played card leaves the hand, focus moves to its neighbour. Every card is a `playCard` action through the pipeline.
  - The bar has `pointer-events: auto`, so taps on it never reach the map (`pointerInput` listens on the canvas only).
- **Short on stride while travelling:** a `needStride` stop sets `ui.stridePrompt = { cost }` (main.js) while the rest of the route stays previewed. The bar then shows "Next step needs 4 stride, you have 1" and a button, "Play Walk +6 and go on", for the suggested card (`suggestCard(hand, cost − pool)`: the smallest playable card that covers it, else the largest, the first on a tie). The card is also outlined in the hand. While the prompt stands, playing **any** card resumes the previewed route. If that still isn't enough, travel stops again at once and prompts again with new numbers. Any other tap or action clears the prompt. Travel itself (`travel.js`) still never plays cards: the player always chooses.
- **Layout** (README decision 13):
  - Desktop and portrait phone: the bar is up to 30rem wide, with the counts on one line over the cards (each at least 56px tall), and the prompt below.
  - Short screens (500px tall or less): one row with the counts stacked beside the cards (44px), no effect tags, and the prompt reduced to its button (the readout says the rest). The bar is kept 10rem narrower than the screen, so it stays clear of the view controls on the right. Cards scroll sideways inside the bar if they overflow.
  - Camera follow (`followPlayer`) treats the area under the bottom stack as an edge, so the player is never left under the hand bar.
- **Tests:** `tests/handBar.test.js` covers:
  - route stride on new, known and mixed ground matching what walking spends;
  - a Climb portion pricing hills only while it lasts;
  - the shortfall and largest-first card count, Weary excluded, and "not today";
  - the Home estimate on sanctuary ground, after each step, cheaper over walked ground, and with no route;
  - the suggested card;
  - a stop, play and resume cycle that reaches the destination;
  - the hand bar's text.
- **Browser check:**
  - `verifyStride` compares the whole bar (pool, its label, counts, Home, every card's name, state and suggestion, and the prompt) with a mirror game at each stage.
  - It checks the layout per viewport. On desktop and portrait phone, the bar fits, cards are at least 44px and the bar sits below the map's centre. On landscape phone, every card is shown or scrolls. On every viewport, the bar, the readout and the prompt cover no view control.
  - It checks the exact preview text with stride and cards, and that one tap on the prompt plays the suggested card and travel resumes (turns and readout checked).
  - Other flows read the page's pool and hand (`syncDeck`) to predict preview readouts.
  - On landscape phone, the movement flow's target picking falls back to a 15% screen margin when nothing fits the usual 25%, because the bar leaves less map there.

### Nightfall, camp and the nightly tick (G05)
> **Superseded in part** by "Stamina and fatigue": nightfall, the tick, the day clock and the camp rows now use stamina and fatigue instead of the hand, Weary cards and the deck. Camp sites, the camp action and screen, hunger and threat are as below.

- **Nightfall** (`src/systems/night.js` `checkNightfall`, pure): night falls when the pool is less than the cheapest action (`cheapestAction`: a step onto any walkable neighbour, priced by `stepStride` with the stride in use, or a Gather or Interact that passes its own checks, priced by `strideCost`) **and** no playable card is in hand. Enemies are ignored, so night doesn't flicker as they move. Never on sanctuary ground, nor between expeditions. A hex next to the ward always has a free step home, so night can only fall two or more hexes out.
- **At nightfall** `wait` is refused (`nightfall`). Moves, gathers and searches are already refused for stride. Eating, equipping and the Task 10 combat actions stay allowed (they cost nothing). `camp` is the way on.
- **The `camp` action** (`{ type: 'camp', rest?: boolean }`, `checkCamp` / `makeCamp`): any time on an expedition, one turn, no stride. Rest is refused (`noFood`) unless the pack holds supper's food **plus** Rest's 2 (decided: Rest shouldn't leave you hungry), and a non-boolean `rest` is `badAction`.
- **The nightly tick** (`makeCamp`), with its events in order: `camped { night, at, site, rest }`; `supper { item, eaten, left, damage, health, maxHealth, hungry }` (food first, then rations; README decision 9); `weary { added, count }` (a Weary card inserted at a seeded place in the draw pile); `rested { eaten, removed, count, left }`; `threat { level }`; the ambush roll is a placeholder for G09; `dawn { day, night, drawn, hand, lost, hungry, rested, weary }`. Rest takes its Weary card out **after** the night's Weary card is added, so resting always keeps you from growing wearier.
  - **Hunger:** no food costs `NIGHT.hungerDamage` and sets `expedition.hungry` (one card fewer at the next dawn; cleared by the next supper). If it takes the last health, the tick stops after supper and the condition reaction (`combat.js`) runs the defeat. The `defeated` event gets `hunger: true` and the report's cause is `'hunger'` ("Hunger brought you down after 2 days").
  - **Dawn:** `deck.clearPool()` (unspent stride lost), `discardHand()`, then `drawHand(nights + 1, HAND_SIZE − hungry − rest)`. Drawing for a later day clears the day effects (Scout's sight, Forage's free Gathers).
- **Camp sites** (`campSite`): `sanctuary` (the ward), `lair` (on or next to ruins or a cave), `woods` (forest, dense forest), `open`. `CAMP_RISK` maps them to the keys of `THREAT.ambushChance` for G09.
- **Expedition state:** `game.expedition` gains `nights`, `threat` and `hungry`. All start at 0/false with every expedition, and `beginExpedition` builds a fresh starting deck, which is how a return clears Weary cards, threat and the night count.
- **The day clock** (`src/core/clock.js` `dayClock`, `night.js` `dayClockOf(game)`): day = nights + 1. The part is morning, afternoon or evening by `floor(played × 3 / drawn)` (capped at evening; evening when nothing playable was drawn), and night at nightfall. `drawn` and `played` count **playable** cards since the day began, so Weary cards don't hold the clock back. They live on the deck (`today()`, counted in `draw` and `play`, reset by `drawHand` for a later day).
  - The pipeline compares the day clock before and after the action's effect and adds a `dayPart` event when the part changes, for every action, including card plays (cost 0). A camp's own events say it instead (the dawn, or a defeat), so camp turns add none. `result.time` and the reactions' `time` are the day clock. `timeOf(turn)` is still the turn-based clock, used only for the journal's stamps (so they don't match expedition days; see limitations).
  - `describeClock(clock, turn)`: "Afternoon · day 2 · turn 57". Saved-status and export file names use the day clock too.
- **UI:** `#camp-button` sits beside Wait (disabled while travelling or between expeditions; gold at nightfall, `data-night`). The camp screen (`#camp-dialog`, `campPanel.js`, text from `campText.campView(campPreview(game))`) lists the site, supper, food, Weary after tonight (and with Rest), the hand at dawn and the ambush chance ("—"), with Not yet, Rest (disabled with a note when there isn't the food) and Make camp (focused). It opens by itself once per night (`ui.nightOffered` = `expedition:nights`) when nightfall is seen on a refresh and no other dialog is open. The hand bar's prompt becomes "Night has fallen: nothing left to pay for today" with a Make camp button that opens the screen. After camping the readout is the dawn report (`describeDawnReport`).
- **Saves:** format version 3 adds `expedition.nights`, `threat` and `hungry` (checked as whole numbers and a boolean). The deck's save version 3 adds `today: [drawn, played]` (refused if played + playable cards in hand exceed drawn). `restoreGame` refuses a deck whose day isn't `nights + 1`. Version 2 saves load on day 1 of their expedition, and their decks count the playable cards in hand as today's draw. Reports filed since G05 have `nights`, and the cause may be `'hunger'`.
- **Tests:** `tests/night.test.js`. Older tests that expected turn-based day parts now check the hand-based clock (`turns`, `gathering`, `stride` tests).
- **Browser check** (`verifyCamp`): the mirror game walks three hexes out, plays its whole hand and empties the pool, and is loaded into the page (`load(url, { game })`). It checks: the camp screen opens by itself with rows matching the mirror; it fits the viewport (buttons ≥ 44px except on landscape phone) with Make camp focused; Escape closes it with no turn; the bar's night prompt and gold Camp button; Wait refused; the bar's button reopening it; camping with Enter (desktop) or a tap (touch); the dawn report, clock, hand and counts against the mirror; a reload mid-day; and camping early from the Camp button. Other flows play no cards and never run short of stride, so their day part never changes (`dayPartAt` is now empty), and the start-of-game clock reads `firstMorning(turn)`.

### Finding movement cards (G06)
> **Superseded** by "Stamina and fatigue": card finds were removed. Battle cards may be found from G12 (see `docs/EXPEDITION_REWORK.md`).

- **The roll** (`src/world/cardFinds.js`, pure, part of the world's definition): `rollCardFind(seedNumber, hex, tile, neighbours, poi?)` finds a card when `hashInts(seed ^ salt, q, r, 6061) / 2³²` is below `FIND_CHANCE` (0.12). `cardForGround` picks it, in order: shallow water, a river hex or a hex next to a river (`tile.river`) → Wade; hills or rocky → Climb; on or next to ruins → Scout; grassland → Second Wind if a second hash (tag 6062) is divisible by 3, else Walk; otherwise Walk. Ruins come after water and hills so those keep their own cards. `cardFindAt(world, h)` reads the tile, the neighbours and their places. `CARD_FIND_VERSION` is 1.
- **When** (`src/core/game.js`): `markStanding` now returns whether the hex was newly walked. Only in the pipeline's observe stage, and only on an active expedition, a newly walked hex is rolled. The card goes to the discard pile (`addCard(card, 'discard')`), with a `cardFound { card, at, discard }` event before the turn's discoveries. Never at the start of a game or on setting out (the sanctuary is already walked). Because walked ground is permanent, a hex can only ever give its card once, on any expedition.
- **Places** (`data/pois.js`): loot table entries may hold one card, `{ card: id }`, alone or with items (`validateLootTable` checks it is a playable card). Ruins have `[1, { card: 'scout' }]`, chests `[1, { card: 'secondWind' }]`. Shrines (whose effect is the reveal) have `cardFind: { chance: 0.25, card: 'scout' }`, rolled by `rollShrineCard` (seeded per shrine and use, tag 96 + use). `interactWith` splits the card from the items: `event.found` stays items only and `event.card` names the card. Adding entries changes which entry a hash picks, so `FIND_TABLE_VERSION` is now 2. It is deliberately not part of a save's baseline check: finds already taken stay taken, and only finds still to come follow the new tables, so older saves still load. Placement and its versions are unchanged.
- **Expedition loot:** the tally gains `foundCards { id: n }` (from `cardFound` and from `interacted.card`), copied into the report, and the report has a "Cards found" row when it has them. Found cards are in the expedition's deck only, so they are gone once the next expedition sets out with the starting deck (after a return or a defeat; README decision 5).
- **Saves:** format version 4 adds `tally.foundCards`, checked against the movement card ids. Older saves load with `{}`. Reports filed since G06 have `foundCards`.
- **Text:** `describeCardFound` ("You find a Wade card · into your discard pile (2)"); interactions read "Opened Mossy strongbox: found 2 healing potions and a Second Wind card".
- **Tests:** `tests/cardFinds.test.js`.
- **Browser check:** the mirrors add the `cardFound` event for each hex walked for the first time (`walked`, `peekDiscoveries`, keeping a mirror of the discard pile's size), and a place's card (`placeCard`). Arrival readouts are now expected with the last step's events.

### Battle rules (G07)
- **Pure:** `src/systems/battle.js` touches nothing outside itself. G08 (below) connects it to the game.
- **Cards** (`src/data/battleCards.js`): `{ id, name, about, attack?: { bonus, reach, all? }, step?: 1, block?: n }`, with `validateBattleCard`. Gear lists its cards in `items.js` (`battleCards`, checked by `validateGearCards`). Our choices for the gear the task left open: **Short sword** gives Slash ×3, Lunge and Cleave (all adjacent enemies at −1). The sword's extra attack is already in its stats, so the cards add reach in a crowd, not power. **Ring mail** gives Brace ×2, Hold Fast (block 5) and Sidestep. Spear cards wait for spears. `battleDeckFor(inventory)` sums the worn gear's cards. Bare hands give none, and the basic actions remain.
- **`createBattle({ seedNumber, arena, origin, player, enemies })`:** `arena` is anything with `tileAt` (the world). Its terrain within radius 3 of `origin` is copied (up to 37 hexes; fewer at the map's edge). Deep water, shallow water and mountains block. Positions are clamped: someone outside the arena, or on a blocked or taken hex, goes to the nearest free open hex (ties by distance to the origin, then row, then column). `player` is `{ position, health, maxHealth, attack, defense, cards, pack }`; `battlePlayerFrom(player)` builds it from a game player (`playerStats`, the gear's deck and the pack's consumables). Enemies are `{ id, type, position, health?, home? }`. Bad arguments throw.
- **A turn** (`act(action)`): one of `{ type: 'card', index, target?, to? }` (targets are enemy ids; Lunge may strike without stepping, Sidestep must step), `strike` (bonus −1), `step`, `use { item }` (heals as Task 11, counted in `used()`) or `flee` (only from an edge hex: the rim, or next to a hex outside the arena). The player's block resets at the start of their action. Then each living enemy carries out its intent in id order, the hand is discarded, the turn advances, new intents are shown and 3 cards are drawn (an empty draw pile reshuffles the discard, seeded by (seed ^ salt, origin, shuffle count)). `check(action)` validates without changing anything. `options()` lists every valid action, and there is always at least one.
- **Intents** (deterministic from state, turn and seed): beside the player, attack, or, below half health, defend on `hashInts(seed, turn, id, 9) % 3 === 0`. A boar 2–3 hexes away in a clear straight line charges: it dashes up to `charge − 1` hexes along the shown direction and strikes with `CHARGE_BONUS` if it ends beside you, else misses. Skeletons defend (hold) on odd turns. Otherwise an enemy moves to the free neighbour closest to the player if it is closer, else defends. Defend gives `ENEMY_DEFEND_BLOCK` (2) until the enemy acts again. Attacks on a player who moved out of reach miss, and a move onto a hex taken since stays put.
- **Damage:** `damageOf(attack + bonus, defense + cover + block)` from `combat.js`, with terrain cover on the defender's hex.
- **Outcome:** `won` when every enemy is down (loot is `rollLoot(seed, enemy)` per enemy, by its home, summed in `loot()`), `fled` (the enemies don't act), or `defeated` (health 0). After that `act` refuses with `over`.
- **Save form:** `{ version: 1, origin, tiles: [[q, r, terrain]…], turn, shuffles, outcome, player, enemies (with intent and block), draw, hand, discard, loot, used }`. `restoreBattle(data, seedNumber)` never throws or half-applies, and refuses: bad arena hexes (too far, twice, unknown terrain), an impossible turn, an unknown outcome, health that doesn't fit the outcome, someone on a blocked hex or two on one hex, a living enemy without a valid intent, unknown cards, a hand over 3, and bad pack, loot or used bundles.
- **Tests:** `tests/battle.test.js`, including a fuzz pass of 40 random arenas and fights that checks the invariants, round-trips every turn, and scrambles one field per turn.

### Battle scene (G08)
- **Trigger** (`src/systems/enemies.js`): where Task 10's AI struck (in reach, or a boar's dash), a hunting enemy now *engages* (`enemyEngaged { id, enemy, at, charge }`). After every enemy has acted, the reaction calls `startBattle(game, engaged)` (`src/systems/battleFlow.js`) and its interrupt reason is `battle`, so travel stops. The battle holds the engaged enemies plus every other hunting enemy within `BATTLE_JOIN_RANGE` = 2 of the player (an enemy that noticed you this same turn counts as hunting). Arena: radius 3 around the player's hex (README decision 11); everyone starts where they stand. Event: `battleStarted { at, ids, enemies, hand }`. Seed: the world's `seedNumber` (so loot is the same `rollLoot` as before).
- **`game.battle`** is the battle object (or null). `createGame` and `beginExpedition` set it to null.
- **Pipeline** (`src/core/actions.js`, `src/core/game.js`): `battlePlay { card, target?, to? }` (card = index in the battle hand) and `battleBasic { kind: 'strike' | 'step' | 'use' | 'flee', target?, to?, item? }`. Both `cost: 1` and `battle: true`; they cost no stride (`strideCost` default). `validateAction` refuses every other action with `inBattle` while a battle runs (after `noExpedition`); a battle action without one is `noBattle`. Battle turns skip the reactions step (`!def.battle`): the battle's own enemy step acted inside `act`. `toBattleAction` / `fromBattleAction` convert between the pipeline's and the battle module's forms.
- **Each battle turn** (`applyBattleAction`): `battle.act`, then the player's real health is set to the battle's, and any consumable used is removed from the inventory (so the battle pack always equals the pack's consumables). The world map does not change during a battle: the player stays on the start hex, world enemies don't move, and world enemy health is updated only at the end.
- **End** (`endBattle`, in the deciding turn): every battle enemy that fell is `enemies.kill`ed and its `rollLoot` added to the pack, with `enemyDefeated { …, loot, battle: true }` (tallied; says nothing in the readout). Survivors keep the battle's health; after a flee they turn `returning`. Then `battleEnded { outcome, at, loot }` (the tally's `battlesWon` / `battlesFled`). A defeat then runs `combat.defeat` with the last `battleEnemyAttack` as the cause, so `recordTurn` ends the expedition as before (pack lost, sanctuary screen).
- **Returning enemies** (changed): they never notice the player on the way home, and at home they turn idle only once the player is beyond their detect range. Without this a wolf fled from next to its home would be idle at once and start the battle again on the next step (README decision 3). This also applies to enemies that gave up a chase.
- **Removed (Task 10):** the `attack`, `defend` and world `flee` actions, parting strikes, `attackOptions`, `fleeTarget`, `playerBlow`, `enemyBlow`, `enemyStrike`, `stubAttack`, `DEFEND_BONUS`, the Attack/Defend/Flee context buttons and their text. `combat.js` keeps `playerStats`, `coverAt`, `damageOf`, `CHARGE_BONUS`, `SANCTUARY_RECOVERY`, `defeat` and the condition reaction (defeat by hunger, sanctuary recovery). `createCombatReactions` moved to `battleFlow.js`. `use` stays on the world map. `recordTurn` counts only `move` as a step.
- **Night:** `checkNightfall` is never night during a battle, so the camp screen waits until it ends.
- **Scene** (`src/ui/battlePanel.js`, DOM; `src/render/battleArt.js`; text and choices in `src/ui/battleText.js`, pure): a modal `#battle-dialog`, so no tap reaches the map. It shows the status line ("Turn 2 · Health 18/24 · Block 3 · Deck 4 · Discard 2"), the arena canvas, each enemy with health and intent ("will attack: 3 damage", computed without your block), a hint, the 3 battle cards, the basic actions (Strike, Step, Use item, Flee) and the last turn's events.
  - **Arena art:** `drawGrid` on the arena hexes, fitted at a fixed zoom (`arenaView`, at most 46px hexes), plus a dashed rim on open edge hexes (where Flee works), an arrow for a move intent, a dashed red line for a charge, a damage badge for attack/charge, a shield for guard (enemyArt gained a blue `defend` ring), and a gold rim on the hexes the current choice offers.
  - **Choosing** (`startChoice` / `resolveChoice` / `pickChoice` / `tapChoice`): a card or basic action is the source; its candidates are `battle.options()`. One candidate is taken at once; otherwise the player picks where to step (Lunge also offers "Strike from here"), which item, then which enemy, by tapping a highlighted arena hex or a choice button (keyboard). Cancel or Escape drops a choice. With nothing chosen, tapping an enemy describes it (no turn).
  - The scene cannot be closed: `cancel` is prevented, and if the dialog closes anyway while a battle runs, main.js reopens it. It opens from `refresh()` when `game.battle` exists and no other dialog is open (so after a reload it opens on Continue).
  - **Layout:** desktop and portrait phone show everything at once (canvas `clamp(220px, 42dvh, 360px)`, cards ≥ 64px, buttons ≥ 44px). At 500px tall or less the arena sits left of the controls and the dialog scrolls if it must (README decision 13).
- **Saves:** format version 5 adds `battle` (the battle's save form, or null; required in v5) and the tally's `battlesWon` / `battlesFled` (older saves: none, 0, 0; reports since G08 have them). `restoreGame` restores the battle with `restoreBattle`, then checks `battleFitProblem`: an active expedition, no outcome yet, centred on the player's hex, the same health, maximum health, attack and defense, a pack equal to the inventory's consumables, and enemies alive in the world with the same type and home.
- **Report:** a "Battles" row ("2 won, 1 fled" or "none").
- **Tests:** `tests/battleScene.test.js` (triggers, joining, charges, routing around, refusals, no stride, a still world, items, win, flee, defeat, reload and identical play on, misfit saves, the choosing model and the text). `tests/helpers/battle.js` plays a battle to a win, a loss or a flee through the pipeline for other tests. Removed on-map tests: in `combat.test.js` the attack, defend, flee, parting-strike, attack-options, defeat-by-blow and defeat-interrupts-travel tests (replaced by battle tests); `enemies.test.js` now expects `enemyEngaged` instead of the stub `enemyAttack`; the expedition, items and persistence tests that fought or fled on the map now do it in a battle.
- **Browser check:** `verifyEnemies` walks to the nearest enemy until it starts a battle, checks the scene against a mirror (status, enemies, hand, basics, hint, choices at each stage), its layout on each viewport, Escape and outside taps, inspecting an enemy, turns by arena taps, by keyboard and by choice buttons, a reload mid-battle, and the win. `verifyBattleFlee` and `verifyBattleDefeat` continue a battle prepared in Node (`battleMirror`): step to the edge and flee (then a turn starts no battle), and lose at 1 health into the sanctuary screen.

## Testing
- Unit tests for hex geometry, coordinate conversions, distance, neighbors, deterministic generation, and pathfinding.
- Integration/manual checks for movement, action turn costs, fog updates, encounter interruption, death return, and persistence across reload.
- Avoid brittle tests tied to exact visual pixels unless rendering tests are available.
- Browser checks live in `tools/browser/` (Node 22+, Chrome). `check-world.mjs` (`npm run check:browser`, `VIEWPORT=<fragment>` for one viewport) taps predicted hexes in headless Chrome across four viewports and drives the movement flows (it reads the player position from `#player-status`; seed `island-133` provides a cut-off islet for the unreachable case, and since Task 07 seed `shore-42` has mountain stone near the start for the approach-a-node flow; since Task 08 seed `shrine-64` has a shrine three steps from the start that reveals a chest). Since Task 08 the check also mirrors POI discoveries (`walked` returns the last step's discoveries; `discoversAlong` and `peekDiscoveries` predict them without changing the mirror) and day-part events where it predicts an interrupted readout. Flows that compare exact arrival text pick routes that discover nothing; the POI flow covers interruption on purpose. On short screens it drags the map to bring a target out from under the HUD. It computes the expected readout in Node from the same pure modules, so it must be updated when the readout or UI flows change. Since Task 05 it also mirrors map memory: it calls `observe` for every hex the player is known to have stood on, and explores toward impassable or unreachable targets before tapping them. `perf.mjs` (`npm run perf`) measures drag frame times. Pitfalls are listed at the top of `tools/browser/cdp.mjs`: no `--disable-gpu`, keep taps away from buttons, and DPR-halved wheel deltas.

## Decisions log
- 2026-11-27: Prototype targets static browser hosting; plain JavaScript/Canvas is the default to reduce setup and deployment complexity.
- 2026-11-27: Hex grid uses axial coordinates.
- 2026-11-27: Simulation is action/turn-based; idle time never advances gameplay.
- 2026-11-27: World seed and discoveries persist through death; death ends an expedition, not the world.
- 2026-11-27: Task-by-task development is preferred over one large implementation pass.
- 2026-11-27 (Task 00): The site is served from the repository root (no `dist/` folder and no build). Node is used only for the optional dev server and the tests; the game itself needs nothing but a static host.
- 2026-11-27 (Task 00): Tests use Node's built-in `node:test` runner, so there are no test dependencies.
- 2026-11-27 (Task 02): The camera stores a world-space centre and a zoom level, and works as pure functions. The world unit is fixed at `BASE_HEX_SIZE = 32` (hex pixel space at zoom 1). Zoom is limited to 0.4–2.5. Moves are instant, with no tweening: the camera changes only on input and repaints on demand.
- 2026-11-27 (Task 03): Terrain is generated per coordinate from continuous seeded noise plus neighbour-local rules, never from sequential random draws, so it is independent of generation or draw order and ready for chunking. Gameplay terrain properties (`src/data/terrain.js`) are kept separate from presentation (`src/render/terrainStyle.js`, `terrainArt.js`). Until saving exists, the world seed is kept in the URL.
- 2026-11-27 (Task 04): Distant moves need two taps: the first previews and the second travels, the same on touch and mouse. Route following is a timed sequence of individually validated one-hex steps, and the pacing is presentation only. Terrain cost weights routes; each hex counts as one move until Task 06 decides turn costs.
- 2026-11-27 (Task 06): Every player state change goes through one pipeline (validate → apply → clock → reactions → visibility → log → save). Moving costs one turn per hex regardless of terrain (the design's "move one hex = one turn"); terrain cost only shapes routes. The clock is a single turn counter with a derived four-part day of 12 turns per part. Reactions run before visibility so that anything they move is seen correctly the same turn. Log entries are structured data formatted by the UI.
- 2026-11-27 (Task 07): Resource nodes are part of the generated world definition, placed per coordinate from hashes and terrain suitability. Gathering only ever records changes in a separate persistent layer (gathers taken per hex), so the baseline is reproducible and saves stay small. Nodes are gathered from their hex or any neighbour, so nodes on impassable terrain are usable from beside them; tapping a far one routes next to it, and "blocked" means no mapped approach exists. The UI offers one Gather button per valid option rather than a target-picking mode, which keeps it to one tap on touch. Nodes do not regrow (deferred).
- 2026-11-27 (Task 08): Points of interest are part of the world definition, placed per cell from hashes and local terrain, with spacing rules that read only nearby cells, so placement is order-independent. What a POI yields is also seeded; only uses taken are stored, as persistent world changes. A POI counts as discovered once its hex is mapped (no second flag). Sighting one interrupts travel, because discovery is the kind of meaningful event the design says should stop movement. Every interaction is one `interact` action costing one turn from the POI's hex or a neighbour, the same reach as gathering. Shrines give knowledge (they map the land around them) rather than items. The journal is a separate, uncapped, persistent record of discovery and interaction events, distinct from the capped turn log.
- 2026-11-27 (Task 09): Enemy homes are part of the world definition (seeded per cell, plus ruin guards). Where enemies are and what they are doing is live state in `game.enemies`, changed only by the enemy reaction in the turn pipeline, so nothing moves while idle. The AI is a three-mode state machine (idle, hunting, returning) with derived intent, a fixed order and no randomness, so it is easy to debug. Detection range never exceeds the player's sight, so being noticed is always visible and nothing leaks through fog. Enemies occupy hexes and route with the same A* and walkability as the player. The sanctuary and its neighbours are safe ground. Attacks are a handoff (`attack(game, enemy, { charge })`): until Task 10 the stub reports them and deals no damage, and the readout says so.
- 2026-11-28 (G01): Walked ground is a separate permanent record in map memory, not a fourth fog state, because a hex can be walked and remembered, or walked and visible. It is marked in one place in the turn pipeline (after observe), not by each action, so every way of ending up on a hex counts. Map memory moves to save form version 2 while the overall save format stays at 1. Version 1 maps load with only the player's hex walked, not a guessed trail.
- 2026-11-28 (G02): The movement deck is a standalone seeded module, not yet part of the game object. Shuffles are seeded per (seed, expedition, day, shuffle count) rather than drawn from one long-running PRNG, so a save needs only counters, not PRNG state. A new deck shuffles on its first draw, so the day of the first hand counts. The stride pool is kept as portions, spent oldest first, so card effects that last "while this stride lasts" have an exact meaning. All tuning numbers, including the drafted nightly and threat values, are in `data/deckTuning.js`.
- 2026-11-27 (Task 13): One autosaved world in localStorage (the save is a few KB, so IndexedDB is unnecessary). The world is regenerated from its seed, and the save pins the generator versions and sanctuary so it is never applied to a different baseline. Every part of the game object is saved, including an expedition under way, so a reload resumes mid-expedition rather than sending the player home. Visibility is restored without observing, so loading changes nothing. A save that fails validation is never overwritten or deleted: autosave is held behind a recovery screen until the player chooses, and replacing it keeps a backup copy. Replacing a world (new seed or import) always needs a separate confirmation that names what is lost. A link's seed no longer overrides a saved world; it is offered as a new world instead.
- 2026-11-28 (Stamina and fatigue): The movement deck was replaced by a daily stamina meter after G08, for smoother map movement: travel no longer stops for card plays. Stamina keeps G03's costs and G01's cheap walked ground, and fatigue replaces Weary cards as the nightly squeeze. Battle cards stay. Limited-use (charged) battle cards, loot and crafting come in G11–G13 (`docs/EXPEDITION_REWORK.md`).
- 2026-11-28 (G03): Stride is a second cost beside turns, checked in validate and paid before apply. A card effect prices a whole action by the stride in use when it starts. Playing a card is a zero-turn action through the pipeline, so it is logged, tallied and saved, but nothing reacts. Second Wind never reshuffles, so cards cannot loop for endless stride. Day effects (Scout sight, Forage free Gathers) are stored on the deck. Routes are planned cheapest in stride. The browser check gets plenty of stride from a seeded save, never from a debug switch in the game.
- 2026-11-28 (G04): The route readout prices the pool exactly, card effects included, and the cards still to play as plain stride, so it says "about N cards". The Home estimate plans over mapped ground (walked ground cheaper), not walked ground only. When travel runs out of stride, the hand bar suggests a card but never plays one on its own: one tap plays it and resumes, and any other card does the same. Weary stays focusable (aria-disabled) so it can be found and read. On landscape phones the bar is one row clear of the view controls; compact layouts are left to Task 14.
- 2026-11-27 (Task 12): An expedition ends by an explicit one-turn Return on sanctuary ground, or by defeat. Both go through the pipeline, which keeps the tally from turn events, so the report cannot disagree with what happened. Returning keeps the whole pack for the next expedition (topped up with the kit's basics). Defeat loses everything carried and worn, and the next expedition starts with the basic kit. That is the risk/return trade-off: insight is earned the same either way, from discovery more than kills. All four upgrades are implemented. Their effects are derived from the levels owned, and they apply from the next expedition. Pathfinder is interpreted as stealth (enemies notice you from closer), because movement already costs one turn per hex and terrain cost only shapes routes. Between expeditions living enemies go home healed; the fallen stay fallen, so the world changes, but loot cannot be farmed. The sanctuary is a modal screen between expeditions rather than a separate scene, and world time carries on.
- 2026-11-27 (Task 11): Items are data, and one inventory object holds everything carried and worn, so gathering, finds, loot and the UI cannot drift apart. A worn item is held in its slot, not counted among the carried items, so the counts mean "spare". Using, equipping and unequipping are ordinary one-turn actions in the pipeline (enemies react), and every check is side-effect free, so a refusal costs nothing. Stats are derived (base plus gear), and the starting kit reproduces the Task 10 tuning. Enemy loot is seeded per enemy home, like chest contents. Carry capacity is deferred rather than shown as a number that does nothing.
- 2026-11-27 (Task 10): Combat happens on the hex map inside the normal turn pipeline, with no separate combat mode or screen. Blows are deterministic (attack − defense, at least 1, adjusted by cover, Defend and charges) so a fight can be read and planned, and the Attack button shows the damage in advance. Walking away from an adjacent enemy gives it a parting strike; that is what makes Flee (a clean break that also costs the enemy its turn) worth having, since stepping away was otherwise always free. Defeat is handled minimally but for real: the player wakes at the sanctuary healed and hunters lose the trail; what a defeat costs (loot, report) is left to Task 12. Herbs and food heal, so the existing resources serve as consumables until Task 11. Boar defense went 2→1 and skeleton 3→2 so fights with base stats take 3–5 blows.
- 2026-11-27 (Task 05): Fog uses three per-hex states with a plain hex-distance sight radius of 4. Only known/unknown is persisted; visibility is derived from position. Route planning and tap feedback use only mapped hexes, so fog cannot be seen through via previews or error messages. Unknown hexes are not drawn at all. The map view is a dialog that reuses the main renderer, not an always-on minimap, to keep the phone screen clear.
- 2026-11-27 (Task 01): Pointy-top hex orientation. All geometry lives in `src/world/hex.js`, and the screen transform lives in `src/render/gridView.js`. Hit-testing works in CSS pixels, so device pixel ratio never affects which hex is picked.
