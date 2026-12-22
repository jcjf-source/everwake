import { REFITS, fittings } from './cards.js';
import { SPOILS, inHand } from './deck.js';
import { face } from './hand.js';
import { art } from './art.js';
import { get } from './hud.js';

export function sheets(actions) {
  const modal=get('dialog'),page=get('page'),feet=get('feet');
  const close=()=>modal.close();
  get('close').onclick=close;
  function open(title,content,footer) {
    modal.classList.remove('gallery');
    get('title').textContent=title;
    page.innerHTML=content;
    feet.innerHTML=footer;
    page.scrollTop=0;
    modal.showModal();
  }
  function guide(p) {
    open('How to play',`
      <p>Sink the Red Corsair. <b>The ship sails itself.</b> You choose the cards and when to play them. It sails forward through every empty bell and keeps its heading into the next turn.</p>
      <h3>Try these opening hands</h3>
      <p><b>Pump out → Hook left → Broadside</b> repairs the guns, turns to show your side and adds 3 to the hit. This shot is loud.</p>
      <p><b>Tack left → Double charge → Harpoon → Brace</b> swings the bow around for a quiet shot, then blocks the counterattack. Your guns stay flooded.</p>
      <h3>Read the water</h3>
      <p>The gold line runs from I to IV. The red dashes show the enemy's route. Hover or hold a card to see the new route. Weapons that can hit light up with a bell and damage. The earlier you turn, the more of the route bends. Both ships keep their headings and the high camera lines up with your bow each turn.</p>
      <p>The enemy fires at the stripes <b>after IV</b>. You can cross them safely on the way. Outside the stripes their bow gun still deals 6 within 270 m. Check the finish marker. Guard blocks damage. A salvo that breaks through disables the targeted station.</p>
      <p><b>Preview</b> shows both ships for free. Select I, II, III or IV to pause there. Only <b>Sail four bells</b> commits the turn.</p>
      <h3>Play your cards</h3>
      <p>You have four crew. The gold number on each card is its cost. Your five drawn cards change each turn. Your <b>ship cards</b> return every turn and can each be played once. Tack left and Tack right swing the bow a quarter turn. A Hook turns less and boosts your next hit this turn.</p>
      <p>Tap to play on the next open bell. Weapons look for the first open bell where they can hit. Drag any card to a bell to choose exact timing. Tap a played card to take it back or drag between bells to swap.</p>
      <h3>Build your deck</h3>
      <p>Once a turn, drag a card to the discard pile to draw a replacement. Drag one to <b>Keep</b> to carry it over. You can also tap <b>Trade</b> or <b>Keep</b> and then tap a card. The rest of the hand is discarded after sailing. Draw back to five, shuffling the discard pile only when the draw pile runs out.</p>
      <p>Choose <b>Take a card</b> after winning. A prize joins your deck and appears in your next hand. Each new opponent has 6 more hull. The reset menu also offers a fresh shuffle.</p>
      <h3>Fire and repair</h3>
      <p>The broadside fires to either side within 322 m. The harpoon fires ahead. A stern hit adds 5 damage. Inside 142 m either weapon adds 2 more. Select a bell to check that instant. Misses still affect Wake.</p>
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
    open('Refit the brig',`
      <p>Try the same pass with a different ship. These changes are free for this duel. Your cards and positions stay in place.</p>
      <div class="options"><button id="basic">Starting ship</button><button id="trained">All refits</button></div>
      <div id="fittings">${REFITS.map(r=>`<label class="part">${art(r.icon)}<span><b>${r.name}</b>${r.effect}</span><input type="checkbox" value="${r.id}"></label>`).join('')}</div>
      <div id="compare"></div>`,
      '<button id="cancel">Cancel</button><button id="apply" class="primary">Fit ship</button>');
    function update() {
      const inputs=page.querySelectorAll('input');
      for(const input of inputs) input.checked=trial[input.value];
      const count=Object.values(trial).filter(Boolean).length;
      get('basic').setAttribute('aria-pressed',String(!count));
      get('trained').setAttribute('aria-pressed',String(count===inputs.length));
      const result=actions.preview(trial);
      const before=p.used>4?'Over crew':p.used+'/4';
      get('compare').innerHTML=`<div>Current pass</div><b>${before} → ${result.used}/4 crew</b><b>${p.dealt} → ${result.dealt} damage</b>`;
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
        cards:'Duel '+p.state.level+' · Your full deck. Ship cards return separately each turn.',
        hand:'Unplayed cards. Keep one for next turn or trade one for a fresh draw.',
        draw:'These cards remain in the draw pile. Their order is hidden.',
        discard:'These cards return when the draw pile runs out. Latest discard first.',
      }[key];
      if(key==='discard') items.reverse();
      get('catalogue').innerHTML=items.length?items.map(k=>face(k,p.kit)).join(''):'<p>This pile is empty.</p>';
    }
    for(const b of page.querySelectorAll('[data-pile]')) b.onclick=()=>show(b.dataset.pile);
    get('done').onclick=close;
    show(tab);
  }
  function prize(p) {
    open('Choose a prize',`<p>Take one card into your deck. It will be in your next hand. Your next opponent has ${p.state.maxFoe+6} hull.</p>
      <div class="prizes">${SPOILS.map(id=>`<button data-prize="${id}">${face(id,p.kit)}<strong>Take ${p.kit[id].name}</strong></button>`).join('')}</div>`,
      '<button id="decline">Skip and sail on</button>');
    modal.classList.add('gallery');
    for(const b of page.querySelectorAll('[data-prize]')) b.onclick=()=>{close();actions.advance(b.dataset.prize);};
    get('decline').onclick=()=>{close();actions.advance(null);};
  }
  function reset() {
    open('Deal again?', '<p>Retry this fight with the same draw or shuffle the deck for a fresh opening. A new run returns to the original twelve cards and clears your prizes. Your ship refits stay fitted.</p>',
      '<button id="restart">New run</button><button id="retry">Retry</button><button id="fresh" class="primary">Shuffle</button>');
    get('restart').onclick=()=>{close();actions.tutorial();};
    get('retry').onclick=()=>{close();actions.reset();};
    get('fresh').onclick=()=>{close();actions.fresh();};
  }
  return {guide,refit,reset,piles,prize};
}
