/** Saving, as a player meets it: a full storage said in full on every
 * screen, two tabs of one game, a voyage an update has changed or broken,
 * and the public game holding a voyage it can't open.
 *
 *   npm run check:saves [folder for screenshots] */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';

const saved=name=>gunzipSync(readFileSync(new URL('../../tests/fixtures/reach/2026-12-24-'+name+'.json.gz',import.meta.url))).toString();
const js=JSON.stringify;
const s=await startSession();
const {server,url:link}=await startReachPreview();
const url=link+(link.includes('?')?'&':'?')+'view=flat';
const phones=[{name:'390',w:390,h:844},{name:'320',w:320,h:640},{name:'844',w:844,h:390}];
const size=p=>s.setViewport({...VIEWPORTS[2],...p,dpr:2});
const wait=async (expr,what=expr)=>assert.ok(await s.until(()=>s.ev(expr),60000),what);
const click=async sel=>assert.ok(await s.click(sel),sel);
const shot=async name=>{await s.wait(700);if(process.argv[2]) await s.screenshot(join(process.argv[2],name+'.png'));};
const open=sel=>`!!document.querySelector('${sel}')?.open`;
const stored=(key='everwake.save',where='sessionStorage')=>s.ev(`${where}.getItem(${js(key)})`);
const put=(text,where='sessionStorage')=>s.ev(`(window.write??Storage.prototype.setItem).call(${where},'everwake.save',${js(text)})`);
const breakStorage="window.write=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError');}";
const change=(text,f)=>{const d=JSON.parse(text);f(d);return js(d);};
let first=true;
async function load(text) {
  if(first) {await s.send('Page.navigate',{url});await wait("!!document.getElementById('seed-text')?.textContent");first=false;}
  await put(text);
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
  await wait("!!document.getElementById('seed-text')?.textContent && !document.getElementById('start-dialog').open",'the game is up');
}
/** All of an element's text is on the screen, uncut, and nothing lies over it. */
const readable=sel=>s.ev(`(()=>{
  const e=document.querySelector(${js(sel)});
  if(!e || !e.textContent) return 'nothing said';
  const r=document.createRange();r.selectNodeContents(e);
  e.style.pointerEvents='auto'; // (the HUD lets taps through to the map)
  if(parseFloat(getComputedStyle(e).fontSize)<12) return 'small';
  for(const b of r.getClientRects()) {
    if(b.left<0 || b.top<0 || b.right>innerWidth+.5 || b.bottom>innerHeight+.5) return 'off the screen';
    for(const x of [b.left+2,(b.left+b.right)/2,b.right-2]) {
      const top=document.elementFromPoint(x,b.top+b.height/2);
      if(top!==e && !e.contains(top) && !top?.contains(e)) return 'under '+(top?.id||top?.className);
    }
  }
  return e.scrollWidth>e.clientWidth+1?'cut off':'';
})()`);
/** Every button of an open dialog can be pressed: in view, 44px high, and on top. */
const pressable=sel=>s.ev(`[...document.querySelectorAll('${sel} button')].filter(b=>!b.hidden && b.offsetParent).filter(b=>{
  b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();
  return r.height<43.5 || r.top<0 || r.bottom>innerHeight || !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
}).map(b=>b.textContent).join()`);

try {
  await size(phones[0]);
  await s.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});

  // ---- storage is full: on the map, in the ship's orders and the Log
  // A voyage from before its chains were paid for: told once, and paid once.
  const unpaid=saved('harbour'),insight=text=>JSON.parse(text).progress.insight;
  await load(unpaid);
  await wait(open('#confirm-dialog'),'what the chains were worth');
  assert.match(await s.ev("document.getElementById('confirm-dialog').innerText"),/\+240 insight for 6 broken chains\./);
  assert.equal(await pressable('#confirm-dialog'),'');
  await shot('paid');
  await click('#confirm-ok');
  await wait("!document.querySelector('dialog[open]')");
  // (Its first cast-off now would meet the Leviathan: check-surfacing.mjs.)
  const harbour=change(unpaid,d=>{
    d.progress.reach={chains:6,leviathan:false};
    d.progress.insight+=240;
    d.zones.drownedReach.ship.surfaced='dived';
    delete d.zones.drownedReach.ship.stations; // (paid back, with a word about it)
  });
  await load(harbour);
  assert.equal(insight(await stored()),insight(unpaid)+240);
  assert.ok(await s.ev("!document.querySelector('dialog[open]')"),'a voyage that fits is loaded without a word');
  await s.ev(breakStorage);
  await click('.hud-button--cast');
  await wait("!!document.querySelector('#app[data-at-sea]') && !!document.getElementById('save-warning').textContent",'the warning');
  for(const p of phones) {
    await size(p);await s.wait(500);
    assert.equal(await readable('#save-warning'),'','the map’s warning at '+p.name);
    await shot('full-map-'+p.name);
  }
  await size(phones[0]);
  await click('[data-helm=deck]');
  await wait("!!document.querySelector('#voyage[open] .save-alert')");
  for(const p of phones) {
    await size(p);await s.wait(500);
    assert.equal(await readable('#voyage .save-alert'),'','the ship’s orders at '+p.name);
    await shot('full-orders-'+p.name);
  }
  await size(phones[0]);
  await click('#voyage [data-tab=log]');
  await click('#voyage [data-tab=record]');
  await wait("/^Not saved: browser storage is full/.test(document.querySelector('#voyage .save-line')?.textContent)",'the Log says so too');

  // ---- in a sea fight and in one ashore
  // (Its foe has changed since, so the fight starts over, and says so first.)
  await load(saved('early'));
  // (Saved under the old fight rules, so it starts over, and says so first.)
  await wait(open('#confirm-dialog'),'word of the new rules');
  assert.match(await s.ev("document.getElementById('confirm-dialog').innerText"),/This fight starts over/);
  await click('#confirm-ok');
  await wait("!!document.querySelector('#crew-orders') && !document.querySelector('#orders-shell > button')",'the sea fight');
  assert.ok(await s.ev("!document.querySelector('.save-alert')"));
  await s.ev(breakStorage);
  await s.ev("document.querySelector('#crew-orders').orders.run('play',{slots:[null,null,null,null],keep:null})");
  await wait("!!document.querySelector('#orders-shell .save-alert')");
  for(const p of phones) {
    await size(p);await s.wait(900);
    assert.equal(await readable('#orders-shell .save-alert'),'','the sea fight at '+p.name);
    assert.ok(await s.ev("Math.abs(document.querySelector('#crew-orders').getBoundingClientRect().bottom-innerHeight)<1.5"),'the fight keeps the rest of the screen');
    await shot('full-fight-'+p.name);
  }
  await size(phones[0]);
  await load(saved('middle'));
  // (Its station training is paid back, since a card fleet's techniques are free now.)
  await wait(open('#confirm-dialog'),'word of the training');
  assert.match(await s.ev("document.getElementById('confirm-dialog').innerText"),/silver for station training/);
  await click('#confirm-ok');
  await wait(open('#battle-dialog'),'the fight ashore');
  await s.ev(breakStorage);
  await s.settleDialog('#battle-dialog');
  await click('.battle-basic--end');
  await wait("!!document.getElementById('battle-save').textContent");
  for(const p of phones) {
    await size(p);await s.wait(900);
    assert.equal(await readable('#battle-save'),'','the fight ashore at '+p.name);
    await shot('full-ashore-'+p.name);
  }
  await size(phones[0]);

  // ---- two tabs. The other one's save is put where it would write it.
  const other=change(harbour,d=>{d.clock.turn+=40;d.zones.drownedReach.ship.miles+=300;d.savedAt='2026-12-24T14:05:00.000Z';});
  await load(harbour);
  await put(other);
  await click('.hud-button--cast');
  await wait(open('#confirm-dialog'),'the question');
  assert.equal(await stored(),other,'nothing was written');
  await s.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await s.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await s.wait(300);
  assert.ok(await s.ev(open('#confirm-dialog')),'Escape does not answer it');
  for(const p of phones) {
    await size(p);await s.wait(500);
    assert.equal(await pressable('#confirm-dialog'),'','both answers at '+p.name);
    await shot('tabs-'+p.name);
  }
  await size(phones[0]);
  await s.settleDialog('#confirm-dialog');
  await click('#confirm-cancel');
  await wait("!document.getElementById('confirm-dialog').open");
  assert.equal(await stored('everwake.save.other'),other,'the other is put aside');
  assert.equal(JSON.parse(await stored()).zones.drownedReach.ship.shore,null,'this one is saved');
  await put(other);
  await click('[data-helm=rig], #wake-bar button, #home-estimate').catch(()=>{});
  if(!await s.until(()=>s.ev(open('#confirm-dialog')),4000)) {
    await click('[data-helm=deck]');
    await wait("!!document.querySelector('#voyage [data-order=rig]')");
    await click('#voyage [data-order=rig]');
    await wait(open('#confirm-dialog'),'asked again, over the ship’s orders');
  }
  await s.settleDialog('#confirm-dialog');
  await click('#confirm-ok');
  await wait("!document.getElementById('confirm-dialog')?.open && !!document.getElementById('seed-text')?.textContent && !document.getElementById('start-dialog').open",'the other is loaded');
  assert.equal(JSON.parse(await stored()).clock.turn,JSON.parse(other).clock.turn);
  // A reload, a way back through history and a tab with nothing unsaved ask nothing.
  await s.send('Page.reload');
  await wait("!!document.getElementById('seed-text')?.textContent && !document.getElementById('start-dialog').open");
  await s.send('Page.navigate',{url:'about:blank'});
  await s.ev('history.back()');
  await wait("!!document.getElementById('seed-text')?.textContent && !document.getElementById('start-dialog').open");
  await click('.hud-button--cast');
  await wait("!!document.querySelector('#app[data-at-sea]')");
  assert.ok(await s.ev("!document.querySelector('dialog[open]')"),'no question about its own saves');
  const later=change(await stored(),d=>{d.clock.turn+=3;d.savedAt='2026-12-24T15:05:00.000Z';});
  await put(later);
  await s.ev("window.same=true;document.dispatchEvent(new Event('visibilitychange'))");
  await wait("!window.same && !!document.getElementById('seed-text')?.textContent && !document.getElementById('start-dialog').open",'the newer game is loaded');
  assert.ok(await s.ev("!document.querySelector('dialog[open]')"));
  // One from further back was chosen in the other tab. It doesn't take this one's place unasked.
  await put(harbour);
  await s.ev("window.same=true;document.dispatchEvent(new Event('visibilitychange'))");
  await wait(open('#confirm-dialog'),'asked before going back');
  assert.ok(await s.ev('window.same'));
  assert.ok(await s.ev("document.activeElement.id==='confirm-cancel' && !document.getElementById('confirm-ok').matches('.hud-button--primary')"),'and Enter does not go back');
  await shot('tabs-back');
  await s.settleDialog('#confirm-dialog');
  await click('#confirm-cancel');
  await wait("!document.getElementById('confirm-dialog').open");
  assert.equal(JSON.parse(await stored()).clock.turn,JSON.parse(later).clock.turn);

  // ---- an update that changed the ship, and one that lost it
  await load(change(harbour,d=>{const ship=d.zones.drownedReach.ship;ship.hull+=9;ship.parts.push('gyro');}));
  await wait(open('#confirm-dialog'),'what an update changed');
  assert.match(await s.ev("document.getElementById('confirm-dialog').innerText"),/Reach has changed[^]*silver/);
  await shot('changed');
  await click('#confirm-ok');
  await wait("!document.querySelector('dialog[open]')");
  const broken=change(harbour,d=>{d.zones.drownedReach.ship.version=9;});
  await load(broken);
  await wait(open('#confirm-dialog'),'the voyage could not be read');
  assert.equal(await pressable('#confirm-dialog'),'');
  await shot('put-aside');
  await click('#confirm-ok');
  await wait("!document.querySelector('dialog[open]')",'the first land is played on');
  assert.equal(await stored('everwake.save.reach'),broken);
  await click('#seed-button');
  await wait(open('#world-dialog'));
  assert.ok(await s.ev("!document.getElementById('save-backup').hidden"),'and can be downloaded');

  // ---- an import says what it holds and what it replaces
  const file=join(mkdtempSync(join(tmpdir(),'everwake-save-')),'voyage.json');
  writeFileSync(file,saved('middle'));
  await s.settleDialog('#world-dialog');
  await s.send('Page.setInterceptFileChooserDialog',{enabled:true});
  await click('#save-import');
  const {root}=(await s.send('DOM.getDocument')).result;
  const {nodeId}=(await s.send('DOM.querySelector',{nodeId:root.nodeId,selector:'#import-file'})).result;
  await s.send('DOM.setFileInputFiles',{nodeId,files:[file]});
  await wait(open('#confirm-dialog'));
  assert.match(await s.ev("document.getElementById('confirm-dialog').innerText"),/Its voyage: 3 of 6 chains · tide 1 · .* nm/);
  for(const p of phones) {await size(p);await s.wait(400);assert.equal(await pressable('#confirm-dialog'),'','import at '+p.name);await shot('import-'+p.name);}
  await size(phones[0]);

  // ---- the public game
  const reach=js(JSON.parse(harbour).zones.drownedReach);
  await s.openSave('everwake.save',harbour,{url:s.appUrl+'?view=flat&all=1'});
  await wait(open('#confirm-dialog'),'the public game says where the voyage is');
  assert.doesNotMatch(await s.ev("document.getElementById('confirm-dialog').innerText"),/playtest/i);
  await shot('public');
  await click('#confirm-ok');
  await wait("!document.querySelector('dialog[open]')");
  await click('#wait-button');
  await wait(`JSON.parse(localStorage.getItem('everwake.save')).activeZone==='firstLand'`);
  assert.equal(js(JSON.parse(await stored('everwake.save','localStorage')).zones.drownedReach),reach,'the voyage is kept as it was');
  assert.deepEqual(s.logs.filter(l=>/EXC |LOG error/.test(l)),[]);
  console.log('Full storage, two tabs, a changed voyage, a lost one and the public game: all as they should be.');
} catch(error) {
  console.error(await s.ev("document.body?.innerText.slice(0,400)"),s.logs.slice(-6));
  if(process.argv[2]) await s.screenshot(join(process.argv[2],'fail.png'));
  throw error;
} finally {
  await s.close();
  server.close();
}
