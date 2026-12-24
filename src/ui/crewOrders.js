import { saveAlert } from './voyageSave.js';
import { resume, spoils } from '../bells/encounter.js';
import { fittedDeck, sockets } from '../bells/armoury.js';
import { canTune } from '../bells/tuning.js';
import { equipment } from '../bells/equipment.js';
import { roleFor, POSTS } from '../bells/roles.js';
import { winsOn } from '../data/harbourLevels.js';
import { SPECIALISE_WINS } from '../bells/progression.js';
import { entranceCues, momentOf, turnCues } from './battleCues.js';
import { whenLost } from './frameLost.js';
import { seaTiles } from '../render/seaDetail.js';

export function deckButton(s,enabled,lit=false) {
  if(!s.bells) return enabled?`<button data-order="bells.join"><strong>Switch to Four Bells</strong>
    <small>Play all future sea battles with cards. Keep your fleet and progress.</small></button>`:'';
  const build=fittedDeck(s);
  const [hull,weapon,fitting]=equipment({...build,hullId:s.hullId});
  const tune=canTune(s) && !build.tuned;
  const active=hull.cards.find(c=>c.id===build.tuned);
  const role=roleFor(s.hullId,build.role),wins=winsOn(s);
  const hint=role?POSTS[build.post].name+' · −1 crew on '+POSTS[build.post].work:
    wins<SPECIALISE_WINS?wins+'/'+SPECIALISE_WINS+' wins on '+hull.name:'Compare three roles and crew posts';
  return `<button data-crew-deck><strong>Captain’s deck <span>· ${build.mods.length}/${sockets(s)} treasures</span></strong>
    <small>${weapon.name} · ${fitting.name} · ${active?active.name+' tuned':'Edit cards &amp; buy gear'}</small></button>
    ${tune?'<button class="tune-reward'+(lit?' coast-course':'')+'" data-crew-deck="tune"><strong>Improve a ship card</strong><small>Free at this dock</small></button>':
      active?`<button class="tune-reward" data-crew-deck="roles"><strong>${role?.name??'Ship roles'}</strong><small>${hint}</small></button>`:''}`;
}

// Battles already met: resuming one after a look at the map is no new entrance.
const met=new WeakSet();

// A private, same-origin view owns the deck layout, its own shortcuts and
// the cinematic renderer. Only checked turn actions can change the campaign.
// The view can always be discarded and recreated from the normal save.
export function crewOrders(host,options,done,page='') {
  if(host.hasAttribute('data-orders-open')) return;
  const {game,run,sfx,film}=options;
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
  // The view never came: no connection, or the page is older than the site
  // it is on. Never a newer view for an older game: load the page again.
  function lost() {
    if(!back.isConnected || !dialog.open) return;
    frame.remove();
    const note=document.createElement('div');
    note.className='orders-lost';
    note.setAttribute('role','alert');
    note.innerHTML=`<p><strong>${battle?'The battle':'The captain’s deck'} couldn’t be loaded.</strong></p>
      <p>Everwake may have been updated since you opened it. Reload the game to go on.</p>
      <button type="button">Reload the game</button>`;
    note.querySelector('button').onclick=()=>location.reload();
    back.textContent='Back';
    note.append(back);
    dialog.append(note);
    note.querySelector('button').focus();
  }
  const active=()=>host.open && dialog.open && game.ship===s;
  const cue=list=>{for(const [name,delay,variant] of list) sfx.play(name,delay,variant);};
  // The order is resolved and saved before the view shows it. Hold the
  // music and the end of the turn back until the player has seen it.
  let ending=null,entrance=[];
  function shown() {
    const cues=ending;
    ending=null;
    if(cues) cue(cues);
    film?.(false);
  }
  function greet() {
    const cues=entrance;
    entrance=[];
    cue(cues);
  }
  function dismiss() {
    if(!active()) return;
    shown();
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
    mode:battle?'duel':'deck',page,teach:!options.showAll,
    read:()=>structuredClone(s),
    resume:()=>resume(s),
    spoils:()=>spoils(s),
    ready() {
      back.remove();
      frame.focus();
      if(!battle || met.has(battle)) return;
      met.add(battle);
      // A save made in a battle opens on it before the first tap, and no
      // sound may start until then. Let that tap bring the entrance.
      entrance=entranceCues(battle);
      if(options.unlocked?.()!==false) greet();
    },
    // The view has no sound of its own. All of it goes through the game's
    // switch and Effects volume. A tap in a frame is not heard outside it.
    sound:(name,level=1)=>sfx.play(name,0,0,level),
    unlock() {
      options.unlock?.();
      greet();
    },
    quality:options.quality,
    tiles:seaTiles(),
    shown,
    lost,
    close:dismiss,
    run(id,detail={}) {
      if(!active() || (battle?s.battle!==battle || !['play','trade','claim','flee'].includes(id):
        !['buy','outfit'].includes(id))) return false;
      const data=structuredClone(detail);
      if(battle) Object.assign(data,{seed:battle.seed,round:battle.round});
      const before=momentOf(s);
      if(id==='play') film?.(true);
      if(!run('bells.'+id,undefined,data)) {
        film?.(false);
        return false;
      }
      alert();
      if(id==='play') ending=turnCues(before,momentOf(s));
      if(id==='buy' || id==='outfit') sfx.play('upgrade');
      if(id==='claim') sfx.play('relic');
      if(id==='flee') sfx.play('flee');
      return true;
    },
  };
  back.onclick=dismiss;
  frame.src='./tools/crew-orders.html';
  whenLost(frame,lost);
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(back.isConnected) dismiss();});
  dialog.showModal();
}
