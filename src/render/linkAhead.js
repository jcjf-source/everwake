/**
 * Build a scene's shaders without holding up the page.
 *
 * three (r150) waits for each shader as soon as it has asked for it, by reading its log and its uniforms: a second and
 * more for a new scene on a first visit. The browser can build them on the side (KHR_parallel_shader_compile). So here
 * three is let ask for all of them twice. The first time it is told that each is done and has no uniforms, nothing is
 * drawn, and what it made of that is thrown away; the shaders themselves are kept. Once they are ready it asks again
 * and is given those.
 */
import { dropCanvas } from './freeCanvas.js';

const nothing = () => {}, none = () => '';
/** Do `act` with some of the context's functions replaced. */
function posing(gl, as, act) {
  Object.assign(gl, as);
  try { act(); } finally { for (const name in as) delete gl[name]; }
}

/**
 * `act` makes three ask for the shaders, by `compile` or by drawing, and lets go again of every material it used.
 * The promise is of a function: it does what it is given, which must ask for the same shaders, and hands them over. A
 * shader that is not the same after all is built there and then. It is of null where the browser can't do this, or if
 * `wait` (awaited between two looks) says to give up: three then builds them as it always does.
 */
export function linkAhead(gl, act, wait) {
  const mine = link(gl, act, wait);
  after(mine);
  return mine;
}
// A new context can't answer its first question until the card is through with what it was asked before, and the page
// would wait for that. So a stage made ahead waits its turn.
let last = Promise.resolve();
const after = (work) => { last = Promise.allSettled([last, work]).then(() => {}); };
async function link(gl, act, wait) {
  const side = gl.getExtension('KHR_parallel_shader_compile');
  if (!side) return null;
  const own = Object.getPrototypeOf(gl), text = new Map(), kept = [];
  /** Functions that remember what each program is made of, in `parts`. */
  const noting = (parts) => ({
    shaderSource(shader, source) { text.set(shader, source); own.shaderSource.call(gl, shader, source); },
    attachShader(program, shader) { parts.set(program, [...parts.get(program) ?? [], shader]); },
  });
  const join = (program, shaders) => {
    for (const shader of shaders) {
      own.compileShader.call(gl, shader);
      own.attachShader.call(gl, program, shader);
    }
    own.linkProgram.call(gl, program);
  };
  const first = new Map();
  posing(gl, {
    ...noting(first), compileShader: nothing,
    linkProgram(program) {
      const shaders = first.get(program);
      join(program, shaders);
      kept.push({ program, made: shaders.map((shader) => text.get(shader)).join() });
    },
    getProgramInfoLog: none, getShaderInfoLog: none, deleteProgram: nothing,
    getProgramParameter: (program, what) => what === gl.LINK_STATUS ? true : 0,
    useProgram: nothing, bufferData: nothing, bufferSubData: nothing,
    drawArrays: nothing, drawElements: nothing, drawArraysInstanced: nothing, drawElementsInstanced: nothing,
  }, act);
  while (!gl.isContextLost() && !kept.every(({ program }) => gl.getProgramParameter(program, side.COMPLETION_STATUS_KHR))) if (!await wait()) return null;
  return (again) => {
    const second = new Map();
    let next = 0;
    posing(gl, {
      ...noting(second), compileShader: nothing, getShaderInfoLog: none,
      createProgram: () => kept[next++]?.program ?? own.createProgram.call(gl),
      linkProgram(program) {
        const shaders = second.get(program), made = kept.find((it) => it.program === program)?.made;
        if (made === shaders.map((shader) => text.get(shader)).join()) return;
        for (const shader of gl.getAttachedShaders(program) ?? []) gl.detachShader(program, shader);
        join(program, shaders);
      },
    }, again);
  };
}

/**
 * A stage of the game's own that draws on a canvas nobody has seen yet, made that way. `build()` makes it on the canvas
 * of `context` and `draw(stage)` draws it as it is first to be seen; `stage.strike()` lets go of all but the canvas.
 * Null, with the canvas done for, if it can't be made ahead or `wait` says it is no longer wanted.
 */
export function stageAhead(context, build, draw, wait) {
  const turn = last, mine = stage(turn, context, build, draw, wait);
  after(mine.then(() => drawn(context)));
  return mine;
}
/** Until the card has done all it was asked to on this context, or two seconds. */
async function drawn(gl) {
  if (!gl.fenceSync || gl.isContextLost()) return;
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  for (let i = 0; i < 100 && !gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await new Promise((r) => setTimeout(r, 20));
  gl.deleteSync(mark);
}
async function stage(turn, context, build, draw, wait) {
  let made = null;
  try {
    // (The page is drawn first: the trial takes some tens of milliseconds of its own.)
    await turn;
    if (!await wait()) throw null;
    const hand = await link(context, () => {
      const trial = build();
      draw(trial);
      trial.strike();
    }, wait);
    if (hand && !context.isContextLost()) hand(() => { made = build(); draw(made); });
  } catch (error) {
    if (error) console.warn('Could not build a scene ahead of time.', error);
    made = null;
  }
  if (!made) dropCanvas(context.canvas);
  return made;
}
