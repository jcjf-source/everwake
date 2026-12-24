/**
 * Giving back what a closed view's WebGL canvas holds. Disposing of a renderer frees its textures and buffers, but not
 * the picture itself, every sample of every pixel (up to some 80 MB), nor the context. A phone allows only so many
 * contexts at once (Chrome on Android: eight) and takes back the one longest unused when there is one more; and a canvas
 * taken off the page keeps its own until the browser next tidies its memory, which may be many views later.
 */

/** A canvas that will be drawn on again: the picture goes, the context stays. The next renderer gives it its size back. */
export function restCanvas(canvas) {
  canvas.width = canvas.height = 1;
}

/** A canvas that is done with for good: its context goes at once. (Call it after the renderer's own `dispose`.) */
export function dropCanvas(canvas) {
  restCanvas(canvas);
  const gl = canvas.getContext('webgl2'); // (the one it has; null for a 2D canvas)
  if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
}

/**
 * Keep a model's poses out of the vertex buffers. three r150 sends them twice: as a texture, which WebGL 2 draws from,
 * and as a buffer a pose, which it neither reads nor frees when the geometry is disposed of (the wanderer's are 5.6 MB).
 * Each is emptied as soon as it has been sent. `gl` is the WebGL 2 context the geometry will be drawn in.
 */
export function emptyPoseBuffers(geometry, gl) {
  for (const pose of geometry.morphAttributes.position ?? []) {
    pose.onUpload(() => gl.bufferData(gl.ARRAY_BUFFER, 1, gl.STATIC_DRAW)); // (still bound: three calls this next)
  }
}
