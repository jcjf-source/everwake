/**
 * The order a hunted turn is shown in: the wanderer's step plays and lands,
 * THEN the Hound makes its move after them ("I move; it comes after me"),
 * instead of the two sliding side by side. Presentation only: the turn is
 * resolved before any of it is shown, and nothing here touches game state.
 *
 * Pure helpers: render/enemyWalk.js keeps each walker's `moves` with them
 * and main.js gives the times (when the wanderer lands, when the next step
 * of a walk is due) and holds a fight's opening until the move that led to
 * it has been shown (`fightHold`).
 *
 * A move is `{ from, to, start, end }` (hexes; ms on the repaint clock).
 * `addMove` plans the newest after those still to be shown; `moveAt` says
 * where the walker is drawn; `arrival` is the short settle at the end of
 * its way.
 *
 * Dial: `?chase=<ms>` sets the gap between the wanderer's landing and the
 * Hound setting off (below 0 it sets off that much before the landing);
 * `?chase=off` is the old way, both moving at once (`chaseDialFrom`).
 */

/** Tunings, in milliseconds unless said. */
export const CHASE = Object.freeze({
  gap: -60, // from the wanderer's landing to the Hound setting off (below 0: over the landing's tail)
  move: 240, // how long its move of one hex takes: shorter than the wanderer's step, a lunge after them
  hurry: 130, // a move not yet begun when the next turn is taken is made at once, in this long
  rounds: 1, // how many times round its walk its legs go in a hex (two footfalls: a bound)
  settle: 260, // how long it takes to settle where it has stopped
  lean: 0.16, // how far it tips forward as it stops (radians), and
  crouch: 0.07, // how much it sinks (share of its height)
  over: 0.07, // how far past its hex it carries (hexes) before it settles back
  beat: 130, // from its arrival (and the wanderer's landing) to a fight opening
  maxHold: 1300, // a fight never waits longer than this to open
  minGap: -300,
  maxGap: 800,
});

/**
 * The dial in a page address: `{ on, gap }`. `?chase=off` (or `0ff`-like
 * words `none`, `old`) turns the order off; a number is the gap in ms,
 * kept within `minGap`…`maxGap`; anything else is the default.
 */
export function chaseDialFrom(search) {
  const raw = new URLSearchParams(search ?? '').get('chase');
  if (raw === null || raw.trim() === '') return { on: true, gap: CHASE.gap };
  const word = raw.trim().toLowerCase();
  if (word === 'off' || word === 'none' || word === 'old') return { on: false, gap: CHASE.gap };
  const n = Number(word);
  if (!Number.isFinite(n)) return { on: true, gap: CHASE.gap };
  return { on: true, gap: Math.min(CHASE.maxGap, Math.max(CHASE.minGap, Math.round(n))) };
}

/**
 * When a move noticed at `now` sets off: `gap` after the wanderer lands
 * (`landIn` ms from now; 0 when they stand), never before `now`, and on a
 * walk no later than a little before the next step is taken (`nextIn` ms
 * from now, else null), so a walk keeps its pace and the move is under way,
 * not waiting, when the next one is asked for.
 */
export function setOffAt(now, { landIn = 0, nextIn = null, gap = CHASE.gap } = {}) {
  let wait = Math.max(0, (landIn > 0 ? landIn : 0) + gap);
  if (nextIn !== null && Number.isFinite(nextIn)) wait = Math.min(wait, Math.max(0, nextIn - 30));
  return now + wait;
}

/**
 * The moves still to show after one more, to `to`, is noticed at `now`.
 * Moves already over are dropped. One under way is left to finish as it
 * was. One not yet begun (the turn after it was taken before the wanderer
 * landed) is made at once, in `hurry` ms, so the walker is never left more
 * than a hex behind where it truly is for longer than that. The new move
 * sets off at `setOffAt`, or when those before it are done if that is later.
 * @param {Array<{ from: object, to: object, start: number, end: number }>} moves
 * @param {{ q: number, r: number }} from where the walker stands when it has no moves left
 */
export function addMove(moves, from, to, now, { landIn = 0, nextIn = null, gap = CHASE.gap, move = CHASE.move, hurry = CHASE.hurry } = {}) {
  const out = [];
  let free = now; // when the walker is free to begin another move
  for (const m of moves) {
    if (m.end <= now) continue;
    if (m.start <= now) { out.push(m); free = m.end; continue; }
    const start = Math.max(now, free);
    const end = Math.min(m.end, start + hurry);
    out.push({ ...m, start, end });
    free = end;
  }
  const last = out.length ? out[out.length - 1].to : moves.length ? moves[moves.length - 1].to : from;
  const start = Math.max(setOffAt(now, { landIn, nextIn, gap }), free);
  out.push({ from: { q: last.q, r: last.r }, to: { q: to.q, r: to.r }, start, end: start + move });
  return out;
}

/** When the last of `moves` has been shown (ms), or 0 with none. */
export function shownBy(moves) {
  return moves.length ? moves[moves.length - 1].end : 0;
}

/**
 * How far along a move it is at raw progress `t`: it springs off at once
 * and is checked hard at the end (a lunge, not a stroll). 0 → 0, 1 → 1,
 * never backwards.
 */
export function lunge(t) {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) * (1 - x) * (1 + 1.2 * x);
}

/**
 * Where a walker with `moves` is drawn at `now`: `{ from, to, k, t, moving }`.
 * Before its first move sets off it stands on that move's `from`
 * (`moving` false, `k` 0); null once every move is over.
 */
export function moveAt(moves, now) {
  for (const m of moves) {
    if (now >= m.end) continue;
    if (now < m.start) return { from: m.from, to: m.to, k: 0, t: 0, moving: false };
    const t = (now - m.start) / (m.end - m.start);
    return { from: m.from, to: m.to, k: lunge(t), t, moving: true };
  }
  return null;
}

/**
 * The settle as it stops, `ms` after its last move ended: it carries a
 * little past its hex and rocks back, tipped forward and sunk, then stands.
 * `{ over, lean, sy, amount }`: hexes past the hex along the way it came,
 * radians forward, its height's scale, and how much of the walk is still
 * in its legs. Null when it has settled.
 */
export function arrival(ms, { settle = CHASE.settle, lean = CHASE.lean, crouch = CHASE.crouch, over = CHASE.over } = {}) {
  if (!(ms >= 0) || ms >= settle) return null;
  const s = ms / settle;
  // Up fast, down slowly: at its most a fifth of the way in.
  const pulse = Math.sin(Math.PI * Math.sqrt(s)) * (1 - s);
  return { over: over * pulse, lean: lean * pulse, sy: 1 - crouch * pulse, amount: (1 - s) * (1 - s) };
}

/**
 * How long a fight that has just begun waits to open (ms from `now`): until
 * the walker's moves have been shown (`shown`, `shownBy`) and the wanderer
 * has landed (`landAt`), and a beat more; 0 when there is no move to show,
 * and never more than `maxHold` after it was first asked (`since`).
 */
export function fightHold(now, { shown = 0, landAt = 0, since = now, beat = CHASE.beat, maxHold = CHASE.maxHold } = {}) {
  if (!(shown > 0)) return 0;
  const until = Math.min(Math.max(shown, landAt) + beat, since + maxHold);
  return Math.max(0, until - now);
}
