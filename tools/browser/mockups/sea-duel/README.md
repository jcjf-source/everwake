# Sailing duels in the Drowned Reach

The Storm Brig meets the Red Corsair under the eclipse. The ships and the corsair’s first course are the same in all three mockups. Compare how it feels to get your guns on target and still slip past the return fire.

[![Free Helm at the waterline and three orders plotted on the same sea](comparison.webp)](comparison.webp)

## Take the helm

With `npm start` running, open [the duel page](http://localhost:8080/tools/browser/mockups/sea-duel/). For an offline copy, run `node tools/browser/mockups/sea-duel/standalone.mjs` and open `shots/Drowned-Reach-Duels.html` in a modern browser. Add `--serve` to print a private loopback link for that one file.

You can switch between designs at any time. Each keeps its own duel until you reset it or reload the page. These single-encounter mockups use the campaign’s ship models, waves, storm and pillars. Turn on the speaker beside **Guide** to hear the surf, rigging and ordnance. Crew stations, refits, saves and campaign battles stay in the [campaign playtest](../../../../docs/expansion1/PLAYTEST.md).

## Try three opening turns

| Design | At the helm | At the guns | What to watch |
| --- | --- | --- | --- |
| [I · Rings](http://localhost:8080/tools/browser/mockups/sea-duel/#rings) | Choose **1 · Inner**. | **Harpoon**, 60%. | You gain angle on the short inside course. The bow lines up from 49% to 72%. Deal 8, take 0 and shed 9 Wake. |
| [II · Free helm](http://localhost:8080/tools/browser/mockups/sea-duel/#helm) | Leave **Half** sail set. Drag the gold wheel to **91° port** or use the rudder. | **Broadside**, 50%. | The starting 62° turn trades 9 for 9. A tighter turn still deals 9 and clears the volley. The next turn starts on your new heading. |
| [III · Tide gates](http://localhost:8080/tools/browser/mockups/sea-duel/#gates) | Keep **2 · Crest**. | Move **Fire at** from 45% to 50%. | At 46% you pass the beacons. Firing after the crossing raises damage from 9 to 13. Try Foam to quiet the wake or Shelter to absorb damage. |

Gold is your course. The corsair commits to the dashed red course before you steer. The two hull outlines show where you will both be at the selected firing instant. **Line up** finds the nearest valid shot. The striped water gets hit at the end of the turn. You can cross it earlier.

Watch the first pass in **High view**. Switch to **Waterline** and **Replay** to see the same exchange between the waves. Use **Undo** to change the actual orders. The **Guide** explains range, stern hits, bracing and Wake. At 100 Wake the sea itself strikes.

**V** changes cameras. **?** opens the guide. **Esc** closes the guide or skips playback. Reduced motion resolves the turn immediately, with **Replay** available on request. Browsers without WebGL 2 get the same controls and shot tests on an overhead chart.

## What to compare

- Can you predict the other ship’s bearing before touching the firing slider?
- Does a tight turn feel worth sacrificing a later broadside? Try a second pass at full sail.
- After sailing through a gate, does the next heading change what you would do with the guns?

<details>
<summary>Free helm challenge · Take the corsair without losing hull</summary>

Start a fresh duel. Keep turning to port and watch how a late harpoon leaves the corsair’s stern exposed to the next broadside.

| Turn | Rudder | Sail | Order | Fire at | Damage |
| --- | --- | --- | --- | --- | --- |
| 1 | 91° port | Half | Broadside | 50% | 9 |
| 2 | 117° port | Full | Harpoon | 85% | 10 |
| 3 | 90° port | Full | Broadside | 70% | 16 |
| 4 | 117° port | Half | Harpoon | 50% | 8 |

On turn three the guns catch the stern at close range. Try moving the shot from 70% to 67%. A few metres change that hit into a miss.

</details>

## Checks

Run `node --test tests/seaDuel.test.js` for course geometry, shared timing, collision avoidance and damage. Run `node tools/browser/check-sea-duel.mjs` for a browser playthrough. After generating the offline file, add `--offline` to the browser check to repeat it with the network disabled.
