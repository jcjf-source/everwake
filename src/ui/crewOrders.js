import { saveAlert } from './voyageSave.js';
import { resume, spoils } from '../bells/encounter.js';
import { fittedDeck, sockets } from '../bells/armoury.js';
import { canTune } from '../bells/tuning.js';
import { equipment } from '../bells/equipment.js';
import { roleFor, POSTS } from '../bells/roles.js';
import { SPECIALISE_WINS } from '../bells/progression.js';

export function deckButton(s,enabled) {
  if(!s.bells) return enabled?`<button data-order="bells.join"><strong>Switch to Four Bells</strong>
    <small>Play all future sea battles with cards. Keep your fleet and progress.</small></button>`:'';
  const build=fittedDeck(s);
  const [hull,weapon,fitting]=equipment({...build,hullId:s.hullId});
  const tune=canTune(s) && !build.tuned;
  const active=hull.cards.find(c=>c.id===build.tuned);
  const role=roleFor(s.hullId,build.role),wins=s.hullWins?.[s.hullId]??0;
  const hint=role?POSTS[build.post].name+' · −1 crew on '+POSTS[build.post].work:
    wins<SPECIALISE_WINS?wins+'/'+SPECIALISE_WINS+' wins on '+hull.name:'Compare three roles and crew posts';
  return `<button data-crew-deck><strong>Captain’s deck <span>· ${build.mods.length}/${sockets(s)} sockets</span></strong>
    <small>${weapon.name} · ${fitting.name} · ${active?active.name+' tuned':'Edit cards &amp; buy gear'}</small></button>
    ${tune?'<button class="tune-reward" data-crew-deck="tune"><strong>Tune a hull card</strong><small>First dock secured · Free upgrade</small></button>':
      active?`<button class="tune-reward" data-crew-deck="roles"><strong>${role?.name??'Ship roles'}</strong><small>${hint}</small></button>`:''}`;
}

// A private, same-origin view owns the deck layout, its own shortcuts and
// the cinematic renderer. Only checked turn actions can change the campaign.
// The view can always be discarded and recreated from the normal save.
export function crewOrders(host,options,done,page='') {
  if(host.hasAttribute('data-orders-open')) return;
  const {game,run,sfx}=options;
  const s=game.ship,battle=s.battle;
  const {finished,chains,quarry}=s;
  const dialog=document.createElement('dialog');
  dialog.id='orders-shell';
  dialog.setAttribute('aria-label',battle?'Four Bells':'Captain’s deck');
  const frame=document.createElement('iframe');
  frame.id='crew-orders';
  frame.title=dialog.getAttribute('aria-label');
  const alert=()=>saveAlert(dialog,options.saveAlert?.());
  const back=document.createElement('button');
  back.textContent='Opening deck… · Back';
  dialog.append(frame,back);
  alert();
  host.setAttribute('data-orders-open','');
  document.body.append(dialog);
  const active=()=>host.open && dialog.open && game.ship===s;
  function dismiss() {
    if(!active()) return;
    dialog.close();
    dialog.remove();
    host.removeAttribute('data-orders-open');
    // A false light has its own resolution, including the three-light
    // reward. Reopen the same parley even after a mid-duel reload.
    if(battle && s.signals?.[quarry]) done(false,false,quarry);
    else if(battle && (s.battle || !s.shore && s.finished===finished && s.chains===chains)) host.close();
    else done(!finished && s.finished,s.chains>chains);
  }
  frame.orders={
    mode:battle?'duel':'deck',page,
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
      alert();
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
