# Everwake

A turn-based, hex-grid exploration roguelite for the browser. You set out from a sanctuary into a persistent, seeded world, map it, take risks, and return (or die) wiser.

**Status:** a playable prototype. The core loop, the exploration rework and the combat depth work are built; tuning waits on playtests (see [docs/ROADMAP.md](docs/ROADMAP.md)).

**How it plays**
- **Before setting out**, choose your wanderer: a cloak, a lantern and a background with a small gift.
- **Explore** by tapping hexes: a neighbour to step, a farther hex to preview a route, then again to walk it. Sites on the skyline show a hint of what they hold.
- **Listen for Wildsongs** on the way into the Mid Wilds and the Deep Frontier. Open **Songs** (or press **S** on the map), choose a call and follow it. Step into the clearing and **Listen**. Each of the six countries beyond the Greenwood teaches a different power. A second clearing in the same country changes the challenge and strengthens the song.
- **At a site**, a short scene offers a few options with different costs and risks, and often a pick of one reward from three. Later expeditions meet scenes the first ones never did.
- **The Wake** is the expedition's clock. Travel, sites and fights stir the land, and past Breaking even walking costs health. A song can buy you a few more steps.
- **Fights** are card battles: 3 energy, a hand of 5, enemies that show what they will do next. Beating a site's guard lets you master a technique for good.
- **The Drowned Reach** lies beyond the Stair-warden. Descend to the overlook and choose **Back to the pass** or **Return to the sanctuary**. On later expeditions, track the stair in **Map → Journey**. The harbour is still in local playtesting.
- **Return or fall.** Return and you keep your pack; fall and you lose it. Either way the report shows your heaviest blow, your toughest foe and any new bests. You keep the map and what you have learned, spend insight, craft, research, and set out again.

The game saves after every turn. The Menu shows the world seed, makes a new world, and exports or imports a save.

## Tech

- Plain HTML, CSS, and JavaScript (ES modules) with Canvas 2D, and WebGL (three.js, vendored in `src/vendor/`) for the main map's terrain.
- No framework, no runtime dependencies, and no build step to work on it. (Only the deployed site is built: its code and stylesheets are joined into one file each.)
- Static files only, so it can be hosted on GitHub Pages.

## Run locally

ES modules don't load from `file://` URLs, so serve the folder over HTTP.

**With Node.js 20.6+ (no install step):**

```sh
npm start            # serves on http://localhost:8080/
node tools/serve.mjs 3000   # or choose a port
# http://localhost:8080/tools/ lists every dev page and mockup under tools/
```

**[The Drowned Reach campaign](docs/expansion1/PLAYTEST.md)** is playable locally. Run `npm run preview:reach` and open the printed link on this computer. At Lantern Isle choose **Shipyard** to compare two free ships or **Set sail** to take the Skiff straight out. Plot a course to Gull Rock, play your first Four Bells battle, claim a prize and go ashore with your expedition deck.

The [full campaign and four shorter playtests](docs/expansion1/ROADMAP.md#which-build-has-what) are available on `main`. Try **Shipyard → Cast off & plot → Sail & hail** to meet the ferryman on the crossing.

Use `npm run preview:combat` to [face the Ash Corsair at Salt Steps](docs/expansion1/PLAYTEST.md#try-the-corsair-at-salt-steps). Play **Take shelter → Rally → Steel bolt → Harpoon** and choose **Resolve turn**. The crew sails the ship while you block the first attack and interrupt Chain volley. You can keep sailing after the fight.

Use `npm run preview:ships` to [try two builds of the same boat](docs/expansion1/PLAYTEST.md#try-two-builds-at-the-sunken-crown). Open **Ship roles → Silent Hunter → Free sea trial**. Pin the result and try **Powder Runner** against the same brig. **Save deck** buys the role.

Use `npm run preview:ocean` to [sail through Widow’s Knot](docs/expansion1/PLAYTEST.md#try-the-living-ocean-at-widows-knot). Choose **Waterline → Watch** to see the whirlpool. Compare **Bypass** with **Run quiet**, or choose **Save Little Tern** to intercept the Reefstalker.

Run `npm run preview:islands` to [look for the unlit lantern at Lowtide](docs/expansion1/PLAYTEST.md#the-broken-span). Try **Waterline → Coast**, then **Go ashore → Island**. The six seas each have a ruin, a dungeon and a choice of rewards for the ship or the landing party. The full voyage includes these islands from the start.

**Before closing the tab, choose Export campaign** at a dock or in the ship’s **Log**. Refresh resumes in the same tab. Use **Menu → Import save** in a fresh preview to continue later. Ctrl+C stops the server. Each launch prints a new loopback link. The regular save stays separate. GitHub Pages and `npm start` keep the harbour closed.

**Private phone testing.** `npm run build:playtest` prepares a [separate phone build](docs/expansion1/PLAYTEST.md#start-here) in `_playtest/` with its own persistent save. The Pages workflow also publishes it at an [unlisted link](docs/expansion1/PLAYTEST.md#start-here) when the `REACH_PLAYTEST_PATH` secret is set. The three [harbour studies](tools/harbour/README.md) run separately from the campaign.

**Short skiff trial.** On Lantern Isle choose **Shipyard → Log → Skiff trial → Oak ribs → Gull Rock → Run downwind → Slip past**. This [standalone encounter](docs/expansion1/DROWNED_REACH.md#skiff-playtest) uses its own score and replay. The [Shattered Coast chart](http://localhost:8080/tools/coast.html) served by `npm start` still shows the original seven islands.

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
npm run check:browser        # smoke check on six desktop, phone and foldable viewports
node tools/browser/check-world.mjs shots
npm ci --ignore-scripts && npm run build && npm run check:site   # the site as it is deployed, built in _site/ and opened
npm run check:playtest       # private phone build on loopback, including save separation
npm run check:loading        # files that fail with a 503 while the game loads
npm run check:events         # the event panel and a ruins scene
npm run check:descent        # finish the Warden fight, cross to the harbour, reload and return
npm run check:preview        # verify the public lock and the tab-only playtest
npm run check:voyage         # standalone skiff trial
npm run check:sailing        # steer, pause and resume on the overworld in WebGL, tilt and flat views
npm run check:ocean          # compare routes, escape lightning, repair and intercept a roaming hunter
node tools/browser/check-crew-campaign.mjs --first-voyage  # Four Bells, Gull Rock and the first hull upgrade
node tools/browser/check-crew-campaign.mjs --tactics       # Salt Steps, boarding, a charged hit and recovery
node tools/sim/seaTrials.mjs 12 --bells                   # compare Four Bells builds
npm run check:fleet          # older station battles, landing and return to port
node tools/sim/fleet.mjs everwake all oaths --overworld --samples  # station saves in shots/crew
npm run check:fleet-late     # import those saves and play through the finale
npm run sim:naval -- 100     # compare three combat policies over 100 seeds per enemy
npm run check:coast          # inspect the atlas and walk to the lighthouse on desktop, phone and the flat map
npm run check:wildsongs -- --journey          # follow a call through fog, play all six wonders and sing
npm run check:wildsongs -- --second --reload  # the six harder versions, saving and reopening each
npm run perf                 # start-up, mouse and touch drag costs at three zooms, a walked route
npm run perf -- --profile    # functions that take the most time
npm run perf -- --stress     # sustained pans outdoors, in a cave and in a ruin with 4x CPU slowdown
node tools/browser/fidelity.mjs capture shots/timing wood,shore,far,cavefight,ruinfight --time
npm run perf:cairn           # idle and moving Cairn, High desktop
npm run perf:cairn -- --mobile  # Balanced phone viewport on the same GPU
npm run tour -- shots        # a bot plays a few expeditions; every kind of screen it met is saved as a picture
npm run sounds               # how loud each sound effect is (rendered off line, nothing is played)
node tools/browser/battle-shot.mjs out.png skeleton,wolf   # a screenshot of a fight
node tools/browser/model-sheet.mjs out.png player,hound    # chosen 3D models (all of them: tools/browser/models.html)
```

Turn on **Menu → Settings → Show map FPS** to see the map's renderer, graphics tier, submitted frames per second and 95th percentile frame interval. The browser remembers the switch. Opening the game with `?debug=fps` also enables the meter for that page. Compare the same area while dragging or walking. Idle animations intentionally run more slowly.

Set `VIEWPORT=phone-390` (any viewport-name fragment) to run a check on one viewport. Each script starts its own dev server (port 8137) and a throwaway headless Chrome, then closes only those.

**Simulations** (Node only; bots play the game to measure balance):

```sh
npm run sim                  # whole expeditions
npm run sim:coast -- 1000    # check each island and its water approach over 1,000 seeds
npm run sim:wildsongs        # walk from home to learn and strengthen every song on the everwake seed
npm run sim:battles          # the battle lab
npm run sim:cards            # what each card is worth in a fight
npm run fuzz                 # every save made in play loads (about 5 minutes)
```

For a hands-on Wildsongs playtest, run `npm run sim:wildsongs -- shots/wildsongs` with a fresh output folder. The simulation exports a save at the first call, one before each Listen and one at home. If a fight interrupts Listen, a file marked `after-fight` picks up on the other side. **Open the game in a private browser window** and choose **Import save** there. An import replaces the save in that window. Start with `00-first-call.json` to follow a bearing or `04-ashlands-1.json` to try the first deep encounter.

## Deploy to GitHub Pages

Every asset path is relative, so the game works under a project subpath such as `https://<user>.github.io/everwake/`. The [Pages workflow](.github/workflows/pages.yml) publishes only the runtime files (`index.html`, `favicon.svg`, `.nojekyll`, `assets/`, `css/`, `src/`), leaving `tools/`, `tests/`, and `docs/` off the live site.

1. Push the repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Push to `main` (or trigger **Deploy to GitHub Pages** manually from the **Actions** tab) and open the URL shown on the Pages settings screen.

## Project layout

```
index.html            App entry point
css/                  tokens.css (colours, sizes), main.css (layout, dialogs), then a sheet for each screen, in index.html's order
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
tools/build-site.mjs  Joins the code and stylesheets for the deployed site (esbuild, the one dev dependency)
tools/serve.mjs       Zero-dependency local dev server
tools/browser/        Headless-Chrome checks, screenshots and the frame-time benchmark (CDP)
tools/sim/            Simulation bots for balance
docs/                 Design, roadmap, technical notes, changelog
```

## Error reporting

Uncaught errors, unhandled promise rejections, and startup and render failures appear in an on-screen panel, which helps on mobile where there's no console. The errors are still logged to the browser console. **Dismiss** clears the panel.

A file the host fails to send while the game loads (GitHub Pages answers 503 now and then) is asked for again. Art and stylesheets are fetched again in place. For code, the page reloads itself up to twice, then offers **Try again**.

## Documentation

- [Game design](docs/GAME_DESIGN.md), and the detailed designs it points to: [the exploration rework](docs/EXPLORATION_REWORK.md) and [the lands and the centre](docs/THE_CENTRE.md) (a draft)
- [Progression and the seven countries](docs/PROGRESSION_IDEAS.md): research, measurements and compiled ideas (nothing built)
- [Project roadmap](docs/ROADMAP.md)
- [Drowned Reach checklist](docs/expansion1/ROADMAP.md) and [private playtest guide](docs/expansion1/PLAYTEST.md)
- [Technical notes](docs/TECHNICAL.md)
- [AI development rules](docs/AI_RULES.md)
- [Changelog](docs/CHANGELOG.md), with entries from before December 2026 in [the archive](docs/CHANGELOG_ARCHIVE.md)
