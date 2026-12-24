import { wakeWord } from '../systems/naval.js';
import { SNAP } from '../render/anchorFall.js';

/**
 * Which sounds mark the turning points of a card battle and what follows it: pure. The shots and the blows of a
 * turn belong to its playback (four-bells/playback.js). The surfacing (systems/surfacing.js) ends with no battle
 * left, as a defeat does, and the same sound: the Leviathan going under. Each cue is [name, delay in ms, variant] for sfx.play.
 */

/** What of a ship's state can turn a battle. Read it before an order and after. */
export function momentOf(s) {
  const b=s.battle;
  return {boss:!!b?.boss,kind:b?.kind??null,phase:b?.phase??0,wake:wakeWord(s.wake,s.finished),
    end:!b?'lost':b.hp<=0?'won':null};
}

// A guardian breaks the surface, lower and longer in each phase.
const surfacing=(kind,phase)=>[['seaRise',0,phase],...(kind==='leviathan'?[['seaBell',320,0]]:[])];

/** A battle met for the first time. One already under way makes no second entrance. */
export function entranceCues(b) {
  const untouched=b.round===1 && !b.bells?.turns.length && !b.bells?.trade;
  return b.boss && untouched?surfacing(b.kind,b.phase??0):[];
}

/** The end of a turn, once it has been shown. */
export function turnCues(before,after) {
  if(after.end==='lost') return [['seaBelow',0,0]];
  // The Leviathan goes down without a fanfare. Its morning has one.
  if(after.end==='won') return [[before.kind==='leviathan'?'seaBelow':'win',0,0]];
  const cues=before.boss && after.phase>before.phase?surfacing(before.kind,after.phase):[];
  if(before.wake!=='Close' && after.wake==='Close') cues.push(['dread',cues.length?1100:0,0]);
  return cues;
}

/** The view of broken chain `chain`, or of the first morning (0): its sounds, and the piece that follows `wait` seconds of silence. */
export function dawnCues(chain,motion=true) {
  if(!chain) return {sounds:[['seaDawn',0,0]],song:'dawn',wait:8};
  // The links run taut, and part as they do in the view (render/anchorFall.js).
  return {sounds:[['seaIron',0,0],['seaChainBreak',motion?SNAP*1000:330,0]],song:'chain',wait:5};
}
