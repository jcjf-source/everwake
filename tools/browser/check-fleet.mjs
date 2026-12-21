import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { plan } from '../sim/naval.mjs';
import '../previewReach.js';
import { parseSave } from '../../src/systems/persistence.js';
import { battleChoice } from '../sim/policy.mjs';
import { createCamera, centerOnHex, MIN_ZOOM } from '../../src/render/camera.js';
import { panByTilt,createTiltView } from '../../src/render/tiltView.js';
import { hexToScreen } from '../../src/render/gridView.js';

const s = await startSession();
const { server, url } = await startReachPreview();
const shot = async name => {
  await s.wait(510);
  if (process.argv[2]) await s.screenshot(process.argv[2]+'/fleet-'+name+'.png');
};
const wait = async expr => assert.ok(await s.until(()=>s.ev(expr),18000),expr);
const click = async sel => assert.ok(await s.click(sel),sel);
const tab = id => click('#voyage [data-tab="'+id+'"]');
const order = id => click('#voyage [data-order="'+id+'"]:enabled');
const data = () => s.ev("JSON.parse(sessionStorage.getItem('everwake.save'))?.zones.drownedReach");
async function open() {
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await click('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open].fleet [data-order]')");
}
async function reload() {
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url});
}

async function sailHome() {
  const before=(await data()).ship;
  assert.equal(before.shore,null);
  assert.ok(before.cargo>0);
  if (!before.quiet) await click('#home-estimate');
  // Drag west, then tap the actual island from a distance. Neither
  // an atlas selection nor an order in the ship dialog is needed.
  for(let i=0;i<9 && !await s.ev("document.querySelector('#zoom-out').disabled");i++)
    await click('#zoom-out');
  assert.ok(await s.ev("document.querySelector('#zoom-out').disabled"));
  await click('#recenter');
  const view=VIEWPORTS[0];
  const cam=centerOnHex(createCamera({zoom:MIN_ZOOM}),before.at);
  const dx=480;
  await s.mouse('mousePressed',332,380,{clickCount:1});
  for(let i=1;i<=6;i++) await s.mouse('mouseMoved',332+i*dx/6,380,{buttons:1});
  await s.mouse('mouseReleased',332+dx,380,{clickCount:1});
  await s.frame();
  const loaded=parseSave(await s.ev("sessionStorage.getItem('everwake.save')"));
  assert.ok(loaded.ok,loaded.error);
  const home=loaded.game.world.islands.find(i=>i.id==='harbour');
  const p=hexToScreen(createTiltView(panByTilt(cam,dx,0),view.w,view.h),home.centre);
  await s.tap(p.x,p.y,false);
  await wait("!!document.querySelector('.hud-button--sail-route')");
  assert.match(await s.ev("document.querySelector('#trail strong').textContent"),/Lantern Isle/);
  assert.equal((await data()).ship.miles,before.miles);
  await shot('home-course');
  await click('.hud-button--sail-route');
  await wait("!!document.querySelector('.hud-button--land') && !document.querySelector('dialog[open]')");
  await shot('off-lantern');
  await click('.hud-button--land');
  await wait("!document.querySelector('#app[data-at-sea]') && !!document.querySelector('.hud-button--cast')");
  const after=(await data()).ship;
  assert.equal(after.shore,'harbour');
  assert.equal(after.cargo,0);
  assert.equal(after.bank,before.bank+before.cargo);
  assert.deepEqual(after.slots,before.slots);
  assert.ok(after.miles>before.miles);
  await shot('returned');
}

// The normal land UI owns its cooldowns, targeting and card animation.
// Drive it with the same choices as the campaign simulation and check
// the real save changes after each press. The first sentry fights alone.
async function winShore() {
  let played=0,opts;
  // Focus an order with a real key to resume audio after the reload.
  await s.send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65});
  await s.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65});
  for (let i=0;i<60;i++) {
    const loaded=parseSave(await s.ev("sessionStorage.getItem('everwake.save')"),opts);
    assert.ok(loaded.ok,loaded.error);
    const g=loaded.game;
    if (!g.battle) break;
    opts??={makeWorld:()=>g.world,inactiveZone:g.inactiveZone};
    const a=battleChoice(g,{spend:'free'});
    const sel=a.type==='battlePlay'?'#battle-hand [data-key=card'+a.card+']':
      a.kind==='endTurn'?'#battle-dialog [data-kind=endTurn]':'#battle-bar .battle-act--'+a.kind;
    if (a.type==='battlePlay') played++;
    const pressed=await s.until(()=>s.ev(`(() => {
      const el=document.querySelector(${JSON.stringify(sel)});
      const before=sessionStorage.getItem('everwake.save');
      el?.click();
      return sessionStorage.getItem('everwake.save')!==before;
    })()`),4500);
    assert.ok(pressed,JSON.stringify(a));
  }
  assert.ok(played>0 && (await data()).ship.sites.includes('gulls.1'));
  await wait("!!document.querySelector('#event-dialog[open] #event-options button')");
  await shot('spoils');
  await click('#event-options button[data-option="0"]');
  await wait("!document.querySelector('dialog[open]')");
}
try {
  await s.setViewport(VIEWPORTS[0]);
  await reload();
  await open();
  await shot('quay');
  await tab('locker');
  await click('[data-group="market"]');
  await shot('market');
  await click('[data-slot="oak"]');
  await order('swap.oak.barb');
  assert.deepEqual((await data()).ship.slots,['barb','mist']);
  await click('[data-slot="barb"]');
  await order('swap.barb.oak');
  await order('part.mist');
  assert.equal(await s.ev("document.querySelectorAll('.fleet-slots [data-group=owned]').length"),1);
  await click('.fleet-slots [data-group=owned]');
  await order('part.barb');
  await shot('fittings');
  assert.deepEqual((await data()).ship.slots,['oak','barb']);
  await order('part.barb');
  await order('part.mist');
  await tab('ships');
  await shot('hulls');
  await tab('systems');
  await shot('systems');
  await tab('crew');
  await order('mate.edda');
  assert.equal((await data()).ship.mate,'edda');
  await shot('crew');
  await order('mate.bryn');
  await tab('hone');
  await shot('drill');
  await tab('legends');
  await shot('legends');
  await tab('deck');
  await order('cast');
  await wait("!!document.querySelector('#app[data-at-sea]') && !document.querySelector('dialog[open]')");
  await click('[data-helm=deck]');
  await shot('chart');
  const point=await s.ev(`(() => {
    const rect=document.querySelector('.sea-map canvas').getBoundingClientRect();
    return [rect.x+rect.width/2+45,rect.y+rect.height/2];
  })()`);
  await s.tap(...point,false);
  await wait("!!document.querySelector('#voyage [data-sail]')");
  assert.equal((await data()).ship.miles,0);
  await tab('log');
  await tab('progress');
  await shot('progress');
  await click('.fleet-pages [data-lead]');
  await wait("!!document.querySelector('#voyage [data-sail]')");
  await tab('ports');
  await shot('ports');
  await click('[data-dest=gulls]');
  await shot('course');
  await click('#voyage header [data-close]');
  await wait("!document.querySelector('dialog[open]') && !!document.querySelector('.hud-button--sail-route')");
  assert.equal((await data()).ship.miles,0);
  assert.equal(await s.ev("document.querySelector('#trail strong').textContent"),'Gull Rock');
  await click('[data-helm=deck]');
  await wait("!!document.querySelector('#voyage [data-sail]')");
  await order('rig');
  assert.equal((await data()).ship.quiet,true);
  await shot('quiet');
  await order('rig');
  await tab('view');
  await shot('sail');
  await click('[data-sail]');
  await wait("!!document.querySelector('.hud-button--stop-sail')");
  await shot('offshore');
  await click('.hud-button--stop-sail');
  assert.ok((await data()).ship.course);
  await s.setViewport({...VIEWPORTS[2],dpr:1});
  await shot('phone');
  await click('.hud-button--sail-route');
  await wait("!!document.querySelector('#voyage[open].fleet [data-order=end]')");
  await shot('fight');
  const saved=(await data()).ship;
  assert.ok(saved.battle);
  assert.ok(saved.playtime.sailing>0 && saved.playtime.ashore>0 && !saved.playtime.partial);
  await reload();
  await open();
  assert.deepEqual((await data()).ship,saved);
  await s.setViewport(VIEWPORTS[0]);
  await shot('resumed');
  for(let i=0;i<30 && (await data()).ship.battle;i++) {
    for(const id of plan((await data()).ship,'mixed')) {
      await order(id);
      if (!(await data()).ship.battle) break;
    }
  }
  await shot('victory');
  await tab('prizes');
  await shot('prize');
  await click('[data-pick="double"]');
  await order('claim.0.double.oak');
  assert.deepEqual((await data()).ship.slots,['double','mist']);
  assert.equal((await data()).ship.hull,20);
  await click('#voyage header [data-close]');
  await wait("!document.querySelector('dialog[open]') && !!document.querySelector('.hud-button--land')");
  await shot('moored');
  await click('.hud-button--land');
  await shot('beach');
  await open();
  await shot('island');
  await click('[data-walk="0"]');
  await wait("!!document.querySelector('#voyage[open] [data-order=swear]')");
  await shot('oath');
  await order('swear');
  assert.deepEqual((await data()).ship.sworn,['gulls']);
  await order('withdraw');
  await click('[data-confirm]');
  assert.deepEqual((await data()).ship.sworn,[]);
  await click('[data-walk="1"]');
  await s.wait(1600);
  await wait("!!document.querySelector('#voyage[open] [data-order=\"site.1\"]')");
  await shot('site');
  await order('site.1');
  await shot('battle');
  assert.equal((await data()).ship.raid,'gulls.1');
  await reload();
  await wait("!!document.querySelector('#battle-dialog[open] [data-kind=endTurn]')");
  await s.settleDialog('#start-dialog');
  await shot('restored');
  assert.equal((await data()).ship.raid,'gulls.1');
  await winShore();
  await open();
  await shot('sentry');
  await click('[data-walk="dock"]');
  await wait("!!document.querySelector('#voyage[open] [data-order=cast]')");
  await order('cast');
  await shot('reboarded');
  const timed=(await data()).ship.playtime;
  assert.ok(timed.land>0 && timed.naval>0 && timed.sailing>=saved.playtime.sailing);
  await click('[data-helm=log]');
  await click('.voyage-time summary');
  await shot('time');
  assert.match(await s.ev("document.querySelector('.voyage-time').innerText"),/Land combat/);
  await click('#voyage header [data-close]');
  await wait("!document.querySelector('dialog[open]')");
  await sailHome();
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
  console.log('Shipyard, sailing, blockade, prize, landing, walking, deck victory, spoils, reboarding, both reloads and sailing home to bank cargo passed.');
} catch(e) {
  console.log(await s.ev("document.body.innerText.slice(-1100)"));
  await shot('error');
  throw e;
} finally {
  console.log(s.logs.slice(-12));
  await s.close();
  server.close();
}
