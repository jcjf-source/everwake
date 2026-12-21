/** Render one still per landing for browsers without WebGL.
 * Run after changing the stair art with node tools/browser/bake-descent.mjs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { startSession, REPO } from './cdp.mjs';
import { STAIR_LANDINGS } from '../../src/data/events/pass.js';

const folder = join(REPO, 'assets/descent');
const s = await startSession();
try {
  await s.setViewport({ w: 1440, h: 960, mobile: false, dpr: 1 });
  await s.send('Page.navigate', { url: s.appUrl + 'tools/descent.html' });
  assert.ok(await s.until(() => s.ev('!!document.querySelector("#descent-walk:enabled")')));
  const names = [...STAIR_LANDINGS.keys(), (STAIR_LANDINGS.length - 1) + '-portrait'];
  const stills = await s.ev(`(async () => {
    const { createStairView } = await import('/src/render/stairView.js');
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:100vw;height:100vh;position:fixed;inset:0';
    document.body.append(canvas);
    const view = createStairView(canvas, { glMaxDpr: 1, antialias: true });
    const frames = Array.from({ length: ${STAIR_LANDINGS.length} }, (_, i) => {
      view.draw(i / ${STAIR_LANDINGS.length - 1}, 0, false);
      return canvas.toDataURL('image/webp', .86);
    });
    canvas.style.width = '780px';
    canvas.style.height = '1480px';
    view.draw(1, 0, false);
    frames.push(canvas.toDataURL('image/webp', .86));
    view.dispose();
    return frames;
  })()`);
  assert.deepEqual(s.logs.filter(l => /EXC |LOG error|THREE.WebGLProgram/.test(l)), []);
  assert.equal(stills.length, names.length);
  mkdirSync(folder, { recursive: true });
  for (const [i, src] of stills.entries()) {
    assert.match(src, /^data:image\/webp;base64,/);
    writeFileSync(join(folder, names[i] + '.webp'), Buffer.from(src.split(',')[1], 'base64'));
  }
} finally {
  await s.close();
}
