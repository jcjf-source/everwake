# Combat Overhaul — The Lantern Bar

**Status:** Approved for build (2026-12-07). Four steps (§4–§7), each shipped alone with every test green.
**Removes:** the basic Strike, the automatic end of turn, rarity as a sum of affix levels.

## 1. The finished turn
One **bar action** (Attack or Guard, free, +1 Glow; or the weapon's Skill, 2–3 Glow) and up to **two cards** from a hand of four, in any order. Then **End turn** by hand, keeping one card; leftover energy gives 1 Glow.

## 2. Decisions

|Decision|Why|
|---|---|
|Bar and cards in any order; the bar is optional|Follow-up and Shield Bash want the bar first.|
|Bar actions strike (Follow-up, counters, traits) but aren't cards: uncounted, ignored by Twin Fang|One rule for Attack and Skill.|
|Follow-up trimmed: Press On +2, Echo +3, Killing Rhythm +3|A free Attack sets it up.|
|Hand cards count, except ten `quick` cards; pouch cards and items never do|Free and set-up cards would waste a slot.|
|The kept card is one of the four; Retain is extra|Keeping costs a draw.|
|Glow starts at 2, drops at most once a round|Short fights; three enemies would empty it.|
|No skill under 2 Glow; a rider or link rule counts once|Spare energy alone mustn't pay for the Skill.|
|Every Attack is a plain strike (+0). Hatchet's is "Chop"; its card becomes "Fell"|Verb, skill and riders differ; the owner said Chop.|
|Knife and staff get new skills; Attune stays a card|A repeatable Attune snowballs.|
|Staples drop from 4 copies to 3; `MIN_DECK` 5|The bar covers plain strikes and blocks.|
|Riders (prefixes), links (suffixes), legendaries and Guard's bonus are number rules|`battleRulesOf` and piece ids work unchanged.|
|Kindled cards spend Glow unless told `kindle: false`|Glow can be saved for the Skill.|
|Touch: press shows, release does|No added taps; faces carry the numbers.|
|Previews run the real action on a copy|Shown is dealt.|
|Bands are in turns and health lost|Win rate is saturated.|
|Not parity: floors for every piece, power from builds (§9)|The owner wants discoverable, much stronger builds. A single piece keeps its band; three or more aimed at one plan may go far past it.|

## 3. Not doing
A fourth button, discarding for Glow, Attack or Guard costing energy, new enemies, a tutorial (one-time hints only), art beyond scenes for new cards, honed skills.

## 4. Step 1 — Honest numbers (UI only)

**Rules.** None change.

**Data.** `verb` on each weapon (the Attack column in §6); unarmed is **Punch**.

**Engine** (reads only; no version bump).
- `blowsOn` also returns `sum`, every term behind its number: `power`, `armour`, `floor` (at least 1), `each`, `hits`, `hide`, `blocked` and the weakness flags.
- `battle.preview(action)` runs `act` on a copy and returns `foes[id]` (`damage`, `after`, `lethal`, `sum`, `status`), `you` (`gained.block`, `gained.ward`, `recoil`), `coming` (`total`, `by[id]`) and `outcome`, or `{ ok: false, reason }`.
  - `damage` is health before minus after (Twin Fang, splash, bursts). `status` and `gained` are summed from the copy's events; `recoil` is health lost to a counter.
  - `coming` is the `battleEnemyAttack` events of an `endTurn` run on the copy afterwards, so block is spent in acting order.
  - A cost gate (`noEnergy`; later `cardLimit`, `barUsed`, `noGlow`) is lifted on the copy by a flag to `check`, never by adding energy or Glow, and reported as `blocked: reason`. With no living enemy, targeted actions return pre-armour numbers (`cardNumbers`, now private).

**UI.**
- **Selected enemy.** `selected` in `battlePanel.js`: the first living enemy, until a plate or figure is tapped.
- **Show, then do.** A pressed, hovered or focused control is *shown*: previewed on the plates. Touch: releasing on it does it on the selected enemy; sliding off cancels. Click and Enter do it. A drag onto an enemy still plays at once. Keys focus: `A` Attack, `1`–`9` cards, `←` `→` enemy, `E` End turn.
- The choice flow's target stage goes (`targetPreviews`, `tapChoice`). The canvas marks and the drag's solo preview read `preview`; only bots keep `previewOn`.
- `battleHand.js`: new `onShow(index | null)`. Cards and bar buttons use `aria-disabled` and `data-disabled`, never `disabled` (CSS and focus queries follow), so a tap or Enter toasts the reason.
- **Bar.** New `#battle-bar` row, for now one button replacing Strike: `button.battle-act--attack`, red, 3.5rem tall, with `__name` (the verb), `__num` (damage on the selected enemy), `__sum` and a cost pip. Refused, `__why` ("needs 1 energy") replaces `__sum`.
- **Faces.** The big number is `foes[selected].damage`, `gained.block` or `gained.ward`; status chips read `status`.
- **Plates** (64–101px wide on a phone).
  - Health: `<u>` shows the loss and `<b>` reads "→ 43" while shown. A kill is `.is-lethal` and a skull glyph.
  - Armour: a glyph chip with its number, explained by `TAG_NOTES.Armour`.
  - Intent: always shown, `briefIntent` cut to two words when narrow ("Bites 4"); the `data-rider="none"` hiding goes. Raise `PLATE_ROOM`.
  - You: "13 coming → 9" (`coming.total` before and after what is shown), and `recoil`. `battleThreat` reads the same `preview`.
- **End turn by hand.** Delete `AUTO_END_MS`, its timer and `cancelAutoEnd`; `turnIsSpent` only pulses End turn.
- **Layout.** 390px rows: `say / bar / orb basics draw discard`. From 860px the bar is centred above the hand, 28rem at most; `coverOf` counts it.
- **Text** (`battleText.js`): `sumLine(foe)` ("6 − 2 armour − 3 block", "at least 1") and `whyNot(reason)`.

**Tests.** Rewrite the automatic-end tests (`battleFx`, `pass3`), `battleScene` strings, `clarity` numbers, `check-world.mjs`. New: `preview` equals `act` for every option of a seeded fight (a gated action and an empty field too); `coming` equals the next `endTurn`; `sumLine`'s terms add up to `damage` (block, thick hide, scatter, brittle, exposed, open, floor). `npm run sim:battles -- --seeds 20` prints the same table as before.

## 5. Step 2 — One button, two cards

**Rules.**
- **Bar.** Attack or Guard, once a turn, free. Attack strikes at +0. Guard gives `max(1, 4 + guardPlus + blockPlus − blockLess)` block and provokes like a block card.
- **Two cards.** At most two hand cards a turn. Pouch cards, Use item and `quick` cards don't count.
- **Quick** ("Quick." in the `about`): Surge, Grit Your Teeth, Read the Beast, Second Wind, Stab, Flick, Momentum, Feint, Catch Your Breath, Foresee.
- **Renumbered.** Follow-up (§2). `firstEnergy` becomes `firstQuick: n`: your first n cards each fight don't count.
- **Hand of four** (`BATTLE_HAND`). End turn may name one unplayed card to keep, in place of one draw. Retain cards also stay, free.
- **Decks.** Every 4 in a piece's `battleCards` becomes 3; `MIN_DECK = 5`.

**Data.** `BASIC_STRIKE` becomes `BAR` (Attack +0, Guard 4). `guardPlus` is a new gear rule (buckler 2, ring mail 1). `quick: true` joins `validateBattleCard` and the glossary.

**Engine.**
- Player state: booleans `attacked` and `guarded`, a count `played`, cleared in `beginTurn`.
- Actions: `attack { target }` and `guard` (refused `barUsed`, `noTarget`); `card` adds `cardLimit`; `endTurn { keep?: [index] }`, at most `KEEP = 1`, refused `noCard` for a missing or Retain card. `strike` goes.
- Events: `battleStrike` and `battleBlock` carry `bar`, `verb` and `card: null`; `battleKeptCard { card }`. The expedition's `bestHit` keeps `verb`.
- `options()` adds the bar and one plain `endTurn`; bots choose what to keep.
- `battleFlow.js`: `attack` and `guard` replace `strike` in `BATTLE_BASICS`; `keep` passes through both mappings and `core/actions.js`.
- `restoreChecked` refuses a pouch instance in the piles; `playCard` loses that branch.

**UI.**
- The bar is `2fr 1fr`: Attack, Guard ("+4"); once used, "used". Key `G`.
- `#battle-plays`: two pips; a tap toasts the rule. Rows: `say / glow plays / bar / orb basics draw discard` (`glow` from step 3); from 860px the two flank the bar.
- **Keep.** `#battle-keep`, beside End turn, turns keep mode on: a tap on an unplayed card marks it `.is-kept`. After two cards it is on by itself. End turn reads "End turn · keep Brace". Key `K`.
- `battleHand.js` fits four cards; a fresh turn keeps Retain cards and the kept one.
- **Text.** Bar events are told by `verb`, or "Guard". Lines that say "card" where the bar now counts say "strike", or "block cards and Guard". `HINTS.fight` becomes "One bar action, up to two cards, then End turn…"; a one-time `keep` hint once two cards are played.

**Bots and balance.**
- **Baseline first**: `npm run sim:battles`, plain and with `--styles`, `--gear`, `--mastery`; `npm run sim:cards -- --bots neutral`, plain and `--honed`; `npm run sim:holds`; `npm run sim`.
- Fixed builds (`battles.mjs`, `cards.mjs`, `holds.mjs`, `battle-shot.mjs --deck`): 4s become 3s. A new lab row holds Follow-up cards.
- `battleBots.mjs`: `keepOf(b)`, shared with `policy.mjs`, keeps the costliest unplayed card, none at cost 0, so Keep's measured worth is a lower bound. The reader's position key gains the new state. Spam plays Attack, then attack cards, then any card, until two.
- `policy.mjs`: Guard when the shown attack beats your block, else Attack; cards ranked by effect for the slot; only `quick` cards are played on sight.
- **Band**, against baseline. Per matchup the reader's `turns` within 1 turn or 15% and `lost` within 2 health or 25%; no win rate falls 5 points. `sim:holds`: the Restless cell within 5 points. The spam-to-reader gap in `lost` no smaller on average (a row spam never wins counts as held).
- **Cards.** A card whose lab worth, plain or honed, halves or falls below its rarity's median gets `quick` or a new number; one that rises by half or passes the top quartile is trimmed. A hone that only cut cost becomes a number.
- Tune Guard (3–5) and Attack (−1 or 0) first, enemy health (10% at most) last.

**Tests.** Update every `strike` action, `winBattle`, hard-coded decks and hands. New: the bar once a turn; a third card refused; `quick`, `firstQuick` and pouch cards uncounted; keep; Guard's value; bar-event lines; a mid-turn save.

## 6. Step 3 — Glow and weapon skills

**Rules.**
- **Glow** runs 0 to 5, starts each fight at `GLOW_START = 2` and carries over turns.
- **Gain:** 1 for Attack, 1 for Guard, 1 at End turn if energy is left, before the enemies act.
- **Loss:** 1 the first time each round an enemy's blow, a counter included, reaches your health. That blow sets `dimmed` even at 0 Glow. Bleed and `pain` don't count.
- **Skill.** A gear card played from the bar for Glow, not energy: the turn's bar action, giving no Glow. It resolves as its card.

|Weapon|Attack|Skill|Glow|Effect|Cards left|
|---|---|---|---|---|---|
|Hunting knife|Cut|Double Cut (new `doubleCut`)|2|Strike twice.|slash 3, lunge 1|
|Short sword|Swing|Cleave (rewritten)|2|Strike an enemy, +2 attack, and every other, −1.|slash 3, lunge 1|
|Hatchet|Chop|Fell (`chop` renamed `fell`)|3|Strike, +5 attack.|hack 3|
|Spear|Jab|Set the Spear|2|4 block now, 4 next turn.|thrust 3|
|Ash staff|Rap|Ashbolt (new `ashbolt`)|2|A spell: 6 damage. Loud.|spark 3, lunge 2, attune 1|

**Data.** `skill: { card, glow }` on each weapon: a gear card outside its `battleCards` that doesn't exhaust, Glow 2–5. Cleave's `attack` becomes `{ bonus: 2, others: -1 }` and needs a target.

**Engine.**
- `player.weapon` from `battlePlayerFrom`; `player.glow`; `player.dimmed`, cleared in `beginTurn`.
- Action `skill { target? }`: refused `noSkill`, `barUsed`, `noGlow`, `noTarget`. It runs `resolveCardPlay` at cost 0, skipping Twin Fang. `'skill'` joins `BATTLE_BASICS` and `core/actions.js`; `options()` lists it per target.
- `enemyAttack`: damage above 0 with `dimmed` unset sets it and takes 1 Glow.
- Event `battleGlow { change, total, why }`. `preview` adds `you.glow`.

**UI.**
- The bar is `2fr 1fr 1fr`; names may wrap to two lines. Skill shows its name, number and "2 Glow", or "needs 2 Glow". Key `S`.
- `#battle-glow`: five pips, labelled "Glow 3 of 5"; a tap toasts the rule. A shown action marks pips `.is-coming` or `.is-going`. End turn adds "· +1 Glow" while energy is left.
- Text: `battleGlow` lines, and a one-time `glow` hint on the first.
- `cardArt.js`: the `chop` scene becomes `fell`; new `doubleCut` and `ashbolt` scenes.

**Bots and balance.**
- `held()` prices a pip at 1.5; the plain reader gets an `extra` pricing Glow, Focus and `next.block` likewise, and `glow` and `dimmed` in its key. Spam and `policy.mjs` use the Skill whenever they can. The labs print Skill presses a turn.
- Fixed builds gain a `weapon` and lose `cleave`; `start()`, `holds.mjs` and `wearing()` pass it. `--gear` gains a row per weapon.
- **Band.** As step 2, against step 2, and per weapon row. The Skill is pressed on 20–60% of `neutral` turns; outside that, change its effect or cost (never under 2 Glow), then `GLOW_START`.

**Tests.** New: Glow's gain, cap and loss (the end-turn gain lands before the hit; a hit at 0 Glow still dims); skill refusals; the Skill through `applyBattleAction`; each skill resolves, with a Twin Fang row.

## 7. Step 4 — Loot that changes what you do

**Rules.** Rarity is what a piece carries: **common** nothing; **uncommon** number affixes; **rare** a rider; **epic** a rider and a link; **legendary** a hand-made base with no affixes. A piece holds one rider and one link at most, and a link needs a rider. Each effect is a number rule (`BATTLE_RULE_DEFAULTS`, `GEAR_RULES`); across pieces `battleRulesOf` takes a rider or link rule's highest value, not the sum.

**Riders** (`kind: 'rider'`, prefix, one level).

|Name|Slots|Line|Rule|
|---|---|---|---|
|Rending|weapon|Attack past block adds Bleed 2 to an enemy that isn't bleeding.|`attackBleed`|
|Searing|weapon, off-hand|Attack past block adds Burn 2.|`attackBurn`|
|Prying|weapon|Attack Exposes the enemy for 2 turns, block held or not (since 2026-12-20; it was only an enemy that held block).|`attackExpose`|
|Reaching|weapon|Attack can't be countered.|`attackReach`|
|Heavy|weapon|Attack deals 2 more to a Staggered enemy.|`attackStagger`|
|Bracing|armour, off-hand|Guard gives 2 more block if you hold none.|`guardFirst`|
|Hallowed|armour, off-hand|Guard also gives Ward 1.|`guardWard`|
|Trimmed|off-hand, charm|Your Skill costs 1 less Glow (since 2026-12-20; it was Guard +1 Glow).|`skillCheap`|
|Bright|weapon, charm|Your Skill deals 2 more on its first hit (since 2026-12-20; it was +1 starting Glow).|`skillEdge`|
|Echoing|weapon|Your Skill draws a card (since 2026-12-20; it was 1 Glow back on a kill).|`skillDraw`|
|Lamplit|charm, off-hand|Guard spends 2 Glow, if you have it, for 4 more block.|`guardSpend`|
|Flaring|charm, weapon|Attack spends 2 Glow, if you have it, to deal 3 more.|`attackSpend`|
|Sigiled|charm, armour|Your Skill also gives Ward 2.|`skillWard`|
|Rooted|armour|Guard gives 4 more block while an enemy shows a charge or a blow of 7 or more.|`guardCharge`|

**Links** (`kind: 'link'`, suffix).

|Name|Slots|Line|Rule|
|---|---|---|---|
|the vigil|armour, off-hand|After you Guard, your next card this turn doesn't count (since 2026-12-20 it costs what it costs; free as well, it measured +11.6 against a band of 3 to 8).|`guardSpare`|
|the opening|weapon|After you Attack, your next striking card this turn deals 2 more on its first hit.|`attackEdge`|
|embers|weapon, charm|Your second card each turn deals 2 more on its first hit, if it strikes (since 2026-12-20; it gave Glow).|`secondEdge`|
|the reckoning|weapon, charm|After your Skill, your next block card this turn gives 3 more block.|`skillBrace`|
|the wick|charm, off-hand|After your Skill, your next striking card this turn deals 1 more for each Glow you hold, up to 4.|`skillWick`|
|the riposte|armour, off-hand|After you Guard, the next blow back at you this turn (a counter or a vengeance) misses.|`guardParry`|

**Number affixes with a price** (2026-12-20): **Ironbound** (armour, off-hand): +2 (+3) defence, 1 less energy on the first turn. **Scribed** (armour, off-hand): start with Focus 3 (4), Loud cards twice as loud. (Focus feeds only spells: with three Sparks in the deck it measured +5.9, a loss of block instead −6.7 in every deck.)

**Legendaries** (`ITEMS`, `legendary: true`).

|Item|Slot|Line|Rule|
|---|---|---|---|
|Twin-wick charm|charm|Use Attack and Guard in one turn, but neither gives Glow.|`bothHands`|
|Storm lantern|off-hand|You don't lose Glow when hurt.|`steadyGlow`|
|Gambler's knuckle|charm|Play three cards a turn, but draw one fewer.|`cardsMore`, `drawLess`|
|Knotted cord|charm|Keep two cards; the second doesn't cost a draw.|`keepMore`|
|Emberblade|weapon|Your Attack is a spell of 3 power (Focus adds; armour and counters don't apply).|`spellAttack`|

The Emberblade: attack 3, verb Sear, skill Fell, cards slash 1, spark 2, brand 1. `drawLess` joins `GEAR_RULES` with a `RULE_TEXT` line.

**Card variants.** New field `kindled: { glow, ...overrides }`, checked like `plus`. Played with that much Glow, the card spends it and uses the overrides, unless the action says `kindle: false`. Three rare tier 2 techniques, each kindled by 1 Glow and drawn with its base card's scene:
- **Kindled Rend** (1 energy): Strike, and Bleed 3. Kindled: Bleed 4.
- **Kindled Bulwark** (2): 12 block. Kindled: and Ward 3.
- **Kindled Cinder** (1, magic, loud): A spell of 3, and Burn 3. Kindled: Burn 5.

**Engine.**
- Rider statuses go through `afflict` after the counter, so `bleedPlus` and `burnPlus` apply and the button shows the final number. "Past block" is damage above 0. Prying is judged on block held before the strike and doesn't boost it. Heavy's 2 joins the first hit after armour, like Exposed.
- Guard, Attack and Skill set `player.free`, `edge` and `brace`, cleared in `beginTurn`. Each is used by the next hand card that isn't `quick` (`edge`: that strikes, spells excluded, first hit after armour; `brace`: that blocks), never by a pouch card or the Skill. `check` skips `noEnergy` and `cardLimit` for a `free` card.
- Under `bothHands`, Attack and Guard give no Glow from any rule, and a Skill still takes the whole bar.
- `gearAffixes.js`: `kind` on an affix; `gearProblem` enforces the limits above; `gearRarity` takes the piece, not a level sum.
- `gearLoot.js`: each tier gains `grade` weights. Inner: plain 18, rider 2. Mid: plain 12, rider 6, link 2. Deep: plain 6, rider 9, link 5. `rollGear` rolls the grade, picks the rider (and link), then number affixes. Its `grade` floor is `rider` for elites, `link` for champions. `bases` refuses legendaries.
- Loot entry `{ legendary: true }`, resolved by hash in `resolveGear`: always from the stair warden, and 1 time in 5 in place of a champion's piece.

**UI.** `itemText.js` gets `RULE_LINES`. Each rider and link also has a `short` of 10 characters or fewer ("+Bleed 2", "next free"): `.battle-act__rider` shows it, the button's toast and aria-label give the full line, and `__why` replaces it when refused. A card that will kindle is `.is-lit` and shows "−1 Glow"; `#battle-kindle`, shown while one is in hand, turns kindling off.

**Bots and balance.**
- `policy.mjs` learns `bothHands`; the reader's key gains `free`, `edge`, `brace`; `keepOf` keeps up to `KEEP + keepMore`. `--gear` gains a row for each rider, link and legendary, a `bleedPlus` kit and a Rend deck.
- **Band**, in points of `--gear` mean cost cut against the plain piece: riders 2–6, links 3–8, legendaries 6–15. The Skill stays under 60% of turns in every row. A Kindled card is worth 1 to 1.6 times its base in `sim:cards`, and its Glow buys at most twice what the Skill's does. Otherwise change the rule's number, then its slots.

**Tests.** Update `gear.test.js` and `gearLoot.test.js`: rarity by kind, piece limits, grade floors, no rolled legendary. New: one table test of every rule (counted once across pieces; `bothHands` with `guardGlow`; `free` against quick, pouch and Skill); a Kindled card with Glow, without, and with `kindle: false`.

## 8. Every step
- Order: baseline sims → engine, saves and tests → bots → sims and tuning → UI. A step is done when its band holds, read as §9 reads it (floors, single-piece ceilings, builds and gates), with the tuned numbers in the changelog.
- Steps 2, 3 and 4 bump `BATTLE_SAVE_VERSION` to 12, 13, 14 and `SAVE_VERSION` to 38, 39, 40; `restoreChecked` checks every new field.
- Update `docs/TECHNICAL.md`, `docs/CHANGELOG.md` (with the save format), `docs/ROADMAP.md` and the turn in `docs/GAME_DESIGN.md`.
- Run `npm test` and `npm run check:browser`; from step 2, `npm run fuzz`.
- Screenshot with `battle-shot.mjs` at 390×844 (also with three enemies and a pouch belt) and 1280×800: plates clear the bar, nothing clips, bar buttons are 44px tall or more.
- Play it by touch, mouse and keyboard.

## 9. Balance: floors, builds and gates (2026-12-08)
The aim is not even power. Every piece should be worth taking, and a player who finds pieces that work together should get **much** stronger. The bands in §5–§7 are read this way:

- **Floors.** No weapon, rider, link, legendary or card is a trap: each reaches the bottom of its band on its own. A piece at about 0 (the Glow riders today) is a bug, not a niche.
- **Single-piece ceilings stay.** One piece doesn't go past the top of its band on its own. Power comes from combining pieces, so finding the combination is the reward.
- **Builds may go far past them.** Three or more pieces aimed at one plan (a keyword, a weapon's Skill, a legendary's rule) should cut a fight's cost well beyond any one piece.
- **Gates.** A deck with no plan still loses where it should, so a build is what gets you through.
- **Discoverable.** A player can see a build coming from what they hold.

**Targets** (measured in the `--riders` lab's fights, in points of fight cost against the same tier's plain kit):

|What|Target|If not|
|---|---|---|
|A single piece|its band (riders 2–6, links 3–8, legendaries 6–15), with a standard error under a third of the band's width|below the floor: raise it or give it a keyword a build can use; above the ceiling: trim it|
|A working build (3+ pieces aimed at it)|cuts 15–30 points|under 15: strengthen the pieces that tie it together, not the parts alone|
|A strong build|over 30 is allowed; over 40 is looked at, not cut by reflex|keep it if it takes 3+ deliberate picks and can't be put together before the Mid Wilds; otherwise gate it|
|The Stair-warden|since 2026-12-20 the test of an endgame deck (the owner's call): the decks the expedition bots really bring to it win about 80%, with about half their health left (`node tools/sim/warden.mjs`); the lab's mid-game decks (built, sealed) lose; no-plan decks never win|tune the warden, not the builds|
|Elites and champions|a working build beats them; a no-plan deck often doesn't|—|
|Early fights (inner tier)|the §5 band against baseline, both ways|—|

**Discoverability**, work still to design and build:
- **Keywords join pieces.** A rider, a card and a relic that share a word (Bleed, Burn, Expose, Stagger, Focus, Ward, Glow, Follow-up) are meant to be found together. Each build below needs its keyword on at least two kinds of piece.
- **Picks lean toward what you hold.** Technique and loot picks weigh a little toward keywords already in the deck or worn, so a build can come together inside one run.
- **The screen names the link.** A card or piece that shares a keyword with something you hold says so ("works with your Rending knife"). One-time hints only; no tutorial (§3).

**Intended builds**, to tune toward. Each is in today's pieces:

|Weapon|Build|Pieces|
|---|---|---|
|Knife|Many cuts|Double Cut (Skill); Flurry, Cross Cut, A Thousand Cuts; War Cry, Set the Edge (Might counts on every hit)|
|Knife|Bleed out|Rending, Serrated; Rend, Kindled Rend, Open a Vein, Twist the Blade, Bleed It Out, Rupture|
|Knife|Find the gap|Prying, Cruel; Find the Gap, Press the Gap, Trip, Pin It Down, Watch Sign|
|Knife|Quick hands|Flick, Feint, Momentum, Surge, Read the Beast, Second Wind; the vigil, embers; the Gambler's knuckle|
|Sword|Into the crowd|Cleave (Skill); Reaping Arc, Scatter Them, Break the Line, Shower of Sparks|
|Sword|Follow-up chain|the opening; Press On, Flowing Cut, Step Back, Killing Rhythm, Echo|
|Sword|Shield wall|Bracing, Hallowed, the vigil; Shield Bash, Entrench, Bulwark, Kindled Bulwark; the Twin-wick charm|
|Sword|Might|War Cry, Set the Edge, Blood Frenzy, Song of Edges, The Vow; Keen|
|Hatchet|Stagger and smash|Heavy; Hamstring, Low Guard, Trip, Pin It Down, Scatter Them; Fell (Skill)|
|Hatchet|Finisher|Echoing (a kill gives Glow back for the next Fell); Overhead Blow, Finisher, Guard Break, Break the Line|
|Hatchet|Opened up|Hack (Bleed 1 each), Serrated; Twist the Blade, Bleed It Out, Rupture|
|Spear|Fortress|Set the Spear (Skill), the reckoning, Bracing; Plant Your Feet, Entrench, Stand Like Stone, Last Stand|
|Spear|Long reach|Reaching; Thrust, Long Reach: answered by nothing (strong against counters and the vengeful)|
|Spear|Warded|Hallowed; Stone Sign, Cairn, Hush, The Vow, Kindled Bulwark; the Storm lantern|
|Staff|Burn|Searing, Ashen; Cinder, Kindled Cinder, Kindle, Searing Brand, Flare, Ember Storm, Wildfire|
|Staff|Focus|the marks; Attune, Still Mind, Listen; Hollow Light, Storm of Threads, Resound|
|Staff|Sleep and drain|The First Verse, The Long Sleep; Siphon, Hollow Out|
|Any|The lantern|Trimmed, Bright, Echoing, embers; Kindled cards; the Storm lantern. Needs Glow to be short first (End-turn Glow only with 2 energy left: balance review)|
|Legendary|Both hands|Twin-wick charm with the vigil and the opening: Guard and Attack each turn, each feeding the next card|
|Legendary|The burning blade|Emberblade with the marks and Searing: Attack and spells that no armour or counter answers|
|Legendary|Many cards|Gambler's knuckle with quick cards and Follow-up|
|Legendary|Hold the big one|Knotted cord with Hollow Light, Last Stand, Finisher: keep two, play them when they land|

**How it is measured** (to build in the lab):
- A `--builds` table: each build above as a kit and deck against its tier's plain kit, in the `--riders` fights plus the elites it is for, with a standard error.
- The step 4 combination rows (`COMBO_ROWS`) are the first of these.
- The Stair-warden rows in the main table are the gate check. `compare.mjs` now flags a rising win rate.

**Order for the next tuning pass:**
1. Floors: the Glow economy, so the lantern pieces aren't dead.
2. Gates: the Stair-warden, and the vengeful bear's rule.
3. Single-piece ceilings.
4. Builds, the floor of the working-build band first.
5. Discoverability.
