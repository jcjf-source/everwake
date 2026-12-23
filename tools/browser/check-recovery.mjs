/**
 * A save from too old a version (npm run check:recovery): the recovery screen says so, stays in front however often
 * Back is pressed (Android's Back closes dialogs as Escape does), and leads on to a new world with the old save kept.
 * The menu under it is held still, as one picture: moving, its layers took some 200 MB and a tablet drew the screen empty.
 */
import { readFileSync } from 'node:fs';
import { startSession } from './cdp.mjs';

const old = { ...JSON.parse(readFileSync(new URL('../../tests/fixtures/save-v50.json', import.meta.url), 'utf8')), version: 44 };
const text = JSON.stringify(old);
const s = await startSession();
let bad = 0;
const check = (ok, what) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const back = async () => {
  for (const type of ['rawKeyDown', 'keyUp']) await s.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await s.wait(300);
};
/** Would a tap in the middle of button `id` land on it? */
const reach = (id) => s.ev(`(() => { const b = document.getElementById('${id}').getBoundingClientRect();
  return b.width > 0 && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('button')?.id === '${id}'; })()`);

try {
  for (const [name, w, h] of [['tablet', 1024, 560], ['tablet upright', 800, 1220], ['phone', 390, 664], ['phone on its side', 844, 390]]) {
    console.log(name);
    await s.setViewport({ w, h, dpr: 1, mobile: true });
    await s.send('Page.navigate', { url: `${s.appUrl}favicon.svg` });
    await s.wait(300);
    await s.ev(`localStorage.clear(); localStorage.setItem('everwake.save', ${JSON.stringify(text)})`);
    await s.send('Page.navigate', { url: s.appUrl });
    await s.until(() => s.ev(`!!document.getElementById('start-dialog')?.hasAttribute('data-waking')`), 60000);
    await s.tap(w / 2, h * 0.4, true);
    check(await s.until(() => reach('recovery-new'), 5000), 'the recovery screen comes up');
    check(await s.ev(`document.getElementById('recovery-title').textContent.includes('older') && document.getElementById('recovery-retry').hidden`), 'the save is called old, with no Try again');
    await s.wait(1200); // (it has slid in)
    const drawn = await s.drawnLayers(2);
    check(drawn.count > 0 && drawn.count <= 20 && drawn.mb <= 90, `the menu is still under it (${drawn.count} layers, ${drawn.mb} MB)`);
    let held = true;
    for (let i = 0; i < 5; i++) { await back(); held &&= await reach('recovery-new'); }
    check(held, 'it stays in front through five presses of Back');
    await s.click('#recovery-new');
    await s.wait(700);
    check(await reach('newworld-go') && await reach('newworld-back'), 'the new-world screen can be used');
    check(await s.ev(`(() => { const [a, b] = ['newworld-seed', 'newworld-edit'].map((i) => document.getElementById(i).getBoundingClientRect()); return Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 6; })()`), 'the seed and Edit share a row');
    await s.click('#newworld-go');
    await s.wait(600);
    await s.click('#confirm-ok');
    if (await s.until(() => s.ev(`document.getElementById('prologue').open`), 2500)) await s.click('#prologue-skip');
    check(await s.until(() => s.ev(`!document.querySelector('dialog[open]')`), 15000), 'and leads out onto the map');
    check(await s.ev(`Object.values({ ...localStorage }).includes(${JSON.stringify(text)})`), 'with the old save kept');
  }
} finally { await s.close(); }
console.log(bad ? `\n${bad} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
process.exitCode = bad ? 1 : 0;
