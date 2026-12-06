/**
 * Text and controls for the battle scene: battle events as sentences, the
 * scene's status line, the enemies with their intents and statuses, the
 * hand and the basic actions, and the choice of a target.
 *
 * Choosing is staged and pure, so the browser check can mirror it. A card
 * or a basic action is the *source*; the candidates are the battle's own
 * legal actions for it (systems/battle.js `options`). One candidate: it is
 * taken at once. Several: the player picks what to use (`item`) or whom to
 * strike (`target`), by tapping an enemy in the scene or a choice button.
 * The pending choice is UI state only: nothing is saved and nothing happens
 * until an action is taken.
 */
import { BATTLE_MODIFIERS, termText } from '../data/battleModifiers.js';
import { ENEMY_TYPES, patternOf } from '../data/enemies.js';
import { AFFIXES, affixDef, rankOf } from '../data/elites.js';
import { ITEMS } from '../data/items.js';
import { BASIC_STRIKE, battleCardDef, isTechnique } from '../data/battleCards.js';
import { BATTLE_ENERGY, USE_COST } from '../systems/battle.js';
import { describeBundle, itemNoun } from './itemText.js';
import { chargedName } from './pouchText.js';
import { KEYWORDS as CARD_KEYWORDS } from './cardFace.js';

const lower = (s) => s[0].toLowerCase() + s.slice(1);
const nameOf = (type) => lower(ENEMY_TYPES[type].name);
const The = (type) => `The ${nameOf(type)}`;
const cardName = (id) => battleCardDef(id)?.name ?? 'Strike';

const cap = (t) => t[0].toUpperCase() + t.slice(1);
const a = (type) => { const n = nameOf(type); return `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`; };
const times = (n) => (n > 1 ? ` (${n} hits)` : '');

/** What each status is called, and what it does (for labels). */
export const STATUS_TEXT = Object.freeze({
  bleed: { name: 'Bleed', about: 'takes that much damage at the start of its turn, then 1 less each turn' },
  exposed: { name: 'Exposed', about: 'each card that strikes it deals 2 more, for that many of your turns' },
  staggered: { name: 'Staggered', about: 'its blows deal 2 less, for that many turns' },
  burn: { name: 'Burn', about: 'takes that much damage at the start of its turn, then half as much each turn' },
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
});

/** Tooltip / toast explanation for a plate tag chip (e.g. "Exposed 2", "Warded +4", "Block 5"). */
export function tagNote(tag) {
  // An enemy's trait (data/enemies.js): the habit it punishes.
  const trait = Object.values(ENEMY_TYPES).map((d) => d.trait).find((t) => t && t.name === tag);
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
 * (terrainBattleRules: Ward in the woods, energy on high ground).
 */
export function battleTermPills(terms = [], ground = {}) {
  const GOOD = new Set(['asleep', 'readied', 'rubble', 'hallowed']);
  const pills = terms.map((id) => BATTLE_MODIFIERS[id]).filter(Boolean)
    .map((m) => ({ text: m.name, note: `${m.name}: ${m.about}`, good: GOOD.has(m.id) }));
  if (ground.startWard) pills.push({ text: `Cover · Ward ${ground.startWard}`, note: `Cover: the trees give you Ward ${ground.startWard} as the fight starts.`, good: true });
  if (ground.firstEnergy) pills.push({ text: 'High ground · +1 energy', note: 'High ground: 1 more energy on your first turn.', good: true });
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
});

/** What an enemy's named step is called when it acts ("charges into you"), by step name. */
const ATTACK_VERB = Object.freeze({
  charge: 'charges into you', bite: 'bites', lunge: 'lunges at you', mob: 'mobs you', blast: 'looses its light at you', maul: 'mauls you',
  hammer: 'brings its hammer down', sweep: 'sweeps its hammer round',
  counter: 'strikes back', vengeance: 'answers your blow (Vengeful)', parry: 'parries and strikes back', coil: 'bites from its coil', hackles: 'snaps back at you',
});
/** What a waiting step looks like when it happens. */
const WAIT_TEXT = Object.freeze({
  windUp: 'gathers itself to charge', channel: 'draws in light', circle: 'circles',
  parry: 'lowers its guard', coil: 'uncoils', hackles: 'settles', asleep: 'sleeps',
});
/** What a guarding step is called. */
const GUARD_VERB = Object.freeze({ coil: 'coils', wheel: 'wheels away', raiseWard: 'raises its ward' });

// ---------------------------------------------------------------- events

/** One battle event (systems/battle.js, systems/battleFlow.js) as a short sentence, '' if it says nothing, or null if it is not one. */
export function describeBattleEvent(e) {
  switch (e.type) {
    case 'battleStarted': {
      const names = e.enemies.map((t) => `the ${nameOf(t)}`);
      const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
      // The terms of the place (data/battleModifiers.js), said as the fight starts.
      return [`Battle with ${list}`, ...(e.terms ?? []).map(termText)].join(' · ');
    }
    case 'battleStrike': {
      const notes = [e.pierce ? 'pierces' : '', e.exposed ? 'exposed' : '', e.shattered ? 'brittle: half as much again' : '', e.scattered ? `scattered: ${e.scattered} less a hit` : '', e.blocked ? `${e.blocked} blocked${e.hide ? ', its hide' : ''}` : ''].filter(Boolean);
      return `${cardName(e.card)}: the ${nameOf(e.enemy)} takes ${e.damage}${times(e.hits)}${notes.length ? ` (${notes.join(', ')})` : ''} · ${e.health}/${e.maxHealth}`;
    }
    case 'battleEnemyDown': return `${The(e.enemy)} falls`;
    case 'battleSplash': return `${cardName(e.card)} splashes the ${nameOf(e.enemy)}: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleStatus': return `${The(e.enemy)}: ${STATUS_TEXT[e.status].name} ${e.total}`;
    case 'battleBleed':
      return e.player ? `You bleed: ${e.damage} damage · health ${e.health}/${e.maxHealth}` : `${The(e.enemy)} bleeds: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleHeal': return `${cardName(e.card)}: +${e.healed} health · ${e.health}/${e.maxHealth}`;
    case 'battleBurn': return `${The(e.enemy)} burns: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleBurst': return `${cardName(e.card)}: the ${nameOf(e.enemy)}’s ${STATUS_TEXT[e.status].name} takes ${e.damage} at once · ${e.health}/${e.maxHealth}`;
    case 'battleBuff': return `${cardName(e.card)}: ${BUFF_TEXT[e.buff]} ${e.total}`;
    case 'battlePain': return e.damage ? `${cardName(e.card)} costs you ${e.damage} health · ${e.health}/${e.maxHealth}` : '';
    case 'battleMend': return `${cardName(e.card)}: your bleeding stops`;
    case 'battleLater': return `${cardName(e.card)}: set by for your next turn`;
    case 'battleKept': return '';
    case 'battleNoise': return e.hushed !== undefined ? `${cardName(e.card)} is loud, and the hushed one makes it twice as loud` : '';
    case 'battleResisted': return e.status === 'staggered' ? `${The(e.enemy)} can’t be staggered` : `${The(e.enemy)} will not sleep`;
    case 'battleCardSpent': return `${cardName(e.card)} is spent`;
    case 'battleExhausted': return '';
    case 'battleFollowUp': return `${cardName(e.card)}: follow-up`;
    case 'battleBlock': return `${cardName(e.card)}: ${e.block} block (${e.total} now)`;
    case 'battleDodge': return `${cardName(e.card)}: the next attack will miss`;
    case 'battleEnergy': return `${cardName(e.card)}: +${e.energy} energy`;
    case 'battleDraw': return e.drawn ? `${cardName(e.card)}: you draw ${e.drawn}` : '';
    case 'battleUsed': return `You use ${itemNoun(e.item)}: +${e.healed} health${e.halved ? ' (halved)' : ''} · ${e.health}/${e.maxHealth}`;
    case 'battleThorns': return `${The(e.enemy)} catches on your thorns: ${e.damage} · ${e.health}/${e.maxHealth}`;
    case 'battleEnemyAttack': {
      const what = `${The(e.enemy)} ${ATTACK_VERB[e.name] ?? 'attacks'}`;
      const notes = [e.hits > 1 ? `${e.hits} hits` : '', e.blocked ? `${e.blocked} blocked` : ''].filter(Boolean);
      return `${what}: ${e.damage} damage${notes.length ? ` (${notes.join(', ')})` : ''}${e.bleed ? ` · you are bleeding (${e.bleed})` : ''} · health ${e.health}/${e.maxHealth}`;
    }
    case 'battleEnemyMissed': return e.charge ? `${The(e.enemy)} charges past you` : `${The(e.enemy)} misses`;
    case 'battleEnemyWait': return `${The(e.enemy)} ${WAIT_TEXT[e.name] ?? 'waits'}${e.block ? ` (${e.block} block)` : ''}`;
    // A blow from behind a ward that was broken: it never comes.
    case 'battleEnemyBroken': return `${The(e.enemy)}’s ward is broken: the blow never comes`;
    case 'battleEnemyPhase': return `${The(e.enemy)} is hurt, and stands the harder for it`;
    case 'battleEnemyDefend': {
      if (e.affix) return `${The(e.enemy)}’s ward closes again (${e.block} block)`;
      const also = [e.staunched ? `its wounds close (${e.staunched} Bleed gone)` : '', e.rage ? `+${e.rage} attack` : ''].filter(Boolean);
      return `${The(e.enemy)} ${GUARD_VERB[e.name] ?? 'guards'} (${e.block} block)${also.length ? ` · ${also.join(' · ')}` : ''}`;
    }
    case 'battleEnemyWard': return `${The(e.enemy)} raises a ward: ${e.block} block for every enemy`;
    case 'battleEnemyRoar': return e.trait === 'provoked' ? `${The(e.enemy)} is provoked: +${e.rage} attack` : e.affix ? `${The(e.enemy)}’s rage grows: +${e.rage} attack` : `${The(e.enemy)} roars: +${e.rage} attack`;
    case 'battleFled': return e.card ? `${cardName(e.card)}: you slip away` : '';
    // W09: a waystone's hold.
    case 'battleArrived': {
      const names = e.enemies.map((x) => `${a(x.enemy)}`);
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
export function describeBattleRefused(reason) {
  switch (reason) {
    case 'noBattle': return 'There is no battle';
    case 'over': return 'The battle is over';
    case 'noCard': return 'That card is not in your hand';
    case 'noEnergy': return 'Not enough energy: end your turn';
    case 'noTarget': return 'No enemy there to strike';
    case 'noItem': return 'You have none of that left';
    case 'fullHealth': return 'You are at full health';
    case 'notUsable': return 'That cannot be used';
    case 'noFlee': return 'Your Weeping Stone won’t let you flee';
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
    default: return affixDef(affix)?.name ?? String(affix);
  }
}

/** Which affix a badge's first word stands for (affixTag), and the older wordings ("Vengeful ↩3"). */
const AFFIX_BY_WORD = Object.freeze({
  grows: 'enraged', grown: 'enraged', 're-blocks': 'warded', hits: 'vengeful', 'can’t': 'wakeful', loud: 'hushed', brought: 'rallying',
  enraged: 'enraged', warded: 'warded', vengeful: 'vengeful', wakeful: 'wakeful', hushed: 'hushed', rallying: 'rallying',
});

/** The affix a plate tag stands for, or null. */
export function tagAffix(tag) {
  const id = AFFIX_BY_WORD[String(tag ?? '').split(' ')[0].toLowerCase()];
  return id ?? null;
}

/** The glyph a status word is drawn with (ui/glyphs.js). */
const STATUS_GLYPH = Object.freeze({
  Block: 'block', Ward: 'ward', Bleed: 'bleed', Burn: 'burn', Exposed: 'exposed', Staggered: 'staggered', Asleep: 'asleep',
  Might: 'might', Focus: 'focus', Rage: 'enraged', Dodging: 'block',
});

/** The glyph a plate tag is drawn with: an affix's own, a status's, or null (a trait, in words). */
export function tagGlyph(tag) {
  const affix = tagAffix(tag);
  if (affix) return affix;
  return STATUS_GLYPH[String(tag ?? '').split(' ')[0]] ?? null;
}

/** An elite's or a champion's affixes as plate tags, in order; none for a plain enemy. */
export const affixTags = (battle, e) => (e.affixes ?? []).map((a) => affixTag(battle, e, a));

/** The same affixes said in full, for the enemy's label: "Enraged: Its attack grows by 1 after each of its turns, up to 5 more." */
export const affixNotes = (e) => (e.affixes ?? []).map((a) => `${affixDef(a)?.name ?? a}: ${affixDef(a)?.about ?? ''}`.trim());

/**
 * "Turn 2 · Energy 2/3 · Health 18/24 · Block 3 · Deck 4 · Discard 2"; in
 * a waystone's hold (W09) it opens "Hold the stone: turn 2 of 6 · 2 more to come".
 */
export function describeBattleStatus(battle) {
  const p = battle.player();
  const turn = describeBattleTurn(battle);
  const yours = playerTags(p);
  return [turn, `Energy ${p.energy}/${BATTLE_ENERGY + battle.rules().energy}`, `Health ${p.health}/${p.maxHealth}`, ...yours,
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
const playerTags = (p) => [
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
    draw: battle.drawCount(), discard: battle.discardCount(), health: p.health, maxHealth: p.maxHealth, tags: playerTags(p),
  };
}

/** The damage an attack intent shows: "4", or "2×3" for several hits. */
const damageText = (d) => (d.hits > 1 ? `${d.each}×${d.hits}` : String(d.total));

/** What an enemy's intent says: "will attack: 3 damage". */
export function describeIntent(battle, e) {
  const it = e.intent;
  switch (it?.kind) {
    case 'attack': {
      const d = battle.previewIntent(e.id);
      const verb = { charge: 'will charge', lunge: 'will lunge', bite: 'will bite', mob: 'will mob you', blast: 'will loose its light', maul: 'will maul you', hammer: 'will bring its hammer down', sweep: 'will sweep its hammer round' }[it.name] ?? 'will attack';
      // A blow from behind its ward: break the ward and it never comes.
      if (it.behind) {
        return d?.behind
          ? `${verb} from behind its ward: ${damageText(d)} damage · break the ward (${d.behind} block) and the blow never comes`
          : 'its ward is broken: the blow will not come';
      }
      return `${verb}: ${d ? damageText(d) : '?'} damage${it.bleed ? `, and Bleed ${it.bleed} if it gets through` : ''}`;
    }
    case 'wait': {
      const what = { windUp: 'is gathering itself: it charges next turn', channel: 'is drawing in light', circle: 'is circling', asleep: 'is asleep: it will do nothing this turn' }[it.name] ?? 'is waiting';
      const also = [it.block ? `will take up ${it.block} block` : '', it.open ? `off balance: each card that strikes it deals ${it.open} more` : ''].filter(Boolean);
      return [what, ...also].join(' · ');
    }
    case 'counter': {
      const d = battle.previewCounter(e.id);
      const what = { parry: 'stands ready to parry', coil: 'is coiled', hackles: 'has its hackles up' }[it.name] ?? 'is braced';
      return `${what}: each card that strikes it is answered, ${d ? d.each : '?'} damage${it.bleed ? `, and Bleed ${it.bleed} if it gets through` : ''}${d ? ` · ${coverText(d)}` : ''}`;
    }
    case 'guard': {
      const what = it.name === 'raiseWard' ? `will raise its ward (${it.block} block), and strike from behind it the turn after` : `will guard (${it.block} block)`;
      const also = [it.staunch ? 'its bleeding stops' : '', it.rage ? `+${it.rage} attack for the rest of the fight` : ''].filter(Boolean);
      return also.length ? `${what} · ${also.join(' · ')}` : what;
    }
    case 'ward': return `will ward every enemy (${it.block} block each)`;
    case 'roar': return `will roar (+${it.rage} attack for the rest of the fight)`;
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
  const pattern = def ? patternOf(def, e.health, e.maxHealth) : [];
  if (e.intent?.kind === 'attack' || pattern.length === 0) return null;
  for (let d = 1; d <= pattern.length; d++) if (pattern[(e.turns + d) % pattern.length].kind === 'attack') return d;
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
    case 'wait': return { circle: 'circle', windUp: 'windUp', channel: 'channel', asleep: 'asleep' }[it.name] ?? (it.open ? 'open' : 'idle');
    case 'counter': return 'counter';
    case 'guard': case 'ward': return 'guard';
    case 'roar': return 'roar';
    default: return 'idle';
  }
}

/**
 * An intent in a few words, for the plate under the enemy ("Charges · 15",
 * "Parrying · answers 6"). The whole sentence is `describeIntent`.
 */
export function briefIntent(battle, e) {
  const it = e.intent;
  switch (it?.kind) {
    case 'attack': {
      const d = battle.previewIntent(e.id);
      const verb = { charge: 'Charges', lunge: 'Lunges', bite: 'Bites', mob: 'Mobs you', blast: 'Looses its light', maul: 'Mauls', hammer: 'Hammer', sweep: 'Sweeps' }[it.name] ?? 'Attacks';
      if (it.behind) return d?.behind ? `${verb} · ${damageText(d)} · break its ward` : 'Ward broken · no blow';
      return `${verb} · ${d ? damageText(d) : '?'}${it.bleed ? ` + Bleed ${it.bleed}` : ''}`;
    }
    case 'wait': {
      if (it.name === 'asleep') return 'Asleep';
      const n = turnsToAttack(e);
      const what = { windUp: 'Winding up', channel: 'Drawing in light', circle: 'Circling' }[it.name] ?? 'Waiting';
      if (it.open) return `${what} · takes +${it.open}`;
      const shield = it.block ? ` · +${it.block} block` : '';
      return n ? `${what}${shield} · strikes in ${n}` : `${what}${shield}`;
    }
    case 'counter': {
      const d = battle.previewCounter(e.id);
      const what = { parry: 'Parrying', coil: 'Coiled', hackles: 'Hackles up' }[it.name] ?? 'Braced';
      // With block held, what of the answer it would cost you: nothing ("blocked"), or what gets through.
      const cover = !d || d.taken === d.each ? '' : d.taken === 0 ? ' · blocked' : ` · ${d.taken} gets through`;
      return `${what} · answers ${d ? d.each : '?'}${it.bleed ? ` + Bleed ${it.bleed}` : ''}${cover}`;
    }
    case 'guard': return `${it.name === 'raiseWard' ? 'Raising its ward' : 'Guarding'} · +${it.block} block${it.staunch ? ' · stops bleeding' : ''}${it.rage ? ` · +${it.rage} attack` : ''}`;
    case 'ward': return `Warding all · +${it.block} block`;
    case 'roar': return `Roaring · +${it.rage} attack`;
    default: return '';
  }
}

/**
 * What is coming at you this turn (systems/battle.js previewTurn) and how
 * to say it under your figure: `{ raw, taken, lethal, state, text }`
 * (`state`: '' nothing coming, 'safe' all of it covered, 'hurt', 'lethal').
 */
export function battleThreat(battle) {
  const t = battle.previewTurn();
  const covered = t.raw - t.taken;
  const state = t.raw === 0 ? '' : t.taken === 0 ? 'safe' : t.lethal ? 'lethal' : 'hurt';
  const text = { '': '', safe: `${t.raw} coming · all covered`, hurt: `${t.taken} coming${covered ? ` · ${covered} covered` : ''}`, lethal: `${t.taken} coming · it would kill you` }[state];
  return { ...t, state, text };
}

/** An enemy's statuses as short tags: `["Block 6", "Bleed 3"]`. */
export function enemyTags(e) {
  return [
    // Its trait first (data/enemies.js): what it asks of you, whatever else it carries.
    ENEMY_TYPES[e.type]?.trait?.name ?? '',
    e.block ? `Block ${e.block}` : '', e.bleed ? `Bleed ${e.bleed}` : '', e.burn ? `Burn ${e.burn}` : '', e.exposed ? `Exposed ${e.exposed}` : '',
    e.staggered ? `Staggered ${e.staggered}` : '', e.rage ? `Rage +${e.rage}` : '',
  ].filter(Boolean);
}

/**
 * The living enemies as the scene lists and draws them, in line order:
 * `[{ id, type, name, affixes, rank, health, maxHealth, intent, intentText, brief, damage, counter, open, pose,
 * heavy, weight, progress, wait, tags, label }]` (`intent`: the step's kind; `brief`: it in a few
 * words; `damage`: an attack's, as text, with no block; `counter`: what a countering enemy sends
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
    const tags = [...affixTags(battle, e), ...own];
    const heavy = !!d && d.total * 3 >= you.maxHealth;
    // (A blow from behind a broken ward is no blow: nothing to show on the plate or on your health.)
    const blow = d && d.total > 0 ? d : null;
    const wait = turnsToAttack(e);
    const length = ENEMY_TYPES[e.type].pattern.length;
    return {
      brief: briefIntent(battle, e), pose: poseOf(e.intent, heavy), heavy,
      weight: blow ? Math.min(1, blow.total / Math.max(1, you.health)) : 0,
      wait, progress: wait === null ? 0 : Math.max(0, Math.min(1, (length - wait) / Math.max(1, length - 1))),
      id: e.id, type: e.type, name: names.get(e.id), affixes: [...(e.affixes ?? [])], rank: rankOf(e.affixes)?.id ?? null, health: e.health, maxHealth: e.maxHealth,
      intent: e.intent?.kind ?? null, intentText: intent, damage: blow ? damageText(blow) : null,
      counter: back ? String(back.each) : null, counterTaken: back ? back.taken : null, open, tags,
      label: [`${names.get(e.id)} · ${e.health}/${e.maxHealth}`, ...affixNotes(e), ...own, intent].join(' · '),
    };
  });
}

// ---------------------------------------------------------------- choosing

/**
 * @typedef {{ kind: 'card', index: number } | { kind: 'strike' | 'use' | 'endTurn' | 'flee' }} BattleSource
 * @typedef {{ source: BattleSource, item?: string }} BattlePending
 */

/** The battle's legal actions for `source` (battle module form). */
export function candidatesFor(battle, source) {
  const opts = battle.options();
  if (source.kind === 'card') return opts.filter((o) => o.type === 'card' && o.index === source.index);
  if (source.kind === 'pouch') return opts.filter((o) => o.type === 'pouch' && o.index === source.index);
  return opts.filter((o) => o.type === source.kind);
}

/**
 * Where a pending choice stands:
 *  - `{ stage: 'go', action }`: one action left: take it;
 *  - `{ stage: 'item', items }`: pick what to use;
 *  - `{ stage: 'target', actions }`: pick whom to strike (one action each);
 *  - `{ stage: 'none' }`: nothing can be done with it.
 */
export function resolveChoice(battle, pending) {
  let c = candidatesFor(battle, pending.source);
  if (pending.item !== undefined) c = c.filter((o) => o.item === pending.item);
  if (c.length === 0) return { stage: 'none' };
  if (c.length === 1) return { stage: 'go', action: c[0] };
  const items = [...new Set(c.map((o) => o.item).filter(Boolean))];
  if (pending.item === undefined && items.length > 1) return { stage: 'item', items };
  return { stage: 'target', actions: c };
}

/**
 * The buttons for the current stage: `[{ key, text, label, pick }]`, where
 * `pick` is what choosing it adds (`{ item }` or `{ action }`).
 */
export function choiceButtons(battle, pending) {
  const r = resolveChoice(battle, pending);
  const p = battle.player();
  const names = enemyNames(battle.enemies());
  if (r.stage === 'item') {
    return r.items.map((id) => {
      const heal = Math.min(ITEMS[id].heal, p.maxHealth - p.health);
      return { key: `item${id}`, text: `${ITEMS[id].verb} ${itemNoun(id)} +${heal}`, label: `${ITEMS[id].verb} ${itemNoun(id)}: +${heal} health (${p.pack[id]} carried)`, pick: { item: id } };
    });
  }
  if (r.stage === 'target') {
    return r.actions.map((act) => {
      const e = battle.enemies().find((x) => x.id === act.target);
      const blow = battle.previewOn(act, act.target);
      const said = blow ? ` −${blow.damage}` : '';
      const what = blow ? `${blow.damage} damage${blow.blocked ? ` (${blow.blocked} blocked)` : ''}` : 'no damage';
      return {
        key: `t${act.target}`,
        text: `${names.get(e.id)}${said}`,
        label: `${names.get(e.id)}: ${what}, ${e.health}/${e.maxHealth}`,
        pick: { action: act },
      };
    });
  }
  return [];
}

/**
 * What the pending card or Strike would do to each enemy it could be aimed
 * at, for the scene to show under them: `[{ id, text, kills }]` ("−4";
 * `kills`: it would fell that enemy). Empty when nothing is being aimed.
 */
export function targetPreviews(battle, pending) {
  if (!pending) return [];
  const r = resolveChoice(battle, pending);
  if (r.stage !== 'target') return [];
  const foes = battle.enemies();
  return r.actions.map((act) => {
    const blow = battle.previewOn(act, act.target);
    if (!blow) return null;
    const e = foes.find((x) => x.id === act.target);
    return { id: act.target, text: blow.damage > 0 ? `−${blow.damage}` : blow.blocked ? 'Blocked' : '0', kills: blow.damage >= e.health };
  }).filter(Boolean);
}

/** The enemy ids the current stage offers as targets (for the scene's highlights). */
export function choiceTargets(battle, pending) {
  if (!pending) return [];
  const r = resolveChoice(battle, pending);
  return r.stage === 'target' ? r.actions.map((act) => act.target) : [];
}

/**
 * A tap on enemy `id` in the scene while `pending` is chosen: `{ action }`
 * (take it), or null (not one of the choices).
 */
export function tapChoice(battle, pending, id) {
  if (!pending || id === null || id === undefined) return null;
  const r = resolveChoice(battle, pending);
  if (r.stage !== 'target') return null;
  const act = r.actions.find((x) => x.target === id);
  return act ? { action: act } : null;
}

/** Choose `pick` (from choiceButtons): `{ action }` when that settles it, else `{ pending }`. */
export function pickChoice(battle, pending, pick) {
  if (pick.action) return { action: pick.action };
  const next = { ...pending, ...pick };
  const r = resolveChoice(battle, next);
  return r.stage === 'go' ? { action: r.action } : { pending: next };
}

/** Start choosing with `source`: `{ action }` if there is only one thing to do, `{ pending }`, or null if it cannot be used. */
export function startChoice(battle, source) {
  const pending = { source };
  const r = resolveChoice(battle, pending);
  if (r.stage === 'none') return null;
  return r.stage === 'go' ? { action: r.action } : { pending };
}

/**
 * Is the turn spent: nothing left to do but end it (or flee)? No card, strike
 * or item can be played (out of energy, and nothing free in hand). The panel
 * then ends the turn itself after a beat (ui/battlePanel.js AUTO_END_MS).
 */
export const turnIsSpent = (battle) => !battle.outcome() && battle.options().every((a) => a.type === 'endTurn' || a.type === 'flee'
  || (a.type === 'pouch' && !!battle.pouchCardAt?.(a.index)?.fleeAnywhere));

/** What the scene asks for now. */
export function describeHint(battle, pending) {
  if (!pending) {
    const p = battle.player();
    const left = p.energy > 0 ? `You have ${p.energy} energy: play cards, then end your turn.` : 'No energy left: the turn ends.';
    // Something stands ready to answer your strikes: say how to strike it (block first), or that you now can.
    const stance = p.energy > 0 ? battle.enemies().filter((e) => e.health > 0 && e.intent?.kind === 'counter').map((e) => battle.previewCounter(e.id)).filter(Boolean) : [];
    const worst = stance.reduce((m, d) => (m === null || d.taken > m.taken ? d : m), null);
    const parry = !worst ? '' : worst.taken === 0 ? ' Your block covers its answer: you can strike.'
      : worst.taken < worst.each ? ` Your block takes some of its answer: ${worst.taken} would get through.`
        : ' It answers each strike: play block first and the answer lands on your block.';
    return `${left}${parry} The enemies then do what they show.${battle.rules?.().noFlee ? ' Your Weeping Stone won’t let you flee.' : ''}`;
  }
  // A card picked up says what its keywords mean (the glossary a hover shows on its face).
  const card = pending.source.kind === 'card' ? battle.cardAt?.(pending.source.index) : null;
  const gloss = card ? glossaryOf(card.about) : '';
  switch (resolveChoice(battle, pending).stage) {
    case 'item': return 'Choose what to use';
    case 'target': return `Tap an enemy (or a button below)${gloss ? `. ${gloss}` : ''}`;
    default: return 'That cannot be done now';
  }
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
 * The hand as cards: `[{ index, card, name, title, about, cost, label, enabled, why, armed, charges, honed, kind, art, retain, rarity, ready }]`
 * (`kind`: 'gear', 'technique' or 'charged', for the card's frame; `art`: its picture, `cardArt`;
 * `title`: the name on its face; `why`: why it can't be played, '' when it can; `retain`: it stays in hand at the end of the turn; `ready`: its Follow-up is in force).
 * A charged card's name carries its uses left: "Whirlwind · 2 uses" (`charges`; null for the rest).
 */
export function battleHandButtons(battle, pending) {
  const p = battle.player();
  return battle.handCards().map((c, index) => {
    const name = c.charges === null ? c.name : chargedName(c.id, c.charges);
    const enabled = candidatesFor(battle, { kind: 'card', index }).length > 0;
    const held = !!battleCardDef(c.id).fleeAnywhere && !!battle.rules?.().noFlee;
    const why = held ? 'your Weeping Stone won’t let you' : c.cost > p.energy ? 'not enough energy' : 'not now';
    const def = battleCardDef(c.id);
    return {
      index, card: c.id, name, title: c.name, about: c.about, cost: c.cost, enabled, why: enabled ? '' : why, charges: c.charges, honed: c.honed,
      // What it comes to now, big on its face (systems/battle.js cardNumbers).
      numbers: battle.cardNumbers?.(index) ?? null,
      art: cardArt(def), retain: !!def.retain, school: def.school ?? null, rarity: def.rarity,
      // Follow-up: it gets its follow-up if played now (you have struck this turn).
      ready: !!def.followUp && (p.struck ?? 0) > 0,
      kind: c.charges !== null ? 'charged' : isTechnique(c.id) ? 'technique' : 'gear',
      armed: pending?.source.kind === 'card' && pending.source.index === index,
      label: `${name}, ${def.rarity === 'common' ? '' : `${def.rarity}, `}${c.cost} energy: ${c.about}${def.followUp && (p.struck ?? 0) > 0 ? ' (follow-up ready)' : ''}${enabled ? '' : ` (${why})`}`,
    };
  });
}

/**
 * Side-belt pouch cards ready in this battle: `[{ index, card, name, title, about, cost, charges, maxCharges, enabled, why, armed, label }]`.
 */
export function battlePouchButtons(battle, pending) {
  const p = battle.player();
  return (battle.pouchCards?.() ?? []).map((c) => {
    const name = chargedName(c.id, c.charges);
    const enabled = candidatesFor(battle, { kind: 'pouch', index: c.index }).length > 0;
    const def = battleCardDef(c.id);
    const held = !!def?.fleeAnywhere && !!battle.rules?.().noFlee;
    const why = held ? 'your Weeping Stone won’t let you' : c.cost > p.energy ? 'not enough energy' : 'not now';
    return {
      index: c.index, card: c.id, name, title: c.name, about: c.about, cost: c.cost,
      charges: c.charges, maxCharges: c.maxCharges, enabled, why: enabled ? '' : why,
      armed: pending?.source.kind === 'pouch' && pending.source.index === c.index,
      label: `Pouch: ${name}, ${c.cost} energy: ${c.about}${enabled ? '' : ` (${why})`}`,
    };
  });
}

const BASICS = Object.freeze([
  { kind: 'strike', text: 'Strike', cost: BASIC_STRIKE.cost, about: 'A weak attack (−1), for 1 energy.', not: 'not enough energy' },
  { kind: 'use', text: 'Use item', cost: USE_COST, about: 'Heal with a consumable from your pack, for 1 energy.', not: 'nothing to use, at full health, or no energy' },
  { kind: 'endTurn', text: 'End turn', cost: 0, about: 'The enemies do what they show; then you draw a new hand.', not: '' },
  { kind: 'flee', text: 'Flee', cost: 0, about: 'Get away, after the enemies do what they show.', not: 'you can’t' },
]);

/** The basic actions as buttons: `[{ kind, text, cost, label, enabled, armed }]`. */
export function battleBasicButtons(battle, pending) {
  const held = !!battle.rules?.().noFlee; // W04: a Weeping Stone
  return BASICS.map((b) => {
    const enabled = candidatesFor(battle, { kind: b.kind }).length > 0;
    const not = b.kind === 'flee' && held ? 'your Weeping Stone won’t let you' : b.not;
    return {
      kind: b.kind, text: b.text, cost: b.cost, enabled, armed: pending?.source.kind === b.kind,
      label: `${b.text}: ${b.about}${enabled ? '' : ` (not now: ${not})`}`,
    };
  });
}
