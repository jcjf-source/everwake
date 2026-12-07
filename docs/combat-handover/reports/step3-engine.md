STEP 3 ENGINE, DATA, SAVES AND TESTS: BUILT with the plan's starting numbers. `npm test` passes (869/869, exit 0) and `npm run fuzz` reports no failures; both ran after the last code edit. No balance sims compared, no numbers tuned, nothing committed. `npm run check:browser` was not run.

## What I ran
- **`npm test`**: 869 tests, 869 pass, 0 fail. Output: `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/s3-test-final.txt`.
- **`npm run fuzz`**: "6 seeds × cautious/greedy/rusher × 4 expeditions: 33408 saves restored, 4739 forks played on (244.9s) / No failures." Output: `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/s3-fuzz.txt`.
- **Sim smoke only, for crashes**: `node tools/sim/battles.mjs --seeds 2`, `node tools/sim/holds.mjs --seeds 2` and `node tools/sim/cards.mjs --seeds 1 --bots neutral` all exit 0. I read no numbers from them.

## Constants (`src/data/battleCards.js`)
| Name | Value |
|---|---|
| `GLOW_START` | 2 |
| `GLOW_MAX` | 5 |
| `SKILL_GLOW_MIN` | 2 |
| `BATTLE_SAVE_VERSION` (`src/systems/battle.js`) | 13 |
| `SAVE_VERSION` (`src/systems/persistence.js`) | 39 |
| `BATTLE_BASICS` (`src/systems/battleFlow.js`) | `['attack', 'guard', 'skill', 'use', 'endTurn', 'flee']` |
| `COST_GATES` (private) | `['noEnergy', 'cardLimit', 'barUsed', 'noGlow']` |

## Cards and weapons
- **Renamed**: `chop` → `fell` (name "Fell"; numbers and honed form unchanged).
- **New**:
  - `doubleCut` "Double Cut": `attack: { bonus: 0, hits: 2 }`, "Strike twice."
  - `ashbolt` "Ashbolt": `attack: { bonus: 6, spell: true }, loud: 1`, "A spell: 6 damage. Loud."
- **Rewritten**: `cleave` is `attack: { bonus: 2, others: -1 }`, "Strike an enemy, +2 attack, and every other, −1 attack." It now needs a target.
- **New attack field `others`**: an integer; after the target, every other living enemy is struck with that bonus. `validateBattleCard` refuses it with `all` or `splash`.
- **Weapons** (`src/data/items.js`), each with `skill: { card, glow }`:

| Weapon | Skill | Glow | `battleCards` now |
|---|---|---|---|
| `huntingKnife` | `doubleCut` | 2 | slash 3, lunge 1 |
| `shortSword` | `cleave` | 2 | slash 3, lunge 1 |
| `hatchet` | `fell` | 3 | hack 3 |
| `spear` | `setSpear` | 2 | thrust 3 |
| `ashStaff` | `ashbolt` | 2 | spark 3, lunge 2, attune 1 |

- **`skillOf(id)`** (`items.js`) returns `{ card, glow }` or null. A piece with affixes has its base's skill.
- **`validateSkill(item)`** (`battleCards.js`, run by `validateItem` for every weapon) requires:
  - exactly `{ card, glow }`;
  - a gear card that is not among the weapon's own `battleCards`;
  - no `exhaust` and no `fleeAnywhere`;
  - `glow` from `SKILL_GLOW_MIN` to `GLOW_MAX`.

## Action and refusals
- **Battle**: `{ type: 'skill', target? }`. **Pipeline**: `{ type: 'battleBasic', kind: 'skill', target? }`. `toBattleAction`, `fromBattleAction` and the `core/actions.js` doc cover it.
- **`check` order**: `noSkill` (no weapon), `barUsed`, `noGlow`, then `noTarget`. A target given to a skill that takes none (Set the Spear) is `badAction`.
- **Resolution**:
  - spends the Glow and sets `player.skilled`;
  - runs `resolveCardPlay(id, card, action, null, { bar: 'skill' })` with the card as written, never honed;
  - costs no energy;
  - a Twin Fang is neither used nor used up;
  - isn't counted (`played` and `firstUsed` unchanged) and goes in no pile;
  - gives no Glow;
  - does strike like a card: `player.struck`, counters, traits, provoking, noise.
- **`options()`** lists the skill after `guard`: once per living enemy if it needs a target, else one `{ type: 'skill' }`, and only while it passes `check`.

## State
- **Player fields**, all in `battle.player()`, `serialize()` and `restoreChecked`:
  - `glow`: 0 to 5;
  - `dimmed`: boolean, cleared in `beginTurn`;
  - `skilled`: boolean, cleared in `beginTurn`.
- **`barUsed`** is now `attacked || guarded || skilled`.
- **`turnState()`** is `{ bar, verb, guard, skill, glow, glowMax, dimmed, played, limit, free, keep }`.
  - `bar` may be `'skill'`.
  - `skill` is `{ card, name, about, glow, target }` or null bare-handed.
- **`previewOn`** accepts `{ type: 'skill' }`.

## Glow rules as built
- **Gain**: +1 on Attack, +1 on Guard, +1 at `endTurn` if `energy > 0`, given before the enemy phase. Flee gives none. Gains stop at 5.
- **Loss**: in `enemyAttack`, damage above 0 with `dimmed` unset sets `dimmed` and takes 1. Counters count. `dimmed` is set even at 0 Glow. Bleed and `pain` don't pass through `enemyAttack`, so they don't count.
- **Order within an Attack**: strike, then +1 Glow, then the counter's answer.

## Events
- **`battleGlow { type, change, total, why }`**, with `why` one of `'attack' | 'guard' | 'energy' | 'hit' | 'skill'`. The `'skill'` one also carries `card`. No event is emitted when Glow could not change (a gain at 5, a blow at 0).
- **A skill's `battleStrike`, `battleBlock` and provoked `battleEnemyRoar`** carry `card: <skill card id>` and `bar: 'skill'`, with no `verb`. So `bestHit` records the card, not a verb.

## Preview
- **`you.glow`**: Glow after the action. For End turn that is after the enemies act. In a `bare` preview it is the current Glow.
- **`noGlow`** is lifted like the other prices. The copy spends whatever Glow there is, down to 0, and reports `blocked: 'noGlow'`. With the bar used as well, `blocked` is `'barUsed'`.
- **`tests/preview.test.js`** now covers:
  - every option of four seeded fights (sword, knife with Twin Fang, spear, staff), each asserting `you.glow` and that the skill was pressed;
  - a new test for `you.glow` and a skill short of Glow.

## Saves
`restoreChecked` validates `glow` (whole, 0 to `GLOW_MAX`), `dimmed` and `skilled` (booleans), and refuses `skilled: true` with no weapon. Old versions are refused; there is no migration.

## Minimum UI changes (so nothing breaks or reads raw)
- **`src/ui/cardArt.js`**: scene key `chop` → `fell`. I added simple `doubleCut` and `ashbolt` scenes from existing helpers, because `tests/cardArt.test.js` requires a scene for every card. They are placeholders for the UI agent.
- **`src/ui/battleText.js`**:
  - `describeBattleRefused` and `whyNot` know `noSkill` and `noGlow`.
  - `describeBattleStatus` and `describeHint` say "<skill name> used" when `turnState().bar === 'skill'`; before, they would have said "Guard used".
  - `describeBattleEvent` has interim `battleGlow` lines, because an unknown event otherwise shows as the raw word "battleGlow" in the readout:
    - "Glow +1 (3 now)";
    - "Glow +1 for the energy left (4 now)";
    - "The blow dims your lantern: Glow 2";
    - "Double Cut: 2 Glow spent (0 left)".

## Deviations from section 6
- **`player.skilled`** is a field the plan doesn't name. The skill is the turn's bar action and something has to record that.
- **Constants live in `data/battleCards.js`**, not `battle.js`, because `validateSkill` needs them. `SKILL_GLOW_MIN` is an extra name.
- **Honed forms for the new cards**: `tests/battle.test.js` requires every non-charged card to be honable, so I gave them `plus` forms. These numbers are mine and unreachable in play, since the skill plays unhoned and no deck holds the cards:
  - Double Cut+ is +1 attack;
  - Cleave+ is `{ bonus: 4, others: 1 }`;
  - Ashbolt+ is 9 damage.
- **Card costs**: Double Cut and Ashbolt cost 1 and Fell keeps 2, as cards. The skill ignores the cost.
- **`battleGlow` with `why: 'skill'` carries `card`**; the plan lists only `{ change, total, why }`.
- **`turnState()` additions** (`skill`, `glow`, `glowMax`, `dimmed`) are for the UI agent and not in the plan.
- **Flee**: no end-of-turn Glow. A parting blow can still dim the lantern, which has no effect since the fight is over.

## Bots and sims
- **Untouched**: `tools/sim/*`. No action was changed, and the bots stay legal.
  - Spam and `policy.mjs` pick by type, so they never press the skill.
  - The reader walks `options()`, so it can press it, legally. Its position key does not yet hold `glow`, `dimmed` or `skilled`.
- **Fixed sim builds**: no weapon, so no skill, and Cleave is still in them as a card (valid, now targeted). `start()`, `holds.mjs` and `wearing()` pass no weapon.
- **Not done**: `held()` pricing, lab columns, weapon rows.

## Left undone or uncertain
- **The skill cannot be pressed on screen**: no skill button, no Glow pips, no `S` key, no `glow` hint, and End turn does not say "+1 Glow". Glow shows only in the log lines above.
- **Item text** does not show a weapon's skill anywhere.
- **`npm run check:browser`** was not run. Step 2 reported it failing on an audio-device console error. I changed deck contents and added events, so it wants a run by the UI agent.
- **`tools/browser/battle-shot.mjs`** is untouched; its `--bar` flag still takes the first bar option.
- **`docs/ROADMAP.md`** leaves step 3 unchecked, with a note of what is built.

## Files changed
- **Engine and data**: `src/systems/battle.js`, `src/systems/battleFlow.js`, `src/systems/persistence.js`, `src/core/actions.js` (doc only), `src/data/battleCards.js`, `src/data/items.js`
- **UI (minimum)**: `src/ui/battleText.js`, `src/ui/cardArt.js`
- **Tests**:
  - `tests/battle.test.js`: five new tests (Glow gain and cap; Glow loss; skill data; refusals; each skill with Twin Fang and a mid-turn save), restore refusals, a weapon in the fuzz, and older tests adjusted for Glow events and the new Cleave;
  - `tests/preview.test.js`;
  - `tests/battleScene.test.js`: the skill through the pipeline, the mappings, refusals.
- **Docs**: `docs/TECHNICAL.md` (new section "Glow and weapon skills: the rules"), `docs/CHANGELOG.md`, `docs/ROADMAP.md`, `docs/GAME_DESIGN.md`
- **Scratch**: edit scripts and logs under `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/` (`s3-*.txt`, `p*.mjs`, `t*.mjs`, `d*.mjs`)