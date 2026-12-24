/** Lantern Isle in 3D: its places by button and by tapping the island, a repair, the pages with a picture of their
 * own, and the ordinary dock when the picture is lost or cannot load.
 *   node tools/browser/check-isle-home.mjs [folder for screenshots]
 * VIEWPORT=390x844 plays one shape, and PART=new, places, tap or flat one of its parts, to run several at once. */
import assert from 'node:assert/strict';
import { startReachPreview } from '../serve.mjs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startAtHarbour } from '../previewReach.js';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { doneBy } from '../../src/systems/homecoming.js';
import { REGIONS } from '../../src/data/archipelago.js';

const turns=createTurnSystem();
const order=(g,id)=>{const r=turns.perform(g,{type:'fleet',id});assert.ok(r.ok,id+' '+r.reason);};
/** At Lantern Isle with `chains` broken and the homecoming already paid. */
function captain(chains,more={}) {
  const g=startAtHarbour('everwake');
  for(const id of ['commission','bells.join']) order(g,id);
  const s=g.ship;
  for(const id of REGIONS.slice(0,chains).flat()) {s.taken.push(id);s.visits.push(id);s.sites.push(id+'.1',id+'.2',id+'.3');}
  Object.assign(s,{chains,...(chains>2?{surfaced:'dived'}:{}),kills:chains*20,miles:chains*90},more);
  g.progress.reach=doneBy(s);
  return g;
}
const shots=process.argv[2],only=process.env.VIEWPORT,part=process.env.PART,plays=id=>!part || part===id;
const s=await startSession();
const {server,url}=await startReachPreview();
// (The first shows everything from the start. A new captain is taught.)
const taught=await startReachPreview({teach:true});
const wait=async(expr,why=expr)=>assert.ok(await s.until(()=>s.ev(expr),40000),why);
const load=async (game,address=url)=>{
  if(game) await s.ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(JSON.stringify(serializeGame(game)))+")");
  await s.send('Page.navigate',{url:'about:blank'});
  await s.send('Page.navigate',{url:address});
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.wait(900);
};
const at=sel=>s.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e||e.disabled) return null;e.scrollIntoView({block:'nearest'});
  const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  return {x,y,w:r.width,h:r.height,top:e.contains(document.elementFromPoint(x,y))};})()`);
const tap=async sel=>{
  await wait(`!!document.querySelector(${JSON.stringify(sel)}+':not(:disabled)')`);
  const p=await at(sel);
  assert.ok(p.top,sel+' is covered');
  assert.ok(p.w>=38 && p.h>=38,sel+' is '+p.w+'x'+p.h);
  await s.tap(p.x,p.y,true);
  await s.wait(350);
};
const page=()=>s.ev("document.querySelector('#voyage').dataset.page");
const drawn=()=>s.ev("document.querySelector('#voyage').hasAttribute('data-isle')");
const saved=()=>s.ev("JSON.parse(sessionStorage.getItem('everwake.save')).zones.drownedReach.ship");
const open=async()=>{ await tap('.hud-button--sail');await wait("!!document.querySelector('#voyage[open] .fleet-pages > *')"); };
const island=async()=>{ await open();await wait("document.querySelector('#voyage').hasAttribute('data-isle')",'the island is drawn');await s.wait(2600); };
const shot=async name=>{ if(shots) { await s.wait(900);await s.screenshot(shots+'/isle-'+name+'.png'); } };
const fits=async()=>{
  assert.ok(await s.ev("(()=>{const d=document.querySelector('#voyage');return d.scrollWidth<=innerWidth+1 && document.querySelector('.fleet-pages').scrollWidth<=document.querySelector('.fleet-pages').clientWidth+1;})()"),'nothing runs off the side');
  const small=await s.ev("[...document.querySelectorAll('#voyage .fleet-menu *, #voyage .isle-view *')].filter(e=>e.checkVisibility() && e.childElementCount===0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.textContent)");
  assert.deepEqual(small,[],'letters under twelve pixels');
};
/** Where on the picture the island answers with `name`, tried outwards from `near` (shares of the picture). The name
 * follows the pointer a frame or more late, so a point has to keep its answer. To either side there may be a gap, as
 * between a hull's ribs, but no other building: a finger is not that fine. */
async function find(name,near) {
  const r=await s.ev("(()=>{const r=document.querySelector('.isle-model').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()");
  const point=async(x,y,frames)=>{
    await s.mouse('mouseMoved',x,y,{});
    for(let i=0;i<frames;i++) await s.frame();
    return s.ev("(()=>{const t=document.querySelector('.isle-tip');return t.hidden?'':t.textContent;})()");
  };
  const all=[];
  for(let j=1;j<14;j++) for(let i=1;i<18;i++) all.push([i/18,j/14]);
  const far=([x,y])=>Math.hypot((x-near[0])*r.w,(y-near[1])*r.h);
  all.sort((p,q)=>far(p)-far(q));
  // (On a busy computer the name can be later still: then once more, slower.)
  for(const frames of [2,8]) for(const [i,j] of all) {
    // (A touch lands on a whole pixel.)
    const x=Math.round(r.x+r.w*i),y=Math.round(r.y+r.h*j);
    if(await point(x,y,frames)!==name || await point(x,y,10)!==name) continue;
    const beside=[await point(x-5,y,10),await point(x+5,y,10)];
    if(beside.every(to=>!to || to===name)) return [x,y];
  }
  assert.fail(name+' can be pointed at on the island');
}

try {
  const shapes=VIEWPORTS.filter(v=>['390x844','320x640','844x390','1280x800'].includes(v.w+'x'+v.h));
  for(const [w,h] of [[390,844],[320,640],[844,390],[1280,800]]) {
    const name=w+'x'+h;
    if(only && only!==name) continue;
    await s.setViewport({...(shapes.find(v=>v.w===w && v.h===h) ?? VIEWPORTS[2]),w,h});

    // A new captain, taught as a player is: a ship to choose and a course, with the island behind them. A ruin can be looked at.
    if(plays('new')) {
    await s.send('Page.navigate',{url:taught.url});
    await wait("!!document.querySelector('.hud-button--sail')");
    await load(captain(0,{kills:0,miles:0}),taught.url);
    await island();
    assert.equal(await page(),'deck');
    assert.deepEqual(await s.ev("[...document.querySelectorAll('.isle-place')].map(b=>b.dataset.place)"),['boat','chart','fire']);
    await fits();
    const lit=await at('#voyage .fleet-pages .coast-course');
    assert.ok(lit?.top,'the lit order is in sight on the first visit');
    await shot(name+'-new');
    const ruin=await find('Workshop',[.68,.45]);
    await s.tap(...ruin,true);
    await s.wait(500);
    assert.equal(await page(),'isle-forge');
    await fits();
    await shot(name+'-ruin');

    // Home with the first chain broken: the page says at its head that the island can be mended, and leads there.
    await load(captain(1,{bank:42}),taught.url);
    await island();
    assert.ok((await at('.isle-news'))?.top,'the news of the repairs is in sight');
    await fits();
    await shot(name+'-first-chain');
    await tap('.isle-news');
    assert.equal(await page(),'harbour');
    await tap('.isle-place[data-place=refuge]');
    await shot(name+'-short');
    }
    if(part==='new' || part==='flat') { console.log('ok',name,part);continue; }

    await s.send('Page.navigate',{url});
    await wait("!!document.querySelector('.hud-button--sail')");
    // Three chains, a purse, and one building half mended.
    await load(captain(3,{bank:900,pearls:80,harbour:{refuge:1,beacon:1,forge:1}}));
    await island();
    if(plays('places')) {
    assert.equal(await s.ev("document.querySelectorAll('.isle-place').length"),7);
    await shot(name+'-home');
    for(const place of ['yard','forge','chart','beacon','refuge','fire','boat']) {
      await tap(`.isle-place[data-place=${place}]`);
      assert.equal(await s.ev("document.querySelector('.isle-place[aria-current]')?.dataset.place"),place);
      await fits();
      if(name==='390x844' || place==='chart') { await s.wait(900);await shot(name+'-'+place); }
    }

    // A repair at the shipyard is one order, and the building's card moves on.
    const before=await saved();
    await tap('.isle-place[data-place=yard]');
    await tap('[data-order="build.yard"]');
    const after=await saved();
    assert.deepEqual([after.harbour.yard,after.bank],[1,before.bank-100]);
    assert.equal(await page(),'isle-yard');
    await shot(name+'-mended');

    // Hulls need the old picture, to turn the ship. The island is there again after it.
    await tap('.page-tabs [data-tab=ships]');
    assert.equal(await page(),'ships');
    assert.equal(await drawn(),false);
    await tap('.isle-place[data-place=fire]');
    await wait("document.querySelector('#voyage').hasAttribute('data-isle')");

    if(await s.ev("!document.querySelector('.isle-reset').hidden")) await tap('.isle-reset');
    await tap('.isle-place[data-place=boat]');
    await s.wait(900);
    await s.ev("document.querySelector('[data-close]').click()");
    await s.wait(500);
    // Nothing of a closed dock stays behind: its page alone is over two hundred nodes.
    if(name==='1280x800') {
      const nodes=[];
      for(let i=0;i<4;i++) {
        await open();
        await wait("document.querySelector('#voyage').hasAttribute('data-isle')",'the island is drawn');
        await s.ev("document.querySelector('#voyage [data-close]').click()");
        await s.wait(500);
        await s.send('HeapProfiler.collectGarbage');
        nodes.push((await s.send('Memory.getDOMCounters')).result.nodes);
      }
      assert.ok(nodes[3]-nodes[1]<150,'closed docks are let go: '+nodes+' nodes');
    }
    await island();
    }
    if(part==='places') { console.log('ok',name,part);continue; }

    // The same places by tapping the island.
    const yard=await find('Shipyard',[.72,.65]);
    await s.tap(...yard,true);
    await s.wait(500);
    assert.equal(await s.ev("document.querySelector('.isle-place[aria-current]').dataset.place"),'yard');

    // Losing the picture leaves the ordinary dock, with every page on it.
    await s.ev("(window.__gone=document.querySelector('.isle-model').getContext('webgl2').getExtension('WEBGL_lose_context')).loseContext()");
    await wait("!document.querySelector('.isle-place')",'the ordinary tabs come back');
    assert.equal(await drawn(),false);
    assert.ok(await s.ev("document.querySelectorAll('#voyage .fleet-menu nav button').length>=5"));
    await tap('#voyage [data-tab=harbour]');
    assert.equal(await page(),'harbour');
    await shot(name+'-lost');
    // And it comes back with the picture.
    await s.ev('window.__gone.restoreContext()');
    await wait("!!document.querySelector('.isle-place') && document.querySelector('#voyage').hasAttribute('data-isle')",'the island comes back');
    assert.equal(await page(),'harbour');
    // The page is drawn again as the picture comes or goes. A button held down at that moment still counts.
    const held=await at('.isle-place[data-place=fire]');
    await s.mouse('mousePressed',held.x,held.y,{clickCount:1});
    await s.ev('window.__gone.loseContext()');
    await s.wait(400);
    await s.mouse('mouseReleased',held.x,held.y,{clickCount:1});
    await wait("document.querySelector('#voyage').dataset.page==='log'",'a press outlasts the picture');
    await wait("!document.querySelector('.isle-place')",'and then the ordinary tabs come');
    console.log('ok',name,part ?? '');
  }

  // Without 3D it is never asked for.
  if(!only && plays('flat')) {
    await s.send('Page.navigate',{url});
    await wait("!!document.querySelector('.hud-button--sail')");
    await load(captain(3),url+(url.includes('?')?'&':'?')+'view=flat');
    await open();
    assert.equal(await s.ev("document.querySelectorAll('.isle-place, .isle-view').length"),0);
    console.log('ok flat view');
  }
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
} catch(e) {
  await shot('error');
  console.error(s.logs.slice(-6));
  throw e;
} finally {
  await s.close();
  server.close();
  taught.server.close();
}
