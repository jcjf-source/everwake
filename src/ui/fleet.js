import { fittingText } from '../bells/shipFit.js';
import { fittingUsage } from '../bells/shipText.js';
import { stormy } from '../world/seaWeather.js';
import { hexEquals } from '../world/hex.js';
import { landPath, seaPath, port, cleared } from '../world/seaChart.js';
import { SEAS, regionOf, inText, portName } from '../data/archipelago.js';
import { hullOf } from '../data/shipyard.js';
import { diveList, showDive } from './dive.js';
import { islandLine, stranded } from '../data/wanderers.js';
import { launchPage } from './launch.js';
import { fleetOrders, siteOrders, objective, atYard, contacts as nearby } from '../systems/fleet.js';
import { sailingChart } from '../render/sailingChart.js';
import { shipwright, paintHulls, yardView } from './shipwright.js';
import { shipSystems } from './shipSystems.js';
import { shipAtBerth } from '../systems/shipyard.js';
import { legendBook, lostGearBook } from './legendBook.js';
import { islandPage, islandSight } from './island.js';
import { islandLog } from './islandJobs.js';
import { islandTask } from '../systems/islandJourneys.js';
import { vaultView } from './vaultView.js';
import { islandGuard } from '../systems/landing.js';
import { STORIES } from '../data/islandStories.js';
import { seaPrize } from '../systems/seaPrizes.js';
import { pilots, escorts, prows } from './pilots.js';
import { seaLog } from './seaLog.js';
import { locker } from './locker.js';
import { plan, plotIntercept, shelterName } from './sailing.js';
import { inSight } from '../world/seaLife.js';
import { contactsBook, lookoutButton, lookoutPage, lookoutView, lookoutTurn, studyTarget } from './lookout.js';
import { stationsPage } from './stations.js';
import { firstLight, signalPage } from './signals.js';
import { charted, hails } from '../systems/seaSignals.js';
import { goal } from './firstChain.js';
import { coastRoutes, firstVoyage, prizeHeld, sentriesToGo } from '../systems/firstChain.js';
import { daybreak } from './daybreak.js';
import { harbourAtSea, harbourPage, pilotPage } from './harbour.js';
import { buttons, tab } from './fleetParts.js';
import { pageTabs, shelf, topTabs } from './fleetTabs.js';
import { contacts, courseButton, islands, seaPage } from './seaPage.js';
import { dockPage } from './dockPage.js';
import { bannersPage, crewPage, drillsPage } from './crewPage.js';
import { recordPage, storyPage } from './recordPage.js';
import { leadsPage } from './leads.js';
import { contractsPage } from './workPage.js';
import { focusAfter, question } from './fleetAsk.js';
import { PLACES, homeLine, homeNews, isleHome, placeButtons, placeHome, placeLine, wandererOf } from './isleHome.js';

// The pages about sailing rather than the ship herself: css/ui-kit-reach-screens.css dresses these.
const SAILING=['view','ports','log','leads','record','progress','stories','legends','salvage','signals','lookout','pilot'];

export function fleetPanel(dialog,options,show) {
  const {game,run}=options;
  const {ship:s,world:w}=game;
  let mode=options.page ?? (s.shore?'deck':'view'), dest=s.shore?null:options.planned??s.course;
  let route=dest&&seaPath(w,s,dest), prompt='', ask='', zoomAfter=!!dest;
  let pick=null, hull=s.hullId, turn=0;
  let chosen,sites,guard,closeDawn,answer;
  let book,look=0,back='deck',tale;
  const way=()=>route && plan(game,dest,route);
  function sighting() {
    const next=coastRoutes(game)[0];
    const guard=next && !next.open && w.chart.marks.find(m=>m.id===next.id);
    const quarry=s.bounty && w.chart.marks.find(m=>m.id===s.bounty);
    const close=s.shore?[]:nearby(w,s);
    return studyTarget(s,way(),[...close,quarry,guard].filter(Boolean));
  }
  function consult(subject=sighting()) {
    book=contactsBook(s,subject);
    look=lookoutTurn(subject);
  }
  if (mode==='lookout') consult();
  const layout={selected:null,group:null};
  let kind='all';
  const get=selector=>dialog.querySelector(selector);
  // Away from the quay with a course in mind. The Leviathan may come up first
  // (systems/surfacing.js): fight here, and the course is on the map after.
  function putOut(to) {
    if (!s.shore) return true;
    if (!run('cast')) return false;
    if (!s.battle) return true;
    options.plot(to);
    options.sfx.play('setOut');
    show();
    return false;
  }
  dialog.classList.add('fleet');
  dialog.insertAdjacentHTML('beforeend',`
    <aside class="fleet-menu"><nav aria-label="Ship and harbour"></nav><div class="fleet-pages"></div></aside>
    <div class="bell-map"></div>
    <div class="vault-screen"></div>
    <div class="sea-map"><canvas aria-label="Sailing chart"></canvas>
    <div class="chart-key">! Blockade　× Hunt　+ Wreck　≈ Shelter　▽ Dive${s.bells?'　✧ Signal':''}</div>
    <div class="chart-tools"><button data-zoom="1.4" aria-label="Zoom in">+</button>
    <button data-zoom="0" aria-label="Centre on ship">Ship</button>
    <button data-zoom=".7" aria-label="Zoom out">−</button></div></div>`);
  const pages=get('.fleet-pages'), nav=get('.fleet-menu nav');
  const scene=get('.sea-scene'),side=get('.fleet-menu');
  const map=sailingChart(get('.sea-map canvas'),game,at=>{
    const roaming=inSight(w,s).find(m=>hexEquals(m.at,at) || hexEquals(m.cutter.at,at));
    const target=roaming && plotIntercept(game,roaming.id);
    select(target?.destination??at);
  });
  // Lantern Isle in 3D (ui/isleHome.js), made when a captain first opens a page at its dock.
  let isle;
  const atHome=()=>options.isle && s.bells && s.shore==='harbour' && !s.battle && !s.dive && !s.below && atYard(game);
  function home() {
    if(!atHome()) return false;
    isle??=isleHome(dialog,{ship:s,quality:()=>options.quality,wanderer:wandererOf(game),ambience:options.ambience,sfx:options.sfx,showAll:options.showAll,turn:show,make:options.makeIsle,
      go(page) {
        mode=page;ask='';answer=null;pick=null;tale=undefined;
        if(page==='ships') { hull=s.hullId;turn=0; }
        pages.scrollTop=0;
        show();
      }});
    return isle.stands;
  }
  function select(at,frame=false) {
    ask='';
    dest=at;
    route=seaPath(w,s,at);
    if (route?.length>1) options.plot(at);
    prompt=route ? '' : 'No passage. Reefs, the rim and the abyss block your ship.';
    if (frame) {mode='deck';zoomAfter=true;}
    show();
  }
  // What the pages in the other files read. Only this file changes any of it.
  const panel=()=>({game,options,way,sighting,prompt});
  function content(menu) {
    const matching=prefix=>menu.filter(o=>o.id.startsWith(prefix+'.'));
    switch(mode) {
      case 'prizes': {
        const {key,cards,sea}=seaPrize(s);
        const chosen=cards.find(p=>p.id===pick);
        if (chosen) return `<h3>${chosen.name}</h3><p>${fittingText(s,chosen.id)}</p>
          <div class="fleet-grid">${buttons(matching('claim.'+key+'.'+chosen.id))}</div>
          <p>Your other fittings stay in the locker. You can swap them at any secure dock.</p>
          ${tab('prizes','Back to prizes')}`;
        return `<h3>Prize from ${inText(SEAS[sea].name)}</h3><p>${key%2?'Seven patrols defeated':'First blockade broken'}.
          ${cards.length?'Choose one fitting for your fleet or sell the prize.':'You own every fitting in this sea. Sell the prize for silver.'}</p>
          <div class="fleet-grid">${cards.map(p=>`<button class="fitting" data-pick="${p.id}">
            <small>${fittingUsage(s,p.id)}</small>
            <strong>${p.name}</strong><span>${fittingText(s,p.id)}</span><b>Choose fitting</b></button>`).join('')}
            ${buttons(matching('claim').filter(o=>o.id.endsWith('.silver')))}</div>`;
      }
      case 'signals': return signalPage(game,menu,buttons,answer,courseButton(way()),tale);
      case 'island': return islandPage(game,sites,guard,menu,buttons,!!get('.shore-tactics[open]'));
      case 'stories': return islandLog(game);
      case 'lookout': return lookoutPage(s,book,atYard(game),back,way()?.arrival);
      case 'ports': return islands(game);
      case 'legends': return legendBook(game,tale);
      case 'salvage': return lostGearBook(game);
      case 'harbour': return harbourPage(s);
      case 'pilot': return pilotPage(w,s);
      case 'dives': return diveList(game,menu,buttons);
      case 'launch': return launchPage(s,menu);
      case 'crew': return crewPage(s,menu);
      case 'banners': return bannersPage(s,menu);
      case 'hone': case 'cut': return drillsPage(game,menu,mode);
      case 'ships': return shipwright(s,menu,hull);
      case 'systems': return shipSystems(s,menu);
      case 'stations': return stationsPage(s,menu);
      case 'locker': return locker(s,menu,layout);
      case 'pilots': return pilots(s,menu,buttons,tab);
      case 'escorts': return escorts(s,menu,buttons,tab);
      case 'prows': return prows(s,menu,buttons,tab);
      case 'bounties': return contractsPage(game,menu);
      case 'leads': return leadsPage(game,kind,atYard(game),atYard(game)?lookoutButton(s,sighting()):'');
      case 'log': return storyPage(game);
      case 'record': return recordPage(panel(),menu);
      case 'progress': return seaLog(game);
      default:
        if(mode.startsWith('isle-')) return placeHome(s,mode.slice(5),w.shipping.bells,options.showAll);
        return s.shore?dockPage(panel(),menu):seaPage(panel(),menu);
    }
  }
  function render() {
    if ((mode==='dawn' && s.finished || mode==='sever' && s.chains) && !s.battle && !s.dive) {
      dialog.dataset.page=mode;
      dialog.dataset.phase=mode;
      nav.replaceChildren();
      pages.replaceChildren();
      get('.sea-orders').replaceChildren();
      closeDawn??=daybreak(dialog,options,mode==='sever'?s.chains:0);
      return;
    }
    closeDawn?.();
    closeDawn=null;
    const yard=atYard(game);
    const prize=!prizeHeld(s) && seaPrize(s);
    const inIsle=home();
    const stand=shelf(s,mode==='prizes' && !prize?'deck':mode,{yard,showAll:options.showAll,home:inIsle});
    mode=stand.mode;
    dialog.dataset.page=s.battle ? 'fight' : s.dive?'dive':s.below?'below':mode;
    dialog.toggleAttribute('data-sailing',SAILING.includes(dialog.dataset.page) || dialog.dataset.page==='deck' && !s.shore);
    const looking=dialog.dataset.page==='ships';
    const foe=dialog.dataset.page==='lookout'?book.entries[book.index]:null;
    const signal=dialog.dataset.page==='signals' && (answer?w.chart.marks.find(m=>m.id===answer):hails(w,s)[0]);
    sites=dialog.dataset.page==='island'?siteOrders(game):null;
    guard=sites?islandGuard(game,sites,chosen):null;
    const guest=sites?.[0]?.nearby && !chosen && stranded(s);
    const place=sites && !guest && !chosen && !sites.some(t=>t.nearby && t.index && !t.done && !t.needs) && w.chart.inland[s.shore];
    if (signal) options.view.scout({signal,sea:signal.sea});
    else if (guest) options.view.scout({guest,sea:regionOf(s.shore)});
    else if (place) options.view.scout({place,sea:regionOf(s.shore)});
    else if (guard) options.view.scout(guard);
    else if (foe) options.view.scout(foe,look);
    else options.view.inspect(looking?shipAtBerth(s,hull):null,turn);
    const mapUp=!s.shore && !s.battle && !s.dive && mode==='deck';
    if (mapUp && scene.parentNode!==side) side.append(scene);
    if (!mapUp && scene.parentNode!==dialog) dialog.insertBefore(scene,get('footer'));
    dialog.classList.toggle('chart-open',mapUp);
    // Hulls, the lookout and a signal have a picture of their own.
    const island=inIsle && !looking && !foe && !signal;
    isle?.show(island,stand.tab.place);
    options.view.rest(island && isle.near);
    // Its painted sky stands there for the moment before the island does.
    if(!island || !isle.near) dialog.removeAttribute('data-isle-near');
    else if(!isle.drawn) dialog.setAttribute('data-isle-near','');
    dialog.toggleAttribute('data-isle-page',inIsle);
    if (s.battle) return;
    const menu=fleetOrders(game);
    if(s.below) {
      get('.vault-screen').innerHTML=vaultView(s,menu,ask);
      return;
    }
    get('.vault-screen').replaceChildren();
    if (mode==='signals' && firstVoyage(s) && hails(w,s).length) get('[role=status]').textContent=firstLight(hails(w,s)[0]);
    if (mode==='island' && STORIES[s.shore] && s.note.startsWith(islandLine(s))) {
      get('[role=status]').textContent=w.chart.inland[s.shore]?
        'Follow the trail or fight a sentry. Beat the last guard to open the dock.':
        'Beat '+(sentriesToGo(s)===2?'both sentries':'a sentry')+', then the last guard, to open the dock. Your ship’s mark leads back.';
    }
    if (s.dive) {
      get('header [data-close]').textContent='Pause';
      return showDive(game,dialog,menu,buttons,ask);
    }
    nav.innerHTML=inIsle?placeButtons(s,stand):topTabs(stand);
    const old=pages.scrollTop;
    const news=inIsle && mode==='deck'?homeNews(s):'';
    const line=!inIsle || news?'':mode==='deck'?homeLine(s):mode===stand.tab.pages[0]?.[0]?placeLine(s,stand.tab.place):'';
    pages.innerHTML=ask?question(ask,menu):pageTabs(stand)+(mode==='deck'?news:line)+content(menu)+(mode==='deck'?line:'');
    pages.scrollTop=old;
    pages.querySelector('.coast-lights')?.addEventListener('toggle',e=>{
      if(e.target.open) e.target.scrollIntoView({block:'nearest'});
    });
    if (looking || mode==='deck' && yard) paintHulls(pages,s);
    get('.sea-sky').innerHTML=signal?`<small>${SEAS[signal.sea].name}</small><h2>${signal.name}</h2>`:guard||place||guest?islandSight(guard,place,guest):foe?lookoutView(foe,look,options.view.threeD):
      looking ? yardView(s,hull,turn,options.view.threeD) : `<small>${s.shore?'At anchor':shelterName(w,s)??(stormy(s,w)?'Squall':'Fair wind')} · Tide ${s.season+1}</small>
      <h2>${inIsle && isle.drawn && isle.look?PLACES[isle.look]:s.shore?portName(s.shore):hullOf(s).name}</h2>`;
    const task=mode==='island' && islandTask(game);
    const context=looking||foe ? 'In command · '+hullOf(s).name : task?.stop?task.stop.action+' · '+task.name:
      task && !cleared(s,s.shore) && !task.record.choice && !task.record.haul?'Choose a route · '+task.place.name+' or sentries':objective(s);
    get('.sea-context').innerHTML='<strong>'+s.bank+' silver</strong><span>'+context+'</span>';
    if (looking||foe) get('[role=status]').textContent='';
    const actions=get('.sea-orders');
    actions.innerHTML=mode==='view' ? buttons(contacts(menu))+
      (prize?tab('prizes','Prizes · '+prize.count):'')+courseButton(way())+buttons(menu.filter(o=>['rig','defend','kit'].includes(o.id)))+harbourAtSea(w,s) : '';
    actions.style.setProperty('--cols',Math.min(3,Math.max(1,actions.children.length)));
    if (mapUp) {
      map.set(route,zoomAfter);
      zoomAfter=false;
    }
    get('header [data-close]').textContent=s.shore?'Walk':'Back to map';
  }
  function click(el) {
    const done=press(el);
    if (done && dialog.open) focusAfter(dialog,el);
    return done;
  }
  function press(el) {
    const d=el.dataset;
    if (d.room!==undefined && s.below) {
      get('.vault-readout').textContent=d.room;
      return true;
    }
    if (closeDawn && d.tab!=='log' && !(mode==='sever' && d.tab==='deck')) return true;
    if (d.guard!==undefined) {
      chosen=d.guard;
      pages.scrollTop=0;
      show();
      get('.shore-guard [data-step="'+d.step+'"]')?.focus({preventScroll:true});
      return true;
    }
    if (d.contactIndex!==undefined && book) {
      book.index=Number(d.contactIndex);
      look=lookoutTurn(book.entries[book.index]);
      pages.scrollTop=0;
      show();
      get('.lookout [data-cycle="'+(d.cycle??1)+'"]').focus({preventScroll:true});
      return true;
    }
    if (d.look!==undefined && book) {
      look=Number(d.look);
      options.view.scout(book.entries[book.index],look);
      for (const button of scene.querySelectorAll('[data-look]')) button.setAttribute('aria-pressed',button===el);
      return true;
    }
    if (d.inspect!==undefined) {
      hull=Number(d.inspect);
      pages.scrollTop=0;
      show();
      if (d.tier) get('[data-tier="'+d.tier+'"]').focus({preventScroll:true});
      else if (d.cycle) get('[data-cycle="'+d.cycle+'"]').focus({preventScroll:true});
      else get('.yard-heading [data-cycle="1"]').focus({preventScroll:true});
      return true;
    }
    if (d.aspect!==undefined) {
      turn=Number(d.aspect);
      options.view.inspect(shipAtBerth(s,hull),turn);
      for (const button of scene.querySelectorAll('[data-aspect]')) button.setAttribute('aria-pressed',button===el);
      return true;
    }
    if (d.tab) {
      if(d.place) isle?.choose(d.place);
      tale=d.tale==null?undefined:Number(d.tale);
      if (d.tab==='lookout') {
        back=mode;
        consult(el.closest('.last-watch')?s.lastWatch?.enemy:undefined);
      }
      if (d.tab==='ships') {hull=Number(d.berth??s.hullId);turn=0;}
      mode=d.open??d.tab;pick=null;ask='';answer=null;
      layout.selected=null;
      layout.group=null;
      pages.scrollTop=0;
      show();
      // The last report has been read. It stays on the first page alone.
      const status=get('[role=status]');
      if(!['deck','view','island'].includes(mode) && status.textContent===s.note) status.textContent='';
      if(tale!=null) pages.querySelector('.legend[open] summary')?.focus();
      return true;
    }
    if (d.slot || d.group || 'clearSlot' in d) {
      layout.selected=d.slot && layout.selected!==d.slot ? d.slot : null;
      layout.group=d.group??'owned';
      pages.scrollTop=0;
      show();
      return true;
    }
    if (d.kind) { kind=d.kind;show();return true; }
    if (d.pick) { pick=d.pick;pages.scrollTop=0;show();return true; }
    if (d.zoom) { if (+d.zoom) map.zoom(+d.zoom);else map.centre();return true; }
    if (d.landfall || d.signalCourse) {
      const beacon=d.signalCourse && w.chart.marks.find(m=>m.id===d.signalCourse && m.type==='signal');
      const target=beacon && s.bells && charted(game,beacon) && !s.signals?.[beacon.id]?beacon.at:
        coastRoutes(game).find(r=>r.id===d.landfall)?.at ?? (goal(game)?.id===d.landfall?goal(game).at:null);
      if (!target || !seaPath(w,s,target) || !putOut(target)) return true;
      if (!run('course',target)) return true;
      options.plot(target);
      options.sfx.play('setOut');
      dialog.close();
      return true;
    }
    if (d.lead) {
      const lead=d.lead, island=lead.includes('.')?lead.split('.')[0]:null;
      if (island && island===s.shore) {mode='island';pages.scrollTop=0;show();return true;}
      const target=island?port(w,island).landing.water:w.chart.marks.find(m=>m.id===lead).at;
      if (!putOut(target)) return true;
      map.centre();
      pages.scrollTop=0;
      select(target,true);
      return true;
    }
    if ('wreck' in d) {
      if(!putOut(s.flotsam.at)) return true;
      map.centre();
      pages.scrollTop=0;
      select(s.flotsam.at,true);
      return true;
    }
    if (d.dest || d.mark) {
      const target=d.dest ? port(w,d.dest).landing.water : w.chart.marks.find(m=>m.id===d.mark).at;
      select(target,true);
      return true;
    }
    if ('export' in d) { get('[role=status]').textContent=options.exportSave();return true; }
    if ('trial' in d) { options.trial();return true; }
    if (d.walk) {
      const at=d.walk==='dock'?port(w,s.shore).landing.land:d.walk==='task'?islandTask(game).at:w.chart.sites[s.shore][+d.walk].at;
      const path=landPath(game,at);
      if (path?.length>1) options.walk(path.slice(1));
      return true;
    }
    if ('cancel' in d) { ask='';show();return true; }
    if (s.below?.length && ['below.leave','below.restart'].includes(d.order)) {
      ask=d.order;
      show();
      get('.vault-screen [data-cancel]')?.focus();
      return true;
    }
    if (ask==='dive.cut' && !('confirm' in d)) return true;
    if (d.order==='dive.cut' && (s.dive?.path.length || s.dive?.pumped)) {
      pages.scrollTop=0;
      ask=d.order;
      show();
      return true;
    }
    if (['season','tow','withdraw','abandon'].includes(d.order) || d.order?.startsWith('cut.')) {ask=d.order;show();return true;}
    if (s.battle) return false;
    if ('intercept' in d) {
      const course=plotIntercept(game,d.intercept);
      if(course) select(course.destination,true);
      return true;
    }
    if ('bypass' in d) {
      const other=way()?.water.other;
      if(other?.returnTo) {
        options.plot(dest,true);
        dialog.close();
      } else if(other) select(other.to,true);
      return true;
    }
    if ('sail' in d) {
      if (route?.length>1) { options.sail(dest);dialog.close(); }
      return true;
    }
    const id=d.order??ask;
    ask='';
    if (!run(id,dest)) return true;
    if(id.startsWith('quest.') || id.startsWith('below.')) {
      mode='island';
      pages.scrollTop=0;
      chosen=undefined;
      options.sfx.play(id==='quest.enter'?'seaBelow':s.below?'stepWet':id==='below.leave'?'arrive':id.startsWith('below.')?'relic':'choose');
      show();
      get(s.below?'.vault-readout':'.isle-job button')?.focus({preventScroll:true});
      return true;
    }
    if(id.startsWith('answer.')) {
      answer=id.split('.')[1];
      tale=undefined;
      if(dest) route=seaPath(w,s,dest);
      pages.scrollTop=0;
    }
    if(id.startsWith('guide.')) { chosen=undefined;pages.scrollTop=0; }
    if (id.startsWith('hull.')) {
      hull=s.hullId;
      pages.scrollTop=0;
    }
    if (id.startsWith('swap.') || id.startsWith('part.')) {
      layout.selected=null;
      if (id.startsWith('swap.') || layout.group==='market') {
        layout.group='owned';
        pages.scrollTop=0;
      }
    }
    if (id.startsWith('claim.')) {
      pick=null;
      pages.scrollTop=0;
      if (!s.shore && !seaPrize(s)) mode='view';
    }
    if (id==='rig' && dest) route=seaPath(w,s,dest);
    if (id==='dive.cut' || id==='dive.rise' || id==='dive.lift' || id.startsWith('mark.dive-')) {
      mode='view';
      pages.scrollTop=0;
    }
    if (id==='cast') {
      options.sfx.play('setOut');
      if (s.battle) show();
      else dialog.close();
      return true;
    }
    if (id==='land' || id==='tow' || /^(passage|pilot|escort)\./.test(id)) {
      chosen=undefined;
      dest=route=null;
      mode=d.then??'deck';
      pages.scrollTop=0;
      map.centre();
    }
    if (game.battle || id==='land') { dialog.close();return true; }
    const sound=id.startsWith('answer.')?'seaBell':id==='dive.lift'?'relic':id==='dive.pump'?'gear':id==='dive.rise'?'arrive':
      id==='dive.cut'?'flee':id.startsWith('mark.dive-')?'seaBelow':
      id.startsWith('dive.')?'stepWet':/^(raise|build)\./.test(id)||id==='launch'||id.startsWith('rebuild.')?'upgrade':'choose';
    options.sfx.play(sound);
    show();
    if (s.dive && !ask) {
      pages.scrollTop=0;
      const lane=get('.bell-choice[data-order="'+id+'"]:enabled');
      (lane??get('.bell-choice:enabled,.bell-tools button:enabled'))?.focus({preventScroll:true});
    }
    if (id==='launch' || id.startsWith('party.')) get('.launch-heading button, .shore-tactics summary')?.focus();
    return true;
  }
  return {render,click,close(){closeDawn?.();isle?.close();map.close();},reset(firstLight=false,sever=false,signal=null){
    pages.scrollTop=0;
    answer=signal;
    mode=signal?'signals':firstLight?'dawn':sever?'sever':s.shore?'deck':'view';
    if(s.shore) {dest=route=null;map.centre();}
    else if (dest) route=seaPath(w,s,dest);
  }};
}
