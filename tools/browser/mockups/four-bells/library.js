import { HULLS } from '../../../../src/data/hulls.js';
import { ALL, ABOARD, INDEX, legendary, regular, signatureFor } from './catalogue.js';
import { commands } from './cards.js';
import { RARITY, SCHOOL } from './patterns.js';
import { known, requirement, saveLog } from './rewards.js';
import { sourceFor } from './equipment.js';
import { kitCards, savedOrders, PRESETS, baseCards, canUse, equip, favourite, missingFor, useBuild, sizeOf, trophies } from './loadouts.js';
import { countKnown, logbook } from './logbook.js';
import { face } from './hand.js';
import { art } from './art.js';

const options=values=>Object.entries(values).map(([key,label])=>`<option value="${key}">${label}</option>`).join('');
const filters={ready:'Can equip',any:'All cards',aboard:'In deck',missing:'To learn'};
const slotTypes={signature:'Signature',legend:'Legendary'};
const PAGE=6;
const numbered=i=>String(i+1).padStart(2,'0');

// Edits live in a draft until the player returns to the shipyard. The
// harbour itself remains a second draft until Set sail is pressed.
export function library(setup,rig,log,save,tab='ready') {
  const kit=commands(rig,setup);
  const hull=HULLS[setup.hullId];
  const box=document.createElement('dialog');
  box.id='library';
  box.setAttribute('aria-labelledby','libraryTitle');
  const saved=()=>log.favourites[setup.hullId];
  const presets=()=>[...PRESETS,...savedOrders(saved()).map(build=>({...build,
    text:'Your saved '+hull.name+' gear, orders and special cards.'}))];
  const extra=trophies(setup);
  let draft=setup,slot=0,view=0,pick=setup.signature??baseCards(setup)[slot];
  const get=k=>box.querySelector('#'+k);
  const fit=id=>canUse(draft,log,id);
  box.innerHTML=`
    <div class="dialog-top">
      <div><small>${hull.name} · ${setup.voyage?'Voyage':'Sea trials'}</small>
        <h2 id="libraryTitle">Captain’s deck</h2></div>
      <button id="openLog" class="collection" title="Captain’s log, challenges and collection backup"><b id="learned"></b> · Log ›</button>
      <button id="exitLibrary" aria-label="Discard deck changes">${art('close')}</button>
    </div>
    <div class="workbench">
      <section class="manifest">
        <h3>Your deck <span id="deckSize"></span></h3>
        <div class="loadBuild">
          <select id="preset" aria-label="Choose a deck build"></select>
          <button id="useBuild">Load</button>
          <button id="saveBuild" title="Save one favourite deck for ${hull.name}">Save</button>
        </div>
        <p id="buildRule"></p>
        <div id="baseList" aria-label="Choose a slot to change"></div>
        <div id="specials"></div>
        ${extra.length?`<p id="trophies"><b>Prizes</b> ${extra.map(id=>kit[id].name).join(' · ')}</p>`:''}
      </section>
      <section class="browse">
        <div class="libraryFilters">
          <input id="query" type="search" aria-label="Search the card catalogue" placeholder="Find a card" maxlength="48">
          <select id="school" aria-label="Filter by playstyle">${options({any:'All styles',...SCHOOL})}</select>
          <select id="rarity" aria-label="Filter by rarity or availability">${options({...filters,...RARITY})}</select>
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
      <button id="undoDeck">Reset changes</button>
      <button id="useDeck" class="primary">Use deck</button>
    </div>`;

  const message=text=>{get('deckFeedback').textContent=text;};
  function refreshPresets() {
    const select=get('preset');
    const before=select.selectedIndex;
    select.innerHTML=options(presets().map(p=>p.name));
    select.selectedIndex=before<0?(saved()?PRESETS.length:0):before;
    get('learned').textContent=countKnown(log)+' / '+ALL.length;
  }
  function previewBuild() {
    const preset=presets()[get('preset').selectedIndex];
    const missing=missingFor(draft,log,preset);
    get('useBuild').disabled=missing.length>0;
    get('useBuild').title=get('buildRule').textContent=missing.length?'Learn '+missing.map(id=>kit[id].name).join(', ')+'.':preset.text;
  }

  function manifest() {
    const ids=baseCards(draft);
    get('deckSize').textContent=sizeOf(draft)+' cards';
    get('useDeck').textContent='Use deck · '+sizeOf(draft);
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
    if(card.power) props.push(card.range+' m',card.half*2+'° arc');
    get('inspectCard').innerHTML=face(pick,kit);
    get('readText').textContent=card.text;
    get('designTitle').textContent=card.name;
    get('properties').textContent=props.join(' · ');
    const lock=setup.voyage && !known(log,pick);
    const other=special==='signature' && setup.hullId!==card.hullId;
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
    if(part) button.textContent=kitCards(draft).includes(pick)?'Supplied':part.name+' only';
    button.classList.toggle('equipped',!!special && active);
    for(const b of box.querySelectorAll('[data-design]')) b.setAttribute('aria-pressed',String(b.dataset.design===pick));
    for(const b of box.querySelectorAll('[data-base]')) b.setAttribute('aria-pressed',String(regular(pick) && +b.dataset.base===slot));
  }

  function gallery(reveal=false) {
    const ids=baseCards(draft);
    const slots=[...kitCards(draft),...ids,...extra,draft.signature,draft.legend];
    const query=get('query').value.trim().toLowerCase();
    const school=get('school').value,rarity=get('rarity').value;
    const choices=ALL.filter(({id})=>{
      const c=kit[id];
      if(school!=='any' && school!==c.school) return false;
      if(rarity==='ready' && !fit(id) || rarity==='aboard' && !slots.includes(id) ||
         rarity==='missing' && known(log,id) || RARITY[rarity] && rarity!==c.rarity) return false;
      const ship=c.rarity==='signature'?HULLS[c.hullId].name:sourceFor(c)?.name??'';
      return [c.name,c.text,c.effect,c.suit,ship,RARITY[c.rarity],SCHOOL[c.school]].join(' ').toLowerCase().includes(query);
    });
    // Lead with this ship's signatures and the single-use cards so a new
    // captain can try a build on page one. Keep other ships together.
    const priority=c=>signatureFor(c.id,setup.hullId)?0:legendary(c.id)?1:
      c.rarity==='signature'?3:c.rarity==='ship'?4:2;
    choices.sort((a,b)=>priority(a)-priority(b));
    const found=choices.findIndex(c=>c.id===pick);
    if(reveal && found!==-1) view=Math.floor(found/PAGE);
    view=Math.max(0,Math.min(view,Math.ceil(choices.length/PAGE)-1));
    const start=view*PAGE,shown=choices.slice(start,start+PAGE);
    if(shown.length && !shown.some(c=>c.id===pick)) pick=shown[0].id;
    get('cardGrid').innerHTML=shown.length?shown.map(({id})=>{
      const count=slots.filter(k=>k===id).length;
      const tag=count?'Fitted ×'+count:setup.voyage && !known(log,id)?'Locked':
        INDEX[id].rarity==='signature' && !fit(id)?HULLS[INDEX[id].hullId].name:sourceFor(kit[id])?.name??'';
      return `<button data-design="${id}" aria-label="${kit[id].name} · ${RARITY[kit[id].rarity]} ${tag}">
        ${face(id,kit)}${tag?'<em>'+tag+'</em>':''}</button>`;
    }).join(''):`<p>No matches. <button id="resetFilter">Show all ${ALL.length} cards</button></p>`;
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
  function render() {
    manifest();
    previewBuild();
    gallery(true);
  }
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
    if(!regular(pick) || box.querySelector('.reading').hidden) {
      pick=baseCards(draft)[slot];
      filter('ready');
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
    if(query) {
      get('query').value=query;
      get('school').value='any';
      get('rarity').value=rarity;
      view=0;
    }
    render();
  });
  get('saveBuild').onclick=()=>{
    log.favourites[setup.hullId]=favourite(draft);
    const stored=saveLog(log);
    refreshPresets();
    get('preset').selectedIndex=PRESETS.length;
    render();
    message(stored?'Saved for '+hull.name+'. Voyage prizes stay separate.':'Saved in memory. Export your log before leaving.');
  };
  get('useBuild').onclick=()=>{
    const preset=presets()[get('preset').selectedIndex];
    const next=useBuild(draft,log,preset);
    if(!next) return;
    draft=next;
    slot=0;
    pick=preset.cards[0];
    manifest();
    filter('aboard');
    message(preset.signature===undefined?preset.name+' fitted. Your prizes and special cards stay aboard.':
      'Saved deck fitted. Your voyage prizes stay aboard.');
  };
  get('equipCard').onclick=()=>{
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
    slot=0;
    pick=setup.signature??baseCards(draft)[0];
    manifest();
    filter(tab);
    message('Restored your deck.');
  };
  get('exitLibrary').onclick=()=>box.close();
  get('useDeck').onclick=()=>{save(draft);box.close();};
  box.addEventListener('close',()=>box.remove(),{once:true});
  refreshPresets();
  get('rarity').value=tab;
  message(setup.voyage?'Win duels to learn new designs.':'All cards unlocked for testing. Signature cards require their ship.');
  render();
  document.body.append(box);
  box.showModal();
  if(get('useBuild').disabled && !get('buildRule').offsetHeight) message(get('buildRule').textContent);
}
