// node tools/browser/check-crew-campaign.mjs [--flat] [--webgl1] [--shots] [--late] [--convoy] [--first-voyage] [--tactics] [--legacy-tactics] [--ships]
// The browser performs each action. The simulation only chooses cards and
// independently predicts what the normal campaign save should contain.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { startSession, VIEWPORTS } from './cdp.mjs';
import { startReachPreview } from '../serve.mjs';
import { answerLight } from './firstShip.mjs';
import '../previewReach.js?orders';
import { example } from '../../src/bells/example.js';
import { plot } from '../../src/bells/battle.js';
import { resume, spoils } from '../../src/bells/encounter.js';
import { trialShip } from '../../src/bells/shipTrial.js';
import { parseSave } from '../../src/systems/persistence.js';
import { winShore } from './shoreFight.mjs';

const webgl1=process.argv.includes('--webgl1');
const flat=webgl1 || process.argv.includes('--flat');
const shots=process.argv.includes('--shots');
const late=process.argv.includes('--late');
const s=await startSession();
const ships=process.argv.includes('--ships');
const legacy=process.argv.includes('--legacy-tactics');
// The first voyage is played as a newcomer sees it: a short dock page, one lit order, notes and the coach.
const newcomer=process.argv.includes('--first-voyage');
const {server,url}=await startReachPreview({combat:legacy || process.argv.includes('--tactics'),ships,teach:newcomer});
const {ev,send,frame}=s;
const ship=()=>ev("JSON.parse(sessionStorage.getItem('everwake.save'))?.zones.drownedReach.ship");
const wait=async (expr,ms=35000)=>assert.ok(await s.until(()=>ev(expr),ms),expr);
const click=async sel=>assert.ok(await s.click(sel),sel);
let doc="document.querySelector('#crew-orders')?.contentDocument";
const at=sel=>doc+'.querySelector('+JSON.stringify(sel)+')';
const ready=sel=>wait('!!'+at(sel));
const clear=()=>wait("!document.querySelector('dialog[open]')");
const shot=async name=>{
  if(!shots) return;
  await s.wait(330);
  mkdirSync('shots/bells',{recursive:true});
  await s.screenshot('shots/bells/'+name+'.png');
};
let touch=false;
async function screen(i) {
  touch=VIEWPORTS[i].mobile;
  await s.setViewport({...VIEWPORTS[i],dpr:1});
  await frame();
}
async function reload() {
  await send('Page.navigate',{url:'about:blank'});
  await send('Page.navigate',{url});
}
async function open() {
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await click('.hud-button--sail');
  await wait("!!document.querySelector('#voyage[open] [data-order]')");
}
async function point(sel) {
  const p=await ev(`(()=>{
    const b=${at(sel)};
    if(!b || b.disabled) return null;
    b.scrollIntoView({block:'nearest'});
    const rect=b.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const point={x,y,visible:b.contains(b.ownerDocument.elementFromPoint(x,y))};
    for(let w=b.ownerDocument.defaultView;w!==window;w=w.parent) {
      const parent=w.frameElement.getBoundingClientRect();
      point.x+=parent.left;point.y+=parent.top;
    }
    return point;
  })()`);
  assert.ok(p?.visible,sel+' '+JSON.stringify(p));
  return {x:p.x,y:p.y};
}
async function tap(sel) {
  const {x,y}=await point(sel);
  await s.tap(x,y,touch);
  if(touch) await s.wait(80);
}
async function drag(from,to) {
  const a=await point(from),b=await point(to);
  if(touch) await s.touch('touchStart',[a]);
  else await s.mouse('mousePressed',a.x,a.y,{clickCount:1});
  for(let i=1;i<=4;i++) {
    const x=a.x+(b.x-a.x)*i/4,y=a.y+(b.y-a.y)*i/4;
    if(touch) {await s.wait(55);await s.touch('touchMove',[{x,y}]);}
    else await s.mouse('mouseMoved',x,y,{buttons:1});
  }
  if(touch) {await s.wait(65);await s.touch('touchEnd',[]);await s.wait(135);}
  else await s.mouse('mouseReleased',b.x,b.y,{clickCount:1});
  await frame();
}
async function arrange(p) {
  const order=p.order;
  assert.equal(p.reason,'');
  for(const [i,item] of order.slots.entries()) {
    if(!item || p.kit[item.id].board) continue;
    const source=item.ship?'[data-ship="'+item.ship+'"]':'[data-card="'+item.card+'"]';
    await drag(source,'[data-index="'+i+'"]');
  }
  if(p.boarding) {
    await tap('#board');
    if(!p.state.cardOrders) await tap('[data-cross="'+p.boarding.index+'"]');
    await tap('[data-party="'+p.boarding.id+'"]');
  }
  if(order.keep) {await tap('#keep');await tap('[data-card="'+order.keep+'"]');}
  assert.equal(await ev(at('#commit')+'.disabled'),false);
  assert.equal(await ev(at('#numbers')+'.textContent'),'Deal '+p.dealt+(p.state.cardOrders?'Guard '+p.guard:'')+'Take '+p.taken);
}
async function play() {
  const before=await ship();
  const {state,rig}=resume(before);
  const order=example(state,rig),p=plot(state,order,rig);
  assert.ok(await ev(at('#game')+'.scrollWidth<='+at('#game')+'.clientWidth'),'The board fits its screen: '+before.hullId+' against '+before.battle.type);
  await arrange(p);
  assert.deepEqual((await ship()).battle,before.battle);
  const next=(await ev(at('#enemyMove')+'.textContent')).match(/^Next (\d+) → (\w+)/);
  await tap('#commit');
  await ready('#game:not([data-phase=movie])');
  const after=await ship();
  if(next && after.battle?.hp) {
    // Some strikes are stopped by holding back, so by the rules they can be stopped before a card is played.
    const now=resume(after),held=plot(now.state,{slots:[null,null,null,null]},now.rig).stopped;
    assert.equal(await ev(at('#enemyOrder')+'.textContent'),'Attack '+next[1]+(held?' stopped':' → '+next[2]),'The attack the board promised is the one that came');
  }
  assert.equal(after.battle?.hp,p.next.foe);
  assert.equal(after.hull,p.next.hp);
  assert.equal(after.wake,p.next.wake);
  assert.deepEqual(after.battle.bells.turns.at(-1).slots,order.slots.map(c=>c?.card??c?.ship??null));
  return p;
}
async function win() {
  for(let i=0;i<24 && (await ship()).battle.hp;i++) await play();
  assert.equal((await ship()).battle.hp,0);
  await ready('#end:not([hidden])');
  await tap('#claim');
  await ready('[data-prize]');
  return spoils(await ship());
}
async function yard() {
  await open();
  if(webgl1) {
    const version=await ev("document.querySelector('.world-canvas.gl-layer')?.getContext('webgl')?.getParameter(WebGLRenderingContext.VERSION)");
    assert.match(version,/^WebGL 1/);
  }
  await shot('berth');
  const fresh=await ship();
  assert.ok(fresh.bells);
  assert.equal(fresh.bank,12);
  await click('#voyage nav [data-tab=log]');
  await click('#voyage .lookout-call');
  await wait("!!document.querySelector('.lookout-pattern .charged')");
  await click('.lookout [data-contact-index="1"]');
  await wait("document.querySelector('.lookout h3').textContent==='Ash Corsair'");
  for(const i of [0,2,0]) {
    await screen(i);
    await ev("document.querySelector('.lookout-pattern').scrollIntoView({block:'center'})");
    const forecast=await ev(`(()=>{
      const grid=document.querySelector('.lookout-pattern'),strike=grid.querySelector('.charged');
      return [grid.children.length,grid.scrollWidth<=grid.clientWidth+1,strike.textContent,
        document.querySelector('.lookout').textContent.includes('Chain volley')];
    })()`);
    assert.deepEqual(forecast,[4,true,'Turn 2Guns18Sweep',true]);
    if(i===2) await shot('lookout-touch');
  }
  await shot('lookout-corsair');
  await click('#voyage nav [data-tab=deck]');
  await wait("!!document.querySelector('[data-crew-deck]')");
  assert.deepEqual((await ship()).bells,fresh.bells);
  await click('[data-crew-deck]');
  await ready('#library[open]');
  await shot('pairs');
  await tap('#openLog');
  await ready('#logbook[open]');
  assert.equal(await ev(at('#readLog')),null);
  assert.match(await ev(at('#cardProgress')+'.textContent'),/7 \/ 21 signatures/);
  await shot('deeds');
  await tap('[data-deed]');
  assert.equal(await ev(at('#rarity')+'.value'),'legendary');
  await tap('#openLog');
  await tap('#toLearn');
  assert.equal(await ev(at('#rarity')+'.value'),'missing');
  await tap('#shopTab');
  await shot('armoury');
  // A first weapon is bought and fitted in one. Leaving with it unsaved asks once.
  await tap('[data-buy=cannon]');
  await wait(at('[data-wear=cannon]')+'?.disabled');
  await tap('#exitLibrary');
  assert.equal(await ev(at('#keepDeck')+'.hidden'),false);
  await shot('keep-deck');
  await tap('#dropDeck');
  await wait("!document.querySelector('#crew-orders')");
  const bought=await ship();
  assert.equal(bought.bank,0);
  assert.equal(bought.bells.levels.cannon,0);
  assert.equal(bought.bells.builds[0],null);
  await click('[data-crew-deck]');
  await ready('#library[open]');
  await tap('[data-weapon=cannon]');
  await tap('#ordersTab');
  for(const style of ['attack','defence','buff','repair','any']) {
    const text=await ev(`(()=>{
      const f=${at('#school')};
      f.value='${style}';
      f.dispatchEvent(new Event('input',{bubbles:true}));
      return [f.value,f.ownerDocument.querySelectorAll('[data-design]').length,f.ownerDocument.querySelector('#properties').innerText];
    })()`);
    assert.equal(text[0],style);
    assert.ok(text[1]>0);
    assert.doesNotMatch(text[2],/°|undefined|NaN|\d+ m\b/);
  }
  await tap('[data-base="5"]');
  await tap('[data-design="star"]');
  await tap('#equipCard');
  await shot('orders');
  await tap('#useDeck');
  await wait("!document.querySelector('#crew-orders')");
  const saved=(await ship()).bells.builds[0];
  assert.equal(saved.weapon,'cannon');
  assert.equal(saved.cards[5],'star');
  await click('[data-order="hull.1"]');
  assert.equal((await ship()).hullId,1);
  await click('[data-order="hull.0"]');
  assert.deepEqual((await ship()).bells.builds[0],saved);
  console.log('Bought a pair, cancelled a draft, changed an order and switched ships.');
}
async function intercept() {
  await click('[data-order=cast]');
  await clear();
  await click('[data-helm=deck]');
  await wait("!!document.querySelector('#voyage[open] [data-dest=gulls]')");
  await click('[data-dest=gulls]');
  await click('[data-sail]');
  await answerLight(s);
  await ready('#loading[hidden]');
  const start=await ship();
  assert.equal(start.quarry,'gulls');
  assert.ok(start.miles>0);
  assert.match(await ev(at('#enemyMove')+'.textContent'),/^Next \d+ → \w+$/);
  assert.ok(await ev('!!'+at('[data-card=roundShot]')));
  assert.equal(await ev(at('#flat')+'.hidden'),!flat);
  await shot('intercept');
  assert.match(await ev(at('#hint')+'.textContent'),/block it/);
  assert.match(await ev(at('#usage')+'.textContent'),/Mist flask \+6 guard/);
  await tap('#example');
  assert.ok(await ev(at('#announce')+'.textContent.length>0'));
  assert.deepEqual((await ship()).battle,start.battle);
  await tap('#dock');
  await tap('#done');
  await tap('#guide');
  await tap('#done');
  await tap('#trade');
  await tap('[data-card=port]');
  const traded=await ship();
  assert.equal(traded.battle.bells.trade,'port');
  await play();
  const saved=await ship();
  await tap('#replay');
  await ready('#game[data-phase=movie]');
  await s.wait(1200);
  await tap('#pause');
  assert.equal(await ev(at('#pause')+'.textContent'),'Resume');
  await shot('waterline');
  await tap('#skip');
  await ready('#game[data-phase=plot]');
  assert.deepEqual((await ship()).battle,saved.battle);
  await reload();
  await ready('#loading[hidden]');
  assert.deepEqual((await ship()).battle,saved.battle);
  assert.equal(Number(await ev(at('#round')+'.textContent')),2);
  await tap('#fleet');
  await tap('#toMap');
  await clear();
  await openBattle();
  assert.deepEqual((await ship()).battle,saved.battle);
  console.log('Traded and committed with real pointer input. Reload and pause both restored turn two.');
  const award=await win();
  const id=award.options[0];
  await shot('sea-spoils');
  await reload();
  await ready('#loading[hidden]');
  await tap('#claim');
  assert.deepEqual(spoils(await ship()),award);
  await tap('[data-prize="'+id+'"]');
  await clear();
  const won=await ship();
  assert.equal(won.kills,1);
  assert.equal(won.bells.bonus,id);
  assert.ok(won.cargo>0);
  assert.ok(!won.battle);
  await wait("!!document.querySelector('.hud-button--land')");
  await shot('moored');
  console.log('First blockade won, spoils persisted and the island opened.');
}
async function openBattle() {
  await wait("!!document.querySelector('.hud-button--sail')");
  await click('.hud-button--sail');
  await ready('#loading[hidden]');
}
async function land() {
  await click('.hud-button--land');
  await open();
  await click('[data-walk="1"]');
  await wait("!!document.querySelector('#voyage[open] [data-order=\"site.1\"]')");
  await click('[data-order="site.1"]');
  await wait("!!document.querySelector('#battle-dialog[open] [data-kind=endTurn]')");
  const saved=await ship();
  assert.equal(saved.raid,'gulls.1');
  await shot('shore');
  await winShore(s,{data:async()=>({ship:await ship()}),wait,shot,click});
  await open();
  await click('[data-walk="dock"]');
  await wait("!!document.querySelector('#voyage[open] [data-order=cast]')");
  await click('[data-order=cast]');
  await clear();
  const earned=await ship();
  assert.ok(earned.cargo>0);
  assert.ok(earned.playtime.naval>0 && earned.playtime.land>0);
  await click('[data-helm=deck]');
  await click('#voyage nav [data-tab=leads]');
  await wait("!!document.querySelector('#voyage [data-tab=ports]')");
  await click('#voyage [data-tab=ports]');
  await click('[data-dest=harbour]');
  await click('[data-sail]');
  await wait("!!document.querySelector('.hud-button--land') && !document.querySelector('dialog[open]')");
  await click('.hud-button--land');
  await wait("!!document.querySelector('.hud-button--cast')");
  const home=await ship();
  assert.equal(home.bank,earned.bank+earned.cargo);
  assert.equal(home.shore,'harbour');
  assert.deepEqual(home.bells,saved.bells);
  const parsed=parseSave(await ev("sessionStorage.getItem('everwake.save')"));
  assert.ok(parsed.ok,parsed.error);
  assert.deepEqual(parsed.game.ship.bells,home.bells);
  await open();
  await click('[data-crew-deck]');
  await ready('#library[open]');
  assert.ok(await ev(doc+".querySelectorAll('#openingList .randomDraw').length>0"));
  await shot('bonus');
  await tap('#exitLibrary');
  console.log('Walked to the sentry, played the land deck, sailed home and banked cargo.');
}

// Exercise the public controls of the private preview. Never insert a
// fixture, issue a fleet command directly or give the ship extra silver.
async function firstVoyage() {
  await open();
  assert.equal((await ship()).hullId,0);
  await shot('first-dock');
  await click('[data-landfall=gulls]');
  await clear();
  const start=await ship();
  assert.equal(start.miles,0);
  assert.ok(start.course);
  // Sail itself stops for the first light.
  assert.equal(await ev("!!document.querySelector('.hud-button--sail-hail')"),false);
  await click('.hud-button--sail-route');
  await wait("!!document.querySelector('.hud-button--stop-sail')");
  await click('.hud-button--stop-sail');
  assert.deepEqual((await ship()).course,start.course);
  await click('.hud-button--waterline');
  await wait("!!document.querySelector('#reach-passage[open] [data-hail]:not([hidden])')");
  await click('#reach-passage [data-hail]');
  await wait("!!document.querySelector('#voyage[open] [data-order^=answer]')");
  const stopped=await ship();
  assert.deepEqual(stopped.course,start.course);
  assert.ok(stopped.miles>4 && stopped.miles<15);
  await click('#voyage header [data-close]');
  await clear();
  await wait("!!document.querySelector('.hud-button--signal')");
  await click('.hud-button--signal');
  await wait("!!document.querySelector('#voyage[open] [data-order^=answer]')");
  await shot('ferryman');
  await screen(2);
  await shot('ferryman-touch');
  await click('[data-order="answer.flare-0-0.guide"]');
  const hailed=await ship();
  assert.equal(hailed.signals['flare-0-0'].choice,'guide');
  assert.deepEqual(hailed.course,start.course);
  await reload();
  await wait("!!document.querySelector('.hud-button--sail-route') && !document.querySelector('dialog[open]')");
  await s.settleDialog('#start-dialog');
  await click('.hud-button--sail-route');
  await ready('#loading[hidden]');
  assert.equal((await ship()).quarry,'gulls');
  const opening=await ship();
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:20,y:220});
  await ready('#hand .suggested');
  await shot('first-hand');
  await tap('#hand .suggested');
  await ready('#hand .suggested');
  await shot('first-guard');
  await tap('#hand .suggested');
  await ready('#hand .suggested');
  await tap('#hand .suggested');
  assert.match(await ev(at('#hint')+'.textContent'),/Resolve turn/);
  assert.deepEqual((await ship()).battle,opening.battle);
  await tap('#clear');
  const award=await win();
  await tap('[data-prize="'+award.options[0]+'"]');
  await clear();
  await wait("!!document.querySelector('.hud-button--land')");
  await click('.hud-button--land');
  await open();
  await shot('guide-offer');
  await click('[data-order="guide.gulls.1"]');
  assert.equal((await ship()).signals['flare-0-0'].site,'gulls.1');
  console.log('Hailed under sail, resumed the course, broke the blockade and called the guide ashore.');

  await screen(0);
  for(const n of [2,3]) {
    if(await ev('!!document.querySelector(\'[data-walk="'+n+'"]:enabled\')')) await click('[data-walk="'+n+'"]');
    const site='[data-order="site.'+n+'"]:enabled';
    await wait("!!document.querySelector('#voyage[open] "+site+"')");
    await click(site);
    await wait("!!document.querySelector('#battle-dialog[open] [data-kind=endTurn]')");
    assert.equal((await ship()).raid,'gulls.'+n);
    await shot('first-shore-'+n);
    await winShore(s,{data:async()=>({ship:await ship()}),wait,shot,click,site:'gulls.'+n});
    await open();
  }
  await shot('first-keeper');
  await click('[data-walk="dock"]');
  await wait("!!document.querySelector('#voyage[open] [data-crew-deck=tune]')");
  await shot('first-reward');
  await screen(2);
  await click('[data-crew-deck=tune]');
  await ready('.tune-panel');
  await tap('[data-tune=bullseye]');
  await shot('first-tune');
  await tap('#backToShip');
  assert.ok(await ev(at('#openingList')+'.textContent.includes("Deadeye")'));
  await tap('#useDeck');
  await wait("!document.querySelector('#crew-orders')");
  const tuned=await ship();
  assert.equal(tuned.bells.builds[0].tuned,'bullseye');
  assert.equal(tuned.cargo,0);
  await reload();
  await open();
  await click('[data-crew-deck]');
  await ready('#tuneHull');
  await tap('#tuneHull');
  assert.equal(await ev(at('[data-tune=bullseye]')+'.getAttribute("aria-pressed")'),'true');
  await tap('[data-tune=veilTurn]');
  await tap('#exitLibrary');
  await tap('#dropDeck');
  await wait("!document.querySelector('#crew-orders')");
  assert.deepEqual((await ship()).bells,tuned.bells);
  await click('#voyage [data-tab=log]');
  await shot('first-log');
  await click('#voyage [data-tab=signals]');
  await shot('first-charted');
  await click('[data-signal-course="flare-0-1"]');
  await clear();
  assert.ok((await ship()).course);
  await click('.hud-button--sail-route');
  await wait("!!document.querySelector('.hud-button--signal') && !document.querySelector('.hud-button--stop-sail')");
  await click('.hud-button--signal');
  await wait("!!document.querySelector('#voyage[open] [data-order^=answer]')");
  await shot('first-workshop');
  await click('[data-order="answer.flare-0-1.haul"]');
  assert.equal((await ship()).bells.levels.locker,0);
  const save=parseSave(await ev("sessionStorage.getItem('everwake.save')"));
  assert.ok(save.ok,save.error);
  assert.equal(save.game.ship.bells.builds[0].tuned,'bullseye');
  console.log('Cleared Gull Rock with the land deck, tuned Deadeye, cancelled a change and found a workshop.');
  await click('#voyage nav [data-tab=leads]');
  await click('#voyage [data-tab=ports]');
  await click('[data-dest=tide]');
  await click('#voyage [data-sail]');
  await ready('#loading[hidden]');
  await ready('[data-card=bullseye] .tuned');
  assert.equal(resume(await ship()).state.fit.tuned,'bullseye');
  assert.equal(await ev(at('.suggested')),null);
  await shot('first-upgrade');
  await play();
  console.log('The next battle dealt the tuned card, and its first turn matched the forecast.');
}

async function practice(fresh,role,post,finish) {
  const built={...fresh.bells.builds[0],role,post};
  const {state,rig}=resume(trialShip(fresh,built));
  await tap('#trialBuild');
  const outer=doc;
  doc=at('#ship-trial iframe')+'?.contentDocument';
  let current=state;
  try {
    await ready('body.practice #loading[hidden]');
    assert.match(await ev(at('#fleet')+'.title'),/Back to yard/);
    await shot('trial-'+role);
    for(let round=1;!current.outcome && round<20;round++) {
      const p=plot(current,example(current,rig),rig);
      await arrange(p);
      await tap('#commit');
      await ready('#game:not([data-phase=movie])');
      current=p.next;
      if(!finish) break;
    }
    if(finish) {
      assert.equal(current.outcome,'won');
      assert.equal(await ev(at('#claim')+'.textContent'),'Back to yard');
      await tap('#claim');
    } else await tap('#fleet');
  } finally {doc=outer;}
  await ready('.compare-build:last-child .trial-result');
  const result=await ev(at('.compare-build:last-child .trial-result')+'.innerText');
  assert.ok(result.includes(current.hp+' hull left') && result.includes(current.wake+' Wake'),result);
  const now=await ship();
  assert.equal(now.bank,fresh.bank);
  assert.equal(now.kills,fresh.kills);
  assert.equal(now.hull,fresh.hull);
  assert.deepEqual(now.bells,fresh.bells);
}

async function shipProgression() {
  await open();
  const fresh=await ship();
  assert.equal(fresh.chains,1);
  assert.ok(fresh.bank>=72 && fresh.hullWins[0]>=5);
  assert.ok(fresh.bells.mods.includes('grapple'));
  assert.equal(fresh.bells.builds[0].tuned,'bullseye');
  await shot('shipyard');
  await click('[data-crew-deck=roles]');
  await ready('.role-options');
  const text=selector=>ev(at(selector)+'.innerText');
  const fits=async sel=>{
    const width=await ev(`(el=>el.scrollWidth-el.clientWidth)(${at(sel)})`);
    assert.ok(width<=1,sel+' overflow by '+width);
  };
  await tap('[data-role=hunter]');
  await practice(fresh,'hunter','bow',true);
  await tap('#pinBuild');
  await tap('[data-role=runner]');
  await practice(fresh,'runner','guns',true);
  assert.equal(await ev(doc+'.querySelectorAll(".trial-result").length'),2);
  console.log('Played both drafts in the same sea trial. Neither spent silver nor awarded a victory.');
  assert.match(await text('.build-lines'),/Silent Hunter/);
  assert.match(await text('.build-lines'),/Powder Runner/);
  assert.match(await text('#useDeck'),/24 silver/);
  assert.equal((await ship()).bank,fresh.bank);
  await shot('ship-compare');
  const first=await text('.compare-build:first-child .trial-result');
  const second=await text('.compare-build:last-child .trial-result');
  await tap('#swapBuilds');
  assert.match(await text('.compare-build:last-child'),/Silent Hunter/);
  assert.equal(await text('.compare-build:last-child .trial-result'),first);
  await tap('#swapBuilds');
  assert.equal(await text('.compare-build:last-child .trial-result'),second);
  await tap('#postOrders');
  assert.equal(await ev(at('#rarity')+'.value'),'posted');
  assert.ok(await ev(doc+'.querySelectorAll("[data-design]").length>0'));
  assert.equal(await ev(doc+'.querySelector("[data-design]:not(:has(.posted))")'),null);
  await shot('ship-discounts');
  await tap('[data-design=snap]');
  await tap('#equipCard');
  await tap('#shipTab');
  await tap('#specialise');
  assert.equal(await ev(doc+'.querySelectorAll(".trial-result").length'),1);
  assert.match(await text('.build-lines'),/Silent Hunter/);
  await tap('#swapBuilds');
  assert.equal(await text('.compare-build:last-child .trial-result'),first);
  await tap('#swapBuilds');
  assert.equal(await ev(at('.compare-build:last-child .trial-result')),null);
  for(const i of [0,2,3,4,5]) {
    await screen(i);
    for(const sel of ['#outfit','.role-options','.build-lines','.libraryFoot']) await fits(sel);
    if(i===2) {
      await tap('[data-role=corsair]');
      await shot('ship-roles-touch');
      await tap('[data-post=bow]');
      await tap('[data-role=corsair]');
      assert.equal(await ev(at('[data-post=bow]')+'.getAttribute("aria-pressed")'),'true');
      await shot('ship-post-touch');
      await fits('.compare-head');
    }
  }
  await screen(0);
  await tap('#clearPin');
  assert.equal(await ev(at('#swapBuilds')),null);
  await tap('#undoDeck');
  await tap('[data-role=corsair]');
  await tap('[data-post=bow]');
  await screen(2);
  await practice(fresh,'corsair','bow',false);
  await screen(0);
  await tap('#roleTuning');
  await tap('[data-tune=veilTurn]');
  await tap('#tuneRole');
  assert.match(await text('.compare-build:last-child'),/Veiled tack/);
  await tap('#undoDeck');
  assert.equal(await ev(at('#noRole')+'.getAttribute("aria-pressed")'),'true');
  await tap('[data-role=runner]');
  await tap('#exitLibrary');
  await tap('#dropDeck');
  await wait("!document.querySelector('#crew-orders')");
  assert.deepEqual((await ship()).bells,fresh.bells);
  assert.equal((await ship()).bank,fresh.bank);
  await click('[data-crew-deck=roles]');
  await ready('.role-options');
  await tap('[data-role=hunter]');
  await tap('#backToShip');
  await shot('ship-outfit');
  await tap('[data-inspect=hushBolt]');
  assert.match(await text('#useRule'),/Deadeye/);
  await tap('#equipCard');
  await tap('#editSockets');
  await ready('[data-socket=grapple]');
  assert.ok(await ev(at('[data-socket=grapple]')+'.disabled'));
  await tap('[data-socket=eye]');
  await tap('[data-socket=grapple]');
  await shot('ship-upgrades');
  await tap('#useDeck');
  await wait("!document.querySelector('#crew-orders')");
  await reload();
  await open();
  const paid=await ship();
  assert.equal(paid.bank,fresh.bank-24);
  assert.deepEqual(paid.bells.roles,['hunter']);
  assert.deepEqual(paid.bells.builds[0].mods,['grapple']);
  await click('#voyage nav [data-tab=locker]');
  await click('#voyage nav [data-tab=ships]');
  await click('.hull-roles summary');
  await click('.hull-roles [data-crew-deck=roles]');
  await ready('.role-options');
  await tap('[data-post=deck]');
  assert.doesNotMatch(await text('#useDeck'),/silver/);
  await tap('[data-post=bow]');
  await tap('#useDeck');
  await wait("!document.querySelector('#crew-orders')");
  assert.equal((await ship()).bank,paid.bank);
  console.log('Compared, pinned, cancelled, retuned and bought one role. Paid once across a reload.');
  await click('#voyage [data-tab=log]');
  await click('.lead-books [data-tab=salvage]');
  await wait("!!document.querySelector('[data-lead=\"tar.0\"]')");
  await shot('ship-trail');
  await click('[data-lead="tar.0"]');
  await wait("!!document.querySelector('[data-sail]')");
  await click('[data-sail]');
  // A route can stop at intermediate moorings. Continue toward the
  // same destination, exactly as the captain would from the chart.
  for(let i=0;i<6;i++) {
    await wait(`!!document.querySelector('#crew-orders') ||
      (!document.querySelector('dialog[open], .hud-button--stop-sail') && !!document.querySelector('.hud-button--sail-route'))`,150000);
    if((await ship()).battle) break;
    await click('.hud-button--sail-route');
    await frame();
  }
  await ready('#loading[hidden]');
  await ready('[data-card=hushBolt] .denom.posted');
  assert.match(await text('#sailors'),/Bow/);
  const {state}=resume(await ship());
  assert.equal(state.fit.role,'hunter');
  assert.equal(state.fit.post,'bow');
  assert.ok(state.fit.mods.grapple);
  await shot('ship-duel');
  await tap('#dock');
  assert.match(await text('body'),/Drowned grapnel/);
  await tap('#done');
  const p=await play();
  assert.ok(p.events.some(e=>e.cmd?.staffed));
  const before=await ship();
  await reload();
  await ready('#loading[hidden]');
  assert.deepEqual((await ship()).battle,before.battle);
  assert.deepEqual(resume(await ship()).state,p.next);
  console.log('Followed a lost-gear lead. A posted sailor reduced the cost of a real order and the replay matched.');
}

async function load(save) {
  await ev("sessionStorage.setItem('everwake.save',"+JSON.stringify(save)+")");
  await reload();
  await ready('#loading[hidden]');
  await s.settleDialog('#start-dialog');
  await frame();
}
const sample=name=>load(readFileSync('shots/bells/'+name+'.json','utf8'));

async function tactics() {
  const label=sel=>ev(at(sel)+'.textContent');
  const totals=async (deal,guard,take)=>assert.equal(await label('#numbers'),
    'Deal '+deal+'Guard '+guard+'Take '+take);
  const read=()=>ev("sessionStorage.getItem('everwake.save')");
  await ready('#loading[hidden]');
  await s.settleDialog('#start-dialog');
  const initial=await ship();
  assert.equal(initial.quarry,'steps');
  assert.equal(initial.battle.bells.tactics,3);
  const arrival=await read();
  assert.match(await label('#enemyOrder'),/Attack 12.*Helm/);
  assert.match(await label('#windup'),/Chain volley.*Turn 2.*To stop it · two hits/);
  assert.match(await label('#board'),/Hit first/);
  assert.match(await label('#usage'),/Mist flask \+9 guard/);
  // (The coach stays for whichever sea fight comes first.)
  assert.match(await label('#hint'),/They attack for 12\. Tap Brace to block it/);
  assert.doesNotMatch(await ev(doc+'.body.innerText'),/off bearing|out of range|\d+ m\b|°|Tack left|Tack right|stripes/i);
  assert.ok(await ev(at('#trace')+'.getClientRects().length===0'));
  await shot('orders');
  await tap('#windup');
  assert.match(await label('#page'),/hits with weapon cards in one turn/);
  await tap('#done');
  await tap('#board');
  assert.equal(await ev(at('#parties')+'.querySelectorAll("button:disabled").length'),2);
  await tap('#done');
  // Inspect the same forecast by mouse, tap and drag. A preview cannot
  // spend gear, a card or an order in the campaign.
  const pointOn=await point('[data-card=wick]');
  await s.mouse('mouseMoved',pointOn.x,pointOn.y,{button:'none',buttons:0});
  await ready('#numbers.previewing');
  await totals(6,12,0);
  await tap('[data-card=wick]');
  await ready('#mark:not([hidden])');
  // Hits during the warning do not count toward the strike.
  assert.match(await label('#windup'),/To stop it · two hits/);
  assert.match(await label('#board'),/Send crew/);
  await tap('#clear');
  await tap('[data-ship=left]');
  await ready('#commit:not([disabled])');
  assert.match(await label('#usage'),/Mist flask saved/);
  await tap('[data-ship=right]');
  await tap('[data-card=steelBolt]');
  await totals(17,12,0);
  await tap('[data-ship=iron]');
  await totals(22,12,0);
  assert.match(await label('#windup'),/Chain volley.*Turn 2/);
  assert.match(await label('#enemyMove'),/Next 18 → Guns/);
  assert.deepEqual((await ship()).battle,initial.battle);
  await shot('boosted');
  await tap('#commit');
  await ready('#game[data-phase=plot]');
  const clean=await ship();
  assert.equal(clean.battle.hp,48);
  assert.deepEqual(clean.battle.bells.turns[0].slots,['left','right','steelBolt','iron']);
  assert.ok(resume(clean).state.primed && !resume(clean).state.used.mist);
  assert.match(await label('#announce'),/Dealt 22 · Blocked 12 · Took 0/);

  // Leave the volley charged. One bow hit carries boarding into the
  // next hand. Compare a mark, an interrupt and both boarding parties.
  await load(arrival);
  await tap('[data-ship=left]');
  await tap('[data-ship=iron]');
  await tap('#commit');
  await ready('#windup[data-tone=due]');
  const saved=await read();
  await load(saved);
  assert.match(await label('#windup'),/Chain volley.*Now/);
  assert.match(await label('#mark'),/Hooked/);
  assert.match(await label('#enemyOrder'),/Attack 18.*Guns/);
  await totals(0,9,9);
  await tap('[data-card="guns:2"]');
  assert.match(await label('#mark'),/Used/);
  await totals(14,9,9);
  await tap('[data-ship=iron]');
  assert.match(await label('#windup'),/Strike stopped/);
  await totals(19,0,0);
  await tap('#clear');
  await tap('[data-ship=left]');
  await ready('#board[data-tone=open]');
  await totals(0,18,0);
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'b',code:'KeyB'});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'b',code:'KeyB'});
  await ready('#dialog[open] #parties');
  assert.equal(await ev(at('[data-cross]')),null);
  assert.match(await label('[data-party=kegRaid]'),/Deal 18 · Take 0 · 18 Wake/);
  await tap('[data-party=cutRig]');
  assert.match(await label('#enemyOrder'),/stopped/);
  await totals(4,9,0);
  await tap('#board');
  assert.ok(!await ev(at('#stations')+'.querySelector(".away")'));
  await screen(2);
  await tap('#board');
  await shot('order-parties-touch');
  await tap('[data-party=kegRaid]');
  await ready('#stations [data-station=guns].away');
  await totals(18,18,0);
  for(const i of [2,3,4,0]) {
    await screen(i);
    const size=await ev(`(()=>{const d=${doc},w=d.defaultView;
      const b=d.querySelector('#rack').getBoundingClientRect();
      return [w.innerWidth,w.innerHeight,d.documentElement.scrollWidth,b.bottom]})()`);
    assert.ok(size[2]<=size[0]+1 && size[3]<=size[1]+1,JSON.stringify(size));
    await shot('orders-raid-'+i);
  }
  assert.deepEqual((await ship()).battle,JSON.parse(saved).zones.drownedReach.ship.battle);
  await tap('#commit');
  await ready('#board[hidden]');
  const committed=await ship();
  assert.deepEqual(committed.battle.bells.turns[1].slots,['left','kegRaid',null,null]);
  assert.deepEqual([committed.hull,committed.battle.hp,committed.wake],[26,47,18]);
  await tap('#replay');
  await ready('#game[data-phase=movie]');
  await s.wait(2420);
  await shot('orders-raid-replay');
  await tap('#skip');
  await load(await read());
  assert.deepEqual((await ship()).battle,committed.battle);
  assert.ok(resume(await ship()).state.boarded);

  // Use the Mist flask on the first turn. Let the entire charged
  // attack play, then repair the guns and block the follow-up.
  await load(arrival);
  await drag('[data-ship=iron]','[data-index="3"]');
  await tap('#commit');
  await ready('#windup[data-tone=due]');
  await totals(0,0,18);
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await frame();
  await tap('#commit');
  await ready('#game[data-phase=movie]');
  // Each frame moves the film on by 150 ms at most. A software renderer
  // can take minutes over the eight seconds.
  assert.ok(await s.until(()=>ev('!!'+at('#game[data-phase=plot]')),150000),'The charged attack never finished');
  assert.equal((await ship()).hull,8);
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await load(await read());
  await ready('#stations [data-station=guns].broken');
  await tap('[data-ship=patch]');
  await ready('#stations [data-station=guns].threat');
  await tap('[data-card=brace]');
  await ready('#stations [data-station=guns].fix');
  await tap('[data-ship=right]');
  await tap('[data-card=bullseye]');
  await totals(23,13,0);
  await shot('orders-recovery');
  await tap('#commit');
  await ready('#game[data-phase=plot]');
  const recovered=resume(await ship()).state;
  assert.deepEqual(recovered.faults,[]);
  assert.deepEqual([recovered.hp,recovered.foe,recovered.mark],[8,42,'hooked']);
  console.log('Attacks, guard, boosts, interrupts, marks, both parties, reload, replay and repair passed on desktop and touch.');
}

// Load the original, open turn from version 2 to retain end-to-end
// coverage of its firing arcs, charge costs and saved crossing distances.
async function legacyTactics() {
  await ready('#loading[hidden]');
  const old=JSON.parse(await ev("sessionStorage.getItem('everwake.save')"));
  const b=old.zones.drownedReach.ship.battle;
  b.bells.tactics=2;
  b.hp=b.maxHp=58;
  await load(JSON.stringify(old));
  const label=sel=>ev(at(sel)+'.textContent');
  await ready('#loading[hidden]');
  await s.settleDialog('#start-dialog');
  assert.equal((await ship()).quarry,'steps');
  assert.equal((await ship()).battle.kind,'corsair');
  assert.match(await label('#windup'),/Chain volley.*Turn 2/);
  assert.match(await label('#windup'),/Stop with two hits/);
  assert.match(await label('#board'),/168 \/ 110 m/);
  const arrival=await ev("sessionStorage.getItem('everwake.save')");
  await shot('warning');
  await tap('#windup');
  assert.match(await label('#page'),/Both weapon hits/);
  await tap('#done');
  await tap('[data-ship=left]');
  await tap('[data-ship=iron]');
  await ready('#mark:not([hidden])');
  assert.match(await label('#windup'),/1 more hit/);
  await tap('[data-card=wick]');
  assert.match(await label('#windup'),/broken/);
  await tap('#clear');
  await tap('[data-ship=left]');
  await tap('[data-ship=iron]');
  await tap('#commit');
  await ready('#windup[data-tone=due]');
  const saved=await ev("sessionStorage.getItem('everwake.save')");
  await load(saved);
  assert.match(await label('#windup'),/Chain volley.*Now/);
  assert.match(await label('#mark'),/Hooked/);
  assert.match(await label('#enemyOrder'),/21/);
  await tap('#board');
  assert.ok(await ev(at('#parties')+'.querySelectorAll("button:disabled").length===2'));
  await tap('#done');
  await tap('[data-card="guns:2"]');
  assert.match(await label('#mark'),/Used/);
  assert.equal(await label('#numbers'),'Deal 19Take 0');
  await tap('#clear');
  await tap('[data-ship=right]');
  assert.match(await label('#windup'),/Evaded.*Clear/);
  await tap('#clear');
  await tap('[data-ship=left]');
  await ready('#board[data-tone=open]');
  assert.match(await label('#windup'),/Evaded.*Bow 6/);
  assert.match(await label('#board'),/126 \/ 155 m/);
  await shot('opening');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'b',code:'KeyB'});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'b',code:'KeyB'});
  await ready('#dialog[open] #parties');
  await shot('parties');
  await tap('[data-cross="1"]');
  assert.match(await label('#crossingNote'),/131 m/);
  assert.match(await label('[data-party=kegRaid]'),/Deal 18 · Take 6 · 18 Wake/);
  await tap('[data-party=cutRig]');
  assert.match(await label('#enemyOrder'),/stopped/);
  assert.equal(await label('#numbers'),'Deal 4Take 0');
  await tap('#board');
  assert.ok(!await ev(at('#stations')+'.querySelector(".away")'));
  await screen(2);
  await shot('opening-touch');
  await tap('#board');
  await shot('parties-touch');
  await tap('[data-cross="1"]');
  await tap('[data-party=kegRaid]');
  await ready('#stations [data-station=guns].away');
  assert.equal(await label('#numbers'),'Deal 18Take 6');
  for(const i of [2,3,4,0]) {
    await screen(i);
    const size=await ev(`(()=>{const d=${doc},w=d.defaultView;
      const b=d.querySelector('#rack').getBoundingClientRect();
      return [w.innerWidth,w.innerHeight,d.documentElement.scrollWidth,b.bottom]})()`);
    assert.ok(size[2]<=size[0]+1 && size[3]<=size[1]+1,JSON.stringify(size));
    await shot('raid-'+i);
  }
  await tap('#trace');
  await tap('[data-beat="1"]');
  await ready('[data-beat="1"][aria-pressed=true]');
  assert.match(await label('#routeLine'),/Powder raid · 131 m · 18 damage/);
  await tap('#trace');
  assert.deepEqual((await ship()).battle,JSON.parse(saved).zones.drownedReach.ship.battle);
  await tap('#commit');
  await ready('#board[hidden]');
  const committed=await ship();
  assert.deepEqual(committed.battle.bells.turns[1].slots,['left','kegRaid',null,null]);
  assert.equal(committed.wake,18);
  assert.equal(committed.hull,20);
  assert.equal(committed.battle.hp,33);
  await tap('#replay');
  await ready('#game[data-phase=movie]');
  await s.wait(2420);
  await shot('raid-replay');
  await tap('#skip');
  await load(await ev("sessionStorage.getItem('everwake.save')"));
  assert.deepEqual((await ship()).battle,committed.battle);
  assert.ok(resume(await ship()).state.boarded);
  assert.ok(await ev(at('#board')+'.hidden || '+at('#signals')+'.hidden'));
  // A late tack spends the Mist flask. Run a real-time strike through
  // the end of playback, then reload the flooded guns and patch them.
  await load(arrival);
  await drag('[data-ship=left]','[data-index="3"]');
  await tap('#commit');
  await ready('#windup[data-tone=due]');
  assert.equal(await label('#numbers'),'Deal 0Take 21');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await frame();
  await tap('#commit');
  await ready('#game[data-phase=movie]');
  await ready('#game[data-phase=plot]');
  assert.equal((await ship()).hull,5);
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await load(await ev("sessionStorage.getItem('everwake.save')"));
  await ready('#stations [data-station=guns].broken');
  await tap('[data-ship=patch]');
  assert.ok(await ev('!!'+at('#stations [data-station=guns].threat')),'straight ahead risks a second hit');
  await tap('#clear');
  await tap('[data-card=port]');
  await tap('[data-ship=patch]');
  await ready('#stations [data-station=guns].fix');
  await tap('[data-card=guns]');
  assert.equal(await label('#numbers'),'Deal 12Take 0');
  await shot('recovery');
  await tap('#commit');
  await ready('#game[data-phase=plot]');
  const recovered=resume(await ship()).state;
  assert.deepEqual(recovered.faults,[]);
  assert.equal(recovered.hp,5);
  assert.equal(recovered.foe,46);
  assert.equal(recovered.mark,'exposed');
  console.log('Interrupt, evasions, Hooked, both parties, preview, replay, real-time strike, reload and repair passed on desktop and touch.');
}
// Use saves made by the full campaign simulation (--bells --samples).
async function checkLate() {
  await wait("!!document.querySelector('.hud-button--sail') && !document.querySelector('dialog[open]')");
  await screen(2);
  await sample('guardian-1');
  const initial=await ship();
  await tap('#fleet');
  await tap('#withdraw');
  assert.ok((await ship()).battle);
  await tap('#withdraw');
  await wait("!!document.querySelector('#voyage .last-watch')");
  const saved=await ship();
  assert.equal(saved.shore,'harbour');
  assert.equal(saved.losses,initial.losses+1);
  assert.equal(saved.lastWatch.cause,'withdraw');
  assert.equal(saved.battle,null);
  assert.deepEqual(saved.bells.builds,initial.bells.builds);
  await shot('rescue-touch');
  console.log('Withdrawal required confirmation, preserved the ship and delivered the rescue report.');
  await sample('guardian-1');
  assert.equal((await ship()).quarry,'guardian');
  if(initial.battle.bells.tactics) assert.match(await ev(at('#enemyMove')+'.textContent'),/Next \d+ → \w+ · Break at /);
  await shot('guardian-touch');
  await tap('#waterRule');
  await shot('guardian-guide');
  await tap('#done');
  await play();
  await screen(0);
  const prize=await win();
  assert.ok(prize.relic && !prize.repeat);
  await shot('guardian-prize');
  if(prize.gear) await tap('#salvage');
  else {
    assert.ok(!await ev('!!'+at('#salvage')));
    await tap('#silver');
  }
  await wait("!!document.querySelector('#voyage[data-page=sever] .reach-dawn canvas')");
  const cleared=await ship();
  assert.equal(cleared.chains,1);
  assert.ok(cleared.bells.mods.includes(prize.relic.id));
  if(prize.gear) assert.equal(cleared.bells.levels[prize.gear.id],prize.gear.step);
  else assert.equal(cleared.bank,initial.bank+35+prize.coins);
  await shot('severed');
  await click('.reach-dawn [data-tab=deck]');
  await wait("!!document.querySelector('#voyage[data-page=deck]')");
  await click('[data-crew-deck]');
  await ready('#library[open]');
  await screen(2);
  await tap('#shopTab');
  const rare=Object.keys(cleared.bells.levels).find(id=>cleared.bells.levels[id]===1);
  if(rare && cleared.bank>=48) {
    const buy='[data-buy="'+rare+'"]';
    assert.match(await ev(at(buy)+'.textContent'),/Rare/);
    await tap(buy);
    const paid=await ship();
    assert.equal(paid.bank,cleared.bank-48);
    assert.equal(paid.bells.levels[rare],2);
    assert.equal(await ev(at(buy)),null);
    console.log('Rare equipment became available after the first chain and charged once.');
  }
  await tap('[data-scroll=upgrades]');
  await shot('relics-touch');
  if(await ev(at('[data-socket=eye]')+'.disabled')) {
    const equipped=cleared.bells.builds[cleared.hullId].mods[0];
    await tap('[data-socket="'+equipped+'"]');
  }
  await tap('[data-socket=eye]');
  await tap('#useDeck');
  await wait("!document.querySelector('#crew-orders')");
  assert.ok((await ship()).bells.builds[cleared.hullId].mods.includes('eye'));
  console.log('A touch turn, first chain cinematic, '+(prize.gear?'salvage':'full armoury payout')+', guaranteed relic and socket swap passed.');
  await screen(0);
  if(process.argv.includes('--convoy')) {
    await sample('escort');
    const escort=await ship();
    assert.equal(escort.quarry,'convoy');
    assert.match(await ev(at('#tender')+'.textContent'),/^Tender/);
    const turn=await play();
    assert.equal((await ship()).convoy.hp,turn.next.tender.hp);
    await shot('convoy');
    await win();
    await tap('#silver');
    await wait("!document.querySelector('#crew-orders')");
    const after=await ship();
    assert.ok(after.convoy?.stage>escort.convoy.stage ||
      after.delivered[escort.convoy.sea]>escort.delivered[escort.convoy.sea]);
    console.log('Protected the tender and advanced its actual contract.');
  }
  await sample('leviathan');
  assert.equal((await ship()).quarry,'abyss');
  await shot('abyss');
  await win();
  await tap('#silver');
  await wait("!!document.querySelector('#voyage[data-page=dawn] .reach-dawn canvas')");
  assert.ok((await ship()).finished);
  await shot('daybreak');
  console.log('Four Leviathan phases, payout and daybreak passed.');
}

try {
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  if(flat) await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const context=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(${webgl1} && type==='webgl2' || window!==parent && type.includes('webgl')) return null;
      return context.call(this,type,...args);
    };
  `});
  await screen(0);
  await reload();
  if(ships) await shipProgression();
  else if(legacy) await legacyTactics();
  else if(process.argv.includes('--tactics')) await tactics();
  else if(late) await checkLate();
  else if(process.argv.includes('--first-voyage')) await firstVoyage();
  else {
    await yard();
    await intercept();
    await land();
  }
  assert.deepEqual(s.logs.filter(l=>/^(EXC|error|LOG error)/.test(l)),[]);
} catch(e) {
  console.log((await ev(doc+'?.body?.innerText || document.body.innerText'))?.slice(-680));
  console.log(s.logs.slice(-6).map(line=>line.slice(0,300)));
  await shot('error');
  throw e;
} finally {
  await s.close();
  server.close();
}
