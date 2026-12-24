import { HULLS } from '../../../../src/data/hulls.js';
import { SEAS } from '../../../../src/data/archipelago.js';
import { PARTS, chargeLimit } from '../../../../src/data/shipyard.js';
import { crossingAdvice, hullTraits } from '../../../../src/bells/crossing.js';
import { orderWork } from '../../../../src/bells/orderCards.js';
import { MOUNTS, MODS, QUALITY, fittedDeck, shipBook, sockets } from '../../../../src/bells/armoury.js';
import { equipment } from '../../../../src/bells/equipment.js';
import { POSTS, roleFor } from '../../../../src/bells/roles.js';
import { fittingText, techniqueText, upgradeText } from '../../../../src/bells/shipFit.js';
import { phaseOf, salvoAt, threshold } from '../../../../src/bells/rivals.js';
import { availableDeed, DEEDS, known } from '../../../../src/bells/rewards.js';
import { RARITY } from '../../../../src/bells/patterns.js';
import { firstPass } from '../../../../src/bells/firstPass.js';
import { BELLS, STATIONS } from '../../../../src/bells/cards.js';
import { lostTo } from '../../../../src/ui/lastWatch.js';
import { SURFACING, scarAt } from '../../../../src/systems/surfacing.js';
import { get } from './hud.js';
import { art } from './art.js';
import { face } from './hand.js';
import { battleSignals, tacticsGuide } from './signals.js';

function label(id,name,icon) {
  const b=get(id);
  b.setAttribute('aria-label',name);
  b.title=name;
  b.querySelector('span').innerHTML=art(icon);
  b.querySelector('span+span').textContent=name;
}

export function atSea(port,{open,close},queue,recall,history,cardOrders) {
  // A captain who has yet to win at sea is shown one thing at a time.
  const first=()=>{const s=port.read();return !!port.teach && !s.season && !s.kills && !s.bells.clears.some(Boolean);};
  const trial=port.mode==='trial';
  const signals=battleSignals({open,close},queue,recall);
  const ship=port.read(),log=shipBook(ship);
  const fitted=fittedDeck(ship);
  const role=roleFor(ship.hullId,fitted.role);
  const post=POSTS[fitted.post];
  const boarding=post?.reach?cardOrders?' Board before firing.':' Board from '+post.reach+' m farther away.':'';
  const posted=role?`<p><b>${role.name}</b> · One sailor at ${post.name} saves 1 crew on each of your ${cardOrders?orderWork(fitted.post):post.work}. Green costs include the discount.${boarding}</p>`:'';
  const mods=MODS.filter(m=>fitted.mods.includes(m.id));
  const tender=document.createElement('div');
  tender.id='tender';
  const usage=document.createElement('div');
  usage.id='usage';
  get('wake').after(tender,usage);
  const intent=document.createElement('div');
  intent.id='enemyMove';
  const trait=document.createElement('div');
  trait.id='foeRule';
  get('enemyOrder').after(intent,trait);
  document.body.classList.add('campaign');
  // The surfacing: how long it lasts and what it is worth, for as long as it lasts.
  const watch=document.createElement('div');
  watch.id='surfacing';
  watch.hidden=true;
  get('conditions').before(watch);
  label('fleet',trial?'Back to yard':'Pause',trial?'anchor':'pause');
  label('dock','Ship','anvil');
  label('example','Hint','stars');
  for(const id of ['reset','back','endBack']) get(id).hidden=true;
  get('again').textContent=trial?'Back to yard':'Return to harbour';
  if(trial) {
    document.querySelector('.identity small').textContent=role?.name??'Standard';
    document.querySelector('.identity h1').textContent='Sea trial';
    document.body.classList.add('practice');
  }
  function back() { get('done').onclick=close; }
  function surfacing(p,over) {
    const {hold,round,maxFoe}=p.state;
    watch.hidden=!hold || over;
    if(watch.hidden) return;
    const mark=scarAt(maxFoe),cut=SURFACING.scar+'% less hull in the last fight';
    const left=hold-round;
    watch.innerHTML=`<b>Turn ${round} of ${hold}</b> · ${left?'It dives after turn '+hold:'Then it dives'} · It can’t sink you
      <span>${p.state.foe<=mark?'Scarred · '+cut:'Break at '+mark+' to scar it · '+cut}</span>`;
    get('reader').textContent+=' '+watch.textContent.replace(/\s+/g,' ');
  }
  const surfacingRules=s=>`<p><b>You can’t win this fight or lose it.</b> The Leviathan dives after ${s.hold} turns. Your hull stops at 1, and the dock is still alongside for repairs.</p>
    <p><b>Leave a scar.</b> Bring it down to ${scarAt(s.maxFoe)} hull to break its first phase. It will then have ${SURFACING.scar}% less hull when you fight it at the red eye.</p>
    <p><b>Or break away.</b> Choose Pause, then Break away. You keep your cargo. It won’t come up again this tide.</p>`;
  const returnButton='<button id="done" class="primary">Back aboard</button>';
  let opening;
  function forecast(p,over=false) {
    const calls=[...new Set([...p.events.flatMap(e=>e.salvage??[]),...p.calls])];
    const name=id=>PARTS[id]?.name??mods.find(m=>m.id===id).name;
    const guards=cardOrders?p.calls.filter(id=>['mist','ink','mirror','pennant','ward','ballast'].includes(id)):[];
    if(opening?.state!==p.state) opening={state:p.state,guards};
    const saved=opening.guards.find(id=>!guards.includes(id));
    const first=calls[0];
    usage.hidden=!first && !saved || over || !!p.reason;
    if(guards.length) {
      const source=guards.length===1?name(guards[0]):'Fittings';
      usage.textContent=source+' +'+p.autoGuard+' guard';
    } else if(saved) usage.textContent=name(saved)+' saved';
    else if(first) {
      const left=PARTS[first]?' → '+(chargeLimit(ship,first)-(p.next.used[first]??0)):'';
      usage.textContent=name(first)+left+(calls.length>1?' · +'+(calls.length-1):'');
    }
    const gear=usage.hidden || !calls.length?'Ship and fittings':'Gear in this plan · '+calls.map(name).join(', ');
    get('dock').title=gear;
    get('dock').setAttribute('aria-label','Ship · '+gear);
    tender.hidden=!p.state.tender;
    if(p.state.tender) {
      tender.textContent='Tender '+p.state.tender.hp+' → '+p.next.tender.hp;
      tender.classList.toggle('danger',p.next.tender.hp<p.state.tender.hp);
    }
  }
  function status(p,over) {
    const rack=get('rack');
    rack.querySelector('.suggested')?.classList.remove('suggested');
    const guide=!over && !rack.dataset.mode && firstPass(ship,p);
    if(guide) {
      const hint=get('hint');
      hint.textContent=hint.title=guide.line;
      get('reader').textContent=guide.line+(cardOrders?' '+get('enemyOrder').textContent+'. Guard '+p.guard+'.':'')+' Deal '+p.dealt+', take '+p.taken+', Wake '+p.next.wake;
      const key=guide.card?'card':'ship';
      if(guide[key]) rack.querySelector('[data-'+key+'="'+guide[key]+'"]')?.classList.add('suggested');
    }
    get('again').hidden=!['lost','dived'].includes(p.next.outcome);
    if(over && p.next.outcome==='lost' && document.activeElement===document.body) get('again').focus();
    for(const id of ['keep','trade']) get(id).hidden=!trial && first() && p.state.round===1;
    get('dock').classList.remove('vacant');
    get('upgrades').hidden=!mods.length;
    get('upgrades').textContent=String(mods.length);
    const move=p.incoming.move,bar=get('enemyBar');
    const floor=threshold(p.state);
    // The attack after this one is already fixed, so a kept card is a plan.
    const next=cardOrders && !p.reason && !p.next.outcome?salvoAt(p.next,phaseOf(p.next)):null;
    intent.hidden=over || !(next || move && !cardOrders) && !floor;
    const course=next?'Next '+next.power+' → '+STATIONS[next.station]:cardOrders?'':move?.name??'';
    intent.textContent=[course,floor?'Break at '+floor:''].filter(Boolean).join(' · ');
    intent.classList.toggle('charged',!!p.next.primed && !!next);
    trait.hidden=over || !p.state.rival.trait || !cardOrders;
    trait.textContent=p.state.rival.trait?.line??'';
    bar.classList.toggle('phases',!!floor && !over);
    bar.style.setProperty('--break',100*floor/p.state.maxFoe+'%');
    if(move && !over) {
      const reader=get('reader');
      reader.textContent+=' Enemy move. '+move.name+'. '+move.advice;
    }
    forecast(p,over);
    if(trial && over) {
      get('claim').textContent='Back to yard';
      get('resultLine').textContent='Practice · '+get('resultLine').textContent;
    } else if(over && p.next.outcome==='lost') get('report').textContent=lostTo(port.read());
    signals(p,over);
    surfacing(p,over);
    if(over && p.next.outcome==='dived') {
      const scar=p.next.foe<=scarAt(p.next.maxFoe);
      get('again').textContent='Keep sailing';
      get('resultLine').textContent='Turn '+p.state.round+' · '+(scar?'Scarred':'No scar');
      get('result').textContent='The Leviathan dives';
      get('report').textContent=port.read().note.replace('The Leviathan dives. ','');
    }
  }
  // Said once, before the first card.
  function greet(p) {
    if(!p.state.hold || history.length || p.state.round>1 || p.state.deck.traded) return;
    open('The Leviathan surfaces',surfacingRules(p.state),'<button id="done" class="primary">To your stations</button>');
    back();
  }
  function pause(p,over) {
    if(trial) return port.close(history);
    const left=['lost','dived'].includes(p.next.outcome),{hold}=p.state;
    if(over && left) return port.close();
    open('Paused',`<p>${p.state.rival.name} · ${SEAS[p.state.sea].name}</p>
      <p>Committed turns, trades and unclaimed spoils are saved in this tab. You can return to the map and resume through ship orders. Unplayed plans will be cleared.</p>
      ${over?'':hold?`<h3>Break away</h3><p>The Leviathan won’t follow. You keep your cargo${p.state.foe<=scarAt(p.state.maxFoe)?' and the scar stays':', but it goes without a scar'}. It won’t come up again this tide.</p>`:`<h3>Withdraw</h3><p>Give up this fight and lose ${ship.cargo?ship.cargo+' cargo':'any cargo'}${ship.convoy?' and your convoy':''}. The pilots return your fleet to Lantern Isle.</p>`}`,
      (over?'':'<button id="withdraw">'+(hold?'Break away':'Withdraw')+'</button>')+'<button id="toMap">Pause on map</button>'+returnButton);
    back();
    get('toMap').onclick=port.close;
    if(!over) get('withdraw').onclick=()=>{
      const b=get('withdraw');
      b.textContent=hold?'Confirm: break away':'Confirm withdrawal';
      b.onclick=()=>{if(port.run('flee')) port.close();};
    };
  }
  function gear(p) {
    const parts=equipment(p.state);
    const calls=[...new Set(p.calls)].map(id=>{
      const before=chargeLimit(ship,id)-(p.state.used?.[id]??0);
      return PARTS[id].name+' · '+before+' → '+(before-p.calls.filter(call=>call===id).length);
    });
    const skills=Object.keys(p.state.fit.skills);
    open(HULLS[p.state.hullId].name,`<p>${hullTraits(p.state)}</p>${posted}
      ${parts.map(item=>`<p><b>${item.name}</b> · ${item.cards.map(c=>c.name+(p.kit[c.id].tuned?' · Tuned':'')).join(' + ')}</p>`).join('')}
      <h3>Treasures · ${mods.length}/${sockets(ship)}</h3>
      ${mods.map(m=>{
        const bells=p.events.filter(e=>e.salvage?.includes(m.id)).map(e=>BELLS[e.index]);
        return `<p><b>${m.name}</b> · ${upgradeText(ship,m)}${bells.length && !p.reason?' <b>Active · '+bells.join(', ')+'</b>':''}</p>`;
      }).join('')||'<p>Fit a treasure at a secure dock.</p>'}
      ${calls.length?`<h3>This plan will use</h3><p>${calls.join(' · ')}</p>`:''}
      <h3>Automatic fittings</h3>
      ${ship.slots.map(id=>{
        const cap=chargeLimit(ship,id);
        return `<p><b>${PARTS[id].name}${cap?' · '+(cap-(p.state.used?.[id]??0))+'/'+cap:''}</b> · ${fittingText(ship,id)}</p>`;
      }).join('')||'<p>None installed.</p>'}
      ${skills.length?'<h3>Station techniques</h3>'+skills.map(id=>'<p>'+techniqueText(ship,id)+'</p>').join(''):''}
      <p>Change your orders and gear at a secure dock under <b>Captain’s deck</b>.</p>`,returnButton);
    back();
  }
  function guide(p) {
    const s=p.state,r=s.rival;
    const move=p.incoming.move;
    const goals=trial?[]:DEEDS.filter(d=>d.sea===s.sea && availableDeed(d,s) && !known(log,d.id));
    const rules=cardOrders?
      `<p><b>Play up to four cards.</b> Your crew sail the ship. Your weapons always hit. Choose a card to queue it, tap a queued card to return it or drag to change the order.</p>
      <p>Hover or hold a card to see the new totals. <b>Resolve turn</b> plays your orders from left to right, then the enemy attacks. Empty bells cost nothing.</p>
      <h3>${r.name} · ${p.incoming.power} damage to ${STATIONS[p.incoming.station]}</h3>
      <p>${r.style} Guard blocks damage this turn. If any gets through, the named station breaks. Play Patch to repair a station before using it again.</p>
      <p>Play Rally before a weapon for a <b>boosted hit</b>. Boosted hits ignore armour. An “After guard” bonus needs a card that grants guard earlier in the same turn.</p>`:
      `<p><b>The ship sails itself.</b> Play up to four cards to shape its course. Empty bells sail straight ahead. Hover or hold a card to see its effect.</p>
      <h3>${r.name} · ${r.attack}</h3><p>${r.style} Your opponent is aiming at the stripes. Only your finish after IV matters.
      Outside the stripes, expect ${s.bow} damage within ${s.reach} m. Guard absorbs damage. If a striped attack gets through, the targeted station breaks.</p>
      ${move?`<p><b>${move.name}.</b> ${move.advice} The red course is set before you play any cards.</p>`:''}
      ${r.armour?`<p>Armour blocks up to ${r.armour} on the first hit each turn. A shot from behind bypasses it.</p>`:''}`;
    open('Four Bells',`${s.hold?surfacingRules(s):''}${rules}
      ${trial?'<p><b>Sea trial.</b> Return to the yard at any time. The voyage, your silver and your rewards stay untouched.</p>':''}
      ${tacticsGuide(p)}
      ${r.stages>1?`<p><b>Phase ${phaseOf(s)+1}/${r.stages}.</b> ${threshold(s)?'At '+threshold(s)+' hull the enemy breaks off. Both sides stop firing until the next hand.':'Sink this foe to win.'} Each phase adds 2 attack.</p>`:''}
      ${s.tender?`<p>Keep one crew free or gain 3 guard to protect your tender. Otherwise it loses ${s.tender.harm} hull each turn the foe can attack.</p>`:''}
      <h3>${SEAS[s.sea].name}</h3><p>${crossingAdvice(s.sea,s.approach,cardOrders)}</p>
      ${goals.map(d=>`<p><b>Learn ${p.kit[d.id].name}</b> · ${d.goal} Win the fight.</p>`).join('')}
      <h3>Crew and cards</h3>
      ${cardOrders?'':'<p>Follow the gold line. Tap a card to play it or drag it to a bell. Weapons prefer a bell where they can hit. Tap a played card to return it. Use Preview to check the course for free. Sail four bells commits the whole turn.</p>'}
      ${posted}<p>You have ${p.hands.length} free crew. Each card costs the number shown. An assist saves one crew on the next paid card. Ship cards return each turn. Your hand changes. Keep one card or trade one for a fresh draw. You can do both on different cards.</p>
      <h3>Repairs and Wake</h3>
      <p>Patch a disabled station before using it. Repairs fix the helm, guns and bow in that order. Powder adds Wake. At 100 you lose 9 hull and Wake drops to 28. After turn 12 the deep takes an extra 1 hull, then 2, then 3 and so on.</p>
      <p>${cardOrders?'Q guards. E boosts.':'Q and E turn. P previews the route.'} H fires a harpoon. R patches damage. 1–5 play cards. T trades, K keeps. V changes camera. Space pauses and Esc skips playback.</p>`,returnButton);
    back();
  }
  function prize(p) {
    const award=port.spoils();
    if(!award) return;
    const {gear,relic}=award;
    const mount=gear && MOUNTS.find(m=>m.id===gear.id);
    // The first prize is one question: which card. Learn only comes with the next.
    const plain=!log.clears.some(Boolean) && !!port.teach;
    const gifts=award.gifts.map(id=>p.kit[id].name);
    if(relic && !award.repeat) gifts.push(relic.name+' · '+relic.effect);
    open('Choose one prize',`
      ${gifts.length?`<p class="gifts">${plain?'Also learned: '+gifts.join(' and ')+'. Find '+(gifts.length>1?'them':'it')+' in Captain’s deck.':'Also earned · '+gifts.join(' · ')}</p>`:''}
      <div class="prizeMode" ${plain?'hidden':''} role="group" aria-label="How to take a card"><button id="bringPrize" aria-pressed="true">Bring aboard</button><button id="learnPrize" aria-pressed="false">Learn only</button></div>
      <p id="prizePrompt"></p>
      <div class="prizes">${award.options.map(id=>`<button data-prize="${id}">${face(id,p.kit)}
        <strong>${p.kit[id].name}<small>${RARITY[p.kit[id].rarity]} · ${known(log,id)?'Known':'New'}</small></strong></button>`).join('')}</div>
      <div class="salvage">${mount?`<button id="salvage">${art('anvil')}<span>Salvage ${QUALITY[gear.step]} ${mount.name}<small>${mount.cards.map(c=>c.name).join(' + ')} · ${gear.step?'Both cards improve':'Fit at a dock'}</small></span></button>`:''}
      <button id="silver">Take ${award.coins} silver</button></div>`,
      '<button id="done">Review battle</button>');
    get('dialog').classList.add('gallery');
    back();
    let mode;
    function choose(bring) {
      mode=bring?'bring':'learn';
      get('bringPrize').setAttribute('aria-pressed',String(bring));
      get('learnPrize').setAttribute('aria-pressed',String(!bring));
      get('prizePrompt').textContent=plain?'Choose a card. It will be in your next opening hand.':bring?'Learn a card and add a bonus copy to your next opening hand.':'Learn a card for the shipyard. Your current deck stays the same size.';
    }
    function take(mode,id) {
      if(port.run('claim',{mode,id})) port.close();
    }
    choose(true);
    get('bringPrize').onclick=()=>choose(true);
    get('learnPrize').onclick=()=>choose(false);
    for(const b of get('page').querySelectorAll('[data-prize]')) b.onclick=()=>take(mode,b.dataset.prize);
    if(gear) get('salvage').onclick=()=>take('gear',gear.id);
    get('silver').onclick=()=>take('silver');
  }
  function hint(order,p) {
    if(p.next.outcome==='won' && !p.reason) return 'Your orders will sink the enemy. '+(cardOrders?'Resolve the turn':'Sail four bells')+' to finish.';
    const i=order.slots.findIndex((item,n)=>item && !p.order.slots[n]);
    if(i===-1) {
      if(p.reason) return p.reason;
      if(p.next.outcome==='lost') return 'You will sink. Clear your orders and try a different combination.';
      if(cardOrders) return 'Deal '+p.dealt+' · Guard '+p.guard+' · Take '+p.taken+'. Resolve the turn when ready.';
      const miss=p.shots.find(e=>!e.shot.hits);
      if(miss) return miss.cmd.name+' will miss at '+BELLS[miss.index]+'. Try moving it, or take it back.';
      if(p.dealt) return 'This pass deals '+p.dealt+' and costs '+p.taken+' hull. Sail when ready.';
      return 'Sail forward to close the gap'+(p.state.deck.traded?'.':', or trade for a different card.');
    }
    const c=p.kit[order.slots[i].id];
    if(c.board) return 'Try Board → '+(cardOrders?'':BELLS[i]+' → ')+c.name+' · '+c.effect;
    return 'Try '+c.name+' at '+BELLS[i]+' · '+c.effect;
  }
  return {greet,status,forecast,guide,pause,gear,prize,hint};
}
