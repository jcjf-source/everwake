/**
 * Which of the battle's tracks (audio/tracks.js) a fight plays, from who is in it: pure, asked on every
 * refresh, and read from the fight as it stands, so a saved battle reopened has the right one.
 */
import { ENEMY_TYPES, phaseOf } from '../data/enemies.js';

/** The Stair-warden's tracks, by phase (data/enemies.js phaseOf). */
export const BOSS_TRACKS = Object.freeze(['boss1', 'boss2', 'boss3']);

/**
 * @param {{ type: string, health?: number, maxHealth?: number, affixes?: string[], elite?: string[] | null }[]} foes
 *   everyone in the fight, fallen or not (the track does not change as one falls), as the battle gives them
 *   (`affixes`) or as the world does (`elite`, and no `maxHealth`: at full health).
 * @returns {'fight' | 'keeper' | 'boss1' | 'boss2' | 'boss3' | null} null: nobody to fight.
 */
export function battleTrackOf(foes) {
  if (!foes?.length) return null;
  const guardian = foes.find((e) => ENEMY_TYPES[e.type]?.guardian);
  if (guardian) {
    const of = guardian.maxHealth ?? 1;
    const phase = guardian.maxHealth ? phaseOf(ENEMY_TYPES[guardian.type], guardian.health ?? of, of) : 0;
    return BOSS_TRACKS[Math.min(phase, BOSS_TRACKS.length - 1)];
  }
  const great = (e) => {
    const def = ENEMY_TYPES[e.type];
    // (`staged`: the captains of the Drowned Reach, who have neither.)
    return !!(def?.keeper || def?.lord || def?.staged || e.type === 'hound' || e.affixes?.length || e.elite?.length);
  };
  return foes.some(great) ? 'keeper' : 'fight';
}
