/** Lantern Isle as a place to look at. At its dock, where the page can draw
 * in 3D, the island stands in the dialog's picture and the tabs become the
 * places on it (HOME in ui/fleetTabs.js). This keeps the picture, the seven
 * buttons and the buildings' own pages. Every order is still run by
 * ui/fleet.js, and without 3D its ordinary tabs are used. */
import { isleHere, makeIsle, prefetchIsle } from '../render/isle/controller.js';
import { celebration, isleVisit, wornGear } from '../render/isle/visit.js';
import { wandererColours } from '../render/wandererLook.js';
import { isleSound } from './isleAudio.js';
import { harbourPlan } from '../systems/harbour.js';
import { works } from '../data/harbourLevels.js';
import { itemDef } from '../data/items.js';
import { deckButton } from './crewOrders.js';
import { buildingPanel, harbourKnown, harbourPurse } from './harbour.js';
import { homeTab } from './fleetTabs.js';

export { prefetchIsle };

export const PLACES={boat:'The pier',yard:'Shipyard',forge:'Workshop',chart:'Chart room',beacon:'Lighthouse',refuge:'Keepers’ cottages',fire:'The hearth'};
/** The same names for a button, and what a row too narrow for the longest two says instead (css/isle.css chooses).
 * Each is part of the full name, which is what a screen reader hears. */
const NAMES={boat:'Pier',yard:'Shipyard',forge:'Workshop',chart:'Chart room',beacon:'Lighthouse',refuge:'Cottages',fire:'Hearth'};
const SHORT={chart:'Chart',beacon:'Light'};
const says=id=>SHORT[id]?`<span class="isle-long">${NAMES[id]}</span><span class="isle-short">${SHORT[id]}</span>`:`<span>${NAMES[id]}</span>`;
// Line drawings on a 32 unit square, as on the Cairn's medallions.
const MARKS={
  boat:'M3 21q11 3 26-2l-5 8H9zM14 20V3l6 2-6 2M17 8q8 4 9 9l-9 2ZM11 11 5 19h6ZM3 29q3 2 6 0t7 0 7 0 6 0',
  yard:'M3 22h26l-5 6H9zM20 21V5l-5 5h10l-5-5-15 5h10m5 7-8-7M8 11v4a2 2 0 1 0 2 2M20 6V2m0 0L5 10m15-8 5 8M4 30h24',
  forge:'M6 28l12-15m-9 16 12-14M8 9l6-5 4-1 10 9-6 6-10-9zm14 9 6-6 2 2-6 6zM5 28l3 2M8 9l2-5M4 17v-6m-2 3h5M22 27h7m-3-3v6',
  chart:'M5 9L2 27l10-3 9 3 9-3-3-16-5 2M6 10l4 1m2 3-1 10m9-6 1 9M16 1l1.8 5.2L23 8l-5.2 1.8L16 15l-1.8-5.2L9 8l5.2-1.8zM6 22q0-5 6-4t10 1l3-3m-2 0 3 2m-3 0 3-3',
  beacon:'M8 28h16m-14 0 2.6-15h6.8L22 28M10 13h12M12 5h8v8h-8zM10 5l6-4 6 4M11.5 19l8-3m-9 8 10-4M8 8l-6-2m6 4-6 2m22-4 6-2m-6 4 6 2M16 7v3',
  refuge:'M3 17 16 4l13 13m-23-3v13h20V14m-7 13v-9h-6v9M21 8V4h4v8M4 27h24M16 10l-2 3 2 2 2-2zM9 19v3m14-3v3',
  fire:'M12 23c-7-3-8-10-3-15 0 4 2 4 2 4s6-5 4-10q8 4 6 12l3-4q5 9-3 13m-5-9c2 3 6 7 0 10-5-3-2-6 0-10zM4 25l24 4m0-4L4 29',
};
const mark=id=>`<i class="isle-ring" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="${MARKS[id]}"/></svg></i>`;
const MALLET='<i class="isle-mend" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4 3h8v4H4zM8 7v7"/></svg></i>';
const rows=(s,id)=>harbourPlan(s).filter(b=>b.id===id || id==='beacon' && b.id==='lamp' && (b.level || works(s,'beacon')===2));

/** The page a place opens on: what can be mended there now, else its own
 * pages, else what it will take to mend it. */
export function placePage(s,{place,pages}) {
  const mendable=place && rows(s,place).some(b=>b.next?.ready);
  return pages.length && !mendable?pages[0][0]:'isle-'+place;
}
/** The seven places, as buttons. A lit mallet marks one that can be mended now. */
export const placeButtons=(s,{tabs,tab})=>tabs.map(t=>{
  const ready=rows(s,t.place).some(b=>b.next?.ready);
  const name=PLACES[t.place];
  return `<button data-tab="${placePage(s,t)}" data-place="${t.place}" title="${name}${ready?' · a repair is ready':''}" aria-label="${name}${ready?', a repair is ready':''}"
    class="isle-place${ready?' ready':''}" ${t===tab?'aria-current="page"':''}>${mark(t.place)}${says(t.place)}${ready?MALLET:''}</button>`;
}).join('');

/** One building's own page: its repairs, and what is done under its roof. */
export function placeHome(s,place,bells,showAll=false) {
  const more=place==='forge'?deckButton(s,bells):'';
  return `<div class="harbour-book isle-book"><h3>${PLACES[place]}</h3>${harbourPurse(s)}
    ${rows(s,place).map(buildingPanel).join('')}</div>${more?`<div class="fleet-grid">${more}</div>`:''}
    ${harbourKnown(s) || showAll?`<button class="isle-line" data-tab="harbour"><strong>All repairs</strong><small>${progress(s)}</small></button>`:''}`;
}
/** Above the first page of a building with work left: how far it has come, and the way to its repairs. */
export function placeLine(s,place) {
  const left=rows(s,place).find(b=>b.next);
  if(!left || !harbourKnown(s)) return '';
  const {next,name,level,steps}=left;
  return `<button class="isle-line" data-tab="isle-${place}"><strong>${next.verb}</strong>
    <small>${name} · ${next.locked??(next.ready?next.cost:next.missing+' short')}</small>
    <span class="harbour-pips" aria-hidden="true">${Array.from({length:steps},(_,i)=>`<i class="${i<level?'done':''}"></i>`).join('')}</span></button>`;
}
/** How much of the island stands again. */
function progress(s) {
  const plan=harbourPlan(s),steps=plan.reduce((n,b)=>n+b.steps,0),done=plan.reduce((n,b)=>n+b.level,0);
  return done===steps?'Restored':done+' of '+steps+' repairs done';
}
/** At the head of the first page at home until something is mended: that it can be. */
export const homeNews=s=>harbourKnown(s) && !s.harbour?`<button class="isle-line isle-news" data-tab="harbour"><strong>Lantern Isle can be mended</strong>
    <small>Each building helps on your next voyage</small></button>`:'';
/** On the first page at home: the cheapest repair in reach, or how the whole island stands. */
export function homeLine(s) {
  if(!harbourKnown(s)) return '';
  const best=harbourPlan(s).filter(b=>b.next?.ready).sort((a,b)=>a.next.price.silver-b.next.price.silver)[0];
  if(best) return `<button class="isle-line" data-tab="isle-${best.id==='lamp'?'beacon':best.id}"><strong>${best.next.verb}</strong><small>${best.name} · ${best.next.cost}</small></button>`;
  return `<button class="isle-line" data-tab="harbour"><strong>Lantern Isle</strong><small>${progress(s)}</small></button>`;
}

/** The wanderer by the fire, in their own colours and with what they carry. */
export const wandererOf=game=>({look:game.progress.wanderer,worn:game.player.inventory.equipped});
export const dressed=({look,worn})=>({...wornGear(Object.entries(worn ?? {}).filter(([,id])=>id).map(([slot,id])=>({slot,def:itemDef(id)}))),
  cloak:wandererColours(look).cloak,lantern:wandererColours(look).lantern});

let lastTrip;
/** The picture itself. `go(page)` opens a page for a tap on the island,
 * `turn()` draws the dialog again once the picture comes or goes. */
export function isleHome(dialog,{ship:s,quality,wanderer,ambience,sfx,showAll,go,turn,make=makeIsle}) {
  const scene=dialog.querySelector('.sea-scene');
  scene.insertAdjacentHTML('beforeend',`<div class="isle-view"><div class="isle-horizon"></div>
    <canvas class="isle-model" aria-hidden="true"></canvas><div class="isle-tip" hidden></div>
    <button type="button" class="isle-reset" hidden>Whole island</button></div>`);
  const get=q=>dialog.querySelector(q);
  // The ship comes in on the first visit after each voyage, not each time the page is opened.
  const own=dressed(wanderer),sound=isleSound({ambience,sfx});
  let heard=null;
  let lost=false,drawn=false,shown=false,look=null,arriving=lastTrip===undefined?!s.miles && !s.harbour:lastTrip!==s.trip;
  // A button held down when the page is drawn again would be gone before it is let go, and the press with it. So that waits.
  let held=false,owed=false;
  const hold=()=>{
    held=true;
    const free=()=>{
      for(const type of ['pointerup','pointercancel','keyup']) removeEventListener(type,free,true);
      // (The click comes just after.)
      setTimeout(()=>{ held=false;if(owed) { owed=false;later(); } },60);
    };
    for(const type of ['pointerup','pointercancel','keyup']) addEventListener(type,free,true);
  };
  dialog.addEventListener('pointerdown',hold,true);
  dialog.addEventListener('keydown',e=>{ if(e.key===' ' && !e.repeat) hold(); },true);
  // The page is drawn again without a press, so whoever is on one of its buttons is put back on it.
  const later=()=>setTimeout(()=>{
    if(!dialog.open) return;
    if(held) { owed=true;return; }
    const on=document.activeElement,within=!!on?.closest('.fleet-menu'),mine=on?.dataset.place?['data-place']:on?.getAttributeNames().filter(a=>a.startsWith('data-'))??[];
    turn();
    if(!within || on.isConnected) return;
    const same=mine.length?get('.fleet-menu '+mine.map(a=>`[${a}="${CSS.escape(on.getAttribute(a))}"]`).join('')):null;
    (same ?? get('.fleet-menu nav [aria-current]'))?.focus({preventScroll:true});
  },0);
  const reset=get('.isle-reset');
  const sight=make({
    canvas:get('.isle-model'),horizon:get('.isle-horizon'),host:dialog,tip:get('.isle-tip'),reset,quality,
    activate(at) {
      if(!at) {
        const keys=reset.matches(':focus-visible');
        look=null;go('deck');
        if(keys) get('.isle-place')?.focus({preventScroll:true});
        return;
      }
      look=at.station;
      const tab=homeTab(s,at.station,showAll);
      go(tab?placePage(s,tab):'isle-'+at.station);
    },
    label:({station})=>PLACES[station],
    // Under the name, where that stands at the top (css/isle.css has it at the foot of a small picture).
    inset() {
      const box=scene.getBoundingClientRect(),name=get('.sea-sky h2')?.getBoundingClientRect(),top=name?name.bottom-box.top:0;
      return top<box.height/3?{top}:{};
    },
    highlight(id) { for(const b of dialog.querySelectorAll('.isle-place')) b.classList.toggle('is-pointed',b.dataset.place===id); },
    // (Either can come in the middle of a drawing of the page, or after the dialog has closed.)
    ready() { drawn=true;lost=false;later(); },
    lost() { lost=true;drawn=shown=false;heard=null;sound.close();later(); },
  });
  const pointed=e=>{
    const place=e.target.closest?.('.isle-place')?.dataset.place;
    if(shown) sight.focus(place??'');
  };
  // (Its press ends here: the dialog would take it for an order.)
  reset.addEventListener('click',e=>e.stopPropagation());
  // Left and right along the places, as on the game's other tab rows. Enter goes there.
  dialog.addEventListener('keydown',e=>{
    const on=e.target.closest?.('.isle-place');
    if(!on || e.altKey || e.ctrlKey || e.metaKey) return;
    const row=[...dialog.querySelectorAll('.isle-place')],i=row.indexOf(on);
    const to={ArrowRight:(i+1)%row.length,ArrowLeft:(i+row.length-1)%row.length,Home:0,End:row.length-1}[e.key];
    if(to===undefined) return;
    e.preventDefault();
    row[to].focus();
  });
  dialog.addEventListener('focusin',pointed);
  dialog.addEventListener('pointerover',pointed);
  return {
    /** Can the island be the page's home? True while the picture is still on its way. */
    get stands() { return !lost; },
    get drawn() { return drawn && !lost; },
    /** Is it there or about to be? Then the painted sea need not be drawn for the moment between. */
    get near() { return !lost && (drawn || isleHere()); },
    /** The place the picture is on, or null for the whole island. */
    get look() { return look; },
    /** A place chosen from the buttons. The pier's first page shows the whole island until its ship is asked for. */
    choose(place) { look=place; },
    /** Show the island with this place open, or put it away for a page with a picture of its own. */
    show(on,place) {
      if(lost) return;
      if(!on) {
        if(shown) sight.hide();
        shown=false;
        heard=null;
        sound.close();
        return;
      }
      if(place!=='boat') look=place;
      else if(look!=='boat') look=null;
      const visit=isleVisit(s,{open:place,look,arriving,...own});
      sight.update(visit);
      lastTrip=s.trip;
      if(!shown) sight.show();
      shown=true;
      arriving=false;
      // It is heard once it can be seen: until then the harbour sounds as it always has.
      if(!drawn) return;
      const before=heard,mended=celebration(before,visit);
      heard=visit;
      sound.show(visit);
      if(before && before.look!==visit.look) sound.place(visit.look);
      if(mended) sound.mended(mended.station);
    },
    close() { sound.close();sight.dispose(); },
  };
}
