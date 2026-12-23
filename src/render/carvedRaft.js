/**
 * The Raft (data/research.js TOOLS), carved in code: the lashed logs the wanderer stands on to cross water
 * (render/figurePlace.js raftUnder). Seven logs running fore and aft (+x, the way it goes), two beams across them
 * bound with rope, and a pole laid along one side.
 *
 * `carvedRaft(kit)` returns `{ raft: () => parts }`, as the other carved models do (figureModels.js CARVED). Units
 * are hex sizes, and y = 0 is the waterline: the logs lie half under it. Unevenness is hashed (sculpt.js), never random.
 */
import { odd, sway } from './sculpt.js';

/** How high the logs' backs stand over the water: where the wanderer's boots are. */
export const RAFT_DECK = 0.1;

/** How far it lifts and settles on the water (hex sizes); whoever stands on it does too. */
export const RAFT_BOB = 0.014;

const LOGS = 7;
const PITCH = 0.112;
const HALF = 0.46;

/** @param {{ part: Function, C: Function, box: Function, cyl: Function }} kit */
export function carvedRaft({ part, C, box, cyl }) {
  const tone = ([r, g, b], k) => C(Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k));
  const BARK = [122, 104, 82];
  const SPLIT = [206, 184, 146];
  const BEAM = [92, 74, 56];
  const ROPE = [190, 176, 142];
  const lying = Math.PI / 2;

  function raft() {
    const out = [];
    const beams = [-0.27, 0.27];
    for (let i = 0; i < LOGS; i++) {
      const z = (i - (LOGS - 1) / 2) * PITCH;
      const r = 0.058 + 0.007 * odd(i, 11);
      const fore = HALF - 0.035 + 0.035 * sway(i, 12);
      const aft = -HALF + 0.035 + 0.035 * sway(i, 13);
      const mid = (fore + aft) / 2;
      const y = RAFT_DECK - r;
      out.push(part(cyl(r * 0.94, r, fore - aft, mid, y, z, { seg: 8, rz: lying }), tone(BARK, 0.86 + 0.32 * odd(i, 14))));
      // The sawn ends, paler than the bark.
      for (const x of [fore, aft]) out.push(part(cyl(r * 0.78, r * 0.78, 0.012, x, y, z, { seg: 8, rz: lying }), tone(SPLIT, 0.9 + 0.16 * odd(i, 15))));
      // Rope round every log, either side of each beam.
      for (const b of beams) for (const s of [-1, 1]) out.push(part(cyl(r + 0.007, r + 0.007, 0.018, b + s * 0.044, y, z, { seg: 8, rz: lying }), tone(ROPE, 0.88 + 0.2 * odd(i, 16 + s))));
    }
    const wide = (LOGS * PITCH) / 2 + 0.02;
    for (const [n, x] of beams.entries()) {
      out.push(part(box(0.058, 0.04, wide * 2, x, RAFT_DECK + 0.012, 0), tone(BEAM, 1 + 0.1 * n)));
      for (const z of [-0.224, 0, 0.224]) out.push(part(box(0.074, 0.05, 0.026, x, RAFT_DECK + 0.012, z), tone(ROPE, 0.98)));
    }
    // The pole, shipped along the near side across both beams.
    out.push(part(cyl(0.013, 0.017, 0.9, 0.01, RAFT_DECK + 0.05, 0.3, { seg: 6, rz: lying }), tone(SPLIT, 0.84)));
    return out;
  }

  return { raft };
}
