/** The ship's screen on a fold and a phone: it fits, and a pinch cannot leave it zoomed in
 * with its right side off the glass (reported by a player on a fold, 2026-12-24). */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';

const s = await startSession();
const { server, url } = await startReachPreview({ stations: true });
const wait = async expr => assert.ok(await s.until(() => s.ev(expr), 90000), expr);
const shot = async name => { if (process.argv[2]) { await s.wait(500); await s.screenshot(`${process.argv[2]}/zoom-${name}.png`); } };
const scale = () => s.ev('visualViewport.scale');
async function pinch(x, y) {
  await s.touch('touchStart', [{ x: x - 40, y }, { x: x + 40, y }]);
  for (let i = 1; i <= 10; i++) { await s.touch('touchMove', [{ x: x - 40 - i * 8, y }, { x: x + 40 + i * 8, y }]); await s.frame(); }
  await s.touch('touchEnd', []);
  await s.wait(300);
}
const problems = [];
try {
  await s.setViewport(VIEWPORTS[5]);
  await s.send('Page.navigate', { url });
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  assert.ok(await s.click('.hud-button--sail'));
  await wait("!!document.querySelector('#voyage[open].fleet [data-order]')");
  for (const v of [VIEWPORTS[5], VIEWPORTS[4], VIEWPORTS[2]]) {
    await s.setViewport(v);
    await s.wait(700);
    const over = await s.ev(`[...document.querySelectorAll('#voyage :is(header,footer,.fleet-menu,.fleet-grid button,header button,nav button)')]
      .filter(e=>e.checkVisibility()).map(e=>[e.className||e.tagName,e.textContent.trim().slice(0,20),e.getBoundingClientRect()])
      .filter(([, ,r])=>r.right>innerWidth+1||r.left<-1).map(([c,t,r])=>c+' "'+t+'" '+Math.round(r.left)+'-'+Math.round(r.right))`);
    if (over.length) problems.push(`${v.name}: off the side: ${over}`);
    await shot(v.name);
    const spots = await s.ev(`['.sea-scene','.fleet-pages','header'].map(q=>{const r=document.querySelector('#voyage '+q).getBoundingClientRect();return [q,r.x+r.width/2,r.y+r.height/2]})`);
    for (const [name, x, y] of spots) {
      await pinch(x, y);
      const now = await scale();
      if (now !== 1) { problems.push(`${v.name}: a pinch on ${name} leaves the page at ${now.toFixed(2)}`); await shot(v.name + '-pinched'); await s.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 }); await s.wait(200); }
    }
  }
  assert.deepEqual(problems, []);
  console.log('ship zoom: fits and holds still under a pinch');
} finally { server.close(); await s.close(); }
