# Combat overhaul: where it stopped and what is left

**Written:** 2026-12-07; updated 2026-12-08 after step 4, the bots, the sims, a first tuning pass and a rules review. Steps 1–3 were merged in PR #101; step 4 and the sims are merged from `feature/combat-step4`.

The plan is [COMBAT_OVERHAUL.md](COMBAT_OVERHAUL.md) ("the Lantern Bar"). Its section numbers are used below. All its decisions are approved by the owner, including press-shows/release-does on touch, the ten `quick` cards, Ashbolt as the staff's skill, Kindled Rend at +1 Bleed, and Rending as "Bleed 2 on an enemy that isn't bleeding".

## State of the tree

| Step | Plan | Built | Tuned | Reviewed |
|---|---|---|---|---|
| 1 Honest numbers | §4 | yes | n/a (no rule change) | yes, 10 of 12 findings fixed |
| 2 One button, two cards | §5 | yes | first pass: Guard 4, Attack 0 kept; 16 of 47 rows still out of band | rules and saves only |
| 3 Glow and weapon skills | §6 | yes | Set the Spear raised; Skill 14–59% of turns by weapon | rules and saves only |
| 4 Loot that changes what you do | §7 | yes | first pass: 5 of 5 legendaries, 4 of 10 riders and 2 of 4 links in band | rules, loot and saves |

- Save versions now: `SAVE_VERSION = 40`, `BATTLE_SAVE_VERSION = 14`.
- Last verification (2026-12-08, in a Linux cloud session):
  - `npm test`: 897 pass, 0 fail (new: `tests/gearRules.test.js`, with a randomized invariant test of every step 4 rule; two step 4 fights in `tests/preview.test.js`).
  - `npm run fuzz`: no failures, after the last `src/` edit; it took Attack 331, Guard 948, Skill 1295 times and kept 2210 cards.
  - `npm run check:browser`: every battle check passes at 1280×800, 390×844 and 844×390. Two things fail, and both come from the environment: a WebGL "GPU stall due to ReadPixels" console warning (unchanged `main` gives the same warning on that machine), and 1440×900, which crashes at page load (a known cloud headless problem). The AudioContext error from James's machine did not appear there.
- What step 4 built, with its API shapes: `docs/TECHNICAL.md`, "Loot that changes what you do: the rules".
- What was tuned, what was tried and dropped, and what is still out of band (with why): `docs/CHANGELOG.md`, "Loot that changes what you do". Sim outputs of this pass are not saved in the repo: rerun with the commands below.
- Compare a rerun with the baseline: `node docs/combat-handover/compare.mjs docs/combat-handover/baseline/battles.txt new.txt` (and `--holds`).
- What each stage built, with exact API shapes and its own list of loose ends: [combat-handover/reports/](combat-handover/reports/).

## Balance review (2026-12-08)

**The aim changed (2026-12-08):** not parity, but floors for every piece and much stronger builds to discover, with gates. Read the bands through `docs/COMBAT_OVERHAUL.md` §9, which lists the intended builds and targets. Tune floors first (the Glow economy), then gates (the Stair-warden, the vengeful bear), then single-piece ceilings, then builds.

Five read-only reviewers checked the tuning pass; their merged, ranked findings are in the Everwake project (`claude/combat-balance-review.md`) and summarised under "Still out of band" in CHANGELOG. Done since: the lab and bot fixes and the Kindled revert (CHANGELOG, "Balance review fixes"). **Every sim table quoted so far predates those fixes: rerun before tuning further.** Next, in this order (each enemy change as its own A/B):

1. `npm run sim:battles -- --seeds 100`, then `node docs/combat-handover/compare.mjs docs/combat-handover/baseline/battles.txt new.txt`.
2. A/Bs: Stair-warden 170 → 187; bear 68 → 64 alone; skeleton 46 → 50 alone; one vengeful-bear rule (Guard doesn't provoke, or vengeance doesn't answer the bar Attack, or `KEPT_APART.from` 3).
3. End-turn Glow only with 2 energy left; then `npm run sim:battles -- --styles --seeds 60` (the Skill band is on the neutral bot).
4. `npm run sim:battles -- --riders` (100 seeds, with errors), and `--bot neutral`. Then: a rider not taking a number affix's place (`rollGear`), Searing weapon-only or "not burning", the knuckle's draw.
5. `npm run sim:cards -- --bots neutral --only kindledRend,rend,kindledBulwark,bulwark,kindledCinder,cinder --seeds 100`, then the full `sim:cards` parts.
6. `npm run sim:holds`, `npm run fuzz` (the policy changed), `npm run sim -- --seeds 10`.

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

Done on 2026-12-08 (one pass, 2 cores, so fewer seeds than the baseline in places):

- [x] Teach the bots: weapons in the fixed builds and no `cleave` card; `keepOf` shared and up to `KEEP + keepMore`; the reader's key with the new state; Glow priced at 1.5 (`held()` and `plainHeld`); spam and `policy.mjs` press the Skill; kindling (the reader also tries `kindle: false`).
- [x] Lab rows: `--riders` (each weapon, rider, link, legendary; a bleedPlus kit; a Rend deck; Kindled against base), and Skill, Guard, keep and energy left a turn in the main table. `tools/sim/_diag.mjs` was not in the repo.
- [x] Rerun: main table at 200 (untuned) and 100 seeds (after), holds at 200, candidates at 60.
- [~] Tune into the bands. Done: Guard/Attack tried (kept), enemy health tried (kept), Set the Spear, riders, links, legendaries, Kindled. Still open:
  - [ ] Main table: 16 of 47 rows out of band (list and reasons in CHANGELOG). The bear rows look like a bot limit (it will not take vengeance damage, so it Guards and provokes); the easier skeleton rows and the slower built-deck rows are the biggest groups.
  - [ ] The Glow riders (Trimmed, Bright, Echoing, embers) measure ~0 because the reader holds Glow at the cap; decide after a playtest whether Glow is scarce for a player, then retune them or GLOW_PRICE.
  - [ ] Prying, Reaching, Heavy low; Searing a little high (+6.8); the vigil a little high (+9.2); the opening +2.3, embers −1.5 (low).
  - [ ] Kindled Bulwark and Cinder ×2.4 their base (band 1–1.6): try 2 Glow, and measure with `npm run sim:cards -- --bots neutral --only kindledRend,rend,kindledBulwark,bulwark,kindledCinder,cinder --seeds 60`.
  - [ ] Not rerun: `--styles` (the neutral Skill rate per weapon was read from `--riders` instead), `--mastery`, `sim:cards` plain and honed, `npm run sim`.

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

- **Step 4 screen, not yet seen:** a loot popup or Armory row with a legendary. `check-world.mjs` has no step 4 checks yet. `battle-shot.mjs --gear a,b` wears pieces for a screenshot.
- **Card tags** ("−1 Glow", "−1 cost", "+3") sit top right of a card; they can be hidden by the next card in the fan, and at 844×390 they cover the rarity strip.
- **Seen on 2026-12-08:** riders and links on the bar at 1280×800 and 844×390, and the Twin-wick bar sideways (Attack still open after Guard, the Skill shut). Sideways, the Attack button had no `rider` grid area and its number sat on its name: fixed.

- **`check:browser` on the cloud machine** (2026-12-08): every check passes at 1280×800, 390×844 and 844×390 except "console clean", on a WebGL "GPU stall due to ReadPixels" warning that unchanged main gives there too.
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
