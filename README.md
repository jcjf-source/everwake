# Everwake

A turn-based, hex-grid exploration roguelite for the browser. You set out from a sanctuary into a persistent, seeded world, map it, take risks, and return (or die) wiser.

**Status:** a playable prototype. The core loop, the exploration rework and the combat depth work are built; tuning waits on playtests (see [docs/ROADMAP.md](docs/ROADMAP.md)).

**How it plays**
- **Before setting out**, choose your wanderer: a cloak, a lantern and a background with a small gift.
- **Explore** by tapping hexes: a neighbour to step, a farther hex to preview a route, then again to walk it. Sites on the skyline show a hint of what they hold.
- **At a site**, a short scene offers a few options with different costs and risks, and often a pick of one reward from three. Later expeditions meet scenes the first ones never did.
- **The Wake** is the expedition's clock. It rises with every step, site and fight, makes the wilds more dangerous, and past Breaking every step costs health, so you have to head home.
- **Fights** are card battles: 3 energy, a hand of 5, enemies that show what they will do next. Beating a site's guard lets you master a technique for good.
- **Return or fall.** Return and you keep your pack; fall and you lose it. Either way the report shows your heaviest blow, your toughest foe and any new bests. You keep the map and what you have learned, spend insight, craft, research, and set out again.

The game saves after every turn. The Menu shows the world seed, makes a new world, and exports or imports a save.

## Tech

- Plain HTML, CSS, and JavaScript (ES modules) with Canvas 2D, and WebGL (three.js, vendored in `src/vendor/`) for the main map's terrain.
- No framework, no build step, no runtime dependencies.
- Static files only, so it can be hosted on GitHub Pages.

## Run locally

ES modules don't load from `file://` URLs, so serve the folder over HTTP.

**With Node.js 20.6+ (no install step):**

```sh
npm start            # serves on http://localhost:8080/
node tools/serve.mjs 3000   # or choose a port
# http://localhost:8080/tools/ lists every dev page and mockup under tools/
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
npm run check:browser        # smoke check on four viewports; pass a folder to save screenshots:
node tools/browser/check-world.mjs shots
npm run check:events         # the event panel and a ruins scene
npm run perf                 # frame times: start-up, dragging at three zooms, a walked route; add -- --profile for hot functions
npm run tour -- shots        # a bot plays a few expeditions; every kind of screen it met is saved as a picture
npm run sounds               # how loud each sound effect is (rendered off line, nothing is played)
node tools/browser/battle-shot.mjs out.png skeleton,wolf   # a screenshot of a fight
node tools/browser/gallery.mjs out.png                     # the 3D models
```

Set `VIEWPORT=phone-390` (any viewport-name fragment) to run a check on one viewport. Each script starts its own dev server (port 8137) and a throwaway headless Chrome, then closes only those.

**Simulations** (Node only; bots play the game to measure balance):

```sh
npm run sim                  # whole expeditions
npm run sim:battles          # the battle lab
npm run sim:cards            # what each card is worth in a fight
npm run fuzz                 # every save made in play loads (about 5 minutes)
```

## Deploy to GitHub Pages

Every asset path is relative, so the game works under a project subpath such as `https://<user>.github.io/everwake/`. The [Pages workflow](.github/workflows/pages.yml) publishes only the runtime files (`index.html`, `favicon.svg`, `.nojekyll`, `assets/`, `css/`, `src/`), leaving `tools/`, `tests/`, and `docs/` off the live site.

1. Push the repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Push to `main` (or trigger **Deploy to GitHub Pages** manually from the **Actions** tab) and open the URL shown on the Pages settings screen.

## Project layout

```
index.html            App entry point
css/                  main.css (layout, palette, dialogs), battle.css (the battle scene), motion.css
src/main.js           Bootstrap: installs error reporting, loads modules, wires the game to the page
src/core/             The game state and its one turn pipeline, actions, the clock, seeded randomness
src/entities/         The player
src/data/             Gameplay data: terrain, items, enemies, cards, events, relics, gear, upgrades, research, the wanderer
src/systems/          The rules: movement, the Wake, battles, events and sites, rewards, expeditions, saving, …
src/world/            Hex geometry, pathfinding, terrain generation, placement of sites, nodes and enemies, map memory
src/render/           Drawing: the WebGL map and 3D figures, 2D views, the battle scene, fog, weather
src/ui/               Panels and HUD, and the text for everything shown (one *Text.js module per area)
src/audio/            Music, ambience and sound effects
src/vendor/           three.js (vendored)
tests/                Unit tests (node --test)
tools/serve.mjs       Zero-dependency local dev server
tools/browser/        Headless-Chrome checks, screenshots and the frame-time benchmark (CDP)
tools/sim/            Simulation bots for balance
docs/                 Design, roadmap, technical notes, changelog
```

## Error reporting

Uncaught errors, unhandled promise rejections, and startup and render failures appear in an on-screen panel, which helps on mobile where there's no console. The errors are still logged to the browser console. **Dismiss** clears the panel.

## Documentation

- [Game design](docs/GAME_DESIGN.md), and the detailed designs it points to: [the exploration rework](docs/EXPLORATION_REWORK.md) and [the lands and the centre](docs/THE_CENTRE.md) (a draft)
- [Progression and the seven countries](docs/PROGRESSION_IDEAS.md): research, measurements and compiled ideas (nothing built)
- [Roadmap](docs/ROADMAP.md)
- [Technical notes](docs/TECHNICAL.md)
- [AI development rules](docs/AI_RULES.md)
- [Changelog](docs/CHANGELOG.md), with entries from before December 2026 in [the archive](docs/CHANGELOG_ARCHIVE.md)
