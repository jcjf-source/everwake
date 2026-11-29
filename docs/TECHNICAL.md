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

## Current project layout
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
- `src/ui/wakeBar.js`: the Wake bar: the Wake as a meter with band marks, and the Home estimate (W06; see "Exploration rework" → "The Wake").
- Battle scenes (G08): `src/systems/battleFlow.js` (the world/battle bridge and `createCombatReactions`), `src/ui/battlePanel.js` (the scene dialog), `src/ui/battleText.js` (its text and choices), `src/render/battleArt.js` (the arena). See "Expedition deck".
- `src/data/battleCards.js`, `src/systems/battle.js` (G07): battle cards and the pure battle rules (connected to the game by G08).
- `src/systems/pouch.js`, `src/ui/pouchText.js` (G11): the battle pouch of charged cards, and its text.
- `src/systems/blueprints.js` (G12): the blueprints known and learning them. `src/systems/crafting.js` (G13): crafting at the sanctuary. `src/ui/craftText.js`: their text.
- `src/systems/wake.js`, `src/systems/bands.js`, `src/systems/spawns.js` and `src/ui/wakeText.js` (W06): the Wake, what its bands do, placing extra enemies, and their text. They replaced G05's `night.js`, `campText.js` and `campPanel.js`, G09's `threat.js` and `dawn.js`, and `stamina.js`, `staminaText.js` and `staminaBar.js`.
  - Zoom buttons step ×1.25 about the viewport centre and are disabled at the zoom limits.
  - Centre recentres on the player (Task 04; previously the selected hex or the sanctuary).
  - The readout is the single feedback line: the movement hint, the inspected hex, the route preview, travel progress, or why a hex cannot be reached. `#player-status` shows position; `#clock-status` shows the expedition and the turn ("Expedition 2 · turn 14"; the day part and day until W06), with the Wait button beside it.
- `src/ui/worldPanel.js`: the Seed button and a `<dialog>` for a new world (typed or Random seed, Cancel, Replace world), with a Save section (status, Export save, Import save) since Task 13. Replace world never replaces anything by itself: it asks for confirmation first (see "Persistence"). The seed is also written to the URL query (`?seed=`) for sharing; the save, not the URL, is what a reload restores. With no save, a URL seed starts that world; an invalid or missing one falls back to a random seed.
- UI and view state (`hovered`, `selected`, `showCoords`, camera) live in `main.js`. They are not game state and are not saved. The current `world` object is replaced as a whole when a new seed is chosen.
- The Task 00 placeholder title scene (`placeholderScene.js`) was removed in Task 01 now that the grid is the main view.
- Error reporting: `window` `error` and `unhandledrejection` handlers, plus a `report()` function for caught errors, add entries to the on-screen `#error-panel`. They never call `preventDefault()`, and caught errors are also passed to `console.error`, so nothing is hidden from the console.
- `.app` uses `touch-action: none`, and `html, body` use `overflow: hidden`, so the play area doesn't scroll or zoom the page.
- Tooling: `npm start` runs `tools/serve.mjs`, a zero-dependency static server (ES modules can't load from `file://`). `npm test` runs `node --test`. `npm run sim` runs the expedition simulation (`tools/sim/`, G15; see "Expedition deck" → "Simulation and tuning pass"). There is no build step, and `package.json` has no dependencies.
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
  - **Turn cost (decided in Task 06):** one turn per hex entered, whatever the terrain. A step also raises the Wake (see "Exploration rework" → "The Wake"), and the game plans routes by the Wake (`planRoute(..., { stepCost })`); without `stepCost`, terrain `moveCost` weights the route.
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
  3. advance the clock by `cost`; since W06 there are no day parts;
  4. reactions, in registration order: `(game, { action, turn, time, from, events })` (`from` and `events` since Task 10) may return `{ events, interrupt }`. They see the applied action and the new turn but the previous visibility. The first `interrupt` wins. `main.js` registers `createCombatReactions()`: the enemy reaction (Task 09) with real blows, then the player's condition (Task 10, `src/systems/combat.js`);
  5. visibility: `memory.observe(player.position)`;
  6. log: events appended to `game.log` (plain data, newest last, capped at `LOG_LIMIT` = 100);
  7. save: `onSave(game, result)` (`null` until Task 13).
  It returns `{ ok: true, action, cost, turn, time, events, revealed, interrupt }`.
- **Clock** (`src/core/clock.js`): `{ turn }` is the only time state. Since W06 the player sees only the turn; `timeOf(turn)` still derives `{ day (from 1), part, partIndex, turnInPart }`. Four day parts (morning, afternoon, evening, night) of `TURNS_PER_DAY_PART` = 12 turns, so 48 turns a day (about half an hour per turn); turn 0 is day 1, morning. `advanceClock` reports `partChanged`/`dayChanged`. `serializeClock`/`restoreClock` give a versioned, validated save form (`{ version: 1, turn }`), not called yet (Task 13). Day parts have no gameplay effect yet; sight, enemies and events can read `timeOf` later.
- **Idle:** nothing advances time except `perform`. Travel's 150 ms step delay is pacing only: each step is a separate `perform`, and stopping leaves no timer.
- **UI:** `src/ui/clockText.js` formats the expedition line ("Expedition 2 · turn 14"; the day and day part until W06) and events; an action's events are appended to its readout line. The clock chip has a day-part mark (`data-part`). **Wait** is disabled while travelling (taps already stop travel; disabling avoids a button that does two things). There is no log panel yet; `game.log` is kept for the journal/log UI (Task 14).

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
  - The **Journal** dialog (`src/ui/journalPanel.js`, `#journal-button` under Map) lists entries newest first, with their turn. Tapping an entry closes the dialog, selects that hex and centres on it. Opening it stops travel.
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
Fights are battle scenes since G08 (see "Battle rules" and "Battle scene" below). The on-map attack, defend and flee actions, parting strikes and their buttons are gone. What Task 10 built that is still in use:
- **Player stats** (`src/entities/player.js`): `player.health` / `player.maxHealth` are expedition state. Attack and defense are not stored: `playerStats(player)` derives them from `PLAYER_BASE` plus worn equipment. `maxHealth` is set at each set-out from the base plus Survivor.
- **Blows** are deterministic: `damage = max(1, attack + bonuses − (defense + cover + block))`. `cover` is the defender's terrain (forest 1, dense forest 2).
- **The condition reaction** (`createConditionReaction()`, `src/systems/combat.js`): at 0 health, **defeat** (the player is moved to the sanctuary, hunting enemies switch to `returning`, a `defeated` event, and the expedition ends); otherwise, ending a turn on sanctuary ground while hurt restores `SANCTUARY_RECOVERY`.
- **UI:** `#health-status` ("Health 22/24" over a bar, `role="meter"`). On a defeat, `main.js` drops any route, recentres and opens the sanctuary screen with the report.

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

### Tilted view (the default) and weather
The main map is drawn with the tilted view; `?view=flat` draws it flat, as before. `?weather=storm` is a visual prototype, off by default. Neither changes game state or the save.
- **The tilted view** draws the main map with a camera looking down at an angle (`src/render/tiltView.js`, `src/render/tiltRenderer.js`). The Map dialog and the battle arena keep the flat view.
  - **Projection** (`tiltView.js`): the flat view's world space plus a height. The ground is squashed vertically (`TILT_SQUASH`) and scaled by a mild perspective, so near rows are a little larger. The camera is unchanged: its centre is shown at the viewport centre at ground level. Pans scale vertical drags by the squash; zooms keep the ground point under the pinch fixed (`panByTilt`, `zoomAtTilt`).
  - **One source of positions:** a `TiltView` carries `toScreen`, `toHex` and `visible`, and `gridView.js`'s `hexToScreen`, `screenToHex` and `visibleHexes` hand off to them. So rendering and hit-testing still share one view, and the overlay art (routes, markers, sites, enemies, the player, fog banks) draws on it unchanged, standing upright at each hex's top.
  - **Heights:** each terrain has a slab height (`terrainHeight`; water is 0). Unknown hexes all get `UNKNOWN_HEIGHT` (`makeHeightAt`), so neither drawing nor tapping reveals the terrain under the fog. Tapping is height-aware: the front-most hex whose slab (top and sides) covers the point wins, as drawn (`pickHex`).
  - **Four stacked canvases** (`createTiltLayers`), so what moves can be redrawn on its own: water, ground, standing things, and the main canvas on top (overlays; it keeps the input). The extra three let pointer events through (`.tilt-layer`).
  - **Drawing** (`drawTiltGrid`, on a full repaint): the ground layer gets the background with a hole cut where the water is, then slabs row by row from the far edge (faces towards the camera, tops, grass and pebbles). Within a row, everything of one colour is one fill. Tile colours come from `terrainStyle.js`, as in the flat view, so the two views match. The water's outline, its blended depth colours (shallows by the shore … open deep water, drawn at 1/16 resolution and scaled up) and the spots for ripples, glints and foam, plus the trees, rocks and peaks, are kept in a scene for the moving layers.
  - **Moving layers** (`drawTiltAmbient`, from that scene, `AMBIENT_FPS` = 20 a second, or the storm's 30): the water (ripples drift and fade, glints flash, foam laps out from every shore in four groups out of step) and the standing things (pines and broadleaf trees with shadows, swaying each on its own beat; rocks and snow-capped peaks), back to front. Trees hold still below 14 px hexes or with more than 1800 on screen. The ticker skips frames while a dialog is open; reduced motion draws one still frame.
- **`?weather=storm`** draws a storm (`src/render/weatherArt.js`) on its own canvas over the map (`.weather-canvas`, no pointer events): a dark sky, drifting cloud shadows, mist, two layers of rain and lightning now and then. It animates at `WEATHER_FPS` (30) on the same ticker as the tilted view's water and trees, skipping frames while a dialog is open; the map canvas still redraws only on change. With reduced motion it draws one still frame without lightning. Everything is a function of time, so frames agree (`lightningAt`). In the tilted view the map also turns colder and darker, trees and grass lean, and the water is choppier. Weather has no effect on play yet.

## Persistence
- Prefer IndexedDB if saved state grows; localStorage is acceptable for small initial saves if schema/versioning and error handling are included.
- Use versioned save data. Check data on load and handle malformed saves without deleting them automatically.
- **No compatibility while the game is early** (decided 2026-11-28): only the current save version loads. A task that changes what is saved bumps the version; an older save is refused ("from another version of Everwake … start a new world").
- Save after significant actions. Include world seed, persistent mutations, player permanent state, map knowledge, and active expedition state if design permits resume.
- Provide a deliberate reset flow and, when feasible, save export/import.

### Implementation (Task 13)
- **Storage:** one saved world in `localStorage` under `everwake.save` (a few KB: about 3.5 KB at the start, growing slowly with the journal and expedition reports). IndexedDB is not needed at this size. `src/systems/saveSlot.js` wraps it; the storage object is passed in, so tests use an in-memory stand-in.
- **Format** (`src/systems/persistence.js`): `{ format: 'everwake-save', version: 13, savedAt, world, clock, memory, sight, changes, journal, enemies, player, expedition, battle, scene, progress, log }`. Only version 13 loads.
  - **The world is not saved.** It is regenerated from the seed. `world` records the seed, radius, sanctuary and the four generator versions (terrain, resources, POIs, enemies). A save whose baseline would differ is refused rather than applied to a different map.
  - Each part uses its module's own versioned save form: clock, map memory (known-hex bitset; since G01 also walked ground), world changes, journal, and (new) the enemy roster `[[id, q, r, health, mode]…]`, whose type and home come from the world's spawns. The rest (player, expedition, progress, log) is plain data.
  - **Everything in the game object is saved, including an expedition under way:** a reload resumes exactly where the player stood, hunted or not. Travel in progress, route previews, the camera and selection are UI state and are not saved.
  - **Visibility:** `mapMemory.sight` (the radius of the last look) is saved, and `showSight` restores what was in sight without mapping anything. So a reload never reveals land or discovers places, even after Cartographer was bought between expeditions.
- **Checks** are there so a damaged save can't crash the game, not to prove it could have happened. `restoreGame` never throws, never half-applies and never changes its input. Each part rebuilds through its own restore (which checks its shape: map memory, world changes, journal, enemies, battle, clock); the world must be the one the save was made in; recorded gathers and place uses must fit the world; the player stands on walkable ground with 1..max health and a valid pack, pouch and relics; upgrades are known and in range; the expedition number matches the report count; and a battle or scene under way must fit the game (`battleFitProblem`, `sceneProblem`). Reports and the tally are only checked to be objects.
- **Autosave** (`main.js` `autosave`): after every successful action (the pipeline's save stage), after setting out, after learning an upgrade, and when a new world or an imported save is put in play. A new world is saved at once. Every write is read back and compared. Loading never rewrites the save. A failed write (for example full storage) keeps the last good save, shows "Not saved · …" in the HUD and in the world dialog's status, and logs a console warning.
- **Opening the page:**
  - no save: a new world (URL seed or random), saved immediately;
  - a save: the **start screen** (`ui/savePanels.js`), with Continue (focused; Escape too), New world and Import save. If the link names another world, the start screen says so and New world offers that seed; the saved world is never replaced by a link alone;
  - between expeditions, Continue reopens the sanctuary screen with the last report (`refresh` keeps the sanctuary screen up whenever the expedition is over and no other dialog is open);
  - **a damaged save** (bad JSON, failed validation): the **recovery screen** gives the reason. It cannot be dismissed: if Chrome lets Escape close it (it was opened without a user gesture), it reopens. A throwaway world sits behind it and autosave is held, so the damaged save is never overwritten. The choices are: Download damaged save (raw text), Try again (reload), Import save, or New world. Replacing it first copies the raw text to `everwake.save.damaged`; if that backup fails, a second confirmation asks before going on without one;
  - **storage unavailable** (blocked site data, private modes that throw): the game runs unsaved and says so in the HUD and the world dialog.
- **Replacing a world** (new seed or import) always passes the **confirmation dialog**: it names what will be erased (seed, hexes mapped, places, insight, upgrade levels, expedition), says it cannot be undone, and offers Export save first. Keep my world (focused; Escape or backdrop too) changes nothing. "World & save" on the sanctuary screen opens the same dialog between expeditions.
- **Export/import:** Export downloads the save as pretty-printed JSON (`everwake-<seed>-expedition-<n>.json`). Import reads a chosen file (at most 5 MB), validates it with the same `parseSave`, shows what it holds in the confirmation, then puts it in play and saves it. A bad file is refused with its reason and changes nothing.
- **Tests:** `tests/persistence.test.js` covers round trips (fresh, mid-expedition played on in lockstep, between expeditions, after a defeat), the regenerated baseline, restored sight, the main refusals (not a save, another version, another world, malformed parts), the slot (empty, saved, damaged kept and set aside, blocked and full storage) and export. The browser smoke check covers a reload resuming the game.
- **Deferred:** several save slots; noticing when another tab writes the same save (the last writer wins); IndexedDB; compressing the save.

## Expedition systems (G01–G15)
The gameplay tasks G01–G15 built these. Their task files and design documents (the expedition deck, then stamina and fatigue) were removed once the exploration rework replaced them; they are in git history. The movement deck, stamina, nights, camping and threat are gone: "Exploration rework" → "The Wake" replaced them. The decisions from those tasks that still hold are under "Standing decisions" below.

### Walked ground (G01)
- **Storage** (`src/world/mapMemory.js`): a second byte array beside the fog state, in the same dense row-order layout, records every hex the player has **stood on**. It has `markWalked(h)` (returns whether the hex is newly walked), `isWalked(h)`, `walkedCount()` and `walkedHexes()` (row order). Seeing a hex (`observe`, `reveal`, `showSight`) never walks it. Only a known map hex can be walked: `markWalked` ignores unknown and off-map hexes, so walked ground is always a subset of known ground.
- **One update point** (`src/core/game.js` `markStanding`): the hex the player stands on is marked right after the pipeline's observe stage on every successful turn. That covers a `move`, a `flee`, a `return` and the carry home after a defeat (the defeat reaction moves the player before observe runs). The same helper runs at the start of a game and on `setOut`, after their observe. A refused action marks nothing. Standing still marks nothing new, because the hex was marked when entered.
- **Persistent:** it lives in map memory, so it survives defeat, returns and new expeditions. A new world gets a new map memory, so walked ground starts again with just the sanctuary.
- **Save form:** map memory `{ version, radius, known, walked, sighted }` (sighted since W05). `restoreMapMemory` refuses walked data that is bad base64, the wrong length, or includes a hex that is not known.
- **Debug view:** `?debug=walked` passes `memory.isWalked` as `frame.walked` to `drawGrid`, which draws a faint pair of footprints on each walked known hex in one batched fill (`WALKED_DEBUG_FILL`), on the main view and the Map dialog. There is no player-facing art yet.
- **Used by** the Wake (W06): a step onto walked ground adds half as much.
- **Tests:** `tests/fog.test.js` covers storage (seeing is not walking; walked ⊆ known), round trips and refusals, a fuzz pass with random walks and scrambled bits, a generated-world route, and the debug overlay.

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
- **Trigger** (`src/systems/enemies.js`): where Task 10's AI struck (in reach, or a boar's dash), a hunting enemy now *engages* (`enemyEngaged { id, enemy, at, charge }`). After every enemy has acted, the reaction calls `startBattle(game, engaged)` (`src/systems/battleFlow.js`) and its interrupt reason is `battle`, so travel stops. The battle holds the engaged enemies plus every other hunting enemy within `BATTLE_JOIN_RANGE` = 2 of the player (an enemy that noticed you this same turn counts as hunting). Arena: radius 3 around the player's hex (standing decision 11); everyone starts where they stand. Event: `battleStarted { at, ids, enemies, hand }`. Seed: the world's `seedNumber` (so loot is the same `rollLoot` as before).
- **`game.battle`** is the battle object (or null). `createGame` and `beginExpedition` set it to null.
- **Pipeline** (`src/core/actions.js`, `src/core/game.js`): `battlePlay { card, target?, to? }` (card = index in the battle hand) and `battleBasic { kind: 'strike' | 'step' | 'use' | 'flee', target?, to?, item? }`. Both `cost: 1` and `battle: true`; they cost no stride (`strideCost` default). `validateAction` refuses every other action with `inBattle` while a battle runs (after `noExpedition`); a battle action without one is `noBattle`. Battle turns skip the reactions step (`!def.battle`): the battle's own enemy step acted inside `act`. `toBattleAction` / `fromBattleAction` convert between the pipeline's and the battle module's forms.
- **Each battle turn** (`applyBattleAction`): `battle.act`, then the player's real health is set to the battle's, and any consumable used is removed from the inventory (so the battle pack always equals the pack's consumables). The world map does not change during a battle: the player stays on the start hex, world enemies don't move, and world enemy health is updated only at the end.
- **End** (`endBattle`, in the deciding turn): every battle enemy that fell is `enemies.kill`ed and its `rollLoot` added to the pack, with `enemyDefeated { …, loot, battle: true }` (tallied; says nothing in the readout). Survivors keep the battle's health; after a flee they turn `returning`. Then `battleEnded { outcome, at, loot }` (the tally's `battlesWon` / `battlesFled`). A defeat then runs `combat.defeat` with the last `battleEnemyAttack` as the cause, so `recordTurn` ends the expedition as before (pack lost, sanctuary screen).
- **Returning enemies** (changed): they never notice the player on the way home, and at home they turn idle only once the player is beyond their detect range. Without this a wolf fled from next to its home would be idle at once and start the battle again on the next step (standing decision 3). This also applies to enemies that gave up a chase.
- **Removed (Task 10):** the `attack`, `defend` and world `flee` actions, parting strikes, `attackOptions`, `fleeTarget`, `playerBlow`, `enemyBlow`, `enemyStrike`, `stubAttack`, `DEFEND_BONUS`, the Attack/Defend/Flee context buttons and their text. `combat.js` keeps `playerStats`, `coverAt`, `damageOf`, `CHARGE_BONUS`, `SANCTUARY_RECOVERY`, `defeat` and the condition reaction (defeat by hunger, sanctuary recovery). `createCombatReactions` moved to `battleFlow.js`. `use` stays on the world map. `recordTurn` counts only `move` as a step.
- **Scene** (`src/ui/battlePanel.js`, DOM; `src/render/battleArt.js`; text and choices in `src/ui/battleText.js`, pure): a modal `#battle-dialog`, so no tap reaches the map. It shows the status line ("Turn 2 · Health 18/24 · Block 3 · Deck 4 · Discard 2"), the arena canvas, each enemy with health and intent ("will attack: 3 damage", computed without your block), a hint, the 3 battle cards, the basic actions (Strike, Step, Use item, Flee) and the last turn's events.
  - **Arena art:** `drawGrid` on the arena hexes, fitted at a fixed zoom (`arenaView`, at most 46px hexes), plus a dashed rim on open edge hexes (where Flee works), an arrow for a move intent, a dashed red line for a charge, a damage badge for attack/charge, a shield for guard (enemyArt gained a blue `defend` ring), and a gold rim on the hexes the current choice offers.
  - **Choosing** (`startChoice` / `resolveChoice` / `pickChoice` / `tapChoice`): a card or basic action is the source; its candidates are `battle.options()`. One candidate is taken at once; otherwise the player picks where to step (Lunge also offers "Strike from here"), which item, then which enemy, by tapping a highlighted arena hex or a choice button (keyboard). Cancel or Escape drops a choice. With nothing chosen, tapping an enemy describes it (no turn).
  - The scene cannot be closed: `cancel` is prevented, and if the dialog closes anyway while a battle runs, main.js reopens it. It opens from `refresh()` when `game.battle` exists and no other dialog is open (so after a reload it opens on Continue).
  - **Layout:** desktop and portrait phone show everything at once (canvas `clamp(220px, 42dvh, 360px)`, cards ≥ 64px, buttons ≥ 44px). At 500px tall or less the arena sits left of the controls and the dialog scrolls if it must (standing decision 13).
- **Saves:** format version 5 adds `battle` (the battle's save form, or null; required in v5) and the tally's `battlesWon` / `battlesFled` (older saves: none, 0, 0; reports since G08 have them). `restoreGame` restores the battle with `restoreBattle`, then checks `battleFitProblem`: an active expedition, no outcome yet, centred on the player's hex, the same health, maximum health, attack and defense, a pack equal to the inventory's consumables, and enemies alive in the world with the same type and home.
- **Report:** a "Battles" row ("2 won, 1 fled" or "none").
- **Tests:** `tests/battleScene.test.js` (triggers, joining, charges, routing around, refusals, no stride, a still world, items, win, flee, defeat, reload and identical play on, misfit saves, the choosing model and the text). `tests/helpers/battle.js` plays a battle to a win, a loss or a flee through the pipeline for other tests. Removed on-map tests: in `combat.test.js` the attack, defend, flee, parting-strike, attack-options, defeat-by-blow and defeat-interrupts-travel tests (replaced by battle tests); `enemies.test.js` now expects `enemyEngaged` instead of the stub `enemyAttack`; the expedition, items and persistence tests that fought or fled on the map now do it in a battle.
- **Browser check:** `verifyEnemies` walks to the nearest enemy until it starts a battle, checks the scene against a mirror (status, enemies, hand, basics, hint, choices at each stage), its layout on each viewport, Escape and outside taps, inspecting an enemy, turns by arena taps, by keyboard and by choice buttons, a reload mid-battle, and the win. `verifyBattleFlee` and `verifyBattleDefeat` continue a battle prepared in Node (`battleMirror`): step to the edge and flee (then a turn starts no battle), and lose at 1 health into the sanctuary screen.

### Distance tiers (G10)
- **Tiers** (`src/world/tiers.js`, pure): `TIERS` in `expeditionTuning.js`: `inner` (from 0), `mid` "Mid Wilds" (from 15, +2 health, +1 damage) and `deep` "Deep Frontier" (from 29, +4, +2). `tierIndexAt(distance)`, `tierIndexOf` / `tierOf` / `tierDefOf(world, h)` work by `hexDistance` to the sanctuary. Tiers are never stored (standing decision 21). `tierBoundaries(world)` gives the `[inside, outside]` hex pairs along each ring (from `hexRing`, new in `hex.js`).
- **Enemies:** stats come from the **home** tier at run time (`bands.js` `enemyMaxHealth`, `enemyAttackOf`), on the map (the roster's `maxHealth`: a new game, `reset` and the readout's "health 10/10") and in battle (as above). Loot is unchanged: G12 adds card loot by tier. `placeEnemies` and `ENEMY_LAYOUT_VERSION` are unchanged, so old saves keep the same enemies, and a saved health is valid up to its home tier's maximum (an old save's full health is the type's, which stays valid).
- **Finds:** each POI type's `finds` is `{ inner, mid, deep }`. `inner` is the old table, with the same hash, so Inner Wilds rolls are unchanged. Mid and deep give more materials, and potions and gear more often. `rollFind(seed, poi, use, tier = 'inner')`, and `interactWith` passes `tierOf(world, poi)`. `FIND_TABLE_VERSION` is 2. World changes count the uses taken, not what they gave, so places already searched stay searched. `validatePoiType` checks every tier's table and refuses unknown or missing tiers.
- **The tier event:** `expedition.tierEnteredEvent(game)` returns `tierEntered { tier, name, index }` when the player stands in a tier further out than the tally's `deepest`. The `move` action returns it, and `recordTurn` raises `deepest`. It reads "You enter the Mid Wilds". `deepest` resets with each expedition, so each new expedition announces it again. The report's `deepest` gives a "Deepest" row ("the Mid Wilds"), and older reports have none.
- **Map dialog:** `drawGrid`'s `tierRings` draws each ring as one batched path of hex sides (`TIER_RING_STROKE`, a faint gold). main.js passes the boundary pairs where either hex is mapped, so rings show only along explored ground. The main view doesn't draw them.
- **Saves:** format 7 adds the tally's `deepest` (0..2). Older saves take it from `farthest` (`tierIndexAt`), so no tier is announced again for ground already reached.
- **Tests:** `tests/tiers.test.js` covers `tierOf` at the thresholds, enemy stats per tier on the map (including after a reset) and in battle (with a misfit check), find tables by tier (seeded, inner unchanged, richer farther out) and a Mid Wilds search, the tier event once per expedition and again on the next, the report row, format 6 saves loading with the same enemies and a migrated `deepest`, a version 1 battle, and `hexRing` and the ring boundaries.
- **Browser check** (`verifyTiers`): the mirror stands one step inside the Mid Wilds with the ground beyond it mapped. Stepping across reads "… · You enter the Mid Wilds" (`expectTap` now adds `tierEventAt`, with `tierMirror` kept by `walked`), and stepping back and across again says nothing. On the Map dialog, the ring sides along mapped ground sample brighter than the plain sides next to them, on every viewport. `idleEnemyAt` reports the home tier's health, and `mirrorKilled` hides enemies the mirror removed.

### Battle pouch and charged cards (G11)
- **Cards** (`src/data/battleCards.js`): charged cards have `charges` (1–3), `tier` (1–3) and `craft: { wood?, stone?, herbs? }` (for G13). Gear cards have none and stay unlimited. `isChargedCard`, `CHARGED_CARD_IDS`, `GEAR_CARD_IDS`. The draft set: Herbal Surge (heal 4, block 2; 2 charges), Smoke Bomb (flee anywhere; 1), Piercing Thrust (reach 2, +1, pierce; 3), Whirlwind (all beside you, +1; 2) and Fire Flask (reach 3, +2, splash 1; 1). `validateBattleCard` checks the new fields: pierce and splash only on attacks (splash on single-target ones), a flee card does nothing else, charges and tier in range, and known craft materials. `validateGearCards` refuses gear that gives a charged card.
- **New effects** (`systems/battle.js`): `heal` (up to the maximum; still playable at full health, for Herbal Surge's block), `fleeAnywhere` (the battle is fled at once and the enemies don't act), `pierce` (`damageOf(attack + bonus, cover)`: defense and block are ignored, cover counts; the strike event says `pierce: true`) and `splash` (flat damage to each other living enemy beside the target, which can bring them down with their loot). Events: `battleHeal`, `battleSplash`, `battleCardSpent`, and `battleFled` with a `card`.
- **Instances:** `battlePlayerFrom` copies `player.pouch`, and `createBattle` makes `charged[i]` for pouch card i and puts index `i` in the draw pile. Piles hold gear ids (strings) and instance indices (numbers). `hand()` still returns card ids, so earlier code is unchanged. `handCards()` adds `charges` and `maxCharges`, and `charged()` lists every instance (0: spent). A play takes one charge: above 0 the instance goes to the discard, at 0 it is in no pile. Battle save version 3 adds `charged`. Restore checks the ids and charges, and that every instance with charges is in exactly one pile once and a spent one in none. Versions 1 and 2 load with none. An empty pouch gives a battle identical to before (tested turn by turn).
- **The pouch** (`systems/pouch.js`): `game.player.pouch: [{ id, charges }]` (created by `createPlayer`). `pouchCapacityOf(game)` is `POUCH.capacity` (3, `expeditionTuning.js`) plus Bandolier (G14). `checkAddCard` / `addCard` refuse `notCharged`, `badCharges` and `full`. `checkDropCard` / `dropCard` / `removeCard`, `clearPouch`, and `applyBattleCharges(game, charges)`, which `battleFlow.endBattle` calls for every outcome: it clamps, removes cards at 0, and returns the spent ids. `pouchProblem` is the save check.
- **Endings:** `finishExpedition` clears the pouch on a defeat. `beginExpedition` keeps it after a return. A new game starts with it empty.
- **Dropping** is the `dropCard { index, card }` action with `cost: 0`: no turn, no Wake, nothing reacts, but it is logged, tallied and saved (the pipeline already skips the clock and the reactions for cost 0). `card` must match the card at `index`, so a stale button can't drop another (`noCard`). It is refused in a battle (`inBattle`) and between expeditions.
- **UI:** the battle panel's hand buttons read "Whirlwind · 2 uses" in both the name and the accessible label (`battleHandButtons`, `ui/pouchText.js chargedName`). Charged cards get `battle-card--charged` (a gold edge) and `data-charges`. Target buttons preview pierced damage. The Pack dialog has a Pouch section ("Pouch · 2/3 cards", from `inventoryView`'s `pouch`, `pouchCapacity` and `drop`), with a Drop button per card. The readout says "Fire Flask is spent", "You drop Whirlwind · 2 uses", "Herbal Surge: +4 health · 14/24", "Fire Flask splashes the wolf: 1 · 7/8" and "Smoke Bomb: you slip away".
- **Testing aid:** `?debug=pouch` fills the pouch on a new game (`fillDebugPouch`: `POUCH.debugCards`, which are Fire Flask, Whirlwind, Herbal Surge, then Piercing Thrust and Smoke Bomb, taken up to capacity). Saved games are not changed. It stays as a testing aid beside the real sources (G12 loot, G13 crafting).
- **Saves:** format 8 adds `player.pouch`, and older saves load with an empty pouch. The save refuses unknown or gear ids, charges out of range, extra keys, more cards than capacity, a non-empty pouch between expeditions after a defeat, and a battle whose instances aren't the pouch's cards in order or have more charges than the pouch.
- **Tests:** `tests/pouch.test.js` covers the data and its validation, each effect (heal, flee anywhere, pierce with cover, splash with a kill), charges per play with a card coming round again and leaving at 0, an empty pouch identical to before, battle restore refusals, the pouch module, the pouch after a win, a flee and a Smoke Bomb, defeat and return rules, the cost-0 drop, save round trips mid-battle and between fights with corrupted pouches refused, format 7 loading, and the text.
- **Browser check** (`verifyPouch`): a `?debug=pouch` new game shows the three debug cards in the Pack dialog (fit and touch size are checked). Drop takes one out with no turn passing, and the save and the readout show it. A saved battle with the debug pouch (`battleMirror(…, { pouch: true })`) starts with the Fire Flask and Whirlwind in hand. The labels show their uses and the cards are marked. Playing the Fire Flask spends it ("Fire Flask is spent"), the fight is won, and the saved pouch and the Pack dialog keep what's left. This runs on all four viewports.

### Card loot and blueprints (G12)
- **Loot entries** (`data/items.js`): a loot table's entry is items `{ item: n }`, a charged card `{ card: id }` at full charges, or a blueprint `{ blueprint: true }` (`lootKind`, `lootItems`, `lootCard`). `validateLootTable(table, label, { maxCardTier, blueprints })` refuses a card above the table's tier, a card entry with anything else in it, and blueprint entries outside find tables. `validatePoiType` passes tier 1 / 2 / 3 for `inner` / `mid` / `deep`.
- **Tables** (`data/pois.js`): every find table holds tier 1 cards (Herbal Surge, Smoke Bomb); Mid Wilds tables add tier 2 (Piercing Thrust, Whirlwind); Deep Frontier tables add tier 3 (Fire Flask), and deep ruins hold a rare `{ blueprint: true }`. `FIND_TABLE_VERSION` is 3: every tier's rolls change (the inner tables gained card entries). World changes count uses, not what they gave, so searched places stay searched.
- **Enemy loot** (`data/enemies.js`) is one table per type, the same in every tier, so it may hold tier 1 cards only: skeletons now and then carry a Smoke Bomb. Beasts don't carry cards. (Per-tier enemy loot would also need the battle module to know each enemy's tier; left for G15 if wanted.)
- **Rolls** (`world/poiPlacement.js`, `world/enemyPlacement.js`): `rollFindEntry` / `rollLootEntry` give the whole entry; `rollFind` / `rollLoot` keep their old meaning (items only, `{}` for a card or a blueprint), so the battle module and earlier callers are unchanged; `rollLootCard` gives an enemy's card. Same hashes as before.
- **Finding a card** (`systems/pouch.js findCard`): into the pouch at full charges, or left behind when it is full (standing decision 20). It returns `cardFound { card, charges, left?, at, poi?, name?, enemy? }`. `interactWith` follows its `interacted` event (which then has `found: {}` and `card: id`) with it; `battleFlow.endBattle` adds one after each fallen enemy's `enemyDefeated`, once the battle's charges are back in the pouch. Readouts: "You find a Herbal Surge (2 uses) · into your pouch", "You find a Fire Flask · your pouch is full, so you leave it".
- **Blueprints** (`systems/blueprints.js`): `game.progress.blueprints: [id]`, in the order learned; a new game knows `BLUEPRINTS.start` (`expeditionTuning.js`: Herbal Surge, Piercing Thrust). Player persistent state: kept through a defeat and a return. A shrine teaches if `shrineLesson(seed, poi).teaches` (hash < `BLUEPRINTS.shrineChance`, 1/3), fixed per shrine like a chest's contents; a deep ruin's `{ blueprint: true }` find teaches too. Either picks with a seeded hash among the blueprints not yet known whose card tier is at most the place's tier + 1 (`learnableBlueprints`, `pickBlueprint`). Which one depends on what is known by then, so it is picked when learned, not stored in the world. With nothing left, nothing is learned (a blueprint find reads "Searched …: found nothing" and its `interacted` has `blueprint: null`). Learning gives `blueprintLearned { blueprint, at, poi, name }`: "You learn to make Smoke Bombs" (cards gained a `plural`).
- **Journal:** `blueprintLearned` is a journal event (it has `at`, `poi`, `name`), shown as "Learned to make Whirlwinds at Moss-grown shrine (shrine), q 12, r −33". The summary counts only `interacted` entries as explored.
- **Tally and report:** the tally gains `cardsFound`, `cardsLeft` (`{ id: n }`) and `blueprints` (ids). The report has "Cards found" ("Fire Flask, 2 Smoke Bombs · left behind: Whirlwind", or "none") and "Blueprints learned" rows; older reports have neither.
- **Saves:** format 9 (shared with G13) adds `progress.blueprints` (charged ids, each once) and the tally's card parts. Format 8 and older saves load knowing the starting two, with empty card tallies. Unknown or duplicate blueprints and bad card tallies are refused.
- **Tests:** `tests/loot.test.js`: tables by tier and their validation, seeded card rolls never above the tier, a card find into the pouch, the full-pouch case, an enemy's card after a battle, the starting blueprints and the tier rule, shrine blueprints (teaching and silent shrines, nothing when all are known, the journal), a deep-ruin blueprint (a test world with one ruin added; nothing when all are known), blueprints kept through a defeat and a return with the report rows, and saves (round trip, refusals, format 8).
- **Browser check** (`verifyLoot`, every viewport): on seed `everwake`, a staged game beside the first place whose search is a card presses its button; the readout, the Pack dialog's pouch and the save agree with the mirror. The same find with a full pouch is left behind. A staged game beside a teaching shrine reads it; the blueprint is in the readout and the save, and the Journal lists where. `verifyPois`'s shrine read now mirrors the blueprint its shrine teaches.

### Sanctuary crafting (G13)
- **The rule** (`systems/crafting.js`, pure): `checkCraft(game, id)` refuses, in order, `onExpedition`, `notKnown` (no blueprint, or not a charged card), `noMaterials` (with `missing: { material: n }`) and `pouchFull`. `craft(game, id)` takes the card's `craft` cost from the pack and adds the card at full charges, returning `crafted { card, charges, cost }`. Like `buyUpgrade` it is not a turn (the pipeline refuses actions between expeditions); main.js autosaves straight after. `craftView(game)` lists the known blueprints in card order with `cost: [{ item, need, have }]` and the check. `dropAtSanctuary(game, index, card)` drops a pouch card between expeditions (the `dropCard` action refuses then), so a full pouch can make room.
- **The report** (decision): cards crafted at home appear in the **next** expedition's report, not a log line, because they are what that expedition set out with. `game.progress.prepared` (`{ id: n }`) counts crafts since the last ending; `beginExpedition` moves it into the new tally's `crafted` and clears it. The report's "Crafted before setting out" row lists them.
- **Setting out** now keeps the pouch as it stands (a defeat already emptied it in `finishExpedition`), so a card crafted after a defeat sets out too. A save between expeditions after a defeat may hold at most as many pouch cards as `prepared` counts.
- **Sanctuary screen** (`ui/sanctuaryPanel.js`): a Prepare section above Set out (`#craft-list`): per known blueprint "Smoke Bomb · 1 use", its about line, "1 / 1 wood · 2 / 2 herbs" (held / needed), and Craft, disabled with a note ("need 1 herbs", "pouch full") when refused. Then the pouch ("Pouch · 2/3 cards", `#sanctuary-pouch`) with a Drop per card. The message line says "You craft a Smoke Bomb (1 use) from 1 wood and 2 herbs · it is in your pouch" or the refusal (`ui/craftText.js`). Crafting and dropping re-render in place; focus stays on the pressed button, else the first enabled one in the section, else Set out.
- **Saves:** format 9 adds `progress.prepared` (charged ids; must be empty during an expedition) and the tally's `crafted`. Older saves get none.
- **Tests:** `tests/crafting.test.js`: every draft card from exactly its cost (materials gone, other items kept, full charges), each refusal changing nothing, Drop at the sanctuary making room, no crafting or dropping during an expedition, the Prepare rows and texts, setting out with crafted cards and the next report's row, crafting after a defeat, and saves.
- **Browser check** (`verifyCrafting`, every viewport): a staged return with 6 herbs (5 before G15 made Herbal Surge cost 4), 1 wood and a Smoke Bomb (and the Smoke Bomb blueprint) opens the sanctuary screen; the Prepare rows and pouch match the mirror, the section fits with touch-sized, reachable buttons, and Piercing Thrust is disabled with its reason. Craft (Enter on desktop, a tap on phones) makes a Herbal Surge with focus kept, Drop removes the Smoke Bomb, a second Craft makes a new one, all saved at once with no turn passing. Set out, and the save and the Pack dialog hold both cards, with `tally.crafted` set.

### Upgrades and the report (G14)
- **Upgrades** (`data/upgrades.js`, effects through `effectsOf` / `upgradeEffects`): Survivor (max health), Cartographer (sight), Pathfinder (stealth), Scavenger (+1 gather yield; since W06 a Gather raises no Wake) and **Bandolier** (`effect: 'pouch'`, +1 × 2 levels, costs 35 / 70). `pouchCapacityOf(game)` = `POUCH.capacity` + the effect, and counts at the sanctuary at once, so crafting can fill the new room. Upgrades are bought only between expeditions and never unlearned. Endurance was cut in W06.
- **Report** (`expedition.js` tally and `summarize`, `expeditionText.reportRows`): the tally has `cardsUsed` (`{ id: charges played }`); `battleFlow.endBattle` adds `chargesUsed` to `battleEnded` for every outcome, worked out from the pouch as it stood when the battle began. Rows include "Charged cards used" ("Whirlwind ×3, Fire Flask ×1") and, since W06, "Peak Wake".
- **Insight:** `INSIGHT.tier` (5) per distance tier beyond the Inner Wilds reached (the tally's `deepest`), as `insight.depth`.

### Simulation and tuning pass (G15)
- **The simulation** (`tools/sim/`, Node only, `npm run sim`): `expeditions.mjs` plays seeded worlds (`sim-1` … `sim-N`) × expeditions × each strategy through the real turn pipeline and prints a table per strategy and expedition number. Options: `--seeds N`, `--expeditions N`, `--strategy cautious,greedy,rusher`, `--spend free` and `--json file`. The output is repeatable. A cap of 6000 actions per expedition reports a stuck policy. Since W06 its strategies turn home by the Wake (see "The Wake").
- **The policy** (`policy.mjs`), using the game's own readouts:
  - **Explore:** wear better gear when found, heal from herbs below 60% health (a potion below 40%, then food), search places in reach, gather wanted nodes, else walk to the Wake-cheapest frontier hex, pulled towards unused places and wanted nodes. The rusher scores frontier hexes by cost − 3 × distance from home.
  - **Battles:** at 30% health or less: a killing blow on a lone foe, else flee, else heal, else step towards the edge. At 50% or less: Herbal Surge. Then a charged attack that kills, or a Whirlwind that hits two or more; then the best gear attack or Strike; with nothing to hit, block when a blow is coming, else close in. In a stalemate or after 30 turns: flee. `--spend free` also plays any charged attack that lands.
  - **Between expeditions:** buy the cheapest affordable next level of Survivor, Bandolier or Scavenger, then craft known blueprints (highest tier first) while the pouch has room.
- **Values G15 changed** (still in force): `POUCH.capacity` 3 → 2 (charges scarce, Bandolier worth buying); Piercing Thrust's craft 2 wood, 2 stone → 3 and 3; Herbal Surge's 3 herbs → 4; `INSIGHT.tier` 8 → 5.
- **A crash it found:** an arena on a spit of shallow water with one open hex made `createBattle` throw. Now a fighter keeps their own hex if it is walkable on the map, else takes the nearest free walkable hex (`tests/battle.test.js` "a cramped arena").

## Exploration rework
The design is [`EXPLORATION_REWORK.md`](EXPLORATION_REWORK.md); the tasks are its §13.

### Event engine (W01)
- `src/data/events.js`: the event data shape (§6.1 of the design) and its checks. `validateEvent(d)` checks one event and `validateEventSet(defs)` a whole set: unique ids, chains that name a follow-up in the set, follow-ups that something chains to, and no chain loops. `createEventSet(defs)` deep-freezes a valid set as `{ list, byId }` and throws on an invalid one, so a bad event fails at load. `EVENTS` is the game's set, empty until W03.
- The checks also make some design rules hard rules: every event has an option with no requirements (a player is never stuck in a scene), an option with more than one outcome must have `risk` text, an option can only take items (`items: { id: -n }`) that its `requires.items` guarantees, and an effect has exactly one key. Ids of things that don't exist yet (reward pools, relics, leads, lore, anomalies, tools, knowledge) are checked only for shape. The tasks that add them should tighten the check.
- Sites are the POI types plus `travel`. Waystones (W09) are a POI type but hold no events. Anomaly fields and wrecks join `EVENT_SITES` when those tasks add them.
- `src/systems/events.js`: the pure engine. `eventCandidates` filters by site, tier and Wake range, never draws follow-ups or a unique event already seen in the world, and skips events met this expedition until none are left (then repeats are allowed, so a site always gets an event if any fit). `drawEvent(set, where, u32)` picks one, weighted. `missingFor` and `optionsOf` say what each option still needs, so the panel (W02) can show unmet options greyed. `resolveOption(event, index, ctx, u32)` refuses an unknown or unmet option without side effects, or returns the outcome's text, a copy of its effects and the follow-up it chains to.
- Randomness comes in as a `u32` from the caller, like POI finds (`hashInts(seed, q, r, salt)`), so a save needs no PRNG state.
- The engine reads an **event context** (`{ items, health, wake, tools, relics, knowledge }`), not the game. `eventContextOf(game)` builds one, reading the fields later tasks will add (`expedition.wake`, `progress.tools`, `player.relics`, `progress.knowledge`) as none until then.
- Applying effects is deliberately not in W01. W03 connects events to ruins and applies the effects that exist by then (items, heal, damage, reveal, cards, blueprints, battles, chains). Later tasks add the rest.

### Event panel (W02)
- `src/ui/eventPanel.js` is DOM only and never touches the game. The caller passes `scene()` (the event in front of the player and `optionsOf` for it, or null), `onChoose(index)` (returns `{ refused }` to show, or `{ view }` from `outcomeView`) and `onNext()` (called when the player goes on from an outcome; if `scene()` then returns a scene, a chain, the panel shows it, else it closes). W03 supplies these from the game and applies the effects in `onChoose`.
- `src/ui/eventText.js` is pure: needs in words, option buttons (`key`, `need`, `risk`, `enabled`, an accessible `label`), the refusal line, and the outcome (`text`, `lines`, the Go on / Continue button). `outcomeView(result, lines)` describes the effects as written unless the caller passes `lines` saying what actually happened (a heal capped at full health, say). Ids of things that don't exist yet (tools, relics, knowledge) read as words from their id until the tasks that add them give them names.
- Unmet options use `aria-disabled`, not `disabled`, so keyboard and screen-reader users reach them and hear what they need. Escape is swallowed while options are up: leaving a scene is one of its options (every event has one with no requirements).
- `?debug=event` opens the panel on `src/data/debugEvents.js` once the start or recovery screen (if any) closes. The outcome is drawn by `hashInts(seedToNumber(seed), picks, index)`; nothing is applied or saved. `tools/browser/check-events.mjs` (`npm run check:events`) drives it.

### Ruins events (W03)
- `src/data/events/ruins.js` holds the eight ruins events and one follow-up; `data/events.js` builds `EVENTS` from the files under `data/events/`. `reward` now must name a pool in `REWARD_POOLS`.
- `src/systems/sites.js` connects events to the game. `siteEventOf(game, poi)` is the recorded event, else a draw (`hashInts(seed ^ salt, q, r, 0)`, no repeats this expedition, uniques once per world), else null: a site used before W03 or one no event fits keeps its finds. `interactWith` calls `openScene`, which spends all the site's uses, records `[q, r, id, expedition]` in the world changes (version 3) and sets `game.scene = { at, id, step, stage, after }`.
- The pipeline accepts only `eventChoose { option }` (cost 0: no turn, no Wake, no reactions) while `game.scene` is up and no battle is (`inScene` otherwise). `chooseOption` resolves with `hashInts(seed ^ salt, q, r, 1 + step)` and applies the outcome's effects in order, recording what each did in the `eventResolved` event's `applied` list (the panel and the readout tell those, not the effects as written) and items given in `found` (the tally counts them).
- A `battle` effect spawns transient hunting enemies beside the player and starts a battle; the scene waits (`stage: 'battle'`, `after: { option, outcome, from }` pointing into the event data rather than copying effects). `endBattle` calls `continueScene`: won, the rest applies (`eventContinued`); fled or lost, the scene ends (`eventAbandoned`). Damage to 0 runs the usual `defeat`.
- A reward is one `rollFindEntry` of the site's find table (use index `100 + 16·step + effect`) until W04's picks. `APPLIED_EFFECTS` lists what the game applies; `unappliedEffects` and a test keep `EVENTS` free of the Wake, relics, leads, lore and study until their tasks.
- Saves (format 11) hold `scene`; `sceneProblem` checks it against the game (active expedition, a site in reach with a recorded event, a battle under way exactly when the scene waits for one). A recorded site event must fit its site, be spent, and not name a later expedition.
- `main.js` opens the panel from `refresh()` whenever `sceneEvent(game)` is set and no other dialog is, so a reload, a chain after a battle and a fresh search all take the same path. The sim (`tools/sim/policy.mjs sceneChoice`) takes the first option it can, a safe one when below half health.

### Reward picks and relics (W04)
- `src/data/rewards.js`: each pool (`satchel`, `cache`, `reliquary`, `materials`) has, per tier, three slot tables (one choice each, so a pick offers different kinds of thing), an `extra` table (Hollow Coin's fourth choice) and a `fallback` table (used when a slot can't offer anything new). Entries are items, `{ card }` or `{ relic: true }`. Checked at load.
- `src/systems/rewards.js`: `drawPick(game, pool, tier, hash)` rolls each slot with `hash(n)` (sites.js seeds it by site, step and effect index), rerolls repeats and relics already carried or offered, then falls back. A choice is plain data (`{ items }`, `{ card }`, `{ relic }`) and is saved in the scene. `takeChoice` applies one.
- Scenes gain `stage: 'pick'` with `pick: { pool, choices }`. A `reward` effect pauses the outcome's effects there, as a battle does (`after: { option, outcome, from }`). `eventPick { choice | null }` (cost 0) takes one, then the remaining effects apply under a `rewardPicked` event. Because effects can pause part-way, the event checks now require a `chain` to be an outcome's last effect.
- `src/data/relics.js` and `src/systems/relics.js`: `player.relics: [{ id, slotted }]` (expedition state: kept on a return, lost on a defeat) and `progress.knownRelics` (permanent). At most `RELIC_SLOTS` (2) are slotted. A found relic takes a free slot, else it is carried. `slotRelic { index, relic, slotted }` costs 0. `relicRule(game, rule)` sums or unions what the slotted relics say. `noteRule(game, rule)` reveals the relics whose catch that rule is (`relicRevealed`).
- Where the rules apply: picks (`pickExtra`); battleFlow (`firstBattleExtraEnemy`: a transient enemy of the first foe's type when no battle has been won or fled yet; `healAfterBattle`/`hurtAfterBattle` after a win or a flee, as `relicHealth` events); the battle module (`rules: { noFlee, thorns, halfHeal }` passed to `createBattle`, saved in battle version 4, and checked against the slotted relics by `battleFitProblem`; thorns can end a battle on the enemies' turn); items.js (`halfHeal` in the world); pouch.js (`extraCharge`: a found card may hold one charge over its new count, `chargeCapOf`).
- Save format 12: `player.relics`, `progress.knownRelics` and `scene.pick`. Format 11 loads with none.

### The Wake (W06)
- **State** (`game.expedition`): `wake` (whole), `wakeCarry` (eighths not yet whole, 0–7) and `hurtCarry` (past Breaking, move-cost not yet paid in health, 0–3), and the tally's `peakWake`. `freshWake()` gives all 0, at set-out and at every ending. `nights`, `threat`, `hungry`, `fatigue`, `stamina`, `dayStamina` and `dawnPending` are gone, and with them `clock.js dayClock`, the `dayPart` event and the pipeline's `stamina` result.
- **Tuning** (`data/expeditionTuning.js`): `WAKE` (`newGroundCost` 4, `walkedCost` 8, `site` 3, `battleWon` 2, `battleFled` 4, `gather` 1, `hurtCost` 4, `hurtStep` 10), `WAKE_BANDS` (from 0, 25, 50, 75, 100) and `BAND_EFFECTS`. Draft values: W14 tunes them.
- **Gains** (`systems/wake.js`, pure apart from the two payers): `chargeOf(game, action)` works a charge out before the action changes anything (a step's eighths from `stepEighths`, by the ground as it was, since the pipeline marks a hex walked only in step 5; its move-cost for the health cost; a Gather's or an Interact's whole Wake, 0 in the ward). Each action's `apply` (core/actions.js) calls `payCharge` after its own effect, so the Wake's events follow the action's. `raiseWake(game, n, source)` is for the rest: `endBattle` (won, fled), the `wake` event effect (`sites.js`, now in `APPLIED_EFFECTS`). It never goes below 0 and keeps the peak. Events: `wake { amount, wake, source }` (not for travel), `wakeBand { band, name, index, wake }` for each band crossed upward, `wakeHurt { damage, health, maxHealth, wake }`.
- **Past Breaking**, a step's move-cost × `hurtRate(wake)` (at the Wake before the step) is added to `hurtCarry`, and every `hurtCost` of it is 1 health. The condition reaction defeats the player at 0 (`defeat(game, null, { wake: true })`, report cause `'wake'`). The enemy reaction already skips a turn whose step left the player at 0.
- **Bands** (`systems/bands.js`, from `threat.js`): `detectRangeOf` (+1 from Stirring), `chargeOf` (+1 from Restless), `bandDamage` (+1 from Surging) and `postOf` (Restless: skeletons' posts, re-picked by sites visited, `tally.explored`, instead of by night). `bandSpawns` (from `dawn.js threatSpawns`) runs after an Interact that raised the Wake, salted by expedition and sites visited; its wolves always come in pairs. `bandItems` doubles the `items` a site gives at Breaking: event `items` effects (what an option takes is not doubled) and find tables. Reward picks are not doubled yet. `systems/spawns.js` keeps `canSpawnAt`, `beastFor`, `freeNeighbour` and `addTransient`.
- **Estimates:** `routeEstimate(game, path)` walks the path as `payCharge` would and gives `{ wake, wakeAfter, health, healthAfter, deadly }`; `homeEstimate` plans home by `planningCost` (eighths, free steps as 1). `wakeText.describeRouteWake` and `describeHome` read them.
- **Upgrades:** Endurance is cut. Scavenger's Gather raises no Wake (`gatherWakeOf`). `NO_EFFECTS` has no `stamina`.
- **UI:** `#wake-bar` (`wakeBar.js`) holds `#wake-meter` (`role=meter`, `--wake` filled to Breaking, `data-band` for its colour, three marks at 25/50/75) and `#home-estimate` (`data-danger` when the way home costs health). main.js flashes the bar (`data-crossed`, a 1.2 s animation, none with reduced motion) when the last action crossed a band. The camp button, the camp dialog, the nightfall prompt and the auto-opening camp screen are gone. `clockText.describeClock(expedition, turn)`; `poiText.journalWhen` is "Turn 13"; `saveSlot.exportFileName(game)` names the expedition.
- **Saves:** format 13 checks the Wake is whole with its carries in range.
- **Debug:** `?debug=calm` (`main.js calmWake`) sets the Wake and its carries to 0 after every turn and on loading, for trying other things by hand.
- **Tests:** `tests/wake.test.js` (bands, `raiseWake`, travel eighths, site, battle, Breaking's health cost and defeat, doubled finds, spawns after a site, waiting), `tests/bands.test.js` (the band effects on enemies, spawns and transient enemies, ported from the threat tests) and `tests/wakeRoute.test.js` (route and Home estimates and their text).
- **Simulation:** strategies turn home by `homeEstimate().wakeAfter` (`turnAt`: cautious 60, greedy 100, rusher 110 once in the Deep Frontier) or when the way home would cost a share of the health left (`harmShare`). The report shows the peak Wake, the turn-home Wake, the share reaching Breaking, and sites visited.

### Sighting and hints (W05)
- `src/data/sighting.js` holds the ranges (ruins 8, +2 standing on hills; camp and shrine 6; cave 5; chests never). `src/systems/sighting.js`: `lineOfSight` walks `hexLine` (new in world/hex.js, nudged so ties are stable) and is blocked by `blocksSight` terrain strictly between. `siteInSight` scans the hexes within `MAX_SIGHTING`.
- Map memory version 3 adds `sighted` (a list of `[q, r]`). A sighted hex stays unknown, so nothing about its terrain leaks. `pois.js sightIn` pins and discovers (`discovered` with `sighted: true`) and runs in the turn pipeline after `discoverIn`, at a new game and at set-out. `discoverIn` skips sites already sighted, so each site is discovered once.
- `sites.js noteSiteEvent` draws and records a site's event when it is discovered, so `poiText.siteHint` can show the event's hint (otherwise a line per type, or "A cold hearth." for a used camp). Saves now allow a recorded event at a discovered, unused site, and `sceneProblem` requires the scene's site to be spent.
- `movement.js planTowards` routes to the reachable mapped hex nearest a sighted site (ring by ring, the cheapest at the nearest ring). `moveIntent` gives `towards` / `sighted`, and a second tap travels. The renderers draw pinned sites with `poiArt.drawSightedPois` (a dashed ring and a faded glyph over the fog). The journal and map pick never describe a sighted hex's terrain.

### Travel events and auto-walk (W07)
- `src/systems/travelEvents.js` is the **leg reaction**, registered after the enemies and the condition (`battleFlow.createCombatReactions`). After a move it adds the step's units to `expedition.travelCarry` (twelfths: move-cost × 12 / `TRAVEL_EVENTS.newGroundEvery`, or `walkedEvery` on walked ground, worked out before step 5 marks the hex walked; 0 in the ward). Each full 12 is a check: `hashInts(seed ^ salt, expedition, travelChecks, 0) % 100 < travelChance(wake)`. A hit draws a `travel` event by tier and Wake (not repeating `travelMet` while others fit) and opens it with `sites.openTravelScene`; the result is a `travelEvent { at, event, title }` and the interrupt `travelEvent`. A check that falls in a battle, a scene, or at 0 health is counted and lost. A step whose events include `wakeBand` interrupts with `wakeBand`.
- **Travel scenes** are ordinary scenes with `travel: true` and `key` (u32). `sites.js` seeds them by `key` instead of the site hex (`sceneHash`), names them `poi: 'travel'` with the event's title (`placeOf`), takes the tier from `at`, and spends no site. `sceneProblem` checks only that the event is a travel event and `at` is on the map. Travel events can't be `unique` yet (no world record of them); `poiName` returns the bare name for a non-POI type.
- **Auto-walk:** `moveIntent.nextLegTowards(world, state, site)` is the next leg towards a site (`planApproach` once its hex is mapped, else `planTowards`), or null when in reach or no nearer. Each leg ends nearer, so a walk ends. Towards previews carry `towards: true`; after a stop, tapping the site re-plans with it and travels at once. `travel.js` takes `next()` (asked on arrival unless the last step interrupted; a `leg` event, then the steps) and `guard(hex)` (a reason halts before the step: a `halted` event). main.js guards with `routeEstimate(game, [to]).deadly`. `STEP_DELAY_MS` is 100.
- **Saves:** format 14 adds `travelCarry` (0–11), `travelChecks` and `travelMet` (travel event ids) to the expedition, reset by `freshTravel()` at set-out and at every ending.

### Events for every site type (W08)
- **Data:** `src/data/events/camp.js` (6), `chest.js` (5), `shrine.js` (6), `cave.js` (6), four Deep Frontier ruins in `ruins.js`, and the travel pool filled to 16 in `travel.js`, all in the one `EVENTS` set. Every site type has at least two events in every tier, in the Quiet and at Breaking, so a site never falls back on its find table in play. Hostile travel events (`minWake: 100`) give nothing away; the gentlest ones end at a `maxWake`.
- **Shrines** open scenes like every other site (`pois.interactWith` asks `siteEventOf` for every type). Their old reveal is an option at every shrine; others rest, teach a blueprint, give a relic, or lower the Wake a little. The find tables and the shrine's direct reveal are kept for a site no event fits (none in `EVENTS`).
- **`game.events`** (never saved): a game may carry its own event set, which `siteEventOf` draws from instead of `EVENTS`. Tests of the find tables give a set with no site events (`tests/helpers/findsOnly.js`).
- **Boxed in:** a player with no free hex to step to and no enemy beside them may always flee, even with a relic that forbids it (`battle.js` `boxedIn`). Event battles at sites in tight terrain made this reachable, and without it the battle had no action at all (standing decision 15).

### Waystones and the hold (W09)
- **Data:** a `waystone` POI type (`data/pois.js`, effect `waystone`, verb Activate, never spent), sighted from 8 (+2 on hills; `data/sighting.js`). `HOLD` in `data/expeditionTuning.js` holds the draft values: 6 turns; `wavesBase + wavesPerBand × band` waves (Quiet 1 … Breaking 5; the design's "2 waves plus 1 per band" and "1 wave in the Quiet" disagreed, and this follows the Quiet line) of `waveSize` 1, drawn from `foes` by tier; set-out Wake 10; `perTier` inner 1, mid 2, deep 2.
- **Placement** (`poiPlacement.js` `placeWaystones`, POI_LAYOUT_VERSION 2): after the cells, for each tier's ring (the inner ring from 8 hexes out), the best high ground by a seeded score (hills, rocky, then lower ground; hilltops and elevation count), not on the map's rim, `spacing` apart and MIN_SPACING from other POIs. The cells now propose from a fixed `CELL_TYPES` list, so adding a type doesn't move the other POIs.
- **The hold** (`systems/waystones.js`): `interactWith` on a waystone attunes it (`progress.attuned`, an `attuned` event the first time), moves the player onto the stone and calls `startHold`. Waiting enemies are transient enemies on dry land 3–4 hexes out; the first wave's go into the battle, the rest into the battle's `hold.reserve` with their `arrive` turns (`arrivalTurn`). Activating adds no Wake (`wake.js chargeOf`).
- **Battle rules** (`battle.js`, save version 5): `createBattle({ hold: { turns, reserve } })`. Reserve enemies arrive on their turn at the free open arena hex nearest where they wait (`battleArrived`); with nobody left standing the next group comes at once. The hold is won when the player lives through `turns` turns (`battleHeld`, then `battleWon`) or every enemy is down. `hold()` and `reserve()` read it; the save keeps it.
- **Ending** (`battleFlow.endBattle`): a hold won opens the stone (`waystones.openWaystone`: the player back at the sanctuary, `waystoneOpened` and `returned { via: 'waystone' }`, so the expedition ends as a return). Fled or lost, the enemies still waiting are killed off the map (`dismissReserve`). `battleFitProblem` checks the reserve too.
- **Set out from a waystone:** `core/game.js setOut(game, { from })` checks `checkStartAt` (a waystone, attuned); `expedition.beginExpedition` starts the player there with the Wake at `HOLD.setOutWake`. The sanctuary screen's "Set out from" list (`sanctuaryPanel.js`, `expeditionText.startRow`) shows once a waystone is attuned.
- **Saves:** format 15 adds `progress.attuned` (each must be a waystone in this world: `attunedProblem`) and the battle's `hold`.

### The Hound, the Iron Seed and the Still Hourglass (W10)
- **The Hound** (`systems/hound.js`, enemy type `hound` with `hunter: true`): a reaction (`createHoundReaction`, last in `createCombatReactions`) places it once per expedition, after a turn that leaves the Wake at `houndThreshold` (HOUND.at 100, or a relic's `houndAt`), on dry land at the edge of sight (the ring at the sight radius, else up to 3 beyond), hunting. It interrupts travel (`reason: 'hound'`). It is a transient enemy, so it is gone when the expedition ends. `game.expedition.hound` is null or `{ id, slain }` (saved; `houndProblem`).
- **Hunters** (`enemies.js`) never give up (`giveUpReason` is null), notice the player from anywhere once idle again (after a flee they walk back to where they came from, then pick up the trail), and don't engage a player on sanctuary ground: they wait outside.
- **Slain** (`battleFlow.endBattle` → `houndSlain`): after the battle's Wake, the Wake is set to `min(Wake, HOUND.setBack)` (85) and a relic the player doesn't carry is chosen by the seed and found (`relicFound { from: 'hound' }`). It doesn't come back that expedition.
- **Relic rules** (`data/relics.js`): `maxHealth` (applied when slotted or found slotted, `relics.js applyRelicHealth`, and at set-out; unslotting keeps health within the new maximum), `startWake` (each expedition starts at the higher of it and the waystone's 10; its catch shows at set-out), `siteNoWake` (`wake.js chargeOf`: opening a site adds no Wake), `houndAt` (the catch shows when the Hound comes early). Flags are listed in `RELIC_FLAGS`.

### Anomalies and probing (W11)
- **Data** (`src/data/anomalies.js`): the four kinds (Drift, Stillwater, Hollow Light, Mirefog) with their rule text, tint and tier weights, and `ANOMALY`, the draft tuning (fields per tier 2/3/4, sizes 3–4/4–5/5–7, spacing, the rules' numbers, probe range 3, route avoid cost, Surging growth).
- **Placement** (`world/anomalyPlacement.js`, ANOMALY_LAYOUT_VERSION 1, recorded in saves): after the other places and the enemies, clear of them, so nothing else moved. Each field grows from its heart; its heart is a place of the new POI type `anomaly` (verb Approach, sighted from 4). `world.anomalies`, `world.anomalyFieldAt(h)`.
- **Rules** (`systems/anomalies.js`): `anomalyAt` adds Surging's extra ring. A reaction after each step or wait on field ground applies the rule (`createAnomalyReaction`, right after the enemies): Drift pushes along its `dir` and stops the walk; Stillwater adds Wake per step, and enemies neither enter it nor reach into it (`enemies.js canEnter`, `actEnemy`); Hollow Light maps radius 6 and sets every enemy within 8 hunting; Mirefog makes hunting enemies give up (`hidden`, the Hound too) and costs 1 health per 2 steps (`expedition.mireCarry`). A rule applying studies its kind.
- **Knowledge** (kept through death): `progress.studied` (kinds) and `progress.probed` (hexes). `knownAnomalyAt` is a studied kind, a probed hex or a slotted Glass Moth. Known ground costs `ANOMALY.avoidCost` more in route planning (`wake.js planningCost`). Studying adds an `anomalyStudied` journal entry.
- **Probing:** the `probe` action (`{ at }`, a turn, 1 stone, no Wake, within 3). The context row offers "Throw a stone" for a selected hex in reach (`contextActions.contextOptions({ selected })`).
- **Events** (`data/events/anomaly.js`): one heart event per kind, each with a `study` option. Events may name an `anomaly` kind (anomaly sites only), and `eventCandidates` draws only the heart's own kind. `study` is now an applied effect.
- **Glass Moth** relic: `showAnomalies` (every field shows) and `wakePerLeg` (its catch: +1 Wake per travel leg, `travelEvents.js`).
- **Drawing** (`render/anomalyArt.js`, both views and the Map dialog): known ground as tinted pools with a mark of the rule; a field not yet understood as a shimmer of rings and sparkles round its heart, once the heart is seen or sighted. Hearts are a spiral glyph (`poiArt.js`).
- **Saves:** format 16 adds `progress.studied`, `progress.probed` (`anomalyKnowledgeProblem`) and `expedition.mireCarry`.

### Leads, lore and remains (W12)
- **Data:** `src/data/lore.js` (10 fragments, numbered; `theHeart` is `setPiece` and can't be named by an event yet), `src/data/leads.js` (4 leads with a `clue`, `tier` and `event`, and `LEAD`: radius 3, distance 6–16, reveal 1). Events: `data/events/lore.js` (5 unique site events, weight 3) and `data/events/lead.js` (the lead sites' scenes, `sites: ['lead']`). `EVENT_SITES` gains `lead`, which no place on the map is, so those events are never drawn; the validator now checks `lead` and `lore` ids against the data.
- **State** (`systems/leads.js`, all in `game.progress`, kept through death): `lore` (ids, in order), `leads` (`{ id, at, centre, radius, found, revealed, done }`), `remains` (`{ at, items, equipped, relics, expedition }` or null).
- **Effects** (`systems/sites.js`): `lore` records a fragment (`loreFound`); `lead` places the lead's site by seed (`placeLead`: dry, open ground reachable from the sanctuary, clear of places, nodes, fields, the ward and other sites; in the lead's tier within the distance band, else in its tier anywhere, else anywhere in the band) and marks the circle round a centre within radius − 1 of it (`leadFound`). A lead or fragment already held gives nothing. Lore ids count as `knowledge` in `eventContextOf`.
- **Revealing and searching:** `createLeadReaction` (last in `createCombatReactions`) reveals sites within 1 hex after any turn and interrupts a walk (`leadRevealed`). The `searchLead` action (`{ at }`, a turn, the site's Wake) marks the lead done and opens its event with `game.scene.lead` set (`openLeadScene`); `sceneProblem` checks a saved lead scene against a done lead in reach.
- **Remains:** `finishExpedition` calls `leaveRemains` on a defeat before clearing the pack and relics; nothing to leave, or a fall in the ward, clears them. The `recoverRemains` action (`{ at }`, a turn, no Wake, from beside them, on a later expedition) adds the items back, puts worn things on if their slot is free and gains the relics (`remainsRecovered`).
- **UI:** context options `searchLead` and `recoverRemains` (`ui/contextActions.js`); words in `ui/leadText.js` (readout, outcome lines, journal entries for `loreFound`, `leadFound`, `remainsRecovered`, and `openLeadLines` for the sanctuary's Open leads list); `render/leadArt.js` draws the circles, revealed sites and the remains on both views and the Map dialog (which fits the circles in). The defeat report says the pack was left where you fell.
- **Saves:** format 17 adds `progress.lore`, `progress.leads`, `progress.remains` (`leadsProblem`) and lead scenes.

### Music
- `src/audio/score.js` (pure): `moodOf({ status, band, battle, ward })` → `{ id: 'sanctuary' | 'wild' | 'battle', intensity }`; `scaleOf`, `tempoOf`; `barPlan(mood, bar, seed)` gives a bar's chord, bass, melody (4-bar phrases from a seeded motif: state, repeat, vary, answer on a chord tone), pulse and hats. Key of D.
- `src/audio/music.js` (Web Audio): `createMusic({ storage, prefersReducedMotion, seed, onChange, context })`. Pads are detuned saws through a lowpass that opens with intensity; melody bells and the pad go to a generated-impulse convolver; a lookahead scheduler (60 ms tick, 0.4 s ahead) queues whole bars. `unlock()` on the first click, released touch or key (main.js), `toggle()` (localStorage `everwake-music`), `setMood()` (from main.js `refresh`), and `renderUntil(t)` to render into an OfflineAudioContext (previews; no real time).
- Music is not part of the game state and is not saved.

## Testing
- Unit tests for hex geometry, coordinate conversions, distance, neighbors, deterministic generation, and pathfinding.
- Integration/manual checks for movement, action turn costs, fog updates, encounter interruption, death return, and persistence across reload.
- Avoid brittle tests tied to exact visual pixels unless rendering tests are available.
- **What to test while the game is early** (decided 2026-11-28): rules get unit tests (the Wake, battles, events, rewards, pathfinding, generation); text gets a few checks per module (`tests/text.test.js`), not every sentence; saves get round trips and the refusals that stop a crash, not compatibility or corruption fuzzing.
- Browser checks live in `tools/browser/` (Node 22+, Chrome). `check-world.mjs` (`npm run check:browser`, `VIEWPORT=<fragment>` for one viewport, `EVERWAKE_VIEW=flat` for the flat view; the tilted view by default) is a smoke check on four viewports: the page loads clean and the HUD fits; a step, Wait and a route walked take turns; a reload resumes; a ruins scene opens, holds against Escape and is answered; a battle under way opens and a basic action takes a turn; the Pack, Map and Journal open and close; Return opens the sanctuary screen and Set out starts the next expedition. It checks that things happen, not exact text, and prepares situations (beside ruins, in a battle) as Node games saved into the page. `check-events.mjs` (`npm run check:events`) drives the event panel. `perf.mjs` (`npm run perf`) measures drag frame times. Pitfalls are listed at the top of `tools/browser/cdp.mjs`: no `--disable-gpu`, keep taps away from buttons, and DPR-halved wheel deltas.

## Standing decisions
Settled during the gameplay tasks (G01–G15) and still in force. Code comments cite them by number ("standing decision 11"); the numbers are kept from the original list, so gaps are decisions that no longer apply.

3. **Fleeing a battle** is free from the arena edge. Enemies you flee from switch to `returning`, so the battle doesn't start again on your next step.
7. **The battle deck** is built from the gear worn. The pouch's charged cards are shuffled in on top (decision 15).
8. **Turns stay** as the internal step. Every action, including each battle turn, is one turn through the pipeline (`src/core/game.js`), so enemy reactions, logging, the tally and autosave stay in step. Taking a scene's option or a pick costs no turn.
11. **The arena** is a radius-3 hex area (up to 37 hexes) around where the battle started.
12. **Everything in the game object is saved**, including a battle or scene under way. A reload resumes it exactly.
13. **Phone support:** desktop and portrait phone (390×844) are full targets. Landscape phone (844×390) only has to not break: nothing blocks play and every control can be reached. Compact landscape layouts are Task 14's.
15. **Gear cards never run out**, and the basic actions (Strike, Step, Use, Flee) are always there, so a fight never soft-locks for want of a card.
16. **Charges belong to the card for the whole expedition.** Every play spends one. A card with charges left can come round again in the same fight. At 0 it leaves the battle and the pouch. Nothing refills charges in the field.
17. **Endings:** a defeat loses the pouch with the pack; a return keeps it, charges and all. A new game starts with an empty pouch.
18. **Pouch capacity counts cards, not charges.** It starts at 2, and Bandolier adds to it.
19. **Blueprints are permanent** (`game.progress`, kept through defeat). Two are known from the start. Crafting happens only on the sanctuary screen between expeditions, from materials in the pack.
20. **A full pouch leaves a found card behind**, and the readout says so. Make room by dropping a card in the Pack dialog.
21. **Distance tiers are derived, never stored:** from the hex distance to the sanctuary (tiers start at 15 and 29). Enemies scale by their home hex's tier at run time.
29. **A cramped arena never throws:** with no free open hex left, a fighter keeps their own hex if it is walkable on the map, else takes the nearest free walkable one.

## Decisions log
- 2026-11-29 (W12): A lead's site is not a place on the map (`world.poiAt`) but a hex in the progress, so placing one never changes the world's layout or the save's world versions, and it can be put anywhere open after generation. Its scene uses the same scene machinery with `lead` instead of a site, and searching marks the lead done at once, as opening a site spends it. Remains hold the pack and relics as data rather than as a site, and only the latest defeat's are kept, as the design says. A lead that finds no ground is not given rather than kept unplaced. Revealing a lead site stops a walk, so an auto-walk can't pass it by. The relic that reveals sites at once waits for W13.
- 2026-11-28 (clean-up after W06): The game is early and changes fast, so compatibility and exhaustive checks cost more than they save. Only the current save version loads; save checks guard against crashes only; the browser check became a smoke test of the flows (about 280 lines, down from about 2,500 that mirrored every readout); text tests keep a few checks per module; superseded notes were removed from this file. Rules keep their unit tests. Revisit when real players have saves worth keeping.
- 2026-11-28 (W06): The Wake is charged inside each action's `apply` (worked out before the step, paid after) rather than by the pipeline, so nothing has to be refused for it and the events read in order. A site's +3 is paid on opening it, as stamina's Interact cost was, so leaving a scene still costs the look; options say when they cost more. An expedition under way in an older save is ended as a return instead of converted, as the design's save note says, and its battle is dropped because its enemies' strength came from threat. The Wake's relics wait for the Hound (W10) so that a relic changing maximum health is settled once. The extra spawn after a site counts the site's own Wake, so the site that takes you into Restless already brings one.
- 2026-11-28 (W03): Opening a scene spends the site at once rather than on its last choice: a scene can't be left without answering it, so the two are the same, and the site's state needs no in-between. Choices are pipeline actions (cost 0) so they are validated, logged and saved like everything else, and a scene survives a reload. A battle effect keeps a pointer into the event data for what comes after it, not a copy, so the save stays small and checkable. Ruins searched in an older save keep their finds instead of being converted mid-way. Rewards stay single find rolls until W04, and Wake costs are left out until W06 rather than standing in with stamina.
- 2026-11-28 (W02): The event panel takes callbacks and never reads the game, like the camp and battle panels, so W03 decides how a choice touches the game. Greyed options stay focusable (aria-disabled) because what an option needs is the point of showing it. Escape never closes an unanswered scene, since a dismissed event would leave a site neither resolved nor unvisited. Until W03, the panel is reached only by a debug preview with its own sample events, kept out of `EVENTS`.
- 2026-11-28 (W01): Events are data with a pure engine that returns effects rather than applying them, like the battle rules (G07), so the engine is tested without a game and W03 decides how each effect touches the game. The engine reads a plain context, not the game object, so the simulation can drive it. Design rules that keep scenes fair (an option with no requirements, risk text on gambles, no taking what isn't guaranteed) are checks at load, not conventions. When every fitting event has been met in an expedition, repeats are allowed rather than leaving a site empty.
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
- 2026-11-27 (Task 13): One autosaved world in localStorage (the save is a few KB, so IndexedDB is unnecessary). The world is regenerated from its seed, and the save pins the generator versions and sanctuary so it is never applied to a different baseline. Every part of the game object is saved, including an expedition under way, so a reload resumes mid-expedition rather than sending the player home. Visibility is restored without observing, so loading changes nothing. A save that fails validation is never overwritten or deleted: autosave is held behind a recovery screen until the player chooses, and replacing it keeps a backup copy. Replacing a world (new seed or import) always needs a separate confirmation that names what is lost. A link's seed no longer overrides a saved world; it is offered as a new world instead.
- 2026-11-28 (G11): Each pouch card is its own instance in the battle, kept by index beside the gear card ids in the same piles, so the draw, shuffle and discard rules are untouched and `hand()` keeps its shape. The pouch is written back once, when the battle ends (whatever the outcome), not after every turn. A saved battle is checked against the unchanged pouch instead (same cards in order, no more charges). Smoke Bomb flees at once when played, since playing it is the turn's one action. Pierce ignores defense and block but not cover, and splash is flat damage. Dropping a card is a cost-0 pipeline action, so it is logged and saved without being a turn. The debug pouch takes the first `capacity` debug cards rather than overfilling the pouch, so its saves stay valid.
- 2026-11-27 (Task 12): An expedition ends by an explicit one-turn Return on sanctuary ground, or by defeat. Both go through the pipeline, which keeps the tally from turn events, so the report cannot disagree with what happened. Returning keeps the whole pack for the next expedition (topped up with the kit's basics). Defeat loses everything carried and worn, and the next expedition starts with the basic kit. That is the risk/return trade-off: insight is earned the same either way, from discovery more than kills. All four upgrades are implemented. Their effects are derived from the levels owned, and they apply from the next expedition. Pathfinder is interpreted as stealth (enemies notice you from closer), because movement already costs one turn per hex and terrain cost only shapes routes. Between expeditions living enemies go home healed; the fallen stay fallen, so the world changes, but loot cannot be farmed. The sanctuary is a modal screen between expeditions rather than a separate scene, and world time carries on.
- 2026-11-27 (Task 11): Items are data, and one inventory object holds everything carried and worn, so gathering, finds, loot and the UI cannot drift apart. A worn item is held in its slot, not counted among the carried items, so the counts mean "spare". Using, equipping and unequipping are ordinary one-turn actions in the pipeline (enemies react), and every check is side-effect free, so a refusal costs nothing. Stats are derived (base plus gear), and the starting kit reproduces the Task 10 tuning. Enemy loot is seeded per enemy home, like chest contents. Carry capacity is deferred rather than shown as a number that does nothing.
- 2026-11-27 (Task 10): Combat happens on the hex map inside the normal turn pipeline, with no separate combat mode or screen. Blows are deterministic (attack − defense, at least 1, adjusted by cover, Defend and charges) so a fight can be read and planned, and the Attack button shows the damage in advance. Walking away from an adjacent enemy gives it a parting strike; that is what makes Flee (a clean break that also costs the enemy its turn) worth having, since stepping away was otherwise always free. Defeat is handled minimally but for real: the player wakes at the sanctuary healed and hunters lose the trail; what a defeat costs (loot, report) is left to Task 12. Herbs and food heal, so the existing resources serve as consumables until Task 11. Boar defense went 2→1 and skeleton 3→2 so fights with base stats take 3–5 blows.
- 2026-11-27 (Task 05): Fog uses three per-hex states with a plain hex-distance sight radius of 4. Only known/unknown is persisted; visibility is derived from position. Route planning and tap feedback use only mapped hexes, so fog cannot be seen through via previews or error messages. Unknown hexes are not drawn at all. The map view is a dialog that reuses the main renderer, not an always-on minimap, to keep the phone screen clear.
- 2026-11-27 (Task 01): Pointy-top hex orientation. All geometry lives in `src/world/hex.js`, and the screen transform lives in `src/render/gridView.js`. Hit-testing works in CSS pixels, so device pixel ratio never affects which hex is picked.
