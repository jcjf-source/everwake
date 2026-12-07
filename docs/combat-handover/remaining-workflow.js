export const meta = {
  name: 'combat-build-all-then-sims',
  description: 'Lantern Bar: finish building steps 2-4 (UI for 2, engine+UI for 3 and 4) with no balance work, then teach the bots, run sims and tune, then review and fix',
  phases: [
    { title: 'Build 2', detail: 'step 2 UI: Guard, card-limit pips, keep' },
    { title: 'Build 3', detail: 'Glow and weapon skills: engine, then UI' },
    { title: 'Build 4', detail: 'riders, links, legendaries, Kindled cards: engine, then UI' },
    { title: 'Sims', detail: 'teach bots all the new rules, run every sim, tune into the bands' },
    { title: 'Review', detail: 'five independent reviewers' },
    { title: 'Fix', detail: 'fix confirmed findings, re-verify' },
  ],
}

const SP = 'C:/Users/James/AppData/Local/Temp/claude/s/733856116326/scratchpad'
const COMMON = `You are working in the Everwake repo (c:/Users/James/repos/everwake), branch feature/combat-lantern-bar. Vanilla JS ES modules, no build. Read docs/COMBAT_OVERHAUL.md first (the approved plan; the owner has accepted all its decisions). Everything so far is uncommitted in the working tree: step 1 (section 4) is complete; step 2's engine, data, saves and tests (section 5) are complete - its report is ${SP}/step2/engine-report.md, read it for the exact action shapes, state fields, events and constants.
ORDER OF WORK, set by the owner: everything is BUILT first, with the plan's starting numbers; sims are run and numbers tuned only AFTERWARDS in a dedicated phase. So unless your task says you are in the Sims phase: do not run the balance sims (sim:battles, sim:cards, sim:holds, sim), do not tune numbers, do not compare to baselines. The one exception: the fuzz player and tests drive fights through tools/sim/policy.mjs and battleBots.mjs, so if you add or change actions, make the minimum edit there that keeps the bots playing LEGALLY (it need not play well), so \`npm test\` and \`npm run fuzz\` keep working.
House rules: pure simulation in src/systems and src/data, wording in src/ui/*Text.js; follow existing code style and comment density; light testing (meaningful tests, not exhaustive). Project policy: NO save migrations - bump versions, old saves are refused - but saves made in play must load (tests/saveFuzz.test.js, npm run fuzz ~4-5 min). Windows machine: no Python; do not kill processes you did not start; avoid complex bash heredocs. Do NOT git commit, push, stash or switch branches. These untracked paths belong to the owner's other work - never touch them: docs/CARD_ART_STYLE.md, tools/art/, tools/browser/card-frames.html, tools/browser/card-styles.html, tools/browser/mockups/. Other agents work in this same directory strictly in sequence, never at the same time as you. Your scratch files go under ${SP}/build/.
Your final message is a plain report for the orchestrator and for the agents after you: what you changed (files), exact API shapes you added, what you ran and its real result (quote failures verbatim), and anything left undone or uncertain. Do not claim something passes unless you ran it.`

const UI_VERIFY = (dir, shots) => `Verify for real: \`npm test\`; \`npm run check:browser\` (update tools/browser/check-world.mjs, perf.mjs and battle-shot.mjs so they exercise the new behaviour; never weaken a check to make it pass); screenshots via tools/browser/battle-shot.mjs at 390x844, 844x390 and 1280x800 into ${SP}/build/${dir}/ covering: ${shots}. LOOK at each with the Read tool: nothing clips or overlaps, enemy intents visible, every touch control at least 44px, numbers legible, and the turn structure obvious to a first-time player. Fix what you see and re-shoot. Update docs/TECHNICAL.md, docs/CHANGELOG.md (save format bumps included), docs/ROADMAP.md and the turn in docs/GAME_DESIGN.md. List the screenshot paths and say honestly what each shows.`

phase('Build 2')
const ui2 = await agent(`${COMMON}

YOUR TASK: the "UI" bullets of section 5 (step 2) and the UI-side tests. The engine is done; \`npm run check:browser\` currently has four failing checks that assert step 1's old 1-energy Attack - they are yours to bring up to date.
- #battle-bar becomes 2fr 1fr: Attack (free now, no energy pip) and Guard ("+N" from battle.preview; the You plate shows what you'd then take, as step 1 does). Once the bar is used both read "used" and refuse with a reason toast. Key G.
- #battle-plays: two pips for the card limit; a tap toasts the rule; quick cards visibly marked as not counting; a third card is aria-disabled with whyNot('cardLimit'). Rows at 390px: say / glow plays / bar / orb basics draw discard (leave the glow slot for step 3; do not build it); from 860px plays flanks the bar.
- Keep: #battle-keep beside End turn toggles keep mode; tapping an unplayed card marks it .is-kept; on by itself after two cards; End turn names the kept card as the plan writes it; key K. The hand fits four cards; a fresh turn shows Retain cards and the kept one.
- Text: bar events told by the weapon's verb or "Guard" (the log must no longer say "Strike"); reword lines that said "card" where the bar now counts; HINTS.fight rewritten; a one-time keep hint once two cards are played.
- Accessibility: aria-labels carry the final numbers; reduced motion respected.
${UI_VERIFY('ui2', 'one enemy; three enemies with a pouch belt; bar used and two cards played; keep mode on with a card kept')}`, { label: 'step2:ui', phase: 'Build 2' })

phase('Build 3')
const eng3 = await agent(`${COMMON}

Step 2's UI is now done too. Its report:
---
${ui2}
---
YOUR TASK: the "Rules", "Data" and "Engine" bullets of section 6 (step 3 - Glow and weapon skills) and the "Tests" bullet, with the plan's starting numbers.
- Glow 0-5, GLOW_START 2, gains (Attack, Guard, End turn with energy left, before enemies act), loss (once a round via dimmed, counters included, set even at 0 Glow; bleed and pain don't count), battleGlow events.
- Skills: skill { card, glow } on each weapon per the table (Double Cut new, Cleave rewritten with { bonus: 2, others: -1 } and a target, chop renamed fell, Set the Spear, Ashbolt new); decks per the "Cards left" column; player.weapon from battlePlayerFrom; action skill { target? } with refusals noSkill/barUsed/noGlow/noTarget, resolving through resolveCardPlay at cost 0 and skipping Twin Fang; 'skill' in BATTLE_BASICS and core/actions.js; options() lists it per target.
- battle.preview: adds you.glow; noGlow joins the lifted cost gates; preview must stay exact for skill and for Glow changes (extend tests/preview.test.js).
- Saves: BATTLE_SAVE_VERSION 13, SAVE_VERSION 39; restoreChecked validates every new field.
- Validation for the new data fields (skill on weapons, the cards outside battleCards, no exhaust).
- Bots: minimum legality only (see ORDER OF WORK). Fixed sim builds that reference chop/cleave or need a weapon must still run without throwing.
- The step-2 UI must keep working: make the smallest UI adjustment needed so nothing references removed ids (e.g. the chop card and its art key) - the full skill button and Glow pips are the next agent's job.
Run \`npm test\` and \`npm run fuzz\`; both must pass. Report the exact shapes: action, refusals, state fields, events, preview additions, constants, card ids added/renamed, and any deviation from section 6 with the reason.`, { label: 'step3:engine', phase: 'Build 3' })

const ui3 = await agent(`${COMMON}

Step 3's engine is done. Its report:
---
${eng3}
---
Step 2's UI report (the layout you are extending):
---
${ui2}
---
YOUR TASK: the "UI" bullets of section 6 (step 3).
- The bar becomes 2fr 1fr 1fr: Attack, Guard, and the weapon's Skill (name, final number on the selected enemy from battle.preview, "2 Glow" cost, or "needs 2 Glow" when short; names may wrap to two lines). Unarmed has no Skill: lay the bar out sensibly without it. Key S. Show-then-do input exactly like the other bar buttons.
- #battle-glow: five pips labelled "Glow 3 of 5"; a tap toasts the rule; a shown action marks pips .is-coming or .is-going (from preview's you.glow); End turn adds the "+1 Glow" note while energy is left. Attack and Guard show their +1 Glow.
- Text: battleGlow lines in the log; a one-time glow hint on the first gain; HINTS and the glossary updated; whyNot for noGlow/noSkill.
- cardArt.js: the chop scene becomes fell; new doubleCut and ashbolt scenes in the house style of the existing scenes.
- Anywhere outside battle that lists a weapon's cards (item text, loadout, loot popups, the wanderer picker) should also name its Attack verb and its Skill with the Glow cost, since loot excitement depends on seeing them.
${UI_VERIFY('ui3', 'the three-button bar with Glow pips at each viewport; a Skill shown (preview on plates, pips going); not enough Glow; unarmed; three enemies with a pouch belt; an item panel or loot popup showing a weapon with its Attack and Skill')}`, { label: 'step3:ui', phase: 'Build 3' })

phase('Build 4')
const eng4 = await agent(`${COMMON}

Steps 2 and 3 are fully built. Step 3 reports:
--- engine ---
${eng3}
--- ui ---
${ui3}
---
YOUR TASK: the "Rules", tables, "Card variants" and "Engine" bullets of section 7 (step 4 - loot that changes what you do) and its "Tests" bullet, with the plan's starting numbers.
- Rarity by what a piece carries; kind 'rider' / 'link' on affixes; the ten riders and four links as number rules in BATTLE_RULE_DEFAULTS / GEAR_RULES carried by battleRulesOf (rider and link rules take the highest value across pieces, not the sum); gearProblem limits (one rider, one link, a link needs a rider); gearRarity takes the piece.
- Every rule's engine behaviour exactly as the "Engine" bullets say (afflict after the counter; "past block" is damage above 0; Prying judged on block held before the strike; Heavy joins the first hit after armour; free / edge / brace flags, who may use them, cleared in beginTurn; check skips noEnergy and cardLimit for a free card; bothHands gives no Glow from any rule and a Skill still takes the whole bar).
- The five legendaries (ITEMS, legendary: true) with their rules, incl. the Emberblade (attack 3, verb Sear, skill Fell, cards slash 1, spark 2, brand 1) and drawLess in GEAR_RULES with RULE_TEXT.
- Kindled cards: the kindled field validated like plus; card action kindle: false; the three Kindled techniques.
- gearLoot.js grade weights per tier, grade floors for elites and champions, bases refuses legendaries; loot entry { legendary: true } resolved by hash in resolveGear (stair warden always; 1 in 5 in place of a champion's piece).
- battle.preview must stay exact for every rider, link, legendary rule and kindled play (extend tests/preview.test.js); short text per rider/link is the UI agent's, but give each rule a stable key the UI can look up.
- Saves: BATTLE_SAVE_VERSION 14, SAVE_VERSION 40; restoreChecked validates every new field.
- Tests: update gear.test.js and gearLoot.test.js; the one table test of every rule; Kindled with Glow, without, and with kindle: false.
- Bots: minimum legality only. Smallest UI adjustment so nothing breaks; the real UI is the next agent's.
Run \`npm test\` and \`npm run fuzz\`; both must pass. Report exact shapes: rule keys with defaults, affix ids, item ids, card ids, new state flags, new action fields, loot table changes, and any deviation from section 7 with the reason.`, { label: 'step4:engine', phase: 'Build 4' })

const ui4 = await agent(`${COMMON}

Step 4's engine is done. Its report:
---
${eng4}
---
Step 3's UI report (the bar you are extending):
---
${ui3}
---
YOUR TASK: the "UI" bullets of section 7 (step 4), plus making the new loot exciting to find and easy to read.
- itemText.js RULE_LINES: the full line for every rider, link and legendary rule; each rider and link also has a short of 10 characters or fewer.
- Bar: .battle-act__rider shows the short on the button it changes (Attack, Guard or Skill); the button's toast and aria-label give the full line; __why replaces it when refused. When a link is live this turn (free / edge / brace), the cards that would use it are visibly marked and their shown numbers already include it (they come from battle.preview).
- bothHands (Twin-wick charm): Attack and Guard both usable in one turn - the bar's "used" state must follow the engine, and show no "+1 Glow". cardsMore: three play pips. keepMore: keep two.
- Kindled cards: a card that will kindle is .is-lit and shows "-1 Glow" with its kindled numbers; #battle-kindle, shown while one is in hand, turns kindling off; Glow pips preview the spend.
- Loot and inventory: rarity colour/label by the new rarity rule everywhere a piece is shown (loot popup, inventory, loadout, shop if any, expedition summary chips); a rare+ piece's rider and link lines are prominent, a legendary gets its own distinct treatment and its rule line; names read naturally with rider prefixes and link suffixes at 390px without clipping.
- Glossary/hints for rider, link, kindled.
${UI_VERIFY('ui4', 'a rider short on the Attack button; a link live with a marked card; Twin-wick bar; a Kindled card lit and with kindling off; loot popup for a rare, an epic and a legendary; inventory showing the new rarities')}`, { label: 'step4:ui', phase: 'Build 4' })

phase('Sims')
const bots = await agent(`${COMMON}

YOU ARE IN THE SIMS PHASE. Everything in steps 1-4 is now built with the plan's starting numbers. Build reports:
--- step 3 engine ---
${eng3}
--- step 4 engine ---
${eng4}
---
The pre-overhaul balance baseline (captured before step 2's rules, with the exact command lines) is described in ${SP}/step2/baseline-report.md and its outputs are in ${SP}/step2/baseline/. An earlier agent had begun teaching the bots step 2's rules in tools/sim (that work is in the tree; tools/sim/_diag.mjs is its leftover - delete it if nothing uses it) and left scratch scripts in ${SP}/step2/ (compare.mjs etc.) you may reuse after checking them.
YOUR TASK: build the sims - teach the bots and the labs every new rule, as the "Bots and balance" bullets of sections 5, 6 and 7 specify, then run them. Do NOT tune game numbers; the next agent does that with your results.
1. Bots: fixed builds 4s -> 3s with a weapon and without cleave; keepOf(b) shared by battleBots.mjs and policy.mjs (up to KEEP + keepMore); the reader's position key gains every new state field (bar used, played, glow, dimmed, free, edge, brace); held() prices a Glow pip at 1.5 and the plain reader gets the extra pricing Glow, Focus and next.block; spam plays Attack, then attack cards, then any card until its limit, and uses the Skill whenever it can; policy.mjs guards when the shown attack beats block else attacks, ranks cards for the slot, plays only quick cards on sight, uses the Skill, learns bothHands, decides kindle. The labs print Skill presses per turn, mean energy left at End turn, and Guard/keep usage.
2. Lab rows: a Follow-up row; --gear gains a row per weapon, per rider, per link, per legendary, a bleedPlus kit and a Rend deck; sim:cards covers the Kindled cards against their bases.
3. Keep tests/simBots.test.js meaningful and green; npm test; npm run fuzz.
4. Run every baseline command with the identical command line (in parallel where the machine allows; long timeouts or background), saving to ${SP}/sims/after/, plus the new rows. Write ${SP}/sims/compare.mjs that prints, per matchup: reader turns and health lost before/after with the band verdict (turns within 1 or 15%; lost within 2 or 25%; win rate not down 5 points), the holds Restless cell (within 5 points), the spam-to-reader gap in health lost, Skill presses per neutral turn per weapon (band 20-60%), the --gear cost cut of each rider (2-6), link (3-8) and legendary (6-15) against its plain piece, and each Kindled card's worth against its base (1-1.6x). Save its output to ${SP}/sims/compare-1.txt.
Report: what the bots now do; the exact commands and files; the full band table (inside/outside and by how much); cards whose lab worth halved or fell below their rarity's median, or rose by half or passed the top quartile; anything the bots still cannot play.`, { label: 'sims:bots-and-runs', phase: 'Sims' })

const tune = await agent(`${COMMON}

YOU ARE IN THE SIMS PHASE. The bots are taught and the first full sim pass is in. Report:
---
${bots}
---
YOUR TASK: tune the game's numbers into the plan's bands, and nothing else.
Order (sections 5-7): Guard's base (3-5) and Attack (-1 or 0); then individual cards by the "Cards" rule (a card whose lab worth halved or fell below its rarity's median gets quick or a new number; one that rose by half or passed the top quartile is trimmed; a hone that only cut cost becomes a number); Follow-up bonuses; then each Skill's effect or cost (never under 2 Glow) and GLOW_START to get Skill presses into 20-60% of neutral turns and each weapon row into the band; then each rider, link and legendary rule's number, then its slots, into its cost-cut band; Kindled cards into 1-1.6x; enemy health (10% at most) last. Iterate with small seed counts for speed, then confirm with the full command lines. After every change of rule numbers keep \`npm test\` green (update tests that pin numbers) and keep card/rider/item text in step with the numbers (text is derived or hand-written in src/ui - check both).
Finish with: the full sim set rerun into ${SP}/sims/final/, ${SP}/sims/compare.mjs output saved to ${SP}/sims/compare-final.txt, \`npm test\`, \`npm run fuzz\`, \`npm run check:browser\`. Write the tuned numbers (before -> after, with the reason) into docs/CHANGELOG.md.
Report: every number changed, before and after; the final band table; everything still outside a band with your honest view of why and what it would take - do not hide misses; real results of the commands.`, { label: 'sims:tune', phase: 'Sims' })

phase('Review')
const FINDINGS = {
  type: 'object',
  properties: {
    verdict: { type: 'string' },
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['blocker', 'should-fix', 'nit'] },
      where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['severity', 'where', 'problem', 'fix'] } },
  },
  required: ['verdict', 'findings'],
}
const REVIEW_BASE = `${COMMON}

You are an independent REVIEWER of the whole Lantern Bar overhaul (steps 1-4 of the plan, all uncommitted: see git status / git diff; ignore the owner's untracked files named above). Step 1 was already reviewed and fixed; concentrate on steps 2-4 and on regressions to step 1. Do not edit source files. Find real defects with evidence (file:line, a failing command or script you ran, a screenshot you took and looked at). No style preferences. You MAY run sims for evidence. Scratch files under ${SP}/review/<your lens>/. The builders' final reports, for orientation only (verify, do not trust):
--- step 2 ui ---
${ui2}
--- step 3 ui ---
${ui3}
--- step 4 engine ---
${eng4}
--- step 4 ui ---
${ui4}
--- tuning ---
${tune}
---
`
const lenses = [
  { key: 'rules', prompt: `LENS: are the turn rules right? Throwaway node scripts playing many seeded random fights through battle.act and through the game-level applyBattleAction path, asserting the invariants of sections 5 and 6: bar at most once a turn (unless bothHands, and then no Glow from it); never more counted cards than the limit; quick, firstQuick, pouch cards, items uncounted; keep keeps exactly the named cards and costs the right draws, Retain is extra; hand size; Guard's value with every modifier; Follow-up set up by a bar Attack; Twin Fang ignores bar actions and the Skill; Glow never outside 0-5, gains and the once-a-round loss exactly as written incl. at 0 Glow and with counters; each Skill resolves as its card and refuses correctly; no strike action reachable anywhere. battle.preview equals act for EVERY option in every state incl. gated ones, and never mutates. Run npm test.` },
  { key: 'loot', prompt: `LENS: is the loot right? For every rider, link and legendary rule and every Kindled card: a script that sets up the exact situation and checks the engine does what the item's text in the UI says (read the text from itemText.js / cardFace output and compare numbers), incl. the edge cases in section 7's Engine bullets and stacking across pieces (highest, not sum). Roll many thousands of pieces per tier through rollGear / resolveGear: grade weights match the plan, floors for elites and champions hold, no rolled legendary, no piece violates gearProblem, names and ids round-trip, rarity matches content everywhere it is displayed, legendaries drop where the plan says and nowhere else. Check that every weapon obtainable in the game has a verb and a valid skill.` },
  { key: 'saves', prompt: `LENS: are saves safe? serialize -> restore round-trips mid-turn in every new state (bar used, cards played, keep pending, glow, dimmed, free/edge/brace live, kindled card in hand, every legendary worn); every new field is validated by restoreChecked - tamper each one (wrong type, out of range, impossible combination such as attacked+guarded without bothHands, glow 6, a skill card in the piles, a pouch instance in the piles) and confirm refusal, not a crash or silent acceptance; old-version saves (battle 11-13, game 37-39) are refused cleanly with the normal message; game-level saves with the new gear (riders, links, legendaries) restore. Run npm run fuzz and tests/saveFuzz.test.js; read the fuzz player to confirm it actually exercises attack, guard, skill, keep and kindled plays rather than only ending turns (count them).` },
  { key: 'balance', prompt: `LENS: is the balance claim true, and is it fun rather than solved? Rerun enough of the sims yourself (baseline outputs and command lines under ${SP}/step2/; final outputs under ${SP}/sims/final/) to check the band table independently; read ${SP}/sims/compare.mjs for errors (wrong column, averaging where per-matchup was required, rows dropped silently). Check the bots are neither sandbagged nor cheating. Hunt degenerate lines a player would find: quick-card loops; energy that never binds (mean energy left at End turn); a Skill that is always or never right; Glow that never drops or is always full; Guard or Attack strictly dominant regardless of intent (measure how often the reader picks each, by enemy intent); a rider, link or legendary that is dead or that breaks a matchup; Kindled cards strictly better than the Skill; cards now strictly dominated (list with lab worth); first-expedition starter fights too long, too easy or unwinnable. Name the numbers you would change and why.` },
  { key: 'play', prompt: `LENS: does it play right and read clearly in a real browser? Read tools/browser and drive real fights over CDP at phone 390x844 touch, landscape 844x390 touch, and 1280x800 mouse + keyboard, with several loadouts (starter knife, each other weapon, unarmed, a rider piece, a link piece, Twin-wick charm, a Kindled card in the deck). Check: three bar buttons with honest final numbers that follow the selected enemy; used/refused states toast why; Glow pips and their previews; plays pips; quick and pouch cards; keep by button and K and its auto-on; End turn label; kept and Retain cards next turn; kindle toggle; keys A G S K E 1-9 arrows Enter; drag; the log uses verbs; hints fire once; the turn never ends by itself; nothing clips or overlaps with three enemies + pouch belt at any viewport; touch targets >= 44px; reduced motion; console clean; loot popups and inventory show rarity, rider and link lines without clipping at 390px. Run npm run check:browser. Look at every screenshot you take. Then judge as a first-time player: is it obvious what to press, what Attack does and for how much, what Glow is for, and why a rare is better than a common? Report concrete confusions as findings.` },
]
const reviews = (await parallel(lenses.map(l => () =>
  agent(REVIEW_BASE + l.prompt, { label: `review:${l.key}`, phase: 'Review', schema: FINDINGS })
    .then(r => r && { lens: l.key, ...r })))).filter(Boolean)
const all = reviews.flatMap(r => r.findings.map(f => ({ lens: r.lens, ...f })))
log(`${all.length} findings from ${reviews.length} of ${lenses.length} reviewers`)

phase('Fix')
let fix = 'No findings to fix.'
if (all.length) {
  fix = await agent(`${COMMON}

YOU ARE IN THE SIMS PHASE (sims and tuning are allowed). The whole overhaul is built and tuned, and five reviewers have reported. YOUR TASK: check each finding against the code yourself (reviewers can be wrong; say so with the reason), fix every real blocker and should-fix and the cheap nits. If a fix changes rules or numbers, rerun the affected sims with ${SP}/sims/compare.mjs and keep the bands. Then verify for real: \`npm test\`, \`npm run check:browser\`, \`npm run fuzz\`; re-shoot battle screenshots (390x844: one enemy, three + pouch belt, keep mode, a Skill shown, a rider piece worn, a Kindled card; 844x390; 1280x800) and a loot popup for a rare, an epic and a legendary into ${SP}/final/ and look at them. Keep docs (TECHNICAL, CHANGELOG incl. tuned numbers, ROADMAP, GAME_DESIGN) true to the final state. Remove scratch or diagnostic files left inside the repo by earlier agents (never the owner's untracked files named above).
Report per finding: fixed / rejected (why) / left (why); then verification with real output; then the final band table; then screenshot paths.
Tuning report:
${tune}
Reviewer verdicts:
${reviews.map(r => `[${r.lens}] ${r.verdict}`).join('\n\n')}
Findings:
${JSON.stringify(all, null, 1)}`, { label: 'fix:findings', phase: 'Fix' })
}
return { ui2, eng3, ui3, eng4, ui4, bots, tune, reviews: reviews.map(r => ({ lens: r.lens, verdict: r.verdict, count: r.findings.length })), findings: all, fix }
