/**
 * The Menu's list of the music: every recorded track by name and where it plays, each with a button to
 * listen to it. While the Menu is up the one chosen plays in place of the game's own (audio/music.js
 * `audition`); closing the Menu gives the game's back, where it was.
 */

import { TRACKS } from '../audio/tracks.js';
import { LAND_THEMES } from '../audio/recordings.js';
import { COUNTRIES } from '../data/countries.js';

// A recording can play in several places. Give it just one Play button.
function row(key, ...uses) {
  const lands = COUNTRIES.filter((c) => LAND_THEMES[c.id] === key).map((c) => c.name);
  return [TRACKS[key].name, [...lands, ...uses].join(' · ')];
}

export const MUSIC_LIST = Object.freeze([
  { title: 'Setting out', tracks: [
    row('title', 'Main menu', 'Cliff stair and overlook'),
    row('lute', 'Sanctuary'),
    row('bard', 'A new journey', 'Stirring'),
    row('march', 'Restless'),
  ] },
  { title: 'Beyond the ward', tracks: [
    row('emberwood'),
    row('drownmoor'),
    row('bell', 'Surging', 'After the Stair-warden falls'),
    row('presence', 'Breaking', 'Keepers, lords and elites'),
    row('divinity', 'The Stair-warden'),
  ] },
  { title: 'Pursuit and battle', tracks: [
    row('hound', 'The Hound on your trail', 'The last watch'),
    row('anvil', 'Battle', 'The three seals'),
  ] },
]);

/** What a row says under its name, and its button: pure. `state`: `{ on, missing, chosen, ready, playing }`. */
export function musicRow(where, { on, missing, chosen, ready, playing }) {
  return {
    note: missing ? 'Can’t be played' : chosen && !ready ? 'Coming in…' : playing ? `${where} · playing` : where,
    button: chosen ? 'Stop' : 'Play',
    disabled: !on || missing,
  };
}

/**
 * @param {{ list: HTMLElement, off: HTMLElement }} el `off`: the line shown while the music is off.
 * @param {ReturnType<import('../audio/music.js').createMusic>} music
 * @param {(name: string) => string} urlOf a track's URL from its file name (without its ending)
 */
export function createMusicPanel(el, music, urlOf) {
  const make = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
  const rows = [];
  for (const { title, note, tracks } of MUSIC_LIST) {
    el.list.append(make('h4', 'music-list__title', title));
    if (note) el.list.append(make('p', 'music-list__note', note));
    const list = el.list.appendChild(make('ul', 'music-list__tracks'));
    for (const [name, where] of tracks) {
      const row = list.appendChild(make('li', 'music-list__row'));
      const text = row.appendChild(make('span', 'music-list__text', name.replace("'", '’')));
      const small = text.appendChild(make('small', 'music-list__where', where));
      const button = row.appendChild(make('button', 'hud-button hud-button--small'));
      button.type = 'button';
      const url = urlOf(name);
      button.addEventListener('click', () => {
        music.audition(music.auditioning?.url === url ? '' : url);
        show();
      });
      rows.push({ name, where, url, small, button, row });
    }
  }

  /** Bring the list up to what is playing. */
  function show() {
    el.off.hidden = music.on;
    const heard = music.auditioning;
    for (const r of rows) {
      const chosen = heard?.url === r.url;
      const playing = music.on && music.track === r.url;
      const said = musicRow(r.where, { on: music.on, missing: music.isMissing(r.url), chosen, ready: !!heard?.ready, playing });
      r.small.textContent = said.note;
      r.button.textContent = said.button;
      r.button.disabled = said.disabled;
      r.button.setAttribute('aria-pressed', String(chosen));
      r.button.setAttribute('aria-label', `${said.button} ${r.name}`);
      r.row.toggleAttribute('data-playing', playing);
    }
  }
  show();

  return {
    show,
    /** The Menu has closed: the game's own music again. */
    done() { music.audition(null); show(); },
  };
}
