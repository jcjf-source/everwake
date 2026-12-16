# Five ways home

The playable game now uses [The Cairn in 3D](../cairn/README.md) for the WebGL sanctuary. This gallery preserves the five original proposals for comparison.

Open [the Sanctuary studies](index.html) directly in a browser or choose **Everwake — Five Sanctuaries** from the local game's `/tools/` page. Use **Compare** for the gallery, **1–5** or the arrow keys to switch, **F** to hide the preview controls, **Esc** to go back and **Reset** to restore Expedition VI.

Each design starts with the same return from the Greenwood. You broke the first seal, banked 28 insight including 5 from the scribe's desk, and brought back enough to build the herb garden and the stone yard. The stations share one inventory until you reset or reload. This is a browser prototype with sample equipment, backgrounds and first-rank upgrades. It has no connection to the campaign, saves or audio system. **Set out** offers two scripted outcomes to demonstrate the return loop.

## A useful comparison

1. In [The Cairn](index.html#cairn), select the herb garden and build it. The outlined plot becomes a planter. Switch to [Greyhaven](index.html#greyhaven) to see the same project beside the workshop.
2. Choose **Set out** and **Return safely**. In [Field Book](index.html#folio), find the two herbs and five insight your buildings added. Both are included in the totals. On a phone you can also turn to the illustration.
3. In [Watchfire](index.html#watchfire), choose **Set out** and **Fall in the wilds**. Read the Wanderer's reaction, check what survived and look up the next deed in [Star Well](index.html#orrery).
4. After a reset, try spending on an Insight lesson or tempering gear before building. Compare how easily each design lets you see what you can still afford.

## Research and design choices

These are original Everwake scenes. The games below informed how the player spends time at home.

### 01 · Greyhaven

[![Greyhaven](previews/greyhaven.webp)](index.html#greyhaven)

In [Darkest Dungeon's Hamlet](https://darkestdungeon.wiki.gg/wiki/Town), buildings handle different parts of preparation and change appearance as they improve. Greyhaven turns the workshop, forge, lodge, hearth, stone and gate into the menu. The village remembers what you built. The sun is cut into the painted rock, with the label clear of the carving. The design depends on recognisable silhouettes, so the narrow layout moves the names and availability under the painting.

### 02 · Watchfire

[![Watchfire](previews/watchfire.webp)](index.html#watchfire)

[Greg Kasavin's account of Hades](https://www.gameshub.com/news/features/hades-greg-kasavin-breaks-down-supergiants-unique-approach-to-narrative-262459-2193/) describes a story that continues through deaths. Here the first line responds to the last expedition. Firelight, the raven and the returning Wanderer do most of the storytelling. The choices stay available immediately. This design would need a varied pool of short reactions to avoid repetition.

### 03 · The Cairn

[![The Cairn](previews/cairn.webp)](index.html#cairn)

[Loop Hero](https://store.steampowered.com/app/1282730/Loop_Hero/) lets resources recovered on expeditions improve the camp and support later loops. The Cairn puts that exchange in view. Select a building, see the plot, pay the cost and watch the miniature change. Its biggest constraint is screen space as more buildings are added. This is a painted isometric view with positioned props, without a 3D engine or free placement.

### 04 · Field Book

[![Field Book](previews/folio.webp)](index.html#folio)

[Pyre's wagon and its book](https://www.gamedeveloper.com/design/a-detailed-look-into-pyre) make reading an activity within the world. Here a passage from the Wanderer shares a page with actual gains, including the value of prior construction. Cloth tabs open the stations. This is the strongest record of a trip, although frequent equipment changes take more scrolling than in the other layouts.

### 05 · Star Well

[![Star Well](previews/orrery.webp)](index.html#orrery)

[Grim Dawn's Devotion system](https://www.grimdawn.com/guide/character/devotion/) connects upgrades through visible stars and constellations. That progression screen inspired a way to organise the Sanctuary around the next deed. Six stations follow the brass rim, while the central inscription opens the list of milestones. The risk is that a new player could mistake a station for a stone. The phone layout separates the ring and station controls.

## Recommendation

Use **Greyhaven** as the everyday destination. Carry over **The Cairn**'s footprint preview when a project is selected. Borrow a single line from **Watchfire** on a fall or a significant first return. A player should be able to see what they kept, find a use for it and leave again without dismissing a recap.

## Assets and checks

The prototypes load the game's typography, design tokens and bronze Sanctuary button from the existing CSS. The [artwork record](PROMPTS.md) lists the original image prompts and saved files. The desktop mockups and alternate phone layouts are live HTML, CSS and SVG. The small gallery previews are screenshots of those layouts.

Run these from the repository root with Node 22+ and a Chrome installation for the browser steps.

- `node tools/sanctuary/export.mjs` writes a self-contained, offline HTML file to `shots/Everwake-Sanctuaries.html`, including local fonts and their licences.
- `node tools/sanctuary/export.mjs --capture` also refreshes `previews/`, the ten full-size screenshots in `shots/sanctuaries/` and the two review sheets in `shots/`.
- `node tools/sanctuary/check.mjs` exercises all six stations in each design using mouse and emulated touch. Add `--offline` to test the exported copy and `--capture` to keep additional station and dialog screenshots.
- `node --test` runs the existing game tests.

The generated `shots/` folder is local. All inputs needed to recreate it are in the repository.
