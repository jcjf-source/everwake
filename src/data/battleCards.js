/**
 * Battle cards. Gameplay data only: the rules are in src/systems/battle.js,
 * the run deck in src/systems/deck.js.
 *
 * There are three kinds:
 *  - **Gear cards** come with what is worn: each weapon and armor in
 *    src/data/items.js lists the cards it gives (`battleCards: { id: count }`).
 *    They never run out. A weapon's **skill** (`skill: { card, glow }` there)
 *    is a gear card too, but one no deck holds: it is played from the bar,
 *    for Glow (GLOW_START) and no energy (systems/battle.js).
 *  - **Techniques** are picked up during an expedition (one of three after
 *    each fight won, systems/deck.js) and are lost when it ends. Which ones
 *    can turn up is permanent: `game.progress.techniques`, starting with
 *    TECHNIQUES_START and widened by what is learned in the world. They
 *    have a `tier` (1–3: how far out a place must be to teach it).
 *  - **Charged cards** are carried in the pouch (systems/pouch.js) and have
 *    `charges` (1–3: uses when new), a `tier`, a `craft` cost in materials
 *    and a `plural`. Each play spends a charge; at 0 the card is gone.
 *
 * Every card has a `rarity` (RARITIES: common, uncommon, rare, epic or
 * legendary). It says how strong a card is allowed to be and how often it
 * turns up: a technique pick draws by RARITY_WEIGHT, which leans further
 * towards the rare the further out the fight was (systems/deck.js). It
 * goes with the tier: the first tier holds commons and uncommons, the
 * second uncommons to epics, the third rares to legendaries (RARITY_TIERS).
 * A new game knows the common techniques of the body, and three spells.
 *
 * Every card has an `id`, a `name`, an `about` line, a `cost` in energy
 * (0–3) and its effect:
 *  - `attack: { bonus, all?, others?, hits?, block? }`: strike an enemy with attack + bonus;
 *    `all` strikes every enemy; `others` strikes every other enemy too, with
 *    that bonus in place of `bonus` (the card still needs its target; any
 *    status it carries goes on the target alone); `hits` strikes that many
 *    times; `block` adds the block you have when it is played. A battle
 *    has no positions, so nothing is ever out of reach;
 *  - `pierce: true` (with `attack`): the strike ignores the enemy's defense
 *    and block;
 *  - `splash: n` (with `attack`): n damage to every other enemy, whatever
 *    its defense;
 *  - `ifBleeding: n` (with `attack`): n more attack for each point of Bleed
 *    the enemy has, so a deck that stacks Bleed hits harder with it;
 *  - `bleed: n`, `expose: n`, `stagger: n`: the enemy struck (or aimed at)
 *    gains that much of the status (systems/battle.js: Bleed hurts it each
 *    turn, Exposed makes blows on it land harder, Staggered weakens its own);
 *  - `aim: true`: the card needs a target though it doesn't strike;
 *  - `block: n`: n block, which soaks up damage until your next turn;
 *  - `dodge: n`: the next n attacks against you this turn miss altogether;
 *  - `heal: n`: restore up to n health (never above the maximum);
 *  - `draw: n`: draw n cards; `energy: n`: gain n energy;
 *  - `exhaust: true`: the card is gone for the rest of the battle once played;
 *  - `retain: true`: the card stays in hand at the end of the turn;
 *  - `fleeAnywhere: true`: flee the battle at once (the basic Flee lets the
 *    enemies act first).
 *  - `attack.spell: true`: a spell. It deals `bonus` (its power) plus your
 *    Focus, not your weapon's attack; armor doesn't turn it; a countering
 *    enemy doesn't answer it. `school: 'magic'` marks the wardens' craft
 *    (a spell, or a sign that only wards or lulls), for the card's frame;
 *  - `reach: true` (with `attack`): a countering enemy doesn't answer it;
 *  - `sunder: true` (with `attack`): the enemy's block is broken first;
 *  - `leech: true` (with `attack`): you heal the damage it deals;
 *  - `ifExposed: n`, `ifBurning: n` (with `attack`): n more for each turn
 *    of Exposed the enemy has left / each point of its Burn;
 *  - `burn: n`: Burn (damage at the start of its turn, then it loses a
 *    third, rounded up);
 *    `lull: n`: the enemy sleeps through its next n turns;
 *  - `burst: 'bleed' | 'burn'`: the enemy takes that status as damage at once;
 *  - `might: n`, `focus: n`: your strikes / spells deal n more for the rest
 *    of the fight; `ward: n`: block that isn't lost between turns;
 *  - `doubleBlock: true`: your block is doubled; `mend: true`: your bleeding stops;
 *  - `pain: n`: you lose n health (never your last);
 *  - `later: { energy?, draw?, block? }`: yours at the start of your next turn;
 *  - `loud: n` (1–3): the fight is that much louder, and the land hears
 *    it when the fight is over (the Wake rises by the fight's noise);
 *  - `quick: true`: the card doesn't count towards the cards you may play
 *    in a turn (systems/battle.js CARD_LIMIT). Its `about` says "Quick.".
 *    For what costs nothing or only sets a turn up; never a charged card,
 *    which doesn't count anyway;
 *  - `followUp: { bonus?, draw?, energy?, block? }`: Follow-up. If you have
 *    already struck this turn (a card that strikes, or the bar's Attack),
 *    the card also gets these: `bonus` more attack on its own strike (it
 *    needs an `attack`), and cards, energy or block when played;
 * `plus` (gear cards and techniques) is what honing changes
 * (systems/deck.js): the fields it replaces, with its own `about`.
 * `kindled: { glow, …overrides }` (techniques): played from the hand with
 * that much Glow (1 to GLOW_MAX), the card spends it and plays with the
 * overrides (KINDLE_FIELDS), unless told not to (systems/battle.js). Its
 * `about` says "Kindled", and no other card's does. A honed form may
 * change it (`plus.kindled`).
 */

const defs = [
  // Gear cards.
  { id: 'slash', name: 'Slash', rarity: 'common', cost: 1, about: 'Strike, +1 attack.', attack: { bonus: 1 }, plus: { about: 'Strike, +3 attack.', attack: { bonus: 3 } } },
  { id: 'lunge', name: 'Lunge', rarity: 'common', cost: 1, about: 'Strike, and 3 block.', attack: { bonus: 0 }, block: 3, plus: { about: 'Strike, +1 attack, and 5 block.', attack: { bonus: 1 }, block: 5 } },
  // Double Cut, Cleave, Fell, Set the Spear and Ashbolt are the weapons' skills (data/items.js `skill`): played from the bar for Glow,
  // as they are here, and in no deck. Each still has a cost and a honed form, as every gear card does, should a deck ever hold one.
  { id: 'doubleCut', name: 'Double Cut', rarity: 'uncommon', cost: 1, about: 'Strike twice.', attack: { bonus: 0, hits: 2 }, plus: { about: 'Strike twice, +1 attack.', attack: { bonus: 1, hits: 2 } } },
  { id: 'cleave', name: 'Cleave', rarity: 'uncommon', cost: 1, about: 'Strike an enemy, +2 attack, and every other, −1 attack.', attack: { bonus: 2, others: -1 }, plus: { about: 'Strike an enemy, +4 attack, and every other, +1 attack.', attack: { bonus: 4, others: 1 } } },
  { id: 'brace', name: 'Brace', rarity: 'common', cost: 1, about: '5 block.', block: 5, plus: { about: '8 block.', block: 8 } },
  { id: 'holdFast', name: 'Hold Fast', rarity: 'uncommon', cost: 2, about: '10 block.', block: 10, plus: { about: '10 block, for 1 energy.', cost: 1 } },
  { id: 'dodge', name: 'Dodge', rarity: 'common', cost: 2, about: 'The next attack against you this turn misses. Exhaust.', dodge: 1, exhaust: true, plus: { about: 'The next attack against you this turn misses. Costs 1. Exhaust.', cost: 1 } },
  // More gear cards: the hatchet, the spear, the ash staff and the warded cloak (data/items.js).
  { id: 'hack', name: 'Hack', rarity: 'common', cost: 1, about: 'Strike, and Bleed 1.', attack: { bonus: 0 }, bleed: 1, plus: { about: 'Strike, +1 attack, and Bleed 2.', attack: { bonus: 1 }, bleed: 2 } },
  { id: 'fell', name: 'Fell', rarity: 'uncommon', cost: 2, about: 'Strike, +5 attack.', attack: { bonus: 5 }, plus: { about: 'Strike, +8 attack.', attack: { bonus: 8 } } },
  { id: 'thrust', name: 'Thrust', rarity: 'common', cost: 1, about: 'Strike. Reach: a countering enemy can’t answer it.', attack: { bonus: 0 }, reach: true, plus: { about: 'Strike, +2 attack. Reach: a countering enemy can’t answer it.', attack: { bonus: 2 } } },
  { id: 'setSpear', name: 'Set the Spear', rarity: 'uncommon', cost: 1, about: '6 block now, and 6 at the start of your next turn.', block: 6, later: { block: 6 }, plus: { about: '8 block now, and 8 at the start of your next turn.', block: 8, later: { block: 8 } } },
  { id: 'spark', name: 'Spark', rarity: 'common', cost: 1, about: 'A spell: 4 damage. Loud.', attack: { bonus: 4, spell: true }, loud: 1, plus: { about: 'A spell: 6 damage. Loud.', attack: { bonus: 6, spell: true } } },
  { id: 'ashbolt', name: 'Ashbolt', rarity: 'uncommon', cost: 1, about: 'A spell: 6 damage. Loud.', attack: { bonus: 6, spell: true }, loud: 1, plus: { about: 'A spell: 9 damage. Loud.', attack: { bonus: 9, spell: true } } },
  { id: 'attune', name: 'Attune', rarity: 'uncommon', cost: 1, about: 'Gain 1 Focus: your spells deal 1 more for the rest of the fight. Exhaust.', focus: 1, exhaust: true, plus: { about: 'Gain 2 Focus: your spells deal 2 more for the rest of the fight. Exhaust.', focus: 2 } },
  { id: 'veil', name: 'Veil', rarity: 'uncommon', cost: 1, about: 'Ward 3: it soaks damage like block, and isn’t lost between turns.', ward: 3, plus: { about: 'Ward 5: it soaks damage like block, and isn’t lost between turns.', ward: 5 } },
  // The off-hand pieces' cards: the buckler, the parrying dagger and the torch (data/items.js).
  { id: 'bash', name: 'Bash', rarity: 'common', cost: 1, about: 'Strike, −1 attack, and Stagger for 1 turn.', attack: { bonus: -1 }, stagger: 1, plus: { about: 'Strike, +1 attack, and Stagger for 1 turn.', attack: { bonus: 1 } } },
  { id: 'stab', name: 'Stab', rarity: 'common', cost: 0, about: 'Strike, −2 attack. Costs nothing. Quick.', attack: { bonus: -2 }, quick: true, plus: { about: 'Strike. Costs nothing. Quick.', attack: { bonus: 0 } } },
  { id: 'brand', name: 'Brand', rarity: 'common', cost: 1, about: 'Strike, and Burn 2. Loud.', attack: { bonus: 0 }, burn: 2, loud: 1, plus: { about: 'Strike, +1 attack, and Burn 3. Loud.', attack: { bonus: 1 }, burn: 3 } },
  // The later weapons' cards (data/items.js): the maul, the pitch hook, the duelling blade, the quarterstaff, the sickle,
  // the bloodletter, the warden's rod and the javelins. Each weapon's skill first, then the cards its deck holds.
  { id: 'ringBell', name: 'Ring the Bell', rarity: 'uncommon', cost: 2, about: 'Strike every enemy, and Stagger each for 1 turn.', attack: { bonus: 0, all: true }, stagger: 1, plus: { about: 'Strike every enemy, +2 attack, and Stagger each for 1 turn.', attack: { bonus: 2, all: true } } },
  { id: 'douse', name: 'Douse', rarity: 'uncommon', cost: 1, about: 'Burn 3 on an enemy, and it takes its Burn at once. Loud.', aim: true, burn: 3, burst: 'burn', loud: 1, plus: { about: 'Burn 5 on an enemy, and it takes its Burn at once. Loud.', burn: 5 } },
  { id: 'throughGap', name: 'Through the Gap', school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 4 damage, and 2 more for each turn of Exposed on the enemy. Loud.', attack: { bonus: 4, spell: true }, ifExposed: 2, loud: 1, plus: { about: 'A spell: 6 damage, and 2 more for each turn of Exposed on the enemy. Loud.', attack: { bonus: 6, spell: true } } },
  { id: 'probe', name: 'Probe', rarity: 'common', cost: 1, about: 'Strike, and Expose for 1 turn.', attack: { bonus: 0 }, expose: 1, plus: { about: 'Strike, +1 attack, and Expose for 2 turns.', attack: { bonus: 1 }, expose: 2 } },
  { id: 'turningStaff', name: 'Turning Staff', rarity: 'uncommon', cost: 1, about: 'Strike, 6 block, and Stagger for 1 turn.', attack: { bonus: 0 }, block: 6, stagger: 1, plus: { about: 'Strike, +2 attack, 9 block, and Stagger for 1 turn.', attack: { bonus: 2 }, block: 9 } },
  { id: 'harvest', name: 'Harvest', school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 2 damage to every enemy, and Bleed 2 on each. Loud.', attack: { bonus: 2, spell: true, all: true }, bleed: 2, loud: 1, plus: { about: 'A spell: 3 damage to every enemy, and Bleed 3 on each. Loud.', attack: { bonus: 3, spell: true, all: true }, bleed: 3 } },
  { id: 'drinkDeep', name: 'Drink Deep', school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 4 damage, and you heal what it takes. Loud.', attack: { bonus: 4, spell: true }, leech: true, loud: 1, plus: { about: 'A spell: 6 damage, and you heal what it takes. Loud.', attack: { bonus: 6, spell: true } } },
  { id: 'letBlood', name: 'Let Blood', school: 'magic', rarity: 'common', cost: 1, about: 'Lose 2 health. Gain 2 Focus: your spells deal 2 more for the rest of the fight. Exhaust.', pain: 2, focus: 2, exhaust: true, plus: { about: 'Lose 2 health. Gain 3 Focus: your spells deal 3 more for the rest of the fight. Exhaust.', focus: 3 } },
  // The warden's rod is the quiet craft: nothing it gives is loud.
  { id: 'stillWord', name: 'Still Word', school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 5 damage, and Ward 3.', attack: { bonus: 5, spell: true }, ward: 3, plus: { about: 'A spell: 7 damage, and Ward 4.', attack: { bonus: 7, spell: true }, ward: 4 } },
  { id: 'stillingSign', name: 'Stilling Sign', school: 'magic', rarity: 'uncommon', cost: 1, about: 'An enemy sleeps through its next turn. Exhaust.', aim: true, lull: 1, exhaust: true, plus: { about: 'An enemy sleeps through its next turn, for no energy. Exhaust.', cost: 0 } },
  { id: 'volley', name: 'Volley', rarity: 'uncommon', cost: 1, about: 'Strike twice, and 2 damage to every other enemy.', attack: { bonus: 0, hits: 2 }, splash: 2, plus: { about: 'Strike twice, +1 attack, and 2 damage to every other enemy.', attack: { bonus: 1, hits: 2 } } },
  // Techniques, tier 1 (a new game knows the ones of the body, and three spells: TECHNIQUES_START).
  { id: 'rend', name: 'Rend', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Strike, and Bleed 3.', attack: { bonus: 0 }, bleed: 3, plus: { about: 'Strike, and Bleed 5.', bleed: 5 } },
  { id: 'feint', name: 'Feint', kind: 'technique', tier: 1, rarity: 'uncommon', cost: 0, about: 'Stagger an enemy for 1 turn. Draw a card. Quick.', aim: true, stagger: 1, draw: 1, quick: true, plus: { about: 'Stagger an enemy for 2 turns. Draw a card. Quick.', stagger: 2 } },
  { id: 'findGap', name: 'Find the Gap', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Strike, and Expose for 2 turns.', attack: { bonus: 0 }, expose: 2, plus: { about: 'Strike, +1 attack, and Expose for 3 turns.', attack: { bonus: 1 }, expose: 3 } },
  { id: 'flick', name: 'Flick', kind: 'technique', tier: 1, rarity: 'common', cost: 0, about: 'Strike, −1 attack. Costs nothing. Quick.', attack: { bonus: -1 }, quick: true, plus: { about: 'Strike, +1 attack. Costs nothing. Quick.', attack: { bonus: 1 } } },
  { id: 'steadyBreath', name: 'Steady Breath', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: '4 block. Draw a card.', block: 4, draw: 1, plus: { about: '6 block. Draw a card.', block: 6 } },
  { id: 'riposte', name: 'Riposte', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: '5 block. Retain: it stays in hand until played.', block: 5, retain: true, plus: { about: '8 block. Retain: it stays in hand until played.', block: 8 } },
  { id: 'shieldBash', name: 'Shield Bash', kind: 'technique', tier: 1, rarity: 'uncommon', cost: 1, about: 'Strike, adding the block you have to the attack.', attack: { bonus: 0, block: true }, plus: { about: 'Strike, +2 attack, adding the block you have.', attack: { bonus: 2, block: true } } },
  // Tier 2.
  { id: 'flurry', name: 'Flurry', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: 'Strike 3 times, −2 attack.', attack: { bonus: -2, hits: 3 }, plus: { about: 'Strike 4 times, −2 attack.', attack: { bonus: -2, hits: 4 } } },
  { id: 'hamstring', name: 'Hamstring', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: 'Strike, and Stagger for 2 turns.', attack: { bonus: 0 }, stagger: 2, plus: { about: 'Strike, +2 attack, and Stagger for 2 turns.', attack: { bonus: 2 } } },
  { id: 'bulwark', name: 'Bulwark', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 2, about: '12 block.', block: 12, plus: { about: '16 block.', block: 16 } },
  { id: 'lowGuard', name: 'Low Guard', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: '4 block. Stagger an enemy for 1 turn.', block: 4, aim: true, stagger: 1, plus: { about: '6 block. Stagger an enemy for 2 turns.', block: 6, stagger: 2 } },
  { id: 'surge', name: 'Surge', kind: 'technique', tier: 2, rarity: 'rare', cost: 0, about: 'Gain 2 energy. Exhaust. Quick.', energy: 2, exhaust: true, quick: true, plus: { about: 'Gain 3 energy. Exhaust. Quick.', energy: 3 } },
  // Kindled techniques: better for 1 Glow (`kindled`), drawn with their base card's scene (ui/cardArt.js).
  { id: 'kindledRend', name: 'Kindled Rend', kind: 'technique', tier: 2, rarity: 'rare', cost: 1, about: 'Strike, and Bleed 3. Kindled (1 Glow): Bleed 4.', attack: { bonus: 0 }, bleed: 3, kindled: { glow: 1, bleed: 4 }, plus: { about: 'Strike, and Bleed 5. Kindled (1 Glow): Bleed 6.', bleed: 5, kindled: { glow: 1, bleed: 6 } } },
  { id: 'kindledBulwark', name: 'Kindled Bulwark', kind: 'technique', tier: 2, rarity: 'rare', cost: 2, about: '12 block. Kindled (1 Glow): and Ward 3.', block: 12, kindled: { glow: 1, ward: 3 }, plus: { about: '16 block. Kindled (1 Glow): and Ward 3.', block: 16 } },
  { id: 'kindledCinder', name: 'Kindled Cinder', kind: 'technique', tier: 2, school: 'magic', rarity: 'rare', cost: 1, about: 'A spell: 3 damage, and Burn 3. Loud. Kindled (1 Glow): Burn 5.', attack: { bonus: 3, spell: true }, burn: 3, loud: 1, kindled: { glow: 1, burn: 5 }, plus: { about: 'A spell: 4 damage, and Burn 5. Loud. Kindled (1 Glow): Burn 8.', attack: { bonus: 4, spell: true }, burn: 5, kindled: { glow: 1, burn: 8 } } },
  { id: 'twistBlade', name: 'Twist the Blade', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: 'Strike; +2 attack for each Bleed on the enemy.', attack: { bonus: 0 }, ifBleeding: 2, plus: { about: 'Strike; +3 attack for each Bleed on the enemy.', ifBleeding: 3 } },
  // Tier 3.
  { id: 'finisher', name: 'Finisher', kind: 'technique', tier: 3, rarity: 'rare', cost: 2, about: 'Strike, +8 attack. Exhaust.', attack: { bonus: 8 }, exhaust: true, plus: { about: 'Strike, +12 attack. Exhaust.', attack: { bonus: 12 } } },
  { id: 'reapingArc', name: 'Reaping Arc', kind: 'technique', tier: 3, rarity: 'rare', cost: 2, about: 'Strike every enemy, +1 attack, and Bleed 2.', attack: { bonus: 1, all: true }, bleed: 2, plus: { about: 'Strike every enemy, +1 attack, and Bleed 4.', bleed: 4 } },
  { id: 'deepBreath', name: 'Deep Breath', kind: 'technique', tier: 3, rarity: 'rare', cost: 1, about: 'Heal 3. Draw a card. Exhaust.', heal: 3, draw: 1, exhaust: true, plus: { about: 'Heal 5. Draw a card. Exhaust.', heal: 5 } },
  // ---- More techniques of the body. Tier 1.
  { id: 'crossCut', name: 'Cross Cut', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Strike twice, −1 attack.', attack: { bonus: -1, hits: 2 }, plus: { about: 'Strike twice.', attack: { bonus: 0, hits: 2 } } },
  { id: 'guardBreak', name: 'Guard Break', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Break its block, then strike, +1 attack.', attack: { bonus: 1 }, sunder: true, plus: { about: 'Break its block, then strike, +3 attack.', attack: { bonus: 3 } } },
  { id: 'pressTheGap', name: 'Press the Gap', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Strike; +3 attack for each turn the enemy has left Exposed.', attack: { bonus: 0 }, ifExposed: 3, plus: { about: 'Strike; +4 attack for each turn the enemy has left Exposed.', ifExposed: 4 } },
  { id: 'warCry', name: 'War Cry', kind: 'technique', tier: 1, rarity: 'uncommon', cost: 1, about: 'Gain 1 Might: your strikes deal 1 more for the rest of the fight. Exhaust. Loud.', might: 1, exhaust: true, loud: 1, plus: { about: 'Gain 2 Might: your strikes deal 2 more for the rest of the fight. Exhaust. Loud.', might: 2 } },
  { id: 'catchBreath', name: 'Catch Your Breath', kind: 'technique', tier: 1, rarity: 'uncommon', cost: 1, about: 'Next turn: 2 more energy. Quick.', later: { energy: 2 }, quick: true, plus: { about: 'Next turn: 2 more energy and 1 more card. Quick.', later: { energy: 2, draw: 1 } } },
  { id: 'bideTime', name: 'Bide Your Time', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: '4 block. Next turn: draw 2 more cards.', block: 4, later: { draw: 2 }, plus: { about: '6 block. Next turn: draw 2 more cards.', block: 6 } },
  { id: 'bindWounds', name: 'Bind Your Wounds', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Stop your bleeding. 3 block.', mend: true, block: 3, plus: { about: 'Stop your bleeding. 6 block.', block: 6 } },
  { id: 'slip', name: 'Slip', kind: 'technique', tier: 1, rarity: 'uncommon', cost: 1, about: 'The next attack against you this turn misses. Draw a card.', dodge: 1, draw: 1, plus: { about: 'The next attack against you this turn misses. Draw a card. Costs nothing.', cost: 0 } },
  { id: 'trip', name: 'Trip', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Expose an enemy for 1 turn and Stagger it for 1.', aim: true, expose: 1, stagger: 1, plus: { about: 'Expose an enemy for 2 turns and Stagger it for 2.', expose: 2, stagger: 2 } },
  { id: 'harry', name: 'Harry', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Strike. Draw a card.', attack: { bonus: 0 }, draw: 1, plus: { about: 'Strike, +2 attack. Draw a card.', attack: { bonus: 2 } } },
  // Follow-up: better when you have already struck this turn (the bar's Attack counts), so the order of a turn matters.
  { id: 'pressOn', name: 'Press On', kind: 'technique', tier: 1, rarity: 'common', cost: 1, about: 'Strike. Follow-up: +2 attack.', attack: { bonus: 0 }, followUp: { bonus: 2 }, plus: { about: 'Strike, +1 attack. Follow-up: +3 attack.', attack: { bonus: 1 }, followUp: { bonus: 3 } } },
  { id: 'momentum', name: 'Momentum', kind: 'technique', tier: 1, rarity: 'uncommon', cost: 0, about: 'Strike, −2 attack. Follow-up: gain 1 energy. Quick.', attack: { bonus: -2 }, followUp: { energy: 1 }, quick: true, plus: { about: 'Strike. Follow-up: gain 1 energy. Quick.', attack: { bonus: 0 } } },
  // Tier 2.
  { id: 'entrench', name: 'Entrench', kind: 'technique', tier: 2, rarity: 'rare', cost: 2, about: 'Double your block.', doubleBlock: true, plus: { about: 'Double your block, for 1 energy.', cost: 1 } },
  { id: 'plantFeet', name: 'Plant Your Feet', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: '5 block now, and 4 at the start of your next turn.', block: 5, later: { block: 4 }, plus: { about: '7 block now, and 6 at the start of your next turn.', block: 7, later: { block: 6 } } },
  { id: 'openVein', name: 'Open a Vein', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: 'Bleed 4.', aim: true, bleed: 4, plus: { about: 'Bleed 7.', bleed: 7 } },
  { id: 'rupture', name: 'Rupture', kind: 'technique', tier: 2, rarity: 'rare', cost: 1, about: 'The enemy takes its Bleed at once.', aim: true, burst: 'bleed', plus: { about: 'The enemy takes its Bleed at once. Costs nothing.', cost: 0 } },
  { id: 'overhead', name: 'Overhead Blow', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 2, about: 'Strike, +6 attack.', attack: { bonus: 6 }, plus: { about: 'Strike, +9 attack.', attack: { bonus: 9 } } },
  { id: 'scatter', name: 'Scatter Them', kind: 'technique', tier: 2, rarity: 'rare', cost: 2, about: 'Strike every enemy, +2 attack, and Stagger each for 1 turn.', attack: { bonus: 2, all: true }, stagger: 1, plus: { about: 'Strike every enemy, +4 attack, and Stagger each for 1 turn.', attack: { bonus: 4, all: true } } },
  { id: 'grit', name: 'Grit Your Teeth', kind: 'technique', tier: 2, rarity: 'rare', cost: 0, about: 'Lose 2 health. Gain 2 energy. Quick.', pain: 2, energy: 2, quick: true, plus: { about: 'Lose 1 health. Gain 2 energy. Quick.', pain: 1 } },
  { id: 'setTheEdge', name: 'Set the Edge', kind: 'technique', tier: 2, rarity: 'rare', cost: 1, about: 'Gain 2 Might. Exhaust.', might: 2, exhaust: true, plus: { about: 'Gain 3 Might. Exhaust.', might: 3 } },
  { id: 'readTheBeast', name: 'Read the Beast', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 0, about: 'Draw 2 cards. Exhaust. Quick.', draw: 2, exhaust: true, quick: true, plus: { about: 'Draw 3 cards. Exhaust. Quick.', draw: 3 } },
  { id: 'pinDown', name: 'Pin It Down', kind: 'technique', tier: 2, rarity: 'rare', cost: 2, about: 'Stagger an enemy for 3 turns and Expose it for 2.', aim: true, stagger: 3, expose: 2, plus: { about: 'Stagger an enemy for 3 turns and Expose it for 2, for 1 energy.', cost: 1 } },
  { id: 'longReach', name: 'Long Reach', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: 'Strike, +2 attack. Reach: a countering enemy can’t answer it.', attack: { bonus: 2 }, reach: true, plus: { about: 'Strike, +4 attack. Reach: a countering enemy can’t answer it.', attack: { bonus: 4 } } },
  { id: 'flowingCut', name: 'Flowing Cut', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: 'Strike twice, −1 attack. Follow-up: draw a card.', attack: { bonus: -1, hits: 2 }, followUp: { draw: 1 }, plus: { about: 'Strike twice. Follow-up: draw a card.', attack: { bonus: 0, hits: 2 } } },
  { id: 'stepBack', name: 'Step Back', kind: 'technique', tier: 2, rarity: 'uncommon', cost: 1, about: 'Strike, −1 attack. Follow-up: 4 block.', attack: { bonus: -1 }, followUp: { block: 4 }, plus: { about: 'Strike. Follow-up: 6 block.', attack: { bonus: 0 }, followUp: { block: 6 } } },
  // Tier 3.
  { id: 'killingRhythm', name: 'Killing Rhythm', kind: 'technique', tier: 3, rarity: 'epic', cost: 2, about: 'Strike twice, +1 attack. Follow-up: +3 attack on each, and draw a card.', attack: { bonus: 1, hits: 2 }, followUp: { bonus: 3, draw: 1 }, plus: { about: 'Strike twice, +2 attack. Follow-up: +4 attack on each, and draw a card.', attack: { bonus: 2, hits: 2 }, followUp: { bonus: 4, draw: 1 } } },
  { id: 'breakTheLine', name: 'Break the Line', kind: 'technique', tier: 3, rarity: 'epic', cost: 2, about: 'Break every enemy’s block, then strike them all, +4 attack.', attack: { bonus: 4, all: true }, sunder: true, plus: { about: 'Break every enemy’s block, then strike them all, +6 attack.', attack: { bonus: 6, all: true } } },
  { id: 'bloodFrenzy', name: 'Blood Frenzy', kind: 'technique', tier: 3, rarity: 'epic', cost: 1, about: 'Lose 2 health. Gain 3 Might. Exhaust. Loud.', pain: 2, might: 3, exhaust: true, loud: 1, plus: { about: 'Lose 2 health. Gain 4 Might. Exhaust. Loud.', might: 4 } },
  { id: 'standLikeStone', name: 'Stand Like Stone', kind: 'technique', tier: 3, rarity: 'rare', cost: 2, about: '8 block and Ward 5.', block: 8, ward: 5, plus: { about: '10 block and Ward 7.', block: 10, ward: 7 } },
  { id: 'thousandCuts', name: 'A Thousand Cuts', kind: 'technique', tier: 3, rarity: 'legendary', cost: 2, about: 'Strike 5 times, −1 attack.', attack: { bonus: -1, hits: 5 }, plus: { about: 'Strike 6 times, −1 attack.', attack: { bonus: -1, hits: 6 } } },
  { id: 'secondWind', name: 'Second Wind', kind: 'technique', tier: 3, rarity: 'legendary', cost: 0, about: 'Heal 5. Gain 2 energy. Draw 2 cards. Exhaust. Quick.', heal: 5, energy: 2, draw: 2, exhaust: true, quick: true, plus: { about: 'Heal 8. Gain 2 energy. Draw 2 cards. Exhaust. Quick.', heal: 8 } },
  { id: 'lastStand', name: 'Last Stand', kind: 'technique', tier: 3, rarity: 'rare', cost: 1, about: '14 block. Exhaust.', block: 14, exhaust: true, plus: { about: '20 block. Exhaust.', block: 20 } },
  { id: 'bleedOut', name: 'Bleed It Out', kind: 'technique', tier: 3, rarity: 'epic', cost: 2, about: 'Strike, Bleed 4, and the enemy takes its Bleed at once.', attack: { bonus: 0 }, bleed: 4, burst: 'bleed', plus: { about: 'Strike, Bleed 6, and the enemy takes its Bleed at once.', bleed: 6 } },
  // ---- Spells (school: 'magic'): the wardens' craft. A spell deals its own power, not your weapon's; armor does
  // not turn it and a countering enemy does not answer it. Most are loud, and the land hears. Tier 1.
  { id: 'cinder', name: 'Cinder', kind: 'technique', tier: 1, school: 'magic', rarity: 'common', cost: 1, about: 'A spell: 3 damage, and Burn 3. Loud.', attack: { bonus: 3, spell: true }, burn: 3, loud: 1, plus: { about: 'A spell: 4 damage, and Burn 5. Loud.', attack: { bonus: 4, spell: true }, burn: 5 } },
  { id: 'stoneSign', name: 'Stone Sign', kind: 'technique', tier: 1, school: 'magic', rarity: 'common', cost: 1, about: 'Ward 4: it soaks damage like block, and isn’t lost between turns.', ward: 4, plus: { about: 'Ward 6: it soaks damage like block, and isn’t lost between turns.', ward: 6 } },
  { id: 'watchSign', name: 'Watch Sign', kind: 'technique', tier: 1, school: 'magic', rarity: 'uncommon', cost: 0, about: 'Expose an enemy for 2 turns. Loud.', aim: true, expose: 2, loud: 1, plus: { about: 'Expose an enemy for 3 turns. Loud.', expose: 3 } },
  { id: 'pullTheThread', name: 'Pull the Thread', kind: 'technique', tier: 1, school: 'magic', rarity: 'common', cost: 1, about: 'A spell: 3 damage. Draw a card. Loud.', attack: { bonus: 3, spell: true }, draw: 1, loud: 1, plus: { about: 'A spell: 5 damage. Draw a card. Loud.', attack: { bonus: 5, spell: true } } },
  { id: 'stillMind', name: 'Still Mind', kind: 'technique', tier: 1, school: 'magic', rarity: 'uncommon', cost: 1, about: 'Gain 1 Focus: your spells deal 1 more for the rest of the fight. Exhaust.', focus: 1, exhaust: true, plus: { about: 'Gain 2 Focus: your spells deal 2 more for the rest of the fight. Exhaust.', focus: 2 } },
  { id: 'hush', name: 'Hush', kind: 'technique', tier: 1, school: 'magic', rarity: 'common', cost: 1, about: '3 block and Ward 2.', block: 3, ward: 2, plus: { about: '5 block and Ward 3.', block: 5, ward: 3 } },
  { id: 'sparkShower', name: 'Shower of Sparks', kind: 'technique', tier: 1, school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 3 damage to every enemy. Loud.', attack: { bonus: 3, spell: true, all: true }, loud: 1, plus: { about: 'A spell: 5 damage to every enemy. Loud.', attack: { bonus: 5, spell: true, all: true } } },
  // Tier 2.
  { id: 'firstVerse', name: 'The First Verse', kind: 'technique', tier: 2, school: 'magic', rarity: 'rare', cost: 1, about: 'An enemy sleeps through its next turn. Exhaust.', aim: true, lull: 1, exhaust: true, plus: { about: 'An enemy sleeps through its next turn. Draw a card. Exhaust.', draw: 1 } },
  { id: 'hollowLight', name: 'Hollow Light', kind: 'technique', tier: 2, school: 'magic', rarity: 'rare', cost: 2, about: 'A spell: 10 damage. Very loud.', attack: { bonus: 10, spell: true }, loud: 2, plus: { about: 'A spell: 14 damage. Very loud.', attack: { bonus: 14, spell: true } } },
  { id: 'kindle', name: 'Kindle', kind: 'technique', tier: 2, school: 'magic', rarity: 'uncommon', cost: 1, about: 'Burn 5. Loud.', aim: true, burn: 5, loud: 1, plus: { about: 'Burn 8. Loud.', burn: 8 } },
  { id: 'flare', name: 'Flare', kind: 'technique', tier: 2, school: 'magic', rarity: 'rare', cost: 1, about: 'The enemy takes its Burn at once. Loud.', aim: true, burst: 'burn', loud: 1, plus: { about: 'The enemy takes its Burn at once. Costs nothing. Loud.', cost: 0 } },
  { id: 'siphon', name: 'Siphon', kind: 'technique', tier: 2, school: 'magic', rarity: 'rare', cost: 1, about: 'A spell: 3 damage, and you heal what it takes. Loud.', attack: { bonus: 3, spell: true }, leech: true, loud: 1, plus: { about: 'A spell: 5 damage, and you heal what it takes. Loud.', attack: { bonus: 5, spell: true } } },
  { id: 'cairn', name: 'Cairn', kind: 'technique', tier: 2, school: 'magic', rarity: 'uncommon', cost: 2, about: 'Ward 8.', ward: 8, plus: { about: 'Ward 11.', ward: 11 } },
  { id: 'songOfEdges', name: 'Song of Edges', kind: 'technique', tier: 2, school: 'magic', rarity: 'rare', cost: 1, about: 'Gain 1 Might and 1 Focus. Exhaust. Loud.', might: 1, focus: 1, exhaust: true, loud: 1, plus: { about: 'Gain 1 Might and 1 Focus, for no energy. Exhaust. Loud.', cost: 0 } },
  { id: 'threadOfSparks', name: 'Thread of Sparks', kind: 'technique', tier: 2, school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 2 damage, twice. Loud.', attack: { bonus: 2, spell: true, hits: 2 }, loud: 1, plus: { about: 'A spell: 2 damage, 3 times. Loud.', attack: { bonus: 2, spell: true, hits: 3 } } },
  { id: 'unravel', name: 'Unravel', kind: 'technique', tier: 2, school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: break its block, then 4 damage. Loud.', attack: { bonus: 4, spell: true }, sunder: true, loud: 1, plus: { about: 'A spell: break its block, then 7 damage. Loud.', attack: { bonus: 7, spell: true } } },
  { id: 'foresee', name: 'Foresee', kind: 'technique', tier: 2, school: 'magic', rarity: 'rare', cost: 1, about: 'Next turn: 1 more energy and 2 more cards. Quick.', later: { energy: 1, draw: 2 }, quick: true, plus: { about: 'Next turn: 1 more energy and 2 more cards. Costs nothing. Quick.', cost: 0 } },
  { id: 'searingBrand', name: 'Searing Brand', kind: 'technique', tier: 2, school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 3 damage, and 2 more for each Burn on the enemy. Loud.', attack: { bonus: 3, spell: true }, ifBurning: 2, loud: 1, plus: { about: 'A spell: 5 damage, and 2 more for each Burn on the enemy. Loud.', attack: { bonus: 5, spell: true } } },
  { id: 'resound', name: 'Resound', kind: 'technique', tier: 2, school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 5 damage. Retain: it stays in hand until played. Loud.', attack: { bonus: 5, spell: true }, retain: true, loud: 1, plus: { about: 'A spell: 8 damage. Retain: it stays in hand until played. Loud.', attack: { bonus: 8, spell: true } } },
  { id: 'echo', name: 'Echo', kind: 'technique', tier: 2, school: 'magic', rarity: 'uncommon', cost: 1, about: 'A spell: 3 damage. Follow-up: 3 more. Loud.', attack: { bonus: 3, spell: true }, followUp: { bonus: 3 }, loud: 1, plus: { about: 'A spell: 5 damage. Follow-up: 4 more. Loud.', attack: { bonus: 5, spell: true }, followUp: { bonus: 4 } } },
  // Tier 3.
  { id: 'wildfire', name: 'Wildfire', kind: 'technique', tier: 3, school: 'magic', rarity: 'epic', cost: 2, about: 'A spell: 4 damage and Burn 4 to every enemy. Deafening.', attack: { bonus: 4, spell: true, all: true }, burn: 4, loud: 3, plus: { about: 'A spell: 6 damage and Burn 6 to every enemy. Deafening.', attack: { bonus: 6, spell: true, all: true }, burn: 6 } },
  { id: 'longSleep', name: 'The Long Sleep', kind: 'technique', tier: 3, school: 'magic', rarity: 'legendary', cost: 2, about: 'An enemy sleeps through its next 2 turns. Exhaust.', aim: true, lull: 2, exhaust: true, plus: { about: 'An enemy sleeps through its next 2 turns, for 1 energy. Exhaust.', cost: 1 } },
  { id: 'hollowOut', name: 'Hollow Out', kind: 'technique', tier: 3, school: 'magic', rarity: 'epic', cost: 2, about: 'A spell: 6 damage, you heal what it takes, and Expose for 2 turns. Very loud.', attack: { bonus: 6, spell: true }, leech: true, expose: 2, loud: 2, plus: { about: 'A spell: 9 damage, you heal what it takes, and Expose for 2 turns. Very loud.', attack: { bonus: 9, spell: true } } },
  { id: 'stormOfThreads', name: 'Storm of Threads', kind: 'technique', tier: 3, school: 'magic', rarity: 'legendary', cost: 3, about: 'A spell: 4 damage, 5 times. Deafening.', attack: { bonus: 4, spell: true, hits: 5 }, loud: 3, plus: { about: 'A spell: 5 damage, 5 times. Deafening.', attack: { bonus: 5, spell: true, hits: 5 } } },
  { id: 'listen', name: 'Listen', kind: 'technique', tier: 3, school: 'magic', rarity: 'rare', cost: 2, about: 'Gain 3 Focus. Exhaust.', focus: 3, exhaust: true, plus: { about: 'Gain 4 Focus. Exhaust.', focus: 4 } },
  { id: 'bloodPrice', name: 'Blood Price', kind: 'technique', tier: 3, school: 'magic', rarity: 'epic', cost: 0, about: 'Lose 3 health. A spell: 9 damage. Loud.', pain: 3, attack: { bonus: 9, spell: true }, loud: 1, plus: { about: 'Lose 3 health. A spell: 13 damage. Loud.', attack: { bonus: 13, spell: true } } },
  { id: 'theVow', name: 'The Vow', kind: 'technique', tier: 3, school: 'magic', rarity: 'epic', cost: 2, about: 'Ward 8, 1 Might and 1 Focus. Exhaust.', ward: 8, might: 1, focus: 1, exhaust: true, plus: { about: 'Ward 12, 1 Might and 1 Focus. Exhaust.', ward: 12 } },
  { id: 'emberStorm', name: 'Ember Storm', kind: 'technique', tier: 3, school: 'magic', rarity: 'epic', cost: 2, about: 'Burn 5 on an enemy, and it takes its Burn at once. Very loud.', aim: true, burn: 5, burst: 'burn', loud: 2, plus: { about: 'Burn 8 on an enemy, and it takes its Burn at once. Very loud.', burn: 8 } },
  { id: 'unmaking', name: 'The Unmaking', kind: 'technique', tier: 3, school: 'magic', rarity: 'legendary', cost: 3, about: 'A spell: break its block, then 18 damage. Deafening. Exhaust.', attack: { bonus: 18, spell: true }, sunder: true, exhaust: true, loud: 3, plus: { about: 'A spell: break its block, then 24 damage. Deafening. Exhaust.', attack: { bonus: 24, spell: true } } },
  // Charged cards.
  {
    id: 'herbalSurge', name: 'Herbal Surge', plural: 'Herbal Surges', rarity: 'common', cost: 1, about: 'Heal 4, and 4 block.',
    heal: 4, block: 4, charges: 2, tier: 1, craft: { herbs: 4 },
  },
  {
    id: 'smokeBomb', name: 'Smoke Bomb', plural: 'Smoke Bombs', rarity: 'common', cost: 0, about: 'Flee the battle at once: no enemy gets a blow in.',
    fleeAnywhere: true, charges: 1, tier: 1, craft: { wood: 1, herbs: 2 },
  },
  {
    id: 'piercingThrust', name: 'Piercing Thrust', plural: 'Piercing Thrusts', rarity: 'uncommon', cost: 1, about: 'Strike, +2 attack, ignoring defense and block.',
    attack: { bonus: 2 }, pierce: true, charges: 3, tier: 2, craft: { wood: 3, stone: 3 },
  },
  {
    id: 'whirlwind', name: 'Whirlwind', plural: 'Whirlwinds', rarity: 'uncommon', cost: 1, about: 'Strike every enemy, +2 attack.',
    attack: { bonus: 2, all: true }, charges: 2, tier: 2, craft: { wood: 1, stone: 3 },
  },
  {
    id: 'fireFlask', name: 'Fire Flask', plural: 'Fire Flasks', rarity: 'rare', cost: 1, about: 'Strike, +5 attack, and 3 damage to every other enemy.',
    attack: { bonus: 5 }, splash: 3, charges: 1, tier: 3, craft: { wood: 2, stone: 1, herbs: 2 },
  },
  { id: 'bandage', name: 'Bandage', plural: 'Bandages', rarity: 'common', cost: 1, about: 'Heal 6, and stop your bleeding.', heal: 6, mend: true, charges: 2, tier: 1, craft: { herbs: 3, wood: 1 } },
  { id: 'throwingAxe', name: 'Throwing Axe', plural: 'Throwing Axes', rarity: 'common', cost: 0, about: 'Strike, +2 attack. Costs nothing.', attack: { bonus: 2 }, charges: 2, tier: 1, craft: { wood: 2, stone: 2 } },
  { id: 'wardStone', name: 'Ward Stone', plural: 'Ward Stones', rarity: 'uncommon', cost: 0, about: 'Ward 6. Costs nothing.', ward: 6, charges: 2, tier: 1, craft: { stone: 4 }, school: 'magic' },
  { id: 'keenOil', name: 'Keen Oil', plural: 'Keen Oils', rarity: 'rare', cost: 0, about: 'Gain 2 Might. Costs nothing.', might: 2, charges: 2, tier: 2, craft: { stone: 2, herbs: 2 } },
  { id: 'lampOil', name: 'Lamp Oil', plural: 'Lamp Oils', rarity: 'uncommon', cost: 1, about: 'Strike, and Burn 6.', attack: { bonus: 0 }, burn: 6, charges: 2, tier: 2, craft: { wood: 2, herbs: 2 } },
  { id: 'sleepDust', name: 'Sleep Dust', plural: 'Sleep Dusts', rarity: 'rare', cost: 1, about: 'An enemy sleeps through its next turn.', aim: true, lull: 1, charges: 2, tier: 2, craft: { herbs: 4, stone: 1 }, school: 'magic' },
  { id: 'thunderstone', name: 'Thunderstone', plural: 'Thunderstones', rarity: 'epic', cost: 1, about: 'A spell: 6 damage to every enemy, and Stagger each for 1 turn. Deafening.', attack: { bonus: 6, spell: true, all: true }, stagger: 1, loud: 3, charges: 1, tier: 3, craft: { stone: 5, herbs: 1 }, school: 'magic' },
];

/** The rarities, from the plainest up. */
export const RARITIES = Object.freeze(['common', 'uncommon', 'rare', 'epic', 'legendary']);

/**
 * How often a rarity turns up in a technique pick, by distance tier
 * (0 inner, 1 mid, 2 deep): the weight of one card of that rarity among
 * those that could be offered (systems/deck.js).
 */
export const RARITY_WEIGHT = Object.freeze({
  common: Object.freeze([60, 42, 30]),
  uncommon: Object.freeze([30, 30, 28]),
  rare: Object.freeze([12, 18, 24]),
  epic: Object.freeze([5, 8, 14]),
  legendary: Object.freeze([2, 3, 6]),
});

/** The rarities a tier may hold: `RARITY_TIERS[tier - 1]`. */
export const RARITY_TIERS = Object.freeze([
  Object.freeze(['common', 'uncommon']),
  Object.freeze(['uncommon', 'rare', 'epic']),
  Object.freeze(['rare', 'epic', 'legendary']),
]);

/** The fields a card's `plus` may replace. */
export const PLUS_FIELDS = Object.freeze(['about', 'cost', 'attack', 'block', 'dodge', 'heal', 'draw', 'energy', 'bleed', 'expose', 'stagger', 'ifBleeding', 'splash',
  'burn', 'lull', 'might', 'focus', 'ward', 'pain', 'later', 'ifExposed', 'ifBurning', 'loud', 'followUp', 'kindled']);

/** The fields a card's `kindled` may replace, besides its `glow`. */
export const KINDLE_FIELDS = Object.freeze(PLUS_FIELDS.filter((k) => !['about', 'cost', 'kindled'].includes(k)));

/** What a Follow-up may add (see the header). */
export const FOLLOW_UP_FIELDS = Object.freeze(['bonus', 'draw', 'energy', 'block']);

const freezeCard = (d) => {
  if (d.attack) Object.freeze(d.attack);
  if (d.kindled) { if (d.kindled.attack) Object.freeze(d.kindled.attack); Object.freeze(d.kindled); }
  if (d.craft) Object.freeze(d.craft);
  if (d.later) Object.freeze(d.later);
  if (d.followUp) Object.freeze(d.followUp);
  return Object.freeze(d);
};
/** Each card's honed form, by id (cards with a `plus` only). */
const honedDefs = {};
for (const d of defs) {
  if (d.plus) {
    if (d.plus.attack) Object.freeze(d.plus.attack);
    if (d.plus.later) Object.freeze(d.plus.later);
    if (d.plus.followUp) Object.freeze(d.plus.followUp);
    Object.freeze(d.plus);
    const { plus, ...base } = d;
    honedDefs[d.id] = freezeCard({ ...base, ...plus, name: `${d.name}+`, honed: true });
  }
  freezeCard(d);
}

/** Battle cards keyed by id. */
export const BATTLE_CARDS = Object.freeze(Object.fromEntries(defs.map((d) => [d.id, d])));

/** Battle card ids in a stable order. */
export const BATTLE_CARD_IDS = Object.freeze(defs.map((d) => d.id));

/** The battle card with `id`, or null (own properties only). */
export const battleCardDef = (id) => (typeof id === 'string' && Object.hasOwn(BATTLE_CARDS, id) ? BATTLE_CARDS[id] : null);

/** Can the card `id` be honed (it has a `plus`)? */
export const canHone = (id) => Object.hasOwn(honedDefs, id);

/** The card `id` as it plays: its honed form when `honed` (and it has one), else the card itself; null if unknown. */
export const cardAs = (id, honed = false) => (honed && canHone(id) ? honedDefs[id] : battleCardDef(id));

const kindledDefs = new WeakMap();
/**
 * Card `c` (a definition, honed or not) as it plays kindled: its `kindled` overrides in place (without the `glow`),
 * and `lit: true`; `c` itself if it has none.
 */
export function kindledAs(c) {
  if (!c?.kindled) return c;
  if (!kindledDefs.has(c)) {
    const { glow: _, ...over } = c.kindled;
    kindledDefs.set(c, freezeCard({ ...c, ...over, lit: true }));
  }
  return kindledDefs.get(c);
}

/** Is `id` a charged card (one with charges, carried in the pouch)? */
export const isChargedCard = (id) => Number.isInteger(battleCardDef(id)?.charges);

/** Is `id` a technique (picked up during an expedition)? */
export const isTechnique = (id) => battleCardDef(id)?.kind === 'technique';

/** Charged card ids, in a stable order. */
export const CHARGED_CARD_IDS = Object.freeze(BATTLE_CARD_IDS.filter(isChargedCard));

/** Technique ids, in a stable order. */
export const TECHNIQUE_IDS = Object.freeze(BATTLE_CARD_IDS.filter(isTechnique));

/** The spells a new game knows; the rest of the wardens' craft is found (systems/deck.js). */
export const SPELLS_START = Object.freeze(['cinder', 'stoneSign', 'pullTheThread']);

/** Is `id` of the wardens' craft (a spell or a sign)? */
export const isMagic = (id) => battleCardDef(id)?.school === 'magic';

/** The techniques a new game knows: every common technique of the body, and SPELLS_START. */
export const TECHNIQUES_START = Object.freeze(TECHNIQUE_IDS.filter((id) => (isMagic(id) ? SPELLS_START.includes(id) : BATTLE_CARDS[id].rarity === 'common')));

/** The weight of card `id` in a pick at distance tier `tierIndex` (0 inner, 1 mid, 2 deep). */
export const rarityWeight = (id, tierIndex = 0) => RARITY_WEIGHT[battleCardDef(id)?.rarity]?.[Math.max(0, Math.min(2, tierIndex))] ?? 0;

/**
 * The builds a card belongs to, read from what it does (so a new card is
 * tagged without anyone remembering to): `bleed`, `burn`, `expose`, `guard`
 * (block and ward), `flurry` (many hits, and Might that every hit adds),
 * `spell` (spells and Focus), `control` (Stagger and sleep) and `followUp`.
 * A technique pick leans towards the builds the deck already holds
 * (systems/deck.js). Plain cards have none.
 */
export const BUILD_TAGS = Object.freeze(['bleed', 'burn', 'expose', 'guard', 'flurry', 'spell', 'control', 'followUp']);
export function cardTags(id) {
  const c = battleCardDef(id);
  if (!c) return [];
  const has = {
    bleed: !!(c.bleed || c.ifBleeding || c.burst === 'bleed'),
    burn: !!(c.burn || c.ifBurning || c.burst === 'burn'),
    expose: !!(c.expose || c.ifExposed),
    guard: !!(c.block || c.ward || c.doubleBlock || c.attack?.block || c.later?.block),
    flurry: !!((c.attack?.hits ?? 1) >= 2 || c.might),
    spell: !!(c.attack?.spell || c.focus),
    control: !!(c.stagger || c.lull),
    followUp: !!c.followUp,
  };
  return BUILD_TAGS.filter((t) => has[t]);
}

/** Gear card ids: from what is worn. */
export const GEAR_CARD_IDS = Object.freeze(BATTLE_CARD_IDS.filter((id) => !isChargedCard(id) && !isTechnique(id)));

/** Does a card need a target (it strikes one enemy, or aims at one)? */
export const needsTarget = (c) => (!!c.attack && !c.attack.all) || !!c.aim;

/**
 * The bar: the two actions always there whatever is drawn, one of them a
 * turn, free (systems/battle.js). Attack is a plain strike (+0), named by
 * the weapon in hand (data/items.js `verb`); Guard gives `block` (and what
 * the rules add: `guardPlus`, `blockPlus`). Neither is a card. Use item,
 * End turn and Flee have rules of their own.
 */
export const BAR = Object.freeze({
  attack: Object.freeze({ bonus: 0 }),
  guard: Object.freeze({ block: 4, verb: 'Guard' }),
});

/**
 * Glow: the lantern's light in a fight (systems/battle.js). It runs 0 to
 * GLOW_MAX, each fight starts at GLOW_START, and a weapon's skill is paid
 * for with it: SKILL_GLOW_MIN at the least, so one turn's spare energy
 * never pays for a skill by itself.
 */
export const GLOW_START = 2;
export const GLOW_MAX = 5;
export const SKILL_GLOW_MIN = 2;

/** Materials a craft cost may name (crafting takes them from the pack). */
export const CRAFT_MATERIALS = Object.freeze(['wood', 'stone', 'herbs']);

const posInt = (v) => Number.isInteger(v) && v >= 1;

/** Problems with a battle card definition (empty if valid). */
export function validateBattleCard(d) {
  const problems = [];
  if (!d || typeof d !== 'object') return ['card must be an object'];
  if (typeof d.id !== 'string' || !d.id) problems.push('missing id');
  if (typeof d.name !== 'string' || !d.name) problems.push(`${d.id}: missing name`);
  if (typeof d.about !== 'string' || !d.about) problems.push(`${d.id}: missing about`);
  if (!Number.isInteger(d.cost) || d.cost < 0 || d.cost > 3) problems.push(`${d.id}: cost must be 0 to 3`);
  if (!RARITIES.includes(d.rarity)) problems.push(`${d.id}: rarity must be one of ${RARITIES.join(', ')}`);
  const does = ['attack', 'block', 'dodge', 'heal', 'draw', 'energy', 'fleeAnywhere', 'stagger', 'expose', 'bleed',
    'burn', 'lull', 'burst', 'might', 'focus', 'ward', 'doubleBlock', 'mend', 'later'];
  if (!does.some((k) => d[k])) problems.push(`${d.id}: a card must do something`);
  if (d.attack !== undefined) {
    const a = d.attack;
    if (!a || !Number.isInteger(a.bonus)) problems.push(`${d.id}: attack bonus must be an integer`);
    if (a && a.reach !== undefined) problems.push(`${d.id}: attacks have no reach (battles have no positions)`);
    if (a && a.all !== undefined && a.all !== true) problems.push(`${d.id}: attack all must be true`);
    if (a && a.others !== undefined && (!Number.isInteger(a.others) || a.all)) problems.push(`${d.id}: attack others must be an integer, and not with all`);
    if (a && a.hits !== undefined && (!posInt(a.hits) || a.hits < 2)) problems.push(`${d.id}: attack hits must be an integer >= 2`);
    if (a && a.block !== undefined && a.block !== true) problems.push(`${d.id}: attack block must be true`);
    if (a && a.spell !== undefined && a.spell !== true) problems.push(`${d.id}: attack spell must be true`);
    if (a && a.spell && (a.bonus < 1 || a.block || d.pierce || d.reach)) problems.push(`${d.id}: a spell has a power of 1 or more, and needs no pierce, reach or block`);
  }
  if (d.step !== undefined) problems.push(`${d.id}: cards can't step (battles have no positions)`);
  for (const k of ['block', 'dodge', 'heal', 'draw', 'energy', 'bleed', 'expose', 'stagger', 'ifBleeding', 'splash', 'burn', 'lull', 'might', 'focus', 'ward', 'pain', 'ifExposed', 'ifBurning', 'loud']) {
    if (d[k] !== undefined && !posInt(d[k])) problems.push(`${d.id}: ${k} must be an integer >= 1`);
  }
  for (const k of ['fleeAnywhere', 'pierce', 'aim', 'exhaust', 'retain', 'reach', 'sunder', 'leech', 'doubleBlock', 'mend', 'quick']) {
    if (d[k] !== undefined && d[k] !== true) problems.push(`${d.id}: ${k} must be true`);
  }
  if (typeof d.about === 'string' && !!d.quick !== /\bQuick\./.test(d.about)) problems.push(`${d.id}: a quick card says "Quick.", and no other does`);
  if (typeof d.about === 'string' && !!d.kindled !== /\bKindled\b/.test(d.about.replace(d.name ?? '', ''))) problems.push(`${d.id}: a kindled card says "Kindled", and no other does`);
  if (d.kindled !== undefined) {
    const k = d.kindled;
    if (!k || typeof k !== 'object' || Array.isArray(k) || !Number.isInteger(k.glow) || k.glow < 1 || k.glow > GLOW_MAX) problems.push(`${d.id}: kindled needs a glow of 1 to ${GLOW_MAX}`);
    else {
      const keys = Object.keys(k).filter((x) => x !== 'glow');
      if (keys.length === 0) problems.push(`${d.id}: kindled must change something`);
      for (const x of keys) if (!KINDLE_FIELDS.includes(x)) problems.push(`${d.id}: kindled can't change ${x}`);
      if (keys.every((x) => KINDLE_FIELDS.includes(x))) {
        const { kindled: _, glow: __, plus: ___, ...base } = { ...d, ...k };
        problems.push(...validateBattleCard({ ...base, about: base.about.replace(/\bKindled\b/g, '') }).map((x) => `${x} (kindled)`));
      }
    }
    if (d.kind !== 'technique') problems.push(`${d.id}: only a technique can be kindled`);
  }
  if (d.fleeAnywhere && does.some((k) => k !== 'fleeAnywhere' && d[k])) problems.push(`${d.id}: a flee card does nothing else`);
  if ((d.pierce || d.ifBleeding) && !d.attack) problems.push(`${d.id}: pierce and ifBleeding go with an attack`);
  if ((d.reach || d.sunder || d.leech || d.ifExposed || d.ifBurning) && !d.attack) problems.push(`${d.id}: reach, sunder, leech, ifExposed and ifBurning go with an attack`);
  if (d.burst !== undefined && !['bleed', 'burn'].includes(d.burst)) problems.push(`${d.id}: burst must be 'bleed' or 'burn'`);
  if (d.loud !== undefined && d.loud > 3) problems.push(`${d.id}: loud must be 1 to 3`);
  if (d.school !== undefined && d.school !== 'magic') problems.push(`${d.id}: unknown school ${d.school}`);
  if (d.later !== undefined) {
    const l = d.later;
    if (!l || typeof l !== 'object' || Array.isArray(l) || Object.keys(l).length === 0 || Object.entries(l).some(([k, v]) => !['energy', 'draw', 'block'].includes(k) || !posInt(v))) {
      problems.push(`${d.id}: later must be { energy?, draw?, block? } of integers >= 1`);
    }
  }
  if (d.followUp !== undefined) {
    const f = d.followUp;
    if (!f || typeof f !== 'object' || Array.isArray(f) || Object.keys(f).length === 0 || Object.entries(f).some(([k, v]) => !FOLLOW_UP_FIELDS.includes(k) || !posInt(v))) {
      problems.push(`${d.id}: followUp must be { bonus?, draw?, energy?, block? } of integers >= 1`);
    } else if (f.bonus && !d.attack) problems.push(`${d.id}: a follow-up bonus goes with an attack`);
  }
  if (d.splash !== undefined && (!d.attack || d.attack.all || d.attack.others !== undefined)) problems.push(`${d.id}: splash goes with a single-target attack`);
  if (d.aim && d.attack) problems.push(`${d.id}: a card that strikes needs no aim`);
  if ((d.bleed || d.expose || d.stagger || d.burn || d.lull || d.burst) && !d.attack && !d.aim) problems.push(`${d.id}: a status needs an attack or an aim`);
  if (d.kind !== undefined && d.kind !== 'technique') problems.push(`${d.id}: unknown kind ${d.kind}`);
  const charged = d.charges !== undefined || d.craft !== undefined;
  if (d.plural !== undefined && (typeof d.plural !== 'string' || !d.plural)) problems.push(`${d.id}: plural must be a non-empty string`);
  if (d.kind === 'technique' || charged) {
    if (!Number.isInteger(d.tier) || d.tier < 1 || d.tier > 3) problems.push(`${d.id}: tier must be 1 to 3`);
    else if (RARITIES.includes(d.rarity) && !RARITY_TIERS[d.tier - 1].includes(d.rarity)) problems.push(`${d.id}: a tier ${d.tier} card can't be ${d.rarity}`);
  }
  if (charged) {
    if (d.kind === 'technique') problems.push(`${d.id}: a technique has no charges`);
    if (d.plus !== undefined) problems.push(`${d.id}: a charged card can't be honed`);
    if (d.quick) problems.push(`${d.id}: a charged card never counts, so it is not quick`);
    if (!Number.isInteger(d.charges) || d.charges < 1 || d.charges > 3) problems.push(`${d.id}: charges must be 1 to 3`);
    const c = d.craft;
    if (!c || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length === 0) problems.push(`${d.id}: a charged card must have a craft cost`);
    else {
      for (const [m, n] of Object.entries(c)) {
        if (!CRAFT_MATERIALS.includes(m)) problems.push(`${d.id}: craft cost names unknown material ${m}`);
        if (!Number.isInteger(n) || n < 1) problems.push(`${d.id}: craft cost of ${m} must be an integer >= 1`);
      }
    }
  }
  if (d.plus !== undefined) {
    const p = d.plus;
    if (!p || typeof p !== 'object' || typeof p.about !== 'string' || !p.about) problems.push(`${d.id}: plus needs its own about`);
    else {
      for (const k of Object.keys(p)) if (!PLUS_FIELDS.includes(k)) problems.push(`${d.id}: plus can't change ${k}`);
      if (Object.keys(p).length < 2) problems.push(`${d.id}: plus must change something`);
      const { plus: _, ...base } = d;
      problems.push(...validateBattleCard({ ...base, ...p }).map((x) => `${x} (honed)`));
    }
  }
  return problems;
}

/** Problems with a gear item's `battleCards` list (empty if valid). Gear gives gear cards only. */
export function validateGearCards(item) {
  const problems = [];
  const cards = item.battleCards;
  if (!cards || typeof cards !== 'object' || Array.isArray(cards) || Object.keys(cards).length === 0) {
    return [`${item.id}: gear must list its battle cards`];
  }
  for (const [id, n] of Object.entries(cards)) {
    if (!battleCardDef(id)) problems.push(`${item.id}: unknown battle card ${id}`);
    else if (!GEAR_CARD_IDS.includes(id)) problems.push(`${item.id}: gear cannot give the card ${id}`);
    if (!Number.isInteger(n) || n < 1) problems.push(`${item.id}: count for ${id} must be an integer >= 1`);
  }
  return problems;
}

/**
 * Problems with a weapon's `skill` (empty if valid): `{ card, glow }`, a
 * gear card that none of the weapon's own `battleCards` is and that doesn't
 * exhaust (it is played turn after turn), for SKILL_GLOW_MIN to GLOW_MAX Glow.
 */
export function validateSkill(item) {
  const s = item.skill;
  if (!s || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).sort().join() !== 'card,glow') return [`${item.id}: a weapon's skill must be { card, glow }`];
  const problems = [];
  const c = battleCardDef(s.card);
  if (!c) problems.push(`${item.id}: unknown skill card ${s.card}`);
  else if (!GEAR_CARD_IDS.includes(s.card)) problems.push(`${item.id}: a skill must be a gear card, not ${s.card}`);
  else {
    if (Object.hasOwn(item.battleCards ?? {}, s.card)) problems.push(`${item.id}: its skill ${s.card} must not be among its battle cards`);
    if (c.exhaust) problems.push(`${item.id}: a skill can't exhaust`);
    if (c.fleeAnywhere) problems.push(`${item.id}: a skill can't be a way out of the fight`);
  }
  if (!Number.isInteger(s.glow) || s.glow < SKILL_GLOW_MIN || s.glow > GLOW_MAX) problems.push(`${item.id}: a skill costs ${SKILL_GLOW_MIN} to ${GLOW_MAX} Glow`);
  return problems;
}
