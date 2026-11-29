# Everwake

A turn-based, hex-grid exploration roguelite for the browser. You set out from a sanctuary into a persistent, seeded world, map it, take risks, and return (or die) wiser.

**Status:** early prototype, partway through the exploration rework (`docs/EXPLORATION_REWORK.md`). You start at a seeded world's sanctuary. Tap a neighbouring hex to step; tap a farther hex to preview a route, then tap it again to walk it a hex per turn (tap to stop, or another hex to retarget). Places are sighted on the horizon with a hint of what they hold; tap one and you walk towards it until it is in reach. Searching a place opens a short scene with a few options, each with its own cost or risk, and often a pick of one reward from three: a heal, a charged battle card, supplies or a relic with a hidden catch. **The Wake** bar is the expedition's clock: it rises with every step, place, fight and gather, makes the wilds more dangerous as it climbs, and past Breaking every step costs health, so you have to head home. Things also happen on the road. Enemies that reach you start a battle: you against a line of enemies that show what they will do next. Each turn you have 3 energy and a hand of 5 cards; every fight won offers a new technique for your deck, which lasts until the expedition ends. Return on sanctuary ground to keep your pack, or fall and lose it; either way you keep the map and what you've learned, spend insight on upgrades, craft cards and set out again. The game saves after every turn, and the Seed dialog shows the world seed, makes a new world, and exports or imports a save. See [docs/ROADMAP.md](docs/ROADMAP.md) for progress.

## Tech

- Plain HTML, CSS, and JavaScript (ES modules) with Canvas 2D, and WebGL (three.js, vendored in `src/vendor/`) for the main map's terrain.
- No framework, no build step, no runtime dependencies.
- Static files only, so it can be hosted on GitHub Pages.

## Run locally

ES modules don't load from `file://` URLs, so serve the folder over HTTP.

**With Node.js 18+ (no install step):**

```sh
npm start            # serves on http://localhost:8080/
node tools/serve.mjs 3000   # or choose a port
```

**Any other static server works too**, for example:

```sh
python -m http.server 8080
npx serve .
```

Then open the printed URL in your browser.

## Tests

```sh
npm test
```

This runs the unit tests in `tests/` with Node's built-in test runner (`node --test`). There is nothing to install.

**Browser checks** (need Node 22+ and Google Chrome; set `CHROME_PATH` if Chrome is elsewhere):

```sh
npm run check:browser        # end-to-end check in headless Chrome; pass a folder to save screenshots:
node tools/browser/check-world.mjs shots
npm run perf                 # frame times while dragging; add -- --profile for hot functions
```

Set `VIEWPORT=phone-390` (any viewport-name fragment) to run the check on one viewport. Each script starts its own dev server (port 8137) and a throwaway headless Chrome, then closes only those.

## Deploy to GitHub Pages

The site is the repository root as-is. Every asset path is relative, so it works under a project subpath such as `https://<user>.github.io/everwake/`.

1. Push the repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose your branch (e.g. `main`) and the **`/ (root)`** folder, then **Save**.
5. Wait for the Pages build to finish (see the **Actions** tab), then open the URL shown on the Pages settings screen.

A `.nojekyll` file at the root tells Pages to serve files as they are, without Jekyll processing.

## Project layout

```
index.html            App entry point
favicon.svg
css/main.css          Layout, palette, and responsive styles
src/main.js           Bootstrap: installs error reporting, then loads modules
src/core/             Core services (error panel, seeded PRNG, cosmetic hashes)
src/entities/         Player state (position, health, inventory and starting kit)
src/systems/          Movement rules, stepwise travel, gathering, inventory and item actions, points of interest, journal, enemies and their AI, combat, expeditions and progression, the save format and save slot
src/data/             Terrain, resource, point-of-interest and enemy definitions (gameplay properties)
src/world/            Hex geometry, A* pathfinding, seeds, noise, terrain generation, world + sanctuary, resource nodes, POI placement, enemy spawns, world changes, fog of war / map memory
src/render/           Canvas sizing, camera, view transform, terrain, resource node, POI, enemy, player and route drawing
src/ui/               Pointer input, tap intent, HUD (readout, status, inventory, context actions, zoom, Coords), seed and save dialog, start / confirm / recovery dialogs, Map dialog, Journal dialog, Pack dialog
tests/                Unit tests (node --test)
tools/serve.mjs       Zero-dependency local dev server
tools/browser/        Headless-Chrome checks, frame-time benchmark (CDP) and the 3D model gallery
docs/                 Design, roadmap, technical notes, open task files
```

## Error reporting

Uncaught errors, unhandled promise rejections, and startup and render failures appear in an on-screen panel, which helps on mobile where there's no console. The errors are still logged to the browser console. **Dismiss** clears the panel.

## Documentation

- [Game design](docs/GAME_DESIGN.md)
- [Roadmap](docs/ROADMAP.md)
- [Technical notes](docs/TECHNICAL.md)
- [AI development rules](docs/AI_RULES.md)
- [Changelog](docs/CHANGELOG.md)
