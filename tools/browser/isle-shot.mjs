/**
 * node tools/browser/isle-shot.mjs <folder> [state,state] [look,look] [viewport,viewport] [--hull=n] [--quality=tier]
 * Stills of Lantern Isle by itself (isle.html), standing still, at the sizes the ship's dialog gives it, and all of
 * them on one sheet (sheet.png).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { startSession } from './cdp.mjs';

const flags = process.argv.slice(2).filter((a) => a.startsWith('--')), args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const [folder = 'shots/isle', states = 'ruin,mended,whole,lamp', looks = 'home', sizes = '390x844'] = args;
mkdirSync(folder, { recursive: true });
const s = await startSession(), taken = [];
try {
  await s.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const size of sizes.split(',')) {
    const [w, h] = size.split('x').map(Number);
    await s.setViewport({ w, h, dpr: w < 1000 ? 2 : 1, mobile: w < 1000 });
    for (const state of states.split(',')) for (const look of looks.split(',')) {
      const query = [`state=${state}`, look !== 'home' && `look=${look}`, ...flags.map((f) => f.slice(2))].filter(Boolean).join('&');
      await s.send('Page.navigate', { url: `${s.appUrl}tools/browser/isle.html?${query}` });
      if (!await s.until(() => s.ev(`window.isle?.log.some((l) => l === 'ready' || l === 'lost')`), 15000)) console.log('not ready', query, await s.ev('window.isle?.log'));
      await s.wait(250);
      await s.frame();
      const clip = await s.ev(`(() => { const { x, y, width, height } = document.querySelector('.view').getBoundingClientRect(); return { x, y, width, height, scale: 1 }; })()`);
      const name = `${size}-${state}-${look}${flags.map((f) => f.slice(1).replace('=', '')).join('')}`;
      const { data } = (await s.send('Page.captureScreenshot', { format: 'png', clip })).result;
      writeFileSync(`${folder}/${name}.png`, Buffer.from(data, 'base64'));
      taken.push(`<figure style="margin:0;width:${Math.min(400, clip.width)}px"><img style="width:100%;display:block" src="data:image/png;base64,${data}">${name}</figure>`);
    }
  }
  // The sheet, four across.
  await s.setViewport({ w: 1640, h: 900, dpr: 1, mobile: false });
  await s.send('Page.navigate', { url: 'about:blank' });
  const { frameTree } = (await s.send('Page.getFrameTree')).result;
  await s.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<body style="margin:8px;background:#222;color:#fff;font:13px system-ui;display:flex;flex-wrap:wrap;gap:8px">${taken.join('')}` });
  await s.wait(300);
  const tall = await s.ev('document.documentElement.scrollHeight');
  await s.setViewport({ w: 1640, h: tall, dpr: 1, mobile: false });
  await s.frame();
  await s.screenshot(`${folder}/sheet.png`);
} finally {
  const said = s.logs.filter((l) => !/^LOG info/.test(l));
  if (said.length) console.log([...new Set(said)].slice(0, 12).join('\n'));
  await s.close();
}
