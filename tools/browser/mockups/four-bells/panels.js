import { CORE, ordinary } from '../../../../src/bells/loadouts.js';
import { sourceFor } from '../../../../src/bells/equipment.js';
import { ALL } from '../../../../src/bells/catalogue.js';
import { DEEDS, known } from '../../../../src/bells/rewards.js';
import { RARITY } from '../../../../src/bells/patterns.js';
import { HULLS } from '../../../../src/data/hulls.js';
import { SEAS } from '../../../../src/data/archipelago.js';
import { SEA_RULES } from '../../../../src/data/seaRules.js';
import { HULL_TRAITS, RIVALS, finalSea, limitFor, crossingAdvice } from '../../../../src/bells/crossing.js';
import { shipyard } from './shipyard.js';
import { REFITS, fittings } from '../../../../src/bells/cards.js';
import { SPOILS, inHand, kind } from '../../../../src/bells/deck.js';
import { face } from './hand.js';
import { art } from './art.js';
import { get } from './hud.js';

export function sheets(actions) {
  const modal=get('dialog'),page=get('page'),feet=get('feet');
  const close=()=>modal.close();
  get('close').onclick=close;
  function open(title,content,footer) {
    modal.classList.remove('gallery','yard');
    get('title').textContent=title;
    page.innerHTML=content;
    feet.innerHTML=footer;
    page.scrollTop=0;
    modal.showModal();
  }
  function guide(p) {
    const {sea,hullId,approach}=p.state;
    const fleet=sea!=null;
    open('How to play',`
      <p>Sink ${RIVALS[sea]?.name??'the Red Corsair'}. <b>The ship sails itself.</b> You choose the cards and when to play them. It sails forward through every empty bell and keeps its heading into the next turn.</p>
      ${fleet?`<h3>${HULLS[hullId].name} · ${SEAS[sea].name}</h3>
      <p>${HULL_TRAITS[hullId]} <b>${SEA_RULES[sea].name}.</b> ${crossingAdvice(sea,approach)}</p>`:
      `<p>Choose <b>Fleet</b> for a six-sea voyage. Start with a Skiff or Cutter, earn refits and unlock new ships. Select <b>Sea trials</b> to sail any ship against any rival.</p>`}
      <h3>Two possible hands</h3>
      <p><b>Pump out → Hook left → Broadside</b> repairs the guns, turns to show your side and adds 3 to the hit. This shot is loud.</p>
      <p><b>Tack left → Double charge → Harpoon → Brace</b> swings the bow around for a quiet shot, then blocks the counterattack. Your guns stay flooded.</p>
      <h3>Read the water</h3>
      <p>The gold line runs from I to IV. The red dashes show the enemy's route. Hover or hold a card to see the new route. Weapons that can hit light up with a bell and damage. The earlier you turn, the more of the route bends. Both ships keep their headings and the high camera lines up with your bow each turn.</p>
      <p>The enemy fires at the stripes <b>after IV</b>. You can cross them safely on the way. Outside the stripes their bow gun still deals ${p.state.bow??6} within ${p.state.reach??270} m. Check the finish marker. Guard blocks damage. A salvo that breaks through disables the targeted station.</p>
      <p><b>Preview</b> shows both ships for free. Select I, II, III or IV to pause there. Only <b>Sail four bells</b> commits the turn.</p>
      <h3>Play your cards</h3>
      <p>You have ${p.hands.length} crew this turn. The gold number on each card is its cost. Your five drawn cards change each turn. Your <b>ship cards</b> return every turn and can each be played once. Tack left and Tack right swing the bow a quarter turn. A Hook turns less and boosts your next hit this turn.</p>
      <p>Tap to play on the next open bell. Weapons look for the first open bell where they can hit. Drag any card to a bell to choose exact timing. Tap a played card to take it back or drag between bells to swap.</p>
      <h3>Chain your orders</h3>
      <p>Read the bells from left to right. A crew assist saves 1 crew on the next order that costs crew. Free cards leave the assist in place. A silent shot adds no Wake. Most bonuses last for this turn. Cards that mention next turn let you carry guard, damage or assistance across.</p>
      <h3>Build your deck</h3>
      <p>Open <b>Fleet → Build deck</b>. The hull gives you two fixed cards. Choose one weapon and one fitting for two more cards each. Swapping equipment exchanges the pair. Refits improve your existing cards.</p>
      <p>Use <b>Orders</b> to fill your six remaining slots. You can take two copies of a design. Return to <b>Ship &amp; gear</b> to compare your opening hand with the ship or your own orders first.</p>
      <p>Add a signature and a legend if you want them. The signature starts in hand. A legend can be played once per duel. In Sea trials both start in hand.</p>
      <p>Each voyage victory offers three local designs. <b>Bring aboard</b> adds your pick to the next hand. <b>Learn only</b> keeps the deck the same size. Both teach the design for future voyages. Your first and third wins aboard the same ship teach its other signatures. Complete a sea’s challenge and win to learn its legend. Check <b>To learn</b> in the catalogue for the exact goals.</p>
      <p>Once a turn, drag a card to the discard pile to draw a replacement. Drag one to <b>Keep</b> to carry it over. You can also tap <b>Trade</b> or <b>Keep</b> and then tap a card. The rest of the hand is discarded after sailing. Draw back to five, shuffling the discard pile only when the draw pile runs out.</p>
      <p>${p.state.voyage?'Tier II opens after two victories and Tier III after four. Use Refit to equip your earned upgrades.':fleet?'Trials are single duels. Start a voyage to earn prizes.':'Each new corsair has 6 more hull.'} The reset menu also offers a fresh shuffle.</p>
      <h3>Fire and repair</h3>
      <p>Broadside fires to either side within 322 m. Harpoon fires ahead. Other weapons have their own angles and ranges. A stern hit adds 5 damage. Inside 142 m shots add 2 more. Select a bell to check that instant. Misses still affect Wake.</p>
      <p>At 100 Wake a breach costs 9 hull and resets Wake to 28. Firing quietly helps. Flooded guns or a snared bow cannot fire. A jammed helm blocks manoeuvres. Play <b>Patch</b> or a repair card first. Repairs fix the helm, guns and bow in that order.</p>
      <h3>Shortcuts</h3>
      <p>1–5 play cards from left to right. Q and E play Tack left and Tack right. H plays Harpoon and R plays Patch. K keeps a card and T trades. Left and right select bells. Hold Shift with an arrow to swap orders. P previews the route. V changes camera. Space pauses and Esc skips playback.</p>`,
      '<button id="demo">Load example</button><button id="got" class="primary">Back to the sea</button>');
    get('demo').onclick=()=>{close();actions.example();};
    get('demo').hidden=!!p.next.outcome && get('game').dataset.phase==='over';
    get('got').onclick=close;
  }
  function refit(p) {
    const trial={...p.rig};
    const limit=limitFor(p.state);
    const {guns,iron}=p.kit;
    const basic=guns.power-(trial.drill?3:0);
    const bolt=iron.power-(trial.winch?3:0);
    const effects={
      drill:`Broadside costs 1 crew and deals ${basic+3} damage instead of ${basic}.`,
      winch:`Harpoon deals ${bolt+3} instead of ${bolt}. Reach increases from 252 to 302 m.`,
    };
    open('Refit '+(HULLS[p.state.hullId]?.name??'the brig'),`
      <p>${p.state.voyage?limit?'Choose your refits. Deselect one to free a slot.':'Win the first duel to earn a refit slot.':'Try different refits on the same pass for free.'} Your cards and positions stay in place.</p>
      <div class="options"><button id="basic">Clear refits</button><button id="trained">All refits</button><strong id="capacity"></strong></div>
      <div id="fittings">${REFITS.map(r=>`<label class="part">${art(r.icon)}<span><b>${r.name}</b>${effects[r.id]??r.effect}</span><input type="checkbox" value="${r.id}"></label>`).join('')}</div>
      <div id="compare"></div>`,
      '<button id="cancel">Cancel</button><button id="apply" class="primary">Fit ship</button>');
    function update() {
      const inputs=page.querySelectorAll('input');
      for(const input of inputs) input.checked=trial[input.value];
      const count=Object.values(trial).filter(Boolean).length;
      for(const input of inputs) input.disabled=count>=limit && !input.checked;
      get('trained').hidden=limit<inputs.length;
      get('capacity').textContent=count+'/'+limit+' fitted';
      get('basic').setAttribute('aria-pressed',String(!count));
      get('trained').setAttribute('aria-pressed',String(count===inputs.length));
      const result=actions.preview(trial);
      const max=p.hands.length;
      const before=p.used>max?'Over crew':p.used+'/'+max;
      get('compare').innerHTML=`<div>Current pass</div><b>${before} → ${result.used}/${max} crew</b><b>${p.dealt} → ${result.dealt} damage</b>`;
    }
    get('basic').onclick=()=>{Object.assign(trial,fittings());update();};
    get('trained').onclick=()=>{Object.assign(trial,fittings(true));update();};
    for(const el of page.querySelectorAll('input')) el.onchange=()=>{trial[el.value]=el.checked;update();};
    get('cancel').onclick=close;
    get('apply').onclick=()=>{close();actions.refit(trial);};
    update();
  }
  function piles(p,tab) {
    const {deck}=p.state;
    const spent=deck.burnt??[];
    const prizes=new Set(ordinary(deck.cards).slice(CORE));
    const piles={cards:deck.cards,hand:inHand(deck,p.order),draw:deck.draw,discard:deck.discard};
    const labels={cards:'Deck',hand:'Hand',draw:'Draw',discard:'Discard'};
    open('Ship’s deck',`<div class="pile-tabs">${Object.keys(labels).map(k=>
      '<button data-pile="'+k+'">'+labels[k]+' '+piles[k].length+'</button>').join('')}</div>
      <p id="note"></p><div class="gallery-cards" id="catalogue"></div>`,
      '<button id="done" class="primary">Back to the sea</button>');
    modal.classList.add('gallery');
    function show(key) {
      for(const b of page.querySelectorAll('[data-pile]')) b.setAttribute('aria-pressed',String(b.dataset.pile===key));
      const items=piles[key].slice();
      if(key==='draw') items.sort();
      get('note').textContent={
        cards:(p.state.sea==null?'Duel '+p.state.level:SEAS[p.state.sea].name)+' · '+(spent.length?
          'Spent legends return next duel.':'Your full deck. Ship cards return separately each turn.'),
        hand:'Unplayed cards. Keep one for next turn or trade one for a fresh draw.',
        draw:'These cards remain in the draw pile. Their order is hidden.',
        discard:'These cards return when the draw pile runs out. Latest discard first.',
      }[key];
      if(key==='discard') items.reverse();
      get('catalogue').innerHTML=items.length?items.map(k=>{
        const card=p.kit[kind(k)],source=sourceFor(card);
        const html=face(k,p.kit,spent.includes(k));
        if(p.state.sea==null) return html;
        const label=source?.name??(card.rarity==='signature'?'Signature':card.rarity==='legendary'?'Legendary':prizes.has(k)?'Prize':'Order');
        return `<div class="dealtCard from-${card.rarity}">${html}<small>${label}</small></div>`;
      }).join(''):'<p>This pile is empty.</p>';
    }
    for(const b of page.querySelectorAll('[data-pile]')) b.onclick=()=>show(b.dataset.pile);
    get('done').onclick=close;
    show(tab);
  }
  function prize(p,award,log) {
    const last=finalSea(p.state),sea=p.state.sea;
    const choices=award?.options??SPOILS;
    const choose=award && !last;
    const prompt=last?'Pick one design for future voyages.':
      'Pick one card for your deck and your next opening hand.';
    const next=award?last?'':SEAS[sea+1].name+' · '+RIVALS[sea+1].hp+' enemy hull.':
      'Your next opponent has '+(p.state.maxFoe+6)+' hull.';
    const gifts=award?.gifts.map(id=>p.kit[id].name).join(' · ');
    open(last?'The Admiral’s spoils':'Choose a prize',`
      ${choose?'<div class="prizeMode" role="group" aria-label="How to take a prize"><button id="bringPrize" aria-pressed="true">Bring aboard</button><button id="learnPrize" aria-pressed="false">Learn only</button></div>':''}
      <p><span id="prizePrompt">${prompt}</span> ${next}</p>
      ${gifts?`<p class="gifts">Also earned · ${gifts}</p>`:''}
      <div class="prizes">${choices.map(id=>`<button data-prize="${id}">
        ${face(id,p.kit)}
        <strong><span>${last?'Learn':'Take'}</span> ${p.kit[id].name}${award?`<small>${RARITY[p.kit[id].rarity]} · ${known(log,id)?'Known':'New'}</small>`:''}</strong>
        </button>`).join('')}</div>
      ${award?'<p class="rewardHint">Learn your pick for future voyages. You keep earned signatures and legends even if you skip.</p>':''}`,
      '<button id="decline">'+(last?'Skip and finish':'Skip and sail on')+'</button>');
    modal.classList.add('gallery');
    const prizes=page.querySelectorAll('[data-prize]');
    let bring=true;
    if(choose) {
      function setMode(take) {
        bring=take;
        get('bringPrize').setAttribute('aria-pressed',String(take));
        get('learnPrize').setAttribute('aria-pressed',String(!take));
        get('prizePrompt').textContent=take?prompt:'Learn one design and leave your current deck unchanged.';
        for(const b of prizes) b.querySelector('strong span').textContent=take?'Take':'Learn';
      }
      get('bringPrize').onclick=()=>setMode(true);
      get('learnPrize').onclick=()=>setMode(false);
    }
    for(const b of prizes) b.onclick=()=>{close();actions.advance(b.dataset.prize,bring);};
    get('decline').onclick=()=>{close();actions.advance(null);};
  }
  function homecoming({award,card,log,notice,pass}) {
    const names=[card,...award.gifts].filter(Boolean);
    const total=ALL.filter(c=>known(log,c.id)).length;
    open('Six seas cleared',`
      <p>${HULLS[award.hullId].name} returned with ${pass.next.hp} hull. The Admiral’s chain lies on the seabed.</p>
      <p class="gifts">${total} / ${ALL.length} learned · ${DEEDS.filter(d=>known(log,d.id)).length} / ${DEEDS.length} legends</p>
      ${names.length?'<div class="gallery-cards">'+names.map(id=>face(id,pass.kit)).join('')+'</div>':''}
      <p>${notice || 'Your collection stays with you. Try a different ship, change your approach or hunt for another legend.'}</p>`,
      '<button id="collection">Sea trials</button><button id="newVoyage" class="primary">New voyage</button>');
    get('collection').onclick=()=>{close();actions.fleet({trial:true});};
    get('newVoyage').onclick=()=>{close();actions.fleet({restart:true});};
  }
  function reset(p) {
    if(p.state.sea!=null) {
      open('Set sail again?',`<p>Retry the current duel with the same draw or shuffle for a new opening. ${p.state.voyage?'Your voyage deck and refits stay fitted. Starting a new voyage replaces this one when you set sail.':'Sea trials leave your voyage untouched.'}</p>`,
        '<button id="restart">New voyage</button><button id="retry">Retry</button><button id="fresh" class="primary">Shuffle</button><button id="lesson">Lesson</button>');
      get('restart').onclick=()=>{close();actions.fleet({restart:true});};
      get('lesson').onclick=()=>{close();actions.tutorial();};
      get('retry').onclick=()=>{close();actions.reset();};
      get('fresh').onclick=()=>{close();actions.fresh();};
      return;
    }
    open('Deal again?', '<p>Retry this fight with the same draw or shuffle the deck for a fresh opening. A new run returns to the original twelve cards and clears your prizes. Your ship refits stay fitted.</p>',
      '<button id="restart">New run</button><button id="retry">Retry</button><button id="fresh" class="primary">Shuffle</button>');
    get('restart').onclick=()=>{close();actions.tutorial();};
    get('retry').onclick=()=>{close();actions.reset();};
    get('fresh').onclick=()=>{close();actions.fresh();};
  }
  return {open,close,guide,refit,reset,piles,prize,homecoming,fleet:options=>shipyard(open,close,options)};
}
