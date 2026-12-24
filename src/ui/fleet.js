import { playtest, saveLine } from './voyageSave.js';
import { fittingText } from '../bells/shipFit.js';
import { bannerText, fittingUsage, mateText, prowText } from '../bells/shipText.js';
import { deckButton } from './crewOrders.js';
import { waterAt } from '../world/seaRegions.js';
import { seaBrief } from './seaRules.js';
import { beacons, beaconRange, BEACON_HUSH, stormy } from '../world/seaWeather.js';
import { hexDistance, hexEquals } from '../world/hex.js';
import { landPath, seaPath, port, cleared } from '../world/seaChart.js';
import { SEAS, REGIONS, docksNeeded, inWords, regionOf, flagship, inText, portName } from '../data/archipelago.js';
import { HULLS, PARTS, hullOf, knots } from '../data/shipyard.js';
import { diveList, showDive } from './dive.js';
import { OFFICERS, drills, mate, renown, landingRules, landingRank } from '../data/company.js';
import { islandLine, stranded } from '../data/wanderers.js';
import { launchPage, launchButton } from './launch.js';
import { deckSize } from '../systems/deck.js';
import { fleetOrders, siteOrders, objective, atYard, moored, progressIn, contacts as nearby } from '../systems/fleet.js';
import { FOES } from '../systems/naval.js';
import { sailingChart } from '../render/sailingChart.js';
import { dockHulls, shipwright, paintHulls, yardView } from './shipwright.js';
import { shipSystems } from './shipSystems.js';
import { shipAtBerth } from '../systems/shipyard.js';
import { legendBook, lostGearBook } from './legendBook.js';
import { LOST_GEAR } from '../bells/salvage.js';
import { canTune } from '../bells/tuning.js';
import { fittedDeck, modOwned } from '../bells/armoury.js';
import { BANNERS, bannerRank, honours } from '../data/banners.js';
import { islandPage, islandSight } from './island.js';
import { islandLog, questCount, lanternLog } from './islandJobs.js';
import { islandTask } from '../systems/islandJourneys.js';
import { vaultView } from './vaultView.js';
import { islandGuard } from '../systems/landing.js';
import { STORIES } from '../data/islandStories.js';
import { seaPrize } from '../systems/seaPrizes.js';
import { destination, FIGUREHEADS } from '../data/convoys.js';
import { pilots, escorts, prows, convoyLead } from './pilots.js';
import { seaLog, timeLog } from './seaLog.js';
import { locker } from './locker.js';
import { chaseOrder, plan, plotIntercept, shelterName } from './sailing.js';
import { courseLabel, seaWatch } from './seaOutlook.js';
import { inSight } from '../world/seaLife.js';
import { deepSailing } from '../world/seaLanes.js';
import { readingWater } from './seaGuide.js';
import { contactsBook, lookoutPage, lookoutView, lookoutButton, lookoutTurn, studyTarget } from './lookout.js';
import { stationsButton, stationsPage } from './stations.js';
import { lastWatchPanel } from './lastWatch.js';
import { firstLight, signalButton, signalPage } from './signals.js';
import { charted, hails } from '../systems/seaSignals.js';
import { coastBook, departure, nextPort, seaOpened } from './firstChain.js';
import { seaTale, seaTales } from './seaTale.js';
import { coastRoutes, firstVoyage, hasDock, prizeHeld } from '../systems/firstChain.js';
import { daybreak } from './daybreak.js';
import { harbourAtSea, harbourKnown, harbourOffer, harbourPage, officers, openAtSea, pilotPage } from './harbour.js';

// The pages about sailing rather than the ship herself: css/ui-kit-reach-screens.css dresses these.
const SAILING=['view','ports','log','progress','stories','legends','salvage','signals','lookout','pilot'];
const buttons = (rows,lit='') => rows.map(o=>`<button ${o.id===lit?'class="coast-course" ':''}data-order="${o.id}" ${o.disabled?'disabled':''}><strong>${o.label}</strong>
  <small>${o.hint}</small></button>`).join('');
const tab = (id,name)=>`<button data-tab="${id}">${name}</button>`;
const text = str => String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const face = (o,sub,desc,cls='')=>`<button data-order="${o.id}" class="fitting ${cls}" ${o.disabled?'disabled':''}>
  <small>${sub}</small><strong>${o.label}</strong><span>${desc}</span><b>${o.hint}</b></button>`;

// Until the first dock is won most of the yard is no use, so its tabs wait for
// it. Whatever a captain already owns, from an older save or a tide before,
// keeps its page. The menu's "Show everything" holds nothing back.
const OWNS={
  harbour:harbourKnown,
  ships:s=>s.fleet.some(i=>HULLS[i].price) || s.refits?.some(Boolean),
  systems:s=>Object.values(s.ranks).some(Boolean),
  locker:s=>s.parts.length>3,
  crew:s=>drills(s)>0 || !!s.trained || !!s.launch || mate(s)!=='bryn' || !!s.honours?.length || !!s.recruits?.length,
  pilots:s=>!!s.convoy || s.prow!=null || !!s.delivered?.some(Boolean) || !!s.carvings?.some(Boolean),
  bounties:s=>!!s.bounty || s.contracts>0,
  legends:s=>s.taken.some(id=>id.startsWith('legend-')),
  dives:s=>!!s.bell || s.pearls>0 || !!s.etched?.length || s.sites.some(id=>id.endsWith('.0')),
};
export const tabShown=(s,id,showAll=false)=>showAll || !s.bells || hasDock(s) || !OWNS[id] || !!OWNS[id](s);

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
  const layout={selected:null,group:'all'};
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
    <aside class="fleet-menu"><nav></nav><div class="fleet-pages"></div></aside>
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
  function select(at,frame=false) {
    ask='';
    dest=at;
    route=seaPath(w,s,at);
    if (route?.length>1) options.plot(at);
    prompt=route ? '' : 'No passage. Reefs, the rim and the abyss block your ship.';
    if (frame) {mode='deck';zoomAfter=true;}
    show();
  }
  function targets() {
    const picks = [port(w,'harbour'),...REGIONS.flat().map(id=>port(w,id))];
    return SEAS.map((sea,i)=>{
      const places=picks.filter(p=>regionOf(p.id)===i);
      const open=i<=s.chains;
      return `<div class="sea-title" style="color:${sea.colour}">${i+1} · ${sea.name} · ${progressIn(s,i)}/7</div>
        <p>${text(sea.lore)}</p>${seaBrief(i,null,s)}<div class="fleet-grid">${places.map(p=>{
          const need=flagship(p.id) && progressIn(s,i)<docksNeeded(i);
          const guard=w.chart.marks.find(m=>m.id===p.id);
          const label=cleared(s,p.id) ? 'Safe anchorage' : !open ? 'Sealed' : need ? 'Needs '+inWords(docksNeeded(i))+' docks'
            : s.taken.includes(p.id) ? 'Open beach' : FOES[guard.kind].name;
          const ally=stranded(s,p.id);
          return `<button data-dest="${p.id}" ${!open || need ? 'disabled':''}><strong>${flagship(p.id)?'◆ ':''}${p.name}</strong>
            <small>${label} · ${hexDistance(s.at,p.landing.water)} nm away</small>
            ${w.chart.inland[p.id]?'<small>'+w.chart.inland[p.id].name+'</small>':''}
            ${ally && open ? '<small>Unlit lantern'+(s.visits.includes(p.id)?' · '+ally.name:'')+'</small>' : ''}</button>`;
        }).join('')}</div>`;
    }).join('')+(s.chains===6&&!s.finished ? '<button data-mark="abyss">The Black Abyss · Leviathan</button>' : '');
  }
  function journal(menu) {
    const count=(n,label)=>n+' '+label+(n===1?'':'s');
    return `<h3>Captain’s log</h3><p>${objective(s)}</p>
      ${signalButton(game)}
      ${seaTales(game)}${coastBook(game,true)}
      ${lookoutButton(s,sighting())}
      <div class="fleet-summary">Tide ${s.season+1} · ${s.miles} nm · ${count(s.kills,'naval win')} · ${count(s.contracts,'contract')} · ${count(s.losses,'rescue')}</div>
      <p>${s.visits.length-1}/42 islands visited · ${s.sites.length}/168 sites cleared · ${s.chains}/6 chains broken · ${count(s.victories,'Leviathan')} slain</p>
      <div class="fleet-grid">${tab('progress','Regional charts')}
      ${tab('stories','Island stories · '+questCount(s)+'/6')}
      ${s.bells?tab('salvage','Lost gear · '+LOST_GEAR.filter(m=>modOwned(s,m)).length+'/'+LOST_GEAR.length):''}
      <button data-export>Export campaign</button>
      ${s.finished?tab('dawn','Replay the first morning'):''}
      ${s.chains?tab('sever','Replay chain '+s.chains):''}
      ${playtest() && s.shore==='harbour'?'<button data-trial>Skiff trial</button>':''}${buttons(menu.filter(o=>['tow','season','abandon'].includes(o.id)))}</div>
      ${lanternLog(s)}${timeLog(s)}${lastWatchPanel(s)}
      <p>${beacons(w,s).length}/18 beacons lit. Visit Pilots at any secure dock to escort a tender.</p>
      ${lightList()}
      <p>Each sea awards a prize for breaking its first blockade and another for defeating seven marked patrols.</p>
      ${s.flotsam?'<p>Salvage · '+s.flotsam.cargo+' cargo is still afloat. Cast off and plot for your wreck. The next cargo wreck will replace it.</p>':''}
      <p class="save-line">${text(saveLine(options.saveStatus?.()))} Export campaign for a copy to keep. Menu → Import save loads it again.</p>
      ${s.reports.map(note=>'<p class="log-line">'+text(note)+'</p>').join('')}`;
  }
  function lightList() {
    const lights=beacons(w,s);
    if (!lights.length) return '';
    const distance=b=>hexDistance(b.at,s.at);
    const dock=s.shore && !moored(game);
    const lead=b=>{
      const here=s.shore===b.id || !s.shore && !distance(b);
      const action=here?'Here':dock?'Walk to the ship':s.shore?'Cast off & plot':'Plot course';
      return `<button data-lead="${b.id}.light" ${here || dock?'disabled':''}><strong>${b.name}</strong>
        <small>${distance(b)} nm · ${action}</small></button>`;
    };
    return `<details class="legend coast-lights"><summary>Beacon routes</summary>
      <p>Within ${beaconRange(s)} nm of a lit mooring, lose ${BEACON_HUSH} Wake per mile. No squalls or pursuit.
      Patrols and blockades still fight. Powder can still call a breach while the Leviathan lives.</p>
      <div class="fleet-grid">${lights.sort((a,b)=>distance(a)-distance(b)).map(lead).join('')}</div></details>`;
  }
  function courseButton(crossing=way()) {
    if (!crossing) return '';
    const {other,harm}=crossing.water;
    const label=courseLabel(crossing);
    return `<button class="sail-leg" data-sail ${label.startsWith('Risk')?'data-risk':''}>${label==='Sail'?'Sail on the map':label}
      <small class="${harm || crossing.intercept?'alert':''}">${crossing.detail}</small></button>`+
      (other?`<button data-bypass>${other.label}<small>${other.cost || 'Compare courses'}${other.returnTo?' · On the map':''}</small></button>`:'');
  }
  const contacts=menu=>menu.filter(o=>o.id==='land'||o.id==='recover'||o.id.startsWith('mark.'));
  function watch() {
    if(!deepSailing(s)) return '';
    const {chase,wash}=seaWatch(w,s);
    const offer=chase && !chase.near && chaseOrder(game,chase);
    return `${wash?'<p class="alert">'+wash+'</p>':''}
      ${offer?`<button data-intercept="${chase.target.id}">Intercept ${chase.name} · ${chase.bearing}
        <small>${offer.late?'Flare will be out':chase.payout?'Save '+chase.target.cutter.name+' · '+chase.payout:'Hunting beyond the patrols'}</small></button>`:''}
      <details class="legend"><summary>Reading the water</summary>${readingWater()}</details>`;
  }
  function sea(menu) {
    const here=w.islands.find(i=>hexEquals(i.landing.water,s.at));
    const contact=contacts(menu);
    const crossing=way();
    const steer=courseButton(crossing);
    const arrival=crossing?.arrival;
    const study=crossing?.lookout || contact.some(o=>o.id.startsWith('mark.'));
    return `<h3>${here?.name ?? 'At sea'}</h3>
      ${convoyLead(s,menu,buttons)}
      <div class="fleet-grid">${buttons(contact)}${steer}
        ${!steer && !contact.length ? '<button data-tab="ports">Choose destination</button>':''}
        <button data-tab="view">Look to sea</button>
        ${buttons(menu.filter(o=>o.id==='kit'||o.id==='rig'))}${harbourAtSea(w,s)}</div>
      ${signalButton(game)}
      ${watch()}
      ${study?lookoutButton(s,sighting()):''}
      ${seaBrief(arrival?.sea??waterAt(w,s),arrival,s)}
      ${lightList()}
      <p>${prompt || (steer ? 'Gold shows your course to the first stop. Dark patches are squalls.' : 'Choose an island or tap the water for a longer passage. Drag to pan.')}</p>
      ${s.bounty ? '<button data-mark="'+s.bounty+'">Track bounty</button>' : ''}
      ${s.flotsam && !contact.some(o=>o.id==='recover')?'<button data-wreck>Plot for your wreck · '+s.flotsam.cargo+' cargo</button>':''}
      ${!s.kills ? '<button data-dest="gulls">Plot for Gull Rock</button>' : ''}`;
  }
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
      case 'signals': return signalPage(game,menu,buttons,answer,courseButton(),tale);
      case 'island': return islandPage(game,sites,guard,menu,buttons,!!get('.shore-tactics[open]'));
      case 'stories': return islandLog(game);
      case 'lookout': return lookoutPage(s,book,atYard(game),back,way()?.arrival);
      case 'ports': return targets();
      case 'legends': return legendBook(game,tale);
      case 'salvage': return lostGearBook(game);
      case 'harbour': return harbourPage(s);
      case 'pilot': return pilotPage(w,s,buttons);
      case 'dives': return diveList(game,menu,buttons);
      case 'launch': return launchPage(s,menu);
      case 'crew': {
        const rank=renown(s), perks=landingRules(s);
        return `<h3>Company · Rank ${rank}/6</h3>
          <p>Every port and naval win builds experience. The launch can bring rank ${landingRank(s)} ashore.</p>
          ${launchButton(s)}
          <p>Start with ${perks.startWard} Ward · Guard +${perks.guardPlus} · Block +${perks.blockPlus} · Glow +${perks.glowStart} · Basic attack Burn ${perks.attackBurn}</p>
          <div class="fleet-grid">${tab('hone','Hone cards · '+drills(s))}${tab('cut','Cut cards')}</div>
          <div class="sea-title">Ship banners · ${s.honours?.length??0} oaths kept</div>
          ${tab('banners','Choose a banner')}
          ${stationsButton(s)}
          ${officers(s,menu)}`;
      }
      case 'banners':
        return '<h3>Ship banners</h3><p>Search an island before engaging its sentries to swear an oath. Keep one, three and six oaths in the same sea to raise a banner’s rank. Only one can fly.</p>'+
          tab('crew','Back to crew')+'<div class="fleet-grid">'+matching('banner').map((o,i)=>{
            const rank=bannerRank(s,i);
            return face(o,SEAS[i].name+' · '+honours(s,i)+'/7',bannerText(s,i,rank||1),s.banner===i?'installed':'');
          }).join('')+'</div>';
      case 'hone': case 'cut':
        return `<h3>${deckSize(game)} cards · ${drills(s)} drills</h3>
          <p>Each new outpost and every fourth naval victory earns a drill.
          ${mode==='hone'?'Spend one to hone every copy for this expedition. The improved effect is shown.':'Spend one to remove one copy from your expedition deck.'}</p>
          <div class="fleet-grid">${tab('crew','Back to crew')}${mode==='hone'?tab('cut','Cut cards'):tab('hone','Hone cards')}</div>
          <div class="sea-title">${mode==='hone'?'Hone a card':'Cut a card'}</div>
          <div class="fleet-grid">${buttons(matching(mode)) || '<p>No eligible cards.</p>'}</div>`;
      case 'ships': return shipwright(s,menu,hull);
      case 'systems': return shipSystems(s,menu);
      case 'stations': return stationsPage(s,menu);
      case 'locker': return locker(s,menu,layout);
      case 'pilots': return pilots(s,menu,buttons,tab);
      case 'escorts': return escorts(s,menu,buttons,tab);
      case 'prows': return prows(s,menu,buttons,tab);
      case 'bounties': return '<h3>Hunting contracts</h3><p>Take one at a time. A new contract replaces the old one. Follow the marked quarry on your chart.</p><div class="fleet-grid">'+
        buttons(matching('bounty'))+'</div>';
      case 'log': return journal(menu);
      case 'progress': return tab('log','Back to log')+seaLog(game);
      default: {
        if (!s.shore) return sea(menu);
        const boss=menu.find(o=>o.id==='boss'),tune=canTune(s) && !fittedDeck(s).tuned;
        const plot=departure(game,!tune);
        // Nothing sailed yet: a ship to choose, somewhere to go, and the deck.
        if (s.bells && !options.showAll && !hasDock(s) && !s.miles && !s.kills) return `${dockHulls(s,menu,true)}
          <div class="fleet-grid">${plot}${deckButton(s,w.shipping.bells)}</div>
          <p class="save-line">${text(saveLine(options.saveStatus?.()))} Export a file from the Log for a copy to keep.</p>`;
        return `${seaOpened(game)}${dockHulls(s,menu)}
          <div class="fleet-grid">${boss?`<button ${tune?'':'class="coast-course" '}data-order="boss"><strong>${boss.label}</strong><small>${boss.hint}</small></button>`:''}${plot}${buttons(menu.filter(o=>o.id==='cast' || o.id==='rest' && !plot || o.id==='refit'&&!o.disabled),boss || plot || tune?'':'cast')}
          ${deckButton(s,w.shipping.bells)}
          ${tab('locker','Fittings · '+s.slots.length+'/'+hullOf(s).slots)}${tab('systems','Systems')}</div>
          ${harbourOffer(s,menu)}
          ${lastWatchPanel(s,true)}
          ${s.miles?coastBook(game)+seaTale(game,s.chains)+signalButton(game):''}
          ${plot?'<div class="fleet-grid">'+buttons(menu.filter(o=>o.id==='rest'))+'</div>':''}
          ${seaBrief(s.convoy?.sea??s.chains,null,s)}
          ${launchButton(s)}${stationsButton(s)}${lookoutButton(s,sighting())}
          ${s.chains?'<p>'+tab('escorts',s.convoy?'Next · '+portName(destination(s.convoy)):'Escort a convoy')+' '+tab('prows','Figureheads')+'</p>':''}
          ${s.prow!=null?'<p><b>'+FIGUREHEADS[s.prow][0]+'</b> · '+prowText(s,s.prow,s.carvings[s.prow])+'</p>':''}
          <div class="sea-title">First mate · ${OFFICERS[mate(s)].name}${s.banner!=null?' · '+BANNERS[s.banner].name:''}</div>
          <p>${mateText(s,mate(s))} ${drills(s)>0 ? 'You have '+drills(s)+' crew drills.':''}</p>
          <div class="sea-title">On board</div>${s.slots.map(id=>'<p class="log-line"><b>'+PARTS[id].name+'</b> · '+fittingText(s,id)+'</p>').join('')}
          <p>${SEAS[Math.min(5,s.chains)].lore}</p>
          <div class="fleet-grid">${tab('progress','Regional charts')}<button data-export>Export campaign</button></div>
          <p class="save-line">${text(saveLine(options.saveStatus?.()))} Export a file for a copy to keep.</p>`;
      }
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
    const landOnly=s.shore && !yard;
    const tabs = !s.shore ? {deck:'Chart',ports:'Islands',log:'Log'}
      : landOnly ? {island:'Island',log:'Log'} :
      {deck:'Dock',...(s.shore==='harbour'?{harbour:'Harbour'}:{island:'Island'}),ships:'Hulls',systems:'Systems',locker:'Fittings',crew:'Crew',pilots:'Pilots',bounties:'Bounties',log:'Log'};
    const parent=mode==='progress'||mode==='stories'||mode==='lookout'||['signals','salvage'].includes(mode) && s.bells?'log':yard && (mode==='stations'?'systems':
      ['hone','cut','banners','launch'].includes(mode)?'crew':['prows','escorts'].includes(mode)?'pilots':null) || openAtSea(s,mode) && 'view';
    const prize=!prizeHeld(s) && seaPrize(s);
    for(const id of Object.keys(tabs)) if(!tabShown(s,id,options.showAll)) delete tabs[id];
    if (prize) tabs.prizes='Prizes · '+prize.count;
    if (tabShown(s,'legends',options.showAll)) tabs.legends='Legends';
    if ((!s.shore || yard) && tabShown(s,'dives',options.showAll)) tabs.dives='Dives';
    if (!Object.hasOwn(tabs,mode) && !parent && !(mode==='view'&&!s.shore)) mode=landOnly?'island':'deck';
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
        'Follow the trail or fight the sentries. Beat the last guard to open the dock.':
        'Beat the sentries, then the last guard, to open the dock. Your ship’s mark leads back.';
    }
    if (s.dive) {
      get('header [data-close]').textContent='Pause';
      return showDive(game,dialog,menu,buttons,ask);
    }
    nav.innerHTML=Object.entries(tabs).map(([id,label])=>tab(id,label)).join('');
    nav.querySelector('[data-tab="'+(parent||mode)+'"]')?.setAttribute('aria-current','page');
    const old=pages.scrollTop;
    pages.innerHTML=ask ? `<h3>Confirm order</h3><p>${ask==='withdraw'?'Abandon the oath? The local challenge and its reward will be gone for this tide.':
      ask==='abandon'?'Release the convoy? You will need to sail this route again from the first port.':
      ask.startsWith('cut.')?'Spend a drill to remove one '+menu.find(o=>o.id===ask).label+' from your current deck?':
      ask==='tow'?'Return home and forfeit all unbanked cargo?':'Begin a stronger tide? All island stories, favours, sites, contracts, unclaimed prizes and encounters reset. Your ship and silver carry over.'}</p>
      <button data-confirm>Proceed</button> <button data-cancel>Cancel</button>` : content(menu);
    pages.scrollTop=old;
    pages.querySelector('.coast-lights')?.addEventListener('toggle',e=>{
      if(e.target.open) e.target.scrollIntoView({block:'nearest'});
    });
    if (looking || mode==='deck' && yard) paintHulls(pages,s);
    get('.sea-sky').innerHTML=signal?`<small>${SEAS[signal.sea].name}</small><h2>${signal.name}</h2>`:guard||place||guest?islandSight(guard,place,guest):foe?lookoutView(foe,look,options.view.threeD):
      looking ? yardView(s,hull,turn,options.view.threeD) : `<small>${s.shore?'At anchor':shelterName(w,s)??(stormy(s,w)?'Squall':'Fair wind')} · Tide ${s.season+1}</small>
      <h2>${s.shore?portName(s.shore):hullOf(s).name}</h2>`;
    const task=mode==='island' && islandTask(game);
    const context=looking||foe ? 'In command · '+hullOf(s).name : task?.stop?task.stop.action+' · '+task.name:
      task && !cleared(s,s.shore) && !task.record.choice && !task.record.haul?'Choose a route · '+task.place.name+' or sentries':objective(s);
    get('.sea-context').innerHTML='<strong>'+s.bank+' silver</strong><span>'+context+'</span>';
    if (looking||foe) get('[role=status]').textContent='';
    const actions=get('.sea-orders');
    actions.innerHTML=mode==='view' ? '<button data-close>Back to map</button>'+buttons(contacts(menu))+
      (prize?tab('prizes','Prizes · '+prize.count):'')+courseButton()+buttons(menu.filter(o=>['rig','defend','kit'].includes(o.id)))+harbourAtSea(w,s)+
      tab('deck','Chart')+tab('log','Log') : '';
    actions.style.setProperty('--cols',Math.min(3,Math.max(1,actions.children.length)));
    if (mapUp) {
      map.set(route,zoomAfter);
      zoomAfter=false;
    }
    get('header [data-close]').textContent=s.shore?'Walk':'Back to map';
  }
  function click(el) {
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
      tale=d.tale==null?undefined:Number(d.tale);
      if (d.tab==='lookout') {
        back=mode;
        consult(el.closest('.last-watch')?s.lastWatch?.enemy:undefined);
      }
      if (d.tab==='ships') {hull=Number(d.berth??s.hullId);turn=0;}
      mode=d.tab;pick=null;ask='';answer=null;
      layout.selected=null;
      layout.group='all';
      pages.scrollTop=0;
      show();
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
    if (d.pick) { pick=d.pick;pages.scrollTop=0;show();return true; }
    if (d.zoom) { if (+d.zoom) map.zoom(+d.zoom);else map.centre();return true; }
    if (d.landfall || d.signalCourse) {
      const beacon=d.signalCourse && w.chart.marks.find(m=>m.id===d.signalCourse && m.type==='signal');
      const target=beacon && s.bells && charted(game,beacon) && !s.signals?.[beacon.id]?beacon.at:
        coastRoutes(game).find(r=>r.id===d.landfall)?.at ?? (nextPort(game)?.id===d.landfall?nextPort(game).at:null);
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
  return {render,click,close(){closeDawn?.();map.close();},reset(firstLight=false,sever=false,signal=null){
    pages.scrollTop=0;
    answer=signal;
    mode=signal?'signals':firstLight?'dawn':sever?'sever':s.shore?'deck':'view';
    if(s.shore) {dest=route=null;map.centre();}
    else if (dest) route=seaPath(w,s,dest);
  }};
}
