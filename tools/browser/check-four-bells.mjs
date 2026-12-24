/** Play drawn and ship cards with real browser pointer events.
 * node tools/browser/check-four-bells.mjs [--offline] [--flat]
 */
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { startSession } from './cdp.mjs';
import { build } from './mockups/four-bells/standalone.mjs';

const offline=process.argv.includes('--offline'),flat=process.argv.includes('--flat');
const file=offline?pathToFileURL(build()).href:null;
const s=await startSession({serverPort:Number(process.env.EVERWAKE_PORT)||8294});
const {ev,send,frame}=s;
const id=name=>`document.getElementById("${name}")`;
const wait=async expression=>assert.ok(await s.until(()=>ev(expression),25000),expression);
const text=name=>ev(id(name)+'.textContent');
const face=cmd=>'[data-command="'+cmd+'"]';
const at=i=>'[data-slot="'+i+'"]';
const badge=cmd=>ev(`document.querySelector('${face(cmd)} .card-state')?.textContent`);
const beat=i=>'[data-beat="'+i+'"]';
const pin=i=>'[data-bell="'+i+'"]';
const phase=()=>ev(id('game')+'.dataset.phase');
const snap=()=>ev(`['round','crew','numbers','foe','hull','wake','bells','stations'].map(k=>document.getElementById(k).textContent)`);
const hand=()=>ev('[...document.querySelectorAll("#hand .held")].map(el=>el.dataset.card)');
const piles=async(draw,discard)=>assert.deepEqual([await text('drawCount'),await text('discardCount')],[String(draw),String(discard)]);
const settle=async()=>wait('!document.querySelector("#hand").getAnimations({subtree:true}).some(a=>a.playState==="running")');
let touch=false;

async function screen(w,h,mobile=false) {
  touch=mobile;
  await s.setViewport({w,h,dpr:1,mobile});
  await frame();
}
async function motion(allowed) {
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:allowed?'no-preference':'reduce'}]});
}
async function enter(hash='') {
  await send('Page.navigate',{url:'about:blank'});
  await send('Page.navigate',{url:(file??s.appUrl+'tools/browser/mockups/four-bells/')+hash});
  await wait('document.querySelector("#loading")?.hidden && document.querySelectorAll("#hand .held").length===5');
  await ev('document.fonts.ready.then(()=>1)');
  await frame();
  assert.equal(await ev(id('flat')+'.hidden'),!flat);
}
async function locate(selector) {
  if(selector.startsWith('[data-command') || selector.startsWith('[data-card')) await settle();
  const pt=await ev(`(()=>{
    const el=document.querySelector(${JSON.stringify(selector)});
    if(!el||el.disabled) return null;
    if(el.closest('dialog')) el.scrollIntoView({block:'nearest'});
    const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
    return {x,y,ready:el.contains(document.elementFromPoint(x,y))};
  })()`);
  assert.ok(pt?.ready,selector+' '+JSON.stringify(pt));
  return {x:pt.x,y:pt.y};
}
async function tap(selector) {
  const q=await locate(selector);
  await s.tap(q.x,q.y,touch);
  if(touch) await s.wait(75);
}
async function key(key) {
  await send('Input.dispatchKeyEvent',{type:'keyDown',key});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key});
}
async function drag(source,target) {
  const a=await locate(source),b=typeof target==='string'?await locate(target):target(a);
  if(touch) await s.touch('touchStart',[a]);
  else await s.mouse('mousePressed',a.x,a.y,{clickCount:1});
  for(let i=1;i<=5;i++) {
    const x=a.x+(b.x-a.x)*i/5,y=a.y+(b.y-a.y)*i/5;
    // A sub-frame fling suppresses the following tap in Chrome. Move
    // a finger across the board over a quarter second and then release.
    if(touch) {await s.wait(50);await s.touch('touchMove',[{x,y}]);}
    else await s.mouse('mouseMoved',x,y,{buttons:1});
  }
  if(touch) {await s.wait(60);await s.touch('touchEnd',[]);await s.wait(120);}
  else await s.mouse('mouseReleased',b.x,b.y,{clickCount:1});
  await frame();
}
async function forecast(deal,take) {
  assert.equal(await text('numbers'),'Deal '+deal+'Take '+take);
}

try {
  await send('Emulation.setScrollbarsHidden',{hidden:true});
  if(offline) {
    await send('Network.enable');
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  }
  if(flat) await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(id,...args){return id==='webgl2'?null:get.call(this,id,...args)};`});
  await screen(1366,768);
  await motion(true);
  await enter();
  await forecast(0,9);
  assert.equal(await ev('document.querySelectorAll("#steer,#openHelm,[data-course],#repair,#weapon").length'),0);
  assert.equal(await ev('document.querySelectorAll("#shipCards .aboard").length'),4);
  assert.match(await text('arrival'),/Salvo .9/);
  assert.equal(await badge('guns'),'Flooded');
  const beforeSailing=await snap();
  await tap('#trace');
  await wait('document.getElementById("routeLine").textContent.includes("Preview IV")');
  await wait('!document.getElementById("game").classList.contains("tracing")');
  assert.deepEqual(await snap(),beforeSailing);
  await piles(7,0);
  await tap(face('right'));
  await forecast(0,0);
  assert.match(await text('arrival'),/Clear/);
  await tap(face('right'));
  await forecast(0,9);
  const starter=['pump','port','guns','charge','brace'];
  assert.deepEqual(await hand(),starter);
  await piles(7,0);
  await tap('#drawPile');
  assert.equal(await ev('document.querySelectorAll("#catalogue .portrait").length'),7);
  await tap('[data-pile="cards"]');
  assert.equal(await ev('document.querySelectorAll("#catalogue .portrait").length'),12);
  await tap('[data-pile="discard"]');
  assert.match(await text('catalogue'),/empty/);
  await tap('#done');
  await tap(face('iron'));
  assert.match(await text('bells'),/Harpoon/);
  assert.deepEqual(await hand(),starter);
  await tap(face('iron'));
  await drag(face('brace'),'#keep');
  assert.equal(await text('keepLabel'),'Release');
  await tap('#keep');
  await tap('#keep');
  await tap(face('brace'));
  assert.equal(await text('keepLabel'),'Release');
  await tap('#trade');
  await tap(face('brace'));
  await piles(7,0);
  assert.match(await text('announce'),/Release/);
  await tap('#trade');
  await tap(face('charge'));
  assert.deepEqual(await hand(),['pump','port','guns','brace','slip']);
  await piles(6,1);
  assert.ok(await ev(id('trade')+'.disabled'));
  await tap('#discardPile');
  assert.match(await text('catalogue'),/Double charge/);
  await tap('#done');
  await tap('#commit');
  await tap('#skip');
  assert.equal((await hand())[0],'brace');
  await piles(2,5);
  await tap('#back');
  assert.equal(await text('keepLabel'),'Release');
  await piles(6,1);
  await tap('#reset');
  await tap('#retry');
  await piles(7,0);
  await drag(face('charge'),'#discardPile');
  await piles(6,1);
  assert.ok((await hand()).includes('slip'));
  await tap('#reset');
  await tap('#retry');
  await tap('#guide');
  await tap('#got');
  await drag(face('patch'),at(0));
  assert.match(await text('bells'),/Patch/);
  await tap('#clear');
  await tap(face('guns'));
  assert.deepEqual(await hand(),starter);
  assert.match(await text('announce'),/Flooded/);
  await drag(face('pump'),at(0));
  const straight=await locate(pin(3));
  const bend=await locate(face('port'));
  await s.mouse('mouseMoved',bend.x,bend.y,{button:'none'});
  await wait('document.getElementById("arrival").innerText.includes("Clear")');
  assert.ok((await locate(pin(3))).x<straight.x-30);
  assert.equal(await badge('guns'),'III · 17 hit');
  assert.match(await text('inspect'),/Broadside hits for 17 at III/);
  await s.mouse('mouseMoved',6,6,{button:'none'});
  await frame();
  assert.equal(await badge('guns'),'Miss');
  assert.equal(await ev('document.querySelectorAll(".linked").length'),0);
  await forecast(0,9);
  await tap(face('port'));
  assert.match(await badge('guns'),/III . 17 hit/);
  await drag(at(1),at(0));
  await tap(face('guns'));
  assert.deepEqual(await hand(),['charge','brace']);
  await drag(at(0),at(1));
  await drag(at(2),'#hand');
  assert.deepEqual(await hand(),['guns','charge','brace']);
  await tap(face('guns'));
  await forecast(17,0);
  const opening=await snap();
  await tap('#trace');
  await wait('document.querySelector(".visiting") != null');
  await tap(beat(1));
  await wait('document.getElementById("routeLine").textContent.includes("turn left")');
  await tap(beat(2));
  await wait('document.getElementById("routeLine").textContent.includes("17 damage")');
  await tap(beat(3));
  await wait('document.getElementById("routeLine").textContent.includes("Clear")');
  await tap('#trace');
  assert.deepEqual(await snap(),opening);
  await piles(7,0);
  assert.deepEqual(await hand(),['charge','brace']);
  assert.equal(await ev(id('back')+'.disabled'),true);
  await drag(at(1),at(2));
  await forecast(0,9);
  assert.match(await text("hint"),/fire before you turn/);
  await drag(at(2),at(1));
  await forecast(17,0);
  // A ship card and a drawn card can both be moved to a different bell.
  await tap(at(1));
  assert.deepEqual(await hand(),['port','charge','brace']);
  await drag(face('left'),at(1));
  await forecast(0,6);
  assert.match(await text('arrival'),/Bow .6/);
  await drag(at(2),at(3));
  await forecast(14,6);
  await drag(at(1),'#shipCards');
  assert.match(await text('bells'),/Open/);
  await tap('#clear');
  for(const k of ['left','charge','iron','brace']) await tap(face(k));
  await forecast(14,0);
  assert.match(await text('arrival'),/Blocked/);
  assert.match(await text('wake'),/33/);
  assert.equal(await text('crew'),'Crew 0/4 free');
  assert.deepEqual(await hand(),['pump','port','guns']);
  await piles(7,0);
  await tap('#clear');
  for(const k of ['pump','guns','port']) await tap(face(k));
  await forecast(0,9);
  await tap('#commit');
  await tap('#pause');
  const paused=await ev('document.querySelector("#progress").style.width');
  await s.wait(320);
  assert.equal(await ev('document.querySelector("#progress").style.width'),paused);
  await tap('#skip');
  assert.equal(await text('round'),'02');
  assert.equal(await text('hull'),'24 / 36');
  await tap(face('left'));
  assert.match(await text('announce'),/Jammed/);
  await tap(face('patch'));
  await tap(face('left'));
  assert.deepEqual(await ev('[...document.querySelectorAll(".filled .assigned strong")].map(x=>x.textContent)'),['Patch','Tack left']);
  await tap('#back');
  await forecast(0,9);
  await drag(at(1),at(2));
  await forecast(17,0);
  await tap(face('brace'));
  assert.match(await text('announce'),/crew/);
  assert.deepEqual(await hand(),['charge','brace']);
  await tap('#dock');
  await tap('input[value="drill"]');
  await tap('#apply');
  await tap(face('brace'));
  await forecast(20,0);
  assert.equal(await text('crew'),'Crew 0/4 free');
  await tap('#sound');
  await tap('#commit');
  // The film moves at most 150 ms a frame. Software drawing may need a minute or two for it.
  const seen='document.getElementById("round").textContent==="02"';
  assert.ok(await s.until(()=>ev(seen),150000),seen);
  assert.equal(await text('foe'),'26 / 46');
  assert.equal(await text('hull'),'33 / 36');
  await tap('#sound');
  const original=await snap();
  await tap('#replay');
  await tap('#skip');
  assert.deepEqual(await snap(),original);
  await motion(false);
  for(let i=0;i<7 && await phase()==='plot';i++) {
    await tap('#example');
    await tap('#commit');
  }
  assert.equal(await phase(),'over');
  assert.equal(await text('result'),'The corsair sinks');
  await tap('#endReplay');
  await tap('#skip');
  assert.equal(await phase(),'over');
  await tap('#endBack');
  assert.equal(await phase(),'plot');
  await tap('#commit');
  await tap('#claim');
  assert.equal(await ev('document.querySelectorAll("[data-prize]").length'),3);
  await tap('[data-prize="ghost"]');
  assert.equal(await text('round'),'01');
  assert.equal(await text('foe'),'52 / 52');
  assert.equal(await text('duel'),'Duel 2');
  assert.equal((await hand())[0],'ghost');
  await piles(8,0);
  await tap(face('ghost'));
  assert.equal(await text('crew'),'Crew 4/4 free');
  assert.match(await text('bells'),/Ghost tack/);
  await tap('#reset');
  await tap('#fresh');
  const random=await hand();
  assert.equal(new Set(random).size,5);
  await piles(8,0);
  await tap('#reset');
  await tap('#retry');
  assert.deepEqual(await hand(),random);
  console.log('Hand, keep, trade, piles, weapon, repairs, refit, replay, rewind, victory and prizes passed.');

  await screen(390,844,true);
  await enter();
  // Ship cards leave the fan intact. A tap skips to the next open hit.
  await key('q');
  await key('q');
  await key('e');
  await key('e');
  await key('r');
  await key('r');
  await key('h');
  await key('h');
  for(let i=0;i<3;i++) await key('1');
  await forecast(17,0);
  await key('p');
  assert.equal(await text('traceLabel'),'Stop');
  await key('Escape');
  assert.equal(await text('traceLabel'),'Preview');
  assert.deepEqual(await hand(),['charge','brace']);
  await key('k');
  await key('2');
  assert.equal(await text('keepLabel'),'Release');
  await key('t');
  await key('1');
  assert.deepEqual(await hand(),['brace','slip']);
  await piles(6,1);
  await tap('#reset');
  await tap('#restart');
  await piles(7,0);
  for(let i=0;i<4;i++) await tap('#commit');
  assert.equal(await phase(),'over');
  assert.equal(await text('result'),'Lost to the Reach');
  await tap('#again');
  const held=await locate(face('port'));
  await s.touch('touchStart',[held]);
  await s.wait(550);
  assert.equal(await ev('document.querySelector(".held.inspect")?.dataset.card'),'port');
  assert.equal(await ev('Number(getComputedStyle(document.querySelector("#hand")).zIndex)>Number(getComputedStyle(document.querySelector("#shipRack")).zIndex)'),true);
  await s.touch('touchEnd',[]);
  await s.wait(125);
  assert.deepEqual(await hand(),starter);
  await drag(face('brace'),'#keep');
  assert.equal(await text('keepLabel'),'Release');
  await drag(face('charge'),'#discardPile');
  await piles(6,1);
  await drag(face('pump'),pin(0));
  await tap(face('port'));
  await drag(face('guns'),at(2));
  await forecast(17,0);
  const plotted=await snap();
  await tap('#trace');
  await tap(beat(2));
  assert.match(await text('routeLine'),/17 damage/);
  await tap('#trace');
  assert.deepEqual(await snap(),plotted);
  await drag(pin(3),a=>({x:a.x+118,y:a.y-50}));
  assert.deepEqual(await snap(),plotted);
  // Reload the opening five. Clear keeps earlier trades in effect.
  await tap('#reset');
  await tap('#restart');
  await drag(face('left'),at(0));
  await drag(face('charge'),at(1));
  await tap(face('iron'));
  await tap(face('brace'));
  await forecast(14,0);
  await tap('#clear');
  // Win from the opening hand by tapping only cards and Sail.
  for(const id of ['pump','port','guns']) await tap(face(id));
  await forecast(17,0);
  await tap('#commit');
  await tap(face('left'));
  assert.match(await badge('iron'),/IV . 5 hit/);
  await tap(face('iron'));
  assert.match(await text('bells'),/IVHarpoon/);
  await forecast(5,6);
  await tap(face('run'));
  await forecast(5,0);
  await tap('#commit');
  for(const id of ['screen','guns','right']) await tap(face(id));
  await forecast(16,6);
  await tap('#commit');
  for(const id of ['iron','slip','pump']) await tap(face(id));
  await forecast(8,0);
  await tap('#commit');
  assert.equal(await phase(),'over');
  assert.equal(await text('result'),'The corsair sinks');
  await tap('#reset');
  await tap('#restart');
  for(const [w,h] of [[320,568],[375,667],[390,844],[600,826],[768,1024],[844,390],[880,975],[1024,768],[1280,720],[1440,900]]) {
    await screen(w,h,w<=1024);
    const extent=await ev('[document.documentElement.scrollWidth,document.documentElement.scrollHeight]');
    assert.deepEqual(extent,[w,h]);
    const overlap=await ev(`(()=>{
      const rect=document.getElementById("arrival").getBoundingClientRect();
      return [...document.querySelectorAll(".ship,.pin")].some(el=>{
        const b=el.getBoundingClientRect();
        return b.left+3<rect.right && b.right-3>rect.left && b.top+3<rect.bottom && b.bottom-3>rect.top;
      });
    })()`);
    assert.equal(overlap,false,'Finish marker has space at '+w+' × '+h);
    for(const key of ['#commit','#trace',face('left'),face('right'),face('iron'),face('patch'),'#example',face('guns'),at(1),...Array.from({length:4},(_,i)=>pin(i))]) await locate(key);
  }
  // Resizing with the fan animated must keep the mobile page at 1:1.
  await motion(true);
  await screen(1536,900,true);
  await settle();
  await screen(390,844,true);
  await settle();
  assert.deepEqual(await ev('[innerWidth,innerHeight,visualViewport.scale]'),[390,844,1]);
  await locate(face('left'));
  await locate(face('guns'));
  await locate('#commit');
  await checkFleet();
  await checkLibrary();
  await checkBackup();
  await checkLinks();
  await checkGear();
  await checkLearnOnly();
  const errors=s.logs.filter(msg=>/^(EXC |error |LOG error)/.test(msg));
  assert.deepEqual(errors.map(x=>x.slice(0,340)),[]);
  console.log('Keyboard, defeat, restart, touch, ship cards and compact through desktop layouts passed.',offline?'Offline.':'Dev server.',flat?'Chart.':'WebGL.');
} finally {
  await s.close();
}


// Real taps exercise the same shipyard, rewards and card-only example
// that a player sees. Stop motion makes long duels deterministic.
async function checkFleet() {
  await screen(1366,810);
  await motion(false);
  await enter();
  const ships=['Lantern Skiff','Reef Cutter','Whaler','Storm Brig','Iron Galleon','The Far Lantern','Ancient Ark'];
  const part=name=>'#fittings input[value="'+name+'"]';
  const hull=i=>'[data-hull="'+i+'"]';
  const sea=i=>'[data-sea="'+i+'"]';
  const approach=name=>'[data-approach="'+name+'"]';
  const ready=()=>ev('document.querySelectorAll("[data-hull]:enabled").length');
  const chosen=()=>ev('document.querySelector("[data-hull][aria-pressed=true]").dataset.hull');
  const prizes=[];
  await tap('#fleet');
  assert.equal(await ready(),2);
  await tap(hull(1));
  assert.equal(await text('chosenShip'),ships[1]);
  await tap('#cancel');
  assert.equal(await text('commandName'),'Storm Brig');
  await tap('#fleet');
  for(const [i,id] of [0,0,2,2,6,6].entries()) {
    assert.equal(await ready(),i<2?2:i<4?4:7);
    assert.equal(await ev('document.querySelector("[data-sea][aria-pressed=true]").dataset.sea'),String(i));
    if(i===2 || i===4) assert.match(await text('title'),/ships unlocked/);
    if(i) assert.match(await text('modeNote'),/next hand/);
    await tap(hull(id));
    if(i===0) assert.ok(await ev('document.getElementById("fitChoices").hidden'));
    if(i===1) {
      await tap('[data-refit="drill"]');
      assert.equal(await ev('document.querySelectorAll("[data-refit]:disabled").length'),3);
    }
    if(i===4) {
      await tap('[data-refit="pumps"]');
      await tap('[data-refit="tiller"]');
      await tap(hull(0));
      assert.match(await text('fitNote'),/1\/1/);
      await tap(hull(id));
      assert.match(await text('fitNote'),/4\/4/);
    }
    await tap(approach(['full','quiet','quiet','storm','full','quiet'][i]));
    await tap('#depart');
    assert.equal(await text('commandName'),ships[id]);
    assert.ok((await text('seaName')).includes((i+1)+'/6'));
    if(i) assert.ok((await hand())[0].startsWith(prizes[i-1]));
    assert.ok((await hand()).includes(['wick','wick','narwhal','narwhal','conclave','conclave'][i]));
    await tap('#dock');
    const capacity=[0,1,2,2,4,4][i];
    if(i===1 || i===4) assert.equal(await text('capacity'),capacity+'/'+capacity+' fitted');
    for(const name of ['drill','winch','pumps','tiller'].slice(0,capacity))
      if(!await ev(`document.querySelector('${part(name)}').checked`)) await tap(part(name));
    assert.equal(await text('capacity'),capacity+'/'+capacity+' fitted');
    assert.equal(await ev('document.querySelectorAll("#fittings input:disabled").length'),4-capacity);
    await tap('#apply');
    if(i===2) {
      const before=await snap();
      await tap('#waterRule');
      await tap('#trials');
      assert.equal(await ready(),7);
      await tap(hull(3));
      await tap(sea(3));
      await tap(approach('storm'));
      await tap('#depart');
      assert.equal(await text('crew'),'Crew 5/5 free');
      assert.match(await text('ruleText'),/cooled/);
      await tap('#fleet');
      await tap('#voyage');
      assert.equal(await chosen(),'2');
      await tap('#depart');
      assert.deepEqual(await snap(),before);
      await enter();
      await tap('#fleet');
      assert.equal(await chosen(),'2');
      await tap('#depart');
      assert.deepEqual(await snap(),before);
    }
    for(let turn=0;turn<22 && await phase()!=='over';turn++) {
      await tap('#example');
      await tap('#commit');
    }
    assert.equal(await phase(),'over');
    assert.match(await text('resultLine'),/Victory/);
    if(i===5) assert.equal(await text('result'),'Six seas cleared');
    await tap('#claim');
    const options=await ev('[...document.querySelectorAll("[data-prize]")].map(el=>el.dataset.prize)');
    assert.equal(new Set(options).size,3);
    assert.match(await text('page'),/Rare/);
    prizes.push(options[0]);
    await tap('[data-prize="'+options[0]+'"]');
  }
  assert.equal(await text('title'),'Six seas cleared');
  assert.match(await text('page'),/learned/);
  await tap('#newVoyage');
  assert.equal(await ready(),2);
  await tap('#trials');
  for(let i=0;i<ships.length;i++) {
    const [w,h]=[[320,568],[375,667],[390,844],[844,390],[768,1024],[1060,768],[1366,768]][i];
    await screen(w,h,w<768);
    assert.ok(await ev('document.querySelector("#page").scrollWidth<=document.querySelector("#page").clientWidth'));
    await tap(hull(i));
    await tap(sea(Math.min(5,i)));
    await tap(approach('storm'));
    await tap('#depart');
    await frame();
    assert.equal(await text('commandName'),ships[i]);
    assert.deepEqual(await ev('[...["scrollWidth","scrollHeight"].map(k=>document.querySelector("#game")[k])]'),[w,h]);
    for(const selector of ['#commit','#fleet','#waterRule','#dock',face('left'),face('iron')]) await locate(selector);
    assert.ok(await ev('document.querySelector("#waterRule").scrollWidth<=document.querySelector("#waterRule").clientWidth'));
    if(i<6) await tap('#fleet');
  }
  await tap('#reset');
  await tap('#lesson');
  assert.equal(await text('hull'),'31 / 36');
  assert.ok(await ev(id('waterRule')+'.hidden'));
  console.log('Six-sea voyage, prize deck, refit limits, trial detour, checkpoint reload and seven hulls passed.');
}

// The completed voyage above leaves a learned collection in this profile.
// Reload before drafting so the check exercises real storage as well.
async function checkLibrary() {
  await screen(1366,810);
  await enter();
  const field=(name,value,action='input')=>ev(`(()=>{
    const field=${id(name)};
    field.value=${JSON.stringify(value)};
    field.dispatchEvent(new Event("${action}",{bubbles:true}));
  })()`);
  const find=word=>field('query',word);
  const closed=()=>wait('!document.getElementById("library")');
  const disabled=name=>ev(id(name)+'.disabled');
  await tap('#fleet');
  await tap('#extras');
  await tap('#ordersTab');
  await field('rarity','any');
  assert.equal(await text('range'),'1–6 of 122');
  await tap('#nextPage');
  assert.equal(await text('range'),'7–12 of 122');
  await tap('#previousPage');
  await find('Black moon');
  assert.equal(await disabled('equipCard'),false);
  await tap('#equipCard');
  assert.match(await text('deckSize'),/14/);
  await find('Keelhaul');
  assert.equal(await disabled('equipCard'),true);
  assert.match(await text('useRule'),/Admiral.*Full sail/);
  await find('Narwhal');
  assert.equal(await disabled('equipCard'),true);
  assert.match(await text('useRule'),/Whaler/);
  await find('unfindable');
  assert.equal(await text('range'),'No cards');
  assert.equal(await disabled('equipCard'),true);
  await tap('#resetFilter');
  await field('preset','4','change');
  assert.equal(await disabled('useBuild'),true);
  await tap('#exitLibrary');
  await closed();
  assert.match(await text('extras'),/13/);
  await tap('#trials');
  await tap('#extras');
  await tap('#ordersTab');
  await field('preset','4','change');
  await tap('#useBuild');
  assert.match(await text('deckFeedback'),/Chain fire/);
  await tap('#undoDeck');
  await tap('#shipTab');
  await tap('[data-lead="orders"]');
  await tap('#ordersTab');
  await field('rarity','legendary');
  await screen(390,844,true);
  await tap('#nextPage');
  await tap('[data-design="keelhaul"]');
  assert.match(await text('useRule'),/once per duel/);
  await tap('#equipCard');
  await field('rarity','signature');
  await tap('[data-design="wisp"]');
  await tap('#equipCard');
  await field('rarity','ready');
  await find('Relief watch');
  await field('replaceSlot','0','change');
  await tap('#equipCard');
  assert.match(await text('deckFeedback'),/replaces Hook left/);
  await tap('#saveBuild');
  assert.match(await text('deckFeedback'),/Saved for Lantern Skiff/);
  await tap('#useDeck');
  await closed();
  assert.match(await text('extras'),/14/);
  await tap('#depart');
  const draw=['wisp','keelhaul','relief','pump','guns'];
  assert.deepEqual(await hand(),draw);
  await screen(1366,810);
  await tap(face('relief'));
  assert.equal(await ev(`document.querySelector('${face('pump')} .denom').textContent`),'0');
  await tap(face('pump'));
  await tap(face('keelhaul'));
  assert.equal(await text('crew'),'Crew 3/4 free');
  assert.match(await text('numbers'),/Deal 26/);
  await tap('#commit');
  await piles(4,4);
  await tap('#deckList');
  assert.match(await text('note'),/Spent/);
  assert.match(await ev('document.querySelector("#catalogue .spent").textContent'),/Keelhaul/);
  await tap('[data-pile="discard"]');
  assert.doesNotMatch(await text('catalogue'),/Keelhaul/);
  await tap('#done');
  await tap('#back');
  await tap('#clear');
  assert.deepEqual(await hand(),draw);
  await tap('#deckList');
  assert.doesNotMatch(await text('note'),/Spent/);
  await tap('#done');
  console.log('Collection reload, locks, deck editor, assisted shot, spent legend and rewind passed.');
}

// Exercise a real download + file input in the disposable browser profile.
// The collection can move between previews without a campaign save.
async function checkBackup() {
  const folder=mkdtempSync(join(tmpdir(),'four-bells-'));
  const file=join(folder,'Four-Bells-Collection.json');
  try {
    await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:folder});
    await tap('#fleet');
    await tap('#extras');
    await tap('#ordersTab');
    assert.equal(await ev(id('preset')+'.selectedOptions[0].textContent'),'Saved deck');
    await tap('#openLog');
    const before=await text('cardProgress');
    await tap('#writeLog');
    assert.ok(await s.until(()=>existsSync(file)),'collection download');
    const backup=JSON.parse(readFileSync(file,'utf8'));
    assert.equal(backup.favourites[0].legend,'keelhaul');
    assert.ok(backup.learned.includes('blackMoon'));
    await tap('[data-deed="blackMoon"]');
    assert.equal(await text('designTitle'),'Black moon');
    await tap('#useBuild');
    await tap('#useDeck');
    await tap('#depart');
    assert.deepEqual(await hand(),['wisp','keelhaul','relief','pump','guns']);

    await ev("localStorage.removeItem('everwake.fourBells.collection.1')");
    await enter();
    await tap('#fleet');
    await tap('#extras');
    await tap('#ordersTab');
    assert.equal(await text('learned'),'66 / 122');
    await tap('#openLog');
    await send('Page.setInterceptFileChooserDialog',{enabled:true});
    await tap('#readLog');
    const {root}=(await send('DOM.getDocument')).result;
    const {nodeId}=(await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#logFile'})).result;
    await send('DOM.setFileInputFiles',{nodeId,files:[file]});
    await send('Page.setInterceptFileChooserDialog',{enabled:false});
    await wait('document.getElementById("fileNote").textContent.includes("merged")');
    assert.equal(await text('cardProgress'),before);
    await tap('#closeLog');
    await tap('#exitLibrary');
    await wait('!document.getElementById("library")');
    await tap('#extras');
    await tap('#ordersTab');
    assert.equal(await ev(id('preset')+'.selectedOptions[0].textContent'),'Saved deck');
    assert.ok(await ev(id('useBuild')+'.disabled'));
    assert.match(await text('buildRule'),/Keelhaul/);
    console.log('Saved deck, logbook, download, import and voyage restrictions passed.');
  } finally {
    if(existsSync(file)) unlinkSync(file);
    rmdirSync(folder);
  }
}

async function checkLinks() {
  await enter('#cards');
  assert.equal(await text('range'),'1–6 of 122');
  assert.ok(await ev('document.getElementById("library").open'));
  await enter('#chain');
  assert.equal(await text('commandName'),'Reef Cutter');
  for(const [key,title] of [['pump','Pump out'],['reefRun','Reef run'],['scatter','Scattershot'],['splinter','Splinter storm']]) {
    assert.ok((await text('hint')).includes(title),title);
    await tap(face(key));
  }
  assert.match(await text('numbers'),/Deal 36/);
  await tap('#commit');
  assert.match(await text('resultLine'),/Victory/);
  console.log('Direct links to the collection and guided Chain fire duel passed.');
}

// Toggle sources using the actual buttons. The five cards shown in the
// shipyard must be the same physical cards dealt after confirmation.
async function checkGear() {
  const next='[data-step="1"]',previous='[data-step="-1"]';
  const aboard=()=>ev('[...document.querySelectorAll("#mounts [data-inspect]")].map(b=>b.dataset.inspect)');
  const preview=()=>ev('[...document.querySelectorAll("#openingList [data-inspect]")].map(b=>b.dataset.inspect)');
  await screen(1366,810);
  await enter('#gear');
  async function inspectWhaler() {
    await tap('#ordersTab');
    await ev('for(const [id,value] of [["rarity","hull"],["query","Towing iron"]]) {const b=document.getElementById(id);b.value=value;b.dispatchEvent(new Event("input"));}');
    await tap('[data-design="towline"]');
  }
  const seen=new Set();
  for(let i=0;i<7;i++) {
    assert.equal((await aboard()).length,6);
    seen.add((await preview()).join('/'));
    await tap(next);
  }
  assert.equal(seen.size,7);
  const skiff=await aboard();
  assert.deepEqual(skiff,['veilTurn','bullseye','steelBolt','netBolt','haul','freshWatch']);
  await tap('[data-weapon="cannon"]');
  await tap('[data-fitting="sails"]');
  assert.deepEqual(await aboard(),['veilTurn','bullseye','roundShot','heatedShot','backwind','redTack']);
  const orders=await text('chooseOrders');
  await tap('[data-stock="weapon"]');
  await tap(next);
  assert.deepEqual(await aboard(),['crossfire','reefSkip','grape','pursuitGun','backwind','redTack']);
  await inspectWhaler();
  assert.match(await text('useRule'),/Crossfire and Skip the reef/);
  await tap('#equipCard');
  assert.deepEqual(await aboard(),['towline','dive','steelBolt','netBolt','backwind','redTack']);
  await tap('[data-stock="fitting"]');
  assert.deepEqual(await aboard(),['towline','dive',...skiff.slice(2)]);
  assert.equal(await text('chooseOrders'),orders);
  await tap('#undoDeck');
  assert.deepEqual(await aboard(),skiff);
  await screen(320,568,true);
  await tap(next);
  await tap(previous);
  assert.deepEqual(await aboard(),skiff);
  assert.ok(await ev('document.getElementById("outfit").scrollWidth<=document.getElementById("outfit").clientWidth'));
  await tap('[data-weapon="swivels"]');
  await tap('[data-fitting="locker"]');
  await tap('#chooseOrders');
  await ev('document.getElementById("rarity").value="hull";document.getElementById("rarity").dispatchEvent(new Event("input"))');
  await tap('[data-design="veilTurn"]');
  assert.match(await text('useRule'),/Deadeye/);
  assert.ok(await ev(id('replaceSlot')+'.hidden'));
  await tap('#equipCard');
  const five=await preview();
  assert.deepEqual(five,['wick','veilTurn','grape','bail','port']);
  await tap('#useDeck');
  await tap('#depart');
  assert.deepEqual(await hand(),five);
  await screen(1366,810);
  await tap('#deckList');
  assert.match(await text('catalogue'),/Grapeshot/);
  assert.doesNotMatch(await text('catalogue'),/Steel bolt/);
  assert.deepEqual(await ev('[...document.querySelectorAll("#catalogue .dealtCard small")].slice(0,6).map(b=>b.textContent)'),
    ['Lantern Skiff','Lantern Skiff','Swivel guns','Swivel guns','Repair locker','Repair locker']);
  await tap('#done');
  await tap('#fleet');
  await tap('#voyage');
  await tap('#chooseGear');
  await tap(next);
  assert.match(await text('fitShip'),/Reef Cutter/);
  await tap(next);
  assert.match(await text('fitShip'),/Lantern Skiff/);
  await inspectWhaler();
  assert.ok(await ev(id('equipCard')+'.disabled'));
  assert.match(await text('useRule'),/Win 2 duels/);
  await tap('#exitLibrary');
  await tap('#cancel');
  assert.deepEqual(await hand(),five);
  console.log('Seven ship kits, weapon and fitting swaps, locked slots, opening preview and touch controls passed.');
}

async function checkLearnOnly() {
  await enter('#voyage');
  await tap('#depart');
  for(let i=0;i<18 && await phase()!=='over';i++) {
    await tap('#example');
    await tap('#commit');
  }
  await tap('#claim');
  await tap('#learnPrize');
  assert.match(await text('prizePrompt'),/unchanged/);
  const prize=await ev('document.querySelector("[data-prize]").dataset.prize');
  await tap('[data-prize="'+prize+'"]');
  assert.match(await text('modeNote'),/Deck unchanged/);
  assert.match(await text('extras'),/13/);
  assert.ok(await ev(`JSON.parse(localStorage.getItem('everwake.fourBells.collection.1')).learned.includes('${prize}')`));
  await tap('#depart');
  assert.ok(!(await hand()).includes(prize));
  assert.equal(await text('drawCount'),'8');
  console.log('Learning a local prize without growing the deck passed.');
}
