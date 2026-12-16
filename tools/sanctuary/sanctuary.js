(() => {
  // No access to the game, world or saves. All five studies share one sample expedition.
  'use strict';
  const $ = (q, root = document) => root.querySelector(q);
  const frame = $('#frame'), chooser = $('#chooser'), journey = $('#journey');
  const directions = [
    ['greyhaven','Greyhaven','Walk the village','Choose a lit doorway. What you build stays beside it.','Darkest Dungeon','https://darkestdungeon.wiki.gg/wiki/Town'],
    ['watchfire','Watchfire','Come back to the fire','The Wanderer’s first words change with the journey.','Hades','https://www.gameshub.com/news/features/hades-greg-kasavin-breaks-down-supergiants-unique-approach-to-narrative-262459-2193/'],
    ['cairn','The Cairn','Build on the hill','Pick a project and watch it take its place on the model.','Loop Hero','https://store.steampowered.com/app/1282730/Loop_Hero/'],
    ['folio','Field Book','Keep a record','Turn to a chapter to spend the spoils of your last expedition.','Pyre','https://www.gamedeveloper.com/design/a-detailed-look-into-pyre'],
    ['orrery','Star Well','Follow the stones','Read the next deed in the ring and choose a station along its rim.','Grim Dawn','https://www.grimdawn.com/guide/character/devotion/'],
  ];
  const stations = {
    home: ['Hearth','Last expedition','Read the report'],
    bench: ['Workbench','Permanent projects','Build at the workbench'],
    insight: ['Insight stone','Lasting upgrades','Learn at the stone'],
    kit: ['Armoury','Gear and mastery','Tend your gear'],
    tent: ['Wanderer','Background','Visit your tent'],
    gate: ['The gate','The road ahead','Look beyond the gate'],
  };
  const paths = {
    home: 'M12 2c.4 4.8-5 6.3-3.6 11.2C6.6 12.9 6 11.3 6 10 2.9 16 7.2 21 12 21c5.2 0 8.7-4.9 5.4-11.2.1 2-.8 3-1.6 3.7C16.7 8 13.7 3.7 12 2ZM12 14c-2.8 3.3-3.1 6.5 0 7 3-.5 2.4-3.2 0-7Z',
    bench: 'm4 18 10-10 2 2L6 20H4v-2ZM10 5l3-3h3l6 6-5 5-6-6 2-2M3 22h18',
    insight: 'M12 1v5m0 12v5M1 12h5m12 0h5M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z',
    kit: 'M12 3 4 6v6c0 4.5 3.4 7.8 8 9 4.6-1.2 8-4.5 8-9V6L12 3Zm0 1v16M5 9h14',
    tent: 'm2 20 12-17M22 20 10 3m2 3v14M2 20h20m-15 0 5-8 5 8',
    gate: 'M2 21h20M4 21V10a8 8 0 0 1 16 0v11m-3 0V10a5 5 0 0 0-10 0v11M3 11h5m8 0h5M11 3V1h2v2',
    lore: 'M12 7C9 5 6 4 2 5v14c4-1 7 0 10 2 3-2 6-3 10-2V5c-4-1-7 0-10 2Zm0 0v14',
    wood: 'M4 9 15 4l4 1 2 4-1 4-12 6-4-1-2-4 2-5Zm0 0 4 1 2 4-2 5m0-9 11-5m-9 9 11-5M5 13l1 2',
    stone: 'M2 18 5 9l8-5 6 3 3 10-7 3-13-2Zm3-9 6 3 4 8m-4-8 8-5',
    herbs: 'M5 22c1-6 8-12 11-15M9 16C6 8 13 3 21 2c0 7-4 14-12 14ZM7 19c-5-1-6-6-5-9 3 1 6 5 5 9Zm2-1c3-2 8-2 10 1-3 3-9 3-10-1Z',
    arrow: 'M3 12h17M13 5l7 7-7 7', chevron:'m9 5 7 7-7 7', back:'M21 12H4m7-7-7 7 7 7',
    close: 'm5 5 14 14M5 19 19 5', yes:'m4 12 5 5L20 6',
    star:'M12 1c.7 8.5 2.5 10.3 11 11-8.5.7-10.3 2.5-11 11C11.3 14.5 9.5 12.7 1 12 9.5 11.3 11.3 9.5 12 1Z',
    eye: 'M2 12Q12-2 22 12 12 26 2 12ZM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
    leaf: 'M5 22 17 7M8 18C5 9 10 4 21 2c0 10-4 18-13 16Z',
  };
  const icon = name => `<svg aria-hidden="true" class="sigil" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
  const stationIds=Object.keys(stations);
  const resources=['insight','wood','stone','herbs','lore'];
  const roman=n=>{
    let label='';
    for (const [value,sign] of [[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']]) {
      while (n>=value) { n-=value; label+=sign; }
    }
    return label;
  };
  const rule='<span class="rule" aria-hidden="true"><i></i></span>';
  const seal=`<svg class="seal" viewBox="-32 -32 64 64" aria-hidden="true" fill="none" stroke="currentColor">
    <circle r="14"/><circle r="10" stroke-width=".65"/><path d="m0-8 3 8-3 8-3-8Z" fill="currentColor"/>
    ${Array.from({length:12},(_,i)=>`<path transform="rotate(${i*30})" d="m-1.5-16 1.5-${i%3===0?14:7} 1.5 ${i%3===0?14:7}Z" fill="currentColor" stroke="none"/>`).join('')}
  </svg>`;

  // A representative selection of the existing buildings, upgrades and equipment.
  const products = {
    garden: ['Herb garden','Build',{wood:4, herbs:2},'Gather herbs and return safely to receive 2 extra herbs.'],
    yard: ['Stone yard','Build',{wood:3, stone:5},'Win a fight and return safely for 1 extra wood and 1 stone.'],
    desk: ['Scribe’s desk','Build',{wood:6, stone:3, lore:2},'Explore a site and return safely for 5 extra insight.'],
    rope: ['Climbing rope','Research',{wood:6,lore:1},'Open new routes across difficult ground. Lore is kept.'],
    survivor: ['Survivor','Learn',{insight:25},'Gain 4 maximum health on every expedition.'],
    cartographer: ['Cartographer','Learn',{insight:40},'See one hex farther on every expedition.'],
    scavenger: ['Scavenger','Learn',{insight:30},'Gather one extra material. Gathering no longer raises the Wake.'],
    knife: ['Hunting knife','Temper',{insight:20,stone:2,wood:1},'Keep +2 attack and draw one more card each turn.'],
    jerkin: ['Padded jerkin','Temper',{insight:20,stone:2,wood:1},'Keep +1 defence. Enemies that strike you take 1 damage.'],
    rend: ['Rend','Hone',{insight:35},'Hone your mastered technique for all future expeditions.'],
  };
  const effects = {garden:'2 herbs',yard:'1 wood and 1 stone',desk:'5 insight'};
  const past = {Learn:'learned',Build:'built',Research:'researched',Hone:'honed',Temper:'tempered'};
  const buildings=Object.keys(effects);
  const crops={garden:[13,87,429,292],yard:[451,105,428,276],desk:[902,33,429,360],rope:[104,460,232,400]};
  const groups={bench:[...buildings,'rope'],insight:['survivor','cartographer','scavenger'],kit:['knife','jerkin','rend']};
  const backgrounds={
    Hardy:'Gain 4 maximum health. Recover 1 health after every fight.',
    Hunter:'Gain 1 attack. Bleed goes one point deeper.',
    Soldier:'Gain 1 defence. Block cards give one more block.',
  };
  const stones=['Hearth-stone','Blade-stone','First Seal','Second Seal','Third Seal','The Way Down'];
  const deeds=['Return safely.','Defeat a site guard.','Defeat a keeper.','Fell a second keeper to open the stair.','Fell the last keeper to weaken the warden.','Defeat the Stair-warden.'];
  function newVisit() {
    return {
      trip:6, land:'The Greenwood', fallen:false, stores:{insight:85,wood:7,stone:5,herbs:4,lore:2},
      owned:new Set(['desk']), background:'Hardy', lit:3, gain:28, paid:['desk'], gained:{wood:3,stone:2,herbs:2},
    };
  }
  let state=newVisit();
  let concept,station,project,milestone;
  let readingArt=false;
  const ready=key=>!state.owned.has(key)&&Object.entries(products[key][2]).every(([k,v])=>state.stores[k]>=v);
  const count=id=>(groups[id]||[]).filter(ready).length;
  const built=()=>buildings.filter(k=>state.owned.has(k)).length;
  const sceneDefault=()=>({cairn:'bench',folio:'home'}[concept]||'');
  function purchase(key) {
    if (!ready(key)) return;
    const [name,verb,price]=products[key];
    for(const [r,n] of Object.entries(price)) if(r!=='lore') state.stores[r]-=n;
    state.owned.add(key);
    project=key;
    paint(false);
    notice(`${name} ${past[verb]}.${effects[key]?' '+products[key][3]:''}`);
  }
  function nextTrip(fallen) {
    const s=state;
    s.trip++;
    s.land=['The Greenwood','The Emberwood','The Drownmoor'][s.trip%3];
    s.fallen=fallen;
    s.paid=fallen?[]:buildings.filter(k=>s.owned.has(k));
    s.gain=fallen?8:23+(s.paid.includes('desk')?5:0);
    s.gained=fallen?{}:{wood:3+Number(s.paid.includes('yard')),stone:2+Number(s.paid.includes('yard')),herbs:2+2*Number(s.paid.includes('garden'))};
    if(!fallen&&s.lit<5)s.lit++;
    s.stores.insight+=s.gain;
    for(const k of ['wood','stone','herbs'])s.stores[k]=fallen?0:s.stores[k]+s.gained[k];
    journey.close();
    choose(concept);
    notice(fallen?'The pack was lost. Your buildings still stand.':`Home safely. ${s.gain} insight banked.`);
  }
  function firstProject(id) {
    const list=groups[id]||[];
    return list.find(ready)||list.find(k=>!state.owned.has(k))||list[0]||'';
  }
  function notice(t) {
    const el=$('#notice');
    clearTimeout(notice.timer);
    el.textContent=t;
    el.classList.toggle('show',!!t);
    notice.timer=setTimeout(()=>el.classList.remove('show'),3600);
  }
  function prop(key) {
    if(crops[key]){
      // Give the atlas its own clipped viewport even inside a wide swatch.
      const [x,y,w,h]=crops[key];
      return `<svg class="prop" aria-hidden="true" viewBox="0 0 ${w} ${h}"><svg width="${w}" height="${h}" overflow="hidden"><use x="-${x}" y="-${y}" href="#project-props"/></svg></svg>`;
    }
    if(key==='knife'||key==='jerkin')return `<img class="gear" alt="" src="${key==='knife'?'../../assets/icons/huntingKnife.webp':'../../assets/icons/paddedJerkin.webp'}">`;
    return icon({survivor:'home',cartographer:'eye',scavenger:'leaf',rend:'star'}[key]);
  }
  const name=id=>stations[id][0];
  const note=id=>({
    home:`+${state.gain} insight`,bench:count('bench')?`${count('bench')} ready`:'Projects',
    insight:count('insight')?`${count('insight')} to learn`:'Lessons',
    kit:count('kit')?`${count('kit')} ready`:'Equipment',tent:state.background,gate:`${state.lit} of 6 lit`,
  }[id]);
  const tripTitle=()=>`Expedition ${roman(state.trip)}`;
  const safe=()=>state.fallen?'Fallen':'Returned';
  function stores() {
    return `<ul class="stores" aria-label="Supplies">${resources.map(k=>`<li data-resource="${k}" aria-label="${state.stores[k]} ${k}" title="${state.stores[k]} ${k}">${icon(k)}<b>${state.stores[k]}</b><span>${k}</span></li>`).join('')}</ul>`;
  }
  const cta=(act,label,more='')=>`<button type="button" class="hud-button hud-button--primary ${act==='leave'?'leave':''}" data-act="${act}" ${more}>${label}</button>`;
  const leave=()=>cta('leave',`Set out ${icon('arrow')}`);
  const milestones=()=>`<span class="milestones" aria-hidden="true">${stones.map((_,i)=>`<i${i<state.lit?' class="lit"':''}></i>`).join('')}</span>`;
  const fromTrip=()=>`<button class="return-link" data-open="home">${icon('lore')}<span><small>${tripTitle()} · ${safe()}</small><b>${state.land} <i>+${state.gain} insight</i></b></span>${icon('chevron')}</button>`;
  const paidLine=()=>state.paid.map(k=>`<div><span>${products[k][0]}</span><b>+${effects[k]}</b></div>`).join('');
  const yieldLine=()=>state.fallen?'The pack was lost.':Object.entries(state.gained).map(([r,n])=>`+${n} ${r}`).join(' · ');
  const goal=()=>`The ${stones[state.lit].replace(/^The /,'')}`;
  function pin(id,label=name(id)) {
    return `<button type="button" class="pin pin-${id}${station===id?' chosen':''}" data-open="${id}" aria-label="${label} · ${note(id)}">
      <span class="doorway" aria-hidden="true"></span><span class="locator" aria-hidden="true"></span>
      <span class="pintitle">${label}</span><span class="pin-note">${note(id)}</span>
    </button>`;
  }
  const planted=()=>buildings.filter(k=>state.owned.has(k)).map(k=>`<span class="built built-${k}" aria-hidden="true">${prop(k)}</span>`).join('');
  function optionList(className) {
    return `<nav class="${className}" aria-label="Stations">${stationIds.map(id=>`<button data-open="${id}" aria-label="${name(id)}" title="${name(id)}" ${id===station?'aria-current="page"':''}>${icon(id)}<span>${name(id)}</span></button>`).join('')}</nav>`;
  }
  function cost(key) {
    if(state.owned.has(key))return `<div class="owned">${icon('yes')} ${past[products[key][1]]}</div>`;
    return `<div class="price">${Object.entries(products[key][2]).map(([k,v])=>`<span class="${state.stores[k]<v?'short':''}">${icon(k)}${v} ${k}</span>`).join('')}</div>`;
  }
  function buy(key) {
    if(state.owned.has(key))return '';
    const why=Object.entries(products[key][2]).filter(([k,v])=>state.stores[k]<v).map(([k,v])=>`${v-state.stores[k]} ${k}`).join(' · ');
    return why?`<span class="need">Need ${why}</span>`:cta('buy',products[key][1],`data-buy="${key}" aria-label="${products[key][1]} ${products[key][0]}"`);
  }

  function heading(id) {
    return `<div class="capital">${icon(id)}${stations[id][1]}</div><h2>${name(id)}</h2>`;
  }
  function ledger() {
    return `<section class="ledger">
      <span class="capital">${tripTitle()} · ${safe()}</span><h2>${state.land}</h2>
      <p class="voice">${state.fallen?'I woke by the fire with empty hands. The stones had kept my place.':state.trip===6?'The keeper fell at dusk. By the time I saw our lanterns, a new light was burning on the hill.':'The long way home took me past the old cairn. I left one stone on top.'}</p>
      <div class="written">
        <div><span>Insight banked</span><b>+${state.gain}</b></div>
        <div><span>Pack</span><b>${yieldLine()}</b></div>
        ${paidLine()}
      </div>
      ${state.paid.length?'<p class="fine">Building rewards are included above.</p>':''}
      <button class="road-link" data-open="gate">${milestones()} <span>${state.lit} of 6 stones lit</span> ${icon('chevron')}</button>
    </section>`;
  }
  function workList(id) {
    return `${heading(id)}
      <div class="worklist">${groups[id].map(key=>`<article class="offer">
        <div class="product-art">${prop(key)}</div>
        <div class="text"><h3>${products[key][0]}</h3><p>${products[key][3]}</p>${cost(key)}</div>
        ${buy(key)}
      </article>`).join('')}</div>`;
  }
  function character() {
    return `${heading('tent')}<p class="voice">What did you learn before the land stirred?</p>
    <div class="backgrounds">${Object.entries(backgrounds).map(([key,about])=>`<button data-background="${key}" aria-pressed="${key===state.background}">
      ${icon(key==='Hardy'?'home':key==='Hunter'?'eye':'kit')}<span><b>${key}</b><span>${about}</span></span>${key===state.background?icon('yes'):''}
    </button>`).join('')}</div>`;
  }
  function road() {
    return `${heading('gate')}<p class="voice">${state.lit} of 6 stones lit</p>
      <div class="stone-list">${stones.map((label,i)=>`<button data-stone="${i}" class="${i<state.lit?'lit':''}" aria-pressed="${milestone===i}">
        <i>${i<state.lit?icon('yes'):roman(i+1)}</i><span>${label}${i===milestone?`<small>${deeds[i]}</small>`:''}</span>${i===state.lit?'<strong>Next</strong>':''}
      </button>`).join('')}</div>`;
  }
  function stationContent(id) {
    if(id==='home')return ledger();
    if(id==='tent')return character();
    if(id==='gate')return road();
    return workList(id);
  }
  const label = (title,text) => `<div class="place">${seal}<div><small>${text}</small><h1>${title}</h1></div></div>`;
  const close = (text='Back')=>`<button data-act="back" class="back">${icon('back')} ${text}</button>`;
  function detailCard() {
    return `<section class="detail">
      <header>${close('Sanctuary')}${stores()}</header>
      <section class="scroll">${stationContent(station)}</section>
      ${optionList('shortcuts')}
    </section>`;
  }
  // I. The landmarks are the menu. A location opens at the side of the painting.
  function greyhaven() {
    return `<div class="village-art art">${planted()}<span class="firelight"></span></div>
      <header class="village-top">${label('Greyhaven','Sanctuary')}${stores()}</header>
      <nav class="map-pins" aria-label="Visit a place">${stationIds.map(id=>pin(id)).join('')}</nav>
      <footer class="village-foot">${fromTrip()}
        <button class="next-stone" data-open="gate">${milestones()}<span>${state.lit} of 6 stones lit</span></button>
        ${leave()}
      </footer>
      ${station?detailCard():''}`;
  }
  // II. A quiet conversation. The actions replace the dialogue on the left.
  function watchfire() {
    const words = state.fallen ? 'The fire kept burning.' : state.trip===6 ? 'Welcome home.' : 'You made it back.';
    const line = state.fallen ? 'I lost the pack in the dark. The raven found me first.' : state.trip===6 ? 'I could smell the woodsmoke a mile from the gate.' : 'The raven knows my step now. He came to meet me at the pass.';
    return `<div class="watch-art art"><span class="firelight"></span></div>
      <div class="watch-purse">${stores()}</div>
      ${station?`<div class="fireside-read"><header>${close('By the fire')}${stores()}</header><section class="scroll">${stationContent(station)}</section>${leave()}</div>`
       :`<div class="fireside">
        <header><span class="capital">${icon('home')} The Watchfire</span><h1>${words}</h1>
        <p class="voice">“${line}”</p></header>
        ${rule}
        <nav class="fire-options" aria-label="By the fire">${stationIds.map(id=>`<button data-open="${id}">${icon(id)}<b>${stations[id][2]}</b><i>${note(id)}</i></button>`).join('')}</nav>
        ${leave()}
      </div>`}
      <button class="story" data-open="home"><span class="capital">${tripTitle()} · ${safe()}</span><span>${state.land} ${icon('chevron')}</span></button>`;
  }
  // III. Choose a project and its location is marked on the model.
  function workTable() {
    const [title,verb,,effect]=products[project];
    return `<div class="blueprint">
      <div class="capital">${icon(station)}${stations[station][1]}</div>
      <h2>${name(station)}</h2>
      <div class="samples">${groups[station].map(k=>`<button data-project="${k}" aria-pressed="${k===project}" aria-label="${products[k][0]}" title="${products[k][0]}">${prop(k)}${state.owned.has(k)?icon('yes'):''}</button>`).join('')}</div>
      <div class="model-item">${prop(project)}</div>
      <h3>${title}</h3><p>${effect}</p>
      ${cost(project)}
      ${buy(project)}
      ${verb==='Build'?`<small>${built()} of 3 buildings raised</small>`:''}
    </div>`;
  }
  function cairn() {
    return `<header class="model-top">${label('The Cairn',`${tripTitle()} · ${safe()}`)}${stores()}</header>
      <div class="model-view">
        <div class="model-art art">${planted()}${!state.owned.has(project)&&buildings.includes(project)?`<span class="footprint built-${project}"></span>`:''}
          ${stationIds.map(id=>`<button class="model-sight pin-${id}" data-open="${id}" title="${name(id)}" aria-label="Inspect ${name(id)}"><span>${name(id)}</span></button>`).join('')}
        </div>
      </div>
      ${optionList('model-dock')}
      <section class="drafting scroll">${groups[station]?workTable():stationContent(station)}</section>
      <footer class="model-foot">${fromTrip()}${leave()}</footer>`;
  }
  // IV. Six chapters. The sheet is an interactive field record.
  function folio() {
    return `<div class="book-art art"></div>
      <h1 class="sr-only">The Field Book</h1>
      <button class="frontispiece" data-act="art" aria-label="View the illustration">${icon('eye')} Illustration</button>
      ${readingArt?`<button data-act="art" class="read-again">${icon('lore')} Return to the page</button>`:''}
      <section class="leaf">
        <header><span>The field book</span><b>${roman(stationIds.indexOf(station)+1)} / VI</b></header>
        <section class="scroll">${stationContent(station)}</section>
        <footer>${stores()}${leave()}</footer>
      </section>
      ${optionList('bookmarks')}`;
  }
  // V. Six points on the outer brass ring. The sky stays visible inside it.
  function orrery() {
    const left=['tent','bench','kit'],right=['insight','home','gate'];
    function bead(id,side,i){
      return `<button class="bead ${side} rung${i}" data-open="${id}">
        <span class="ring-key">${icon(id)}</span>
        <span class="ring-name">${name(id)}<small>${note(id)}</small></span>
      </button>`;
    }
    return `<div class="well-art art"><span class="glimmer"></span></div>
      <header class="well-top">${label('Star Well','Sanctuary')}${stores()}</header>
      <nav class="orbit" aria-label="The six stations">${left.map((id,i)=>bead(id,'west',i)).join('')}${right.map((id,i)=>bead(id,'east',i)).join('')}</nav>
      <button class="well-deed" data-open="gate"><span class="capital">The road ahead</span><b>${goal()}</b>${milestones()}</button>
      <footer class="well-foot">${fromTrip()}${leave()}</footer>
      ${station?`<div class="sanctum">${detailCard()}</div>`:''}`;
  }
  const scenes={greyhaven,watchfire,cairn,folio,orrery};

  const clean = new URLSearchParams(location.search).has('stage');
  document.body.classList.toggle('stage',clean);
  const nav=$('#directions');
  nav.innerHTML=directions.map(([id,title],i)=>`<button data-concept="${id}" aria-label="${title}" aria-keyshortcuts="${i+1}"><span>0${i+1}</span> ${title}</button>`).join('');
  chooser.innerHTML=`<header><div><div class="capital">Everwake · Sanctuary studies</div><h2 id="choose-title">Five ways home</h2></div><button class="x" data-dismiss aria-label="Close">${icon('close')}</button></header>
    <p>Try the same expedition across five designs. Choose a station, build something and set out to preview another return. Your changes are shared here until you reset.</p>
    <div class="comp-grid">${directions.map(([id,label,principle,hint,source,url],i)=>`<article><button data-concept="${id}">
      <span class="sample art-${id}"></span><small>0${i+1} · ${principle}</small><b>${label} ${icon('arrow')}</b><span>${hint}</span>
    </button><small>Reference · <a href="${url}" target="_blank" rel="noopener">${source}</a></small></article>`).join('')}</div>
    <p class="help">1–5 or arrow keys to switch · F for a clean view · Esc to go back</p>`;
  function depart() {
    const offered=buildings.filter(k=>state.owned.has(k)).map(k=>`<div><span>${products[k][0]}</span><b>+${effects[k]}</b></div>`).join('');
    journey.innerHTML=`<header><div><span class="capital">Preview the next return</span><h2 id="journey-title">Expedition ${roman(state.trip+1)}</h2></div><button class="x" data-dismiss aria-label="Stay in the Sanctuary">${icon('close')}</button></header>
      <p>Gather herbs, explore a site and win a fight${state.lit<5?' against the next keeper':''}. Come home safely to collect these building rewards.</p>
      <div class="written">${offered}</div>
      <p class="fine">A fall costs the pack. Buildings and learned upgrades stay. This only changes the preview.</p>
      <footer><button class="hud-button" data-act="fall">Fall in the wilds</button>${cta('safe','Return safely')}</footer>`;
    journey.showModal();
    $('[data-act="safe"]',journey).focus();
  }
  function paint(fresh=true) {
    const scroll=$('.scroll',frame);
    const top=scroll?.scrollTop||0;
    const active=document.activeElement;
    const key=['buy','project','background','stone','open','act'].find(k=>active?.dataset?.[k]);
    frame.dataset.scene=concept;
    frame.dataset.station=station;
    frame.classList.toggle('show-picture',readingArt);
    frame.innerHTML=scenes[concept]();
    const modal=$('.detail',frame);
    if(modal)for(const node of frame.children)node.inert=!node.contains(modal);
    if (!fresh) {
      const keep=$('.scroll',frame);
      if(keep)keep.scrollTop=top;
      const el=key && $(`[data-${key}="${active.dataset[key]}"]`,frame);
      (el||frame).focus({preventScroll:true});
    } else {
      const shown=$('.read-again',frame)||$('.back',frame)||$('[aria-current="page"]',frame);
      if(active&&active!==document.body&&shown)shown.focus({preventScroll:true});
      frame.scrollTop=0;
    }
  }
  function choose(id) {
    const ix=directions.findIndex(([key])=>key===id);
    if (ix<0) return;
    concept=id;
    station=sceneDefault();
    project=firstProject(station);
    milestone=Math.min(5,state.lit);
    readingArt=false;
    notice('');
    for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.concept===id));
    const btn=nav.children[ix];
    nav.scrollLeft=btn.offsetLeft-nav.offsetLeft-(nav.clientWidth-btn.offsetWidth)/2;
    $('#principle').textContent=`0${ix+1} / 05   ·   ${directions[ix][2]}`;
    document.title=`${directions[ix][1]} · Everwake Sanctuary`;
    if(location.hash!==`#${id}`)history.replaceState(null,'',`#${id}`);
    paint();
  }
  function openStation(id) {
    station=id;
    milestone=Math.min(5,state.lit);
    project=firstProject(id);
    readingArt=false;
    paint();
  }
  function goBack() {
    const prior=station;
    openStation(sceneDefault());
    $(`[data-open="${prior}"]`,frame)?.focus({preventScroll:true});
  }
  document.addEventListener('click',event=>{
    const btn=event.target.closest('button');
    if (!btn) {
      if(event.target===chooser||event.target===journey) {
        const r=event.target.getBoundingClientRect();
        if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.target.close();
      }
      return;
    }
    const d=btn.dataset;
    if(btn.id==='gallery')chooser.showModal();
    if(btn.id==='reset'){state=newVisit();choose(concept);notice('Expedition VI restored.');}
    if(btn.id==='expand'||btn.id==='restore')document.body.classList.toggle('immersive');
    if(btn.hasAttribute('data-dismiss'))btn.closest('dialog').close();
    if(d.concept){chooser.close();choose(d.concept);}
    if(d.open)openStation(d.open);
    if(d.project){project=d.project;paint(false);}
    if(d.background){state.background=d.background;paint(false);notice(`${d.background} selected.`);}
    if(d.stone!=null){milestone=Number(d.stone);paint(false);}
    switch(d.act){
      case 'buy': purchase(d.buy);break;
      case 'back': goBack();break;
      case 'art': readingArt=!readingArt;paint();break;
      case 'leave': depart();break;
      case 'fall': case 'safe': nextTrip(d.act==='fall');break;
    }
  });
  window.addEventListener('keydown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||chooser.open||journey.open)return;
    const key=event.key;
    if(key==='Escape'){
      if(readingArt){readingArt=false;paint();}
      else if(station!==sceneDefault())goBack();
      else document.body.classList.remove('immersive');
    }
    if(key.toLowerCase()==='f')document.body.classList.toggle('immersive');
    if(/^[1-5]$/.test(key))choose(directions[Number(key)-1][0]);
    if(key==='ArrowRight'||key==='ArrowLeft'){
      event.preventDefault();
      const i=directions.findIndex(([id])=>id===concept);
      choose(directions[(i+(key==='ArrowRight'?1:4))%5][0]);
    }
  });
  const loadConcept=()=>choose(directions.find(([id])=>location.hash===`#${id}`)?.[0]||directions[0][0]);
  window.addEventListener('hashchange',loadConcept);
  loadConcept();
})();
