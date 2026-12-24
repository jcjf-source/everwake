import { grade, modOwned, MODS, MOUNTS, sockets, stockOrder } from '../../../../src/bells/armoury.js';
import { roleCost } from '../../../../src/bells/progression.js';
import { roleFor, ROLES_BY_ID, POSTS } from '../../../../src/bells/roles.js';
import { rolesPanel, trialKey, withRole } from './rolesPanel.js';
import { testDraft } from './practice.js';
import { afloat, deckChoice, shop, missingGear, draftKit } from './workshop.js';
import { works } from '../../../../src/data/harbourLevels.js';
import { HULLS, tierOf } from '../../../../src/data/hulls.js';
import { ALL, ABOARD, INDEX, legendary, regular, signatureFor } from '../../../../src/bells/catalogue.js';
import { commands } from '../../../../src/bells/cards.js';
import { orderFilters, orderStyle } from '../../../../src/bells/orderCards.js';
import { RARITY, SCHOOL } from '../../../../src/bells/patterns.js';
import { known, requirement, saveLog } from '../../../../src/bells/rewards.js';
import { outfitPanel, sourceList, tuningPanel } from './outfit.js';
import { sourceFor, equipment, changeGear } from '../../../../src/bells/equipment.js';
import { fitRig } from './voyage.js';
import { cycleHull, pickHull, kitCards, savedOrders, PRESETS, baseCards, canUse, equip, favourite, missingFor, useBuild, sizeOf, trophies } from '../../../../src/bells/loadouts.js';
import { countKnown, logbook } from './logbook.js';
import { face } from './hand.js';
import { art } from './art.js';

const options=values=>Object.entries(values).map(([key,label])=>`<option value="${key}">${label}</option>`).join('');
const filters={ready:'Can equip',orders:'Orders',any:'All cards',aboard:'In deck',missing:'To learn'};
const slotTypes={signature:'Signature',legend:'Legendary'};
const PAGE=6;
const actions=Object.fromEntries(Object.entries(orderFilters).map(([key,f])=>[key,f.name]));
const numbered=i=>String(i+1).padStart(2,'0');

// Edits live in a draft until the player returns to the shipyard. The
// harbour itself remains a second draft until Set sail is pressed.
export function library(setup,rig,log,save,tab='ready',port=null) {
  let berth=port?.read();
  const startGear=tab==='gear';
  let subpanel=null,pinned=null,quote=0;
  const trials=new Map();
  if(startGear) tab='orders';
  let hull=HULLS[setup.hullId],kit;
  const signatures=new Map();
  const box=document.createElement('dialog');
  box.id='library';
  box.setAttribute('aria-labelledby','libraryTitle');
  const saved=()=>log.favourites[draft.hullId];
  const presets=()=>[...PRESETS,...savedOrders(saved()).map(build=>({...build,
    text:'Your saved '+hull.name+' gear, orders and special cards.'}))];
  const extra=trophies(setup);
  let draft=setup,slot=0,view=0,pick=setup.signature??baseCards(setup)[slot];
  const get=k=>box.querySelector('#'+k);
  const fit=id=>canUse(draft,log,id);
  const canBoard=id=>berth?id===berth.hullId:!draft.voyage || tierOf(id).chains<=draft.sea;
  box.innerHTML=`
    <div class="dialog-top">
      <div><small id="fitShip"></small>
        <h2 id="libraryTitle">Captain’s deck</h2></div>
      <div class="benchTabs" role="group" aria-label="Edit deck">
        <button id="shipTab">${art('sail')} Ship &amp; gear</button>
        <button id="ordersTab">${art('sailor')} Orders</button>
        ${berth?`<button id="shopTab">${art('anvil')} Armoury</button>`:''}
      </div>
      <button id="openLog" class="collection" title="Cards learned, challenges and collection backup"><b id="learned"></b> · Cards ›</button>
      <button id="exitLibrary" aria-label="Discard deck changes">${art('close')}</button>
    </div>
    <div id="outfit" hidden></div>
    ${berth?'<div id="armoury" hidden></div>':''}
    <div class="workbench">
      <section class="manifest">
        <h3>Your deck <span id="deckSize"></span></h3>
        <div class="loadBuild">
          <select id="preset" aria-label="Choose a deck build"></select>
          <button id="useBuild">Load</button>
          <button id="saveBuild" title="Save one favourite deck for ${hull.name}">Save</button>
        </div>
        <p id="buildRule"></p>
        <div id="sourceList"></div>
        <h4 id="orderLabel">Your six orders</h4>
        <div id="baseList" aria-label="Choose a slot to change"></div>
        <div id="specials"></div>
        ${extra.length?`<p id="trophies"><b>Prizes</b> ${extra.map(id=>INDEX[id].name).join(' · ')}</p>`:''}
      </section>
      <section class="browse">
        <div class="libraryFilters">
          <input id="query" type="search" aria-label="Search the card catalogue" placeholder="Find a card" maxlength="48">
          <select id="school" aria-label="Filter by playstyle">${options({any:'All styles',...(berth?actions:{}),...SCHOOL})}</select>
          <select id="rarity" aria-label="Filter by rarity or availability">
            ${options(filters)}${berth?'<option id="postFilter" value="posted" hidden></option>':''}${options(RARITY)}
          </select>
        </div>
        <div id="cardGrid" aria-label="Card catalogue"></div>
        <div class="pages">
          <button id="previousPage" aria-label="Previous cards">←</button>
          <span id="range" aria-live="polite"></span>
          <button id="nextPage" aria-label="More cards">→</button>
        </div>
      </section>
      <section class="reading">
        <div id="inspectCard"></div>
        <div class="choice">
          <strong id="designTitle"></strong>
          <span id="properties"></span>
          <p id="readText"></p>
          <p id="useRule"></p>
          <select id="replaceSlot" aria-label="Which card to replace"></select>
          <button id="equipCard"></button>
        </div>
      </section>
    </div>
    <div class="libraryFoot">
      <span id="deckFeedback" role="status"></span>
      <span id="keepDeck" role="alert" hidden><b>Keep this deck?</b><button id="dropDeck">Discard changes</button></span>
      <button id="undoDeck">Reset changes</button>
      <button id="useDeck" class="primary">Use deck</button>
    </div>`;

  const message=text=>{get('deckFeedback').textContent=text;};
  function refreshKit() {
    kit=berth?draftKit(berth,draft):commands(fitRig(draft,rig),draft);
  }
  function refreshShip() {
    hull=HULLS[draft.hullId];
    refreshKit();
    get('fitShip').textContent=hull.name+' · '+(berth?berth.bank+' silver':setup.voyage?'Voyage':'Sea trials');
    get('saveBuild').title='Save one favourite deck for '+hull.name;
    get('preset').selectedIndex=-1;
    refreshPresets();
  }
  function refreshPresets() {
    const select=get('preset');
    const before=select.selectedIndex;
    select.innerHTML=options(presets().map(p=>p.name));
    select.selectedIndex=before<0 || before>=select.options.length?(saved()?PRESETS.length:0):before;
    get('learned').textContent=berth?log.ships[draft.hullId]+(log.ships[draft.hullId]===1?' win':' wins'):countKnown(log)+' / '+ALL.length;
  }
  function previewBuild() {
    const preset=presets()[get('preset').selectedIndex];
    const missing=missingFor(draft,log,preset);
    const unavailable=berth?missingGear(berth,preset):[];
    get('useBuild').disabled=missing.length+unavailable.length>0;
    const parts=equipment({...preset,hullId:draft.hullId}).slice(1).map(part=>part.name).join(' + ');
    get('useBuild').title=get('buildRule').textContent=unavailable.length?'Armoury · '+unavailable.map(m=>m.name).join(' + '):missing.length?
      'Learn '+missing.map(id=>kit[id].name).join(', ')+'.':parts+'. '+preset.text;
  }

  function manifest() {
    const ids=baseCards(draft);
    if(berth) {
      const post=POSTS[draft.post];
      get('postFilter').hidden=!post;
      get('postFilter').textContent=post?post.name+' · −1 crew':'';
      if(!post && get('rarity').value==='posted') get('rarity').value='orders';
    }
    get('deckSize').textContent=sizeOf(draft)+' cards';
    quote=berth?roleCost(berth,draft):0;
    const short=berth && quote>berth.bank;
    get('useDeck').disabled=!!short;
    get('useDeck').textContent=short?'Need '+(quote-berth.bank)+' silver':quote?'Save · '+quote+' silver':berth?'Save deck':'Use deck · '+sizeOf(draft);
    if(berth && !quote) get('useDeck').insertAdjacentHTML('beforeend',' <small>'+sizeOf(draft)+' cards</small>');
    get('sourceList').innerHTML=sourceList(draft);
    get('baseList').innerHTML=ids.map((id,i)=>`<button data-base="${i}" aria-pressed="${slot===i && regular(pick)}">
      <span>${numbered(i)}</span>${art(kit[id].icon)}<b>${kit[id].name}</b><em>${kit[id].cost}</em></button>`).join('');
    get('replaceSlot').innerHTML=options(ids.map((id,i)=>numbered(i)+' · '+kit[id].name));
    get('replaceSlot').selectedIndex=slot;
    get('specials').innerHTML=Object.entries(slotTypes).map(([field,label])=>
      `<button data-special="${field}"><span>${label}</span>${draft[field]?kit[draft[field]].name:'Choose'}</button>`).join('');
    get('undoDeck').disabled=draft===setup;
    const same=JSON.stringify(favourite(draft))===JSON.stringify(saved());
    get('saveBuild').disabled=same;
    get('saveBuild').textContent=same?'Saved':'Save';
  }

  function readCard() {
    const empty=!get('cardGrid').querySelector('[data-design]');
    box.querySelector('.reading').hidden=empty;
    get('equipCard').disabled=empty;
    if(empty) return;
    const card=kit[pick],ids=baseCards(draft);
    const special=card.rarity==='signature'?'signature':legendary(pick)?'legend':null;
    const target=ids[slot],aboard=ABOARD.includes(pick);
    const active=special?draft[special]===pick:target===pick;
    const ready=fit(pick);
    const full=!special && ids.filter(id=>id===pick).length>=2;
    const props=[RARITY[card.rarity],SCHOOL[card.school],card.cost+' crew'];
    if(card.staffed) props.push(POSTS[card.staffed].name+' saves 1');
    if(card.range) props.push(card.range+' m',card.half*2+'° arc');
    if(draft.cardOrders && card.power && card.noise) props.push((card.noise>0?'+':'')+card.noise+' Wake');
    get('inspectCard').innerHTML=face(pick,kit);
    get('readText').textContent=card.text;
    get('designTitle').textContent=card.name;
    get('properties').textContent=props.join(' · ');
    const lock=setup.voyage && !known(log,pick);
    const other=special==='signature' && draft.hullId!==card.hullId;
    const rule=other && !setup.voyage?'Choose '+HULLS[card.hullId].name+' to equip this card.':!ready?requirement(log,pick):special==='signature'?
      'Choose one signature for this ship. It starts in hand.':special==='legend'?
      'One legendary slot. Play it once per duel.':full?'Two copies already fitted.':
      'Choose a slot to replace. You can carry two copies of each design.';
    const learn=!setup.voyage && !other && !known(log,pick)?' Voyage · '+requirement(log,pick):'';
    get('useRule').textContent=rule+learn;
    get('replaceSlot').hidden=!!special || aboard || !ready;
    const button=get('equipCard');
    button.disabled=!ready || !special && (full || active);
    button.textContent=aboard?'On board':lock?'Locked':!ready?'Other ship':special?
      active?'Remove '+slotTypes[special].toLowerCase():'Equip '+slotTypes[special].toLowerCase():
      active?'In slot '+(slot+1):full?'Both fitted':'Replace '+kit[target].name;
    const part=sourceFor(card);
    if(part) {
      const current=equipment(draft).find(p=>p.type===part.type);
      const on=current.cards.some(c=>c.id===pick),ship=part.type==='hull';
      const mate=(on?current:part).cards.find(c=>c.id!==pick);
      const owned=ship?canBoard(part.id):!berth || grade(berth,part.id)>=0;
      button.disabled=!owned;
      button.textContent=on?'View ship & gear':button.disabled?'Locked':(ship?'Choose ':'Fit ')+part.name;
      const rule=on?'Both come with your '+part.type+'.':berth && !owned?
        (ship?'Select this ship at a dock.':'Salvage or buy this pair in the armoury.'):button.disabled?
        'Win '+tierOf(part.id).chains+' duels in this voyage to unlock this hull.':
        'Replaces '+current.cards.map(c=>c.name).join(' and ')+'.';
      get('useRule').textContent=part.name+' · Paired with '+mate.name+'. '+rule;
      if(ship && part.id===draft.hullId && !on) {
        button.textContent='Change tuning';
        get('useRule').textContent='Tune this card to keep it with your ship role.';
      }
    }
    button.classList.toggle('equipped',!!special && active);
    for(const b of box.querySelectorAll('[data-design]')) b.setAttribute('aria-pressed',String(b.dataset.design===pick));
    for(const b of box.querySelectorAll('[data-base]')) b.setAttribute('aria-pressed',String(regular(pick) && +b.dataset.base===slot));
  }

  function gallery(reveal=false) {
    const ids=baseCards(draft);
    const slots=[...kitCards(draft),...ids,...extra,draft.signature,draft.legend];
    const query=get('query').value.trim().toLowerCase();
    const school=get('school').value,rarity=get('rarity').value;
    const role=roleFor(draft.hullId,draft.role);
    const pool=role?[...ALL,role.card]:ALL;
    const choices=pool.filter(({id})=>{
      const c=kit[id];
      if(school!=='any' && !(orderFilters[school]?.matches(c) || school===c.school)) return false;
      if(rarity==='posted' && (!c.staffed || !regular(id) || !fit(id)) ||
         rarity==='orders' && (!regular(id) || !fit(id)) ||
         rarity==='ready' && !fit(id) || rarity==='aboard' && !slots.includes(id) ||
         rarity==='missing' && (known(log,id) || c.role) || RARITY[rarity] && rarity!==c.rarity) return false;
      const ship=c.rarity==='signature'?HULLS[c.hullId].name:sourceFor(c)?.name??'';
      return [c.name,c.text,c.effect,c.suit,ship,RARITY[c.rarity],SCHOOL[c.school]].join(' ').toLowerCase().includes(query);
    });
    // Lead with this ship's signatures and the single-use cards so a new
    // captain can try a build on page one. Keep other ships together.
    const priority=c=>signatureFor(c.id,draft.hullId)?0:legendary(c.id)?1:
      c.rarity==='signature'?3:c.rarity==='ship'?4:2;
    choices.sort((a,b)=>priority(a)-priority(b));
    const found=choices.findIndex(c=>c.id===pick);
    if(reveal && found!==-1) view=Math.floor(found/PAGE);
    view=Math.max(0,Math.min(view,Math.ceil(choices.length/PAGE)-1));
    const start=view*PAGE,shown=choices.slice(start,start+PAGE);
    if(shown.length && !shown.some(c=>c.id===pick)) pick=shown[0].id;
    get('cardGrid').innerHTML=shown.length?shown.map(({id})=>{
      const count=slots.filter(k=>k===id).length;
      const part=sourceFor(kit[id]);
      const tag=part?(count?'✓ ':'')+part.name:count?'Fitted ×'+count:setup.voyage && !known(log,id)?'Locked':
        INDEX[id].rarity==='signature' && !fit(id)?HULLS[INDEX[id].hullId].name:'';
      return `<button data-design="${id}" aria-label="${kit[id].name} · ${RARITY[kit[id].rarity]} ${part && count?'Fitted ':''}${tag}">
        ${face(id,kit)}${tag?'<em>'+tag+'</em>':''}</button>`;
    }).join(''):`<p>No matches. <button id="resetFilter">Show all ${pool.length} cards</button></p>`;
    get('range').textContent=shown.length?(start+1)+'–'+(start+shown.length)+' of '+choices.length:'No cards';
    get('nextPage').disabled=start+PAGE>=choices.length;
    get('previousPage').disabled=!view;
    get('cardGrid').scrollTop=0;
    readCard();
  }

  function filter(type) {
    view=0;
    get('rarity').value=type;
    get('school').value='any';
    get('query').value='';
    gallery(true);
  }
  function outfit() {
    get('outfit').innerHTML=subpanel==='roles'?rolesPanel(berth,draft,setup,pinned,trials):
      subpanel==='tune'?tuningPanel(berth,draft):outfitPanel(draft,kit,berth);
  }
  function render() {
    manifest();
    previewBuild();
    gallery(true);
    if(!get('outfit').hidden) outfit();
    if(berth && !get('armoury').hidden) get('armoury').innerHTML=shop(berth,draft,kit);
  }
  function togglePanel(gear,scrollTo) {
    subpanel=null;
    if(berth) {
      const market=gear==='market';
      get('armoury').hidden=!market;
      get('shopTab').setAttribute('aria-pressed',String(market));
      if(market) {
        const panel=get('armoury');
        panel.innerHTML=shop(berth,draft,kit);
        panel.scrollTop=0;
        panel.querySelector(scrollTo==='upgrades'?'#upgradesTitle':'[data-buy="'+scrollTo+'"]')?.closest('article,h4')?.scrollIntoView({block:'center'});
      }
    }
    get('outfit').hidden=gear!==true;
    box.querySelector('.workbench').hidden=gear;
    get('shipTab').setAttribute('aria-pressed',String(gear===true));
    get('ordersTab').setAttribute('aria-pressed',String(!gear));
    if(gear===true) {
      outfit();
      if(scrollTo) get('mount-'+scrollTo).scrollIntoView({block:'nearest'});
    }
  }
  function setPart(type,id) {
    if(berth && grade(berth,id)<0) return;
    const next=changeGear(draft,type,id);
    if(!next || draft[type]===id) return;
    draft=next;
    render();
    const part=equipment(draft).find(p=>p.type===type);
    if(berth) return message(part.name+' · '+part.cards.map(c=>c.name).join(' + ')+'.');
    message(part.name+(id===null?' · This slot follows the ship again.':' · Stays fitted when you change ships.'));
  }
  function selectHull(next) {
    if(!canBoard(next.hullId)) return;
    signatures.set(draft.hullId,draft.signature);
    draft=next;
    if(signatures.has(draft.hullId)) draft.signature=signatures.get(draft.hullId);
    refreshShip();
    pick=draft.signature??baseCards(draft)[0];
    get('query').value='';
    get('school').value='any';
    get('rarity').value='ready';
    view=0;
    render();
    const part=equipment(draft)[0];
    message(hull.name+' · '+(draft.cardOrders?orderStyle(part):part.style));
  }
  get('shipTab').onclick=()=>togglePanel(true);
  get('ordersTab').onclick=()=>togglePanel(false);
  get('sourceList').onclick=e=>{
    const mount=e.target.closest('[data-mount]')?.dataset.mount;
    if(mount) togglePanel(true,mount);
  };
  function compare(page) {
    subpanel=page;
    outfit();
    message(page==='roles'?'Try a role, then save to fit it. You can switch back for free.':
      page==='tune'?'Hull tuning uses no silver or treasure places.':'Choose gear and the cards you draw first.');
    get('outfit').scrollTop=0;
    const focus=page==='roles'?'[data-role][aria-pressed=true], #noRole[aria-pressed=true]':'[data-tune][aria-pressed=true]';
    (get('outfit').querySelector(focus)??get('backToShip')??get('tuneHull')).focus({preventScroll:true});
  }
  function changeRole(b) {
    const {role,post}=b.dataset;
    if(b.id==='postOrders') {
      togglePanel(false);
      filter('posted');
      get('cardGrid').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      message(POSTS[draft.post].name+' saves 1 crew on these orders. Choose a card and a slot to swap.');
      return;
    }
    if(b.id==='trialBuild') {
      const key=trialKey(berth,draft);
      return testDraft(berth,draft,result=>{
        if(result) trials.set(key,result);
        outfit();
        message(!result?'Trial over. Your draft and silver are untouched.':
          pinned?'Trial logged. Swap builds to use the pinned one.':'Trial logged. Pin this build to compare it with another.');
        get('trialBuild').focus({preventScroll:true});
        if(result) get('outfit').querySelector('.build-lines').scrollIntoView({block:'nearest'});
      },port);
    }
    if(b.id==='pinBuild') pinned=draft;
    else if(b.id==='swapBuilds' && pinned) [pinned,draft]=[draft,pinned];
    else if(b.id==='clearPin') pinned=null;
    else if(post) draft={...draft,post};
    else if(role || b.id==='noRole') draft=withRole(draft,ROLES_BY_ID.get(role));
    else return;
    refreshKit();
    render();
    const focus=role?'[data-role="'+role+'"]':post?'[data-post="'+post+'"]':
      b.id==='clearPin'?'#pinBuild':b.id==='pinBuild'?'#swapBuilds':'#'+b.id;
    get('outfit').querySelector(focus)?.focus({preventScroll:true});
    message(b.id==='pinBuild'?'Preview pinned. Try another build to compare.':
      b.id==='swapBuilds'?'Pinned build moved to preview. Save to fit it or swap back.':
      quote?'Save deck buys this role for '+quote+' silver.':'Save to fit this build for free.');
  }
  get('outfit').onclick=e=>{
    const b=e.target.closest('button');
    if(!b || b.disabled) return;
    const {weapon,fitting,lead,inspect,step,stock,tune}=b.dataset;
    if(b.id==='backToShip') return compare(null);
    if(b.id==='tuneHull' || b.id==='roleTuning') return compare('tune');
    if(b.id==='specialise' || b.id==='tuneRole') return compare('roles');
    if(subpanel==='roles') return changeRole(b);
    if(subpanel==='tune' && tune) {
      draft={...draft,tuned:draft.tuned===tune?null:tune};
      if(!draft.tuned) draft=withRole(draft,null);
      refreshKit();
      render();
      message(draft.tuned?kit[tune].name+' tuned. Save deck to fit it.':'Both cards back to standard.');
      get('outfit').querySelector('[data-tune="'+tune+'"]').focus({preventScroll:true});
      return;
    }
    if(b.dataset.shop) {togglePanel('market',b.dataset.shop);return;}
    if(step) {
      selectHull(cycleHull(draft,Number(step)));
      get('outfit').querySelector('[data-step="'+step+'"]').focus({preventScroll:true});
      return;
    }
    if(inspect || b.id==='chooseOrders') {
      pick=inspect??baseCards(draft)[0];
      if(!inspect) slot=0;
      togglePanel(false);
      get('replaceSlot').selectedIndex=slot;
      filter(inspect?'aboard':'orders');
      get('cardGrid').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
      return;
    }
    if(weapon || fitting || stock) {
      const type=stock??(weapon?'weapon':'fitting');
      setPart(type,b.dataset[type]??null);
      get('mount-'+type).querySelector('[aria-pressed=true]').focus({preventScroll:true});
    } else if(lead) {
      draft={...draft,lead};
      render();
      message(lead==='orders'?'Your chosen orders lead after any prizes and special cards.':
        'Your ship leads after any prizes and special cards.');
      get('leadChoice').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }
  };

  get('cardGrid').onclick=e=>{
    if(e.target.closest('#resetFilter')) {filter('any');return;}
    const b=e.target.closest('[data-design]');
    if(!b) return;
    pick=b.dataset.design;
    readCard();
  };
  get('previousPage').onclick=()=>{view--;gallery();};
  get('nextPage').onclick=()=>{view++;gallery();};
  for(const key of ['school','rarity','query']) get(key).oninput=()=>{view=0;gallery();};
  get('replaceSlot').onchange=()=>{slot=get('replaceSlot').selectedIndex;readCard();};
  get('baseList').onclick=e=>{
    const b=e.target.closest('[data-base]');
    if(!b) return;
    slot=+b.dataset.base;
    get('replaceSlot').selectedIndex=slot;
    if(!regular(pick) || box.querySelector('.reading').hidden || get('rarity').value==='aboard') {
      pick=baseCards(draft)[slot];
      filter('orders');
    } else readCard();
  };
  get('specials').onclick=e=>{
    const field=e.target.closest('[data-special]')?.dataset.special;
    if(!field) return;
    if(draft[field]) pick=draft[field];
    filter(field==='legend'?'legendary':'signature');
  };
  get('preset').onchange=()=>{
    previewBuild();
    if(!get('buildRule').offsetHeight) message(get('buildRule').textContent);
  };
  get('openLog').onclick=()=>logbook(log,kit,(rarity,query)=>{
    refreshPresets();
    if(rarity) {
      togglePanel(false);
      get('query').value=query;
      get('school').value='any';
      get('rarity').value=rarity;
      view=0;
    }
    render();
  },!!berth);
  get('saveBuild').onclick=()=>{
    log.favourites[draft.hullId]=favourite(draft);
    const stored=saveLog(log);
    refreshPresets();
    get('preset').selectedIndex=PRESETS.length;
    render();
    message(stored?'Saved for '+hull.name+'. Voyage prizes stay separate.':'Saved in memory. Export your log before leaving.');
  };
  get('useBuild').onclick=()=>{
    const preset=presets()[get('preset').selectedIndex];
    if(berth && missingGear(berth,preset).length) return;
    const next=useBuild(draft,log,preset);
    if(!next) return;
    draft=next;
    if(berth && preset.mods) {
      draft={...draft,mods:preset.mods,tuned:preset.tuned,role:preset.role,post:preset.post};
      refreshKit();
    }
    slot=0;
    pick=preset.cards[0];
    manifest();
    filter('aboard');
    message(preset.signature===undefined?preset.name+' fitted. Your prizes and special cards stay aboard.':
      'Saved deck fitted. Your voyage prizes stay aboard.');
  };
  get('equipCard').onclick=()=>{
    const part=sourceFor(kit[pick]);
    if(part) {
      if(part.type==='hull' && part.id===draft.hullId) {
        togglePanel(true,'hull');
        if(!kitCards(draft).includes(pick)) compare('tune');
        return;
      } else if(!equipment(draft).includes(part)) {
        if(part.type==='hull') selectHull(pickHull(draft,part.id));
        else setPart(part.type,part.id);
      }
      togglePanel(true,part.type);
      return;
    }
    const next=equip(draft,log,pick,slot);
    if(!next) return;
    const removed=pick===draft.signature || pick===draft.legend;
    const previous=kit[baseCards(draft)[slot]].name;
    message(regular(pick)?kit[pick].name+' replaces '+previous+' in slot '+(slot+1)+'.':
      kit[pick].name+(removed?' returned to the collection.':' fitted.'));
    draft=next;
    render();
  };
  get('undoDeck').onclick=()=>{
    draft=setup;
    pinned=null;
    signatures.clear();
    refreshShip();
    slot=0;
    pick=setup.signature??baseCards(draft)[0];
    manifest();
    filter(tab);
    if(!get('outfit').hidden) outfit();
    if(berth && !get('armoury').hidden) render();
    message(berth?'Deck restored. Purchases stay in the armoury.':'Restored your deck.');
  };
  // Leaving with a deck that isn't saved asks once, in the foot. Leaving again means it.
  const unsaved=()=>berth && draft!==setup && JSON.stringify(deckChoice(draft))!==JSON.stringify(deckChoice(setup));
  function leave() {
    if(!unsaved() || box.hasAttribute('data-leaving')) return box.close();
    box.setAttribute('data-leaving','');
    get('keepDeck').hidden=false;
    get(get('useDeck').disabled?'dropDeck':'useDeck').focus();
  }
  box.addEventListener('click',e=>{
    if(!e.target.closest('#exitLibrary,#keepDeck')) {box.removeAttribute('data-leaving');get('keepDeck').hidden=true;}
  },true);
  box.addEventListener('cancel',e=>{e.preventDefault();leave();});
  get('exitLibrary').onclick=leave;
  get('dropDeck').onclick=()=>box.close();
  get('useDeck').onclick=()=>{
    if(save(draft,quote)===false) return message('Unable to fit this deck. Review your equipment.');
    box.close();
  };
  box.addEventListener('close',()=>{box.remove();port?.close();},{once:true});
  if(berth) {
    get('openLog').title='Victories aboard '+hull.name+' · Signatures, prizes and legendary deeds';
    get('saveBuild').hidden=true;
    get('saveBuild').onclick=null;
    get('shopTab').onclick=()=>togglePanel('market');
    get('armoury').onclick=e=>{
      const b=e.target.closest('button');
      if(!b || b.disabled) return;
      const {buy,price,wear,socket,scroll}=b.dataset,fitNow='fit' in b.dataset;
      if(scroll) {
        get('upgradesTitle').scrollIntoView({block:'center'});
        return;
      }
      if(buy) {
        const order=stockOrder(berth,buy);
        if(!order || !port.run('buy',{id:buy,price:Number(price)})) return;
        berth=port.read();
        // A first weapon or fitting goes straight on. Saving the deck keeps it there.
        const mount=fitNow && MOUNTS.find(m=>m.id===buy);
        if(mount) draft=changeGear(draft,mount.type,buy) ?? draft;
        refreshShip();
        message(berth.note+(mount?' Fitted. Save the deck to keep it on.':''));
      } else if(wear) {
        const mount=MOUNTS.find(m=>m.id===wear);
        setPart(mount.type,wear);
        return;
      } else if(socket && MODS.some(m=>m.id===socket && modOwned(berth,m))) {
        const active=draft.mods.includes(socket);
        if(!active && draft.mods.length>=sockets(berth)) return;
        const mods=active?draft.mods.filter(id=>id!==socket):draft.mods.concat(socket);
        draft={...draft,mods};
        refreshKit();
        message('Treasures · '+mods.length+'/'+sockets(berth)+' fitted.');
      } else return;
      render();
    };
  }
  refreshShip();
  get('rarity').value=tab;
  message(berth && afloat(berth)?(works(berth,'forge')>1?'Nothing is sold at sea. Fit what you own.':'One change each voyage. Save it when you are sure.'):
    berth?'Buy gear in the armoury. Save a different deck on each ship.':setup.voyage?'Win duels to learn new designs.':'All cards unlocked for testing. Signature cards require their ship.');
  render();
  togglePanel(startGear);
  document.body.append(box);
  box.showModal();
  if(berth && port.page) compare(port.page);
  if(!startGear && get('useBuild').disabled && !get('buildRule').offsetHeight) message(get('buildRule').textContent);
}
