# Four Bells

A playable Drowned Reach encounter. You steer in 3D, play manoeuvres from a five-card hand and assign four sailors over four bells. The mockup shares the land battle's hand layout, the Reach ocean, ships and audio. Your deck and duels live in this tab. Reloading starts over and your campaign save stays untouched.

Run `npm start` and open [Four Bells](http://localhost:8080/tools/browser/mockups/four-bells/). For a single offline HTML file, run `node tools/browser/mockups/four-bells/standalone.mjs` and open `shots/Drowned-Reach-Four-Bells.html` in a browser. Add `--serve` for a private loopback link to the generated file.

## Take the first pass

1. Leave the rudder centred. Your ship sails forward on its own. Follow the gold line from the bow to the wheel at IV. A finish in the stripes means the enemy salvo will hit.
2. Play **Pump out**, **Hard port** and **Broadside**. This repairs the guns, turns left during bell II and fires from the side at III. The finish now reads **Clear**.
3. Press **Preview** to watch both ships without using a turn. Select any of I–IV to hold that position. Press **Stop** to return. Drag Broadside ahead of Hard port and preview again. You fire before turning, miss the shot and finish in the stripes.
4. Swap them back and choose **Sail four bells** when ready.

**Example** can also line up a pass using your current hand. When no shot connects, it can hold a card and steer towards the corsair.

Each card has one action. The gold number is the crew cost. Hover or hold a card to see the full rules and a preview. A turquoise line shows the proposed course. Click a card for the next open bell or drag it onto a bell in the water or on the rail. Tap an order or drag it back to your hand to recall it. Drag between bells to swap. Empty bells still move the ship. The harpoon, rudder and emergency repairs stay on board regardless of your draw.

You can switch between High and Waterline during playback, replay an exchange or rewind to change orders. Both ships carry their headings into the next pass.

| Starting plan | Rudder | Orders in bell order | Deal | Take | Final Wake |
| --- | --- | --- | ---: | ---: | ---: |
| Turn before firing | Centre | Pump out, Hard port, Broadside, Sail | 14 | 0 | 69 |
| Turn after firing | Centre | Pump out, Broadside, Hard port, Sail | 0 | 9 and a jammed helm | 69 |
| Finish too close | 24° left | Pump out, Hard port, Broadside, Sail | 14 | 3 | 69 |
| Trade hull for damage | 24° left | Pump out, Double charge, Broadside, Sail | 18 | 9 and a jammed helm | 69 |
| Run quiet | 42° left | Hard port, Harpoon, Pump out, Brace | 12 | 0 | 33 |
| Fit veteran gunners | Centre | Pump out, Hard port, Broadside, Brace | 17 | 0 | 69 |

**Refit** compares the same queued orders with new equipment. Try the first plan, fit only **Veteran gunners**, then assign sailor D to **Brace**. Refits are free for this experiment and can be removed. Use **Rewind** to compare a previous pass with different fittings.

## Read the water

- The planning camera points along the bow at the start of each turn and stays put as you plan. The rudder resets to centre and the ship keeps its heading.
- **Steer** applies free left or right rudder across all four bells. Use its slider or drag the wheel for fine control. Blue turn cards add their turn at the assigned bell. Sail changes last through the rest of the pass.
- Gold marks your course. Red dashes show the committed enemy course. The selected bell previews the moving target. A broadside fires abeam and a harpoon fires ahead. Stern hits add 5 and close hits add 2.
- The salvo lands after IV. Crossing the stripes earlier is safe. Outside the stripes but within 270 m the bow gun deals 3. Damage through guard in the striped area disables the targeted station. Tap a damaged station to spend one crew and one bell on emergency repairs.
- At 100 Wake the sea strikes for 9 and Wake resets to 28. A harpoon sheds 9 Wake.

## Manage the deck

- **Trade** lets you discard one unplayed card and draw a replacement once per turn. Drag to the discard pile for the same trade. **Keep** carries one card into the next turn. You can also drag a card onto **Keep**. Play the kept card or select **Release** to cancel.
- After sailing, discard everything else and draw back to five. The discard pile shuffles back in only when needed. Inspect either pile to see its cards and the entire deck. Draw order is hidden.
- Win a duel to choose a prize or skip it. The prize joins your deck and appears in your next opening hand. Each new corsair has 6 more hull.
- The first deal is fixed so you can compare opening plans. The reset arrow offers **Retry** for the same deal, **Shuffle** for a random hand with your current deck and **New run** for the original twelve cards. Ship refits stay fitted.
- Press **1–5** to play from the left, **H** for the harpoon, **K** to keep or **T** to trade. Select bells with the arrow keys and hold **Shift** to swap orders. **P** previews the route, **V** changes camera, **Space** pauses and **Esc** skips the sailing sequence.

Run `node --test tests/fourBells.test.js tests/seaDuel.test.js` for the battle, geometry and playback checks. Run `node tools/browser/check-four-bells.mjs` for a browser playthrough, including draw and discard piles, a touch drag, a rewind and a prize selection. Add `--offline` to build and test the standalone file with the network disabled, or `--flat` for the fallback on machines without WebGL 2.
