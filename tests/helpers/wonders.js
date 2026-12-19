/** Play each wonder by the actions available on the map. Also used for browser checks. */
import { hexDistance, hexEquals, hexNeighbor, hexNeighbors } from '../../src/world/hex.js';
import { BLOOM, bellAnswer, chainLength, glassPanes, hindNext, mateNext, pulse, snowSeals } from '../../src/systems/wonders.js';

/** Breadth-first, since each cap is as easy to reach from the middle as the next. */
export function growAll(mask, crossed = false) {
  const reached = new Set([mask]);
  const queue = [{ mask, path: [] }];
  for (const state of queue) {
    if (state.mask === BLOOM) return state.path;
    for (let i = 0; i < 6; i++) {
      const next = pulse(state.mask, i, crossed);
      if (reached.has(next)) continue;
      queue.push({ mask: next, path: [...state.path, i] });
      reached.add(next);
    }
  }
  throw new Error('Unsolvable garden');
}

/** The next legal action from a freshly started challenge or one part way through. */
export function nextWonderAction(w, state, at) {
  const act = (kind) => ({ type: 'wonder', id: w.id, act: kind });
  const step = (to) => hexEquals(at, to) ? { type: 'wait' } : { type: 'move', to };
  if (!state) return act('listen');
  switch (w.country) {
    case 'emberwood': {
      if (state.second && mateNext(w, state) !== hindNext(w, state)) return step(w.at);
      const aim = hexNeighbor(w.at, hindNext(w, state));
      return step(hexDistance(at, aim) > 1 ? w.at : aim);
    }
    case 'drownmoor':
      if (state.second) return act(state.teeth === 1 ? 'toll' : state.links > state.right ? 'haulRight' : 'haul');
      if (state.links >= chainLength(w)) throw new Error('Bell should be up');
      return act(state.teeth === 1 ? 'toll' : 'haul');
    case 'barrowdowns': return { ...act('ring'), note: bellAnswer(w, state.second)[state.rung] };
    case 'ashlands': {
      const panes = glassPanes(w);
      if (state.second) panes.reverse();
      const aim = panes[state.crossed.length] ?? w.at;
      if (hexDistance(aim, at) > 1) return step(hexNeighbors(at).find((h) => hexDistance(h, aim) === 1));
      return step(aim);
    }
    case 'palereach': {
      const seals = snowSeals(w, state.second);
      const n = state.tracks.length - 1;
      return step(n % 3 === 0 ? seals[n / 3] : w.at);
    }
    case 'gloamwood': return step(hexEquals(at, w.at) ? hexNeighbor(at, growAll(state.caps, state.second)[0]) : w.at);
    default: throw new Error(w.country);
  }
}
