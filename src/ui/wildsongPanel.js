/**
 * One field strip, one book. Moving across a puzzle always goes through
 * the usual tap handler. Opening the book, tracking and hearing a tune
 * again are free. None of these controls run the world clock themselves.
 */
import { SONG_MARKS } from '../render/songMarks.js';
import { heard } from '../systems/wonders.js';
import { voices } from '../systems/wildsongs.js';
import { NOTES, songbook, songEffect, songTitle, wonderCard } from './wildsongText.js';

const make = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

function key(text, cls, onClick) {
  const el = make('button', cls, text);
  el.type = 'button';
  el.addEventListener('click', onClick);
  return el;
}

function tint(el, country) {
  const mark = SONG_MARKS[country ?? 'unheard'];
  el.style.setProperty('--light', mark.light);
  el.style.setProperty('--shade', mark.shade);
}

function device(country) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 48 48');
  el.setAttribute('aria-hidden', 'true');
  el.classList.add('song-device');
  const path = document.createElementNS(el.namespaceURI, 'path');
  path.setAttribute('d', SONG_MARKS[country ?? 'unheard'].path);
  el.append(path);
  return el;
}

const FIELD_TIPS = {
  emberwood: 'Her gold hoofprints show the very next step. She runs twice as fast after you meet. Wait also moves her.',
  drownmoor: 'Each pull brings the bell and the jaws closer. A toll stirs the Wake, but sends the jaws back. You can choose to take the bite.',
  barrowdowns: 'The tune fades as you play. Use Hear to read and replay it for free. A wrong note starts it over.',
  ashlands: 'Trace a single path through all the glass. A step off the path or onto a used pane puts the spark out. The star at the centre gives another.',
  palereach: 'Your echo repeats each step or Wait three turns later. Cross one seal, then time your arrival on the other for the moment the echo reaches the first.',
  gloamwood: 'Stepping onto one cap changes three lights. Move through the centre to reach a cap without disturbing the others.',
};

const SECOND_TIPS = {
  emberwood: 'Gold and silver tracks show where each hind will go. When they meet, step onto the joined tracks or Wait there. The pair cross again on the far side.',
  drownmoor: 'The left chain comes up two links at a time, the right three. Raise both to six. If they are ever more than three links apart the higher bell drops. Toll before a bite to save health at the cost of Wake.',
  barrowdowns: 'Listen to the complete peal. Play the last sound first, then work back one at a time. Hear repeats the original peal in full.',
  ashlands: 'The spark is out on the glass. Walk onto the shining pane, then cross each other pane once and walk back into the middle. If the spark dies, return to its pane.',
  palereach: 'Your first echo follows you by three beats and the second by six. Reach a different seal every three beats. Stepping and waiting both take a beat.',
  gloamwood: 'This time the farthest cap holds steady while every other light changes. Move through the centre when you need to change sides without disturbing the lights.',
};

/** On short screens the guide sits beside the field. In portrait it
 * sits below it. Use the real boxes so healing and text wrapping count. */
export function wonderSpace() {
  const box = (sel) => document.querySelector(sel).getBoundingClientRect();
  const guide = box('#wonder');
  const map = box('.world-canvas');
  const zoom = box('.hud-zoom');
  const info = box('.hud-info');
  const heal = box('#heal-actions');
  const side = guide.right < map.width / 2;
  // On a phone the healing row follows the status strip. Its CSS
  // offset is written by ResizeObserver, a frame after a load or a
  // change in the strip. Reserve the new space immediately.
  const raised = !side && heal.height && heal.bottom < map.height / 2;
  const top = raised ? info.bottom + heal.height + 8 : info.bottom;
  const right = zoom.width ? zoom.left : map.right;
  return {
    left: (side ? guide.right + 5 : map.left) - map.left,
    right: (side && heal.width ? Math.min(right, heal.left - 4) : right) - map.left,
    top: Math.min(top - map.top, map.height * 0.38) + 5,
    bottom: Math.max(box('.hud-bottom').top - map.top - 5, map.height * 0.4),
  };
}

export function createWildsongPanel({ game, onOpen, onStep, onAct, onTrack, tracked, onTune, onSelect, approach }) {
  const byId = (id) => document.getElementById(id);
  const button = byId('songs-button');
  const strip = byId('wonder');
  const dialog = byId('songs-dialog');
  const circle = byId('song-circle');
  const page = byId('song-page');
  let chosen = null;
  let recent = null;
  let previous = null;
  let revealed = false;

  function sheet(entry, book) {
    chosen = entry.country;
    tint(dialog, chosen);
    for (const el of circle.querySelectorAll('button')) el.setAttribute('aria-pressed', String(el.dataset.song === chosen));
    const hero = make('div', 'songs__hero');
    hero.style.backgroundImage = `url("${new URL(`../../assets/lands/${chosen}.webp`, import.meta.url).href}")`;
    const emblem = make('div', 'songs__seal');
    emblem.append(device(chosen));
    const words = make('div');
    words.append(make('p', 'songs__label', entry.land), make('h3', '', entry.rank ? entry.name : entry.wonder));
    hero.append(emblem, words);
    const detail = make('div', 'songs__detail');
    detail.append(make('p', 'songs__quote', entry.quote));
    if (!entry.rank) detail.append(make('p', 'songs__label', `Learn ${entry.name} for good`));
    detail.append(make('p', 'songs__effect', entry.effect));
    if (entry.active) detail.append(make('p', 'songs__on', entry.active));
    if (entry.sing) {
      const { action, label, disabled } = entry.sing;
      const cost = action.recall ? '1 turn · free return' : '1 turn · 1 voice';
      const sing = key(label, 'song-key song-key--main', () => {
        dialog.close();
        onAct(action);
      });
      if (!disabled) sing.append(make('small', '', cost));
      sing.dataset.sing = chosen;
      sing.disabled = disabled;
      detail.append(sing);
    }
    const quest = make('div', 'songs__quest');
    const { next } = entry;
    if (next) {
      const words = make('div');
      words.append(make('strong', '', entry.rank ? entry.wonder : entry.invitation), make('p', '', entry.bearing));
      const at = entry.bearing === 'here';
      const id = `wonder/${next.id}`;
      const following = tracked() === id;
      const track = key(at ? 'Listen here' : following ? 'Stop tracking' : 'Track', 'song-key', () => {
        dialog.close();
        if (at) onAct({ type: 'wonder', act: 'listen', id: next.id });
        else onTrack(following ? null : id);
      });
      track.dataset.track = id;
      if (at) {
        if (game().expedition.wonder) { track.textContent = 'Under way'; track.disabled = true; }
        else track.append(make('small', '', '1 turn'));
      }
      quest.append(words, track);
      if (!at && !game().expedition.wonder) {
        const route = approach(next.at);
        if (route) {
          const walk = key('Walk towards', 'song-key songs__walk', () => {
            dialog.close();
            if (!following) onTrack(id);
            route.go();
          });
          const n = route.steps;
          walk.append(make('small', '', `First ${n === 1 ? 'step' : n + ' steps'} · ${route.cost}`));
          quest.append(walk);
        }
      }
    }
    const tips = make('div', 'songs__tips');
    if (next) {
      const help = make('details');
      const leave = ['drownmoor', 'barrowdowns'].includes(chosen) ? 'Step away' : 'Walk beyond the second ring';
      const tip = entry.rank ? SECOND_TIPS[chosen] : FIELD_TIPS[chosen];
      help.append(make('summary', '', entry.rank ? 'How to answer the second verse' : 'How to answer'), make('p', '', `${tip} ${leave} to leave and try again.`));
      tips.append(help);
    }
    if (entry.upgrade) {
      const upgrade = make('details');
      upgrade.append(make('summary', '', `A second answer teaches ${entry.name} II`), make('p', '', entry.upgrade));
      tips.append(upgrade);
    }
    if (next && entry.rank === 2) tips.append(make('p', '', 'Answer again to make a Wakestorm shelter and restore one spent voice.'));
    if (!next && entry.rank === 1) tips.append(make('p', '', 'Listen for another call in this country.'));
    byId('song-promise').textContent = [book.unheard, book.promise].filter(Boolean).join(' ');
    page.replaceChildren(hero, detail, quest, tips);
  }

  function open(country = null) {
    if (dialog.open || !onOpen()) return;
    const book = songbook(game());
    const entries = book.entries.filter((s) => !s.hidden);
    const first = entries.find((e) => e.country === (country ?? chosen)) ?? entries.find((e) => e.active) ?? entries[0];
    if (!first) return;
    button.removeAttribute('data-call');
    byId('songs-count').textContent = book.max
      ? `${book.learned} / 6 learned · ${book.left} / ${book.max} ${book.max === 1 ? 'voice' : 'voices'} ready`
      : 'Answer a call to learn your first song.';
    circle.replaceChildren();
    for (const tier of ['Mid Wilds', 'Deep Frontier']) {
      const row = make('div', 'songs__tier');
      row.append(make('p', '', tier));
      for (const e of book.entries.filter((s) => s.tier === tier)) {
        const choose = key('', 'songs__note', () => { sheet(e, book); onSelect(e.country); });
        tint(choose, e.country);
        choose.append(device(e.country));
        choose.disabled = !!e.hidden;
        const label = e.hidden ? `Unheard in the ${tier}` : e.rank ? e.name : e.wonder;
        choose.setAttribute('aria-label', label);
        choose.title = label;
        if (!e.hidden) {
          choose.dataset.song = e.country;
          choose.append(make('span', '', e.rank ? (e.rank === 2 ? 'II' : 'I') : '✦'));
          choose.toggleAttribute('data-active', !!e.active);
        }
        row.append(choose);
      }
      circle.append(row);
    }
    sheet(first, book);
    dialog.showModal();
    dialog.querySelector('.songs__leaves').scrollTop = 0;
  }
  button.addEventListener('click', () => open());
  byId('songs-close').addEventListener('click', () => dialog.close());

  function drawStrip(c) {
    strip.hidden = !c;
    if (!c) { strip.replaceChildren(); return; }
    tint(strip, c.country);
    strip.dataset.kind = c.country;
    strip.toggleAttribute('data-active', !!c.active);
    const head = make('div', 'wonder__head');
    const book = key('', 'wonder__mark', () => open(c.country));
    book.setAttribute('aria-label', 'Open the field guide');
    book.append(device(c.country));
    const words = make('div', 'wonder__words');
    words.append(make('h2', '', c.title), make('p', '', c.progress));
    head.append(book, words);
    const perform = (act, note) => onAct({ type: 'wonder', id: c.id, act, note });
    if (c.won) head.append(key('Songs', 'song-key', () => open(c.country)));
    else if (!c.active && !c.blocked) {
      const start = key(c.approach ? 'Step in' : 'Listen', 'song-key song-key--main', () => c.approach ? onStep(c.at) : perform('listen'));
      start.dataset.wonder = c.approach ? 'step' : 'listen';
      start.append(make('small', '', '1 turn'));
      head.append(start);
    }
    const hint = make('p', 'wonder__hint', c.hint);
    strip.replaceChildren(head, hint);
    if (c.chain) {
      const row = make('div', 'wonder__buttons');
      const { paired, bite, fatal, rightUp, leftUp } = c.chain;
      const pull = key(paired ? (leftUp ? 'Left up' : 'Left +2') : bite ? `Haul · −${bite} health` : 'Haul · 2 links', 'song-key song-key--main', () => perform('haul'));
      pull.dataset.wonder = 'haul';
      pull.disabled = fatal || !!leftUp;
      row.append(pull);
      if (paired) {
        const other = key(rightUp ? 'Right up' : 'Right +3', 'song-key song-key--main', () => perform('haulRight'));
        other.dataset.wonder = 'haulRight';
        other.disabled = fatal || rightUp;
        row.append(other);
      }
      const toll = key('Toll · +Wake', 'song-key', () => perform('toll'));
      toll.dataset.wonder = 'toll';
      toll.disabled = !c.chain.toll;
      row.append(toll);
      strip.append(row);
    }
    if (c.tune) {
      const notes = make('p', 'wonder__tune');
      const show = () => {
        notes.replaceChildren();
        c.tune.forEach((n, i) => {
          const order = c.reverse ? c.tune.length - 1 - i : i;
          const beat = make('span', '', !c.rung || order < c.rung || revealed ? NOTES[n] : '·');
          beat.toggleAttribute('data-done', order < c.rung);
          beat.toggleAttribute('data-next', order === c.rung);
          notes.append(beat);
        });
      };
      show();
      words.lastChild.replaceWith(notes);
      head.append(key('Hear', 'song-key', () => { revealed = true; show(); onTune(c.tune); }));
      const row = make('div', 'wonder__buttons');
      NOTES.forEach((note, i) => {
        const ring = key(note, 'song-key', () => perform('ring', i));
        ring.dataset.note = i;
        row.append(ring);
      });
      strip.append(row);
    }
  }

  function refresh({ travelling }) {
    const g = game();
    if (previous !== g) { previous = g; chosen = null; recent = null; button.removeAttribute('data-call'); }
    const visible = !g.interior && g.expedition.status === 'active' && g.world.wonders.some((w) => heard(g, w));
    button.hidden = !visible;
    if (!visible) { strip.hidden = true; return; }
    const { left, max } = voices(g);
    const s = g.expedition.songs;
    const steps = Math.max(s?.stride ?? 0, s?.veil ?? 0);
    const label = steps ? `${steps}↟` : max ? `${left}/${max}` : '';
    byId('song-voices').textContent = label;
    button.setAttribute('aria-label', `Wildsongs · ${left} of ${max} voices ready${steps ? ' · ' + steps + ' steps left' : ''}`);
    button.toggleAttribute('data-active', !!(steps || s?.guard || s?.star || s?.print));
    drawStrip(travelling || g.battle || g.scene ? null : recent ?? wonderCard(g));
  }

  function notice(events) {
    recent = null;
    const win = events.find((e) => e.type === 'wonderAnswered');
    const call = events.find((e) => e.type === 'songHeard' && e.first);
    if (events.some((e) => e.type === 'wonderBegan')) revealed = false;
    if (win || call) {
      chosen = (win ?? call).country;
      button.setAttribute('data-call', '');
    }
    if (win) {
      const learned = win.rank === 2 ? 'Song strengthened' : 'Song learned';
      const voices = win.extra && win.voices > 1 ? ` · ${win.voices} voices per expedition` : '';
      recent = {
        country: win.country, won: true,
        title: win.gained ? songTitle(win.country, win.rank) : 'Wakestorm shelter',
        progress: win.gained ? learned + voices : win.name,
        hint: win.gained ? songEffect(win.country, win.rank)
          : `The centre now shelters you.${win.restored ? ' A voice returns.' : ''}`,
      };
    }
  }
  return { notice, refresh };
}
