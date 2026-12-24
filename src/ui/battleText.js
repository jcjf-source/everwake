/**
 * Text and controls for the battle scene: battle events as sentences, the
 * scene's status line, the enemies with their intents and statuses, the
 * hand, the bar (Attack, Guard and the weapon's skill), the lantern's Glow,
 * the count of cards played, Keep and the basic actions.
 *
 * **Honest numbers.** Every number on a card, on the Attack button and on a
 * plate while something is shown comes from `battle.preview` (the real
 * action, done on a copy): armour, block and every weakness are in it, and
 * `sumLine` says how it adds up. A card, the Attack button or a basic
 * action is the *source*; `actionOf` is the battle action it is on the
 * selected enemy. Whom to strike is never asked: it is the enemy selected
 * in the scene. Only Use item can still need a choice (which item), staged
 * and pure (`startChoice`, `pickChoice`): UI state only, nothing is saved
 * and nothing happens until an action is taken.
 *
 * **The turn.** One bar action (Attack or Guard, free and giving 1 Glow, or
 * the weapon's skill, paid for in Glow: `battleSkillButton`, `battleGlow`), up to two cards
 * that count (`battlePlays`), then End turn, which may keep one unplayed
 * card for the next turn. Which card is kept is the scene's own state until
 * End turn is pressed: `keepToggled` marks it, `keepDue` says when a tap on
 * a card means that, and `actionOf` puts it in the action.
 */
import { BATTLE_MODIFIERS, termText } from '../data/battleModifiers.js';
import { ASPECTS, ASPECT_IDS, ENEMY_TYPES, SHROUDED, patternOf, phaseName, phaseOf, traitNow } from '../data/enemies.js';
import { AFFIXES, affixDef, rankOf } from '../data/elites.js';
import { ITEMS, itemDef } from '../data/items.js';
import { BAR, GLOW_MAX, battleCardDef, isTechnique } from '../data/battleCards.js';
import { BATTLE_ENERGY, HELD_ENERGY, SPORES_BRUSHED, SPORES_FULL, SPORES_HARM, USE_COST } from '../systems/battle.js';
import { describeBundle, itemNoun, RULE_LINES } from './itemText.js';
import { GEAR_AFFIXES, GEAR_AFFIX_IDS } from '../data/gearAffixes.js';
import { chargedName } from './pouchText.js';
import { KEYWORDS as CARD_KEYWORDS } from './cardFace.js';
import { GLYPHS } from './glyphs.js';
import { anEnemy, theEnemy, TheEnemy } from './enemyNames.js';
import { SEALED_NOTE } from './enemyText.js';

const The = TheEnemy;
// (A bar action carries its own `verb`: the weapon's, or "Guard". No event of a card says "Strike" any more.)
const cardName = (id) => battleCardDef(id)?.name ?? 'Attack';

const cap = (t) => t[0].toUpperCase() + t.slice(1);
const times = (n) => (n > 1 ? ` (${n} hits)` : '');

/** What each status is called, and what it does (for labels). */
export const STATUS_TEXT = Object.freeze({
  bleed: { name: 'Bleed', about: 'takes that much damage at the start of its turn, then 1 less each turn' },
  exposed: { name: 'Exposed', about: 'each card or Attack that strikes it deals 2 more, for that many of your turns' },
  staggered: { name: 'Staggered', about: 'its blows deal 2 less, for that many turns' },
  burn: { name: 'Burn', about: 'takes that much damage at the start of its turn, then a third less each turn' },
  lulled: { name: 'Asleep', about: 'does nothing for that many turns' },
});
/** What each lasting gift of your own is called. */
const BUFF_TEXT = Object.freeze({ might: 'Might', focus: 'Focus', ward: 'Ward' });

/** Plain-language explanation for any status, buff, or elite affix chip on a battle plate. */
const TAG_NOTES = Object.freeze({
  Block: 'Block: absorbs that much incoming damage until your next turn.',
  Ward: 'Ward: lasting block that stays between turns until broken.',
  Dodging: 'Dodging: the next enemy attack misses you completely.',
  Might: 'Might: your strikes deal that much more damage for the rest of this fight.',
  Focus: 'Focus: your spells deal that much more damage for the rest of this fight.',
  Bleed: `Bleed: ${STATUS_TEXT.bleed.about}.`,
  Burn: `Burn: ${STATUS_TEXT.burn.about}.`,
  Exposed: `Exposed: ${STATUS_TEXT.exposed.about}.`,
  Staggered: `Staggered: ${STATUS_TEXT.staggered.about}.`,
  Asleep: `Asleep: ${STATUS_TEXT.lulled.about}.`,
  Rage: 'Rage: each of its blows deals that much more, for the rest of this fight.',
  // What the far country lays on you (systems/battle.js): what it does, and which of your bar's actions answers it.
  Chill: 'Chill: you draw a card fewer at the start of each turn, then it drops by 1. Any Glow you spend burns it all off.',
  Spores: `Spores: at ${SPORES_FULL} they bloom as your turn begins, for ${SPORES_HARM} damage past block. Each Guard brushes ${SPORES_BRUSHED} off.`,
  Held: `Held: you begin each turn with ${HELD_ENERGY} energy less, and can’t flee. Damage what holds you to loosen its grip.`,
  Grip: 'Grip: it has hold of you. Each point of damage it takes loosens the grip by 1; at 0, asleep or fallen, it lets go.',
  Armour: 'Armour: each hit of a strike deals that much less (never less than 1). Spells and piercing blows go past it.',
  Parrying: 'Counter stance: each strike that leaves it standing takes that much damage back. Spells and Reach go unanswered.',
  Sealed: SEALED_NOTE,
  // A guardian's or a keeper's (data/enemies.js `unbowed`, `unbowedRage`): the chip says how much more it can lose this round.
  Unbowed: 'Unbowed: the number is the most health it can still lose this round. Your block won’t carry over. Some hit harder once held to it.',
});

/** Every trait a plate may name: each type's own, and those the marks of the seals give (data/enemies.js ASPECTS). */
const TRAIT_LIST = [...Object.values(ENEMY_TYPES).map((d) => d.trait), ...ASPECT_IDS.flatMap((a) => [ASPECTS[a].whole, ASPECTS[a].cracked]), SHROUDED].filter(Boolean);

/** Tooltip / toast explanation for a plate tag chip (e.g. "Exposed 2", "Warded +4", "Block 5"). */
export function tagNote(tag) {
  // An enemy's trait (data/enemies.js): the habit it punishes.
  const trait = tagTrait(tag);
  if (trait) return `${trait.name}: ${trait.about}`;
  const key = String(tag ?? '').split(' ')[0];
  if (Object.hasOwn(TAG_NOTES, key)) return TAG_NOTES[key];
  const lowerKey = key.toLowerCase();
  const affix = Object.values(AFFIXES).find((a) => a.name.toLowerCase() === lowerKey) ?? AFFIXES[tagAffix(tag)];
  if (affix) return `${affix.name}: ${affix.about}${AFFIX_ANSWER[affix.id] ? ` ${AFFIX_ANSWER[affix.id]}` : ''}`;
  return tag;
}

/**
 * What the place does to a fight, as pills for the whole of it:
 * `[{ text, note, good }]`. `terms`: data/battleModifiers.js ids
 * (systems/battleFlow.js fightTermsOf); `ground`: the ground's own rules
 * (terrainBattleRules: Ward in the woods, an extra play on high ground).
 * `extraPlays` is the shared number left from all firstQuick sources.
 * Show those in display order so two bonuses never promise the same remaining play.
 */
export function battleTermPills(terms = [], ground = {}, extraPlays = Infinity) {
  const GOOD = new Set(['asleep', 'rubble', 'hallowed', 'narrow', 'lit']);
  let shown = 0;
  function playPill(name) {
    const used = shown >= extraPlays;
    shown++;
    const about = used
      ? 'Your card used the extra play. It cost its usual energy and didn’t count towards the turn limit.'
      : BATTLE_MODIFIERS.readied.about;
    return { text: `${name} · ${used ? 'Used' : '+1 play'}`, note: `${name}: ${about}`, good: true };
  }
  const pills = terms.map((id) => BATTLE_MODIFIERS[id]).filter(Boolean)
    .map((m) => m.rules.firstQuick
      ? playPill(m.name)
      : { text: m.name, note: `${m.name}: ${m.about}`, good: GOOD.has(m.id) });
  if (ground.startWard) pills.push({ text: `Cover · Ward ${ground.startWard}`, note: `Cover: the trees give you Ward ${ground.startWard} as the fight starts.`, good: true });
  if (ground.firstQuick) pills.push(playPill('High ground'));
  return pills;
}

/** How to fight each affix, in a few words (docs/GAME_DESIGN.md "Elites"). */
export const AFFIX_ANSWER = Object.freeze({
  enraged: 'End it fast.',
  warded: 'Break or go round its block: spells, Bleed, big hits.',
  vengeful: 'Block first, or use Reach and spells.',
  wakeful: 'No sleeping or staggering it.',
  hushed: 'The land hears it after the fight: mind the Wake.',
  rallying: 'Its kin come in already hurt: strike them all.',
  shrouded: 'Use steel, Bleed or Burn; a spell still lands for half.',
});

/** What an enemy's named step is called when it acts ("charges into you"), by step name. */
const ATTACK_VERB = Object.freeze({
  charge: 'charges into you', bite: 'bites', lunge: 'lunges at you', mob: 'mobs you', blast: 'looses its light at you', maul: 'mauls you',
  hammer: 'brings its hammer down', sweep: 'sweeps its hammer round', slam: 'slams down on you', lash: 'lashes you',
  gore: 'runs you down', trample: 'tramples you', toss: 'tosses its antlers', drag: 'drags at you', pullUnder: 'pulls you under', chillTouch: 'lays a cold hand on you',
  reap: 'reaps', sear: 'sears you', vent: 'looses all its heat', smother: 'smothers you', swipe: 'swipes at you', dust: 'beats its wings over you',
  breakGuard: 'turns your guard on you', longBlow: 'brings down the long blow',
  counter: 'strikes back', vengeance: 'answers your blow (Vengeful)', parry: 'parries and strikes back', coil: 'bites from its coil', hackles: 'snaps back at you',
});
/** What a waiting step looks like when it happens. */
const WAIT_TEXT = Object.freeze({
  windUp: 'gathers itself to charge', gather: 'gathers itself', channel: 'draws in light', circle: 'circles',
  lowerAntlers: 'lowers its antlers', roots: 'takes hold of you with its roots', puff: 'puffs out its spores', breath: 'breathes out the winter', draw: 'draws in its heat',
  shed: 'sheds its dust', drawnIn: 'folds its wings and watches your light', thrown: 'finds its feet', rising: 'gets up', reeling: 'reels', drawBreath: 'draws a long breath',
  toss: 'lifts its head', parry: 'lowers its guard', coil: 'uncoils', hackles: 'settles', asleep: 'sleeps', heldBack: 'is held back behind the one in front',
});
/** What a guarding step is called. */
const GUARD_VERB = Object.freeze({ coil: 'coils', wheel: 'wheels away', raiseWard: 'raises its ward', knit: 'knits itself closed', sink: 'sinks out of reach', rime: 'grows a coat of ice' });
/** What a roar that is not a roar is called: as it happens, as it is shown, and on a plate. */
const ROAR_TEXT = Object.freeze({ stoke: { acts: 'stokes itself', will: 'will stoke itself', plate: 'Stoking', short: 'Stokes' } });
/** Named blows of the countries' creatures as they are shown: the sentence, and the plate (for both widths). */
const BLOW_TEXT = Object.freeze({
  gore: ['will run you down', 'Charges'], trample: ['will trample you', 'Tramples'], drag: ['will drag at you', 'Drags'], pullUnder: ['will pull you under', 'Pulls under'],
  chillTouch: ['will lay a cold hand on you', 'Touches'], reap: ['will reap', 'Reaps'], sear: ['will sear you', 'Sears'], vent: ['will loose all its heat', 'Looses its heat'],
  breakGuard: ['will turn your guard on you', 'Breaks your guard'], longBlow: ['will bring down the long blow', 'The long blow'],
  smother: ['will smother you', 'Smothers'], swipe: ['will swipe at you', 'Swipes'], dust: ['will beat its wings over you', 'Dusts you'],
});
/** Their waits, the same way. */
const WAITS = Object.freeze({
  lowerAntlers: ['is lowering its antlers: it charges next turn', 'Antlers down'], roots: ['is reaching for you with its roots', 'Roots'], puff: ['is swelling with spores', 'Puffing'],
  breath: ['is drawing a breath of winter', 'Breathing'], draw: ['is drawing in its heat: it looses it next turn', 'Drawing heat'], shed: ['is shedding its dust', 'Shedding'],
  drawnIn: ['is watching your light: it comes for it next turn', 'Watching your light'], thrown: ['is thrown off its feet: it will do nothing this turn', 'Thrown'], rising: ['is getting up again: it will do nothing this turn', 'Getting up'],
  reeling: ['is reeling: it will do nothing this turn', 'Reeling'], drawBreath: ['is drawing breath for the long blow', 'Drawing breath'],
});

/** What is said as a `staged` enemy falls into a new phase, by the phase's name (data/enemies.js). */
const PHASE_TEXT = Object.freeze({
  'The three seals': 'reels, and its ward goes out: it takes up the marks of the three seals',
  'The last watch': 'reels, and lets the ward go for good: it watches you, and will answer the last thing you do',
});
/** What is said as one that watches you turns to what you did (data/enemies.js `watch`). */
const TURN_TEXT = Object.freeze({ strike: 'turns to your blow, and lifts its hammer', guard: 'turns to your guard', still: 'watches' });

// ---------------------------------------------------------------- events

/** Only the first loud card needs to explain Hushed. The saved noise total
 * starts at zero and only increases, so this also holds after a reload. */
export const firstHushedNoise = (e) => e.hushed !== undefined && e.total === e.noise;

/** One battle event (systems/battle.js, systems/battleFlow.js) as a short sentence, '' if it says nothing, or null if it is not one. */
export function describeBattleEvent(e) {
  switch (e.type) {
    case 'battleStarted': {
      const names = e.enemies.map((t) => theEnemy(t));
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
      // The terms of the place (data/battleModifiers.js), said as the fight starts.
      return [`Battle with ${list}`, ...(e.terms ?? []).map(termText)].join(' · ');
    }
    case 'battleStrike': {
      const notes = [e.pierce ? 'pierces' : '', e.exposed ? 'exposed' : '', e.shattered ? `${ENEMY_TYPES[e.enemy]?.trait?.id === 'brittle' ? 'brittle' : 'stone breaks'}: half as much again` : '', e.dulled ? `stone: ${e.dulled} less a hit` : '', e.scattered ? `scattered: ${e.scattered} less a hit` : '', e.blocked ? `${e.blocked} blocked${e.hide ? ', its hide' : ''}` : ''].filter(Boolean);
      return `${e.verb ?? cardName(e.card)}: ${theEnemy(e.enemy)} takes ${e.damage}${times(e.hits)}${notes.length ? ` (${notes.join(', ')})` : ''} · ${e.health}/${e.maxHealth}`;
    }
    case 'battleEnemyDown': return `${The(e.enemy)} falls`;
    case 'battleSplash': return `${cardName(e.card)} splashes ${theEnemy(e.enemy)}: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleStatus': return `${e.rider ? `${e.verb ?? 'Attack'}: ` : ''}${The(e.enemy)}: ${STATUS_TEXT[e.status].name} ${e.total}`;
    case 'battleBleed':
      return e.player ? `You bleed: ${e.damage} damage · health ${e.health}/${e.maxHealth}` : `${The(e.enemy)} bleeds: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleHeal': return `${cardName(e.card)}: +${e.healed} health · ${e.health}/${e.maxHealth}`;
    case 'battleBurn': return `${The(e.enemy)} burns: ${e.damage} · ${e.health}/${e.maxHealth}`;
    // Regrowth (data/enemies.js `trait`): it was not bleeding as its turn began.
    case 'battleRegrow': return `${The(e.enemy)} grows back ${e.heal} · ${e.health}/${e.maxHealth}`;
    case 'battleBurst': return `${cardName(e.card)}: ${theEnemy(e.enemy)}’s ${STATUS_TEXT[e.status].name} takes ${e.damage} at once · ${e.health}/${e.maxHealth}`;
    case 'battleBuff': return `${cardName(e.card)}: ${BUFF_TEXT[e.buff]} ${e.total}`;
    case 'battlePain': return e.damage ? `${cardName(e.card)} costs you ${e.damage} health · ${e.health}/${e.maxHealth}` : '';
    case 'battleMend': return `${cardName(e.card)}: your bleeding stops`;
    case 'battleLater': return `${cardName(e.card)}: set by for your next turn`;
    case 'battleKept': return '';
    case 'battleKeptCard': return `You kept ${cardName(e.card)}`;
    // The lantern's Glow: spent on the weapon's skill, taken by the round's first blow to land, or gained from the bar or spare energy.
    case 'battleGlow':
      if (e.why === 'skill') return `${cardName(e.card)}: ${-e.change} Glow spent (${e.total} left)`;
      if (e.why === 'kindle') return `${cardName(e.card)} is kindled: ${-e.change} Glow spent (${e.total} left)`;
      if (e.why === 'kill') return `${cardName(e.card)} fells it: Glow +${e.change} back (${e.total} of ${GLOW_MAX})`;
      if (e.why === 'second') return `${cardName(e.card)}, your second card: Glow +${e.change} (${e.total} of ${GLOW_MAX})`;
      if (e.why === 'hit') return `The blow dims your lantern: Glow −${-e.change} (${e.total} of ${GLOW_MAX})`;
      if (e.why === 'lamplit' || e.why === 'flaring') return `${e.why === 'lamplit' ? 'Lamplit' : 'Flaring'}: ${-e.change} Glow spent (${e.total} left)`;
      return `${e.why === 'energy' ? 'Energy left over: ' : ''}Glow +${e.change} (${e.total} of ${GLOW_MAX})`;
    case 'battleNoise': return firstHushedNoise(e) ? `Hushed makes ${cardName(e.card)} twice as loud` : '';
    case 'battleResisted': return e.status === 'staggered' ? `${The(e.enemy)} can’t be staggered` : e.status === 'bleed' ? `${The(e.enemy)} has nothing to bleed` : e.status === 'burn' ? `${The(e.enemy)} will not burn` : `${The(e.enemy)} will not sleep`;
    case 'battleCardSpent': return `${cardName(e.card)} is spent`;
    case 'battleExhausted': return '';
    case 'battleFollowUp': return `${cardName(e.card)}: follow-up`;
    case 'battleBlock': return `${e.verb ?? cardName(e.card)}: ${e.block} block (${e.total} now)`;
    case 'battleDodge': return `${cardName(e.card)}: the next attack will miss`;
    case 'battleEnergy': return `${cardName(e.card)}: +${e.energy} energy`;
    case 'battleDraw': return e.drawn ? `${cardName(e.card)}: you draw ${e.drawn}` : '';
    case 'battleUsed': return `You use ${itemNoun(e.item)}: +${e.healed} health${e.halved ? ' (halved)' : ''} · ${e.health}/${e.maxHealth}`;
    // What the far country lays on you, and how it is shaken off (systems/battle.js).
    case 'battleAfflicted':
      if (e.status === 'grip') return `${The(e.enemy)} has hold of you: deal it ${e.total} to break free`;
      return e.status === 'chill' ? `You are chilled (${e.total}): a card fewer each turn, until you spend Glow` : `Spores settle on you: ${e.total} of ${SPORES_FULL}`;
    case 'battleShaken': return e.status === 'chill' ? 'Your light burns the Chill off' : `You brush off ${e.amount} ${e.amount === 1 ? 'Spore' : 'Spores'} (${e.total} left)`;
    case 'battleNumbed': return `Chilled: you draw a card fewer${e.left ? ` (Chill ${e.left})` : ''}`;
    case 'battleBloom': return `The spores bloom: ${e.damage} damage · health ${e.health}/${e.maxHealth}`;
    case 'battleGripBroken': return `${The(e.enemy)} lets go of you`;
    case 'battleDrained': return `${The(e.enemy)} heals ${e.heal} on what it took · ${e.health}/${e.maxHealth}`;
    case 'battleEnemyThrown': return `${The(e.enemy)} breaks on your block: thrown, and off balance`;
    case 'battleEnemyBalked': return `${The(e.enemy)} is hurt too much to go on: it ${{ stoke: 'grows no hotter' }[e.name] ?? 'does nothing'}`;
    case 'battleEnemyRises': return `${The(e.enemy)} gets up again · ${e.health}/${e.maxHealth}`;
    case 'battleEmbers': return `${The(e.enemy)} bursts: ${e.damage} damage to you${e.blocked ? ` (${e.blocked} blocked)` : ''} · health ${e.health}/${e.maxHealth}`;
    case 'battleScorched': return `${The(e.enemy)} is caught in the burst: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleThorns': return `${The(e.enemy)} catches on your thorns: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleEnemyAttack': {
      const what = `${The(e.enemy)} ${ATTACK_VERB[e.name] ?? 'attacks'}`;
      const notes = [e.hits > 1 ? `${e.hits} hits` : '', e.pastWard ? 'past your block and Ward' : e.past ? 'past your block' : '', e.blocked ? `${e.blocked} blocked` : ''].filter(Boolean);
      return `${what}: ${e.damage} damage${notes.length ? ` (${notes.join(', ')})` : ''}${e.bleed ? ` · you are bleeding (${e.bleed})` : ''} · health ${e.health}/${e.maxHealth}`;
    }
    case 'battleEnemyMissed': return e.charge ? `${The(e.enemy)} charges past you` : `${The(e.enemy)} misses`;
    case 'battleEnemyWait': return `${The(e.enemy)} ${WAIT_TEXT[e.name] ?? 'waits'}${e.block ? ` (${e.block} block)` : ''}${e.rage ? `, and grows stronger: +${e.rage} attack` : ''}`;
    // A blow from behind a ward that was broken: it never comes.
    case 'battleEnemyBroken': return `${The(e.enemy)}’s ward is broken: the blow never comes`;
    case 'battleEnemyPhase': return e.reels ? `${The(e.enemy)} ${PHASE_TEXT[e.name] ?? 'reels, and begins again'}` : `${The(e.enemy)} is hurt, and stands the harder for it`;
    case 'battleEnemyAnswers': return `${The(e.enemy)} ${TURN_TEXT[e.answer]}`;
    case 'battleEnemyDefend': {
      if (e.affix === 'sealed') return `${The(e.enemy)} draws on the seal (${e.block} block)`;
      if (e.affix) return `${The(e.enemy)}’s ward closes again (${e.block} block)`;
      const also = [e.staunched ? `its wounds close (${e.staunched} Bleed gone)` : '', e.rage ? `+${e.rage} attack` : ''].filter(Boolean);
      return `${The(e.enemy)} ${GUARD_VERB[e.name] ?? 'guards'} (${e.block} block)${also.length ? ` · ${also.join(' · ')}` : ''}`;
    }
    case 'battleEnemyWard': return `${The(e.enemy)} raises a ward: ${e.block} block for every enemy`;
    case 'battleEnemyRoar': return e.trait === 'provoked' ? `${The(e.enemy)} is provoked: +${e.rage} attack` : e.trait === 'unbowed' ? `${The(e.enemy)} digs in: +${e.rage} attack` : e.trait === 'drinksLight' ? `${The(e.enemy)} drinks the light of ${e.card ? cardName(e.card) : 'your blow'}: +${e.rage} attack` : e.affix ? `${The(e.enemy)}’s rage grows: +${e.rage} attack` : `${The(e.enemy)} ${ROAR_TEXT[e.name]?.acts ?? 'roars'}: +${e.rage} attack`;
    case 'battleFled': return e.card ? `${cardName(e.card)}: you slip away` : '';
    // W09: a waystone's hold.
    case 'battleArrived': {
      const names = e.enemies.map((x) => anEnemy(x.enemy));
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
      return `${cap(list)} ${e.enemies.length > 1 ? 'arrive' : 'arrives'}${e.waiting ? ` · ${e.waiting} more to come` : ''}`;
    }
    case 'battleHeld': return `You hold the stone for ${e.turns} turns`;
    case 'battleTurn': case 'battleWon': case 'battleDefeated':
      return ''; // the panel shows the new hand; battleEnded says how it went
    case 'battleEnded': {
      const loot = describeBundle(e.loot ?? {});
      if (e.outcome === 'won') return `Battle won${loot ? ` · you take ${loot}` : ''}`;
      if (e.outcome === 'fled') return `You flee the battle${loot ? ` · you take ${loot}` : ''}`;
      return '';
    }
    case 'spoilsOffered': return '';
    case 'tradeOffered': return '';
    case 'masteryOffered': return '';
    case 'enemyDefeated': return e.battle ? '' : null;
    default: return null;
  }
}

/** Why a battle action was refused (nothing happens). */
export function describeBattleRefused(reason, terms = []) {
  switch (reason) {
    case 'noBattle': return 'There is no battle';
    case 'over': return 'The battle is over';
    case 'noCard': return 'That card is not in your hand';
    case 'noEnergy': return 'Not enough energy: end your turn';
    case 'barUsed': return 'You have used Attack, Guard or your skill this turn';
    case 'noSkill': return 'You have no weapon in hand, so no skill';
    case 'noGlow': return 'Not enough Glow for your skill: Attack or Guard to gain some';
    case 'cardLimit': return 'You have played your cards for this turn';
    case 'keepLimit': return 'You can’t keep that many cards';
    case 'noTarget': return 'No enemy there to strike';
    case 'noItem': return 'You have none of that left';
    case 'fullHealth': return 'You are at full health';
    case 'notUsable': return 'That cannot be used';
    case 'noFlee': return terms.includes('cornered') ? 'You’re cornered and can’t flee' : 'Your Weeping Stone won’t let you flee';
    case 'held': return 'It has hold of you: hurt it until it lets go, and then flee';
    default: return `You cannot do that (${reason})`;
  }
}

// ---------------------------------------------------------------- the scene

/**
 * An enemy's name by its affixes (a list, or none; data/elites.js): an
 * elite goes by its one affix ("Enraged Wolf"), a champion by its rank
 * ("Champion Wolf": its two affixes are on its plate).
 */
export function eliteName(type, affixes) {
  const name = ENEMY_TYPES[type]?.name ?? type;
  const rank = rankOf(affixes);
  if (!rank) return name;
  return rank.id === 'champion' ? `Champion ${name}` : `${affixDef(affixes[0])?.name ?? 'Elite'} ${name}`;
}

/**
 * Enemy display names: "Wolf", or "Wolf 1", "Wolf 2" when there are several of a kind (by id).
 * An elite or a champion goes by its own name, and is not counted among the plain ones.
 */
export function enemyNames(enemies) {
  const out = new Map();
  const kind = (e) => eliteName(e.type, e.affixes);
  for (const k of new Set(enemies.map(kind))) {
    const same = enemies.filter((e) => kind(e) === k).sort((x, y) => x.id - y.id);
    same.forEach((e, i) => out.set(e.id, same.length > 1 ? `${k} ${i + 1}` : k));
  }
  return out;
}

/**
 * One affix of enemy `e` as a plate badge: what it does in two or three words
 * and a number, not its name (the name is on the plate already, and the badge
 * has to be read in a glance): "Grows +1", "Hits back 3", "Loud ×2".
 */
function affixTag(battle, e, affix) {
  switch (affix) {
    case 'enraged': return e.fury >= AFFIXES.enraged.most ? 'Grown full' : `Grows +${AFFIXES.enraged.rage}`;
    case 'warded': return `Re-blocks ${AFFIXES.warded.block}`;
    case 'vengeful': {
      const d = e.intent?.kind === 'counter' ? null : battle.previewCounter(e.id);
      return d ? `Hits back ${d.each}` : 'Hits back';
    }
    case 'wakeful': return 'Can’t sleep';
    case 'hushed': return `Loud ×${AFFIXES.hushed.noise}`;
    case 'rallying': return 'Brought kin';
    case 'shrouded': return 'Spells ½';
    default: return affixDef(affix)?.name ?? String(affix);
  }
}

/** Which affix a badge's first word stands for (affixTag), and the older wordings ("Vengeful ↩3"). */
const AFFIX_BY_WORD = Object.freeze({
  grows: 'enraged', grown: 'enraged', 're-blocks': 'warded', hits: 'vengeful', 'can’t': 'wakeful', loud: 'hushed', brought: 'rallying', spells: 'shrouded',
  enraged: 'enraged', warded: 'warded', vengeful: 'vengeful', wakeful: 'wakeful', hushed: 'hushed', rallying: 'rallying', shrouded: 'shrouded',
});

/** The affix a plate tag stands for, or null. */
export function tagAffix(tag) {
  const id = AFFIX_BY_WORD[String(tag ?? '').split(' ')[0].toLowerCase()];
  return id ?? null;
}

/** The glyph a status word is drawn with (ui/glyphs.js). */
const STATUS_GLYPH = Object.freeze({
  Armour: 'armour', Block: 'block', Ward: 'ward', Bleed: 'bleed', Burn: 'burn', Exposed: 'exposed', Staggered: 'staggered', Asleep: 'asleep',
  Might: 'might', Focus: 'focus', Rage: 'enraged', Dodging: 'dodge', Chill: 'chill', Spores: 'spores', Held: 'held', Grip: 'held',
});

/** The trait a plate tag names (data/enemies/types.js), or null. */
export const tagTrait = (tag) => TRAIT_LIST.find((t) => t.name === tag) ?? null;

/** The glyph a plate tag is drawn with: an affix's own, a trait's (by its id), a status's, or null. */
export function tagGlyph(tag) {
  const affix = tagAffix(tag);
  if (affix) return affix;
  const trait = tagTrait(tag);
  if (trait) return Object.hasOwn(GLYPHS, trait.id) ? trait.id : null;
  return STATUS_GLYPH[String(tag ?? '').split(' ')[0]] ?? null;
}

/** An elite's or a champion's affixes as plate tags, in order; none for a plain enemy. */
export const affixTags = (battle, e) => (e.affixes ?? []).map((a) => affixTag(battle, e, a));

/** An elite's name already says its affix. A champion needs both names. */
export const affixNotes = (e) => [...(e.affixes ?? []).map((id) => {
  const affix = affixDef(id);
  if (!affix) return id;
  return e.affixes.length === 1 ? affix.about : `${affix.name}: ${affix.about}`;
}), ...(e.sealed ? [SEALED_NOTE] : [])];

/**
 * "Turn 2 · Energy 2/3 · Cards 1/2 · Guard used · Glow 3/5 · Health 18/24 · Block 3 · Deck 4 · Discard 2"
 * (the bar: "Swing or Guard ready" until it is used); in a waystone's hold
 * (W09) it opens "Hold the stone: turn 2 of 6 · 2 more to come".
 */
/**
 * The bar's state in words, for the status line and the hint (`ready`: what to say of an unused bar). With a
 * Twin-wick charm (`turnState().both`) Attack and Guard are each said apart until both are used.
 */
function barSaid(t, ready) {
  if (t.both && !t.skilled && (t.attacked || t.guarded) && !(t.attacked && t.guarded)) return t.attacked ? `${t.verb} used, Guard ready` : `Guard used, ${t.verb} ready`;
  if (t.both && t.attacked && t.guarded) return `${t.verb} and Guard used`;
  return t.bar ? `${t.bar === 'attack' ? t.verb : t.bar === 'skill' ? t.skill.name : 'Guard'} used` : ready;
}

const extraPlaysLeft = (n) => `${n} extra play${n > 1 ? 's' : ''} left this fight`;

export function describeBattleStatus(battle) {
  const p = battle.player();
  const turn = describeBattleTurn(battle);
  const yours = playerTags(battle);
  const t = battle.turnState();
  const bar = barSaid(t, t.both ? `${t.verb} and Guard ready` : `${t.verb} or Guard ready`);
  const cards = `Cards ${t.played}/${t.limit}${t.free ? `, ${extraPlaysLeft(t.free)}` : ''}`;
  return [turn, `Energy ${p.energy}/${BATTLE_ENERGY + battle.rules().energy}`, cards, bar, `Glow ${t.glow}/${t.glowMax}`, `Health ${p.health}/${p.maxHealth}`, ...yours,
    `Deck ${battle.drawCount()}`, `Discard ${battle.discardCount()}`].join(' · ');
}

/** Which turn it is: "Turn 2", or in a waystone's hold "Hold the stone: turn 2 of 6 · 2 more to come". */
export function describeBattleTurn(battle) {
  const hold = battle.hold?.() ?? null;
  return hold
    ? `Hold the stone: turn ${Math.min(battle.turn(), hold.turns)} of ${hold.turns}${hold.waiting ? ` · ${hold.waiting} more to come` : ''}`
    : `Turn ${battle.turn()}`;
}

/** Your own statuses as short tags: `["Block 3", "Dodging"]`. */
const playerTags = (battle, p = battle.player()) => [
  battle.held?.() ? 'Held' : '', p.chill ? `Chill ${p.chill}` : '', p.spores ? `Spores ${p.spores}/${SPORES_FULL}` : '',
  p.block ? `Block ${p.block}` : '', p.ward ? `Ward ${p.ward}` : '', p.dodge ? 'Dodging' : '', p.bleed ? `Bleed ${p.bleed}` : '',
  p.might ? `Might ${p.might}` : '', p.focus ? `Focus ${p.focus}` : '',
].filter(Boolean);

/**
 * What the scene shows round the fight, as numbers: the turn, your energy
 * (the orb), the piles, and your health and statuses (under your figure):
 * `{ turn, energy, maxEnergy, draw, discard, health, maxHealth, tags }`.
 */
export function battleTable(battle) {
  const p = battle.player();
  return {
    turn: describeBattleTurn(battle), energy: p.energy, maxEnergy: BATTLE_ENERGY + battle.rules().energy,
    draw: battle.drawCount(), discard: battle.discardCount(), exhausted: battle.exhaustedCount?.() ?? 0, health: p.health, maxHealth: p.maxHealth, tags: playerTags(battle),
  };
}

/** The damage an attack intent shows: "4", or "2×3" for several hits. */
const damageText = (d) => (d.hits > 1 ? `${d.each}×${d.hits}` : String(d.total));

/** What a step lays on you (data/enemies.js), as short tags: `["Bleed 2", "Chill 1"]`. */
const laidTags = (it) => [it.bleed ? `Bleed ${it.bleed}` : '', it.chill ? `Chill ${it.chill}` : '', it.spores ? `Spores ${it.spores}` : '', it.grip ? `Grip ${it.grip}` : ''].filter(Boolean);
const andList = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] ?? '');
/** What a blow gains from the state you are in (data/enemies.js `on`), in words: a thing to undo before it lands. */
const PREY_TEXT = Object.freeze({
  bleed: { on: 'because you are bleeding', off: 'if you are bleeding', tag: 'Bleed' }, chill: { on: 'because you are chilled', off: 'if you are chilled', tag: 'Chill' },
  hold: { on: 'because it holds you', off: 'if it holds you', tag: 'its hold' }, spores: { each: 'for each Spore on you', tag: 'Spores' }, glow: { each: 'for each Glow you hold', tag: 'your Glow' },
  block: { each: 'for each block you hold', tag: 'your block' },
});
/** Is the state a blow feeds on yours now? */
const preyed = (battle, e, it) => !!it.on && (it.on === 'hold' ? e.grip > 0 : battle.player()[it.on] > 0);
function preyText(battle, e, it) {
  if (!it.on) return '';
  const t = PREY_TEXT[it.on];
  if (t.each) return `${it.by} more ${t.each}`;
  return preyed(battle, e, it) ? `${it.by} of it ${t.on}` : `${it.by} more ${t.off}`;
}
/** The block you hold against a blow that breaks on it. */
const holds = (battle, n) => { const p = battle.player(); return p.block + p.ward >= n; };
/** The rest of what a blow does, as clauses: what breaks it, what feeds it, what it feeds. */
function blowNotes(battle, e, it) {
  return [
    it.breaks ? (holds(battle, it.breaks) ? `your block will break it: thrown, and off balance` : `meet it with ${it.breaks} block and it is thrown, off balance`) : '',
    preyText(battle, e, it),
    it.drain ? `what gets through heals it${it.drain > 1 ? `, ${it.drain} for 1` : ''}` : '',
    it.vent ? 'its Rage counts twice, and is spent' : '',
  ].filter(Boolean);
}
/** What would stop a step that can be balked (data/enemies.js `balk`), in words; '' for any other. */
function balkText(e, it, short = false) {
  if (!it.balk) return '';
  const left = it.balk - (e.hurt ?? 0);
  if (left <= 0) return short ? 'stopped' : 'hurt enough: it won’t';
  return short ? `${left} damage stops it` : `deal it ${left} this turn and it won’t`;
}

/** How to meet each mark of the seals (data/enemies.js `aspect`, `t` the trait it gives): the sentence, and a word or two for a plate. */
const MARK_ANSWER = Object.freeze({
  stone: { say: (t, cracked) => `one ${cracked ? 'hit' : 'strike'} of ${t.from} or more does half as much again${cracked ? '' : '; spells do half, and Bleed and Burn don’t take hold'}`, plate: 'Hit hard once' },
  thorn: { say: (t) => `it grows back ${t.heal} as the turn ends unless it is bleeding`, plate: 'Make it bleed' },
  iron: { say: () => 'spells and Burn are not answered, and it can’t be made to bleed', plate: 'Spells, or block first' },
});
/** What the mark it wears asks of you, as one sentence. */
function markText(e) {
  const { aspect, cracked } = e.intent;
  return `wears the mark of ${aspect}${cracked ? ', cracked' : ''}: ${MARK_ANSWER[aspect].say(traitNow(e.type, e.intent), !!cracked)}`;
}
/** A mark still to come, in words: "thorn, whole". */
const markName = (e, aspect) => `${aspect}, ${e.cracked.includes(aspect) ? 'cracked' : 'whole'}`;
/** The marks it takes up once it is done reeling, in their order ([] if it isn't, or takes up none). */
function marksAhead(e) {
  if (e.intent?.name !== 'reeling') return [];
  return patternOf(ENEMY_TYPES[e.type], e.health, e.maxHealth, e.cracked).map((s) => s.aspect).filter(Boolean);
}
/** The mark it will wear next turn, in words ('' if none: its pattern is read as it stands). */
function nextMark(e) {
  const pattern = patternOf(ENEMY_TYPES[e.type], e.health, e.maxHealth, e.cracked);
  const next = pattern[(e.turns + 1) % pattern.length]?.aspect;
  return next ? `next turn, the mark of ${markName(e, next)}` : '';
}
/** The part of a turned guard that isn't your block: "9 and your block". */
const turnedBase = (battle, e, g) => g.total - (e.intent.answers.guard.on === 'block' ? e.intent.answers.guard.by * battle.player().block : 0);

/**
 * What one that watches you (data/enemies.js `watch`) says. The Stair-warden: a line for each answer still to be had,
 * the one it would give now marked, then how to meet it (the message over the hand keeps the lines: css/battle.css).
 */
function watchText(battle, e) {
  const a = battle.previewAnswers(e.id);
  if (e.intent.answers.guard.kind==='wait') {
    const {strike,guard,still}=e.intent.answers;
    const lines={
      strike:'Strike last: '+a.strike.total+' damage − your block'+(strike.bleed?', Bleed '+strike.bleed+' if it gets through':''),
      guard:'Guard last: no hit, and it is open to +'+guard.open+' damage',
      still:'Neither: +'+still.rage+' Rage unless hit for '+still.balk,
    };
    return ['answers your last move this turn',
      ...Object.keys(lines).filter(k=>k!=='still' || a.now==='still').map(k=>(k===a.now?'▸ ':'')+lines[k])].join('\n');
  }
  const lines = {
    strike: `Strike last: ${a.strike.total} damage − your block`,
    guard: a.now === 'guard' ? `Guard last: ${a.guard.total} damage, past block and Ward`
      : `Guard last: ${turnedBase(battle, e, a.guard)} + your block, past block and Ward`,
    still: `Neither: no damage now, then ${a.still.next?.total ?? 0} next turn`,
  };
  return [
    'answers your last move each turn',
    ...Object.keys(lines).filter((k) => k !== 'still' || a.now === 'still').map((k) => `${k === a.now ? '▸ ' : ''}${lines[k]}`),
    'Guard first and strike last, and your block counts.',
  ].join('\n');
}
/**
 * The same for a plate (`narrow`: one as narrow as a phone's in a crowd): a line for each answer still to be had
 * (css/battle.css keeps the lines), the one it would give now marked.
 */
function watchBrief(battle, e, narrow) {
  const a = battle.previewAnswers(e.id);
  const last = narrow ? '' : ' last';
  const lines = e.intent.answers.guard.kind==='wait' ? {
    strike:'Strike'+last+' · '+a.strike.total,
    guard:'Guard'+last+' · no hit',
    still:'Wait · +'+e.intent.answers.still.rage+' Rage',
  } : {
    strike: `Strike${last}: ${a.strike.total}${narrow ? '' : ' − block'}`,
    guard: a.now === 'guard' ? `Guard${last}: ${a.guard.total}${narrow ? '' : ' past block'}` : `Guard${last}: ${turnedBase(battle, e, a.guard)}${narrow ? '+' : ' + '}block`,
    still: `${narrow ? 'Wait' : 'Neither'}: ${a.still.next?.total ?? 0} next${narrow ? '' : ' turn'}`,
  };
  return Object.keys(lines).filter((k) => k !== 'still' || a.now === 'still').map((k) => `${k === a.now ? '▸ ' : ''}${lines[k]}`).join('\n');
}

/** What an enemy's intent says: "will attack: 3 damage". */
export function describeIntent(battle, e) {
  if (e.intent?.answers) return watchText(battle, e);
  const said = describeStep(battle, e);
  const ahead = marksAhead(e);
  if (ahead.length) return `${said} · then the marks, a turn each: ${ahead.map((a) => markName(e, a)).join('; ')}`;
  return e.intent?.aspect ? [markText(e), said, nextMark(e)].filter(Boolean).join(' · ') : said;
}

/** What the step it shows says, a mark it wears apart. */
function describeStep(battle, e) {
  const it = e.intent;
  switch (it?.kind) {
    case 'attack': {
      const d = battle.previewIntent(e.id);
      const verb = (BLOW_TEXT[it.name]?.[0] ?? { charge: 'will charge', lunge: 'will lunge', bite: 'will bite', mob: 'will mob you', blast: 'will loose its light', maul: 'will maul you', hammer: 'will bring its hammer down', sweep: 'will sweep its hammer round', slam: 'will slam down on you', lash: 'will lash you' }[it.name]) ?? 'will attack';
      // A blow from behind its ward: break the ward and it never comes.
      if (it.behind) {
        return d?.behind
          ? `${verb} from behind its ward: ${damageText(d)} damage · break the ward (${d.behind} block) and the blow never comes`
          : 'its ward is broken: the blow will not come';
      }
      const laid = laidTags(it);
      return [`${verb}: ${d ? damageText(d) : '?'} damage${laid.length ? `, and ${andList(laid)} if it gets through` : ''}`, ...blowNotes(battle, e, it)].join(' · ');
    }
    case 'wait': {
      const what = WAITS[it.name]?.[0] ?? { windUp: 'is gathering itself: it charges next turn', gather: 'is gathering itself: it slams next turn', channel: 'is drawing in light', circle: 'is circling', asleep: 'is asleep: it will do nothing this turn', heldBack: 'is held back behind the one in front: it can’t reach you this turn' }[it.name] ?? 'is waiting';
      const laid = laidTags(it);
      const also = [laid.length ? `${andList(laid)}, and block won’t keep it off` : '', balkText(e, it), it.block ? `will take up ${it.block} block` : '', it.open ? `off balance: each strike on it deals ${it.open} more` : '', it.rage ? `+${it.rage} attack for the rest of the fight` : ''].filter(Boolean);
      return [what, ...also].join(' · ');
    }
    case 'counter': {
      const d = battle.previewCounter(e.id);
      const what = { toss: 'has its antlers up', parry: 'stands ready to parry', coil: 'is coiled', hackles: 'has its hackles up' }[it.name] ?? 'is braced';
      return `${what}: each strike on it is answered, ${d ? d.each : '?'} damage${laidTags(it).length ? `, and ${andList(laidTags(it))} if it gets through` : ''}${d ? ` · ${coverText(d)}` : ''}${blowNotes(battle, e, it).map((n) => ` · ${n}`).join('')}${it.rage ? ` · +${it.rage} attack for the rest of the fight` : ''}`;
    }
    case 'guard': {
      const what = it.name === 'raiseWard' ? `will raise its ward (${it.block} block), and strike from behind it the turn after` : `will ${{ sink: 'sink out of reach', rime: 'grow a coat of ice' }[it.name] ?? 'guard'} (${it.block} block)`;
      const also = [it.staunch ? 'its bleeding stops' : '', it.rage ? `+${it.rage} attack for the rest of the fight` : ''].filter(Boolean);
      return also.length ? `${what} · ${also.join(' · ')}` : what;
    }
    case 'ward': return `will ward every enemy (${it.block} block each)`;
    case 'roar': return [`${ROAR_TEXT[it.name]?.will ?? 'will roar'} (+${it.rage} attack for the rest of the fight)`, balkText(e, it)].filter(Boolean).join(' · ');
    default: return '';
  }
}

/**
 * What an answer (systems/battle.js previewCounter) would cost against the block you hold now, in words: the
 * way to strike a stance is to block first, and this is where the screen says so.
 */
export function coverText(d) {
  if (d.taken === 0) return 'your block covers it: strike';
  if (d.taken < d.each) return `your block takes some: ${d.taken} would get through`;
  return 'block first, and the answer lands on your block';
}

/** How many turns until `e` next carries out an attack (1: the turn after this one), by its pattern; null if it shows one now. */
export function turnsToAttack(e) {
  const def = ENEMY_TYPES[e.type];
  const pattern = def ? patternOf(def, e.health, e.maxHealth, e.cracked) : [];
  // (Reeling, its pattern waits for it: the new one begins next turn.)
  if (e.intent?.name === 'reeling') return pattern[e.turns % pattern.length].kind === 'attack' ? 1 : null;
  // (Held back in the narrows, it strikes only once it is foremost: no count.)
  if (e.intent?.kind === 'attack' || e.intent?.name === 'heldBack' || pattern.length === 0) return null;
  for (let d = 1; d <= pattern.length; d++) if (['attack', 'watch'].includes(pattern[(e.turns + d) % pattern.length].kind)) return d;
  return null;
}

/**
 * How an enemy carries itself for its intent (render/figurePlace.js
 * BATTLE_POSES): `heavy` when the blow it shows is a third of your
 * maximum health or more.
 */
export function poseOf(it, heavy = false) {
  switch (it?.kind) {
    case 'attack': return heavy ? 'heavy' : 'attack';
    case 'wait': return { circle: 'circle', windUp: 'windUp', channel: 'channel', asleep: 'asleep', reeling: 'open' }[it.name] ?? (it.open ? 'open' : 'idle');
    case 'counter': return 'counter';
    case 'guard': case 'ward': return 'guard';
    case 'roar': return 'roar';
    default: return 'idle';
  }
}

/**
 * An intent in a few words, for the plate under the enemy ("Charges · 15",
 * "Parrying · answers 6"). The whole sentence is `describeIntent`. `narrow`:
 * two words, for a plate as narrow as a phone's ("Bites 4", "Answers 6"); a
 * Bleed rider is kept.
 */
export function briefIntent(battle, e, narrow = false) {
  if (e.intent?.answers) return watchBrief(battle, e, narrow);
  // (Reeling into the marks: the one it takes up first, which is the whole one if a keeper still stands.)
  const [first] = marksAhead(e);
  if (first) return `${briefStep(battle, e, true)}\nNext: ${ASPECTS[first][e.cracked.includes(first) ? 'cracked' : 'whole'].name.toLowerCase()}`;
  if (!e.intent?.aspect) return briefStep(battle, e, narrow);
  // The mark it wears on a line of its own, then its blow (what of an answer your block stops), and on a wide plate how to meet it.
  const back = battle.previewCounter(e.id);
  const cover = !back || back.taken === back.each ? '' : back.taken === 0 ? ', blocked' : ` → ${back.taken}`;
  return [traitNow(e.type, e.intent).name, `${briefStep(battle, e, true)}${cover}`, narrow ? '' : MARK_ANSWER[e.intent.aspect].plate].filter(Boolean).join('\n');
}

/** The step it shows in a few words, a mark it wears apart. */
function briefStep(battle, e, narrow) {
  const it = e.intent;
  if (narrow) {
    switch (it?.kind) {
      case 'attack': {
        const d = battle.previewIntent(e.id);
        const verb = (BLOW_TEXT[it.name]?.[1] ?? { charge: 'Charges', lunge: 'Lunges', bite: 'Bites', mob: 'Mobs', blast: 'Blasts', maul: 'Mauls', hammer: 'Hammers', sweep: 'Sweeps', slam: 'Slams', lash: 'Lashes' }[it.name]) ?? 'Attacks';
        if (it.behind && !d?.behind) return 'No blow';
        // (What would break the blow is worth more than the number, which is over its head already.)
        if (it.breaks) return holds(battle, it.breaks) ? 'Breaks on you' : `Block ${it.breaks} breaks it`;
        if (preyed(battle, e, it) && laidTags(it).length === 0) return `Feeds on ${PREY_TEXT[it.on].tag}`;
        return `${verb} ${d ? damageText(d) : '?'}${laidTags(it).map((t) => ` +${t}`).join('')}${it.drain ? ' +Drain' : ''}`;
      }
      case 'wait':
        if (it.name === 'asleep') return 'Asleep';
        if (it.name === 'heldBack') return 'Held back';
        if (laidTags(it).length) return laidTags(it).join(' ');
        if (it.open) return `Open +${it.open}`;
        return WAITS[it.name]?.[1] ?? { windUp: 'Winding up', gather: 'Gathering', channel: 'Drawing light', circle: 'Circling' }[it.name] ?? 'Waiting';
      case 'counter': {
        const d = battle.previewCounter(e.id);
        return `Answers ${d ? d.each : '?'}${laidTags(it).map((t) => ` +${t}`).join('')}${it.drain ? ' +Drain' : ''}`;
      }
      case 'guard': return `${it.name === 'raiseWard' ? 'Wards' : 'Guards'} +${it.block}`;
      case 'ward': return `Wards all +${it.block}`;
      case 'roar': return it.balk ? ((e.hurt ?? 0) >= it.balk ? 'Stopped' : `${it.balk - (e.hurt ?? 0)} stops it`) : `${ROAR_TEXT[it.name]?.short ?? 'Roars'} +${it.rage}`;
      default: return '';
    }
  }
  switch (it?.kind) {
    case 'attack': {
      const d = battle.previewIntent(e.id);
      const verb = (BLOW_TEXT[it.name]?.[1] ?? { charge: 'Charges', lunge: 'Lunges', bite: 'Bites', mob: 'Mobs you', blast: 'Looses its light', maul: 'Mauls', hammer: 'Hammer', sweep: 'Sweeps', slam: 'Slams', lash: 'Lashes' }[it.name]) ?? 'Attacks';
      if (it.behind) return d?.behind ? `${verb} · ${damageText(d)} · break its ward` : 'Ward broken · no blow';
      return `${verb} · ${d ? damageText(d) : '?'}${laidTags(it).map((t) => ` + ${t}`).join('')}${it.drain ? ' · drains' : ''}${preyed(battle, e, it) ? ` · feeds on ${PREY_TEXT[it.on].tag}` : ''}${it.breaks ? (holds(battle, it.breaks) ? ' · breaks on you' : ` · ${it.breaks} block breaks it`) : ''}`;
    }
    case 'wait': {
      if (it.name === 'asleep') return 'Asleep';
      if (it.name === 'heldBack') return 'Held back';
      const n = turnsToAttack(e);
      const what = WAITS[it.name]?.[1] ?? { windUp: 'Winding up', gather: 'Gathering itself', channel: 'Drawing in light', circle: 'Circling' }[it.name] ?? 'Waiting';
      const laid = laidTags(it).map((t) => ` · ${t}`).join('');
      if (laid) return `${what}${laid}${it.open ? ` · takes +${it.open}` : ''}${it.block ? ` · +${it.block} block` : ''}${it.rage ? ` · +${it.rage} attack` : ''}`;
      if (it.open) return `${what} · takes +${it.open}${it.rage ? ` · +${it.rage} attack` : ''}`;
      const shield = it.block ? ` · +${it.block} block` : '';
      return n ? `${what}${shield} · strikes in ${n}` : `${what}${shield}`;
    }
    case 'counter': {
      const d = battle.previewCounter(e.id);
      const what = { toss: 'Antlers up', parry: 'Parrying', coil: 'Coiled', hackles: 'Hackles up' }[it.name] ?? 'Braced';
      // With block held, what of the answer it would cost you: nothing ("blocked"), or what gets through.
      const cover = !d || d.taken === d.each ? '' : d.taken === 0 ? ' · blocked' : ` · ${d.taken} gets through`;
      return `${what} · answers ${d ? d.each : '?'}${laidTags(it).map((t) => ` + ${t}`).join('')}${it.drain ? ' · drains' : ''}${cover}${it.rage ? ` · +${it.rage} attack` : ''}`;
    }
    case 'guard': return `${it.name === 'raiseWard' ? 'Raising its ward' : { sink: 'Sinking', rime: 'Icing over' }[it.name] ?? 'Guarding'} · +${it.block} block${it.staunch ? ' · stops bleeding' : ''}${it.rage ? ` · +${it.rage} attack` : ''}`;
    case 'ward': return `Warding all · +${it.block} block`;
    case 'roar': return [`${ROAR_TEXT[it.name]?.plate ?? 'Roaring'} · +${it.rage} attack`, balkText(e, it, true)].filter(Boolean).join(' · ');
    default: return '';
  }
}

/**
 * What is coming at you this turn and how to say it under your figure:
 * `{ raw, taken, lethal, state, text, plate, after, recoil }` (`text`: all of it in words; `plate`: the part the heart over your head doesn't show). `taken` and `lethal`
 * are the end of the turn done on a copy (systems/battle.js `preview`), so
 * block is spent in the order the enemies act; `raw` is their shown blows
 * with no block at all (previewTurn). `state`: '' nothing coming, 'safe'
 * all of it covered, 'hurt', 'lethal'. A lethal turn is told in full, not
 * stopped at the health you have ("13 coming" at 7 health), so block shows
 * how far it is from enough; and lethal wins over the rest, whatever kills
 * (the blows, a bleed at the turn's end, the answer to what is shown).
 *
 * `shown`: the preview of what is being shown (a card, the Attack button),
 * or null. Then `after` is what would still be coming once it is done
 * ("13 coming → 9"; null when it changes nothing), `recoil` what a counter
 * would send back at it, and `state` is judged on what would be left.
 */
export function battleThreat(battle, shown = null) {
  const t = battle.previewTurn();
  const end = battle.preview({ type: 'endTurn' });
  const amount = (c) => (c.lethal ? Math.max(c.total, c.full ?? 0) : c.total);
  const taken = end.ok ? amount(end.coming) : t.taken;
  const raw = Math.max(t.raw, taken);
  // What is shown would itself be your last (a counter's answer): nothing comes after it.
  const died = !!shown?.ok && shown.outcome === 'defeated';
  const then = shown?.ok && !died ? shown.coming : null;
  const after = then && amount(then) !== taken ? amount(then) : null;
  const recoil = shown?.ok ? shown.you.recoil : 0;
  const left = after ?? taken;
  const lethal = died || (then ? then.lethal : end.ok ? end.coming.lethal : t.lethal);
  const covered = raw - taken;
  const state = lethal ? 'lethal' : raw === 0 ? '' : left === 0 ? 'safe' : 'hurt';
  const kills = 'it would kill you';
  const said = died ? ''
    : after !== null ? `${taken} coming → ${after}${lethal ? ` · ${kills}` : ''}`
      : { '': '', safe: `${raw} coming · all covered`, hurt: `${taken} coming${covered ? ` · ${covered} covered` : ''}`,
        lethal: taken > 0 ? `${taken} coming · ${kills}` : 'ending the turn would kill you' }[state];
  const text = [said, recoil ? `↩ −${recoil}` : '', died ? kills : ''].filter(Boolean).join(' · ');
  // Your plate says only what the heart over your head can't: that it would kill you, and what a counter sends back.
  // (And that the spores on you will bloom as the turn ends, which no block stops.)
  const bloom = died ? 0 : (then ?? (end.ok ? end.coming : null))?.bloom ?? 0;
  const plate = [bloom ? `Spores bloom: −${bloom}` : '', lethal ? (taken > 0 || died ? 'It would kill you' : 'Ending the turn would kill you') : '', recoil ? `↩ −${recoil}` : ''].filter(Boolean).join(' · ');
  return { ...t, raw, taken, lethal, state, text, plate, after, recoil };
}

/** An enemy's statuses as short tags: `["Block 6", "Bleed 3"]`. */
export function enemyTags(e) {
  return [
    // Its trait first (data/enemies.js): what it asks of you, whatever else it carries.
    // (One that has got up again has no more of it.)
    e.risen ? '' : traitNow(e.type, e.intent)?.name ?? '',
    // Sealed ground's (data/expeditionTuning.js SEALED): its note is in the plate's label (`sealedNote`).
    e.sealed ? 'Sealed' : '',
    // An unbowed one's: what it can still lose this round.
    ENEMY_TYPES[e.type]?.unbowed ? `Unbowed ${Math.max(0, ENEMY_TYPES[e.type].unbowed - (e.hurt ?? 0))}` : '',
    // Its armour, always: it is in every number a strike shows.
    ENEMY_TYPES[e.type]?.defense ? `Armour ${ENEMY_TYPES[e.type].defense}` : '',
    e.grip ? `Grip ${e.grip}` : '', e.block ? `Block ${e.block}` : '', e.bleed ? `Bleed ${e.bleed}` : '', e.burn ? `Burn ${e.burn}` : '', e.exposed ? `Exposed ${e.exposed}` : '',
    e.staggered ? `Staggered ${e.staggered}` : '', e.rage ? `Rage +${e.rage}` : '',
  ].filter(Boolean);
}

/**
 * The living enemies as the scene lists and draws them, in line order:
 * `[{ id, type, name, affixes, rank, health, maxHealth, intent, intentText, brief, briefShort, damage, counter, open, pose,
 * heavy, weight, progress, wait, tags, label, plain, phase, phaseName, aspect, cracked, answers }]` (`phase`: 0, 1, 2… and `phaseName` what it is
 * called, or null (data/enemies.js `staged`); `aspect`: the mark of a seal it wears now, `'stone' | 'thorn' | 'iron'` or null, and `cracked`
 * whether that seal is broken; `answers`: what one that watches you would do (systems/battle.js `previewAnswers`), or null; `plain`: a blow with nothing to it but the number over its head, so its plate leaves `brief` out; `intent`: the step’s kind; `brief`: it in a few
 * words, and `briefShort` in two, for a narrow plate; `damage`: an attack's, as text, with no block; `counter`: what a countering enemy sends
 * back at each card, as text, and `counterTaken`: what of it would get past the block you hold; `open`: what blows on it gain while it is off balance; each null
 * otherwise. `pose`: how it carries itself; `heavy`: its blow is a third of your maximum health
 * or more; `weight` (0…1): its blow against the health you have; `wait`: turns until it next
 * attacks; `progress` (0…1): how far through its wait before that it is).
 */
export function battleEnemies(battle) {
  const all = battle.enemies();
  const names = enemyNames(all);
  const you = battle.player();
  return all.filter((e) => e.health > 0).map((e) => {
    const intent = describeIntent(battle, e);
    const d = battle.previewIntent(e.id);
    const back = battle.previewCounter(e.id);
    const open = e.intent?.kind === 'wait' ? e.intent.open ?? null : null;
    const own = enemyTags(e);
    // A plain blow is all in the number over its head: its plate need not say it again (a Bleed with it, or a ward to break, it does).
    const plain = e.intent?.kind === 'attack' && !e.intent.behind && laidTags(e.intent).length === 0 && !e.intent.aspect && !e.intent.answers && !e.intent.breaks && !e.intent.drain && !preyed(battle, e, e.intent);
    const tags = [...affixTags(battle, e), ...own];
    const heavy = !!d && d.total * 3 >= you.maxHealth;
    // (A blow from behind a broken ward is no blow: nothing to show on the plate or on your health.)
    const blow = d && d.total > 0 ? d : null;
    const wait = turnsToAttack(e);
    const length = patternOf(ENEMY_TYPES[e.type], e.health, e.maxHealth, e.cracked).length;
    const phase = phaseOf(ENEMY_TYPES[e.type], e.health, e.maxHealth);
    return {
      phase, phaseName: phaseName(e.type, phase), aspect: e.intent?.aspect ?? null, cracked: !!e.intent?.cracked, answers: battle.previewAnswers?.(e.id) ?? null,
      brief: briefIntent(battle, e), briefShort: briefIntent(battle, e, true), plain, pose: poseOf(e.intent, heavy), heavy,
      weight: blow ? Math.min(1, blow.total / Math.max(1, you.health)) : 0,
      wait, progress: wait === null ? 0 : Math.max(0, Math.min(1, (length - wait) / Math.max(1, length - 1))),
      id: e.id, type: e.type, name: names.get(e.id), affixes: [...(e.affixes ?? [])], rank: rankOf(e.affixes)?.id ?? null, health: e.health, maxHealth: e.maxHealth,
      intent: e.intent?.kind ?? null, intentText: intent, damage: blow ? damageText(blow) : null,
      counter: back ? String(back.each) : null, counterTaken: back ? back.taken : null, open, tags,
      label: [`${names.get(e.id)} · ${e.health}/${e.maxHealth}`, ...affixNotes(e), ...own, intent].join(' · '),
    };
  });
}

/** An intent's clauses, a line each. */
export const intentLines = (text) => text.split(/ · |\n/).map((s, i) => (i ? s.charAt(0).toUpperCase() + s.slice(1) : s)).join('\n');

/**
 * What a tap on enemy `e` (a row of `battleEnemies`) says: what it means to do, a line to each point, then how it
 * fights. Its health and statuses are on its plate, and each chip there says what it is. The first land's keepers,
 * lords, Hound and Stair-warden leave the last line out: theirs tells the whole fight, not the turn. The island
 * captains keep it (data/enemies/shoreTypes.js): it is how to meet each of their steps.
 */
export function inspectEnemy(e) {
  const d = ENEMY_TYPES[e.type];
  const told = d.guardian || d.keeper || d.lord || d.hunter;
  return [`${e.name} ${intentLines(e.intentText)}`, told ? '' : d.behaviour].filter(Boolean).join('\n');
}

// ---------------------------------------------------------------- showing and choosing

/**
 * @typedef {{ kind: 'attack' | 'guard' | 'skill' } | { kind: 'card', index: number } | { kind: 'pouch', index: number }
 *   | { kind: 'use', item?: string } | { kind: 'endTurn', keep?: number[] } | { kind: 'flee' } | { kind: 'keep' }} BattleSource
 *   (`keep`: the hand indexes End turn keeps; 'keep' is the Keep button, which is no battle action.)
 * @typedef {{ source: BattleSource, item?: string }} BattlePending
 */

/** The enemy an action lands on until another is picked: the first one standing (its id), or null. */
export const firstFoe = (battle) => battle.enemies().find((e) => e.health > 0)?.id ?? null;

/** What can be used from the pack in a fight (item ids). */
const usable = (battle) => Object.keys(battle.player().pack ?? {}).filter((id) => battle.player().pack[id] > 0 && ITEMS[id]?.kind === 'consumable');

/**
 * The battle action `source` is on enemy `selected` (systems/battle.js
 * `check`), whether or not it can be paid for now. Null when there is none:
 * no such card, or Use item with several things to choose between.
 */
export function actionOf(battle, source, selected = firstFoe(battle)) {
  const aimed = (needs) => (needs && selected !== null && selected !== undefined ? { target: selected } : {});
  switch (source?.kind) {
    case 'attack': return { type: 'attack', ...aimed(true) };
    case 'guard': return { type: 'guard' };
    // The weapon's skill (none bare-handed): aimed only if its card is.
    case 'skill': {
      const sk = battle.turnState().skill;
      return sk ? { type: 'skill', ...aimed(sk.target) } : null;
    }
    case 'card': {
      const c = battle.handCards()[source.index];
      // Kindling turned off (`#battle-kindle`): a Kindled card plays as written.
      return c ? { type: 'card', index: source.index, ...aimed(c.target), ...(source.kindle === false && c.kindle ? { kindle: false } : {}) } : null;
    }
    case 'pouch': {
      const c = (battle.pouchCards?.() ?? []).find((x) => x.index === source.index);
      return c ? { type: 'pouch', index: source.index, ...aimed(c.target) } : null;
    }
    case 'use': {
      const items = source.item ? [source.item] : usable(battle);
      return items.length === 1 ? { type: 'use', item: items[0] } : null;
    }
    case 'endTurn': return { type: 'endTurn', ...(source.keep?.length ? { keep: [...source.keep] } : {}) };
    case 'flee': return { type: 'flee' };
    default: return null;
  }
}

/** What `source` would do on `selected` (systems/battle.js `preview`: the real action on a copy), or null with nothing to show. */
export function shownOf(battle, source, selected = firstFoe(battle)) {
  const action = source ? actionOf(battle, source, selected) : null;
  return action ? battle.preview(action) : null;
}

/** Why what a preview shows can't be done now (its refusal, or a price not met), or null. */
const refusalOf = (p) => (!p ? 'badAction' : !p.ok ? p.reason : p.bare ? 'noTarget' : p.blocked ?? null);

/** Why not, in a few words, for a button or a card that is refused ("needs 1 energy"). `cost`: its energy; `glow`: the Glow a skill costs. */
export function whyNot(reason, cost = 1, glow = null, terms = []) {
  switch (reason) {
    case 'noEnergy': return `needs ${cost} energy`;
    case 'barUsed': return 'used this turn';
    case 'cardLimit': return 'the turn’s cards are played';
    case 'noSkill': return 'no weapon in hand';
    case 'noGlow': return glow ? `needs ${glow} Glow` : 'not enough Glow';
    case 'noTarget': return 'no enemy to strike';
    case 'noItem': return 'you have none left';
    case 'fullHealth': return 'you are at full health';
    case 'noFlee': return terms.includes('cornered') ? 'you’re cornered' : 'your Weeping Stone won’t let you';
    case 'held': return 'it has hold of you';
    case 'over': return 'the battle is over';
    default: return 'not now';
  }
}

/**
 * The terms behind a blow, for the line under its number (`foe`: one of a
 * preview's `foes`): "6 − 2 armour − 3 block", "(5 − 1 armour) × 3",
 * "at least 1". They add up to `foe.damage`. '' when the number is the
 * whole of it (nothing taken off, nothing added) or nothing struck.
 */
export function sumLine(foe) {
  const s = foe?.sum;
  if (!s) return '';
  const less = [s.armour ? `${s.armour} armour` : '', s.scattered ? `${s.scattered} scattered` : '', s.dulled ? `${s.dulled} ${s.shrouded ? 'shrouded' : 'stone'}` : ''].filter(Boolean);
  let line = s.floor ? 'at least 1' : [String(s.power), ...less].join(' − ');
  if (s.hits > 1) line = `${s.floor || less.length === 0 ? line : `(${line})`} × ${s.hits}`;
  for (const [n, what] of [[s.edge, 'bonus'], [s.exposed, 'exposed'], [s.open, 'off balance'], [s.shattered, 'brittle']]) if (n) line += ` + ${n} ${what}`;
  // A thick hide soaks with its block (systems/battle.js blowsOn): the hide's share is said apart.
  const hide = Math.min(s.hide ?? 0, s.blocked);
  if (s.blocked > hide) line += ` − ${s.blocked - hide} block`;
  if (hide) line += ` − ${hide} hide`;
  // (Felled, and not for good: data/enemies.js `unrested`.)
  if (foe.rises) return `${line} · gets up again`;
  if (s.over) line += ` − ${s.over} spare`;
  if (s.capped) line += ` − ${s.capped} Unbowed`;
  // What came after the first strike on it (a Twin Fang's second, a burst).
  const first = s.each * s.hits + (s.edge ?? 0) + (s.exposed ?? 0) + (s.open ?? 0) + (s.shattered ?? 0) - s.blocked - (s.over ?? 0) - (s.capped ?? 0);
  if (foe.damage > first) line += ` + ${foe.damage - first} more`;
  return /[−+×]|least/.test(line) ? line : '';
}

/** "5 damage", "3 damage twice"…: plain numbers (systems/battle.js `plain`) in words, for a label. */
const plainSaid = (n) => (!n ? '' : [
  n.damage !== undefined ? `${n.damage} damage${n.hits > 1 ? `, ${n.hits} times` : ''}, before armour and block` : '',
  n.block !== undefined ? `${n.block} block` : '',
].filter(Boolean).join(', '));
/** Plain damage as a bar button shows it: "4", or "3×2" for more than one hit. */
const plainDamage = (n) => (n?.damage === undefined ? null : n.hits > 1 ? `${n.damage}×${n.hits}` : n.damage);

/** The rules of a rider or link that change each bar action (data/gearAffixes.js), in the order they are said. */
const BAR_RULES = Object.freeze({
  attack: Object.freeze(['attackBleed', 'attackBurn', 'attackExpose', 'attackReach', 'attackStagger', 'attackSpend', 'attackEdge']),
  guard: Object.freeze(['guardFirst', 'guardWard', 'guardGlow', 'guardSpend', 'guardCharge', 'guardFree', 'guardSpare', 'guardParry']),
  skill: Object.freeze(['skillKillGlow', 'skillCheap', 'skillEdge', 'skillDraw', 'skillWard', 'skillBrace', 'skillWick']),
});
/** The rider or link that gives each of those rules (its `short`), by rule. */
const RULE_AFFIX = Object.freeze(Object.fromEntries(GEAR_AFFIX_IDS.filter((id) => GEAR_AFFIXES[id].kind)
  .map((id) => [Object.keys(GEAR_AFFIXES[id].levels[0].rules)[0], GEAR_AFFIXES[id]])));

/**
 * The riders and links the gear worn puts on bar action `kind` ('attack', 'guard' or 'skill'), from the
 * fight's rules: `{ list: [{ rule, short, line }], short, lines }`. `short` (the shorts, " · " between) is
 * for `.battle-act__rider`; `lines` (the full sentences) for the button's label and its toast.
 */
export function barRiders(battle, kind) {
  const rules = battle.rules?.() ?? {};
  const list = (BAR_RULES[kind] ?? []).filter((k) => rules[k] > 0).map((k) => ({ rule: k, short: RULE_AFFIX[k]?.short ?? '', line: RULE_LINES[k](rules[k]) }));
  return { list, short: list.map((r) => r.short).join(' · '), lines: list.map((r) => r.line).join(' ') };
}

/**
 * The Attack button (the bar over the hand): a plain strike on `selected`, free, once a turn (the bar),
 * named by the weapon in hand (`verb`: systems/inventory.js weaponVerb).
 * `{ verb, cost, enabled, why, used, damage, lethal, sum, glow, label }`: `damage` what
 * it would deal to that enemy (null with nothing to show), `sum` the line
 * under it (`sumLine`), `why` why it is refused ('' when it isn't), `used`:
 * the bar is used this turn (the button then reads "used"); `glow`: the Glow
 * it would give ("+1 Glow"; 0 with the lantern full, or when it can't be done).
 * `plain` (here and on the other buttons and cards): null for live numbers, or, for the plain ones
 * (ui/cardNumbers.js), your Focus before the fight; `damage` is then the strike's own, and nothing is lethal.
 */
export function battleAttackButton(battle, selected = firstFoe(battle), verb = 'Attack', plain = null) {
  const p = shownOf(battle, { kind: 'attack' }, selected);
  const refused = refusalOf(p);
  const foe = p.ok && !p.bare ? p.foes[selected] ?? null : null;
  const own = plain === null ? null : battle.plain({ type: 'attack' }, plain);
  const damage = own ? plainDamage(own) : foe ? foe.damage : p.ok ? p.numbers?.damage ?? null : null;
  const sum = foe && !own ? sumLine(foe) : '';
  const why = refused ? whyNot(refused, 0) : '';
  const name = foe ? enemyNames(battle.enemies()).get(selected) : null;
  const what = own ? plainSaid(own) : foe ? `${damage} damage to ${name}${foe.lethal ? ', which fells it' : ''}${sum ? ` (${sum})` : ''}` : 'a plain strike';
  const glow = glowGain(battle, p, refused);
  const riders = barRiders(battle, 'attack');
  return {
    verb, cost: 0, enabled: !refused, why, used: refused === 'barUsed', taken: !!battle.turnState().attacked, damage, lethal: !own && !!foe?.lethal, sum, glow, rider: riders.short, riders: riders.lines,
    label: `${verb}: ${what}, free${glow ? `, +${glow} Glow` : ''}${riders.lines ? `. ${riders.lines}` : ''}${why ? ` (${why})` : ''}`,
  };
}

/**
 * The Guard button (the bar's other half): block, free, in place of the Attack.
 * `{ verb, enabled, why, used, block, glow, label }`: `block` what it would give now
 * (gear and the place are in it), `glow` the Glow it would give, and the label
 * says what would then still get through of what is coming.
 */
export function battleGuardButton(battle, plain = null) {
  const p = shownOf(battle, { kind: 'guard' });
  const refused = refusalOf(p);
  const block = plain !== null ? battle.plain({ type: 'guard' }, plain).block : p?.ok ? p.you.gained.block : battle.turnState().guard;
  const why = refused ? whyNot(refused, 0) : '';
  const coming = plain === null && p?.ok && battle.previewTurn().raw > 0 ? `, ${p.coming.total} would then get through` : '';
  const glow = glowGain(battle, p, refused);
  const riders = barRiders(battle, 'guard');
  return {
    verb: BAR.guard.verb, enabled: !refused, why, used: refused === 'barUsed', taken: !!battle.turnState().guarded, block, glow, rider: riders.short, riders: riders.lines,
    label: `${BAR.guard.verb}: +${block} block${coming}, free${glow ? `, +${glow} Glow` : ''}${riders.lines ? `. ${riders.lines}` : ''}${why ? ` (${why})` : ''}`,
  };
}

/** The Glow a bar action would give now, by its preview `p` (0 when it is refused, or the lantern is full). */
const glowGain = (battle, p, refused) => (p?.ok && !refused ? Math.max(0, p.you.glow - battle.turnState().glow) : 0);

/**
 * The Skill button (the bar's third, with a weapon in hand): the weapon's own card, played from the bar for
 * Glow in place of the Attack or Guard, and giving none. Null bare-handed (the bar is then two buttons).
 * `{ card, name, about, cost, enabled, why, used, short, numbers, damage, lethal, block, sum, label }`: `cost` the Glow it
 * takes; `short`: there is not Glow enough (it then reads "needs 2 Glow"); `numbers` what it comes to on
 * `selected` (as a card's face: `faceNumbers`), with `damage`, `lethal` and `block` from them for the button.
 */
export function battleSkillButton(battle, selected = firstFoe(battle), plain = null) {
  const sk = battle.turnState().skill;
  if (!sk) return null;
  const p = shownOf(battle, { kind: 'skill' }, selected);
  const refused = refusalOf(p);
  const numbers = plain === null ? faceNumbers(p, selected) : battle.plain({ type: 'skill' }, plain);
  const foe = p?.ok && !p.bare ? p.foes[selected] ?? null : null;
  const sum = foe && plain === null ? sumLine(foe) : '';
  const why = refused ? whyNot(refused, 0, sk.glow) : '';
  const riders = barRiders(battle, 'skill');
  return {
    card: sk.card, name: sk.name, about: sk.about, cost: sk.glow, enabled: !refused, why, used: refused === 'barUsed', taken: !!battle.turnState().skilled, short: refused === 'noGlow',
    numbers, damage: plain === null ? numbers?.damage ?? null : plainDamage(numbers), lethal: !!numbers?.lethal, block: numbers?.block ?? null, sum, rider: riders.short, riders: riders.lines,
    label: `${sk.name}, your weapon’s skill, ${sk.glow} Glow: ${sk.about}${faceSaid(battle, p, selected, plain, numbers)}${riders.lines ? ` ${riders.lines}` : ''}${why ? ` (${why})` : ''}`,
  };
}

/**
 * The weapon in hand, as the card the bar is drawn on: `{ id, name, skill, label }` (`id` null bare-handed, named
 * "Bare hands"). `label` says what the card is, for a screen reader.
 */
export function battleWeapon(id) {
  const name = id ? itemDef(id)?.name ?? 'Weapon' : 'Bare hands';
  // `skill`: its skill's card, whose picture the weapon card wears on a wide screen.
  return { id: id ?? null, name, skill: id ? itemDef(id)?.skill?.card ?? null : null, label: `${name}: Attack, Guard${id ? ' or its skill' : ''}, one of them a turn` };
}

/**
 * The lantern's Glow, as pips: `{ glow, max, after, pips, risk, label, note }`. `shown`: the preview of what is
 * being shown, or null; `after` is the Glow it would leave (for End turn, once the enemies have acted), and
 * each of `pips` is 'lit', 'coming' (it would be gained), 'going' (it would be spent or lost) or ''. A shown
 * action that can't be done marks nothing. `risk`: the pip a blow would take when the turn ends (the top one
 * left after what is shown; -1 when none would: nothing gets through, the lantern is steady or already
 * dimmed this round, or `ending`, End turn being shown, whose preview has taken it already). `note`: the rule, for a tap.
 */
export function battleGlow(battle, shown = null, { ending = false } = {}) {
  const t = battle.turnState();
  const after = shown?.ok && !shown.bare && !shown.blocked ? shown.you.glow : t.glow;
  const pips = Array.from({ length: t.glowMax }, (_, i) => (i < Math.min(t.glow, after) ? 'lit' : i < t.glow ? 'going' : i < after ? 'coming' : ''));
  const change = after === t.glow ? '' : `, ${after} after this`;
  // A blow that would get through when the turn ends takes the top ember (End turn's own preview has already taken it).
  const steady = !!battle.rules?.().steadyGlow;
  const through = shown?.ok && !shown.bare ? (shown.coming?.total ?? 0) : battle.previewTurn().taken;
  const risk = !ending && !steady && !t.dimmed && !shown?.you?.dimmed && after > 0 && through > 0 ? after - 1 : -1;
  const skill = t.skill ? `Your skill, ${t.skill.name}, costs ${t.skill.glow}.` : 'A weapon’s skill spends it; bare-handed you have none.';
  return {
    glow: t.glow, max: t.glowMax, after, pips, risk, label: `Glow ${t.glow} of ${t.glowMax}${change}${risk >= 0 ? ', 1 at risk if you are hurt' : ''}`,
    note: `Glow ${t.glow} of ${t.glowMax}. ${t.both ? 'Ending a turn with energy left gives 1; with the Twin-wick charm Attack and Guard give none' : 'Attack, Guard or ending a turn with energy left gives 1'}. ${steady ? 'Your Storm lantern keeps it when you are hurt' : `The first blow each round that hurts you takes 1${t.dimmed ? ' (it has, this round)' : ''}`}. ${skill}`,
  };
}

/**
 * The cards played this turn of the two that may be: `{ played, limit, free, label, note }`
 * (`free`: how many more of the fight's first cards won't count; `note`: the rule, for a tap).
 */
export function battlePlays(battle) {
  const t = battle.turnState();
  const extra = t.free > 0 ? extraPlaysLeft(t.free) : '';
  return {
    played: Math.min(t.played, t.limit), limit: t.limit, free: t.free,
    label: `Cards: ${t.played} of ${t.limit} played${extra ? `, ${extra}` : ''}`,
    note: `Up to ${t.limit} cards a turn: ${t.played} played. Quick cards, pouch cards and items don’t count.${extra ? ` ${extra}. Energy costs stay the same.` : ''}`,
  };
}

/** Can a card be kept now: End turn may keep one, and the hand holds one that would not stay anyway. */
const canKeep = (battle) => battle.turnState().keep > 0 && battle.handCards().some((c) => !c.retain);

/**
 * Does a tap on a card that can't be played mark it to keep, without Keep being pressed first?
 * Yes once the turn's cards are played: nothing else can be done with it.
 */
export function keepDue(battle) {
  const t = battle.turnState();
  return !battle.outcome() && t.played >= t.limit && canKeep(battle);
}

/**
 * A tap on hand card `index` while keeping: `{ kept, why }`, the indexes now kept (the same card
 * again lets it go; one more than End turn may keep takes the place of the first), or why not.
 */
export function keepToggled(battle, kept, index) {
  const c = battle.handCards()[index];
  if (!c) return { kept, why: 'not in your hand' };
  if (c.retain) return { kept, why: 'it stays in hand anyway (Retain)' };
  if (kept.includes(index)) return { kept: kept.filter((i) => i !== index), why: '' };
  return { kept: [...kept, index].slice(-battle.turnState().keep), why: '' };
}

/**
 * The Keep button, beside End turn: `{ kind, text, enabled, armed, why, label }`. `on`: keeping is
 * on (pressed, or by itself once the turn's cards are played: `keepDue`); `kept`: the hand indexes marked.
 */
export function battleKeepButton(battle, { on = false, kept = [] } = {}) {
  const enabled = !battle.outcome() && canKeep(battle);
  const cards = battle.handCards();
  const names = kept.map((i) => cards[i]?.name).filter(Boolean);
  const why = enabled ? '' : 'no card to keep';
  return {
    kind: 'keep', text: 'Keep', enabled, armed: enabled && on, why,
    label: `Keep${names.length ? ` (keeping ${names.join(', ')})` : ''}: hold one unplayed card for next turn, in place of one drawn.${enabled && on ? ' Tap the card to keep.' : ''}${why ? ` (not now: ${why})` : ''}`,
  };
}

/**
 * The Kindle switch (`#battle-kindle`), beside Keep: shown while a Kindled card is in hand. `off`: kindling is
 * turned off, so a Kindled card plays as written and keeps its Glow. `{ kind, text, shown, off, enabled, label }`.
 */
export function battleKindleButton(battle, { off = false } = {}) {
  const shown = !battle.outcome() && battle.handCards().some((c) => !!battleCardDef(c.id)?.kindled);
  return {
    kind: 'kindle', text: 'Kindle', shown, off, enabled: shown,
    label: off
      ? 'Kindling is off: a Kindled card plays as written and keeps your Glow. Press to turn it on.'
      : 'Kindling is on: a Kindled card spends Glow to play its better form, if you have the Glow. Press to keep your Glow.',
  };
}

/** The battle's legal actions for `source` (battle module form). */
export function candidatesFor(battle, source) {
  const opts = battle.options();
  if (source.kind === 'card') return opts.filter((o) => o.type === 'card' && o.index === source.index);
  if (source.kind === 'pouch') return opts.filter((o) => o.type === 'pouch' && o.index === source.index);
  return opts.filter((o) => o.type === source.kind);
}

/**
 * Where a pending choice stands (`selected`: the enemy an aimed action lands on):
 *  - `{ stage: 'go', action }`: take it;
 *  - `{ stage: 'item', items }`: pick what to use;
 *  - `{ stage: 'none' }`: nothing can be done with it.
 * Whom to strike is never asked: it is the selected enemy.
 */
export function resolveChoice(battle, pending, selected = firstFoe(battle)) {
  let c = candidatesFor(battle, pending.source);
  if (pending.item !== undefined) c = c.filter((o) => o.item === pending.item);
  if (c.length === 0) return { stage: 'none' };
  const items = [...new Set(c.map((o) => o.item).filter(Boolean))];
  if (pending.item === undefined && items.length > 1) return { stage: 'item', items };
  return { stage: 'go', action: c.find((o) => o.target === selected) ?? c[0] };
}

/** The buttons for an item choice: `[{ key, text, label, pick }]`, where `pick` is what choosing it adds (`{ item }`). */
export function choiceButtons(battle, pending) {
  const r = resolveChoice(battle, pending);
  const p = battle.player();
  if (r.stage !== 'item') return [];
  return r.items.map((id) => {
    const heal = Math.min(ITEMS[id].heal, p.maxHealth - p.health);
    return { key: `item${id}`, text: `${ITEMS[id].verb} ${itemNoun(id)} +${heal}`, label: `${ITEMS[id].verb} ${itemNoun(id)}: +${heal} health (${p.pack[id]} carried)`, pick: { item: id } };
  });
}

/** Choose `pick` (from choiceButtons): `{ action }` when that settles it, else `{ pending }`. */
export function pickChoice(battle, pending, pick, selected = firstFoe(battle)) {
  const next = { ...pending, ...pick };
  const r = resolveChoice(battle, next, selected);
  return r.stage === 'go' ? { action: r.action } : { pending: next };
}

/** Start choosing with `source`: `{ action }` if there is only one thing to do, `{ pending }`, or null if it cannot be used. */
export function startChoice(battle, source, selected = firstFoe(battle)) {
  const pending = { source };
  const r = resolveChoice(battle, pending, selected);
  if (r.stage === 'none') return null;
  return r.stage === 'go' ? { action: r.action } : { pending };
}

/**
 * Is the turn spent: nothing left to do but end it (or flee)? The bar is used, and no card
 * or item can be played (two played, or out of energy, and nothing quick and free in hand). The panel
 * then lights End turn (ui/battlePanel.js); the turn is ended by hand.
 */
export const turnIsSpent = (battle) => !battle.outcome() && battle.options().every((a) => a.type === 'endTurn' || a.type === 'flee'
  || (a.type === 'pouch' && !!battle.pouchCardAt?.(a.index)?.fleeAnywhere));

/** What the scene asks for now. */
export function describeHint(battle, pending, terms = []) {
  if (!pending) {
    const p = battle.player();
    const t = battle.turnState();
    const skill = !t.skill ? '' : t.glow >= t.skill.glow ? `, or ${t.skill.name} for ${t.skill.glow} Glow` : ` (${t.skill.name} needs ${t.skill.glow} Glow)`;
    const bar = t.bar ? `${barSaid(t, '')}.` : t.both ? `${t.verb} and Guard, free${skill}.` : `${t.verb} or Guard, once, free${skill}.`;
    const leftToPlay = t.limit - t.played + t.free;
    const cards = leftToPlay <= 0 ? `${t.played} of ${t.limit} cards played.` : `Up to ${leftToPlay} ${t.played > 0 ? 'more ' : ''}card${leftToPlay > 1 ? 's' : ''} with your ${p.energy} energy.`;
    const left = `${bar} ${cards} Then End turn${canKeep(battle) ? `, keeping ${t.keep > 1 ? `up to ${t.keep} cards` : 'one card'} if you like` : ''}.`;
    // Something stands ready to answer your strikes: say how to strike it (block first), or that you now can.
    const stance = p.energy > 0 || !t.bar ? battle.enemies().filter((e) => e.health > 0 && e.intent?.kind === 'counter').map((e) => battle.previewCounter(e.id)).filter(Boolean) : [];
    const worst = stance.reduce((m, d) => (m === null || d.taken > m.taken ? d : m), null);
    const parry = !worst ? '' : worst.taken === 0 ? ' Your block covers its answer: you can strike.'
      : worst.taken < worst.each ? ` Your block takes some of its answer: ${worst.taken} would get through.`
        : ' It answers each strike: Guard or block first and the answer lands on your block.';
    return `${left}${parry} The enemies then do what they show.${battle.rules?.().noFlee ? ` ${describeBattleRefused('noFlee', terms)}.` : ''}`;
  }
  return resolveChoice(battle, pending).stage === 'item' ? 'Choose what to use' : 'That cannot be done now';
}

/** What the keywords in a card's text mean (ui/cardFace.js KEYWORDS), as one line, or ''. */
export function glossaryOf(about) {
  const found = Object.keys(CARD_KEYWORDS).filter((k) => new RegExp(`\\b${k}\\b`).test(String(about ?? '')));
  return found.map((k) => CARD_KEYWORDS[k]).join(' ');
}

/** A card's picture, by what it mainly does: 'spell', 'attack', 'heal', 'block', 'dodge', 'power' (a lasting gift) or 'trick'. */
export const cardArt = (def) => (def?.attack?.spell ? 'spell' : def?.attack ? 'attack' : def?.heal ? 'heal' : def?.block || def?.ward || def?.doubleBlock ? 'block'
  : def?.dodge ? 'dodge' : def?.might || def?.focus ? 'power' : def?.school === 'magic' ? 'spell' : 'trick');

/**
 * What a card comes to on `selected`, big on its face (ui/cardFace.js): from
 * a preview, so armour, block and every weakness are in it.
 * `{ damage?, spell?, lethal?, block?, ward?, status? }` (`damage`: all that
 * enemy would lose; `status`: what it would be given, `{ bleed: 3 }`), or
 * null with nothing to say. With nobody standing (a hold between waves),
 * the card's own numbers before any armour (`{ damage?, hits?, … }`).
 */
function faceNumbers(p, selected) {
  if (!p?.ok) return null;
  if (p.bare) return p.numbers ?? null;
  const out = {};
  const foe = p.foes[selected] ?? null;
  if (foe && (foe.sum || foe.damage > 0)) {
    out.damage = foe.damage;
    if (foe.sum?.spell) out.spell = true;
    if (foe.lethal) out.lethal = true;
  }
  if (p.you.gained.block > 0) out.block = p.you.gained.block;
  if (p.you.gained.ward > 0) out.ward = p.you.gained.ward;
  if (foe && Object.keys(foe.status).length) out.status = { ...foe.status };
  return Object.keys(out).length ? out : null;
}

/**
 * What a card would do to enemy `selected` now, in words for its label (the
 * numbers on its face are not read out): " 4 damage to Wolf 1, which fells
 * it, Bleed 2.", or '' with nothing landing on it.
 */
function landsSaid(battle, p, selected) {
  const foe = p?.ok && !p.bare ? p.foes[selected] ?? null : null;
  if (!foe) return '';
  const hit = foe.sum || foe.damage > 0 ? `${foe.damage} damage to ${enemyNames(battle.enemies()).get(selected)}${foe.lethal ? ', which fells it' : ''}` : '';
  const given = Object.entries(foe.status).map(([s, n]) => `${STATUS_TEXT[s]?.name ?? s} ${n}`);
  if (foe.sum?.capped) given.unshift(`Unbowed prevents ${foe.sum.capped} damage`);
  if (!hit && given.length === 0) return '';
  return ` ${[hit || `${enemyNames(battle.enemies()).get(selected)}:`, ...given].join(hit ? ', ' : ' ')}.`;
}

/** What a card's label says of its numbers: where it would land (live), or what it is worth (plain). */
const faceSaid = (battle, p, selected, plain, numbers) => (plain === null ? landsSaid(battle, p, selected) : plainSaid(numbers) ? ` ${plainSaid(numbers)}.` : '');

/**
 * The few words a card that can't be played wears on its face, by why (`refused`): "needs 2" (energy),
 * "2 of 2 played" (the turn's cards), or '' for anything else (a tap still says it in full).
 */
function briefWhy(battle, refused, cost) {
  if (refused === 'noEnergy') return `needs ${cost}`;
  if (refused === 'cardLimit') { const n = battle.turnState().limit; return `${n} of ${n} played`; }
  return '';
}

/**
 * The hand as cards: `[{ index, card, name, title, about, cost, label, enabled, why, charges, honed, kind, art, retain, quick, counts, kept, flag, rarity, ready, numbers }]`
 * (`kind`: 'gear', 'technique' or 'charged', for the card's frame; `art`: its picture, `cardArt`;
 * `title`: the name on its face; `why`: why it can't be played, '' when it can; `retain`: it stays in hand at the end of the turn; `ready`: its Follow-up is in force;
 * `numbers`: what it comes to on enemy `selected`, `faceNumbers`; `quick`: it never counts towards the turn's two cards, and
 * `counts`: it would count if played now; `kept`: it is marked to be kept at End turn (`kept`: those hand indexes);
 * `flag`: the word on its corner for that, "Kept", "Quick" or "Uncounted", or '').
 */
export function battleHandButtons(battle, selected = firstFoe(battle), kept = [], { kindle = true, plain = null } = {}) {
  const p = battle.player();
  const sel = selected ?? firstFoe(battle);
  return battle.handCards().map((c, index) => {
    const name = c.charges === null ? c.name : chargedName(c.id, c.charges);
    const shown = shownOf(battle, { kind: 'card', index, kindle }, sel);
    const refused = refusalOf(shown);
    const why = refused ? whyNot(refused, c.cost) : '';
    const def = battleCardDef(c.id);
    const isKept = kept.includes(index);
    const numbers = plain === null ? faceNumbers(shown, sel) : battle.plain({ type: 'card', index }, plain);
    // Kindled: it would spend that Glow (`lit`), unless kindling is off. A link it would use (`link`): its word.
    const lit = kindle !== false && c.kindle ? c.kindle : 0;
    const link = c.free ? `−${c.free} cost` : c.edge ? `+${c.edge}` : c.brace ? `+${c.brace} block` : '';
    const linkSaid = c.free ? ` (from your Guard: it costs ${c.free} less${c.counts === false ? ' and doesn’t count' : ''})` : c.edge ? ` (${c.edge} more on its first hit, from your Attack)`
      : c.brace ? ` (${c.brace} more block, from your skill)` : '';
    return {
      lit, link, tag: lit ? `−${lit} Glow` : link,
      index, card: c.id, name, title: c.name, about: c.about, cost: c.cost, enabled: !refused, why, charges: c.charges, honed: c.honed,
      reason: refused || null, brief: briefWhy(battle, refused, c.cost),
      numbers,
      art: cardArt(def), retain: !!def.retain, school: def.school ?? null, rarity: def.rarity,
      quick: !!c.quick, counts: c.counts !== false, kept: isKept, flag: isKept ? 'Kept' : c.quick ? 'Quick' : c.counts === false ? 'Uncounted' : '',
      // Follow-up: it gets its follow-up if played now (you have struck this turn).
      ready: !!def.followUp && (p.struck ?? 0) > 0,
      kind: c.charges !== null ? 'charged' : isTechnique(c.id) ? 'technique' : 'gear',
      label: `${name}, ${def.rarity === 'common' ? '' : `${def.rarity}, `}${c.cost} energy: ${c.about}${faceSaid(battle, shown, sel, plain, numbers)}${lit ? ` (kindled: spends ${lit} Glow)` : def.kindled ? ' (played as written)' : ''}${linkSaid}${def.followUp && (p.struck ?? 0) > 0 ? ' (follow-up ready)' : ''}${c.counts === false && !c.free ? ' (doesn’t count towards your cards this turn)' : ''}${isKept ? ' (kept for next turn)' : ''}${why ? ` (${why})` : ''}`,
    };
  });
}

/**
 * Side-belt pouch cards ready in this battle: `[{ index, card, name, title, about, cost, charges, maxCharges, enabled, why, numbers, label }]`.
 */
/** A blow that takes this share of the health you have left is one worth answering; and never less than this much. */
const HEAVY_SHARE = 0.3;
const HEAVY_LEAST = 6;
/** Hurt past this share of your health, a heal is the answer. */
const HURT_SHARE = 0.35;

/**
 * **The pouch answers.** Why charged card `id` answers what the fight shows this turn, in a few words, or ''
 * when it answers nothing in particular. The belt lights such a card and its label says why: the fights
 * that want a charge say so, and say which.
 *  - a Smoke Bomb: the turn's blows would kill you;
 *  - a Bandage: you bleed, and an enemy's blow lands harder on a bleeding foe;
 *  - a Ward Stone: a heavy blow is coming (HEAVY_SHARE of your health, HEAVY_LEAST at least);
 *  - Sleep Dust: a heavy blow is coming from one that can be put to sleep (not a lord, a keeper, the Hound or a
 *    wakeful elite);
 *  - a Piercing Thrust: an enemy stands behind block, or in armour;
 *  - anything that heals: you are badly hurt (HURT_SHARE), or the turn would kill you.
 */
export function pouchAnswer(battle, id) {
  const c = battleCardDef(id);
  if (!c || battle.outcome?.()) return '';
  const p = battle.player();
  const foes = battle.enemies().filter((e) => e.health > 0);
  const turn = battle.previewTurn();
  const heavy = turn.taken >= Math.max(HEAVY_LEAST, Math.ceil(p.health * HEAVY_SHARE));
  const striking = foes.filter((e) => e.intent?.kind === 'attack');
  if (c.fleeAnywhere) return turn.lethal ? 'the blows coming would kill you, and this gets you out first' : '';
  if (c.mend && p.bleed > 0 && striking.some((e) => e.intent.on === 'bleed')) return 'stop your bleeding and the blow coming loses what the blood adds';
  if (c.ward && heavy) return `it soaks ${Math.min(c.ward, turn.taken)} of the ${turn.taken} coming`;
  if (c.lull && heavy) {
    const one = striking.find((e) => !(e.affixes ?? []).includes('wakeful') && !ENEMY_TYPES[e.type].lord && !ENEMY_TYPES[e.type].keeper && !ENEMY_TYPES[e.type].guardian && !ENEMY_TYPES[e.type].hunter);
    if (one) return `${theEnemy(one.type)} would sleep through its blow`;
  }
  if (c.pierce) {
    const one = foes.find((e) => e.block >= HEAVY_LEAST) ?? foes.find((e) => (ENEMY_TYPES[e.type].defense ?? 0) >= 3);
    if (one) return `it goes through ${theEnemy(one.type)}’s ${one.block >= HEAVY_LEAST ? 'block' : 'armour'}`;
  }
  if (c.heal && (turn.lethal || p.health <= p.maxHealth * HURT_SHARE)) return 'you are badly hurt';
  return '';
}

export function battlePouchButtons(battle, selected = firstFoe(battle), terms = [], plain = null) {
  const sel = selected ?? firstFoe(battle);
  return (battle.pouchCards?.() ?? []).map((c) => {
    const name = chargedName(c.id, c.charges);
    const answer = pouchAnswer(battle, c.id);
    const shown = shownOf(battle, { kind: 'pouch', index: c.index }, sel);
    const refused = refusalOf(shown);
    const why = refused ? whyNot(refused, c.cost, null, terms) : '';
    const numbers = plain === null ? faceNumbers(shown, sel) : battle.plain({ type: 'pouch', index: c.index }, plain);
    return {
      index: c.index, card: c.id, name, title: c.name, about: answer ? `${c.about} Now: ${answer}.` : c.about, cost: c.cost,
      charges: c.charges, maxCharges: c.maxCharges, enabled: !refused, why, numbers, answer,
      label: `Pouch: ${name}, ${c.cost} energy: ${c.about}${faceSaid(battle, shown, sel, plain, numbers)}${answer ? ` Now: ${answer}.` : ''}${why ? ` (${why})` : ''}`,
    };
  });
}

/** The actions beside the hand. (The plain strike is the Attack button: `battleAttackButton`.) */
const BASICS = Object.freeze([
  { kind: 'use', text: 'Healing potion', cost: USE_COST, about: 'Drink a healing potion from your pack, for 1 energy.', not: 'no potions left, at full health, or no energy' },
  { kind: 'endTurn', text: 'End turn', cost: 0, about: 'The enemies do what they show; then you draw a new hand (a kept card stays, in place of one drawn).', not: '' },
  { kind: 'flee', text: 'Flee', cost: 0, about: 'Get away, after the enemies do what they show.', not: 'you can’t' },
]);

/**
 * The basic actions as buttons: `[{ kind, text, cost, label, enabled, armed, why }]` (`why`: why it is refused, '' when it isn't).
 * `kept`: the hand indexes marked to keep; End turn then names them ("End turn · keep Brace"), and while
 * energy is left it says what that gives ("End turn · +1 Glow"; `glow`: that Glow, 0 with none or the lantern full).
 */
export function battleBasicButtons(battle, pending, kept = [], terms = []) {
  const held = !!battle.rules?.().noFlee;
  const cards = battle.handCards?.() ?? [];
  const names = kept.map((i) => cards[i]?.name).filter(Boolean);
  const pack = battle.player().pack ?? {};
  const potions = usable(battle).reduce((sum, id) => sum + (pack[id] ?? 0), 0);
  // Energy left when the turn ends is 1 Glow (systems/battle.js), unless the lantern is full.
  const t = battle.turnState?.();
  const spare = t && (battle.player().energy ?? 0) > 0 && t.glow < t.glowMax ? 1 : 0;
  return BASICS.map((b) => {
    const enabled = candidatesFor(battle, { kind: b.kind }).length > 0;
    const not = b.kind === 'flee' && held ? whyNot('noFlee', 0, null, terms) : b.not;
    const end = b.kind === 'endTurn';
    const use = b.kind === 'use';
    const keeping = end && names.length > 0;
    const glow = end ? spare : 0;
    return {
      kind: b.kind, text: [b.text, keeping ? `keep ${names.join(', ')}` : '', glow ? `+${glow} Glow` : ''].filter(Boolean).join(' · '), cost: b.cost, enabled, armed: pending?.source.kind === b.kind, why: enabled ? '' : not,
      ...(end ? { glow } : {}),
      ...(use ? { count: potions } : {}),
      label: `${b.text}${use && potions > 0 ? ` (${potions} left)` : ''}${keeping ? `, keeping ${names.join(', ')}` : ''}: ${b.about}${glow ? ` Your energy left gives ${glow} Glow.` : ''}${enabled ? '' : ` (not now: ${not})`}`,
    };
  });
}
