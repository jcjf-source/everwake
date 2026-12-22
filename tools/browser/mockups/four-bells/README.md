# Four Bells

A playable Drowned Reach encounter combining the Four Bells course with the paired cards from Hard Over. This uses the Reach ocean, ships and audio. The encounter runs entirely in memory and has no access to the campaign save.

Run `npm start` and open [Four Bells](http://localhost:8080/tools/browser/mockups/four-bells/). For a single offline HTML file, run `node tools/browser/mockups/four-bells/standalone.mjs` and open `shots/Drowned-Reach-Four-Bells.html` in a browser. Add `--serve` for a private loopback link to the generated file.

## Take the first pass

Click **Example** for a plotted opening, then **Sail four bells** to watch it unfold. You can switch between High and Waterline during playback, replay an exchange, or rewind to change orders.

Each card gives you a choice of two actions. Hover a half or hold it under your finger to compare the outcome. A dashed turquoise line shows a proposed change of course. Pick either half for the selected bell or drag it onto a bell on the water. Swap two orders by dragging. Select an assigned half again to return it to your hand. Empty bells coast. Both ships carry their headings into the next pass.

| Starting plan | Rudder | Orders in bell order | Deal | Take | Final Wake |
| --- | --- | --- | ---: | ---: | ---: |
| Turn inside | 24° port | Pump out, Hard port, Broadside, Coast | 14 | 3 | 69 |
| Trade hull for damage | 24° port | Pump out, Double charge, Broadside, Coast | 18 | 9 and a jammed helm | 69 |
| Run quiet | 42° port | Hard port, Harpoon, Pump out, Brace | 12 | 0 | 33 |
| Fit veteran gunners | 24° port | Pump out, Hard port, Broadside, Brace | 17 | 0 | 69 |

**Refit** compares the same queued orders with new equipment. Try the first plan, fit only **Veteran gunners**, then assign sailor D to **Brace**. Refits are free for this experiment and can be removed. Use **Rewind** to compare a previous pass with different fittings.

## Read the water

- The wheel bends the whole course. Sharp turns happen during their assigned bell. Sail changes last through the rest of the pass.
- Gold marks your course. Red dashes show the committed enemy course. The selected bell previews the moving target. A broadside fires abeam and a harpoon fires ahead. Stern hits add 5 and close hits add 2.
- Red stripes mark the salvo at the exit. Outside the stripes but within 270 m the bow gun deals 3. Damage through guard in the striped area disables the targeted station. Tap a damaged station to spend one crew and one bell on emergency repairs.
- At 100 Wake the sea strikes for 9 and Wake resets to 28. A harpoon sheds 9 Wake.
- Each pass refreshes four sailors and deals three support cards alongside your two fitted weapons. **Guide** shows the next draw and keyboard controls.

Run `node --test tests/fourBells.test.js tests/seaDuel.test.js` for the battle, geometry and playback checks. Run `node tools/browser/check-four-bells.mjs` for a browser playthrough, including a touch drag and a rewind from the outcome. Add `--offline` to build and test the standalone file with the network disabled, or `--flat` for the fallback on machines without WebGL 2.
