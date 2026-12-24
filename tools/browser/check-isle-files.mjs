/** Lantern Isle in 3D from the built playtest (tools/stage-site.mjs), on a server that can be slow, broken or newer than
 * the page: it is fetched ahead on the quay and only there, a cast-off stops that, the ordinary dock stands while its model is on its way, lost, cut
 * short or gone in an update, and ten rounds from the map to the dock, the hulls and a sea battle leave no WebGL context
 * or canvas behind. Needs esbuild (npm ci --ignore-scripts).
 *   node tools/browser/check-isle-files.mjs [folder for screenshots]
 * It builds the site once and plays its parts from it, two at a time, each in a Chrome of its own. PART=early, late,
 * lost or rounds plays that one alone. ROUNDS=2 for a shorter look. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MIME_TYPES, resolveRequestPath } from '../serve.mjs';
import { startAtHarbour } from '../previewReach.js';
import { stage, PLAYTEST_PAGE } from '../stage-site.mjs';
import { createTurnSystem } from '../../src/core/game.js';
import { serializeGame } from '../../src/systems/persistence.js';
import { doneBy } from '../../src/systems/homecoming.js';
import { SAVE_KEY } from '../../src/systems/saveSlot.js';
import { PLAYTEST_PREFIX } from '../../src/systems/playtestSlot.js';
import { REGIONS } from '../../src/data/archipelago.js';
import { startSession, VIEWPORTS } from './cdp.mjs';

const ROUNDS=Number(process.env.ROUNDS??10),shots=process.argv[2],KEY=PLAYTEST_PREFIX+SAVE_KEY;
/** Chrome on Android keeps eight contexts at once. The Pack's portrait and a land battle keep one each once used. */
const MOST=6;

/** At Lantern Isle with one chain broken, or at sea off it. */
function captain(more={},cast=false) {
  const turns=createTurnSystem(),g=startAtHarbour('everwake');
  const order=id=>assert.ok(turns.perform(g,{type:'fleet',id}).ok,id);
  for(const id of ['commission','bells.join']) order(id);
  const s=g.ship;
  for(const id of REGIONS[0]) {s.taken.push(id);s.visits.push(id);s.sites.push(id+'.1',id+'.2',id+'.3');}
  Object.assign(s,{chains:1,kills:20,miles:90,bank:900},more);
  g.progress.reach=doneBy(s);
  if(cast) order('cast');
  return JSON.stringify(serializeGame(g));
}

const PARTS=['early','late','lost','rounds'],part=process.env.PART,built=process.env.ISLE_SITE;
assert.ok(!part || PARTS.includes(part),'PART is one of '+PARTS.join(', '));
const site=built ?? mkdtempSync(join(tmpdir(),'everwake-isle-'));
if(!built) await stage(site);
if(!part) {
  const queue=[...PARTS],port=Number(process.env.EVERWAKE_PORT) || 8137,failed=[];
  await Promise.all([0,1].map(async lane=>{
    for(let id;(id=queue.shift());) {
      const child=spawn(process.execPath,[fileURLToPath(import.meta.url),...process.argv.slice(2)],
        {env:{...process.env,PART:id,ISLE_SITE:site,EVERWAKE_PORT:String(port+lane)},stdio:'inherit'});
      if(await new Promise(r=>child.once('exit',r))!==0) failed.push(id);
    }
  }));
  rmSync(site,{recursive:true,force:true});
  console.log(failed.length?'FAILED: '+failed.join(', '):'All four parts passed: '+PARTS.join(', '));
  process.exit(failed.length?1:0);
}
const asked=[],waiting=[],stopped=[];
let rule=null; // ({ on: RegExp, do: 'hold' | 'gone' | 'cut' | 'half' })
function answer(req,res) {
  const path=req.url.split('?')[0],now=rule?.on.test(path)?rule.do:'';
  asked.push(path);
  if(now==='hold') {
    const go=()=>answer(req,res);
    waiting.push(go);
    // (Given up by the page while it waited.)
    res.once('close',()=>{ if(waiting.includes(go)) stopped.push(path); });
    return;
  }
  let file=resolveRequestPath(site,path==='/'?'/'+PLAYTEST_PAGE:path);
  try { if(now==='gone' || !statSync(file).isFile()) file=null; } catch { file=null; }
  if(!file) { res.writeHead(404,{'Content-Type':'text/html'}).end('<h1>File not found</h1>');return; }
  const body=readFileSync(file),half=body.subarray(0,body.length>>1);
  const head={'Content-Type':MIME_TYPES[extname(file)] || 'application/octet-stream','Cache-Control':'no-store'};
  // `cut`: the connection goes half way. `half`: half of the file, sent as if it were all of it.
  if(now==='cut') { res.writeHead(200,{...head,'Content-Length':body.length});res.write(half,()=>setTimeout(()=>res.destroy(),60)); }
  else res.writeHead(200,head).end(now==='half'?half:body);
}
const release=()=>{ rule=null;for(const go of waiting.splice(0)) go(); };
const server=createServer(answer);
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}/`;
const s=await startSession({chromeArgs:['--enable-precise-memory-info']});

const wait=async(expr,why=expr,ms=60000)=>assert.ok(await s.until(()=>s.ev(expr),ms),why);
const art=()=>asked.filter(p=>p.startsWith('/assets/harbour/')).map(p=>p.split('/').pop().replace(/-[0-9a-f]{10}/,''));
const shot=async name=>{ if(shots) await s.screenshot(join(shots,'isle-files-'+(name==='error'?part+'-':'')+name+'.png')); };
const quiet="!document.querySelector('dialog[open]')",isle="!!document.querySelector('#voyage')?.hasAttribute('data-isle')";
async function tap(sel) {
  await wait(`!!document.querySelector(${JSON.stringify(sel)})`,sel);
  const p=await s.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];})()`);
  await s.tap(p[0],p[1],true);
  await s.wait(300);
}
async function load(save) {
  await s.send('Page.navigate',{url:url+'favicon.svg'});
  await wait(`location.pathname==='/favicon.svg'`);
  await s.ev(`localStorage.setItem(${JSON.stringify(KEY)},${JSON.stringify(save)})`);
  asked.length=0;
  await s.send('Page.navigate',{url});
  await wait(`!!document.querySelector('.hud-button--sail, .hud-button--sail-route, #trail .trail__target') && ${quiet}`,'the game',180000);
  await s.wait(700);
}
const open=async()=>{ await tap('.hud-button--sail');await wait("!!document.querySelector('#voyage[open] .fleet-pages > *')"); };
const shut=async()=>{ await s.ev("document.querySelector('#voyage [data-close]').click()");await wait("!document.querySelector('#voyage')");await s.wait(300); };
const ship=async()=>JSON.parse(await s.ev(`localStorage.getItem(${JSON.stringify(KEY)})`)).zones.drownedReach.ship;
const placed=()=>s.ev("JSON.stringify([...document.querySelectorAll('.isle-place, .page-tabs button, .fleet-pages [data-order]')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)];}))");
/** Anything that went wrong but the files the server was told to lose. */
function clean(why) {
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l) && !/Failed to load resource/.test(l)),[],why);
  s.logs.length=0;
}

/** The dock as it is without 3D: its own tabs, the ship on the water, every page, and an order that is obeyed. */
async function ordinary(why) {
  await wait("!document.querySelector('.isle-place')",why+': the ordinary tabs');
  assert.equal(await s.ev(isle),false,why);
  assert.ok(await s.ev("[...document.querySelectorAll('#voyage .sea-scene > canvas')].every(c=>c.checkVisibility() && c.width>50)"),why+': the ship is drawn');
  const tabs=await s.ev("document.querySelectorAll('#voyage .fleet-menu nav button').length");
  assert.ok(tabs>=4,why+': '+tabs+' tabs');
  for(let i=0;i<tabs;i++) {
    await s.ev(`document.querySelectorAll('#voyage .fleet-menu nav button')[${i}].click()`);
    assert.ok(await s.ev("document.querySelector('#voyage .fleet-pages').innerText.trim().length>20"),why+': tab '+i);
  }
  await tap('#voyage [data-tab=harbour]');
  const before=(await ship()).harbour?.refuge??0;
  if(!before) {
    await tap('[data-order="build.refuge"]');
    assert.equal((await ship()).harbour?.refuge,1,why+': a repair is an order as ever');
  }
}

/** The contexts that live, and the pixels of all canvases, in the page and the battle's frame. */
const WATCH=`(()=>{
  // (Noted by the page's own function: a note made in the battle's frame would keep the whole frame.)
  if(window===window.top) {
    window.__seen=[];
    window.__note=(canvas,gl)=>{ if(!__seen.some(r=>r.canvas.deref()===canvas)) __seen.push({canvas:new WeakRef(canvas),gl:gl && new WeakRef(gl)}); };
  }
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...a){
    const c=get.call(this,type,...a);
    if(c) window.top.__note(this,/^webgl/.test(type)?c:null);
    return c;
  };
})()`;
async function held() {
  await s.send('HeapProfiler.collectGarbage');
  return s.ev(`(()=>{
    let contexts=0,gl=0,flat=0;
    for(const r of __seen) {
      const c=r.canvas.deref(),live=r.gl?.deref();
      if(live && !live.isContextLost()) contexts++;
      if(c) { if(r.gl) gl+=c.width*c.height;else flat+=c.width*c.height; }
    }
    return {contexts,gl:Math.round(gl/1000),flat:Math.round(flat/1000),heap:Math.round(performance.memory.usedJSHeapSize/1048576)};
  })()`);
}

try {
  await s.setViewport({...VIEWPORTS[2],dpr:2});
  await s.send('Page.addScriptToEvaluateOnNewDocument',{source:WATCH});

  // At sea nothing of it is asked for.
  if(part==='early') {
    await load(captain({},true));
    await s.wait(2500);
    assert.deepEqual(art(),[],'nothing of the island is fetched away from it');
    console.log('ok at sea nothing is fetched');

    // On the quay it is fetched ahead, once, with no press and no canvas for it.
    await load(captain());
    assert.ok(await s.until(()=>art().length>=2,20000),'fetched on the quay: '+art());
    await s.wait(1500);
    assert.deepEqual(art().sort(),['horizon.webp','isle.glb.gz']);
    await open();
    await wait(isle,'the island');
    assert.equal(art().filter(f=>f==='isle.glb.gz').length,1,'the dock uses what was fetched');
    clean('fetched ahead');
    console.log('ok fetched ahead on the quay');

    // Still on its way when the ship casts off: it is given up, and not asked for at sea.
    rule={on:/harbour\/isle-/,do:'hold'};
    await load(captain());
    assert.ok(await s.until(()=>waiting.length,20000),'it has been asked for');
    assert.deepEqual(stopped,[]);
    await tap('.hud-button--cast');
    await wait("!!document.querySelector('#app[data-at-sea]')");
    assert.ok(await s.until(()=>stopped.length,10000),'given up at cast-off');
    const then=art().length;
    await s.wait(2000);
    assert.equal(art().length,then,'not asked for at sea');
    release();
    await s.wait(500);
    clean('cast off');
    console.log('ok a cast-off stops it');
  }

  if(part==='late') {
    // The model on its way: the places are there and the ship is in the picture. It comes, and nothing moves.
    rule={on:/harbour\/isle-/,do:'hold'};
    await load(captain());
    await open();
    await s.wait(1200);
    assert.equal(await s.ev(isle),false);
    assert.ok(await s.ev("document.querySelectorAll('.isle-place').length>=5"),'the places can be used at once');
    await tap('.isle-place[data-place=yard]');
    const page=await s.ev("document.querySelector('#voyage').dataset.page"),stood=await placed();
    await shot('waiting');
    release();
    await wait(page==='ships'?"document.querySelector('#voyage').dataset.page==='ships'":isle,'the island comes late');
    await s.wait(900);
    assert.equal(await s.ev("document.querySelector('#voyage').dataset.page"),page,'the page stays');
    assert.equal(await placed(),stood,'no button moves as the island comes');
    await tap('.isle-place[data-place=fire]');
    await wait(isle,'the island');
    assert.ok(await s.until(()=>art().includes('horizon.webp')),'its sky');
    await s.wait(900);
    await shot('late');
    assert.deepEqual([...new Set(art())].sort(),['horizon.webp','isle.glb.gz']);
    assert.equal(art().filter(f=>f==='isle.glb.gz').length,2,'fetched once'); // (counted again as it is answered)
    await shut();
    await open();
    await wait(isle,'the island again');
    assert.equal(art().filter(f=>f==='isle.glb.gz').length,2,'and kept');
    clean('late');
    console.log('ok a model that comes late');

    // It comes only once the dialog has closed: nothing is drawn, and nothing left behind.
    rule={on:/harbour\/isle-/,do:'hold'};
    await load(captain());
    const before=(await held()).contexts;
    await open();
    await s.wait(500);
    await shut();
    release();
    await s.wait(1500);
    assert.equal((await held()).contexts,before,'no context is left');
    clean('after closing');
    console.log('ok a model that comes after the dialog has closed');

    // Its painting is only a background: the island stands without it.
    rule={on:/harbour\/horizon-/,do:'gone'};
    await load(captain());
    await open();
    await wait(isle,'the island without its sky');
    await s.wait(1500);
    await shot('no-sky');
    rule=null;
    clean('no sky');
    console.log('ok no painting');
  }

  if(part==='lost') {
    // It is lost, four ways. The ordinary dock stands, and the island comes the next time the ship's screen opens.
    for(const [how,why] of [['gone','gone in an update'],['cut','cut off half way'],['half','half a file'],['offline','no connection']]) {
      const offline=on=>s.send('Network.emulateNetworkConditions',{offline:on,latency:0,downloadThroughput:-1,uploadThroughput:-1});
      rule={on:/harbour\/isle-/,do:how==='offline'?'hold':how};
      await load(captain());
      // The early fetch fails first, and then the open dock's own. (With no connection that one never gets here.)
      const tries=()=>art().filter(f=>f==='isle.glb.gz').length;
      assert.ok(await s.until(tries,20000),why+': fetched ahead');
      if(how==='offline') {
        // (The switch leaves alone what is under way: the server breaks that off, half way, as Chrome quietly asks again
        // for what broke off before its first byte.)
        await s.send('Network.enable');
        await offline(true);
        rule.do='cut';
        for(const go of waiting.splice(0)) go();
      }
      await s.wait(500);
      const early=tries();
      await open();
      await ordinary(why);
      if(how!=='offline') assert.equal(tries(),early+1,why+': the dock asks once more');
      await shot(how);
      await shut();
      if(how==='offline') await offline(false);
      rule=null;
      await open();
      await wait(isle,why+': the island on the next visit');
      clean(why);
      console.log('ok '+why);
    }
  }

  if(part==='rounds') {
    // Round and round: map, dock, hulls, dock, a battle at sea, home.
    await load(captain());
    const rounds=[];
    let peak=0;
    const look=async()=>{ const h=await held();peak=Math.max(peak,h.contexts);return h; };
    for(let i=0;i<ROUNDS;i++) {
      await open();
      await wait(isle,'round '+i+': the island');
      await s.wait(500);
      const dock=await look();
      await tap('.isle-place[data-place=yard]');
      if(await s.ev("document.querySelector('#voyage').dataset.page")!=='ships') await tap('.page-tabs [data-tab=ships]');
      await wait('!'+isle,'round '+i+': the hulls');
      await s.wait(700);
      await look();
      await tap('.isle-place[data-place=fire]');
      await wait(isle,'round '+i+': the island after the hulls');
      await shut();
      await tap('.hud-button--cast');
      await wait("!!document.querySelector('#app[data-at-sea]')");
      await s.wait(500);
      await tap('#trail .trail__target');
      await tap('.hud-button--sail-route');
      await wait("!!document.querySelector('#crew-orders')",'round '+i+': a battle',90000);
      await wait("(()=>{const d=document.querySelector('#crew-orders')?.contentDocument;return !!d?.querySelector('#loading[hidden]') && !!d.querySelector('#hand button');})()",'round '+i+': its cards');
      await s.wait(600);
      await look();
      await s.ev("(()=>{const {orders}=document.querySelector('#crew-orders');orders.run('flee');orders.close();})()");
      await s.wait(900);
      if(!await s.ev(quiet)) await shut();
      await wait(quiet,'round '+i+': the map');
      await s.wait(300);
      const map=await look();
      rounds.push({dock,map});
      console.log(`   round ${i+1}: at the dock ${JSON.stringify(dock)}, on the map ${JSON.stringify(map)}`);
    }
    // (The first round makes what is kept from then on.)
    const [first,second]=[rounds[0],rounds.at(-1)];
    for(const at of ['dock','map']) assert.equal(second[at].contexts,first[at].contexts,'contexts at the '+at);
    if(ROUNDS>2) {
      const settled=rounds[1];
      for(const at of ['dock','map']) for(const kind of ['gl','flat'])
        assert.ok(second[at][kind]<=settled[at][kind]*1.02+10,`${kind} canvases at the ${at}: ${settled[at][kind]} to ${second[at][kind]} thousand pixels`);
      assert.ok(second.map.heap<=settled.map.heap+12,`memory of the page: ${settled.map.heap} to ${second.map.heap} MB`);
    }
    assert.ok(peak<=MOST,peak+' contexts at once');
    assert.deepEqual(s.logs.filter(l=>/too many active WebGL|CONTEXT_LOST/i.test(l)),[]);
    clean('rounds');
    console.log(`ok ${ROUNDS} rounds, at most ${peak} contexts at once`);
  }
} catch(e) {
  await shot('error');
  console.error(s.logs.slice(-6),art());
  throw e;
} finally {
  await s.close();
  server.closeAllConnections();
  server.close();
  if(!built) rmSync(site,{recursive:true,force:true});
}
