# Lantern Isle

These three playable mockups test whether the harbour can work like the Cairn. They are separate from the campaign. They leave the public expansion lock and the player's save alone.

| Layout | What to look for |
| --- | --- |
| **I · Lantern Steps** | The light, the fire and the skiff form a line. The central stair makes the walk from the overlook to the quay easy to follow. |
| **II · Chainbridge** | A strip of moving water separates the working side from the cottages. The crossing echoes the chains between the pillars. |
| **III · The Last Keel** | A stranded ship shelters the whole harbour. Compare its ribs to the tiny boat at the pier. |

## Try the study

Open **Everwake-Harbours.html** in a recent browser. You can also run `node tools/harbour/export.mjs --serve` from the repo and open the local address it prints. The local server shares only the review file. Stop it with Ctrl+C. Append `#compare` to the address to open all three side by side.

1. Use **Compare** and **Show ruins** to compare the same moment on each island. Pick one to turn it in 3D.
2. Choose **My harbour** for a partly restored island. Visit **Hearth** and ask Nell why she keeps her lantern.
3. Pick the shipyard or chart room. Preview the repair, spend supplies and look at the new building. Switch layouts to compare it in place.
4. Choose **Set sail** and try a short crossing. Check the return report and spend the cargo on the other repair.
5. Choose **Ruins** and **Start from ruins** for the first landing. The circular arrow at the top right of the harbour panel resets the sample. Switching the view between ruins and restored alone never spends supplies.

Use the mouse or touch to turn the model. Scroll over it or pinch to zoom. Tap any place or use the lower row of medallions. **H** hides the controls. **P** pauses motion. **C** compares layouts. **1**, **2**, **3** switch between them. The arrow keys turn the model, **+** and **−** zoom, and **Escape** returns to the overview. Reduced motion is honoured at startup.

## Scope

The material prices, salvage, dialogue and benefits are examples for comparing the experience. The two voyages go straight to a report. They don't run the sea, combat or campaign systems. This page has no persistence. Reload to start again. WebGL 2 gives the interactive models. Where WebGL is missing, the pre-rendered first, middle and final states are available with the text controls.

The miniatures use the Cairn sculpting and lighting tools, the seated Wanderer, the game's Lantern Skiff and the Reach's wave and foam fields. The three views use the same five restorations. Only the cottages add another person at the fire. The lights on the keepers’ rack stay dark.

`views/game-*.webp` show the island in the game: a new captain's (`new`), the whole of it restored (`lit`, and `phone` on a phone) and a building's page (`yard`).

## Rebuild and check

The packed models and comparison plates are included. Only run the modeller when changing geometry or the layout.

```sh
node tools/harbour/build.mjs
node tools/harbour/capture.mjs
node tools/harbour/export.mjs
node --test tools/harbour/harbour.test.mjs
node tools/harbour/check.mjs
node tools/harbour/check.mjs --standalone
```

The capture and browser checks use the project's local Chrome harness. The exporter needs only Node. It writes `shots/Everwake-Harbours.html`, including the Three.js and font licences. The capture tool writes the stills in `views` and a before and after sheet in `shots/harbour/Lantern-Isle.png`.

## The island in the game

Lantern Steps is the layout the game shows at Lantern Isle's dock. Its places, cameras and rocks are in `src/render/isle/plan.js`, which the study reads too. Its files are in `assets/harbour`.

```sh
node tools/harbour/build.mjs --game    # isle.glb.gz: Node only, about 16 seconds
node tools/harbour/horizon.mjs         # horizon.webp, from horizon.png, in Chrome
node tools/harbour/states.mjs          # shots/harbour/states.png: every state at phone size
node tools/harbour/states.mjs shots/harbour/wide.png --wide
node --test tests/isleModel.test.js
```

The game's model differs from the study's in four ways. Each building has a third state, `mended`, for its first repair in `src/data/harbour.js`: it stands, with one lantern burning and the rest dark. `lamp:beacon` holds what the great lamp adds to the finished lighthouse. The keepers' lanterns stand on the stair as a mesh of their own, so they can light. Nell is left out, because nobody lives there.

The sculpting functions take a `level` of 0, 1 or 2 and a `game` flag. The study never asks for level 1 or sets the flag, so its models come out the same, byte for byte.

## Art

The built-in imagegen tool made [the painted background](horizon.png), saved as `tools/harbour/horizon.png`. It supplies the distant sea, eclipse and three pillars. The island, occupants, craft, fire, waves and beam are generated or rendered in code. The prompt used for the background follows.

```text
Use case: stylized-concept. Produce a single 16:9 horizontal painted environment backdrop for the original game Everwake, The Drowned Reach. An immense blood-coloured ocean beneath a solar eclipse, seen looking slightly down from a high sea cliff, no foreground objects. An evocative, restrained hand-painted fantasy RPG matte painting in the tradition of gouache seascapes. Dark, stormy, cathedral-scale, brush marks on wet clouds and rough sea, a memorable contrast between smouldering copper light on the left and desaturated petrol blue and indigo mist to the right. A single black sun ringed by a thin blazing, windswept copper corona in the upper left about one sixth across and one fifth down the canvas. A narrow jagged streak of warm light shivers on the waves below it. Group exactly THREE colossal slanting monoliths of faceted near-black stone in the far distance beyond the sea haze. Their tops in the upper quarter, between 29% and 61% across the image. Immensely thick sagging iron chains link their shoulders in two catenaries and descend into the sea. Each has one tiny amber incision. Moody silhouettes looming through luminous sea fog, distinct against the break in thunderheads. A far distant mountainous shore at extreme left and far right, streaks of rain at sea. The sea horizon sits about one third of the way down from the top. The lower two thirds is entirely open dark water, softly detailed restless waves, red wine in the sun's reflection grading to deep ink-blue black at the very bottom. Keep it uncluttered for a 3D foreground model to be placed on top later. No land in foreground, no buildings, no lighthouse, no island, no boats or people, no writing or labels, no interface, no border. Full bleed.
```
