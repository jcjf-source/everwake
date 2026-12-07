STEP 3 UI: BUILT. `npm test` passes (873/873) and `npm run fuzz` reports no failures. `npm run check:browser` is NOT green: 380 ok, 4 failures, all the same "console clean" AudioContext error, one per viewport; every battle check passes in all four viewports. No sims run, no numbers tuned, nothing committed.

## What I ran
- **`npm test`**: 873 tests, 873 pass, 0 fail, after the last code edit. Output: `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/u3-test3.txt`.
- **`npm run fuzz`**: "6 seeds × cautious/greedy/rusher × 4 expeditions: 33408 saves restored, 4739 forks played on (292.1s) / No failures." It ran after the last `src/` edit; only docs and one test assertion changed afterwards. Output: `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/u3-fuzz.txt`.
- **`npm run check:browser`** (full, after the last CSS edit): "4 FAILURES", 380 ok. Log: `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/u3-check-browser.log`.
  - Each failure, verbatim (repeated two or three times on the desktop lines): `FAIL console clean LOG error The AudioContext encountered an error from the audio device or the WebAudio renderer.`
  - This is the error step 2 reported, now once per viewport instead of once per run. I touched no audio code, but I did not prove it is the machine. Rerun before calling it green.
- **Not done**: no play by hand with touch, mouse or keyboard beyond what the checks drive.

## API shapes added (`src/ui/battleText.js`, pure)
- **`battleSkillButton(battle, selected)`** → `{ card, name, about, cost, enabled, why, used, short, numbers, damage, lethal, block, sum, label }`, or `null` bare-handed.
  - `cost` is the Glow; `short` is true when the refusal is `noGlow`, and `why` is then "needs 3 Glow".
  - The number comes from `battle.preview({ type: 'skill' })` and is still shown when short.
  - Label example: "Double Cut, your weapon’s skill, 2 Glow: Strike twice. 10 damage to Wolf 2."
- **`battleGlow(battle, shown = null)`** → `{ glow, max, after, pips, label, note }`.
  - `pips` is five of `'lit' | 'coming' | 'going' | ''`, from the shown preview's `you.glow`.
  - A shown action that is blocked or bare marks nothing.
  - `label` is "Glow 2 of 5[, 3 after this]"; `note` is the rule for a tap.
- **`battleAttackButton` and `battleGuardButton`** gained `glow` (0 once used or with the lantern full); their labels end ", free, +1 Glow".
- **`battleBasicButtons`**: End turn's `text` is "End turn[ · keep Brace][ · +1 Glow]", and it has `glow` (1 while energy is left and Glow is under the maximum).
- **Source `{ kind: 'skill' }`**: `actionOf` gives `{ type: 'skill', target? }`, aimed only if the skill's card takes a target, and `null` bare-handed.
- **`whyNot(reason, cost, glow)`**: `noGlow` reads "needs n Glow" when `glow` is given, else "not enough Glow".
- **Other text**:
  - `describeBattleStatus` now has "· Glow 2/5 ·" after the bar.
  - `describeHint` reads "Cut or Guard, once, free, or Double Cut for 2 Glow." or "… free (Fell needs 3 Glow)."
  - `describeBattleRefused('noGlow')` is "Not enough Glow for your skill: Attack or Guard to gain some".
  - Log lines: "Glow +1 (3 of 5)", "Energy left over: Glow +1 (4 of 5)", "The blow dims your lantern: Glow −1 (2 of 5)", "Double Cut: 2 Glow spent (0 left)".
- **`weaponBar(id)`** (`src/ui/itemText.js`) → `{ verb, skill, glow, about, text }`, or `null` for anything that is not a weapon. `text` example: "Attack: Cut · Skill: Double Cut (2 Glow): Strike twice."
- **Hints and glossary**: `HINTS.glow` (key `glow`, given on the first `battleGlow` with a gain), `HINTS.fight` reworded, `KEYWORDS.Glow` in `cardFace.js`, and a `glow` lantern glyph in `glyphs.js`.

## DOM and CSS
- **`button#battle-glow.battle-glow`** (`__name`, `__pips` with five `i.battle-glow__pip` taking `.is-lit`, `.is-coming`, `.is-going`) is the first child of `.battle-barrow`; `.is-empty` at 0. `main.js` passes it as `el.glow`.
- **`button.battle-act--skill`** (`__name`, `__why`, `__num`, `__glow`; `data-key="skill"`, `data-short`, `data-used`) is in `#battle-bar`.
  - `#battle-bar[data-skill]` is `2fr 1fr 1fr`.
  - Bare-handed the button is `hidden` and the bar stays `2fr 1fr`.
- **Every bar button has `.battle-act__glow`**: "+1 Glow", "2 Glow" or "needs 3 Glow".
- **Layouts**:
  - Phone upright: Glow pips left and Cards pips right, over the three-button bar.
  - From 860px: Glow left of the bar, Cards right; the bar's column is 32rem, and the Glow line stands beside each number so the bar is no taller than in step 2.
  - Phone sideways: Glow over Cards over the Attack, with Guard and the skill sharing a row beneath.
- **Key S** focuses the skill; Enter does it. It is wired through the same `wire()` as Attack and Guard.

## Decisions of mine
- **Pouch belt on wide screens (1180px and up)**: it now stands at the right end of the bar's row instead of centred over the bar. At 1280×800 with three enemies the belt covered the Boar plate's intent once the bar grew; moving it leaves the plates 14px clear of the bar. Below 1180px the belt is where it was.
- **End turn shown**: the pips show the net Glow after the enemies act, so "+1 Glow" on the button can coincide with no pip marked when a blow will take it back.
- **"+1 Glow" on End turn** is worked out in `battleText.js` (energy above 0 and Glow under the maximum), not from a preview, because the end-turn preview includes the enemies' blows.
- **Wanderer picker**: it lists no gear or cards, so there was nothing to add. Weapons name their Attack and skill in the Pack (worn slot and carried cells), in a find's choice text, and in the Armory rows.
- **`describeSlot` and `bonusText`** are unchanged.

## Tools
- **`tools/browser/battle-shot.mjs`**: new flags `--weapon id|none`, `--show skill|end`, `--bar skill`, and `--map --pack a,b` (opens the Pack with those carried). It prints the skill button's text and the pips (`o` lit, `+` coming, `x` going). `--bar attack` does take an Attack; I ran it.
- **`tools/browser/check-world.mjs`**: new battle checks, none loosened.
  - Five Glow pips, their label, the 44px reach and the rule toast.
  - A shown Attack marks one pip coming, and the Attack gives 1 Glow.
  - The bar holds three buttons of 44px or more, and all three read "used".
  - End turn says "+1 Glow" exactly when energy is left and the lantern isn't full.
  - On a later turn, the skill: its label and price, S focuses it, the pips going and the plate preview, and Enter spends the Glow for no energy.
  - The fight ending before the skill can be checked is a FAIL.
- **`tools/browser/perf.mjs`**: unchanged; it opens no battle.
- **`tools/sim/*`**: untouched.

## Screenshots
All in `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/`. The battle-shot measure reported no pressed control under 44px on either phone layout; on desktop the two belt buttons are 36px tall (the mouse layout, as in step 2).

| File | What it shows | Viewed |
|---|---|---|
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-390-1-bar.png` | Glow pill (2 lit of 5) left, Cards right; Cut 5 "6 − 1 armour, +1 Glow", Guard +4 "+1 Glow", Double Cut 10 "2 Glow"; End turn "+1 Glow". Clear. | Yes (identical measures on the final re-shoot) |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-390-2-skill-shown.png` | Skill shown on wolf and boar: Wolf plate "→ 22", "−10" under it, both lit pips red (going). | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-390-3-short.png` | Hatchet: Fell greyed, 10, "needs 3 Glow". | An earlier take, where the text ran edge to edge; I tightened the letter-spacing and did not view the re-shoot |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-390-4-unarmed.png` | Punch 3 and Guard only, 2fr 1fr; Glow pips still there. | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-390-5-three-pouch.png` | Spear, three enemies, belt. "Set the Spear" wraps to two lines and the bar is 84px. Boar plate ends 14px above the belt. The Wolf's "Attacks 6" touches the Boar plate's edge, as in step 2. | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-390-6-pack.png` | Pack: Hunting knife slot with "Attack: Cut · Skill: Double Cut (2 Glow): Strike twice." in amber. Carried weapons are below the fold. | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-390-7-used.png` | After an Attack and two cards: all three bar buttons greyed "used", Glow 3, Keep lit, End turn "+1 Glow". | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-844-1-bar.png` | Left corner: Glow, Cards, Cut full width, Guard and Double Cut beneath, orb. 8px from the You plate. | Yes (identical measures on the final re-shoot) |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-844-2-skill-shown.png` | Skill shown: pips red, Wolf "→ 22". | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-844-3-short.png` | Fell "needs 3 Glow", fits. | Yes, final |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-844-4-unarmed.png` | Punch and Guard on one row. | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-844-5-three-pouch.png` | Three enemies, belt in the right corner. Clear. | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/phone-844-6-pack.png` | Pack, weapon slot with its Attack and skill. | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/desktop-1280-1-bar.png` | Glow, three-button bar, Cards in one row. | Only the take before the compact bar; final re-shoot not viewed |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/desktop-1280-2-skill-shown.png` | Compact bar, pips red, Wolf "→ 22". | Yes, final |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/desktop-1280-3-short.png` | Fell greyed, "needs 3 / Glow" on two lines beside 10. | Yes, final |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/desktop-1280-4-unarmed.png` | Two-button bar. | Yes, final |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/desktop-1280-5-three-pouch.png` | Belt at the right end of the bar row; plates 14px above the bar; all intents readable. | Yes, final |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/desktop-1280-6-pack.png` | Pack with carried Short sword "Swing · Cleave, 2 Glow" and Hatchet "Chop · Fell, 3 Glow". | Yes |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/desktop-1280-7-end-shown.png` | End turn hovered. | Not viewed; the measure printed pips unchanged ("oo...") |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui3/cards.png` | Double Cut, Ashbolt, Fell, Cleave, Slash and Spark faces side by side, for the two new scenes. | Yes |

## Left undone or uncertain
- **check:browser is not green** (the audio console error, four times).
- **No loot-popup screenshot**: a find's choice text is covered by a unit test only (`tests/clarity.test.js`: "Hatchet +2 attack · Attack: Chop · Skill: Fell (3 Glow): Strike, +5 attack."). The Armory rows are neither screenshotted nor tested.
- **The glow hint** is unit-tested through `hintsFor` only; check-world runs with hints off, so I never saw it on screen.
- **Belt between 860px and 1180px wide** is still centred over the bar; I did not shoot that width.
- **Set the Spear's button** shows "+4", the block now; the 4 next turn is only in its label.
- **No Glow effect in `battleFx`**: a gain or loss changes the pips and writes a log line, with no float or sound.
- **Bots, sims, tuning**: untouched, as ordered.
- **ROADMAP**: step 3 stays unchecked, with the screen noted as built.

## Files changed
- **UI**: `src/ui/battleText.js`, `src/ui/battlePanel.js`, `src/ui/hintText.js`, `src/ui/cardFace.js`, `src/ui/glyphs.js`, `src/ui/itemText.js`, `src/ui/inventoryPanel.js`, `src/ui/eventText.js`, `src/ui/sanctuaryPanel.js`, `src/ui/cardArt.js` (new `doubleCut` and `ashbolt` scenes), `src/main.js` (passes `glow`), `index.html`, `css/battle.css`, `css/main.css`.
- **Tools**: `tools/browser/battle-shot.mjs`, `tools/browser/check-world.mjs`.
- **Tests**: `tests/battleFx.test.js` (3 new, strings updated), `tests/items.test.js` (1 new), `tests/clarity.test.js` (1 assertion), `tests/battle.test.js` and `tests/battleScene.test.js` (strings).
- **Docs**: `docs/TECHNICAL.md` (new section "Glow and weapon skills: the screen"), `docs/CHANGELOG.md` (save format stays 39 / 13), `docs/ROADMAP.md`, `docs/GAME_DESIGN.md`.
- **Scratch**: edit scripts and logs `u3-*` under `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/`.