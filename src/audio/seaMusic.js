/**
 * What the Drowned Reach's music should be, from where the ship is and what she is doing. The engine (music.js)
 * does the rest: it crossfades from one sea's song to the next, holds a song's place through a fight, and leaves
 * 35 to 60 seconds of sea between songs.
 */
import { reachWeather } from './seaBed.js';
import { waterAt } from '../world/seaRegions.js';
import { BOSS_TRACKS } from './battleTrack.js';

/** Miles into another sea before its song takes over, so that sailing along a border doesn't swap them back and forth. */
export const SETTLED = 4;

/** Where the sea itself is the music: a squall or a high Wake, under water, and under an island. */
const HUSHED = ['squall','bell','vault'];

/** The sea battle's track (recordings.js `battle`), or null: there is none, or the enemy is sunk. */
export function seaBattleTrack(s) {
  const b=s?.battle;
  if(!b || b.hp<=0) return null;
  // The three cues of the Stair-warden, and the last held through the Leviathan's fourth phase.
  if(b.kind==='leviathan') return BOSS_TRACKS[Math.min(b.phase??0,BOSS_TRACKS.length-1)];
  return b.boss?'keeper':'fight';
}

/** No music between the guardian's death and the breaking of the chain, or the Leviathan's and the first morning. */
const severing=s=>s.battle?.hp<=0 && (s.quarry==='guardian' || s.battle.kind==='leviathan');

/** Remembers the sea whose song is playing. Ask it on every refresh. */
export function createSeaScore() {
  let ship=null,sea=null,since=null;
  function region(s,w) {
    const here=waterAt(w,s);
    if(s!==ship || s.shore || sea===null) {
      // In port or just loaded, there is no doubt which sea this is.
      ship=s;
      sea=here;
    }
    if(here===sea) since=null;
    else if(since===null) since=s.miles;
    else if(s.miles-since>=SETTLED) {sea=here;since=null;}
    return sea;
  }
  /** `{ theme, hush, battle }`: the song's name in recordings.js `seas`, whether to keep silent, and the ship battle's track. */
  return (s,w)=>{
    if(!s || s.shore==='harbour' && !s.battle) {
      sea=null;
      return {theme:'quay',hush:false,battle:null};
    }
    return {theme:'sea'+region(s,w),hush:severing(s) || HUSHED.includes(reachWeather(s,w)),battle:seaBattleTrack(s)};
  };
}
