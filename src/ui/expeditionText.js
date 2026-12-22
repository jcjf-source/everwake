/**
 * Text for expeditions and the sanctuary (Task 12): the return button and
 * its refusals, expedition events, the expedition report, and the upgrade
 * list. Pure; unit tested, and mirrored by the browser check
 * (tools/browser/check-world.mjs).
 */
import { HOLD } from '../data/expeditionTuning.js';
import { HEARTS } from '../data/anomalies.js';
import { ENEMY_TYPES, ENEMY_TYPE_IDS } from '../data/enemies.js';
import { SLOTS } from '../data/items.js';
import { UPGRADES, gatherMend } from '../data/upgrades.js';
import { TROPHIES } from '../data/trophies.js';
import { WILDSONGS } from '../data/wildsongs.js';
import { bandAt } from '../systems/wake.js';
import { TIERS } from '../data/expeditionTuning.js';
import { describeBundle, itemNoun } from './itemText.js';
import { BATTLE_CARDS, CHARGED_CARD_IDS } from '../data/battleCards.js';
import { cardPlural, describeBlueprintList } from './craftText.js';
import { rankOf } from '../data/elites.js';
import { eliteName } from './battleText.js';
import { battleCardDef } from '../data/battleCards.js';
import { glyphDef } from '../data/glyphs.js';
import { leadDef } from '../data/leads.js';
import { relicDef } from '../data/relics.js';
import { BACKGROUND_BY_ID } from '../data/wanderer.js';
import { ledgerOf } from '../systems/ledger.js';
import { LEDGER_STEPS } from '../data/ledger.js';
import { QUESTS } from '../systems/quests.js';
import { theEnemy } from './enemyNames.js';

const lower = (s) => s[0].toLowerCase() + s.slice(1);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const ENEMY_PLURALS = Object.freeze({ wolf: 'wolves' });
const enemyNoun = (type, n) => {
  const name = lower(ENEMY_TYPES[type]?.name ?? type);
  return n === 1 ? name : ENEMY_PLURALS[type] ?? `${name}s`;
};

/** The context row's Return button (contextActions.js). */
export function returnButton(option = {}) {
  const bonus = homeYieldText(option);
  return {
    text: 'Return',
    where: option.carry ? `+${plural(option.carry, 'technique', 'techniques')} next trip` : 'end expedition',
    label: 'Return: end the expedition and rest at the sanctuary. Your pack is kept.'
      + (option.carry ? ` Take up to ${plural(option.carry, 'unmastered technique', 'unmastered techniques')} on the next expedition.` : '')
      + (bonus ? ` Your buildings give ${bonus}.` : ''),
    ...(bonus ? { homeYield: option.homeYield } : {}),
  };
}

/** The context row's button for making insight safe at an attuned waystone (`o`: systems/waystones.js secureOptions). */
export const secureButton = (o) => ({
  text: 'Secure insight',
  where: `+${o.insight} safe`,
  label: `Secure insight at ${o.name}: the ${o.insight} insight you have earned since is safe from a fall. A turn, no Wake`,
});

/** Why securing insight was refused (no turn passes). */
export function describeSecureRefused(reason) {
  switch (reason) {
    case 'nothing': return 'Secure insight · nothing new to make safe';
    case 'notAttuned': return 'Secure insight · attune the stone first';
    case 'tooFar': return 'Secure insight · step next to the stone first';
    case 'notActive': return 'Secure insight · set out first';
    default: return 'Secure insight · no waystone there';
  }
}

/**
 * The status panel's insight line while out (ui/hud.js showInsight): what
 * the expedition has earned, what a find is worth now (the Wake boost), and
 * how much of it a fall would leave with your remains. `{ text, title,
 * boosted, atRisk }`, or null before anything is earned in the Quiet.
 * @param {{ earned: number, secured: number, atRisk: number }} now systems/waystones.js insightNow
 * @param {number} boost percent on top for the Wake band the land is in (INSIGHT_RULES.boostByBand)
 * @param {string} band the band's name
 */
export function insightLine(now, boost, band) {
  if (!now || (now.earned <= 0 && !(boost > 0))) return null;
  const worth = boost > 0 ? `finds +${boost}%` : '';
  const fate = now.earned <= 0 ? '' : now.atRisk <= 0 ? 'all safe' : now.secured > 0 ? `${now.secured} safe` : 'none safe';
  const text = [`Insight ${now.earned}`, fate, worth].filter(Boolean).join(' · ');
  const title = [
    `This expedition has earned ${now.earned} insight.`,
    boost > 0 ? `While the land is ${band}, each find is worth ${boost}% more.` : 'Finds are worth more the more awake the land is.',
    now.atRisk > 0
      ? `${now.atRisk} of it is not safe: a fall leaves it with your remains. Touch an attuned waystone to make it safe, or carry it home.`
      : now.earned > 0 ? 'All of it is safe from a fall.' : '',
  ].filter(Boolean).join(' ');
  return { text, title, boosted: boost > 0, atRisk: now.atRisk > 0 };
}

/** Why returning was refused (no turn passes). */
export function describeReturnRefused(reason) {
  switch (reason) {
    case 'notAtSanctuary': return 'You can only end an expedition on sanctuary ground';
    case 'notStarted': return 'The expedition has not begun yet: set off first';
    case 'noExpedition': return 'No expedition under way: set out from the sanctuary';
    default: return `Cannot return (${reason})`;
  }
}

/** "2 wolves, 1 boar" (or "" for none). */
export function describeDefeated(defeated) {
  return ENEMY_TYPE_IDS.filter((t) => defeated[t] > 0).map((t) => `${defeated[t]} ${enemyNoun(t, defeated[t])}`).join(', ');
}

/** What a pack held: "short sword (worn), padded jerkin (worn), 3 stone" (or "" if nothing). */
export function describePack(pack) {
  const worn = SLOTS.filter((s) => pack.equipped[s]).map((s) => `${itemNoun(pack.equipped[s])} (worn)`);
  const carried = describeBundle(pack.items);
  return [...worn, ...(carried ? [carried] : [])].join(', ');
}

/** One expedition event as a short sentence, or null if it is not one. */
export function describeExpeditionEvent(e) {
  switch (e.type) {
    case 'returned': return e.via === 'waystone'
      ? `The waystone carries you home · expedition ${e.number} ends`
      : `You return to the sanctuary · expedition ${e.number} ends`;
    // A new wanderer's first quests (systems/quests.js).
    case 'questDone': return `Quest done: ${QUESTS[e.quest]?.title ?? e.quest} · +${e.insight} insight, kept`;
    // W09: waystones.
    case 'attuned': return `${e.name} hums under your hand and is attuned · later expeditions can set out from it`;
    // What this turn's finds earned, and how much of it the Wake added (core/game.js).
    case 'insightEarned': return `+${e.insight} insight${e.wake > 0 ? ` (${e.wake} for the Wake)` : ''}`;
    case 'insightSecured': return `The stone keeps what you have learned: ${e.insight} insight is safe from a fall${e.secured > e.insight ? ` (${e.secured} in all)` : ''}`;
    case 'holdStarted': return e.waves
      ? `The stone wakes under your hand · hold it for ${e.turns} turns against ${e.waves} ${e.waves === 1 ? 'wave' : 'waves'}`
      : 'The stone wakes under your hand, and nothing comes';
    case 'waystoneOpened': return 'The stone opens';
    case 'setOut': {
      // A previous log entry may name a single card instead of listing them.
      const cards = Array.isArray(e.carry) ? e.carry : e.carry ? [e.carry] : [];
      const bonus = cards.length ? ` · ${cards.map(cardName).join(' and ')} ${cards.length === 1 ? 'joins' : 'join'} your deck for this trip` : '';
      return `Expedition ${e.number} sets out from ${e.from ? (e.fromName ?? 'a waystone') : 'the sanctuary'}${bonus}${e.wake ? ` · Wake ${e.wake}` : ''} · health ${e.maxHealth} · sight ${e.sight}`;
    }
    // W10: the Hound.
    case 'houndCame': return `${e.heart ? 'The Heart you carry' : 'The Wake'} has called something. A Hound is hunting you, ${e.distance} hexes off, and it will not stop`;
    case 'houndSlain': return `The Hound is dead${e.wake !== undefined ? ` · the land quiets to Wake ${e.wake}` : ''}`;
    case 'tierEntered': return `You enter the ${e.name}`;
    default: return null;
  }
}


/** The report dialog's title. */
export const reportTitle = (r) => (r.outcome === 'defeated' ? `Expedition ${r.number} · fallen` : `Expedition ${r.number} · returned`);

/** How long an expedition lasted, in turns. */
const span = (r) => plural(r.turns, 'turn', 'turns');

/** What brought the player down: "the wolf", "the Wake", or null. */
const causeName = (cause) => {
  if (!cause) return null;
  if (cause === 'wake') return 'the Wake';
  if (cause === 'wakestorm') return 'the Wakestorm';
  if (cause === 'heartfall') return 'the waking ground';
  if (cause === 'mirefog') return 'the Mirefog';
  return theEnemy(cause);
};

/** What became of a report's insight, as sentences to follow its opening line ('' when there is nothing to say). */
function insightFate(i) {
  const out = [];
  const safe = i?.secured > 0 ? ` The ${i.secured} a waystone kept safe is banked.` : '';
  if (i?.left > 0) out.push(`${i.secured > 0 ? 'The rest of your' : 'Your'} insight lies with your remains (${i.left}); reach them and it comes home.${safe}`);
  if (i?.lost > 0) out.push(`${i.secured > 0 ? 'The rest of your' : 'Your'} insight (${i.lost}) is lost with your pack.${safe}`);
  if (i?.recovered > 0) out.push(`Your old remains gave back ${i.recovered} insight.`);
  return out.map((t) => ` ${t}`).join('');
}

/** What became of the Heart an expedition carried (Heartfall: `report.heart`), as a sentence to follow ('' for none). */
function heartFate(h) {
  if (!h) return '';
  const name = `${HEARTS[h.kind]?.name ?? 'Heart'}${h.rank >= 2 ? ' II' : ''}`;
  if (h.left) return ` The ${name} lies with your remains; reach them and it is in your hand again.`;
  if (h.lost) return ` The ${name} is lost.`;
  if (h.gained) return ` The ${name} is yours for good${h.set ? ', and set in the socket' : ': set it at the armoury'}.`;
  return ` You own a ${HEARTS[h.kind]?.name ?? 'Heart'} as good already: +${h.insight} insight.`;
}

/** The report's opening line: how it ended, and what that cost. */
export function reportSummary(r) {
  const turns = span(r);
  if (r.outcome === 'defeated') {
    const c = causeName(r.cause);
    const by = c ? `${c[0].toUpperCase()}${c.slice(1)} brought you down` : 'You were brought down';
    return `${by} after ${turns}. Your proofs and mastery are safe. You lose your pouch. Recovering gear restores the cards it supplies, without the techniques from this trip.${insightFate(r.insight)}${heartFate(r.heart)} Your map, journal and leads remain.`;
  }
  return `You came back to the sanctuary after ${turns}. You keep your pack, refill your pouch and bank your insight.${insightFate(r.insight)}${heartFate(r.heart)}`;
}

/** "2 won, 1 fled" (battles, G08), or "none". */
export function describeBattles(won, fled) {
  if (won + fled === 0) return 'none';
  return [won ? `${won} won` : '', fled ? `${fled} fled` : ''].filter(Boolean).join(', ');
}

/** Charges played per charged card (G14): "Fire Flask ×1, Whirlwind ×3" in card order, or "". */
export function describeChargesUsed(used) {
  return CHARGED_CARD_IDS.filter((id) => used?.[id] > 0).map((id) => `${BATTLE_CARDS[id].name} ×${used[id]}`).join(', ');
}

/** "Fire Flask, 2 Smoke Bombs" (charged cards counted by id, in card order), or "". */
export function describeCardCounts(counts) {
  return CHARGED_CARD_IDS.filter((id) => counts?.[id] > 0)
    .map((id) => (counts[id] === 1 ? BATTLE_CARDS[id].name : `${counts[id]} ${cardPlural(id)}`)).join(', ');
}

/** The report's Cards row (G12): "Fire Flask, Smoke Bomb · left behind: Whirlwind", or "none". */
export function describeCardsRow(found, left) {
  const f = describeCardCounts(found);
  const l = describeCardCounts(left);
  if (!f && !l) return 'none';
  return [f || 'none kept', ...(l ? [`left behind: ${l}`] : [])].join(' · ');
}

/**
 * What of the run deck went with the expedition: "3 techniques, 2 hones" (what was not mastered, and what
 * was not honed for good), or "nothing" (also for a report from before this was kept).
 */
export function describeDeckLeft(left) {
  const t = left?.techniques ?? 0;
  const h = left?.honed ?? 0;
  return [t ? plural(t, 'technique', 'techniques') : '', h ? plural(h, 'hone', 'hones') : ''].filter(Boolean).join(', ') || 'nothing';
}

/** Extra materials and insight from qualifying safe returns. */
export function homeYieldText(r) {
  return ['herbs', 'stone', 'wood', 'insight'].filter((id) => r?.homeYield?.[id] > 0)
    .map((id) => `+${r.homeYield[id]} ${id}`).join(' · ');
}

export function returnBonusText(yields, carry) {
  return [carry ? `take ${plural(carry, 'technique', 'techniques')} next trip` : '', homeYieldText({ homeYield: yields })].filter(Boolean).join(' · ');
}

/** The report's rows: `[{ key, label, value }]`. */
export function reportRows(r) {
  const pack = describePack(r.pack) || 'nothing';
  return [
    { key: 'distance', label: 'Distance', value: `${plural(r.steps, 'step', 'steps')} · farthest ${plural(r.farthest, 'hex', 'hexes')} from the sanctuary` },
    { key: 'time', label: 'Time', value: plural(r.turns, 'turn', 'turns') },
    { key: 'wake', label: 'Peak Wake', value: `${r.peakWake ?? 0} · ${bandAt(r.peakWake ?? 0).name}` },
    { key: 'mapped', label: 'Hexes mapped', value: String(r.mapped) },
    { key: 'places', label: 'Places', value: `${r.places} discovered · ${r.explored} explored` },
    { key: 'gathered', label: 'Gathered', value: describeBundle(r.gathered) || 'nothing' },
    ...(homeYieldText(r) ? [{ key: 'homeYield', label: 'Sanctuary buildings', value: homeYieldText(r) }] : []),
    { key: 'found', label: 'Found', value: describeBundle(r.found) || 'nothing' },
    { key: 'enemies', label: 'Enemies defeated', value: describeDefeated(r.defeated) || 'none' },
    { key: 'battles', label: 'Battles', value: describeBattles(r.battlesWon ?? 0, r.battlesFled ?? 0) },
    { key: 'deepest', label: 'Deepest', value: `the ${TIERS[r.deepest ?? 0].name}` },
    ...(r.passNearest == null ? [] : [{ key: 'pass', label: 'Towards the pass', value: `came within ${plural(r.passNearest, 'hex', 'hexes')} of it` }]),
    { key: 'crafted', label: 'Crafted before setting out', value: describeCardCounts(r.crafted) || 'none' },
    { key: 'cards', label: 'Cards found', value: describeCardsRow(r.cardsFound, r.cardsLeft) },
    { key: 'blueprints', label: 'Blueprints learned', value: describeBlueprintList(r.blueprints ?? []) || 'none' },
    { key: 'used', label: 'Charged cards used', value: describeChargesUsed(r.cardsUsed) || 'none' },
    { key: 'ended', label: 'Ended', value: r.outcome === 'defeated' ? `fell to ${causeName(r.cause) ?? 'the wilds'}` : 'returned safely' },
    { key: 'pack', label: r.outcome === 'defeated' ? 'Left where you fell' : 'Kept', value: pack },
    { key: 'deck', label: 'Expedition copies and hones', value: describeDeckLeft(r.deckLeft) },
  ];
}

/** The line over the report's picture: where you are, and how you came to be there. */
export const reportKicker = (r) => (r.outcome === 'defeated' ? 'You wake at the sanctuary' : 'Back at the sanctuary');

/** The insight report `r` banked: all it earned on a return, what a waystone had made safe on a defeat, plus any taken back from remains. */
const banked = (r) => r.insight?.banked ?? 0;

/** The insight tile's small print: what a defeat left or lost, what came back from remains, and what the Wake added. */
function insightNote(i) {
  return [
    i?.left > 0 ? `${i.left} with your remains` : '',
    i?.lost > 0 ? `${i.lost} lost` : '',
    i?.recovered > 0 ? `${i.recovered} from your remains` : '',
    // The Wake boost: what staying out while the land was awake added (part of what was earned).
    i?.wake > 0 ? `${i.wake} for the Wake` : '',
  ].filter(Boolean).join(' · ');
}

/**
 * The report's headline numbers, as tiles (ui/sanctuaryPanel.js draws each
 * with its icon): `[{ key, icon, value, label, note, count?, band? }]`.
 * `value` is what is shown large; `count`, when the value is a plain
 * number, lets the panel count up to it; `note` a line of small print, or
 * ''. `band`: the Wake band's id, for the Wake tile's colour. The insight
 * earned comes last and is the one the screen dwells on. Reach the pass:
 * on a map with a pass, how near this expedition came to it, with the
 * nearest any expedition before it (`earlier`) came when that was nearer.
 */
export function reportTiles(r, earlier = []) {
  const peak = r.peakWake ?? 0;
  const won = r.battlesWon ?? 0;
  const fled = r.battlesFled ?? 0;
  const n = (key, icon, count, label, note = '') => ({ key, icon, value: String(count), count, label, note });
  return [
    n('farthest', 'road', r.farthest, r.farthest === 1 ? 'hex from home' : 'hexes from home', plural(r.steps, 'step', 'steps')),
    ...(r.passNearest == null ? [] : [passTile(r, earlier)]),
    n('turns', 'hourglass', r.turns, r.turns === 1 ? 'turn' : 'turns'),
    { key: 'wake', icon: 'wake', value: bandAt(peak).name, label: 'the Wake at its peak', note: '', band: bandAt(peak).id },
    n('places', 'place', r.explored, r.explored === 1 ? 'place explored' : 'places explored', `${r.places} discovered`),
    n('mapped', 'map', r.mapped, r.mapped === 1 ? 'hex mapped' : 'hexes mapped'),
    n('battles', 'swords', won, won === 1 ? 'fight won' : 'fights won', fled ? `${fled} fled` : ''),
    { key: 'deepest', icon: 'depth', value: TIERS[r.deepest ?? 0].name, label: 'the deepest you went', note: '' },
    n('insight', 'insight', banked(r), 'insight banked', insightNote(r.insight)),
  ];
}

/** The nearest any of `reports` came to the pass, or null (no pass, or no reports). */
export function passBest(reports) {
  const all = reports.map((r) => r.passNearest).filter((d) => d != null);
  return all.length ? Math.min(...all) : null;
}

/** The pass tile: how near this expedition came to the pass, and the best before it when that was nearer. */
function passTile(r, earlier) {
  const d = r.passNearest;
  const best = passBest(earlier);
  return {
    key: 'pass', icon: 'pass', value: String(d), count: d, label: d === 1 ? 'hex from the pass' : 'hexes from the pass',
    note: best !== null && best < d ? `nearest yet: ${best}` : '',
  };
}

/** Each tile with a number that can be bettered, and that number in a report. */
const BEST_OF = Object.freeze({
  farthest: (r) => r.farthest ?? 0,
  places: (r) => r.explored ?? 0,
  mapped: (r) => r.mapped ?? 0,
  battles: (r) => r.battlesWon ?? 0,
  insight: (r) => banked(r),
});

/**
 * The tiles of report `r` that beat every expedition before it (`earlier`, oldest first): a set of tile keys.
 * None on the first expedition, nor for a number that is 0.
 */
export function reportBests(r, earlier = []) {
  const out = new Set();
  if (!earlier.length) return out;
  for (const [key, of] of Object.entries(BEST_OF)) {
    const v = of(r);
    if (v > 0 && earlier.every((e) => v > of(e))) out.add(key);
  }
  // The pass tile is bettered by coming nearer.
  const best = passBest(earlier);
  if (r.passNearest != null && best !== null && r.passNearest < best) out.add('pass');
  return out;
}

/** What a felled foe was, in a word: the rank it fought at. */
function foeRank(f) {
  if (f.guardian) return 'the guardian of the pass';
  if (f.lord) return 'the lord of a country';
  if (f.keeper) return 'a keeper of the stair’s seals';
  const rank = rankOf(f.affixes);
  if (rank) return rank.id === 'champion' ? 'a champion' : 'an elite';
  return f.guard ? 'a site’s guard' : '';
}

/**
 * The run's highlights, shown over the report's tiles: its heaviest blow (and the card that struck it) and the
 * toughest foe it felled. `[{ key, label, value, note, best }]`; `best`: no expedition before struck harder.
 * Empty when the run fought no one.
 */
export function reportHighlights(r, earlier = []) {
  const out = [];
  if (r.bestHit?.damage > 0) {
    const d = r.bestHit.damage;
    const card = r.bestHit.card ? BATTLE_CARDS[r.bestHit.card]?.name : null;
    out.push({
      key: 'hit', label: 'Heaviest blow', value: String(d), note: card ? `with ${card}` : r.bestHit.verb ? `with a ${r.bestHit.verb}` : 'with a plain strike',
      best: earlier.length > 0 && earlier.every((e) => d > (e.bestHit?.damage ?? 0)),
    });
  }
  if (r.felled) {
    out.push({ key: 'felled', label: 'Toughest foe felled', value: eliteName(r.felled.enemy, r.felled.affixes), note: foeRank(r.felled), best: false });
  }
  return out;
}

/** The rows of the report that the tiles already tell. */
const TILE_ROWS = Object.freeze(['distance', 'time', 'wake', 'mapped', 'places', 'battles', 'deepest', 'pass']);
/** The rows whose value is a list of things, shown as chips. */
const LIST_ROWS = Object.freeze(['gathered', 'found', 'enemies', 'crafted', 'cards', 'blueprints', 'used', 'pack', 'deck']);

/**
 * The rest of the report, under the tiles: the rows the tiles do not tell,
 * and only those with something to say (how it ended and what was kept or
 * lost are always there). `[{ key, label, value, items }]`: `items` is the
 * value split into its things for a row that lists them ("3 stone", "1
 * herbs"), else null.
 */
export function reportDetails(r) {
  return reportRows(r)
    .filter((row) => !TILE_ROWS.includes(row.key))
    .filter((row) => row.key === 'ended' || row.key === 'pack' || !['none', 'nothing'].includes(row.value))
    .map((row) => ({ ...row, items: LIST_ROWS.includes(row.key) && !['none', 'nothing'].includes(row.value) ? row.value.split(/, | · /) : null }));
}

/**
 * "+37 insight · places 10, explored 9, lore 8, studied 6, depth 5, the
 * Wake 4": W13, lore, studied and depth only when they earned something,
 * and the Wake boost likewise. The figure is what was banked; after a
 * defeat, "+10 insight (10 safe of 37 earned, 27 with your remains) ·
 * places …", and insight taken back from remains is named too.
 */
export function describeInsight(i, desk = 0) {
  const extra = [['lore', i.lore], ['studied', i.studied], ['depth', i.depth], ['proven techniques', i.proofInsight], ['the Wake', i.wake]].filter(([, n]) => n > 0).map(([k, n]) => `, ${k} ${n}`).join('');
  const fell = i.left > 0 || i.lost > 0;
  const notes = [
    desk > 0 ? `${desk} from the scribe’s desk` : '',
    fell ? `${i.secured > 0 ? `${i.secured} safe` : 'none safe'} of ${i.total} earned, ${i.left > 0 ? `${i.left} with your remains` : `${i.lost} lost`}` : '',
    i.recovered > 0 ? `${i.recovered} taken back from your remains` : '',
  ].filter(Boolean).join('; ');
  return `+${i.banked ?? i.total} insight${notes ? ` (${notes})` : ''} · places ${i.places}, explored ${i.explored}${extra}`;
}

/** "Insight 52" (the sanctuary's balance line). */
export const describeBalance = (insight) => `Insight ${insight}`;

/** An upgrade's effect at `amount`: "+4 maximum health", "see land and sites 2 hexes farther", … */
export function effectText(id, amount) {
  switch (UPGRADES[id].effect) {
    case 'maxHealth': return `+${amount} maximum health`;
    case 'sight': return `see land and sites ${plural(amount, 'hex', 'hexes')} farther`;
    case 'stealth': return `enemies notice you ${plural(amount, 'hex', 'hexes')} closer`;
    case 'gather': return `+${amount} per gather, Gather raises no Wake${gatherMend(amount) ? ` and heals ${gatherMend(amount)} health` : ''}`;
    case 'pouch': return `+${plural(amount, 'card', 'cards')} in the pouch`;
    case 'pace': return `${amount}% less Wake from every step`;
    default: return `+${amount}`;
  }
}

/** Each upgrade's effect as a short noun, for its headline. */
const HEADLINE = Object.freeze({
  maxHealth: (n) => `+${n} max health`,
  sight: (n) => `+${n} sight`,
  stealth: (n) => `−${n} enemy notice range`,
  gather: (n) => (gatherMend(n) ? `+${n} per gather, heals ${gatherMend(n)}` : `+${n} per gather, no Wake`),
  pouch: (n) => `+${plural(n, 'card', 'cards')} in the pouch`,
  pace: (n) => `${n}% less Wake from travel`,
});
/** The glyph an upgrade's headline wears (ui/glyphs.js). */
const UPGRADE_GLYPH = Object.freeze({ maxHealth: 'health', sight: 'wakeful', stealth: 'leave', gather: 'find', pouch: 'card', pace: 'settle' });

/**
 * An upgrade's headline: what it gives now and what the next level makes it,
 * "+4 → +8 max health" ("+4 max health" before the first level; the total once full).
 */
export function upgradeHeadline(u) {
  const say = HEADLINE[UPGRADES[u.id].effect] ?? ((n) => `+${n}`);
  if (u.next === null) return say(u.now);
  if (u.level === 0) return say(u.next);
  const current = say(u.now).split(' ')[0];
  return `${current} → ${say(u.next)}`;
}

/** One row of the upgrade list (progression.upgradeView): text for the row and its button. */
export function upgradeRow(u) {
  const level = `Level ${u.level}/${u.max}`;
  const now = u.level > 0 ? `Now ${effectText(u.id, u.now)}` : 'Not learned';
  const next = u.next === null ? 'fully learned' : `next: ${effectText(u.id, u.next)}`;
  let note = '';
  if (!u.check.ok) {
    if (u.check.reason === 'maxed') note = 'maximum';
    else if (u.check.reason === 'tooCostly') note = `need ${u.cost}`;
    else if (u.check.reason === 'onExpedition') note = 'at the sanctuary';
  }
  return {
    name: u.def.name,
    level,
    // What it does, first and big ("+4 → +8 max health"); its name and level under it, its flavour on hover.
    headline: upgradeHeadline(u),
    glyph: UPGRADE_GLYPH[UPGRADES[u.id].effect] ?? 'insight',
    short: `${u.def.name} · ${u.level} of ${u.max}`,
    about: u.def.about,
    detail: `${now} · ${next}`,
    button: u.cost === null ? 'Learned' : `Learn · ${u.cost}`,
    label: u.cost === null
      ? `${u.def.name}: fully learned (${effectText(u.id, u.now)})`
      : `Learn ${u.def.name} level ${u.level + 1} for ${u.cost} insight: ${effectText(u.id, u.next)}`,
    note,
  };
}

/** Outcome of buying an upgrade (progression.buyUpgrade's event). */
export const describeUpgraded = (e) =>
  `${UPGRADES[e.id].name} level ${e.level}: ${effectText(e.id, e.level * UPGRADES[e.id].perLevel)}, from your next expedition · ${e.insight} insight left`;

/** Why an upgrade could not be bought. */
export function describeBuyRefused(reason, cost = null) {
  switch (reason) {
    case 'tooCostly': return `Not enough insight${cost !== null ? `: it costs ${cost}` : ''}`;
    case 'maxed': return 'Already fully learned';
    case 'onExpedition': return 'Upgrades are learned at the sanctuary between expeditions';
    default: return `Cannot learn that (${reason})`;
  }
}

/** The Set out button's text. */
export const setOutText = (number, from = null) => `Set out · expedition ${number}${from ? ` · from ${from}` : ''}`;

/**
 * W09: a row of the "Set out from" list: the sanctuary (`s` null) or an
 * attuned waystone `{ name, tier, distance }`.
 */
export function startRow(s) {
  if (!s) return { name: 'The sanctuary', detail: 'Wake starts at 0', label: 'Set out from the sanctuary' };
  return { name: s.name, detail: `${s.tier} · ${s.distance} hexes out · Wake starts at ${HOLD.setOutWake}`, label: `Set out from ${s.name}` };
}

// ---------------------------------------------------------------- what lasts

const cardName = (id) => battleCardDef(id)?.name ?? id;
const ringName = { outer: 'the outer ring', middle: 'the middle ring', inner: 'the inner ring' };

/** One thing an expedition kept for good (systems/expedition.js keptOf), as a chip on the report. */
export function describeKept(k) {
  switch (k.kind) {
    case 'technique': return `${cardName(k.id)} unlocked for future rewards`;
    case 'mastered': return `Mastered ${cardName(k.id)}`;
    case 'proven': return `Proved ${cardName(k.id)}: master it at the Insight stone`;
    case 'ranked': return `${cardName(k.id)} to rank ${k.rank === 3 ? 'III' : 'II'}`;
    case 'waystone': return `${k.name} attuned`;
    case 'mark': { const g = glyphDef(k.id); return g ? `The mark ${g.mark}, “${g.word}”` : 'A warden’s mark'; }
    case 'inscription': return `Copied the marks of ${ringName[k.id] ?? 'a ring'}`;
    case 'lead': return `A lead: ${(leadDef(k.id)?.name ?? 'a place').toLowerCase()}`;
    case 'lore': return `Lore: ${k.name}`;
    case 'relic': return `The ${relicDef(k.id)?.name ?? k.id}’s catch, known`;
    case 'anomaly': return `${k.name}, studied`;
    case 'heart': return `The ${k.name}${k.rank >= 2 ? ' II' : ''}, a Heart`;
    case 'blueprint': return `How to make ${battleCardDef(k.id)?.plural ?? cardName(k.id)}`;
    case 'tier': return `First into the ${k.name}`;
    case 'country': return `First into ${k.name.replace(/^The /, 'the ')}`;
    case 'wildsong': return `Wildsong · ${WILDSONGS[k.id]?.song ?? k.id}${k.rank === 2 ? ' II' : ''}`;
    case 'trophy': return `${TROPHIES[k.id]?.name ?? k.id}: ${TROPHIES[k.id]?.about ?? ''}`;
    case 'pass': return `${k.name} opened`;
    case 'quest': return `Quest done: ${QUESTS[k.id]?.title ?? k.id} · +${k.insight} insight`;
    default: return String(k.kind);
  }
}

/** The report's "kept for good" chips, in the order they were kept (none for an old report). */
export const keptChips = (r) => (r?.kept ?? []).map(describeKept);

/** What a Company's Ledger step opens, in words. */
export function describeUnlock(unlock) {
  if (unlock.background) return `${BACKGROUND_BY_ID[unlock.background]?.name ?? unlock.background} can be chosen as a background`;
  if (unlock.blueprint) return `${battleCardDef(unlock.blueprint)?.name ?? unlock.blueprint} can be crafted`;
  if (unlock.relics) return `${unlock.relics.map((id) => relicDef(id)?.name ?? id).join(' and ')} can be found`;
  if (unlock.stores) return `Every expedition sets out with ${unlock.say ?? describeBundle(unlock.stores)}`;
  return '';
}

/**
 * The Company's Ledger as the report shows it, after report `r`:
 * `{ total, gained, share, next, nextText, passed: [{ name, text }] }`.
 * `share` is how far the bar is from the last step passed to the next
 * (1 once every step is passed); `passed` the steps this expedition passed.
 */
export function ledgerView(game, r) {
  const l = ledgerOf(game);
  const span = l.next ? l.next.at - l.from : 1;
  const share = l.next ? Math.max(0, Math.min(1, (l.total - l.from) / span)) : 1;
  const passed = (r?.ledger?.steps ?? []).map((e) => ({ name: e.name, text: describeUnlock(e.unlock) }));
  const nextText = l.next ? `Next: ${l.next.name}, ${l.next.at - l.total} more insight` : 'Every page of the ledger is filled';
  return { total: l.total, gained: r?.insight?.banked ?? 0, share, next: l.next, nextText, passed };
}

/** Why a background can't be chosen yet: the Company's Ledger step that opens it. */
export function backgroundLockText(id) {
  const step = LEDGER_STEPS.find((s) => s.unlock.background === id);
  return step ? `Opens in the Company’s Ledger at ${step.at} insight: “${step.name}”` : 'Not yet open';
}
