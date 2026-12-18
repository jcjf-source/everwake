# Everwake — What would make me change course?

**Start with the first walk through the Greenwood.** Give me two reasons to leave the ward in different directions, a way to pass up a long delve without coming away empty-handed, and a reason to come home while I still have health to spare.

These 23 ideas sit alongside the [country variety brainstorm](../COUNTRY_VARIETY_IDEAS.md) and [progression research](PROGRESSION_IDEAS.md). The test here is whether two trips through **the same wood** can tell different stories. Each [country](../src/data/countries.js) starts with the idea I’d try first. Treat the rest as alternatives. A checklist of extra errands would soon be its own routine.

## Where the repetition starts

On seed `sim-1`, the cautious bot fought a wolf at a camp, a wolf on the road and a wolf guarding *Dark hollow*. From challenging that last wolf to taking another step outside, it fought three battles and answered **nine** prompts about spoils or its deck.

I traced three bots’ first trips on the same 50 maps, counting reward and deck choices up to the first border crossing, return or defeat. Even the rushing bot made four or more choices between outdoor steps on **30 of 50 maps**. Across all three bots, **158 of the 169 stops** with that many choices involved a cave or ruin.

| Bot | Left the Greenwood | Median choices per trip | Trips with 4+ choices at one stop |
| --- | ---: | ---: | ---: |
| Cautious | 3 of 50 | 12 | 38 of 50 |
| Greedy | 26 of 50 | 23.5 | 46 of 50 |
| Rushing | 49 of 50 | 10 | 30 of 50 |

My hunch is that too many decisions come **after** committing to a stop. Even the [hint for a distant site](../src/systems/pois.js) usually waits until you’ve opened two of its kind. Put a useful choice on the approach, then let a few stops be over in a tap.

## The Greenwood

1. **The bundle by the door.** At an ordinary cave or ruin, once any guard is down, put *Take the rations and move on* beside **Enter**. One tap takes the bundle, pays the usual Wake cost and closes the site for good. Go inside for a chance at much better gear. Exclude unique scenes and warden doors. At *Dark hollow* this would have kept the guard fight and skipped the boar, the bear and seven more picks.

2. **Wren’s two waymarks.** At the ward, two of [Wren Hale’s](../src/data/events/lore.js) charcoal sketches point down different paths. On `sim-1` they could read *Fish by the water* and *Wolf at a camp · prove a technique*. Walk towards one to pin it. The other stays out there to discover. Pick fresh targets each trip. If there’s no suitable guard within ten steps of home, show a shelter or another nearby site.

3. **Leave a share for the wolves.** Let *Pick clean* gather the rest of a patch in one tap, taking the usual turns and Wake and stopping on danger like a walk. Near a lone roaming wolf, offer *Leave the last share* at a food patch. The wolf stays to feed for three turns. Take the smaller haul and slip past, or fill the pack and meet it. Guards stay at their posts.

4. **Live through the first lunge.** The Wolf Stones are already on the map. Offer one chance to scout Greymane there. Block her bite and survive her first lunge without bleeding. As she circles, slip away with a trail marked to the edge of her territory. Where her prints stop, sight a lookout across the border. Miss the test and retreat hurt, with no trail. Only the full hunt earns her trophy.

5. **Your own cold fire.** On a trip from the sanctuary, spend the one camp evening banking coals instead of resting or honing. Get home alive and you can start the very next trip at that fire, once, with the usual waystone departure Wake. It can’t secure insight or take you home. Now a good reason to turn back is *I want to start here tomorrow*.

## The Emberwood

1. **The snag in the antlers.** A hunter’s satchel hangs from a rustantler’s antlers. Its trail to water passes under a low bough. Cut across the leaves and pull the branch down before it passes to snag the bag, or hunt the stag for both meat and bag. Show its next few steps and where it can smell you. Spook it and the trail changes.

2. **Two autumns in one place.** A camp has fresh stores on top of the leaves and a hunter’s kit buried below. Take the food now, or circle back after the Wake next rises a band. A gust uncovers the kit and scatters the stores. Preview both finds on the same pin. Opening either spends the camp.

3. **The hunter’s last arrow.** From her hide, the hunter can help against a rustantler and crows. Ask her to scatter the crows immediately or hold her shot. Meet the stag’s charge with 10 combined Block and Ward and she finishes it while it’s down. Miss the break and you face both.

## The Drownmoor

1. **The eel-woman keeps going.** Her boat currently lets you off where you boarded. Give it two landings along a stretch of black water. Step off early at a stilt camp or ride past the mirelurks to the far bank, one turn per hex. Once you step off, she’s gone. Show the walk home before boarding and only offer landings with a way back.

2. **The ninth hummock.** Turn the [story about eight mossy humps becoming nine](../src/data/events/countries.js) into a crossing on the map. One hump mirrors your last step. A ripple marks the place it left. Walk sideways on the bank to draw it away from the crossing, then dash across. Step on the wrong hump and a mirelurk gets the jump on you. The long dry route is always there.

3. **Pull the chain taut.** In the sunken chest fight, hook the chain around the mirelurk. Hurt it to break its grip as usual and keep the small cache. Let it pull you under while it still holds you and it tears the whole strongbox loose. Show the stronger blow and the richer prize together. Blocking the blow still counts.

## The Barrow Downs

1. **The fifth digger’s map.** Three mounds are circled. A note says *We could see the tower, but the thick wood hid the shrine.* Select each mound to check its [sight lines](../src/systems/sighting.js) across mapped ground. Dig in the right place to recover the hoard quietly. A wrong guess wakes a Barrow-wight that points towards the right mound as it rises. Only offer a puzzle with one clear answer.

2. **The King’s procession.** When the horn sounds, a file of kneeling stones stands up and walks towards the King’s Barrow. Fill the gap in the line and the wights let you pass. A chest lies just off the path. Step out to take it and the procession closes ranks behind you.

3. **Let one get up.** A lone roaming Barrow-wight raises its sword in salute as it rises. Answer with Guard and let it finish rising unharmed. It teaches you a mark from its grave and lies back down, taking its belongings with it. Finish it cleanly for the normal spoils. A scholar might deliberately hold back the killing spell.

## The Ashen Waste

1. **Break the black glass.** A coffer shows through the floor beneath a cinderling. *Glass breaks at 7. Burst now 4.* Let it stoke once and the extra 3 Rage makes its death burst strong enough to open the coffer. Build Block before the killing blow, or interrupt the stoke and settle for a safer win. Show the contents through the glass so the gamble is informed.

2. **The stoker’s mould.** Let the stoker melt a spare piece of gear to cast another weapon’s skill over yours for one fight. Borrow *Set the Spear* for two turns of protection against a burst, or *Fell* to interrupt a stoke. Your weapon, Attack and deck stay yours.

3. **The last street.** At the Wakestorm warning, the ash lifts to reveal a buried street. Follow the ash figures to a cellar that counts as shelter, or follow the one small figure running the other way and grab the dropped pack first. Show the turns to shelter by both routes. The street disappears when the storm passes. Existing shelters stay safe.

## The Pale Reach

1. **The second set of tracks.** Near a buried Company store, bootprints follow exactly three steps behind you. Two pressure plates hold the door. Step on one, then reach the other just as the prints step on the first. Show both sets in the route preview. A missed attempt costs only the extra walking. A player can solve this without a fight or a key.

2. **A card under the ice.** When Chill costs a draw, show the missing card frozen beside the hand. Spend Glow this turn to thaw it into your hand, or leave it on top of the deck for next turn. If a big block card is waiting under the ice, using your weapon skill might save you from Old Winter’s next blow.

3. **Home before you.** The sledge driver will send her invisible dogs home with one piece of spare gear. Give her two rations to send it ahead and keep pushing, or save the food and risk carrying it back. The chosen piece leaves your pack immediately. On the next visit to the sanctuary it’s waiting by the fire, even after a fall. Hearts stay with their bearer.

## The Gloamwood

1. **Every light leans.** A line of caps carries a pulse away from your footfall. At a fork, step on the left cap to send light through unknown ground and see what’s there, or the right to draw a visible pack away from your route. Preview the path of the pulse. The first branch to light drains the other until you leave.

2. **Make the wisp bloom.** In a mixed pack, Guard brushes up to two Spores onto the selected enemy. At six, the bloom hits that foe. Keep the gloamcap alive to feed its spores to the wisp without casting a spell the wisp can drink, or kill the source before the bloom happens to you.

3. **A lamp for what you left.** The lamp-seller lends you one empty lamp. Use *Leave it be* at an ordinary camp and its scene burns in the wick. At the next camp, keep what’s there or light the lamp to play the skipped scene in its place. The lamp goes out either way. A choice you made to settle the Wake can be worth revisiting when your needs change.

## First playtest

Replay the same opening with **The bundle by the door**, then add **Wren’s two waymarks**. Keep ordinary rewards unchanged. Put both choices on the existing map and place cards. A player should be able to walk past every invitation.

On `sim-1`, a forager might fish, take a bundle and save the long walk for tomorrow. A hunter might head straight for the camp guard, prove a technique and try it against the bear. Try `sim-28` too. It takes at least 18 steps to reach a suitable guard there, so the waymarks need another destination.

- **At the ward**, can a player say where they’re going and what they hope to gain before the first search?
- **After a guard**, does a hurt player ever take the bundle while a healthy one risks the rooms? If everyone takes the same option, change what’s visible at the door before increasing the payout.
- **Back home**, ask what they would do differently on the same map. Look for a different route or a different purpose. A faster trip with the same decisions still needs work.

### How to check the opening

Use the [expedition loop](../tools/sim/expeditionRun.mjs) from `be03c46` on seeds `sim-1` through `sim-50` with the [cautious, greedy and rusher policies](../tools/sim/policy.mjs). On trip one, stop at the first step outside the Greenwood or the end of the trip. Count successful `eventPick` actions, including passes. Only an outdoor `move` starts a new stop. A stop counts towards caves and ruins if either logged `interacted` without `again`.

For the waymarks I looked for a supply patch and a guarded site outside the ward, at least four hexes apart. On 31 maps both were within ten walking steps of home. Allowing other sites brought that to 49. I measured to within one hex of each target, ignored encounters on the way and ruled out lairs and guards rated *beyond you*. The traces show where play repeats. The playtest asks how it feels.
