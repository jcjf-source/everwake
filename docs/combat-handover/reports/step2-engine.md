STEP 2 ENGINE, DATA, SAVES AND ENGINE-SIDE TESTS: BUILT. `npm test` is green (857 pass, 0 fail, exit 0) and `npm run fuzz` reports "27192 saves restored, 3858 forks played on (215.0s). No failures." `npm run check:browser` has 4 failing checks, all step-1 expectations the new rules overturn (listed under "What I ran").

## What I ran
- **`npm test`**: 857 tests, 857 pass, 0 fail (final run, after the last edit).
- **`npm run fuzz`**: "6 seeds × cautious/greedy/rusher × 4 expeditions: 27192 saves restored, 3858 forks played on (215.0s) / No failures." This ran before my last edits, which were docs, one glossary line in `src/ui/cardFace.js` and one test assertion; it was not rerun after them.
- **`npm run check:browser`**: the game loads, a fight plays, drag-to-play and End turn work, the error panel stays hidden. Four checks fail, verbatim:
  - `FAIL and costs 1 energy`
  - `FAIL the Attack button says what it needs`
  - `FAIL End turn is lit`
  - `FAIL a tap on it says why not`
  
  All four are in `tools/browser/check-world.mjs` around lines 412–428 and assert the old Attack (1 energy, "needs 1 energy"). I left that file for the UI agent.
- **Sim smoke only** (`node tools/sim/battles.mjs --seeds 3`, `node tools/sim/holds.mjs --seeds 3`): both run to completion. I did not run `sim:cards` or `sim`, and no baseline comparison was made.

## Action shapes and refusals (`battle.check` / `act`)
- **`{ type: 'attack', target }`**: refused `barUsed`, then `noTarget`.
- **`{ type: 'guard' }`**: refused `barUsed`; `badAction` if a `target` is given.
- **`{ type: 'card', index, target? }`**: adds `cardLimit`, asked after `noCard`/`noFlee` and before `noEnergy`.
- **`{ type: 'pouch', index, target? }`**: unchanged, never counted.
- **`{ type: 'endTurn', keep?: [index] }`**:
  - `badAction` if `keep` is not an array or names an index twice;
  - `noCard` for a missing index, a non-integer, or a Retain card;
  - `keepLimit` for more than `KEEP`.
  - `keep: []` is fine.
- **`keep` on any other action**: `badAction`.
- **`{ type: 'strike' }`**: now `unknownAction` from the battle; `toBattleAction` returns null for it, so the pipeline says `badAction`.
- **Pipeline form**: `battleBasic { kind: 'attack', target }`, `{ kind: 'guard' }`, `{ kind: 'endTurn', keep? }`. `keep` passes through `toBattleAction` and `fromBattleAction`.

## Rules as built
- **Attack**: a strike at `BAR.attack.bonus` (0). It is free and uncounted, and a Twin Fang passes it by. It adds to `player.struck` (so it sets up Follow-up), is countered, and meets traits.
- **Guard**: `max(1, BAR.guard.block + guardPlus + blockPlus − blockLess)`, then provokes. `guardPlus` does not touch block cards.
- **Counting**: a hand card counts unless it is `quick`, or `player.firstUsed < rules.firstQuick`.
- **Keep**: each kept card takes the place of one draw. Retain cards stay as before and still get a full draw.
- **Energy**: `energyFor` no longer adds anything on turn 1 except `− slowStart`.

## New player state
All five are in `battle.player()`, in `serialize()`, and validated on restore.
- `attacked`, `guarded`: booleans, cleared in `beginTurn`.
- `played`: counted hand cards this turn, cleared in `beginTurn`.
- `firstUsed`: how many `firstQuick` waivers the fight has used. Never cleared. Restore refuses it above `rules.firstQuick`.
- `weapon`: item id or null. `battlePlayerFrom` fills it from `inventory.equipped.weapon`; `createBattle` takes `player.weapon?` and throws if it is not a weapon.

## New and changed events
- **Bar `battleStrike`**: `{ type, card: null, bar: 'attack', verb, id, enemy, …blow, health, maxHealth }`. `verb` is `attackVerbOf(player.weapon)`, "Punch" bare-handed.
- **Bar `battleBlock`**: `{ type, card: null, bar: 'guard', verb: 'Guard', block, total }`.
- **Provoked `battleEnemyRoar` from Guard**: carries `card: null, bar: 'guard', verb: 'Guard'`.
- **`battleKeptCard { card }`**: one per kept card, emitted as the next turn begins, before the existing `battleKept`. Not emitted if the fight ends first.
- **Expedition `bestHit`**: `{ damage, card, verb? }`; `verb` is present only for a bar blow.

## `options()` shape
In this order:
1. `card` actions, each target;
2. `pouch` actions, each target;
3. `{ type: 'attack', target }` for each living enemy, then `{ type: 'guard' }`, both only while the bar is unused;
4. `use` items;
5. exactly one plain `{ type: 'endTurn' }` (no `keep`; the caller adds it);
6. `flee` if allowed.

## `preview` for the new gates
- `COST_GATES` is now `['noEnergy', 'cardLimit', 'barUsed']`.
- A gated action returns the same preview as if every price were met, plus `blocked: <the first reason check gave>`. With both the limit and energy unmet, that is `cardLimit`.
- An Attack with the bar used and nobody standing returns `{ ok: true, bare: true, numbers, blocked: 'barUsed', … }`.
- `preview({ type: 'endTurn', keep })` works; `coming` is that turn's end.
- `tests/preview.test.js` still holds for every option of the seeded fights, the new actions included.

## Constants
| Name | Value | Where |
|---|---|---|
| `BAR` | `{ attack: { bonus: 0 }, guard: { block: 4, verb: 'Guard' } }` | `src/data/battleCards.js` (replaces `BASIC_STRIKE`) |
| `BATTLE_HAND` | 4 | `src/systems/battle.js` |
| `CARD_LIMIT` | 2 | `src/systems/battle.js` (new) |
| `KEEP` | 1 | `src/systems/battle.js` (new) |
| `BATTLE_SAVE_VERSION` | 12 | `src/systems/battle.js` |
| `SAVE_VERSION` | 38 | `src/systems/persistence.js` |
| `MIN_DECK` | 5 | `src/systems/deck.js` |
| `BATTLE_BASICS` | `['attack', 'guard', 'use', 'endTurn', 'flee']` | `src/systems/battleFlow.js` |

- Rules: `firstEnergy` is renamed `firstQuick`, and `guardPlus` is new, in `BATTLE_RULE_DEFAULTS` (`src/data/relics.js`) and `GEAR_RULES` (`src/data/gearAffixes.js`).
- Gear: buckler has `rules: { guardPlus: 2 }`, ring mail `{ guardPlus: 1 }`. Every 4 in `battleCards` is 3, so the starting deck is 8 cards.

## Saves
- `restoreChecked` validates `attacked`, `guarded`, `played`, `firstUsed` and `weapon`. `weapon` must be present: null or a weapon id.
- Any numeric entry in draw, hand, discard or exhausted is refused ("battle hand holds a pouch card: they are played from the belt").
- `playCard` lost its charge-spending branch, and `inPiles`/`cardOf` are gone. The piles hold card ids only.

## Deviations and decisions of mine
- **`keepLimit`** is a new refusal for more than `KEEP` cards. Section 5 names only `noCard`; I kept `noCard` for a missing or Retain card, as specified.
- **`player.weapon`** was added now, though the plan lists it under step 3. The bar events must carry `verb`, and the battle had no other source for it. No skill or Glow was built.
- **`player.firstUsed`** is a field section 5 does not name; `firstQuick` needs a fight-long count.
- **`firstQuick` reading**: quick cards do not use a waiver; only cards that would have counted do. The literal "first n cards" would let a quick card waste it.
- **Honed Follow-up numbers**: section 2 gives only the base values (2 / 3 / 3). I dropped each honed form by the same amount, to Press On +3, Echo +4, Killing Rhythm +4.
- **`firstEnergy` renamed everywhere**: hare's foot, the quickening suffix, Wayfinder, Wind Vane, the "Ready for it" term, high ground, the flurry mastery. Their `about`/`upside` strings were reworded to match.
- **Additions for the UI agent** (not in section 5):
  - `battle.turnState()` returns `{ bar, verb, guard, played, limit, free, keep }`;
  - `handCards()` gained `quick`, `counts`, `retain`. `charges`/`maxCharges` are still there, always null.
- **Validation added**: a card's `about` says "Quick." exactly when it is `quick`, and a charged card may not be quick.
- **Docs**: I added a changelog entry and a `docs/TECHNICAL.md` section, "One button, two cards: the rules". `docs/ROADMAP.md` and `docs/GAME_DESIGN.md` are untouched.

## Minimum UI adjustments
- **`src/ui/battleText.js`**:
  - `actionOf` and `candidatesFor` send `attack`;
  - `battleAttackButton` has `cost: 0` and a label ending ", free";
  - `whyNot` gained `barUsed` ("used this turn") and `cardLimit` ("two cards played");
  - `battleStrike` and `battleBlock` lines use `e.verb` when present;
  - the high-ground pill reads "High ground · a free card".
- **`src/ui/itemText.js`**: `RULE_TEXT` for `firstQuick` and `guardPlus`; `blockPlus` now reads "from block cards and Guard".
- **`src/ui/cardFace.js`**: `KEYWORDS.Quick`.

## Left for the next agents
- **UI**:
  - No Guard button, play pips, Keep control, or `G`/`K` keys.
  - `turnIsSpent` now stays false until the bar is used.
  - `describeHint` and `HINTS` are unchanged.
  - The `'charged'` kind in `battleHandButtons` is dead.
  - `ui/battleHand.js` does not know about kept cards.
  - `expeditionText` still says "with a plain strike" and does not read `bestHit.verb`.
  - `check-world.mjs` needs the four checks above rewritten.
- **`tools/sim`**: loads and runs, but is not updated. I changed only what was needed for `tests/simBots.test.js` and `tests/saveFuzz.test.js` to import and pass: `'strike'` became `'attack'` in `battleBots.mjs` (spam's fallback) and in `policy.mjs` (`costOf` treats it as 0, `blowOf`, the strikes list).
  - No bot Guards.
  - No bot keeps a card; there is no `keepOf`.
  - The reader's position key lacks the new state.
  - Spam still plays cards before the Attack.
  - Fixed builds in `battles.mjs`, `cards.mjs`, `holds.mjs` still list 4 copies, and `battle-shot.mjs --deck` cuts 4.
  - Any sim output now is therefore not comparable to the band.
- **Tuning**: none done.

## Other notes
- Untracked files that are not mine appeared during the run: `docs/CARD_ART_STYLE.md`, `tools/art/`, `tools/browser/card-frames.html`.
- My edit scripts are in `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/step2/`; the last test output is `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/step2/test-final.txt`.

## Files changed
- **Engine and data**: `src/systems/battle.js`, `src/systems/battleFlow.js`, `src/systems/deck.js`, `src/systems/expedition.js`, `src/systems/persistence.js`, `src/core/actions.js`, `src/data/battleCards.js`, `src/data/items.js`, `src/data/gearAffixes.js`, `src/data/relics.js`, `src/data/wanderer.js`, `src/data/battleModifiers.js`, `src/data/expeditionTuning.js`
- **UI (minimum)**: `src/ui/battleText.js`, `src/ui/itemText.js`, `src/ui/cardFace.js`
- **Sim (minimum)**: `tools/sim/policy.mjs`, `tools/sim/battleBots.mjs`
- **Docs**: `docs/CHANGELOG.md`, `docs/TECHNICAL.md`
- **Tests**:
  - new tests in `tests/battle.test.js`: the bar, two cards with quick / `firstQuick` / pouch, keep, Guard's value and provoking, bar-event lines, a mid-turn save, restore refusals;
  - `tests/pouch.test.js` rewritten to the belt only;
  - updated: `tests/preview.test.js`, `tests/battleFx.test.js`, `tests/battleScene.test.js`, `tests/clarity.test.js`, `tests/deck.test.js`, `tests/elites.test.js`, `tests/gear.test.js`, `tests/guardian.test.js`, `tests/guards.test.js`, `tests/highlights.test.js`, `tests/hound.test.js`, `tests/items.test.js`, `tests/pass1.test.js`, `tests/pass2.test.js`, `tests/pass3.test.js`, `tests/progression.test.js`, `tests/sites.test.js`, `tests/spoils.test.js`, `tests/waystones.test.js`, `tests/helpers/battle.js`.