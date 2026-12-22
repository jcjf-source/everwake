import { resume, spoils } from '../bells/encounter.js';
import { fittedDeck, sockets } from '../bells/armoury.js';
import { equipment } from '../bells/equipment.js';

export function deckButton(s,enabled) {
  if(!s.bells) return enabled?`<button data-order="bells.join"><strong>Switch to Four Bells</strong>
    <small>Play all future sea battles with cards. Keep your fleet and progress.</small></button>`:'';
  const build=fittedDeck(s);
  const [,weapon,fitting]=equipment({...build,hullId:s.hullId});
  return `<button data-crew-deck><strong>Captain’s deck <span>· ${build.mods.length}/${sockets(s)} upgrades</span></strong>
    <small>${weapon.name} · ${fitting.name} · Edit cards &amp; buy gear</small></button>`;
}

// A private, same-origin view owns the deck layout, its own shortcuts and
// the cinematic renderer. Only checked turn actions can change the campaign.
// The view can always be discarded and recreated from the normal save.
export function crewOrders(host,options,done) {
  if(host.hasAttribute('data-orders-open')) return;
  const {game,run,sfx}=options;
  const s=game.ship,battle=s.battle;
  const {finished,chains}=s;
  const dialog=document.createElement('dialog');
  dialog.id='orders-shell';
  dialog.setAttribute('aria-label',battle?'Four Bells':'Captain’s deck');
  const frame=document.createElement('iframe');
  frame.id='crew-orders';
  frame.title=dialog.getAttribute('aria-label');
  const back=document.createElement('button');
  back.textContent='Opening deck… · Back';
  dialog.append(frame,back);
  host.setAttribute('data-orders-open','');
  document.body.append(dialog);
  const active=()=>host.open && dialog.open && game.ship===s;
  function dismiss() {
    if(!active()) return;
    dialog.close();
    dialog.remove();
    host.removeAttribute('data-orders-open');
    if(battle && (s.battle || !s.shore && s.finished===finished && s.chains===chains)) host.close();
    else done(!finished && s.finished,s.chains>chains);
  }
  frame.orders={
    mode:battle?'duel':'deck',
    read:()=>structuredClone(s),
    resume:()=>resume(s),
    spoils:()=>spoils(s),
    ready() { back.remove();frame.focus(); },
    close:dismiss,
    run(id,detail={}) {
      if(!active() || (battle?s.battle!==battle || !['play','trade','claim','flee'].includes(id):
        !['buy','outfit'].includes(id))) return false;
      const data=structuredClone(detail);
      if(battle) Object.assign(data,{seed:battle.seed,round:battle.round});
      if(!run('bells.'+id,undefined,data)) return false;
      if(id==='buy' || id==='outfit') sfx.play('upgrade');
      if(id==='claim') sfx.play('relic');
      if(id==='flee') sfx.play('flee');
      return true;
    },
  };
  back.onclick=dismiss;
  frame.src='./tools/crew-orders.html';
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(back.isConnected) dismiss();});
  dialog.showModal();
}
