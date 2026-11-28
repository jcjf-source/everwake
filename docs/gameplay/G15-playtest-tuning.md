# Task G15 — Simulation and tuning pass

> Was G11 before the rework (2026-11-28). It has been rewritten for stamina, fatigue and charged cards.

## Objective
Check that the loop gives the intended "turn back or push on" tension, and tune the numbers in the tuning module, the threat table, the tiers and the card data. See `EXPEDITION_REWORK.md` §8.

## Scope
- **Simulation script** (`tools/sim/expeditions.mjs`, Node, no browser; it doesn't exist yet): plays seeded expeditions and runs of several expeditions through the real turn pipeline, with simple strategies:
  - **cautious:** turns back when the Home estimate is above 60% of the stamina expected at the next dawn;
  - **greedy:** turns back at 90%;
  - **frontier-rusher:** heads for the Deep Frontier.

  Battles are played by a simple policy: charged cards when a strike can kill or a heal is needed, else gear cards, else the basic actions. Between expeditions the policy buys upgrades and crafts cards. Run it across about 50 seeds. Report the median nights survived, hexes mapped, new hexes per day, the deepest tier reached, the defeat rate and its causes (battle or hunger), charges left at the end of each expedition, and insight per expedition.
- **Targets** (`EXPEDITION_REWORK.md` §8; adjust if playtests suggest better ones):
  - day 1 covers the walked ground near home without tedious stops;
  - early on, a cautious player turns home around night 3–4, and later with Endurance and more walked ground;
  - charges are scarce by day 3, and no fight is unwinnable or unfleeable with gear and basics alone;
  - a cautious player is rarely defeated; a greedy one sometimes is.
- **Tune only values** (stamina, fatigue, action costs, ambush odds, threat steps, hunger penalty, tier thresholds and bonuses, charges, pouch size, craft costs, upgrade costs). Don't change rules in this task. If a rule needs to change, write it up as a proposal.
- **Manual playtest:** at least three full expeditions in the browser on desktop and portrait phone sizes (landscape phone is left to Task 14, README decision 13), including a death and a return with crafting. Write down where it felt good and where it felt bad.
- Record the final values and the reasons for them in `docs/TECHNICAL.md`. Close every *draft* mark in `EXPEDITION_REWORK.md`, and change its status to **Built**.

## Acceptance
The sim script runs from one npm command and gives repeatable output. The chosen values meet the targets, or the report explains why not. Notes from the manual playtests are recorded. Tests and the browser check pass with the final values.
