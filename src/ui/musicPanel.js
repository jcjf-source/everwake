/**
 * The Menu's list of the music: every recorded track by name and where it plays, each with a button to
 * listen to it. While the Menu is up the one chosen plays in place of the game's own (audio/music.js
 * `audition`); closing the Menu gives the game's back, where it was.
 */

import { LAND_THEMES } from '../audio/recordings.js';
import { COUNTRIES } from '../data/countries.js';

/** The list, in order: `{ title, note?, tracks: [[file name, where it plays]] }`. */
export const MUSIC_LIST = Object.freeze([
  { title: 'On the map', tracks: [
    ['Awakening of the Deep', 'The main menu'],
    ['A Fire Kept', 'Back at the sanctuary'],
    ['Set Out', 'A new world, and a quiet Wake'],
    ['Abandoned Camps', 'While the Wake is quiet'],
    ['The Unresolved Fifth', 'While the Wake is quiet'],
    ['The World Stirs', 'Stirring in the ward'],
    ['The World Stirs More', 'Restless in the ward'],
    ['The Tide Ascends', 'Surging'],
    ['Riven Earth', 'Breaking'],
    ['The Wrong Victory', 'Reserve theme for Surging and Breaking'],
    ['Deep Terror 1', 'The Hound on your trail'],
  ] },
  { title: 'Beyond the ward', tracks: COUNTRIES.map((c) => [LAND_THEMES[c.id], c.name]) },
  { title: 'In a fight', tracks: [
    ['Steel on the Hill', 'Any fight'],
    ['Keepers of the Seals', 'Keepers, lords, elites, the Hound'],
  ] },
  { title: 'The Stair-warden', note: 'Play one, then the next: it changes on the bar, as it does in the fight.', tracks: [
    ['The Stair-warden I', 'The ward'],
    ['The Stair-warden II', 'The three seals'],
    ['The Stair-warden III', 'The last watch'],
    ['The Way Down', 'After it falls, once'],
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
      const text = row.appendChild(make('span', 'music-list__text', name));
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
