# Combat overhaul: where it stopped and what is left

**Written:** 2026-12-07; updated 2026-12-07 after step 4 was built. Steps 1–3 are merged to main (PR #101). Step 4 is on branch `feature/combat-step4` (from main at `b7f189e`), one commit, not pushed: it was handed over as a patch.

The plan is [COMBAT_OVERHAUL.md](COMBAT_OVERHAUL.md) ("the Lantern Bar"). Its section numbers are used below. All its decisions are approved by the owner, including press-shows/release-does on touch, the ten `quick` cards, Ashbolt as the staff's skill, Kindled Rend at +1 Bleed, and Rending as "Bleed 2 on an enemy that isn't bleeding".

## State of the tree

| Step | Plan | Built | Tuned | Reviewed |
|---|---|---|---|---|
| 1 Honest numbers | §4 | yes | n/a (no rule change) | yes, 10 of 12 findings fixed |
| 2 One button, two cards | §5 | yes (engine, saves, tests, UI) | **no** | **no** |
| 3 Glow and weapon skills | §6 | yes (engine, saves, tests, UI) | **no** | **no** |
| 4 Loot that changes what you do | §7 | yes (engine, saves, tests, UI) | **no** | **no** |

- Save versions now: `SAVE_VERSION = 40`, `BATTLE_SAVE_VERSION = 14`.
- Last verification (2026-12-07, after step 4's UI, in a Linux cloud session):
  - `npm test`: 896 pass, 0 fail (new: `tests/gearRules.test.js`; two step 4 fights in `tests/preview.test.js`).
  - `npm run fuzz`: no failures, after the last `src/` edit.
  - `npm run check:browser`: every battle check passes at 1280×800, 390×844 and 844×390. Two things fail, and both come from the environment: a WebGL "GPU stall due to ReadPixels" console warning (unchanged `main` gives the same warning on that machine), and 1440×900, which crashes at page load (a known cloud headless problem). The AudioContext error from James's machine did not appear there.
- What step 4 built, with its API shapes: `docs/TECHNICAL.md`, "Loot that changes what you do: the rules".
- Every number in steps 2 and 3 is the plan's starting value. Fights may be too easy or too hard until the sims phase is done.
- What each stage built, with exact API shapes and its own list of loose ends: [combat-handover/reports/](combat-handover/reports/).

## Order of work

The owner asked for this order: **build everything first, then build and run the sims, then review.** No balance sims or tuning while building. The one exception: the save fuzz and some tests drive fights through `tools/sim/policy.mjs` and `battleBots.mjs`, so each build step must keep the bots playing legally.

## Left to do

### 1. Build step 4 (§7)

Built 2026-12-07. Deviations from §7:

- The Storm lantern gives a Brace (every off-hand piece gives a card) and 1 defense.
- A legendary can't be tempered, and salvages like a piece with six levels. Tempering adds number affixes only.
- `player.handPlays` (hand cards this turn, for embers) is a field the plan doesn't name. Embers counts the energy actually paid (a vigil-free card pays 0).
- Links wait for a card that can use them: `edge` for a striking non-spell card, `brace` for a block card. A card in between doesn't use them up.
- `options()` doesn't list `kindle: false` variants; the bots will need to add them.
- The Kindle switch reads "Kindle" and dims when off (state in `aria-pressed`). Card tags sit top right.
- A refused third card now says "the turn's cards are played" (true under the Gambler's knuckle too).
- Shorts chosen: `+Bleed 2`, `+Burn 2`, `Expose 1`, `reach`, `+2 stagger`, `+2 if bare`, `+Ward 1`, `+1 Glow`, `+1 start`, `kill +1`, `next free`, `next +2`, `2nd +Glow`, `next +3 bl`. Rename freely; ≤10 characters.



- [x] Rarity by what a piece carries; `kind: 'rider' | 'link'` on affixes; `gearProblem` limits; `gearRarity` takes the piece.
- [x] The ten riders and four links as number rules (`BATTLE_RULE_DEFAULTS`, `GEAR_RULES`), highest value across pieces, not the sum.
- [x] Engine behaviour of each rule as §7 "Engine" says (`free`, `edge`, `brace` flags; `bothHands`).
- [x] The five legendaries, including the Emberblade and `drawLess`.
- [x] Kindled cards: the `kindled` field, `kindle: false` on the card action, the three Kindled techniques.
- [x] `gearLoot.js`: grade weights per tier, grade floors for elites and champions, legendary drops (stair warden always; 1 in 5 for a champion's piece).
- [x] `battle.preview` stays exact for every new rule (extend `tests/preview.test.js`).
- [x] Saves to 40 and 14; `restoreChecked` validates every new field.
- [x] Tests: `gear.test.js`, `gearLoot.test.js`, one table test of every rule, Kindled with Glow / without / `kindle: false`.
- [x] UI: `RULE_LINES` and a `short` (10 characters or fewer) per rider and link; `.battle-act__rider` on the bar; live links marked on cards; Twin-wick bar, three play pips, keep two; `.is-lit` and `#battle-kindle`; rarity, rider and link lines in loot popups, the Pack, the Armory and summary chips.
- [x] Docs: TECHNICAL, CHANGELOG (save format), ROADMAP, GAME_DESIGN.

### 2. Build the sims, run them, tune (§5, §6, §7 "Bots and balance")

- [ ] Teach the bots. Step 4 left `tools/sim` alone apart from the bots staying legal (the fuzz passes). `tools/sim` is only partly updated: an earlier agent was stopped midway through teaching step 2's rules, so treat what is there as unverified. Still needed:
  - fixed builds with 3 copies, a weapon, and no `cleave`;
  - `keepOf(b)` shared by `battleBots.mjs` and `policy.mjs`;
  - the reader's position key holding the new state (bar used, `played`, `glow`, `dimmed`, `skilled`, and step 4's `free`, `edge`, `brace`);
  - `held()` pricing a Glow pip at 1.5, and the plain reader's `extra`;
  - spam: Attack, then attack cards, then any card, and the Skill whenever it can;
  - `policy.mjs`: Guard when the shown attack beats block, else Attack; rank cards for the slot; quick cards on sight; use the Skill; `bothHands`; kindling.
- [ ] Lab rows: Follow-up; `--gear` rows per weapon, rider, link and legendary; a `bleedPlus` kit; a Rend deck; Kindled cards against their bases. Labs print Skill presses a turn, energy left at End turn, Guard and keep usage.
- [ ] Delete `tools/sim/_diag.mjs` (an agent's leftover) if nothing uses it.
- [ ] Rerun the baseline commands with identical command lines and compare. The baseline was captured before any rule change and is saved in [combat-handover/baseline/](combat-handover/baseline/); its README gives the exact command for each file, run times, and how to read each table.
- [ ] Tune into the bands, in this order: Guard (3–5) and Attack (−1 or 0); individual cards by §5's "Cards" rule; Follow-up; each Skill's effect or cost (never under 2 Glow) and `GLOW_START`; riders, links and legendaries; Kindled cards; enemy health (10% at most) last.
- [ ] Bands:
  - per matchup, the reader's turns within 1 turn or 15% and health lost within 2 or 25% of baseline; no win rate down 5 points;
  - `sim:holds` Restless cell within 5 points;
  - the spam-to-reader gap in health lost no smaller on average;
  - Skill pressed on 20–60% of neutral turns, per weapon;
  - `--gear` cost cut against the plain piece: riders 2–6, links 3–8, legendaries 6–15;
  - a Kindled card worth 1–1.6 times its base.
- [ ] Write the tuned numbers (before, after, why) into CHANGELOG.

### 3. Review and fix

Steps 2 and 3 have had no independent review. Five lenses were planned:

- [ ] **Rules:** random seeded fights asserting the turn invariants; `preview` equals `act` for every option.
- [ ] **Loot:** each rider, link, legendary and Kindled card does what its text says; thousands of rolls per tier match the plan.
- [ ] **Saves:** round-trips in every new state; each new field tampered and refused; old versions refused cleanly; the fuzz player really presses Attack, Guard, Skill and keep.
- [ ] **Balance:** rerun the sims independently; hunt degenerate lines (quick-card loops, energy that never binds, a Skill that is always or never right).
- [ ] **Play:** real browser at 390×844 touch, 844×390 touch and 1280×800 mouse and keyboard; judge it as a first-time player.

Then fix what is confirmed, and finish with `npm test`, `npm run check:browser` and `npm run fuzz` all green.

### 4. Finish

- [ ] Tick steps 2–4 in ROADMAP once tuned (they are noted as built but left unchecked).
- [ ] Play it by hand by touch, mouse and keyboard. Everything so far was checked in a headless browser with touch emulation, never on a real phone.
- [ ] Commit, push and open the PR when the owner asks. Decide then whether `docs/combat-handover/` and this file are kept or deleted.

## Open questions and known loose ends

- **Step 4 screen, not yet seen everywhere:** only phone 390×844 was screenshotted with riders (`battle-shot.mjs --gear a,b`). Not seen: the rider line on a bar button with both a rider and a link at 844×390 and on desktop (it now wraps to a second line and makes the bar taller), the Twin-wick bar, a Kindle switch with four other basics on a sideways phone, a loot popup or Armory row with a legendary. `check-world.mjs` has no step 4 checks yet.
- **Card tags** ("−1 Glow", "free", "+2") sit top right of a card and can be hidden by the next card in the fan.

- **The audio console error.** `check:browser` fails "console clean" on an AudioContext device error, once per viewport. The count varies between runs of the same code (four in one run, one in the next: 383 ok, 1 failure), which points at the machine but does not prove it. It first appeared during step 2's UI work; no agent touched audio code, and none proved whether it is the machine or the branch. First thing to do: run `npm run check:browser` on a clean checkout of main on the same machine.
- **Battle log wording.** Confirm the log uses the weapon's verb everywhere; `expeditionText` said "with a plain strike" and did not read `bestHit.verb` when last checked.
- **Screen readers.** An enemy plate's "→ 43" preview is not in its aria-label.
- **Toasts** can lie over the foot of the enemy plates on a sideways phone and on desktop.
- **Desktop, three enemies with a pouch belt:** a ~7px plate-border overlap was seen in step 2 and not traced; the belt between 860px and 1180px wide was not screenshotted after step 3 moved it.
- **Hints.** The one-time `keep` and `glow` hints are unit-tested only; nobody has seen them on screen (`check-world` runs with hints off).
- **Set the Spear's button** shows "+4" (the block now); the 4 next turn is only in its label.
- **No effect for Glow** in `battleFx`: a gain or loss changes the pips and the log, with no float or sound.
- **Dead code:** the `'charged'` kind in `battleHandButtons`, and `charges` on hand cards.
- **Honed forms of the skill cards** (Double Cut+, Cleave+, Ashbolt+) exist only to satisfy a test and cannot be reached in play.
- **Not screenshotted or tested:** the Armory rows and a loot popup showing a weapon's Attack and Skill.

## Do not touch

These untracked files are the owner's separate card-art work and are not part of this overhaul: `docs/CARD_ART_STYLE.md`, `tools/art/`, `tools/browser/card-frames.html`, `tools/browser/card-styles.html`, `tools/browser/mockups/`.

## Picking it up with Claude Code

- [combat-handover/remaining-workflow.js](combat-handover/remaining-workflow.js) is the workflow script that was running when work stopped. Its stages from "Build 4" onward (step 4 engine, step 4 UI, sims, tuning, five reviewers, fix) hold the full prompts for everything in "Left to do".
- Its scratch paths point at a temporary folder that may no longer exist. Before reusing it, point the baseline at `docs/combat-handover/baseline/` and the reports at `docs/combat-handover/reports/`, and drop the stages already done ("Build 2", "Build 3").
- The three combat mockups the design was chosen from: https://claude.ai/artifact/BaV6RshEgs2vK1pc3hnDwT (A, the Lantern Bar, with B's turn limit).
