/**
 * Build a scene's shaders without holding up the page.
 *
 * three (r150) waits for each shader as soon as it has asked for it, by reading its log and its uniforms: a second and
 * more for a new scene on a first visit. The browser can build them on the side (KHR_parallel_shader_compile). So here
 * three is let ask for all of them twice. The first time it is told that each is done and has no uniforms, and what it
 * made of that is thrown away; the shaders themselves are kept. Once they are ready it asks again and is given those.
 *
 * `objects` are meshes whose materials are not in use yet. The promise is of a function that hands the shaders over, to
 * be called at once; three has them from then on. It is of null where the browser can't do this, or if `wait` (awaited
 * between two looks) says to give up: three then builds them as it always does.
 */
export async function linkAhead(renderer, objects, camera, wait) {
  const gl = renderer.getContext(), side = gl.getExtension('KHR_parallel_shader_compile');
  if (!side) return null;
  const own = Object.getPrototypeOf(gl), programs = [];
  /** Do `act` with some of the context's functions replaced. */
  function posing(as, act) {
    Object.assign(gl, as);
    try { act(); } finally { for (const name in as) delete gl[name]; }
  }
  const ask = () => { for (const o of objects) renderer.compile(o, camera); };
  const nothing = () => {}, none = () => '';
  posing({
    linkProgram(p) { own.linkProgram.call(gl, p); programs.push(p); },
    getProgramInfoLog: none, getShaderInfoLog: none, deleteProgram: nothing,
    getProgramParameter: (p, what) => what === gl.LINK_STATUS ? true : 0,
  }, () => {
    ask();
    for (const o of objects) o.material.dispose();
  });
  while (!gl.isContextLost() && !programs.every((p) => gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR))) if (!await wait()) return null;
  return () => {
    let next = 0;
    // (Asked in the same order, for the same shaders.)
    posing({
      createProgram: () => programs[next++],
      createShader: nothing, shaderSource: nothing, compileShader: nothing, attachShader: nothing, bindAttribLocation: nothing,
      linkProgram: nothing, deleteShader: nothing, getShaderInfoLog: none,
    }, ask);
  };
}
