import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { startSession } from '../browser/cdp.mjs';

// Exercise the study itself. No game state, test fixture or saved profile required.
const ids = ['greyhaven', 'watchfire', 'cairn', 'folio', 'orrery'];
const initial = ['', '', 'bench', 'home', ''];
const menu = ['.map-pins', '.fire-options', '.model-dock', '.bookmarks', '.orbit'];
const folder = 'shots/sanctuaries';
const s = await startSession({serverPort: 8193});
const inline = process.argv.includes('--offline');
const capture = process.argv.includes('--capture');
let checks = 0, phone = false, scene;
const check = (ok, why) => { assert.ok(ok, `${scene} ${phone?'phone':'desktop'} · ${why}`); checks++; };
const present = selector => s.ev(`!!document.querySelector(${JSON.stringify(selector)})`);
async function click(selector) {
  const point = await s.ev(`(() => {
    const target = document.querySelector(${JSON.stringify(selector)});
    if (!target) return;
    target.scrollIntoView({block:'nearest',inline:'nearest'});
    const r = target.getBoundingClientRect();
    const x = r.x+r.width/2, y = r.y+r.height/2;
    return {x, y, hit:target.contains(document.elementFromPoint(x,y))};
  })()`);
  check(point?.hit, `clickable ${selector}`);
  await s.tap(point.x,point.y,phone);
}
async function select(i) {
  scene = ids[i];
  await click(`#directions [data-concept=${scene}]`);
  check(await present(`#frame[data-scene=${scene}][data-station="${initial[i]}"]`), 'opened');
}
const inventory = () => s.ev(`Object.fromEntries(Array.from(document.querySelectorAll('#frame [data-resource]'),el=>[el.dataset.resource,Number(el.querySelector('b').textContent)]))`);
const at = async (k, expected) => check((await inventory())[k] === expected, `${k} = ${expected}`);
async function station(i, id) {
  if (await present('#frame .back')) await click('#frame .back');
  await click(`${menu[i]} [data-open=${id}]`);
  check(await present(`#frame[data-station=${id}]`), `opened ${id}`);
}

try {
  if (capture) await mkdir(folder, {recursive:true});
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await s.send('Page.navigate', {url: inline ? pathToFileURL('shots/Everwake-Sanctuaries.html').href : s.appUrl+'tools/sanctuary/index.html'});
  check(await s.until(()=>present('#frame[data-scene]')), 'loaded');
  for (const [w,h] of [[1440,900],[390,844]]) {
    phone = w < h;
    await s.setViewport({w,h,dpr:1,mobile:phone});
    await s.ev('document.fonts.ready.then(()=>true)');
    await s.frame();
    await click('#gallery');
    check(await present('#chooser[open] .comp-grid'), 'comparison opened');
    if (capture && !phone) await s.screenshot(`${folder}/compare.png`);
    await click('#chooser [data-concept=folio]');
    check(await present('#frame[data-scene=folio]'), 'comparison navigation');
    if (phone) {
      await click('.frontispiece');
      await click('.read-again');
      check(!await present('.show-picture'), 'turned the page back');
    }
    for (let i = 0; i < ids.length; i++) {
      await click('#reset');
      await select(i);
      await at('insight',85);
      check(await s.ev(`document.body.scrollHeight<=innerHeight+1 && document.body.scrollWidth<=innerWidth+1`), 'fits viewport');
      check(await s.ev(`Array.from(document.querySelectorAll('.scroll')).every(el=>el.scrollHeight<=el.clientHeight+1)`), 'opening content fits');
      await station(i,'bench');
      if (capture && !phone) await s.screenshot(`${folder}/${scene}-bench.png`);
      await click('[data-buy=garden]');
      await at('wood',3);
      await at('herbs',2);
      check(!await present('[data-buy=garden]'), 'garden only built once');
      if (i===0 || i===2) check(await present('.built-garden'), 'garden placed');
      await station(i,'insight');
      await click('[data-buy=survivor]');
      await at('insight',60);
      await station(i,'kit');
      await click('[data-buy=knife]');
      await at('insight',40);
      await at('wood',2);
      await at('stone',3);
      await station(i,'tent');
      await click('[data-background=Hunter]');
      check(await present('[data-background=Hunter][aria-pressed=true]'), 'background');
      await station(i,'gate');
      await click('[data-stone="2"]');
      check(await present('[data-stone="2"] small'), 'deed shown');
      if (await present('#frame .back')) await click('#frame .back');
      await click('.leave');
      check(await present('#journey[open]'), 'return dialog');
      if (capture && i===0) await s.screenshot(`${folder}/${phone?'phone':'desktop'}-journey.png`);
      await click('[data-act=safe]');
      await at('insight',68);
      await at('herbs',6);
      await at('stone',5);
      await at('wood',5);
      await station(i,'home');
      check((await s.ev(`document.querySelector('.ledger').innerText`)).includes('Herb garden'), 'garden payout');
      if (await present('#frame .back')) await click('#frame .back');
      await click('.leave');
      await click('[data-act=fall]');
      await at('herbs',0);
      await at('wood',0);
      await at('stone',0);
      await at('insight',76);
      await select((i+1)%5);
      await at('insight',76);
      await station((i+1)%5,'bench');
      if (await present('[data-project=garden]')) await click('[data-project=garden]');
      check(!await present('[data-buy=garden]') && await present('.owned'), 'garden persists across scenes after a fall');
      console.log(`Passed ${ids[i]} ${w}×${h}`);
    }
    await click('#reset');
    await click('#expand');
    await click('#restore');
    check(!await present('body.immersive'), 'studio restored');
  }
  check(s.logs.length===0, JSON.stringify(s.logs));
  console.log(`${checks} checks passed. ${inline?'Offline copy':'Local site'}.`);
} catch (error) {
  if (capture) await s.screenshot(`${folder}/failure.png`);
  console.error(s.logs.slice(-3));
  throw error;
} finally {
  await s.close();
}
