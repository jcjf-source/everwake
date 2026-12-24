import { loadLog, saveLog, victory, collectVictory } from '../../../../src/bells/rewards.js';
import { chainTrial, ordinary } from '../../../../src/bells/loadouts.js';
import { loadVoyage, saveVoyage, nextLeg } from './voyage.js';
import { finalSea, limitFor } from '../../../../src/bells/crossing.js';
import { clamp, lerp } from '../sea-duel/courses.js';
import { ocean } from '../sea-duel/ocean.js';
import { chart } from '../sea-duel/chart.js';
import { hostSound, soundSwitch } from '../sea-duel/sound.js';
import { seedTiles } from '../../../../src/render/seaDetail.js';
import { start, plot, suggest } from '../../../../src/bells/battle.js';
import { aboard, fittings, initial, pick, played, put, swap, blank } from '../../../../src/bells/cards.js';
import { inHand, kind, trade, recruit, OPENING } from '../../../../src/bells/deck.js';
import { lift, collect, showBadges } from './hand.js';
import { build, compare, get, impacts, movePins, movieState, renderPlan, setCamera } from './hud.js';
import { sceneOptions, campaignScene } from './water.js';
import { frameAt, frameGap, sequence, sounds } from './playback.js';
import { sheets } from './panels.js';
import { example } from '../../../../src/bells/example.js';
import { rehearsal } from './rehearsal.js';
import { gestures } from './pointer.js';

import { atSea } from './atSea.js';
import { openWorkshop } from './workshop.js';
import { library } from './library.js';

const port=window.frameElement?.orders;
// Sound starts only from a gesture, and the game's page doesn't hear one
// made in here. Ask on each: a phone call may have stopped it since.
if(port?.unlock) for(const type of ['click','pointerup','keydown'])
  window.addEventListener(type,e=>{if(e.key!=='Escape' && !e.repeat) port.unlock();},true);
seedTiles(port?.tiles);
if(port?.mode==='deck') openWorkshop(port,library);
else if(port) {
  // Use the campaign's actual rig and skiff asset in the hosted view.
  const {passageHull}=await import(new URL('../src/render/passageHull.js',document.baseURI));
  duel(port,campaignScene(port.read(),passageHull));
} else duel(null,sceneOptions);

function duel(port,scene) {
  const trial=port?.mode==='trial';
  const contact=port?.resume();
  const cardOrders=contact?.state.cardOrders===true;
  build(cardOrders);
  const trace=rehearsal(get,redraw);
  if(port) get('sound').hidden=true;
  const audio=port?hostSound(port,sounds):soundSwitch(get('sound'),sounds);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const sea=get('sea');
  let canvas=get('water'),view;
  let setup=location.hash==='#chain'?chainTrial():{},mode='';
  let state=contact?.state??start(setup),order=initial(),rig=contact?.rig??fittings(),focus=0;
  let p,movie=null,instant=null;
  let previewPlan=null,previewTimer,hovering=null;
  const history=contact?.history??[];
  let stop=port?null:loadVoyage(),log=port?null:loadLog();
  let last=performance.now(),clock=0,frame=0,notice=0;
  // Set by whatever changes the picture. It's drawn at once and followed closely for a moment.
  let asked=true,lively=0;
  let waterline=false,follow=true;
  let lens={from:0,to:0,start:0};
  function depth(now) {
    const u=clamp((now-lens.start)/950,0,1);
    return lerp(lens.from,lens.to,reduced.matches?1:u*u*(3-2*u));
  }
  function loop() {
    if(!frame && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function redraw() {
    asked=true;
    loop();
  }
  function camera(to,manual=false) {
    if(view.flat) return;
    if(manual && movie) follow=to;
    const now=performance.now();
    waterline=to;
    lens={from:depth(now),to:Number(to),start:now};
    setCamera(to,false);
    redraw();
  }
  function overhead() {
    const backup=canvas.cloneNode();
    canvas.replaceWith(backup);
    canvas=backup;
    view=chart(canvas,scene);
    waterline=false;
    lens={from:0,to:0,start:0};
    setCamera(false,true);
    redraw();
  }
  const quality=port?.quality;
  const gl=canvas.getContext('webgl2',{antialias:quality?.antialias??true,alpha:false});
  if(gl) {
    view=ocean(canvas,gl,{...scene,quality});
    canvas.addEventListener('webglcontextlost',overhead,{once:true});
  } else overhead();

  function toast(message) {
    notice=clock+3.3;
    const a=get('announce');
    a.textContent=message;
    a.hidden=false;
  }
  const available=()=>!movie && !state.outcome && !get('dialog').open;
  function plan() {
    trace.stop();
    clearPeek();
    p=state.outcome?history.at(-1):plot(state,order,rig);
    p.focus=focus;
    get('movie').hidden=true;
    renderPlan(p,history,!!state.outcome,mode);
    campaign?.status(p,!!state.outcome);
    redraw();
  }

  function assign(next,index) {
    if(!available()) return;
    order=next;
    focus=index;
    get('announce').hidden=true;
    plan();
  }
  function tool(name) {
    if(!available()) return;
    if(name==='keep' && order.keep) {
      mode='';
      assign({...order,keep:null},focus);
      return;
    }
    mode=mode===name?'':name;
    plan();
  }
  function queue(item,dest) {
    if(!available()) return;
    const next=suggest(p,item,dest);
    if(!next) {
      toast('Four bells full. Return one order or drop the new card on it.');
      return;
    }
    const error=next.trial.events[next.index].error;
    if(error && dest===undefined) {
      toast(error);
      return;
    }
    mode='';
    assign(next.order,next.focus);
  }
  function face(card,drop,action=mode) {
    if(!available() || !inHand(state.deck,order).includes(card)) return;
    if(action==='keep') {
      mode='';
      assign({...order,keep:order.keep===card?null:card},focus);
    } else if(action==='trade') {
      const deck=trade(state.deck,order,card);
      if(!deck) {
        mode='';
        plan();
        toast(state.deck.traded?'Already traded this turn.':'Release the kept card to trade it.');
        return;
      }
      if(port && !trial && !port.run('trade',{card})) return toast('Trade unavailable. Resume through ship orders.');
      const shuffled=deck.cycles>state.deck.cycles;
      state={...state,deck};
      mode='';
      plan();
      toast((shuffled?'Reshuffled. ':'')+'Drew '+p.kit[kind(deck.hand.at(-1))].name+'. Trade refreshes next turn.');
    } else queue(pick(card),drop);
  }
  function ship(id,drop) {
    if(!available()) return;
    const from=played(order,id);
    if(from!==-1) {
      if(drop===undefined) recall(from);
      else assign(swap(order,from,drop),drop);
    } else if(mode) {
      toast('Ship cards return each turn. Choose a card from your hand.');
    } else queue(aboard(id),drop);
  }
  function clearPeek() {
    clearTimeout(previewTimer);
    lift(null);
    hovering=null;
    if(previewPlan) {
      previewPlan=null;
      compare(null,null,p);
      if(cardOrders) campaign.forecast(p);
      else showBadges(p);
      redraw();
    }
  }
  function peek(button,delay,drop) {
    clearPeek();
    if(!button || !available()) return;
    hovering=button;
    const show=()=>{
      if(!available() || !button.isConnected) return;
      trace.stop();
      const {card,ship}=button.dataset;
      if(card && !inHand(state.deck,order).includes(card)) return;
      if(drop===undefined) lift(button);
      if((mode && drop===undefined) || (ship && played(order,ship)!==-1)) return;
      const next=suggest(p,card?pick(card):aboard(ship),drop);
      if(!next) return;
      const {trial}=next;
      // Drag targets must stay under the pointer until a card is dropped.
      previewPlan=cardOrders || drop!==undefined?p:{...p,trial};
      const follow=cardOrders || trial.reason || trial.sunk?null:showBadges({...trial,focus:next.focus},true);
      compare(trial,follow,p);
      if(cardOrders && !trial.reason) campaign.forecast(trial);
      redraw();
    };
    if(delay) previewTimer=setTimeout(show,delay);
    else show();
  }
  function demo() {
    if(!available()) return;
    mode='';
    const next=example(state,rig,campaign?order:undefined);
    if(campaign) {plan();toast(campaign.hint(next,p));return;}
    const empty=next.slots.indexOf(null);
    assign(next,empty<0?2:empty);
    if(waterline) camera(false);
    if(state.sea==null && state.round===1 && !rig.drill && OPENING.every(k=>state.deck.hand.includes(k))) toast('Try Refit → Veteran gunners to free a sailor for Brace.');
    else if(next.keep) toast('Keeping '+p.kit[kind(next.keep)].name+' for a better angle next turn.');
    else if(!p.dealt) toast('Closing for a shot. Try Trade for a new card.');
    else toast('Try swapping two cards to see how the timing changes.');
  }

  function reset() {
    history.length=0;
    state=start(setup);
    mode='';
    order=initial();
    focus=0;
    closeMovie();
    camera(false);
    plan();
  }
  function saveStop() {
    if(!setup.voyage) return;
    stop={setup,rig};
    saveVoyage(stop);
  }
  function fresh() {
    setup={...setup,cards:ordinary(state.deck.cards),opening:[],level:state.level,seed:Math.floor(Math.random()*4294967296)};
    saveStop();
    reset();
  }
  function fleet(options={}) {
    if(movie) return;
    menus.fleet({setup,rig,stop,log,trial:!options.restart && !setup.voyage && setup.sea!=null,depart,...options});
  }
  function depart(choice,parts) {
    setup=choice;
    rig=parts;
    saveStop();
    reset();
    if(state.voyage && limitFor(state)>Object.values(rig).filter(Boolean).length)
      toast('Refit has an empty slot. Choose an upgrade before you sail.');
  }
  function tutorial() {
    if(setup.sea!=null) rig=fittings();
    setup={};
    reset();
  }
  function advance(card,bring=true) {
    if(state.outcome!=='won') return;
    if(state.voyage) {
      const award=victory(log,state,history);
      const earned=collectVictory(log,award,card);
      if(!earned) return;
      log=earned;
      const notice=saveLog(log)?'':'Browser storage is off. Your collection lasts until reload.';
      if(finalSea(state)) {
        const summary={award,card,log,notice,pass:p};
        stop=null;
        saveVoyage(null);
        tutorial();
        menus.homecoming(summary);
      } else {
        const kept=!bring && card?p.kit[card].name+' learned. Deck unchanged. ':'';
        depart(nextLeg(state,bring?card:null),rig);
        fleet({arriving:true,notice:kept+notice});
      }
      return;
    }
    const deck=card?recruit(state.deck.cards,card):{cards:state.deck.cards,opening:[]};
    setup={...deck,seed:state.deck.seed,level:state.level+1};
    reset();
    toast('Duel '+state.level+' · '+state.maxFoe+' enemy hull'+(card?' · '+p.kit[card].name+' drawn':''));
  }
  function rewind() {
    if(port || movie || !history.length) return;
    const back=history.pop();
    ({state,order,rig}=back);
    saveStop();
    focus=back.focus;
    mode='';
    get('announce').hidden=true;
    camera(false);
    plan();
  }
  function closeMovie() {
    movie=instant=null;
    get('announce').hidden=true;
    get('movie').hidden=true;
    get('reset').disabled=get('guide').disabled=false;
  }
  function finish() {
    if(!movie) return;
    const {replay,priorView}=movie;
    if(!replay) {
      history.push(p);
      state=p.next;
      if(!state.outcome) {order=initial();focus=0;}
    }
    closeMovie();
    const result=p;
    plan();
    if(!replay) port?.shown?.();
    if(!state.outcome) camera(priorView);
    if(!replay && !state.outcome) {
      const blocked=cardOrders?Math.min(result.blast,result.guard):0;
      toast('Dealt '+result.dealt+(blocked?' · Blocked '+blocked:'')+' · Took '+result.taken+(result.heal?' · Repaired '+result.heal:'')+
        (result.stopped?' · Enemy attack stopped':result.interrupted?' · Wind-up broken':'')+
        (result.growth || result.regrown?' · Foe healed '+(result.growth+result.regrown):'')+
        (result.thorns?' · Thorns −'+result.thorns:'')+
        (result.toll?' · Bell −'+result.toll:'')+
        (result.transition?' · Phase broken':'')+
        (result.drag?' · Deep −'+result.drag:'')+
        (result.damage?' · '+result.damage+(state.faults.includes(result.damage)?' damaged':' repaired'):'')+
        (result.next.saved && !result.state.saved?' · Heartwood used':'')+
        (state.deck.cycles>result.state.deck.cycles?' · Deck reshuffled':''));
    }
  }
  function play(replay=false) {
    if(movie) return;
    clearPeek();
    trace.stop();
    const pass=replay?history.at(-1):p;
    if(!pass || pass.reason || !replay && state.outcome) return;
    mode='';
    if(port && !trial && !replay) {
      const {slots,keep}=pass.order;
      if(!port.run('play',{slots:slots.map(item=>item?.card??item?.ship??null),keep})) {
        toast('These orders are no longer available. Resume through ship orders.');
        return;
      }
    }
    if(!replay) collect(pass);
    p=pass;
    movie={seq:sequence(p),replay,paused:false,priorView:waterline};
    instant=frameAt(p,movie.seq,0);
    get('announce').hidden=true;
    get('reset').disabled=get('guide').disabled=true;
    last=performance.now();
    movieState(p,movie.seq,instant,replay,false);
    if(reduced.matches && !replay) finish();
    else if(!waterline && follow) camera(true);
    redraw();
  }
  function pause() {
    if(!movie) return;
    movie.paused=!movie.paused;
    movieState(p,movie.seq,instant,movie.replay,movie.paused);
    redraw();
  }
  function draw(now) {
    frame=0;
    if(document.hidden) return;
    if(asked) lively=now+1000;
    const moving=movie?!movie.paused:trace.active || now<lively;
    if(!asked && now-last<frameGap(moving)) return loop();
    asked=false;
    const dt=clamp((now-last)/1000,0,.15);
    last=now;
    clock+=dt;
    if(clock>notice) get('announce').hidden=true;
    if(movie && !movie.paused) {
      const prev=instant.beat;
      instant=frameAt(p,movie.seq,prev.elapsed+dt);
      audio(p,prev,instant.beat);
      movieState(p,movie.seq,instant,movie.replay,false);
      if(instant.beat.done) finish();
    }
    const phase=movie?'sailing':state.outcome?'over':'plot';
    const deck=depth(now);
    const path=trace.advance(dt,reduced.matches);
    const t=instant?.beat.t??path?.t??(state.outcome?1:0);
    const shown=path?.p??previewPlan??p;
    view.draw({time:reduced.matches?0:clock,p:shown,phase,t,deck,beat:instant?.beat,exchange:instant?.exchange,reduced:reduced.matches});
    movePins(view,shown.trial??shown,phase!=='plot'||deck>.2);
    impacts(view,p,instant);
    if(path?.playing || !view.flat && !reduced.matches || movie && !movie.paused || !get('announce').hidden) loop();
  }

  const preview=given=>plot(state,order,given);
  const menus=sheets({example:demo,reset,fresh,advance,tutorial,fleet,preview,refit:next=>{
    rig=next;
    saveStop();
    plan();
    if(p.used===p.hands.length-1 && rig.drill && !order.slots[3]) toast('One crew free. Add a fourth order.');
  }});
  const campaign=port && atSea(port,menus,queue,recall,history,cardOrders);
  get('fleet').onclick=()=>campaign?campaign.pause(p,!!state.outcome):fleet();
  get('waterRule').onclick=()=>campaign?campaign.guide(p):fleet();
  get('dock').onclick=()=>campaign?campaign.gear(p):menus.refit(p);
  get('guide').onclick=()=>campaign?campaign.guide(p):menus.guide(p);
  get('reset').onclick=()=>campaign?campaign.pause(p,!!state.outcome):menus.reset(p);
  get('again').onclick=trial?()=>port.close(history):port?port.close:reset;
  get('high').onclick=()=>camera(false,true);
  get('low').onclick=()=>camera(true,true);
  get('back').onclick=get('endBack').onclick=rewind;
  get('commit').onclick=()=>play();
  get('replay').onclick=get('endReplay').onclick=()=>play(true);
  get('pause').onclick=pause;
  get('skip').onclick=finish;
  get('example').onclick=demo;
  get('clear').onclick=()=>assign({...order,slots:blank()},0);
  get('trace').onclick=()=>{
    if(cardOrders) return;
    if(trace.active) {trace.stop();return;}
    if(!available() || p.reason) return;
    if(mode) tool(mode);
    clearPeek();
    get('announce').hidden=true;
    trace.start(p);
  };
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#trace,#steps,#view')) trace.stop();
  },true);
  get('keep').onclick=()=>tool('keep');
  get('trade').onclick=()=>tool('trade');
  get('drawPile').onclick=()=>menus.piles(p,'draw');
  get('discardPile').onclick=()=>menus.piles(p,'discard');
  get('deckList').onclick=()=>menus.piles(p,'cards');
  get('claim').onclick=()=>{
    if(trial) return port.close(history);
    if(campaign) return campaign.prize(p);
    if(state.sea!=null && !state.voyage) fleet();
    else menus.prize(p,victory(log,state,history),log);
  };
  for(const root of [get('hand'),get('shipCards')]) {
    root.onclick=e=>{
      const el=e.target.closest('[data-command]');
      if(el?.dataset.ship) ship(el.dataset.ship);
      else if(el) face(el.dataset.card);
    };
    // Re-fanning the hand can move a new card under a stationary mouse.
    // Keep the committed totals until the player moves to inspect again.
    root[cardOrders?'onpointermove':'onpointerover']=e=>{
      const el=e.target.closest('[data-command]');
      if(el && !el.disabled && e.pointerType==='mouse' && !e.buttons && el!==hovering && !el.contains(e.relatedTarget)) peek(el,48);
    };
    root.onpointerout=e=>{
      const el=e.target.closest('[data-command]');
      if(el && !e.buttons && !el.contains(e.relatedTarget)) clearPeek();
    };
    root.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible')) peek(e.target,90);});
    root.addEventListener('focusout',clearPeek);
  }
  function recall(i) {
    mode='';
    assign(put(order,i,null),i);
  }
  get('bells').onclick=e=>{
    const del=e.target.closest('[data-remove]'),b=e.target.closest('[data-slot]');
    if(del) recall(+del.dataset.remove);
    else if(b) recall(+b.dataset.slot);
  };
  get('pins').onclick=e=>{
    const el=e.target.closest('[data-bell]');
    if(!el) return;
    assign(order,+el.dataset.bell);
  };
  gestures({
    peek,clearPeek,available,ship,face,recall,
    swap:(a,b)=>assign(swap(order,a,b),b),
  });
  document.addEventListener('keydown',e=>{
    if(get('dialog').open || e.altKey || e.metaKey || e.ctrlKey) return;
    if(e.key.toLowerCase()==='v') camera(!waterline,true);
    if(movie) {
      if(e.key==='Escape') finish();
      if(e.key===' ') {e.preventDefault();pause();}
      return;
    }
    if(e.key==='?') {e.preventDefault();trace.stop();get('guide').click();return;}
    if(e.key==='Escape' && trial && !mode) {e.preventDefault();port.close(history);return;}
    if(!available()) return;
    if(e.key==='Escape') {
      trace.stop();
      if(mode) tool(mode);
      else if(campaign) campaign.pause(p,false);
    }
    if(e.key.toLowerCase()==='p' && !e.repeat) get('trace').click();
    if(e.key.toLowerCase()==='b' && !e.repeat && campaign && !get('signals').hidden && !get('board').hidden) get('board').click();
    if(e.key.toLowerCase()==='k') tool('keep');
    if(e.key.toLowerCase()==='t' && !get('trade').disabled) tool('trade');
    const shipKey={q:'left',e:'right',h:'iron',r:'patch'}[e.key.toLowerCase()];
    if(shipKey && !e.repeat) get('shipCards').querySelector('[data-ship="'+shipKey+'"]')?.click();
    if(/^[1-5]$/.test(e.key) && !e.repeat) face(inHand(state.deck,order)[+e.key-1]);
    if(e.key==='Delete') recall(focus);
    if(['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const next=(focus+(e.key==='ArrowLeft'?3:1))%4;
      assign(e.shiftKey?swap(order,focus,next):order,next);
    }
  });
  document.addEventListener('visibilitychange',()=>{last=performance.now();redraw();});
  reduced.addEventListener('change',redraw);
  new ResizeObserver(redraw).observe(sea);
  plan();
  get('loading').hidden=true;
  if(port) {
    port.ready();
    campaign.greet(p);
    window.addEventListener('pagehide',()=>{
      cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost',overhead);
      view.dispose?.();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },{once:true});
  } else if(['#voyage','#trials','#cards','#gear'].includes(location.hash))
    fleet({trial:location.hash!=='#voyage',browse:location.hash==='#cards',outfit:location.hash==='#gear'});
}
