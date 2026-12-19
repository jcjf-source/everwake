/**
 * The songbook is also a field guide. A voice heard through fog has a
 * name and a direction, never the name of an unvisited country.
 */
import { SONG_COUNTRIES, WILDSONGS, WONDERS } from '../data/wildsongs.js';
import { countryDef } from '../data/countries.js';
import { hexDistance, hexEquals, hexNeighbor } from '../world/hex.js';
import { countriesKnown } from '../systems/lords.js';
import { activeWonder, biteOf, chainLength, echoArrival, glassPanes, heard, hindNext, litCount, mateNext, peal, wonderAt } from '../systems/wonders.js';
import { answered, checkSong, songRanks, verseWorn, voices } from '../systems/wildsongs.js';
import { describeRules } from './itemText.js';
import { bearingOf, wayTo } from './bearings.js';

export const NOTES = ['Sun', 'Moon', 'Star'];
export const songTitle = (country, rank) => WILDSONGS[country].song + (rank === 2 ? ' II' : '');
export const wonderName = (game, h) => {
  const w = wonderAt(game, h);
  return w && heard(game, w) ? WILDSONGS[w.country].wonder : null;
};
export function wonderNote(game, h) {
  const w = wonderAt(game, h);
  if (!w || !heard(game, w)) return '';
  return answered(game, w.id) ? ' · Wakestorm shelter' : ' · Wildsong';
}

export function songEffect(country, rank) {
  const d = WILDSONGS[country];
  const i = rank - 1;
  switch (country) {
    case 'emberwood': return `Walk ${d.steps[i]} steps without stirring the Wake or taking harm from Breaking.`;
    case 'drownmoor': return `Slip past hunters for ${d.steps[i]} steps. Guards and the Hound still know you.`;
    case 'barrowdowns': return `Next fight, gain up to ${d.battle[i].startWard} opening Ward and return ${d.battle[i].thorns} damage on each hit.`;
    case 'ashlands': return `Next fight, gain 1 energy and play 1 more card each turn${i ? '. Draw 1 more too' : ''}.`;
    case 'palereach': return `Leave a print. Return to it once from up to ${d.distance[i]} hexes away without carrying a Heart.`;
    case 'gloamwood': return `Map the land within ${d.radius[i]} hexes and quiet the Wake${i ? ' more deeply' : ''}.`;
  }
}

/**
 * What a song does while `game`'s worn gear is as it is: a fight song with a
 * piece carrying another of its verses (data/items/landmade.js) says that
 * verse, and the piece's name.
 */
export function songEffectFor(game, country, rank) {
  const piece = verseWorn(game, country);
  if (!piece) return songEffect(country, rank);
  const said = describeRules(piece.verse.ranks[rank - 1]).map((x) => x.replace('start each fight with', 'start with'));
  return `Next fight, ${said.join(', ')}. Sung as ${piece.verse.name}, while you wear the ${piece.name.toLowerCase()}.`;
}

/** Use the verse carried into this fight, even if a second copy of the
 * song was learned after the first was sung. */
export function battleSongPills(game) {
  const s = game.expedition?.songs;
  const out = [];
  for (const [id, rank] of [['barrowdowns', s?.guard], ['ashlands', s?.star]]) {
    if (!rank) continue;
    const text = songTitle(id, rank);
    const note = songEffectFor(game, id, rank).replace('Next fight', 'This fight');
    out.push({ text, note: `${text} · ${note}`, good: true });
  }
  return out;
}

const NO_SONG = {
  atPrint: 'Standing on your print', outOfReach: 'Print out of reach', printBlocked: 'Print obstructed',
  carryingHeart: 'Carrying a Heart', alreadySung: 'In effect', noVoice: 'No voice left',
};
const remaining = (n) => `${n} step${n === 1 ? '' : 's'} left`;
function singing(game, country) {
  const s = game.expedition?.songs;
  if (country === 'emberwood' && s?.stride) return remaining(s.stride);
  if (country === 'drownmoor' && s?.veil) return remaining(s.veil);
  if (country === 'barrowdowns' && s?.guard) return 'Armed for the next fight';
  if (country === 'ashlands' && s?.star) return 'Armed for the next fight';
  if (country === 'palereach' && s?.print) return `${wayTo(game.player.position, s.print.at)} · reach ${s.print.range}`;
  return '';
}

export function songbook(game) {
  const ranks = songRanks(game);
  const { left, max } = voices(game, ranks);
  const here = game.player.position;
  const entries = SONG_COUNTRIES.map((country) => {
    const rank = ranks[country] ?? 0;
    const d = WILDSONGS[country];
    const tier = countryDef(country).tier === 'mid' ? 'Mid Wilds' : 'Deep Frontier';
    const sites = game.world.wonders.filter((w) => w.country === country && heard(game, w) && !answered(game, w.id));
    sites.sort((a, b) => hexDistance(a.at, here) - hexDistance(b.at, here));
    const next = sites[0];
    if (!rank && !next) return { tier, hidden: true };
    const land = countriesKnown(game).includes(country) || game.world.countryAt(here) === country ? countryDef(country).name : tier;
    const recall = country === 'palereach' && !!game.expedition?.songs?.print;
    const action = { type: 'sing', country, recall };
    const can = rank && checkSong(game, action);
    return {
      country, tier, land, rank, active: singing(game, country), name: songTitle(country, rank),
      effect: songEffectFor(game, country, rank || 1), quote: rank ? d.answer : d.sign,
      wonder: d.wonder, invitation: rank ? d.second : d.invitation, upgrade: rank === 1 ? songEffectFor(game, country, 2) : null,
      next, bearing: next ? wayTo(here, next.at) : null,
      sing: rank ? { action, label: can.ok ? (recall ? 'Return to print' : `Sing ${d.song}`) : NO_SONG[can.reason], disabled: !can.ok } : null,
    };
  });
  const promise = max < 2 ? 'Learn a Deep Frontier song for a second voice.' : max < 3 ? 'Find all six songs for a third voice.' : 'All six countries sing with you.';
  // A learned voice answers a distant one. Point the traveller towards a
  // different country without charting a place or naming its surprise.
  const unheard = worldVoices(game, ranks);
  return { entries, left, max, promise, unheard, learned: Object.keys(ranks).length };
}

function worldVoices(game, ranks) {
  const here = game.player.position;
  const grounds = game.world.wonders;
  const tiers = new Set(Object.keys(ranks).map((id) => countryDef(id).tier));
  const heardLands = new Set(grounds.filter((w) => heard(game, w)).map((w) => w.country));
  const far = grounds.filter((w) => tiers.has(countryDef(w.country).tier) && !ranks[w.country] && !heardLands.has(w.country));
  if (!far.length) return '';
  const near = far.reduce((a, b) => hexDistance(here, a.at) <= hexDistance(here, b.at) ? a : b);
  const tier = countryDef(near.country).tier === 'mid' ? 'Mid Wilds' : 'Deep Frontier';
  return `A different voice stirs to the ${bearingOf(here, near.at)}, in the ${tier}.`;
}

/** The status strip beside the map. No panel or private puzzle clock. */
export function wonderCard(game) {
  const here = game.player.position;
  const w = activeWonder(game) ?? game.world.wonders.find((p) => hexDistance(p.at, here) <= 1 && heard(game, p) && !answered(game, p.id));
  if (!w) return null;
  const { country, id, at } = w;
  const d = WILDSONGS[country];
  const s = game.expedition.wonder;
  const card = { country, id, title: d.wonder, active: !!s };
  if (!s) {
    const rank = songRanks(game)[country] ?? 0;
    const prize = rank === 2 ? (game.expedition.songs?.spent ? 'Shelter & refill' : 'Wakestorm shelter') : `Learn ${songTitle(country, rank + 1)}`;
    if (game.memory.isVisible(at) && game.enemies.at(at)) {
      return { ...card, progress: prize, blocked: true, hint: 'A creature blocks the centre. Drive it off to step in.' };
    }
    return { ...card, progress: prize, hint: rank ? d.second : d.invitation, approach: !hexEquals(at, here), at };
  }
  switch (country) {
    case 'emberwood': {
      const next = hexNeighbor(at, hindNext(w, s));
      if (s.second) {
        const hint = mateNext(w, s) !== hindNext(w, s)
          ? 'Meet both at once. Wait or step until the gold and silver tracks merge.'
          : hexEquals(here, next) ? 'Wait here. Both hinds are coming.' : 'They cross on the joined tracks. Meet them there.';
        return { ...card, progress: `${s.met} / ${WONDERS.catches} crossings`, hint };
      }
      const hint = hexEquals(here, next) ? 'Wait on the gold tracks to meet her.' : hexDistance(here, next) > 1
        ? 'She turns! Cut through the middle to catch her next stride.' : 'Step onto the gold tracks to meet her.';
      return { ...card, progress: `${s.met} / ${WONDERS.catches} meetings`, hint };
    }
    case 'drownmoor': {
      const bite = biteOf(s);
      if (s.second) {
        const n = WONDERS.pairedLinks;
        const hint = bite ? `The next pull costs ${bite} health. Toll to drive them back.`
          : `${s.teeth} pulls until the bite. More than ${WONDERS.slack} links apart and the higher bell slips.`;
        return {
          ...card, progress: `Left ${s.links}/${n} · Right ${s.right}/${n}`, hint,
          chain: { paired: true, leftUp: s.links === n, rightUp: s.right === n, bite, fatal: game.player.health <= bite, toll: s.teeth < 3 },
        };
      }
      const hint = bite ? 'The jaws close on the next pull. Toll to drive them back.' : `${s.teeth} pulls until the teeth close. Toll stirs the Wake.`;
      return { ...card, progress: `${s.links} / ${chainLength(w)} links`, hint, chain: { bite, fatal: game.player.health <= bite, toll: s.teeth < 3 } };
    }
    case 'barrowdowns': return {
      ...card, progress: 'Return the tune', hint: s.second ? 'Play it backwards, from the last note to the first.' : 'Ring the bells in order. A wrong note starts over.',
      tune: peal(w, s.second), rung: s.rung, reverse: !!s.second,
    };
    case 'ashlands': {
      const size = glassPanes(w).length;
      let hint = s.broken ? 'The spark went out. Walk back to the star to rekindle it.' : 'Step on each pane once. Return to the star to restart.';
      if (s.second) {
        hint = !s.crossed.length ? 'Reach the white spark to begin. Dark panes are safe to cross on the way.'
          : s.crossed.length === size ? 'The glass is alight. Step back to the star.'
          : 'Cross every remaining pane once. End at the star in the middle.';
      }
      return { ...card, progress: `${s.crossed.length} / ${size} panes`, hint };
    }
    case 'palereach': {
      const n = echoArrival(w, s)?.beats;
      if (s.second) return {
        ...card, progress: 'Echoes 3 and 6 beats behind',
        hint: n ? `First echo on a seal in ${n}. Reach the next seal then. Wait counts too.`
          : 'Stand on each of the three seals, three beats apart. A step or Wait takes one beat.',
      };
      return {
        ...card, progress: n ? `Echo on a seal in ${n} ${n === 1 ? 'beat' : 'beats'}` : `Echo ${WONDERS.lag} steps behind`,
        hint: n ? 'Be on the other seal when it arrives. A step or Wait takes one beat.'
          : 'Step onto one seal. Meet your echo on the other. Wait counts too.',
      };
    }
    case 'gloamwood': return {
      ...card, progress: `${litCount(s.caps)} / 6 alight`,
      hint: s.second ? 'Light all six. Each step on a cap flips every light except the one opposite.'
        : 'Light all six. Stepping on a cap flips its light and both neighbours.',
    };
  }
}

export function describeSongEvent(e) {
  switch (e.type) {
    case 'songHeard': return `${e.name} calls · open Songs to track it`;
    case 'wonderBegan': return e.second ? WILDSONGS[e.country].second : WILDSONGS[e.country].invitation;
    case 'wonderLeft': return 'The song fades. Come back to try again.';
    case 'hindTurned': return e.second ? 'They pass through one another. One more crossing.' : 'She wheels and bounds twice as far';
    case 'bellHauled': return [
      e.slipped ? 'The higher bell slips back into the water' : e.pulled === 3 ? 'Three links drawn' : 'Two links drawn',
      e.damage && `The teeth take ${e.damage} health`,
    ].filter(Boolean).join(' · ');
    case 'bellTolled': return 'The jaws recede';
    case 'stoneRung': return `${NOTES[e.note]} · ${e.right ? 'the stone sings' : 'the tune breaks'}`;
    case 'glassReset': return e.broken ? 'The glass goes dark' : 'The spark rekindles';
    case 'glassLit': return 'The spark follows';
    case 'capsChanged': return 'Light runs through the roots';
    case 'wonderAnswered': return [
      e.gained && `${songTitle(e.country, e.rank)} learned for good`, 'New Wakestorm shelter',
      e.extra && e.voices > 1 && `${e.voices} voices per expedition`, e.restored && 'A voice restored',
    ].filter(Boolean).join(' · ');
    case 'songSung': return e.recall ? 'Back at your snowprint' : `${songTitle(e.country, e.rank)} · ${e.revealed != null ? 'mapped ' + e.revealed + ' new hexes' : songEffect(e.country, e.rank)}`;
    case 'songEnded': return `${WILDSONGS[e.country].song} fades`;
    default: return null;
  }
}
