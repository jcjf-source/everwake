/** What the voyage is worth at home. Insight goes straight onto the character's balance, so no fall on the way
 * back can take it, and `game.progress.reach` keeps what has been paid: `{ chains: 0-6, leviathan: bool }`.
 * It belongs to the character rather than to the ship. A new tide, a new voyage, a reload or an imported save
 * finds the same record, and only the difference between it and what the ship shows is ever paid. */
import { DROWNED_REACH } from '../data/zones.js';
import { ALL_CHAINS, HOME, SCALE } from '../data/blackScale.js';
import { heldTrophies } from '../data/trophies.js';
import { isInt, isPlain } from './saveValues.js';

/** What this ship proves was done. A second tide is only sailed by those who finished the first. */
export const doneBy=s=>({chains:s?.season>0?ALL_CHAINS:s?.chains??0,leviathan:!!s && (s.finished || s.victories>0 || s.season>0)});

/** Pay `s`'s captain what is owed. Returns `{ insight, chains, leviathan }` newly paid, or null. */
export function settleUp(game,s=game.ship) {
  const {progress}=game,done=doneBy(s),paid=progress.reach;
  // A record nobody can read is taken as settled. It is never paid again on a guess.
  if(paid!==undefined && !(isPlain(paid) && isInt(paid.chains,0,ALL_CHAINS) && typeof paid.leviathan==='boolean')) {
    progress.reach=done;
    return null;
  }
  const chains=Math.max(0,done.chains-(paid?.chains??0));
  const leviathan=done.leviathan && !paid?.leviathan;
  if(!chains && !leviathan) return null;
  progress.reach={chains:(paid?.chains??0)+chains,leviathan:!!paid?.leviathan || leviathan};
  const insight=chains*HOME.chain+(leviathan?HOME.leviathan:0);
  progress.insight+=insight;
  game.player.trophies=heldTrophies(progress);
  return {insight,chains,leviathan};
}

/** On loading a save: a voyage from before any of this was paid for is paid once, wherever the wanderer is.
 * Returns the line that tells them, or null. */
export function settleOnLoad(game) {
  // A fight on land goes on with the defence it was saved with. The next load, or the next chain, settles up instead.
  if(game.battle) return null;
  const below=game.inactiveZone?.id===DROWNED_REACH.id?JSON.parse(game.inactiveZone.json).ship:game.ship;
  const paid=below && settleUp(game,below);
  if(!paid) return null;
  const chains=paid.chains?(paid.chains===1?'a broken chain':paid.chains+' broken chains'):'';
  const why=[chains,paid.leviathan?'the Leviathan':''].filter(Boolean).join(' and ');
  return '+'+paid.insight+' insight for '+why+'.'+(paid.leviathan?' '+SCALE.name+' is yours to keep: '+SCALE.about:'');
}
