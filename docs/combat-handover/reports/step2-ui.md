STEP 2 UI: BUILT. `npm test` is green (860/860) and `npm run fuzz` reports no failures. `npm run check:browser` passed in full twice mid-task, but every run since the last small fixes has one failure, "console clean", from an AudioContext device error that I believe is the machine's audio and not the code (evidence below). No sims run, no numbers tuned, nothing committed.

## What I ran
- **`npm test`**: 860 tests, 860 pass, 0 fail (after the last code change).
- **`npm run fuzz`**: "6 seeds × cautious/greedy/rusher × 4 expeditions: 32012 saves restored, 4542 forks played on (233.2s) / No failures." Started after the last code edit; only docs changed afterwards.
- **`npm run check:browser`**:
  - Two full runs: "ALL CHECKS PASSED", 332 ok, exit 0. These were before the last fixes (End turn's separator span, Keep's pressed style, the desktop grid row, shorter toasts, phone pile 42 → 44px, no lift on a kept card).
  - Two full runs after those fixes: 331 ok and one failure each, verbatim: `FAIL console clean LOG error The AudioContext encountered an error from the audio device or the WebAudio renderer. | LOG error The AudioContext encountered an error from the audio device or the WebAudio renderer.`
  - Every battle check passes in all four viewports in those runs.
  - The failure follows whichever viewport runs first: `VIEWPORT=phone-390` alone fails the same way (82 ok, 1 failure), and so does `VIEWPORT=desktop-1280` alone.
  - Probe (`C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/audio-probe.mjs`): on `about:blank`, an AudioContext made after a real click reads `running` but its `currentTime` is still 0.00 after 12 seconds. The probe itself logged no error, so this is suggestive, not proof.
  - Nothing I changed touches audio. Please rerun `npm run check:browser` once the machine's audio is back before trusting it as green.
  - Logs: `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/check-browser.log` and `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/check-browser-2.log`. The second is the complete failing full run; the first is another failing run whose foot was not recorded cleanly. The two passing runs' output was not kept.
- **Not done**: no play by hand with touch, mouse or keyboard beyond what the checks drive.

## Files changed
- **UI**: `src/ui/battleText.js`, `src/ui/battlePanel.js`, `src/ui/battleHand.js`, `src/ui/hintText.js`, `src/ui/expeditionText.js`, `src/ui/cardFace.js` (one glossary line), `index.html`, `src/main.js` (passes `plays`), `css/battle.css`, `css/polish.css`.
- **Data wording only**: `src/data/enemies.js`, `src/data/elites.js`, `src/data/battleModifiers.js`.
- **Tools**: `tools/browser/check-world.mjs`, `tools/browser/battle-shot.mjs`. `tools/browser/perf.mjs` opens no battle, so it is unchanged. `tools/sim/*` untouched (no action was added or changed).
- **Tests**: `tests/battleFx.test.js` (3 new), `tests/battleScene.test.js`, `tests/parry.test.js` (strings updated).
- **Docs**: `docs/TECHNICAL.md` (new section "One button, two cards: the screen"), `docs/CHANGELOG.md`, `docs/ROADMAP.md`, `docs/GAME_DESIGN.md`. No new save format bump; the changelog keeps the engine's 38 / 12.

## API shapes added (`src/ui/battleText.js`, all pure)
- `battleGuardButton(battle)` → `{ verb: 'Guard', enabled, why, used, block, label }`. Label example: "Guard: +4 block, 8 would then get through, free".
- `battleAttackButton` gained `used` (true when the refusal is `barUsed`); `cost` stays 0.
- `battlePlays(battle)` → `{ played, limit, free, label, note }`. Label: "Cards: 1 of 2 played[, 1 more free]". Note: "Up to 2 cards a turn: 1 played. Quick cards, pouch cards and items don't count."
- `keepDue(battle)` → boolean: the turn's cards are played and a non-Retain card is in hand.
- `keepToggled(battle, kept, index)` → `{ kept, why }`. A Retain card is refused with "it stays in hand anyway (Retain)"; the same index again lets it go; one over `turnState().keep` drops the oldest.
- `battleKeepButton(battle, { on, kept })` → `{ kind: 'keep', text: 'Keep', enabled, armed, why, label }`; `why` is "no card to keep".
- `battleHandButtons(battle, selected, kept = [])` adds `quick`, `counts`, `kept`, `flag` ('Kept' | 'Quick' | 'Uncounted' | ''). The label gains "(doesn't count towards your cards this turn)" and "(kept for next turn)".
- `battleBasicButtons(battle, pending, kept = [])`: End turn's `text` becomes "End turn · keep Brace" and its label "End turn, keeping Brace: …".
- **Sources**: `{ kind: 'guard' }`, `{ kind: 'endTurn', keep?: number[] }` (`actionOf` adds `keep` only when non-empty), `{ kind: 'keep' }` (no battle action).
- **Other text**:
  - `describeBattleStatus` now reads "Turn 1 · Energy 3/3 · Cards 0/2 · Cut or Guard ready · Health …" ("Guard used" / "Cut used" after).
  - `describeHint` is rewritten.
  - `describeBattleRefused` knows `barUsed`, `cardLimit`, `keepLimit`.
  - `battleKeptCard` reads "You kept Brace".
  - The null-card fallback name is "Attack", not "Strike".
- **Hints**: `HINTS.fight` rewritten; `HINTS.keep` added. `hintsFor(events, battle)` adds `keep` whenever events are non-empty and `keepDue(battle)`.
- **`reportHighlights`**: a bar blow's note is "with a Chop" (from `bestHit.verb`); with no verb it stays "with a plain strike".
- **DOM**:
  - `.battle-barrow` wraps `button#battle-plays.battle-plays` (`__name`, `__pips` holding `i.battle-plays__pip[.is-spent]`, `__free`) and `#battle-bar`.
  - `#battle-bar` holds `button.battle-act--attack` (`__name`, `__sum`, `__why`, `__num`; the cost pip is gone) and `button.battle-act--guard` (`__name`, `__why`, `__num`). Both get `data-used` once the bar is used.
  - `button#battle-keep` (`data-kind="keep"`, `aria-pressed`) sits in `#battle-basics`, whose `data-count` is now 3 or 4.
  - End turn has `.battle-basic__sep` (hidden) and `.battle-basic__more`.
  - Cards get `.is-kept`, `.is-retain` and `span.battle-card__flag[data-flag]`; the stage gets `.is-keeping`.
- **Panel handler**: `el.plays` is new. Keys G (Guard) and K (Keep) focus; Enter does.
- **`battle-shot.mjs` flags**: `--bar attack|guard`, `--cards n` (both in Node), `--keep` (in the page), `--show guard`. It also prints `guard`, `plays`, `keep`, `end` and a `small` list of pressed controls under 44px.

## Behaviour decisions of mine
- **Keep, pressed**: the next tap on a card marks it, then keeping turns itself off, since one card is the limit. Press Keep and tap the card again to let it go.
- **Keep, by itself after two cards**: a tap marks only a card that can no longer be played. A Quick card still plays on a tap, because it is still legal. A drag always plays.
- **A kept card that is then played** is unmarked.
- **"Uncounted"** is the flag on a card that a `firstQuick` waiver frees; the plan names no word for it.
- **A kept card** gets a gold edge and a "Kept" flag but is not lifted. I tried lifting it and it covered End turn on a phone.
- **Plays pips**: lit means still to play, hollow means spent. Visually 28px tall on a phone; the hit area reaches 44px upward through `::before`, and check-world verifies that with `elementFromPoint`.
- **Phone basics**: Flee and Keep (and Use item when present) share a row above a full-width End turn. On a phone held sideways Flee and Keep share a row; on desktop they stack as Flee, Keep, End turn.
- **Data strings reworded** as the plan asks: Thick hide, Scatter and Vengeful now say "strike on it"; Provoked and Broken walls name Guard.
- **`tests/parry.test.js`**: with 0 energy the parry hint is now still said, because the Attack is free. It goes silent only once the bar is used too.

## check-world battle checks now
- The Attack is free.
- Both bar buttons are at least 44px, read "used" after use, and toast "Guard: used this turn" / "Cut: used this turn".
- The pips: their label, the 44px reach, and the rule toast.
- Two cards fill both pips; a third card is `aria-disabled` with "(two cards played)".
- The turn waits; End turn is lit.
- `#battle-keep` is pressed by itself and at least 44px.
- A tap marks `.is-kept`; End turn reads "End turn · keep Sidestep"; the new hand is four cards with the kept one first.
- G focuses Guard, and the You plate reads "12 coming → 8"; Enter gives +4 block for no energy; the bar is then used; K focuses Keep.
- If the fight ends before these can run, that is a FAIL, not a skip.

The four stale step-1 checks were replaced by these, not loosened. I added one 700ms wait before the "says why not" taps, because input is ignored during the hit pause.

## Screenshots
All in `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/`, final versions. I looked at 10 of the 13; the three I did not view are named in their rows below.

| File | What it shows |
|---|---|
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-390-1-one.png` | One wolf. Rows: "CARDS ◆◆" pips right-aligned (Glow slot empty at left), Cut 5 "6 − 1 armour" and Guard +4, then orb / Flee, Keep over End turn / piles, four cards. Plates well clear. I viewed the first shoot; the final file differs only in the 44px piles. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-390-2-three-pouch.png` | Wolf, boar, crows with a two-card belt. Intents all visible; the Boar plate ends about 11px above the belt. Plates are 65px wide and the Wolf's "Attacks 6" touches the Boar plate's edge (as in step 1). |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-390-3-used.png` | Guard used, two cards played. Both bar buttons greyed and reading "used", both pips hollow, Keep lit gold, End turn lit, the two remaining cards edged with a dashed gold line. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-390-4-keep.png` | Slash marked: "KEPT" flag, End turn reads "End turn / keep Slash", toast "Slash: kept for next turn." Keep is not lit here, because keeping turns off after the mark. Despite the `--bar attack` flag this shot shows the bar used by Guard with a Brace played: the tool took the first bar option, not the one asked. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-390-5-quick.png` | Extra: Momentum and Feint wearing the teal "QUICK" flag. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-844-1-one.png` | Sideways phone, one wolf. Pips over the bar over the orb in the left corner; Flee and Keep side by side over End turn on the right. Nothing overlaps. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-844-2-three-pouch.png` | Three enemies, belt in the right corner. Clear. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-844-3-used.png` | Used state with Keep lit and dashed cards. Clear. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/phone-844-4-keep.png` | Kept card. The transient toast lies over the lowest status chips of the You and Boar plates. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/desktop-1280-1-one.png` | Not viewed. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/desktop-1280-2-three-pouch.png` | Bar centred over the hand with the pips to its right. The Boar plate's lower border overlaps the belt's Whirlwind button by about 7px; its intent text is clear. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/desktop-1280-3-used.png` | Used state. Clear. |
| `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/build/ui2/desktop-1280-4-keep.png` | Kept card. The toast touches the You plate's foot. |

Measured by battle-shot in the final shoot: no pressed control under 44px on either phone layout. On desktop the two belt buttons are 36px tall, which is the mouse layout.

## Left undone or uncertain
- **check:browser is not green as of the last run** (the audio console error above).
- **Desktop, three enemies with a belt**: the ~7px plate-border overlap. I changed nothing in that row's height, so I believe it predates this step, but I did not confirm that against step 1.
- **Toasts over plates**: in the sideways-phone and desktop keep shots the 4-second toast lies over the foot of the plates. I shortened the keep toasts to one line but did not move the toast.
- **The keep hint** is unit-tested through `hintsFor` only. check-world runs with hints off, so I never saw it on screen or checked where it docks.
- **`battle-shot.mjs --bar`** takes the first bar option the engine lists, not the one named, so `--bar attack` produced a Guard in the keep shots. No screenshot covers an Attack-used state at any viewport, and the tool wants a one-line fix before the next agent uses that flag.
- **Glow slot**: only the empty `glow` grid area on a phone and the empty first column of `.battle-barrow` from 860px. Nothing built.
- **Dead code left**: the `'charged'` kind in `battleHandButtons` and `charges` on hand cards.
- **Bots, sims, tuning**: untouched. `tools/sim` is as the engine agent left it (no Guard, no `keepOf`).
- **ROADMAP**: step 2 stays unchecked, with a note of what is built and what remains.