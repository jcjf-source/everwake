import { crewOrders } from './crewOrders.js';
import { createGuide } from './seaGuide.js';
import { saveAlert } from './voyageSave.js';
import { contactSound, deckSound } from './navalAudio.js';
import { reachWeather } from '../audio/seaBed.js';
import { showWatch } from './navalWatch.js';
import { showHand } from './fittingHand.js';
import { showStation } from './stations.js';
import { capacity } from '../data/shipyard.js';
import { SEAS } from '../data/archipelago.js';
import { legendFoe } from '../data/legends.js';
import { fleetPanel } from './fleet.js';
import { voyageView } from '../render/voyageView.js';
import { launch, command, voyageOrders, island, approaches, hike, PORTS } from '../systems/voyage.js';
import { FOES, wakeWord, maxHull, orders } from '../systems/naval.js';
import { hexToPixel, hexCorners, hexesInRange, hexKey } from '../world/hex.js';

const memory = new Map();

// Replay validated choices instead of trusting saved combat stats or markup.
function restore(world, storage, key) {
  const ship = launch();
  try {
    const log = memory.get(key) ?? JSON.parse(storage?.getItem(key) ?? '[]');
    if (Array.isArray(log) && log.every(id => typeof id === 'string' && command(world, ship, id))) return { ship, log };
  } catch { /* An old playtest can start fresh. */ }
  return { ship: launch(), log: [] };
}

function heading(world, s) {
  if (s.battle?.breach) return 'The Leviathan';
  if (s.battle) return s.quarry==='guardian'?SEAS[s.chains].boss:legendFoe(s)??FOES[s.battle.kind].name;
  switch (s.phase) {
    case 'dock': return 'Outfit the skiff';
    case 'chart': return 'Plot a course';
    case 'passage': return 'A wreck adrift';
    case 'route': return 'Bound for ' + island(world, s.dest).name;
    case 'shore': return island(world, s.port).name;
    case 'walk': return PORTS[s.port][1];
    case 'report': return s.crown ? 'Crown recovered' : 'Lantern Isle';
  }
}

function mapInset(world, s) {
  const land = s.phase === 'walk';
  const plotting = s.phase === 'route';
  const { direct, flank } = plotting ? approaches(world,s) : {};
  const path = land ? hike(world,s) : direct ?? s.track;
  const point = h => hexToPixel(h, 1);
  const tracks = path.concat(flank ?? []);
  const near = land ? hexesInRange(island(world,s.port).centre,14)
    : [...new Map(tracks.flatMap(h => hexesInRange(h,6)).map(h=>[hexKey(h),h])).values()];
  const cells = near.filter(h => {
    const tile = world.tileAt(h);
    return land ? tile?.island === s.port : tile?.island || ['reef','kelp'].includes(tile?.sea);
  });
  const points = tracks.concat(cells).map(point);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const x = Math.min(...xs)-3, y = Math.min(...ys)-3;
  const width = Math.max(...xs)-x+3, height = Math.max(...ys)-y+3;
  const r = Math.max(width,height)*.024;
  const xy = p => p.x+','+p.y;
  const from = point(path[s.phase === "passage" ? Math.floor(path.length/2) : 0]), to = point(path.at(-1));
  return `<div class="sea-inset"><svg viewBox="${x} ${y} ${width} ${height}">
    ${cells.map(h => {
      const p = point(h);
      const color = { sand:'#b99b65', forest:'#416d60', hills:'#807962', reef:'#c17d68', kelp:'#246165' }[world.tileAt(h).sea ?? world.tileAt(h).terrain] ?? '#6b8069';
      return '<polygon fill="'+color+'" points="'+hexCorners(p.x,p.y,.96).map(xy).join(' ')+'"/>';
    }).join('')}
    ${flank ? `<polyline fill="none" stroke="#ff946d" stroke-width="${r*.55}" stroke-dasharray="1.1 .6" points="${flank.map(h=>xy(point(h))).join(' ')}"/>` : ''}
    <polyline fill="none" stroke="#ffd895" stroke-width="${r*.5}" points="${path.map(h=>xy(point(h))).join(' ')}"/>
    <circle cx="${from.x}" cy="${from.y}" r="${r}" fill="white"/>
    <circle cx="${to.x}" cy="${to.y}" r="${r}" fill="#ffb959"/>
  </svg>${plotting ? "Gold · direct &nbsp; / &nbsp; Coral · flank" : (path.length-1)+" hexes"}</div>`;
}

const button = o => `<button data-order="${o.id}" ${o.disabled ? 'disabled' : ''} ${o.risk?'class="at-risk"':''}>
  <strong>${o.risk?'! ':''}${o.label}</strong>${o.cost ? '<b aria-label="'+o.cost+' crew">'+o.cost+'</b>' : ''}
  <small>${o.hint}</small></button>`;

export function openVoyage(world, storage, sfx, ambience, options=null) {
  if (document.querySelector('dialog[open]')) return;
  const key = 'everwake-voyage-2:' + world.seed;
  const { ship: s, log } = options?.game ?? restore(world,storage,key);
  const dialog = document.createElement('dialog');
  dialog.id = 'voyage';
  dialog.setAttribute('aria-label','The Drowned Reach');
  dialog.innerHTML = `<header><div class="sea-stats"></div><button data-help>Guide</button><button data-close>Pause</button></header>
    <div class="sea-scene"><canvas></canvas><canvas></canvas><div class="sea-sky"></div><div class="sea-deck"></div></div>
    <footer><div class="sea-context"></div><p role="status"></p><div class="sea-orders"></div></footer>
    <section hidden class="captains-guide" aria-labelledby="orders-name">
      <div class="guide-top">
        <h2 id="orders-name">${options?'Captain’s orders':'Skiff orders'}</h2>
        <button type="button" data-help>Back aboard</button>
      </div>
      <nav aria-label="Guide topics"></nav>
      <article tabindex="0" aria-label="Selected topic"></article>
    </section>`;
  document.body.append(dialog);
  dialog.showModal();
  const get = selector => dialog.querySelector(selector);
  const guide=createGuide(dialog,s,!!options);
  const contact=contactSound(sfx);
  const view = voyageView(...dialog.querySelectorAll('canvas'),s,world);
  const panel=options && fleetPanel(dialog,{...options,view,
    walk(path){dialog.close();options.walk(path);},
    trial(){dialog.close();setTimeout(()=>openVoyage(world,storage,sfx,ambience),0);},
  },show);
  function deck(page='') {
    crewOrders(dialog,options,(dawn,sever,signal)=>{
      if(dawn || sever || !s.shore) panel.reset(dawn,sever,signal);
      show();
      get('[data-crew-deck]')?.focus({preventScroll:true});
    },page);
  }
  function show() {
    const b = s.battle;
    if(options) saveAlert(get('header'),options.saveAlert?.());
    if(b?.bells) {
      dialog.dataset.phase='battle';
      ambience.set({weather:reachWeather(s,world),duck:true});
      return deck();
    }
    const fighting = b && !b.breach;
    contact(b);
    dialog.toggleAttribute('data-contact',!!fighting);
    dialog.dataset.phase = options ? b?'battle':s.shore?'dock':'sailing' : s.phase;
    ambience.set({weather:reachWeather(s,world),duck:!!b});
    const stage = wakeWord(s.wake,s.finished);
    dialog.dataset.wake = stage;
    get('.sea-stats').innerHTML = `<span class="${s.hull <= 6 ? 'alert' : ''}">Hull <b>${s.hull}/${maxHull(s)}</b></span>
      <span>Cargo <b>${s.cargo}${options?'/'+capacity(s):''}${s.crown && s.cargo ? ' ♛' : ''}</b></span>
      <span class="${s.wake >= 70 ? 'alert' : ''}">Wake <b>${stage}</b></span>`;
    get('[role=status]').textContent = s.note;
    if (panel) {
      panel.render();
      view.invalidate();
      get('.sea-deck').innerHTML='';
      if (!b) return;
    }
    if (fighting) return showWatch(get,s,heading(world,s));
    const subtitle='The Shattered Coast · '+(s.storm ? 'Squall' : 'Fair wind');
    get('.sea-sky').innerHTML = `<small>${subtitle}</small><h2>${heading(world,s)}</h2>`+
      (['walk','passage','route'].includes(s.phase) ? mapInset(world,s) : '');
    get('.sea-deck').innerHTML = '';
    const menu = panel?orders(s):voyageOrders(world,s);
    get('.sea-context').innerHTML = panel ? '<strong>Breached</strong><span>Choose how to escape</span>'
      : `<strong>Voyage ${s.trip}</strong><span>Banked ${s.bank} · Crowns ${s.victories}</span>`;
    get('[role=status]').textContent = s.note;
    get('.sea-orders').innerHTML=menu.map(button).join('');
    get('.sea-orders').style.setProperty('--cols',Math.min(3,menu.length));
    get('[data-close]').textContent = ['dock','report'].includes(s.phase) ? 'Leave' : 'Pause';
  }
  show();
  if(options?.page==='tune' && !s.battle) deck('tune');
  dialog.addEventListener('click',e => {
    const el = e.target.closest('button,.dive-hit,.vault-hit');
    if (!el) return;
    if (el.hasAttribute('data-crew-deck')) return deck(el.dataset.crewDeck);
    if (el.dataset.post) return showStation(dialog,s,el.dataset.post);
    if (el.hasAttribute('data-hand')) return showHand(dialog,s);
    const brief=el.closest('.station-brief,.fitting-hand');
    if (brief) {
      brief.close();
      if (el.hasAttribute('data-dismiss-post')) return;
    }
    if (el.hasAttribute('data-close')) return dialog.close();
    if (el.hasAttribute('data-help')) return guide();
    if (el.dataset.topic || el.dataset.practice) return;
    if (panel?.click(el)) return;
    const id = el.dataset.order;
    const sound=deckSound(s,id);
    const {kills,losses,finished,chains,surfaced}=s;
    view.order(id);
    let result;
    if (panel) {
      if (!options.run(id)) return;
      result={outcome:s.kills>kills?'won':s.losses>losses && !['cut','flee','dive'].includes(id)?'sunk':s.surfaced!==surfaced && id!=='flee'?'dived':null};
      if (!s.battle) panel.reset(!finished && s.finished,s.chains>chains);
    } else {
      result=command(world,s,id);
      if (!result) return;
      log.push(id);
      memory.set(key,log);
      try { storage?.setItem(key,JSON.stringify(log)); } catch { /* still resumable until reload */ }
    }
    sound(sfx,result.outcome);
    show();
    if (e.detail === 0) (get('button[data-order="'+id+'"]:enabled') ?? get('.sea-orders button:enabled') ?? get('[data-order=end]'))?.focus();
  });
  dialog.addEventListener('cancel',e => {
    if (s.below) {
      e.preventDefault();
      get('.vault-screen [data-cancel],.vault-screen [data-order="below.leave"]')?.click();
      return;
    }
    if (!get('section').hidden) {
      e.preventDefault();
      guide();
    }
  });
  dialog.addEventListener('close',() => { ambience.set({weather:'coast'}); view.close(); panel?.close(); dialog.remove(); options?.closed(); }, { once:true });
}
