/**
 * Text for enemies: readout notes about a visible enemy (health and intent),
 * the turn's enemy events, and refusals caused by an enemy. Pure; unit
 * tested, and mirrored by the browser check (tools/browser/check-world.mjs).
 */
import { ENEMY_TYPES } from '../data/enemies.js';
import { affixDef, rankOf } from '../data/elites.js';
import { coordText } from './hud.js';
import { anEnemy, theEnemy, TheEnemy } from './enemyNames.js';
import { bearing } from './poiText.js';
import { SEALED } from '../data/expeditionTuning.js';

/** What a beast of sealed ground does (data/expeditionTuning.js SEALED), said on its plate and when it is looked at. */
export const SEALED_NOTE = `This beast hits ${SEALED.damage} harder and gains ${SEALED.block} block after each turn. Track a keeper in Atlas → Journey. Defeating any keeper breaks one seal.`;

const lower = (s) => s[0].toLowerCase() + s.slice(1);

/** What an intent (systems/enemies.js enemyIntent) looks like to the player. */
export const INTENT_TEXT = Object.freeze({
  idle: 'has not noticed you',
  hold: 'holds its post',
  approach: 'hunting you',
  charge: 'about to charge',
  attack: 'in striking range',
  return: 'heading back',
});

/**
 * How a fight with an enemy reads against you now (systems/threat.js THREATS): the game's word for
 * what a level would say.
 */
export const THREAT_TEXT = Object.freeze({
  beneath: 'beneath you',
  fair: 'a fair fight',
  dangerous: 'dangerous',
  beyond: 'beyond you',
});

/** The rank of an enemy carrying `affixes`, for how it is drawn: 'elite', 'champion' or null (data/elites.js). */
export const rankId = (affixes) => rankOf(affixes)?.id ?? null;

/** An enemy's name on the map by its affixes (data/elites.js): "Wolf", "Enraged Wolf (elite)", "Champion Wolf (Enraged, Warded)". */
export function rankedName(type, affixes) {
  const name = ENEMY_TYPES[type].name;
  const rank = rankOf(affixes);
  if (!rank) return name;
  const names = affixes.map((a) => affixDef(a)?.name ?? a);
  return rank.id === 'champion' ? `Champion ${name} (${names.join(', ')})` : `${names[0]} ${name} (elite)`;
}

/** What an elite's or a champion's affixes do, and what beating it earns; '' for a plain enemy. */
export function describeRank(affixes) {
  const rank = rankOf(affixes);
  if (!rank) return '';
  const what = affixes.map((a) => `${affixDef(a).name}: ${affixDef(a).about}`).join(' ');
  return `${what} Beating it earns ${/^[aeiou]/.test(rank.reward) ? 'an' : 'a'} ${rank.reward} technique or better.`;
}

/**
 * "Wolf · health 8/8 · hunting you · a fair fight"; an elite or a champion goes by its name:
 * "Enraged Wolf (elite) · …". `threat` (systems/threat.js threatOf) is left out when not given.
 */
export function describeEnemy(enemy, intent, threat = null, pouch = null) {
  const def = ENEMY_TYPES[enemy.type];
  return [`${rankedName(enemy.type, enemy.elite)}`, `health ${enemy.health}/${enemy.maxHealth ?? def.health}`, INTENT_TEXT[intent], threat ? THREAT_TEXT[threat] : null, pouchSaid(threat, pouch)].filter(Boolean).join(' · ');
}

/**
 * The pouch, said beside a fight that reads dangerous or beyond you: those are the fights its charges are
 * for. `charges`: the charges carried in it (null: not said). '' for any other fight.
 */
export function pouchSaid(threat, charges) {
  if (charges === null || charges === undefined || (threat !== 'dangerous' && threat !== 'beyond')) return '';
  return charges > 0 ? `${charges} ${charges === 1 ? 'charge' : 'charges'} in your pouch` : 'your pouch is empty';
}

/** Suffix for a readout about a hex with a visible enemy: "" or " · <enemy>". */
export const enemyNote = (enemy, intent, threat = null) => (enemy ? ` · ${describeEnemy(enemy, intent, threat)}` : '');

/** What a fight won pays, by its kind (systems/sites.js spoilsKindOf), as the readout says it before the fight. */
export const SPOILS_TEXT = Object.freeze({
  supplies: 'Beaten alone, it pays in supplies',
  technique: 'Beaten, it pays a technique',
  pack: 'It runs with a pack: the fight is with all of them near it, and pays a technique',
});

/**
 * Readout for tapping a hex with a visible enemy (no turn passes). `spoils`: what beating it would pay (SPOILS_TEXT), when known.
 * `sealed`: it is at home in sealed ground (systems/keepers.js sealedFoe).
 */
export const describeEnemyHex = (label, enemy, intent, threat = null, spoils = null, pouch = null, sealed = false) =>
  `${label} · ${describeEnemy(enemy, intent, threat, pouch)} · ${ENEMY_TYPES[enemy.type].behaviour}${enemy.site ? ` · ${GUARD_NOTE}` : ''}${rankOf(enemy.elite) ? ` · ${describeRank(enemy.elite)}` : ''}${sealed ? ` · ${SEALED_NOTE}` : ''}${spoils && !enemy.site ? ` · ${SPOILS_TEXT[spoils]}` : ''}`;

/** What a site's guard is, told when it is looked at. */
export const GUARD_NOTE = 'It holds the place beside it and will not leave. Beat it to prove a technique for the Insight stone. Guards can hone techniques in the Mid Wilds and beyond, and grant second nature in the Deep Frontier.';

const the = theEnemy;
const The = TheEnemy;

/** One enemy event (systems/enemies.js) as a short sentence. */
export function describeEnemyEvent(e) {
  switch (e.type) {
    case 'enemyDetected':
      // A pack (systems/enemies.js packOf): it notices as one, and comes as one.
      if (e.pack > 1) return `A pack of ${e.pack} has noticed you, ${anEnemy(e.enemy)} at its head · ${bearing(e.from, e.at)}`;
      if (rankOf(e.elite)?.id === 'champion') return `A champion ${lower(ENEMY_TYPES[e.enemy].name)} has noticed you · ${bearing(e.from, e.at)}`;
      if (rankOf(e.elite)) return `${/^[aeiou]/i.test(affixDef(e.elite[0]).name) ? 'An' : 'A'} ${lower(affixDef(e.elite[0]).name)} ${lower(ENEMY_TYPES[e.enemy].name)}, an elite, has noticed you · ${bearing(e.from, e.at)}`;
      return `${/^[aeiou]/i.test(ENEMY_TYPES[e.enemy].name) ? 'An' : 'A'} ${lower(ENEMY_TYPES[e.enemy].name)} has noticed you · ${bearing(e.from, e.at)}`;
    case 'enemySpawned':
      if (e.rally !== undefined) return `Another ${lower(ENEMY_TYPES[e.enemy].name)} comes at its call`;
      if (e.relic) return `Another ${lower(ENEMY_TYPES[e.enemy].name)} joins the fight`; // (a Hollow Coin's, whose catch is told after it)
      // What the Wake sends after a site (systems/bands.js bandSpawns): once for the lot. A scene's own beast is told by the scene.
      return e.unseen && !e.pair ? 'Something stirs, out beyond your sight' : '';
    // A held site was used: the fight with its guard (systems/pois.js).
    case 'guardChallenged': return `You go for ${the(e.enemy)} that holds this place`;
    // A wary beast (systems/enemies.js shiesFrom): it has seen you and will not start the fight.
    case 'enemyShied': return e.pack > 1 ? `A pack of ${e.pack} sees you and keeps its distance` : `${The(e.enemy)} sees you and keeps its distance`;
    case 'enemyChallenged': return `You go for ${the(e.enemy)}`;
    case 'enemyEngaged':
      return e.charge ? `${The(e.enemy)} charges you` : `${The(e.enemy)} attacks`;
    case 'enemyDisengaged':
      if (e.pack > 1) return e.reason === 'sanctuary' ? 'The pack will not follow you into the sanctuary' : e.reason === 'territory' ? 'The pack turns back to its ground' : 'The pack gives up the chase';
      switch (e.reason) {
        case 'sanctuary': return `${The(e.enemy)} will not follow you into the sanctuary`;
        case 'territory': return `${The(e.enemy)} turns back to its ground`;
        default: return `${The(e.enemy)} gives up the chase`;
      }
    default:
      return String(e.type);
  }
}

/** The button that starts a fight with an enemy beside you (systems/enemies.js attackOptions). `spoils`: what the fight pays (spoilsText), if known. */
export function attackButton(o, directionNames, spoils = '') {
  const foe = lower(rankedName(o.enemy.type, o.enemy.elite));
  const where = directionNames[o.direction];
  return { text: `Attack ${foe}`, where, label: `Attack the ${foe} to the ${where}${spoils ? ` (${spoils})` : ''}` };
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * The place card (ui/hud.js showActions) of an enemy you have selected or stand beside, kept small over the
 * map: its name, its health and how the fight reads (its `threat` colours the card), and tags (their words on
 * a hover, a tap or focus): its rank, sealed ground, and "Info" (what it is doing, how it fights, what it pays).
 * `info`: `{ intent, threat, spoils, pouch, sealed }` (main.js foeInfo); `where`: "to the north", "3 steps away".
 * @returns {{ kicker: string, title: string, lines: { kind: string, text: string, about?: string }[], threat: string | null }}
 */
export function enemyCard(enemy, info, where) {
  const def = ENEMY_TYPES[enemy.type];
  const { intent = null, threat = null, spoils = null, pouch = null, sealed = false } = info ?? {};
  // Kept small, over the map: the one line, and the rest behind its tags.
  const lines = [{ kind: 'guard', text: [`${enemy.health}/${enemy.maxHealth ?? def.health}`, threat ? THREAT_TEXT[threat] : null].filter(Boolean).join(' · ') }];
  const rank = rankOf(enemy.elite);
  if (rank) lines.push({ kind: 'terms', text: rank.id === 'champion' ? 'Champion' : 'Elite', about: describeRank(enemy.elite) });
  if (sealed) lines.push({ kind: 'terms', text: 'Sealed', about: SEALED_NOTE });
  const carried = pouchSaid(threat, pouch);
  const about = [intent ? `${cap(INTENT_TEXT[intent])}.` : null, def.behaviour, carried ? `${cap(carried)}.` : null, spoils ? `${SPOILS_TEXT[spoils]}.` : null];
  lines.push({ kind: 'info', text: 'Info', about: about.filter(Boolean).join(' ') });
  return { kicker: `${def.name} · ${where}`, title: rankedName(enemy.type, enemy.elite), lines, threat };
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** The button that walks up to an enemy farther off and sets on it there: "Move to and attack · 3 steps · no Wake". */
export function huntButton(o) {
  const foe = lower(rankedName(o.enemy.type, o.enemy.elite));
  // (A site's guard with its site in reach: no walk, its fight at once.)
  if (!o.steps) return { text: 'Fight', short: 'Fight', where: '', label: `Fight the ${foe}`, icon: 'shortSword', iconOnly: true };
  const where = `${plural(o.steps, 'step', 'steps')}${o.wake ? ` · ${o.wake}` : ''}`;
  // (A sword alone on its card, ui/hud.js iconOnly: its words are its label.)
  const verb = o.enemy.site ? 'fight' : 'attack'; // (a site's guard is fought from its site)
  return { text: `Move to and ${verb}`, short: `Move to and ${verb}`, where, label: `Move to the ${foe} (${where}) and ${verb} it`, icon: 'shortSword', iconOnly: true };
}

/**
 * What a second tap on an enemy does, after its readout (ui/moveIntent.js enemyTap): beside you, set on it;
 * farther off, walk up to it (`steps`, `wake`: the route's length and Wake readout) and set on it there.
 * A site's guard (a hunt's lord, a keeper…) is walked into reach of its site, and its fight started there.
 */
export function describeHuntHint(enemy, { adjacent = false, steps = 0, wake = '' } = {}) {
  // (A site's guard is fought from its site: `adjacent` is its site in reach.)
  const verb = enemy.site ? 'fight' : 'attack';
  if (adjacent) return ` · tap it again or the sword to ${verb}`;
  if (!steps) return '';
  return ` · ${steps} ${steps === 1 ? 'step' : 'steps'} to reach it${wake ? ` · ${wake}` : ''} · tap it again or the sword to walk up and ${verb}`;
}

/** An enemy walked up to, as a stopped walk's readout names it ("tap the wolf again to continue"). */
export const huntLabel = (enemy) => the(enemy.type);

/** A step refused because an enemy stands there. */
export const describeOccupied = (label, enemy) => `${label} · ${the(enemy.type)} is in the way`;

/** Travel stopped because an enemy stepped onto the route. */
export const describeRouteBlockedBy = (at, enemy, done) =>
  `Route blocked by ${the(enemy.type)} at ${coordText(at)} · stopped after ${done} ${done === 1 ? 'step' : 'steps'}`;
