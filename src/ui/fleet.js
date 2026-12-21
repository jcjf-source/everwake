import { hexDistance, hexEquals } from '../world/hex.js';
import { landPath, seaPath, port, cleared, availableMarks, nextLeg } from '../world/seaChart.js';
import { SEAS, REGIONS, regionOf, flagship, portName } from '../data/archipelago.js';
import { PARTS, hullOf, rangeOf, gradeOf } from '../data/shipyard.js';
import { diveList, showDive } from './dive.js';
import { OFFICERS, officerAt, drills, mate, renown, landingRules } from '../data/company.js';
import { deckSize } from '../systems/deck.js';
import { fleetOrders, siteOrders, objective, atYard, progressIn, moored } from '../systems/fleet.js';
import { FOES } from '../systems/naval.js';
import { sailingChart } from '../render/sailingChart.js';
import { shipArt } from '../render/voyageArt.js';
import { legendBook } from './legendBook.js';
import { LEGENDS } from '../data/legends.js';
import { BANNERS, bannerRank, honours, sworn } from '../data/banners.js';
import { STORIES, oathAt } from '../data/islandStories.js';
import { seaPrize } from '../systems/seaPrizes.js';
import { destination, FIGUREHEADS } from '../data/convoys.js';
import { pilots, escorts, prows, convoyLead } from './pilots.js';
import { seaLog, timeLog } from './seaLog.js';
import { locker } from './locker.js';

const buttons = (rows) => rows.map(o=>`<button data-order="${o.id}" ${o.disabled?'disabled':''}><strong>${o.label}</strong>
  <small>${o.hint}</small></button>`).join('');
const tab = (id,name)=>`<button data-tab="${id}">${name}</button>`;
const text = str => String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const shipClass = (s,i)=> s.hullId===i ? 'installed' : '';
const face = (o,sub,desc,cls='')=>`<button data-order="${o.id}" class="fitting ${cls}" ${o.disabled?'disabled':''}>
  <small>${sub}</small><strong>${o.label}</strong><span>${desc}</span><b>${o.hint}</b></button>`;

export function fleetPanel(dialog,options,show) {
  const {game,run}=options;
  const {ship:s,world:w}=game;
  let mode='deck', dest=s.course??null, route=dest&&seaPath(w,s,dest), prompt='', ask='', zoomAfter=!!dest;
  let pick=null;
  const layout={selected:null,group:'all'};
  const get=selector=>dialog.querySelector(selector);
  dialog.classList.add('fleet');
  dialog.insertAdjacentHTML('beforeend',`
    <aside class="fleet-menu"><nav></nav><div class="fleet-pages"></div></aside>
    <div class="bell-map"></div>
    <div class="sea-map"><canvas aria-label="Sailing chart"></canvas>
    <div class="chart-key">! Blockade　× Hunt　+ Wreck　≈ Shelter　▽ Dive</div>
    <div class="chart-tools"><button data-zoom="1.4" aria-label="Zoom in">+</button>
    <button data-zoom="0" aria-label="Centre on ship">Ship</button>
    <button data-zoom=".7" aria-label="Zoom out">−</button></div></div>`);
  const pages=get('.fleet-pages'), nav=get('.fleet-menu nav');
  const scene=get('.sea-scene'),side=get('.fleet-menu');
  const map=sailingChart(get('.sea-map canvas'),game,select);
  function select(at,frame=false) {
    ask='';
    dest=at;
    route=seaPath(w,s,at);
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
        <p>${text(sea.lore)}</p><div class="fleet-grid">${places.map(p=>{
          const need=flagship(p.id) && progressIn(s,i)<4;
          const guard=w.chart.marks.find(m=>m.id===p.id);
          const label=cleared(s,p.id) ? 'Repair dock' : !open ? 'Sealed' : need ? 'Four outposts needed'
            : s.taken.includes(p.id) ? 'Open beach' : FOES[guard.kind].name;
          const ally=OFFICERS[officerAt(p.id)];
          return `<button data-dest="${p.id}" ${!open || need ? 'disabled':''}><strong>${flagship(p.id)?'◆ ':''}${p.name}</strong>
            <small>${label} · ${hexDistance(s.at,p.landing.water)} away</small>
            ${ally && !cleared(s,p.id) ? '<small>Recruit '+ally.name+'</small>' : ''}</button>`;
        }).join('')}</div>`;
    }).join('')+(s.chains===6&&!s.finished ? '<button data-mark="abyss">The Black Abyss · Leviathan</button>' : '');
  }
  function land(menu) {
    const dock=moored(game);
    const mission=siteOrders(game);
    const story=STORIES[s.shore];
    const offered=menu.find(o=>o.id==='swear');
    const untested=!s.sites.some(id=>id.startsWith(s.shore+'.'));
    const region=regionOf(s.shore);
    const oath=`<p>Oath · ${story?.oath}. ${story?oathAt(s.shore).text:''}. Secure this island for ${25+region*5} bonus silver and the ${BANNERS[region].name} banner.</p>`;
    return `<h3>${portName(s.shore)}</h3>
      <p>${text(story?.line??port(w,s.shore).line)}</p>
      ${sworn(s)?oath+buttons(menu.filter(o=>o.id==='withdraw')):untested&&story?
        (offered?oath+'<div class="fleet-grid">'+buttons([{id:'site.0',label:'Take supplies',hint:'Kit, health and dive chart'},{...offered,label:'Swear oath',hint:'Harder battles and dive chart'}])+'</div>':
        '<p>Visit '+story.names[0]+' before either sentry for supplies or a harder oath.</p>'):''}
      <div class="fleet-grid">${mission.map(t=>{
        if (t.index===0 && offered) return '';
        const n=hexDistance(t.at,game.player.position);
        const label=t.done ? 'Secured' : t.needs ? 'Locked' : t.nearby ? t.index?'Fight':'Search' : 'Walk · '+n;
        return `<button ${t.nearby?'data-order="site.'+t.index+'"':'data-walk="'+t.index+'"'} ${t.done||t.needs?'disabled':''}>
          <small>${label}</small><strong>${t.index?t.index+' · ':''}${t.name}</strong><small>${t.hint}</small></button>`;
      }).join('')}</div>
      <p>Health ${game.player.health}/${game.player.maxHealth} · ${dock?'At the dock':'Ship at the eastern beach'}</p>
      <div class="fleet-grid">${dock ? buttons(menu.filter(o=>['cast','boss','rest'].includes(o.id))) : '<button data-walk="dock">Walk back to ship</button>'}
      <button data-close>Explore on foot</button></div>`;
  }
  function journal(menu) {
    const count=(n,label)=>n+' '+label+(n===1?'':'s');
    return `<h3>Captain’s log</h3><p>${objective(s)}</p>
      <div class="fleet-summary">Tide ${s.season+1} · ${s.miles} ${s.miles===1?'hex':'hexes'} · ${count(s.kills,'naval win')} · ${count(s.contracts,'contract')} · ${count(s.losses,'rescue')}</div>
      <p>${s.visits.length-1}/42 islands visited · ${s.sites.length}/168 sites cleared · ${s.chains}/6 chains broken · ${count(s.victories,'Leviathan')} slain</p>
      <div class="fleet-grid">${tab('progress','Regional charts')}<button data-export>Export campaign</button>
      ${s.shore==='harbour'?'<button data-trial>Skiff trial</button>':''}${buttons(menu.filter(o=>['tow','season','abandon'].includes(o.id)))}</div>
      ${timeLog(s)}
      <p>${(s.delivered??[]).reduce((a,b)=>a+b,0)}/18 convoys delivered. Visit Pilots at any secure dock to escort a tender.</p>
      <p>Each sea awards a prize for breaking its first blockade and another for defeating seven marked patrols.</p>
      ${s.flotsam?'<p>Salvage · '+s.flotsam.cargo+' cargo is still afloat. Cast off and plot for your wreck. The next cargo wreck will replace it.</p>':''}
      <p>Progress stays in this tab. Export a save for another session. Import it through the game menu in a Reach preview.</p>
      ${s.reports.map(note=>'<p class="log-line">'+text(note)+'</p>').join('')}`;
  }
  function courseButton() {
    const distance=route?.length-1;
    if (!(distance>0)) return '';
    const next=w.islands.find(i=>hexEquals(i.landing.water,dest));
    const mark=availableMarks(w,s).find(m=>hexEquals(m.at,dest));
    const name=next?.name ?? (mark ? ({wreck:'Wreck',spring:'Shelter',dive:'Dive',legend:LEGENDS[mark.sea]?.target})[mark.type]??FOES[mark.kind].name : w.terrainAt(dest).name);
    const leg=nextLeg(w,s,route);
    const {contact,chase,storm}=leg.at(-1);
    const warning=contact?FOES[contact.kind].name:chase?'Pursuit':storm?'Squall':'Fair wind';
    return `<button class="sail-leg" data-sail>${s.quiet?'Drift':'Sail'} ${leg.length} hexes <small>${name} · ${distance} left</small>
      <small class="${contact||chase?'alert':''}">${warning}${storm&&(contact||chase)?' · Squall':''}</small></button>`;
  }
  const contacts=menu=>menu.filter(o=>o.id==='land'||o.id==='recover'||o.id.startsWith('mark.'));
  function sea(menu) {
    const here=w.islands.find(i=>hexEquals(i.landing.water,s.at));
    const contact=contacts(menu);
    const steer=courseButton();
    return `<h3>${here?.name ?? 'At sea'}</h3>
      ${convoyLead(s,menu,buttons)}
      <div class="fleet-grid">${buttons(contact)}${steer}
        ${!steer && !contact.length ? '<button data-tab="ports">Choose destination</button>':''}
        <button data-tab="view">Look to sea</button>
        ${buttons(menu.filter(o=>o.id==='kit'||o.id==='rig'))}</div>
      <p>${prompt || (steer ? 'Gold marks the next leg. Dark patches are squalls.' : 'Tap water or an island to plot a course. Drag to pan.')}</p>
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
        if (chosen) return `<h3>${chosen.name}</h3><p>${chosen.text}</p>
          <div class="fleet-grid">${buttons(matching('claim.'+key+'.'+chosen.id))}</div>
          <p>Your other fittings stay in the locker. You can swap them at any secure dock.</p>
          ${tab('prizes','Back to prizes')}`;
        return `<h3>Prize from ${SEAS[sea].name}</h3><p>${key%2?'Seven patrols defeated':'First blockade broken'}.
          ${cards.length?'Choose one fitting for your fleet or sell the prize.':'You own every fitting in this sea. Sell the prize for silver.'}</p>
          <div class="fleet-grid">${cards.map(p=>`<button class="fitting" data-pick="${p.id}">
            <small>${p.uses?p.cost+' crew · '+p.uses+' per fight':'Passive'}</small>
            <strong>${p.name}</strong><span>${p.text}</span><b>Choose fitting</b></button>`).join('')}
            ${buttons(matching('claim').filter(o=>o.id.endsWith('.silver')))}</div>`;
      }
      case 'island': return land(menu);
      case 'ports': return targets();
      case 'legends': return legendBook(game);
      case 'dives': return diveList(game,menu,buttons);
      case 'crew': {
        const rank=renown(s), perks=landingRules(s);
        return `<h3>Company · Rank ${rank}/6</h3>
          <p>Every port secured and battle won at sea builds experience. Rank benefits all landing parties.</p>
          <p>Start with ${perks.startWard} Ward · Guard +${perks.guardPlus} · Block +${perks.blockPlus} · Glow +${perks.glowStart} · Basic attack Burn ${perks.attackBurn}</p>
          <div class="fleet-grid">${tab('hone','Hone cards · '+drills(s))}${tab('cut','Cut cards')}</div>
          <div class="sea-title">Ship banners · ${s.honours?.length??0} oaths kept</div>
          ${tab('banners','Choose a banner')}
          <div class="sea-title">Choose a first mate</div>
          <div class="fleet-grid">${matching('mate').map(o=>{
            const key=o.id.slice(5), person=OFFICERS[key];
            return face(o,person.trade,person.sea+'<br>Ashore · '+person.land,key===mate(s)?'installed':'');
          }).join('')}</div>`;
      }
      case 'banners':
        return '<h3>Ship banners</h3><p>Search an island before engaging its sentries to swear an oath. Keep one, three and six oaths in the same sea to raise a banner’s rank. Only one can fly.</p>'+
          tab('crew','Back to crew')+'<div class="fleet-grid">'+matching('banner').map((o,i)=>{
            const b=BANNERS[i], rank=bannerRank(s,i);
            return face(o,SEAS[i].name+' · '+honours(s,i)+'/7',b.perk(rank||1),s.banner===i?'installed':'');
          }).join('')+'</div>';
      case 'hone': case 'cut':
        return `<h3>${deckSize(game)} cards · ${drills(s)} drills</h3>
          <p>Each new outpost and every fourth naval victory earns a drill.
          ${mode==='hone'?'Spend one to hone every copy for this expedition. The improved effect is shown.':'Spend one to remove one copy from your expedition deck.'}</p>
          <div class="fleet-grid">${tab('crew','Back to crew')}${mode==='hone'?tab('cut','Cut cards'):tab('hone','Hone cards')}</div>
          <div class="sea-title">${mode==='hone'?'Hone a card':'Cut a card'}</div>
          <div class="fleet-grid">${buttons(matching(mode)) || '<p>No eligible cards.</p>'}</div>`;
      case 'ships': return '<h3>Shipwright</h3><p>Wins with your current hull unlock refits. Each adds 1 fitting slot, 7 hull, 4 hold and 1 range, up to 8 slots.</p>'+
        buttons(menu.filter(o=>o.id==='refit'))+'<p>Systems are shared. Each hull remembers its own fittings.</p><div class="fleet-grid">'+
        matching('hull').map((o,i)=>{
          const h=hullOf(s,i);
          const parts=s.hullId===i?s.slots:s.berths?.[i];
          return face(o,h.health+' base hull · '+h.slots+' slots','<canvas width="330" height="202" aria-hidden="true"></canvas>'+h.perk+
            (s.fleet.includes(i)?'<br>'+(s.hullWins?.[i]??0)+' wins · '+gradeOf(s,i)+' refits':'')+
            (parts?'<br>'+(parts.map(k=>PARTS[k].name).join(' · ')||'No fittings'):''),shipClass(s,i));
        }).join('')+'</div>';
      case 'systems': return '<h3>Permanent upgrades</h3><p>Each new rank improves every ship. Breaking chains unlocks higher ranks.</p><div class="fleet-grid">'+buttons(matching('raise'))+'</div>';
      case 'locker': return locker(s,menu,layout);
      case 'pilots': return pilots(s,menu,buttons,tab);
      case 'escorts': return escorts(s,menu,buttons,tab);
      case 'prows': return prows(s,menu,buttons,tab);
      case 'bounties': return '<h3>Hunting contracts</h3><p>Take one at a time. A new contract replaces the old one. Follow the marked quarry on your chart.</p><div class="fleet-grid">'+
        buttons(matching('bounty'))+'</div>';
      case 'log': return journal(menu);
      case 'progress': return tab('log','Back to log')+seaLog(game);
      default: if (!s.shore) return sea(menu);
        return `<h3>${hullOf(s).name}</h3><p>${hullOf(s).perk} · ${rangeOf(s)} hexes per leg</p>
          <div class="fleet-grid">${buttons(menu.filter(o=>['boss','cast','rest'].includes(o.id) || o.id==='refit'&&!o.disabled))}
          ${tab('locker','Fittings · '+s.slots.length+'/'+hullOf(s).slots)}${tab('systems','Upgrade ship')}</div>
          ${s.chains?'<p>'+tab('escorts',s.convoy?'Next · '+portName(destination(s.convoy)):'Escort a convoy')+' '+tab('prows','Figureheads')+'</p>':''}
          ${s.prow!=null?'<p><b>'+FIGUREHEADS[s.prow][0]+'</b> · '+FIGUREHEADS[s.prow][1](s.carvings[s.prow])+'</p>':''}
          <div class="sea-title">First mate · ${OFFICERS[mate(s)].name}${s.banner!=null?' · '+BANNERS[s.banner].name:''}</div>
          <p>${OFFICERS[mate(s)].sea} ${drills(s)>0 ? 'You have '+drills(s)+' crew drills.':''}</p>
          <div class="sea-title">On board</div>${s.slots.map(id=>'<p class="log-line"><b>'+PARTS[id].name+'</b> · '+PARTS[id].text+'</p>').join('')}
          <p>${SEAS[Math.min(5,s.chains)].lore}</p>
          <div class="fleet-grid">${tab('progress','Regional charts')}<button data-export>Export campaign</button></div>
          <p>This playtest saves in this tab. Export a file before closing it.</p>`;
    }
  }
  function render() {
    const yard=atYard(game);
    const landOnly=s.shore && !yard;
    const tabs = !s.shore ? {deck:'Chart',ports:'Islands',log:'Log'}
      : landOnly ? {island:'Island',log:'Log'} :
      {deck:'Dock',...(s.shore==='harbour'?{}:{island:'Island'}),ships:'Hulls',systems:'Systems',locker:'Fittings',crew:'Crew',pilots:'Pilots',bounties:'Bounties',log:'Log'};
    const parent=mode==='progress'?'log':yard && (['hone','cut','banners'].includes(mode)?'crew':['prows','escorts'].includes(mode)?'pilots':null);
    const prize=seaPrize(s);
    if (prize) tabs.prizes='Prizes · '+prize.count;
    tabs.legends='Legends';
    if (!s.shore || yard) tabs.dives='Dives';
    if (!Object.hasOwn(tabs,mode) && !parent && !(mode==='view'&&!s.shore)) mode=landOnly?'island':'deck';
    dialog.dataset.page=s.battle ? 'fight' : s.dive?'dive':mode;
    const mapUp=!s.shore && !s.battle && !s.dive && mode==='deck';
    if (mapUp && scene.parentNode!==side) side.append(scene);
    if (!mapUp && scene.parentNode!==dialog) dialog.insertBefore(scene,get('footer'));
    dialog.classList.toggle('chart-open',mapUp);
    if (s.battle) return;
    const menu=fleetOrders(game);
    if (mode==='island' && STORIES[s.shore] && s.note.startsWith(STORIES[s.shore].line)) {
      get('[role=status]').textContent='Defeat the two sentries and the final guard to open a dock. Follow your ship marker to return.';
    }
    if (s.dive) {
      get('header [data-close]').textContent='Pause';
      return showDive(game,dialog,menu,buttons);
    }
    nav.innerHTML=Object.entries(tabs).map(([id,label])=>tab(id,label)).join('');
    nav.querySelector('[data-tab="'+(parent||mode)+'"]')?.setAttribute('aria-current','page');
    const old=pages.scrollTop;
    pages.innerHTML=ask ? `<h3>Confirm order</h3><p>${ask==='withdraw'?'Abandon the oath? The local challenge and its reward will be gone for this tide.':
      ask==='abandon'?'Release the convoy? You will need to sail this route again from the first port.':
      ask.startsWith('cut.')?'Spend a drill to remove one '+menu.find(o=>o.id===ask).label+' from your current deck?':
      ask==='tow'?'Return home and forfeit all unbanked cargo?':'Begin a stronger tide? All island sites, contracts, unclaimed prizes and encounters reset. Your ship and silver carry over.'}</p>
      <button data-confirm>Proceed</button> <button data-cancel>Cancel</button>` : content(menu);
    pages.scrollTop=old;
    if (mode==='ships') pages.querySelectorAll('canvas').forEach((canvas,hullId)=>{
      const c=canvas.getContext('2d');
      c.translate(165,187);
      shipArt(c,0,null,false,{hullId,ranks:s.ranks,refits:s.refits});
    });
    get('.sea-sky').innerHTML=`<small>${s.shore ? 'In port' : s.storm || s.wake>=70?'Squall':'Fair wind'} · Tide ${s.season+1}</small>
      <h2>${s.shore?portName(s.shore):hullOf(s).name}</h2>`;
    get('.sea-context').innerHTML='<strong>'+s.bank+' silver</strong><span>'+objective(s)+'</span>';
    const actions=get('.sea-orders');
    actions.innerHTML=mode==='view' ? tab('deck','Back to chart')+courseButton()+buttons(contacts(menu))+buttons(menu.filter(o=>o.id==='rig'||o.id==='defend')) : '';
    actions.style.setProperty('--cols',Math.min(3,Math.max(1,actions.children.length)));
    if (mapUp) {
      map.set(route,zoomAfter);
      zoomAfter=false;
    }
    get('header [data-close]').textContent=s.shore?'Walk':'Pause';
  }
  function click(el) {
    const d=el.dataset;
    if (d.tab) {
      mode=d.tab;pick=null;ask='';
      layout.selected=null;
      layout.group='all';
      pages.scrollTop=0;
      show();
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
    if (d.lead) {
      const lead=d.lead, island=lead.includes('.')?lead.split('.')[0]:null;
      if (island && island===s.shore) {mode='island';pages.scrollTop=0;show();return true;}
      const target=island?port(w,island).landing.water:w.chart.marks.find(m=>m.id===lead).at;
      if (s.shore && !run('cast')) return true;
      map.centre();
      pages.scrollTop=0;
      select(target,true);
      return true;
    }
    if ('wreck' in d) { select(s.flotsam.at,true);return true; }
    if (d.dest || d.mark) {
      const target=d.dest ? port(w,d.dest).landing.water : w.chart.marks.find(m=>m.id===d.mark).at;
      select(target,true);
      return true;
    }
    if ('export' in d) { get('[role=status]').textContent=options.exportSave();return true; }
    if ('trial' in d) { options.trial();return true; }
    if (d.walk) {
      const at=d.walk==='dock'?port(w,s.shore).landing.land:w.chart.sites[s.shore][+d.walk].at;
      const path=landPath(game,at);
      if (path?.length>1) options.walk(path.slice(1));
      return true;
    }
    if ('cancel' in d) { ask='';show();return true; }
    if (['season','tow','withdraw','abandon'].includes(d.order) || d.order?.startsWith('cut.')) {ask=d.order;show();return true;}
    if (s.battle) return false;
    const id='sail' in d?'sail':d.order??ask;
    ask='';
    const oldRoute=route;
    if (!run(id,dest)) return true;
    if (id.startsWith('swap.') || id.startsWith('part.')) {
      layout.selected=null;
      if (id.startsWith('swap.') || layout.group==='market') {
        layout.group='owned';
        pages.scrollTop=0;
      }
    }
    if (id.startsWith('claim.')) { pick=null;pages.scrollTop=0; }
    if (id==='rig' && dest) route=seaPath(w,s,dest);
    if (id==='dive.cut' || id==='dive.rise' || id.startsWith('mark.dive-')) {
      mode='deck';
      pages.scrollTop=0;
    }
    if (id==='sail') {
      const index=oldRoute.findIndex(h=>hexEquals(s.at,h));
      route=seaPath(w,s,dest);
      if (index>=0) map.move(oldRoute.slice(0,index+1));
      else map.centre();
      if (!route || route.length<=1) dest=route=null;
    }
    if (id==='cast' || id==='land' || id==='tow' || id.startsWith('passage.') || id.startsWith('escort.')) {
      dest=route=null;
      mode='deck';
      pages.scrollTop=0;
      map.centre();
      if (s.convoy && id==='cast') {
        dest=port(w,destination(s.convoy)).landing.water;
        route=seaPath(w,s,dest);
        zoomAfter=true;
      }
    }
    if (game.battle || id==='land') { dialog.close();return true; }
    options.sfx.play(id==='cast'?'setOut':id==='sail'?'stepWet':id.startsWith('raise.')?'upgrade':'choose');
    show();
    return true;
  }
  return {render,click,close:map.close,reset(){
    mode='deck';
    if(s.shore) {dest=route=null;map.centre();}
    else if (dest) route=seaPath(w,s,dest);
  }};
}
