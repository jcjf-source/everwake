# Four Bells

For the [full campaign](../../../../docs/expansion1/PLAYTEST.md), run `npm run preview:reach` and open **Captain’s deck** at Lantern Isle. The campaign uses the shared `src/bells/` rules with your ship, chart, silver, officers, equipment and island progress. It saves committed turns. The controls and collection described below apply to the standalone study.

A playable Drowned Reach encounter. In this 3D duel, every order comes from a card. Each turn gives you four bells, a five-card draw and three to five available sailors. The mockup shares the land battle's hand layout, the Reach ocean, ships and audio. It runs in a separate tab and leaves the campaign save untouched.

Run `npm start` and open [Four Bells](http://localhost:8080/tools/browser/mockups/four-bells/). For a single offline HTML file, run `node tools/browser/mockups/four-bells/standalone.mjs` and open `shots/Drowned-Reach-Four-Bells.html` in a browser. Add `--serve` for a private loopback link to the generated file.

## Choose your run

- **Lesson** opens on the Storm Brig against the Red Corsair. The reset menu can return you here from either fleet mode.
- **Fleet → Six-sea voyage** starts with a free Lantern Skiff or Reef Cutter. Beat the second rival to open the Whaler and Storm Brig. Beat the fourth to open the Iron Galleon, The Far Lantern and Ancient Ark. Change ship or approach between duels. Your prize deck travels with you. The sixth victory ends the voyage.
- **Fleet → Sea trials** lets you try any of the 126 combinations of ship, sea and approach. All four refits are available. The lesson and trials both have their own decks.
- Add `#voyage` or `#trials` to open the corresponding picker directly. In the voyage, each win opens one refit, up to one per pair of the ship’s campaign slots. The Skiff and Cutter can fit one, the Whaler and Brig two, the Galleon and Far Lantern three, and the Ark four. Fit upgrades in the shipyard before departure. **Refit** glows when there’s space. You can swap upgrades without losing a turn.
- Confirming a ship starts that duel from the beginning. Cancel leaves your plan alone. The voyage keeps the start of its current duel, opening hand, prizes and refits while you test other ships. Where session storage is available, reload in the same tab and open **Fleet** to resume from that checkpoint. Closing the tab ends the run.

## Build a deck

Open **Fleet → Build deck** or add `#gear` to the preview address. Use the arrows beside the boat to compare hulls. The six cards on display are real cards in the draw pile. Each source supplies a pair. Choosing something else replaces both cards from that source. The preview shows the exact opening hand.

| Hull | Fixed pair | Starting equipment |
| --- | --- | --- |
| Lantern Skiff | Veiled tack, Deadeye | Bow ballista, Crew winches |
| Reef Cutter | Crossfire, Skip the reef | Swivel guns, Repair locker |
| Whaler | Towing iron, Dive turn | Bow ballista, Crew winches |
| Storm Brig | Flash boil, Aftershock | Long guns, Red sails |
| Iron Galleon | Iron wall, Iron teeth | Long guns, Repair locker |
| The Far Lantern | Smokescreen, Night raid | Swivel guns, Crew winches |
| Ancient Ark | Raise the flags, Countermarch | Bow ballista, Repair locker |

- **Weapon** chooses two attacks. The ballista fires quietly ahead. Long guns fire to the side and cost two crew per shot. Swivels can chain hits but need to be within 184 m for Grapeshot and 168 m for Pursuit gun.
- **Fitting** chooses two support cards. Red sails change heading, the repair locker clears faults and crew winches save sailors. Refits improve cards separately. A weapon or fitting you explicitly choose travels with your orders. Untouched equipment follows the hull. **Use default** returns one slot to the ship’s starting equipment and leaves your other choices alone.
- **Orders** fills the remaining six base slots. Select a design, choose a slot and press **Replace**. These slots allow two copies per design. Search the catalogue for a hull card to switch to its ship if you have unlocked it. Hull and equipment cards belong to their source and cannot be copied into these slots. Choose a signature and a legend separately.
- **Ship first** leads a new duel with one card per source. **Orders first** starts with your numbered choices. Specials take priority. On later legs a prize leads, then your signature and one priority card, with the rest drawn from the shuffled pile. Skipping or shuffling gives a fresh draw after special cards.
- **Use deck** takes the draft back to the shipyard. Closing the editor discards pending changes. **Save** records a favourite per ship, including gear, six orders, opening priority and special slots. Select **Saved deck → Load** to recall it. A trial build needs its locked designs learned to sail in a voyage. A favourite from the twelve-slot editor loads as two sets of six. Older voyage checkpoints keep the first six orders and all prizes.
- Presets include gear and six orders. They leave signatures, legends and prizes alone. **Silent hunt** uses bow shots and low Wake. **Gun line** repairs and fires. **Oak & iron** keeps guard between turns. **Chain fire** rewards consecutive hits. **Night watch** banks bonuses for bell IV. **Standard** returns the ship to its own starting equipment and orders.

### Compare two ships

Open `#gear` and choose the **Whaler**. Keep the default equipment, **Ship first**, **Full sail** and **Shattered Coast**. Leave refits empty. Select **Use deck → Start trial**. Then open **Fleet**, switch to the **Storm Brig** and repeat. Tap the cards from left to right.

| Ship | I | II | III | IV | Deal | Take | Final Wake |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| Whaler | Tack left | Towing iron | Harpoon | All hands | 27 | 0 | 8 |
| Storm Brig | Flash boil | Hook left | Round shot | Empty | 23 | 0 | 71 |

The Whaler uses its hull card to set up a quiet second hit. All hands adds enough guard to stop the bow gun. The Brig clears the flooded guns first, then spends two crew on a side shot. It starts the next turn with its guns ready and enough Wake to trigger its hot bonuses.

### Try a combination

Use `#chain` for the guided duel. To build it yourself in trials, choose the **Reef Cutter** on the **Shattered Coast** with **Full sail**. Choose **Build deck → Orders → Chain fire → Load → Use deck**, then **Start trial**. Play **Pump out → Reef run → Scattershot → Splinter storm**. The turn lines up both guns. Scattershot adds 3 to the next hit, and Splinter storm adds 11 because a shot already landed. **Example** can find this sequence.

A crew assist saves one sailor on the next paid order. A free card leaves the assist available. A silenced powder shot creates no Wake, including in the Glass Sound. Effects that refer to a previous hit, repair or turn look at earlier bells on this pass. Only effects marked for next turn carry over.

A signature starts in hand. Play a legendary card once per duel. Merely drawing, trading or discarding it does not spend it. Trials guarantee both special cards in the opening hand. In the voyage, the legend shuffles into the draw pile.

### Learn cards across voyages

Open `#cards` to browse **122 designs**. The 118 drawn designs include 14 hull cards, 6 weapon cards, 6 fitting cards, 11 starters, 18 commons, 18 uncommons, 15 rares, 21 signatures and 9 legends. Four permanent ship orders sit outside the draw pile. Extra copies and refits do not add to the count.

The log starts with 66 known designs. This includes 26 supplied by specific hulls and equipment, the four permanent orders and one signature per hull. Win one and three voyage duels on a hull to learn its second and third signatures. Wins count across voyages. After victory, choose **Bring aboard** for an extra copy that leads the next hand, or **Learn only** to keep your current deck unchanged. Both teach the design permanently. The final pick goes into the collection for future voyages. Each sea has its own prizes and prefers unseen choices.

Win a duel while completing its challenge to learn a legend. The Admiral has three additional legends, one for each approach. Skipping a prize still claims earned signatures and legends. Rewinding a pass also rewinds its challenge progress. The lesson and trials give no collection progress.

Open **Log** in the deck editor to check wins and challenges. Select a ship or legend to find its cards. **To learn** shows missing designs. The collection and favourites live in the current browser at this address. Before changing browsers or preview ports, use **Log → Export**. **Import** merges unlocks, keeps the higher win counts and preserves any existing local favourites. These files are separate from the voyage checkpoint and the campaign save.

### Read the forecast

**Full sail** starts at 42 Wake. **Run quiet** starts at 18 and commits one sailor for the first turn. **Squall** starts at 64 and adds 6 Wake per loud shot. The Storm Brig gains a fifth hand in a squall. Tap the sea name during planning to inspect the rules. Confirming from that panel restarts the duel.

| Sea | How to adapt |
| --- | --- |
| Shattered Coast | Turn left first on odd turns, right on even ones. Take 3 guard, or 5 with a quiet approach. |
| Driftwood Sea | Break a raft with a light hit before using a heavy shot. The first hit loses up to 4 damage each turn. Run quiet to slip past the first raft. |
| Glass Sound | Land a Harpoon before firing powder. Each loud shot before that hit adds 18 extra Wake. |
| Cinder Strait | Broadside gets 5 extra damage. Follow it with a repair to clear flooded guns, or enter in a cooling squall. |
| Verdigris Deep | Patch faults by bell IV. Each unfixed station restores 4 rival hull before the salvo. |
| Mourning Sea | Keep one hand free on even turns or take 6 damage through guard. At 70 Wake the bell rings on every turn. |

## Compare two lesson openings

The ship sails forward even on an empty bell. Each card takes one bell and the number of crew marked in gold. Try both plans with the starting ship, using **Clear orders** in between.

| Plan | I | II | III | IV | Deal | Take | Wake | Guns |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| Loud | Pump out | Hook left | Broadside | Empty | 17 | 0 | 69 | Ready |
| Quiet | Tack left | Double charge | Harpoon | Brace | 14 | 0 | 33 | Flooded |
| Fire too soon | Pump out | Broadside | Hook left | Empty | 0 | 9 | 69 | Ready |
| Repair under fire | Tack left | Double charge | Harpoon | Pump out | 14 | 6 | 33 | Ready |

**Pump out** fixes the guns and heals 2 hull. **Hook left** sets up a side shot and adds 3 damage. The sharper **Tack left** puts the bow in line instead. **Double charge** adds 4 to the next hit, making the quiet harpoon competitive. Swapping **Brace** for **Pump out** in the quiet opening trades protection for working guns.

Press **Preview** to watch both ships for free. Select I, II, III or IV to pause there. Press **Stop** to return. Choose **Sail four bells** to commit. The high view lines up with your bow at the start of each turn. The waterline camera follows the action. You can replay or rewind an exchange.

## Play a card

- Hover or hold to inspect a card. A turquoise route previews a manoeuvre. Weapons light up with the shots it would open up. Tap to assign the next empty bell. When a weapon can hit, the card shows the first open bell with a shot and the damage at that instant. Tapping places it there. A miss still uses the bell and changes Wake.
- Drag a card to any bell on the water or on the rail for precise timing. Tap an order or drag it back to take it back. Drag between bells to swap. **Example** suggests a pass with the cards you have.
- The small **ship cards** are available every turn, once each, outside the draw and discard piles. **Tack left** and **Tack right** turn through a quarter circle. **Harpoon** fires ahead. **Patch** becomes available on damage. It fixes one station, prioritising the helm, then guns, then bow.
- Drawn cards give extra options. Hook cards turn less and boost your next hit this turn. **Full sail** increases speed and grants 2 guard each bell from the moment you play it. **Reef sails** slows you down and sheds 15 Wake. Speed resets each turn. Both ships keep their final heading.
- After the loud opening, try **Tack left** and **Harpoon** on turn two. The harpoon finds a shot at IV. Add **Full sail** at II for 6 guard, enough to block the bow gun.
- **Refit** compares the current plan with new equipment. Fit **Veteran gunners** to the loud opening to boost it to 20 damage with a spare sailor. **Braced rigging** gives 3 guard per Tack. All refits are free in the lesson and sea trials.

## Read the water

- Gold marks your course. Red dashes show the enemy's committed route. The salvo lands in the stripes after IV. Crossing them earlier is safe. In the lesson the bow gun deals 6 outside the stripes within 270 m. Voyage rivals have different opening turns, ranges and bow guns. The finish marker includes their damage. Damage through guard in the stripes breaks the targeted station.
- A jammed helm blocks manoeuvres. Flooded guns and a snared bow block the corresponding weapons. Play a repair before using the station.
- A broadside fires to either side. The harpoon fires ahead. Stern hits add 5 damage and shots inside 142 m add 2. At 100 Wake the sea strikes for 9 and Wake resets to 28. A harpoon sheds 9 Wake.

## Manage the deck

- **Trade** lets you discard one unplayed card and draw a replacement once per turn. Drag to the discard pile for the same trade. **Keep** carries one card into the next turn. You can also drag a card onto **Keep**. Play the kept card or select **Release** to cancel.
- After sailing, discard everything else and draw back to five. The discard pile shuffles back in only when needed. Inspect either pile to see its cards and the entire deck. Draw order is hidden.
- In the lesson, choose a prize after a win or skip it. The next corsair has 6 more hull.
- The first deal is fixed so you can compare opening plans. The reset arrow offers **Retry** for the same deal, **Shuffle** for a random hand with your current deck and **New run** for the original twelve cards. Ship refits stay fitted.
- Press **1–5** to play from the left, **Q** or **E** for Tack left or Tack right, **H** for Harpoon, **R** for Patch, **K** to keep or **T** to trade. Select bells with the arrow keys and hold **Shift** to swap orders. **P** previews the route, **V** changes camera, **Space** pauses and **Esc** skips the sailing sequence.

Run `node --test tests/fourBells.test.js tests/fourBellsCards.test.js tests/fourBellsCollection.test.js tests/fourBellsEquipment.test.js tests/fourBellsFleet.test.js tests/seaDuel.test.js` to check combat, playback and a six-voyage route that earns the full collection. Run `node tools/browser/check-four-bells.mjs` for a browser playthrough, including a six-sea voyage, switching hulls, a trial detour, a reload, equipment swaps, previewing the opening deal, learning a prize without adding it, a touch edit, playing and rewinding a legend and exporting and importing a collection. Add `--offline` to build and test the standalone file with the network disabled, or `--flat` for the fallback on machines without WebGL 2.
