import { SUPPLIED } from '../../../../src/bells/equipment.js';
import { HULLS } from '../../../../src/data/hulls.js';
import { SEAS } from '../../../../src/data/archipelago.js';
import { ALL, isPrize } from '../../../../src/bells/catalogue.js';
import { DEEDS, known, exportLog, importLog, saveLog } from '../../../../src/bells/rewards.js';
import { art } from './art.js';

export const countKnown=log=>ALL.filter(c=>known(log,c.id)).length;

export function logbook(log,kit,refresh,campaign=false) {
  const book=document.createElement('dialog');
  book.id='logbook';
  book.setAttribute('aria-labelledby','logTitle');
  book.innerHTML=`
    <div class="dialog-top"><div><small>Four Bells</small><h2 id="logTitle">Captain’s log</h2></div>
      <button id="closeLog" aria-label="Back to the deck">${art('close')}</button></div>
    <div class="logBody">
      <div id="cardProgress"></div>
      <p class="suppliedCount">Includes ${SUPPLIED.length} designs supplied by hulls, weapons and fittings.</p>
      <div class="logColumns">
        <section><h3>Ship signatures</h3>
          <p>Earn another at one and three wins aboard each ship.</p><div id="mastery"></div>
        </section>
        <section><h3>Legendary manoeuvres</h3>
          <p>Complete the challenge and win the duel.</p><div id="deeds"></div>
        </section>
      </div>
    </div>
    <div class="logActions">
      ${campaign?`<span id="fileNote">All progress travels with your campaign. Export the game before closing the preview tab.</span>
      <button id="toLearn" class="primary">To learn · ${ALL.length-countKnown(log)}</button>`:`
      <span id="fileNote" role="status">Take your collection and saved decks to another browser. Import keeps existing progress and favourites.</span>
      <button id="readLog">Import</button><input id="logFile" type="file" accept=".json,application/json" hidden>
      <button id="writeLog" class="primary">Export</button>`}
    </div>`;
  const get=id=>book.querySelector('#'+id);
  function show() {
    const prizes=ALL.filter(c=>isPrize(c.id));
    const total=ids=>ids.filter(c=>known(log,c.id)).length+' / '+ids.length;
    const signatures=ALL.filter(c=>c.rarity==='signature');
    get('cardProgress').textContent=(campaign?total(signatures)+' signatures':total(ALL)+' learned')+
      '  ·  '+total(prizes)+' prizes  ·  '+total(DEEDS)+' legends';
    if(campaign) book.querySelector('.suppliedCount').textContent=
      'Fit a hull, a weapon and a fitting to add their six cards. Select a ship or deed to see its rewards.';
    get('mastery').innerHTML=HULLS.map((h,i)=>{
      const wins=log.ships[i],names=ALL.filter(c=>c.hullId===i && known(log,c.id)).map(c=>kit[c.id].name);
      return `<button data-progress="${i}" class="${names.length===3?'learned':''}">
        <b>${h.name}</b><em>${wins} win${wins===1?'':'s'}</em>
        <span>${names.join(' · ')}${log.favourites[i]?' · Saved deck':''}</span>
      </button>`;
    }).join('');
    get('deeds').innerHTML=DEEDS.map(({id,sea,goal})=>`<button data-deed="${id}" class="${known(log,id)?'learned':''}">
      <b>${kit[id].name}</b><em>${known(log,id)?'Earned':SEAS[sea].name}</em>
      <span>${goal}</span></button>`).join('');
  }
  book.onclick=e=>{
    const target=e.target.closest('[data-deed],[data-progress]');
    if(!target) return;
    const {deed,progress}=target.dataset;
    book.close();
    refresh(deed?'legendary':'signature',deed?kit[deed].name:HULLS[progress].name);
  };
  get('closeLog').onclick=()=>book.close();
  if(campaign) get('toLearn').onclick=()=>{
    book.close();
    refresh('missing','');
  };
  else bindCollectionFiles();
  function bindCollectionFiles() {
    get('writeLog').onclick=()=>{
      const file=new Blob([exportLog(log)],{type:'application/json'});
      const a=document.createElement('a');
      a.download='Four-Bells-Collection.json';
      a.href=URL.createObjectURL(file);
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      get('fileNote').textContent='Export includes your collection and saved decks. The current voyage stays in this tab.';
    };
    get('readLog').onclick=()=>get('logFile').click();
    get('logFile').onchange=async e=>{
      const file=e.target.files[0];
      e.target.value='';
      if(!file) return;
      let next;
      try {if(file.size<65536) next=importLog(log,await file.text());} catch { /* Report below. */ }
      if(!book.open) return;
      if(!next) {
        get('fileNote').textContent='Choose a Four Bells collection file. Nothing changed.';
        return;
      }
      Object.assign(log,next);
      const saved=saveLog(log);
      show();
      refresh();
      get('fileNote').textContent=saved?'Collection merged. Your current deck and voyage are unchanged.':
        'Collection merged in memory. Export before leaving this page.';
    };
  }
  book.addEventListener('close',()=>book.remove(),{once:true});
  show();
  document.body.append(book);
  book.showModal();
}
