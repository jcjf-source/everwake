BASELINE CAPTURED - no source files changed

All eight baseline commands ran to completion with exit 0, on the working tree as it stood (HEAD 16eb698 plus the uncommitted Step 1 work), Node v23.3.0.

Something else was writing to the repo during the runs, though not to anything the sims read. `tools/browser/card-styles.html` and `tools/browser/mockups/` (11 jpgs) appeared untracked between 18:22 and 18:28. They are not mine. No file under `src/`, `tools/sim/` or `tests/` changed after 17:40, so the baseline is clean.

## Files and commands

Folder: `C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad/step2/baseline/`

Every command was run from `c:/Users/James/repos/everwake`, with stdout and stderr both in the file (the first lines are the npm banner). The first eight ran in parallel on a 16-thread machine, so times are wall time under that load.

| File | Exact command | Seeds | Time |
|---|---|---|---|
| `battles.txt` | `npm run sim:battles` | 200 (default) | 612s |
| `battles-styles.txt` | `npm run sim:battles -- --styles` | 200 (default) | 1717s |
| `battles-gear.txt` | `npm run sim:battles -- --gear` | 60 (default) | 228s |
| `battles-mastery.txt` | `npm run sim:battles -- --mastery` | 60 (default) | 217s |
| `cards-neutral.txt` | `npm run sim:cards -- --bots neutral` | 24 (default) | 1487s |
| `cards-neutral-honed.txt` | `npm run sim:cards -- --bots neutral --honed` | 24 (default) | 1566s |
| `holds.txt` | `npm run sim:holds` | 200 (default) | 333s |
| `expeditions.txt` | `npm run sim` | 50 × 6 expeditions × 3 strategies (default) | 3408s |

Three of the defaults run well past 10 minutes, so I also saved quicker comparable variants:

| File | Exact command | Time |
|---|---|---|
| `battles-styles-60.txt` | `npm run sim:battles -- --styles --seeds 60` | 435s |
| `expeditions-10.txt` | `npm run sim -- --seeds 10` | 615s |
| `cards-neutral-part1.txt` … `part4.txt` | `npm run sim:cards -- --bots neutral --part k/4` (k = 1..4, run together) | 285–473s each |

- **Cards in four parts:** the four part files together hold the same 94 rows as `cards-neutral.txt`, byte for byte (I diffed them sorted). So the card lab can be rerun at the default 24 seeds in about 8 minutes of wall time with no loss of comparability. Add `--honed` for the honed table; I did not run honed in parts.
- **Helpers:** `commands.txt` in the same folder logs `file | command | exit | seconds` for every run. `run.sh` is the small wrapper I used: `sh run.sh <outfile> <command...>` from the repo root.

## How to read each table

**`battles.txt`** is the main band table: 47 matchups, one row each.
- Layout: `player  enemies(tier)  | spam: won% lost turns items | reader: won% lost turns items | gap`.
- The reader's numbers are the second group of four: win rate, then health lost, then turns, then items used.
- The spam bot's are the first group of four, in the same order.
- `gap` is the last number: spam's `lost` minus the reader's. It shows `—` when either bot never wins.
- `lost` and `turns` are means over fights won only, and `lost` is net of healing. `NaN` means no wins.
- Rows with long enemy names overflow the name column and shift right, so parse by taking the last 9 numeric tokens, not by fixed columns.
- Baseline facts for the band:
  - The reader wins 100% in 35 of 47 rows.
  - The rows under 100% are:
    - `bear!enraged` mid, 98%
    - geared `bear!enraged!vengeful` mid, 0% (spam is also 0%)
    - built `bear!enraged!vengeful` deep, 42%
    - `bear!warded!wakeful` deep, 98%
    - starter `bear:guard` inner, 83%
    - geared `bear:guard` mid, 99%
    - `stairWarden`: starter 1%, upgraded 51%, geared 40%, built band2 95%, built band4 71%
  - The mean gap is 9.30 health over the 38 rows that have one.
  - Nine rows have no gap: spam never wins in eight, and neither bot wins in `geared bear!enraged!vengeful (mid)`.
  - The reader's turns run from 2.0 (adder) to 22.0 (starter against the Stair-warden, from the 1% of fights won); most are 3–10.

**`battles-styles.txt`** (and the 60-seed variant) has the same 47 rows.
- Three groups of `won% lost turns items`, in the order attacker, neutral, defender.
- There is no spam or reader column and no gap.
- The usual pattern is that `lost` falls and `turns` rises from attacker to defender.

**`battles-gear.txt`** has 10 fights by 9 kits: kit, sword+mail, inner, mid, deep, champion, inner +2, mid +2, deep +2.
- It is played by the neutral bot only.
- Each cell is `won%  cost%`. Cost is health lost plus healing used, as a share of starting health, and a loss counts as 150%.
- There are no turns here.
- The `mean cost` row at baseline reads 64, 61, 58, 49, 46, 43, 53, 36, 34%.
- The last row is each kit's average attack, defense and rule points.

**`battles-mastery.txt`** has the same 10 fights by 9 decks: none, 2, 2 honed, 4, 4 honed, 8, 8 honed, chosen 8, chosen 8 honed.
- The bot and cell format are the same as the gear table.
- The `mean cost` row at baseline reads 64, 73, 64, 77, 63, 72, 46, 59, 38%.

**`cards-neutral.txt` and `cards-neutral-honed.txt`** have 94 cards, sorted by rarity and then worth.
- Columns: `rarity  card  cost  neutral(worth turns-saved)  mean  noise`.
- Worth is the signed number straight after `cost`, in health saved a fight against the same deck without the card. With one bot, `mean` equals it.
- The `t` number is turns saved; positive means the fight ends sooner.
- The header line gives the no-card deck: neutral wins 98%, at 14.6 health and 5.8 turns a fight.
- Baseline medians and top quartiles of worth, which I computed from the files (p75 by linear interpolation):

| Rarity | n | Plain median | Plain p75 | Honed median | Honed p75 |
|---|---|---|---|---|---|
| common | 27 | −0.70 | +0.65 | +0.70 | +2.95 |
| uncommon | 34 | −0.05 | +0.80 | +2.15 | +3.33 |
| rare | 19 | −1.30 | +0.90 | +0.20 | +2.80 |
| epic | 9 | −0.40 | −0.10 | +2.20 | +2.80 |
| legendary | 5 | +3.30 | +3.40 | +4.60 | +4.70 |

- Baseline worth of the ten quick cards (plain / honed):

| Card | Plain | Honed |
|---|---|---|
| surge | +3.9 | +5.9 |
| grit | −0.0 | +2.0 |
| readTheBeast | +0.6 | +0.8 |
| secondWind | +7.4 | +7.9 |
| stab | +0.6 | +2.0 |
| flick | +1.4 | +2.1 |
| momentum | +3.6 | +4.5 |
| feint | +3.0 | +3.1 |
| catchBreath | −0.0 | +1.0 |
| foresee | −0.5 | +3.2 |

- Baseline worth of the Follow-up cards being renumbered (plain / honed): pressOn −1.4 / −0.5, echo +1.2 / +3.0, killingRhythm −0.3 / +1.6.

**`holds.txt`** is played by the reader bot only: 3 rows (inner/seasoned, mid/geared, deep/built) by 10 columns.
- Each Wake band appears twice, at 100% and at 70% starting health: Quiet, Stirring, Restless, Surging, Breaking.
- Each cell is `won% (median health lost as % of max, wins only)`. A negative number means the fight ended above its starting health because of items.
- The Restless cells are columns 5 and 6, `Restl@100` and `Restl@70`:

| Row | Restl@100 | Restl@70 |
|---|---|---|
| inner | 100% (13) | 100% (4) |
| mid | 100% (25) | 100% (13) |
| deep | 100% (19) | 100% (0) |

- All six Restless cells are at 100%, so the "within 5 points" band means none may fall below 95%.
- The only cells under 100% at baseline are mid Surging (99 / 97) and Breaking (inner 95 / 90, mid 93 / 88, deep 100 / 97).

**`expeditions.txt`** (and the 10-seed variant) has a block for each strategy: cautious, greedy, rusher.
- Each block is a table by expedition number 1–6 plus an `all` row; the `defeats` column is the share of expeditions lost. The summary lines follow the table.
- There are no per-fight turns or health here. The combat-relevant lines are `battles:`, `waystone holds:`, `fights for a held site:`, `defeat causes:` and `battles lost:`.
- Baseline at 50 seeds, `all` row:

| Strategy | Defeats | Battles | Won | Defeated | Fled | Holds won | Held-site fights won |
|---|---|---|---|---|---|---|---|
| cautious | 10% | 1147 | 1105 | 28 | 14 | 56 of 58 | 381 of 384 |
| greedy | 40% | 2526 | 2353 | 113 | 60 | 56 of 58 | 636 of 659 |
| rusher | 80% | 1933 | 1666 | 227 | 40 | 33 of 38 | 423 of 454 |

- The 10-seed variant is much noisier (60 expeditions a strategy: defeats 8% / 47% / 73%). Use it as a smoke check, and compare only against `expeditions-10.txt`.

## Left undone or uncertain

- **Timings** were taken with several sims running at once, so a run on its own will be somewhat faster. The full `npm run sim` is still roughly an hour either way.
- **Honed cards in parts:** I checked the `--part` equivalence for the plain card run only. The honed run uses the same code path, but I did not run it in parts.
- **Tests:** I did not run `npm test` or `npm run fuzz`; they were not part of this task.
- **Docs out of step with the baseline:** `holds.mjs` cites a target of about 85% for a cautious build at Restless, but the lab's Restless cells are all 100%. The plan's band is relative to baseline, so this does not block anything.