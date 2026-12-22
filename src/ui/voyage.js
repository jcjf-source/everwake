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
  if (!document.querySelector('#voyage-css')) {
    const link = document.createElement('link');
    link.id = 'voyage-css';
    link.rel = 'stylesheet';
    link.href = new URL('../../css/voyage.css',import.meta.url).href;
    document.head.append(link);
  }
  dialog.innerHTML = `<header><div class="sea-stats"></div><button data-help>Guide</button><button data-close>Pause</button></header>
    <div class="sea-scene"><canvas></canvas><canvas></canvas><div class="sea-sky"></div><div class="sea-deck"></div></div>
    <footer><div class="sea-context"></div><p role="status"></p><div class="sea-orders"></div></footer>
    <section hidden><h2>${options?'Captain’s orders':'Skiff orders'}</h2>
      ${options ? '<p>Tap nearby water to move. Tap farther water, an island or the compass to see your course, then tap again to sail. Under way, tap water to steer or your ship to stop. Chart lets you pick a distant destination.</p><p>A patrol watches the water inside its red ring. Run quiet to shrink its reach. A red stop on your course warns of an interception.</p><p>Go ashore after a blockade. Walk to a sentry and fight with your deck. Defeat both sentries and the final guard to open a repair dock. Return to your boat to cast off.</p><p>Unload cargo for silver to buy hulls, upgrade systems and fit equipment. Secure four islands per sea, take the marked fortress and challenge its guardian from the dock. Use Log for export, rescue or the short skiff trial.</p>' : '<p>Bring the Sunken Crown back to Lantern Isle. Each landfall gives you a choice between treasure and repairs. Only cargo brought home scores.</p>'}
      ${options?'<p>Plot a route and choose Waterline to see the crossing from the ship. Map returns to the helm while you sail. Stop sailing holds the course for later.</p><p>At a dive, leave one air per row to rise. Gold air is reserved for the way back. Pass both diamond seals to recover the sea’s fitting from the bottom. A lift costs two more air and makes 22 Wake. Surface takes only the ordinary haul. Cut free leaves the wreck open for another try.</p>':''}
      <p>Spend your crew each round. Shift or turn to line up the bow with the gold diamond for a stronger hit. Broadside hits each overlapping lane. Each weapon fires once a round. On a steering order, Take shows the hull damage you would face at round end. ◆ means your bow would be on the weak point.</p>
      <p>Red lanes strike when you end the round. Brace absorbs at least three damage, starting at the helm. A snared helm doubles shift costs. Flooding shuts down guns and costs one hull each round. A broken bow stops harpoons.</p>
      <p>Tap a damaged station to mend it for one crew. Damage control clears all faults and restores at least two hull. Chain shot cancels the enemy salvo. Break off with four crew to escape empty-handed.</p>
      ${options?'<p>Train station orders at any secure dock. Tap the underlined order on a working station for a preview. Each station can act once per fight. Make one station call per round, separate from your two fitting cards.</p><p>Armour reduces gun, chain, mortar and glancing harpoon damage. A harpoon on ◆ pierces it. A broadside hitting all three lanes smashes it after impact. Both open a gap for follow-up attacks until the end of the round. Look for Break on the weapon.</p><p>White water marks a breaker. Shift clear or meet it with an intact bow to ride over it. Brace absorbs waves and gunfire, starting at the helm. A guardian’s current drags the entire hull even outside the lane. Riding avoids all drag, masks 8 Wake and adds one crew next round. Spare guard absorbs drag after gunfire and waves. The pull grows every round after round ten. Upgrading the hull reduces breaker force. At high Wake the waves hit harder.</p><p>Amber lanes carry a special attack through your guard. Slide clear, or hit the gold diamond with a harpoon to break the manoeuvre. Chain shot and fog stop only red fire. Guardians change formation at two thirds and one third health.</p><p>A violet lane marks a falling chain. Move all three stations clear or brace. One loud shot adds six force to the chain for this round. A muffled broadside keeps it quiet. Fog and chain shot only stop red fire.</p><p>The Leviathan dives after each quarter of its health. Use the pause to repair before ending your round. In the last stage, aim for the heart. Orders marked ! can cost 10 hull against the Leviathan or trigger a breach in other battles.</p><p>Play up to two fitting cards each round. Use Hand to inspect all your fittings and preview how they change incoming damage. The gold row plays a card immediately. Charges refill each fight. Choose a first mate and hone or cut cards under Crew at a secure dock.</p>':''}
      ${options?'<p>Visit Pilots after defeating a guardian to join convoys. Protect the blue lane with any station or spend one crew to signal the tender. Red fire and convoy attacks are independent. Bring the ship home for a figurehead.</p>':''}
      <p data-wake-guide></p>
      <button data-help>Back aboard</button></section>`;
  document.body.append(dialog);
  dialog.showModal();
  const get = selector => dialog.querySelector(selector);
  const contact=contactSound(sfx);
  const view = voyageView(...dialog.querySelectorAll('canvas'),s,world);
  const panel=options && fleetPanel(dialog,{...options,view,
    walk(path){dialog.close();options.walk(path);},
    trial(){dialog.close();setTimeout(()=>openVoyage(world,storage,sfx,ambience),0);},
  },show);
  function show() {
    const b = s.battle;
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
  dialog.addEventListener('click',e => {
    const el = e.target.closest('button,.dive-hit');
    if (!el) return;
    if (el.dataset.post) return showStation(dialog,s,el.dataset.post);
    if (el.hasAttribute('data-hand')) return showHand(dialog,s);
    const brief=el.closest('.station-brief,.fitting-hand');
    if (brief) {
      brief.close();
      if (el.hasAttribute('data-dismiss-post')) return;
    }
    if (el.hasAttribute('data-close')) return dialog.close();
    if (el.hasAttribute('data-help')) {
      const up = get('section').hidden;
      if (up) get('[data-wake-guide]').textContent=s.finished?
        'The Leviathan is dead. The abyss lowers Wake by three per mile. Gunfire can still alert marked patrols. It can no longer call a breach or a pursuit.':
        'Powder stirs the Wake. The orange + range on each gun shows how much. At Close, expect pursuit. Another blast may call the Leviathan, even on a killing blow. Storms and deep water carry sound farther.';
      get('section').hidden = !up;
      for (const node of dialog.querySelectorAll('header,.sea-scene,footer,.fleet-menu,.sea-map,.bell-map')) node.inert = up;
      get(up ? 'section button' : 'header [data-help]').focus();
      return;
    }
    if (panel?.click(el)) return;
    const id = el.dataset.order;
    const sound=deckSound(s,id);
    const {kills,losses,finished}=s;
    view.order(id);
    let result;
    if (panel) {
      if (!options.run(id)) return;
      result={outcome:s.kills>kills?'won':s.losses>losses && !['cut','flee','dive'].includes(id)?'sunk':null};
      if (!s.battle) panel.reset(!finished && s.finished);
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
    if (!get('section').hidden) {
      e.preventDefault();
      get('section button').click();
    }
  });
  dialog.addEventListener('close',() => { ambience.set({weather:'coast'}); view.close(); panel?.close(); dialog.remove(); options?.closed(); }, { once:true });
}
