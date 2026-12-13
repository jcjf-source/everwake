/**
 * How an enemy whose model can walk (the Hound) crosses the map: it goes
 * from hex to hex on its feet instead of appearing on the next one.
 * Presentation only: nothing here touches game state, and none of it runs
 * when motion is reduced.
 *
 * `createEnemyWalks()` keeps where each such enemy is drawn; `sample(enemies,
 * now, { pace, motion })` is called once a repaint with the enemies in sight
 * (each `{ id, type, position }`) and returns, for those on the move,
 * `Map<id, { from, to, k, phase, amount }>`: between which two hexes it is and
 * how far (`k`, 0…1), where its legs are in their walk (`phase`, 0…1, once
 * round a `rounds` share of a hex) and how much it walks (`amount`, 0…1:
 * it eases into the walk as it sets off and out of it as it stops, and for
 * a moment after it has stopped, `from` and `to` the same hex).
 *
 * A step taken while it still walks is added to its way, so on a chase it
 * keeps going at the wanderer's pace and never stands waiting on a hex; if
 * it falls more than a hex and a half behind it hurries. A move of more
 * than one hex, or an enemy that has just come into sight, is not walked.
 */
import { hexDistance, hexEquals } from '../world/hex.js';

/**
 * The enemies that walk, and how many times round its walk each goes in a hex.
 * (The Hound's own stride, figureModels.js `STANCES.hound.walk.stride`, is a third of a hex:
 * three rounds a hex at the wanderer's pace is a scurry, and one round, two footfalls a hex,
 * still pattered for a beast its size. Half a round is one footfall a hex, each foot down about
 * every 0.8 seconds: a heavy lope. Its feet slide, as a piece moved on a board.)
 */
export const WALKERS = Object.freeze({
  hound: Object.freeze({ rounds: 0.5 }),
});

/** Tunings, in hexes and milliseconds. */
export const ENEMY_WALK = Object.freeze({
  ease: 130, // how soon its speed follows what is asked of it (a heavy thing gathers way slowly)
  slowWithin: 0.3, // this near the end of its way it slows,
  slowTo: 0.35, // to this share of its pace
  hurryPast: 1.6, // further behind than this it hurries,
  hurry: 1.5, // by this much
  settle: 170, // how long the walk takes to leave its legs once it has stopped
  maxStep: 64, // a frame longer than this counts as this long
});

export function createEnemyWalks() {
  /** @type {Map<unknown, { path: Array<{q:number,r:number}>, s: number, v: number, phase: number, amount: number, last: number }>} */
  const states = new Map();

  /**
   * @param {Array<{ id: unknown, type: string, position: {q:number,r:number} }>} enemies
   * @param {number} now ms
   * @param {{ pace?: number, motion?: boolean }} [how] `pace`: ms a hex
   */
  function sample(enemies, now, { pace = 390, motion = true } = {}) {
    const out = new Map();
    const seen = new Set();
    for (const e of enemies) {
      const spec = WALKERS[e.type];
      if (!spec) continue;
      seen.add(e.id);
      let st = states.get(e.id);
      const end = st ? st.path[st.path.length - 1] : null;
      if (!st || !motion || hexDistance(end, e.position) > 1) {
        st = { path: [{ ...e.position }], s: 0, v: 0, phase: 0, amount: 0, last: now };
        states.set(e.id, st);
      } else if (!hexEquals(end, e.position)) st.path.push({ ...e.position });
      const dt = Math.min(ENEMY_WALK.maxStep, Math.max(0, now - st.last));
      st.last = now;
      const length = st.path.length - 1;
      if (length > 0) {
        const left = length - st.s;
        const top = (left > ENEMY_WALK.hurryPast ? ENEMY_WALK.hurry : 1) / pace;
        const want = top * Math.max(ENEMY_WALK.slowTo, Math.min(1, left / ENEMY_WALK.slowWithin));
        st.v += (want - st.v) * (1 - Math.exp(-dt / ENEMY_WALK.ease));
        st.s += st.v * dt;
        st.phase = (st.phase + st.v * dt * spec.rounds) % 1;
        st.amount = Math.min(1, st.v * pace);
        if (st.s >= length) {
          st.path = [st.path[length]];
          st.s = 0;
          st.v = 0;
        } else {
          const i = Math.floor(st.s);
          out.set(e.id, { from: st.path[i], to: st.path[i + 1], k: st.s - i, phase: st.phase, amount: st.amount });
          continue;
        }
      } else st.amount *= Math.exp(-dt / ENEMY_WALK.settle);
      if (st.amount > 0.02) out.set(e.id, { from: st.path[0], to: st.path[0], k: 0, phase: st.phase, amount: st.amount });
      else st.amount = 0;
    }
    for (const id of [...states.keys()]) if (!seen.has(id)) states.delete(id);
    return out;
  }

  return { sample };
}
