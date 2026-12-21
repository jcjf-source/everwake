# Sailing the Drowned Reach

This guide covers the local campaign on `expansion-1`. The public game still stops at the overlook. The [design draft](DROWNED_REACH.md) describes other ideas and the original short skiff trial.

## Start here

Run `npm run preview:reach` and open the printed link on this computer. A fresh preview starts you at the quay with the stair cleared. It uses your expedition’s real deck, equipment, health and rewards on land. You can also import a first-land save and take that character down the stair.

**Keep your progress.** Refresh to resume in the same tab. Before closing it, choose **Export campaign** at a dock or under the ship’s **Log**. Use **Menu → Import save** in any new Reach preview and confirm the file. Importing replaces that tab’s game. The regular game keeps its own save. The standalone skiff trial has a separate score and replay.

1. At the quay, choose **Set sail → Cast off → Plot for Gull Rock**. Gold shows your next leg. Sail until the blockade intercepts you. Switch to **Look to sea** to sail the same course from the waterline.
2. Use **Come about** or shift to line up the bow with the gold diamond. Fire the harpoon. Check incoming damage before **End round**. A broadside is powerful when you overlap the enemy, and loud enough to attract trouble.
3. Win and open **Prizes**. Try Twin bolt in place of Oak ribs. The ship gives up six maximum hull for another harpoon shot. The ribs stay in your locker.
4. **Go ashore**. Tap the supply marker on the map or use **Island** to walk to it. Take supplies, or swear a harder oath before touching either sentry. Both options chart a dive.
5. Walk to a sentry and choose **Fight**. Play your ordinary Everwake cards. Take the spoils. Defeat both sentries to open the final guard. Winning secures a repair dock, banks cargo and earns a crew drill.
6. Walk back to the ship marker. Visit **Hulls**, **Systems**, **Fittings** and **Crew**. A new hull inherits as many fittings as it can hold. Each hull then remembers its own layout. Under **Fittings**, pick a numbered slot and choose an owned card to replace it in place.

## The voyage

Tap an island, sea hex or marker to plot. Drag to pan, use the wheel or zoom buttons to change scale and use **Ship** to return to your position. Choosing a destination on the chart costs nothing. Each sailing order covers one leg and stops early at a mooring or threat. **Run quiet** trades range for a less exposed course and lowers Wake. Dark patches indicate moving squalls. A destination can be sealed even if its water is navigable.

Use **Log → Regional charts** to find unfinished work. The distance to a lead is measured in a straight line. The plotted course accounts for reefs, land and patrols. **Pilots** offers passage between secure docks with an empty hold. It is unavailable while escorting a tender.

To open the next sea, secure any four outlying islands, take the fortress marked ◆ and challenge its guardian at that dock. Six chains lead to the red eye in the Black Abyss. The Leviathan dives at each quarter of its health. Mend stations before ending the round, then look for the heart in the last stage. You can keep exploring after victory or return to Lantern Isle and choose **Log → Next tide** to reset encounters with a stronger sea and keep the fleet.

| Sea | Fortress | Guardian | Convoy figurehead |
|---|---|---|---|
| Shattered Coast | Sunken Crown | Keeper of the Shoals | Kingfisher |
| Driftwood Sea | Hullcourt | Timber Queen | Oak ram |
| Glass Sound | Chorus Isle | Choir of Glass | Snow petrel |
| Cinder Strait | Iron Kiln | Furnace of the East | Forge hound |
| Verdigris Deep | Maw Island | Green Maw | Green serpent |
| Mourning Sea | Port of Silence | Drowned Admiral | Pale moth |

## What to try in combat

- **Position.** Red fire stays locked on the announced lanes. Move clear or brace. Chain shot and the Mist flask cancel red fire. Amber manoeuvres can still hit. Evade their marked lane or interrupt them with a precise harpoon.
- **Damage.** A snared helm makes shifting more expensive. Flooding disables guns and leaks hull. A broken bow disables the harpoon. Tap a damaged station to mend it or use **Damage control** to clear every fault and recover hull.
- **Noise.** Calm changes to Stirred at 34 Wake and Close at 70. Orders marked ! can reach 100. A breach can steal a killing blow. Cut cargo to escape or risk six hull to keep it. During the final confrontation, a breach costs ten hull instead. The warning uses the loudest possible roll.
- **Cards.** Active fittings spend crew and charges. Play up to two each round. Scroll the bottom row to reach them all. Charges refresh every fight. Passives share the same slots. One inlay costs eight pearls plus silver and gives one extra charge per fight.
- **Failure.** A tow or defeat returns you to Lantern Isle with the fleet and bank intact. Sinking leaves half your cargo, rounded up, at the wreck. Recover it on the chart before another laden ship sinks. The rescue crew cannot recover cargo you deliberately cut loose.

## Building a fleet

- **Keep the skiff or trade up.** Seven hulls have different handling and perks. Wins on the same hull unlock refits at 2, 5, 9, 14, 20 and 27 victories, subject to chain progress and an eight-slot cap. Each refit adds one slot, seven hull, four hold and one hex of range. The eight shared systems each have six ranks.
- **Earn equipment.** Each sea offers a prize after the first blockade and another after seven marked patrols. Track bounties for silver and follow three clues in **Legends** to win a unique fitting in each sea. There are 34 active and passive fittings in total.
- **Train the landing party.** Your first mate gives one benefit at sea and another on land. Recruit six more to join Bryn and Edda. Each secure dock and every fourth naval win gives a drill for honing or cutting a card. Keeping one, three and six oaths in a sea raises its banner through three ranks. Choose one banner under **Crew**.
- **Dive.** The supply chart reveals a wreck off each island. Pay air to descend and keep one air per row for the ascent. A repair kit can refill the bell once. Surface to claim the haul. Cutting free leaves the dive available for another attempt.
- **Escort a tender.** After a guardian falls, visit **Pilots → Convoy routes**. Each region has routes with two, three and four interceptions. Defend at the indicated moorings. Cover the blue lane with any station or spend one crew to signal the tender. Its damage persists across the voyage. A successful first delivery unlocks a figurehead. Complete harder routes to buy its next ranks. Mount one alongside your banner.

## Testing the 12-hour goal

The goal applies to an exploration-heavy playthrough. The main route can be much shorter. These are automated runs of the turn system, with no simulated reading or thinking time.

| Seed and route | Naval wins | Land battles started | Sailing legs | Dives | Convoys | Rescues |
|---|---:|---:|---:|---:|---:|---:|
| `everwake`, main route | 54 | 94 | 133 | 0 | 0 | 4 |
| `rimward`, quiet sailing | 37 | 96 | 220 | 0 | 0 | 6 |
| `everwake`, all oaths and discoveries | 197 | 130 | 863 | 42 | 18 | 4 |
| `everwake`, full chart on the skiff | 213 | 130 | 908 | 42 | 18 | 4 |

The full oath run covered 9,983 hexes at sea, 560 naval rounds, 1,781 naval orders, 1,696 land battle actions and 272 dive moves. Its 327 encounters would need to average about **2 minutes 12 seconds each**, including time spent travelling, reading, diving and refitting, to reach 12 hours. This is a pacing benchmark. Actual human playtime and the point where fights start to feel repetitive still need measurement.

For a timed playtest, open **Log → Active time**. You can compare naval fights, land battles, sailing, dives and time ashore. The log marks the first dock you secured, each broken chain and the end of the final fight. Time is estimated between successful actions. Hidden tabs and gaps longer than two minutes are skipped. Times travel with the exported save and reset at the next tide. Older campaigns and simulator saves start measuring partway through a tide, so their totals are labelled **Partial tide**.

Note which optional activities drew you away from the next guardian, the last upgrade that changed your tactics and the first point where you could win without reading the lanes.

## Jump to a later save

Run the following from the repository root.

```sh
npm run sim:fleet -- everwake all oaths --samples
npm run check:fleet
npm run check:fleet-late
```

The simulation writes importable files to the ignored `shots/crew/` directory. Use **Menu → Import save** on the walking map. These are real campaign saves generated by playing the commands through the turn system.

| File | Starting point |
|---|---|
| `diving.json` | Inside the first wreck |
| `escort.json` | First convoy battle |
| `dock-2.json`, `dock-5.json` | Before the second or fifth guardian |
| `legend-1.json` through `legend-6.json` | At each optional legendary encounter |
| `guardian-1.json` through `guardian-6.json` | Each guardian’s opening round |
| `final-dock.json` | The fully progressed fleet before the trip to the Abyss |
| `leviathan.json`, `epilogue.json` | The final battle and its aftermath |

Use `npm run sim:fleet -- everwake` for the shorter route. Add `quiet` to use quiet sailing, `skiff` to keep the original hull, or `all` to include the optional routes. Quiet sailing still allows the crew to use powder in a fight. Add `--next-tide` to carry the fleet through a second campaign. The browser checks require Chrome. Pass `-- shots` to a browser check to save screenshots in an existing directory.
