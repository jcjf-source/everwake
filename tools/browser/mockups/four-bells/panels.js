import { REFITS, fittings, CARDS, hand } from './cards.js';
import { art } from './art.js';
import { get } from './hud.js';

export function sheets(actions) {
  const modal=get('dialog'),page=get('page'),feet=get('feet');
  const close=()=>modal.close();
  get('close').onclick=close;
  function open(title,content,footer) {
    get('title').textContent=title;
    page.innerHTML=content;
    feet.innerHTML=footer;
    page.scrollTop=0;
    modal.showModal();
  }
  function guide(p) {
    open('How to play',`
      <p>Sink the Red Corsair. Both ships sail together once you give the order. Take as long as you need to plan.</p>
      <h3>One card, two uses</h3>
      <p>Choose a bell, then tap the first half of a card for a job or the second half to manoeuvre. It goes to the selected bell. Only one half can be played. Drag orders to swap bells, or press the same card again to return it.</p>
      <p>Hover a card or hold it under your finger to preview a choice. A dashed turquoise course shows where that manoeuvre would take you. Drag away from the bells to cancel.</p>
      <p>The number beside ${art('sailor')} is the crew cost. A, B, C and D can each work once per turn. Empty bells coast for free. After each pass you keep the two weapon cards and draw three new cards.</p>
      <h3>Steer the gold course</h3>
      <p>Drag the wheel on the water or set your rudder. A manoeuvre bends the course during its bell. Sail changes last to the end of the pass. The red dashes show the enemy’s committed route. Both ships keep their final headings.</p>
      <p>The stripes take a salvo <b>after bell IV</b>. Outside the stripes but within 270 m, a bow gun still deals 3. Guard blocks damage. A direct hit that gets through disables the named station.</p>
      <h3>Fire and repair</h3>
      <p>The broadside fires to either side within 322 m. The harpoon fires ahead. A stern hit adds 5 damage. Inside 142 m either weapon adds 2 more. Select a bell to check that instant. Misses still affect Wake.</p>
      <p>At 100 Wake a breach costs 9 hull and resets Wake to 28. Firing quietly helps. Flooded guns or a snared bow cannot fire. A jammed helm limits your rudder to 15° and blocks manoeuvres. Tap a broken station to queue a one-crew emergency repair.</p>
      <h3>Shortcuts</h3>
      <p>1–5 choose the top action. Shift + 1–5 choose the manoeuvre. Left and right select bells. Delete clears a bell. V changes the camera. Space pauses playback. Esc skips it.</p>
      <h3>Next hand</h3><p>${hand(p.state.round+1).map(id=>CARDS[id].name).join(' · ')}</p>`,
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
  function reset() {
    open('Restart the duel?', '<p>Return to the first pass and its original hand. Your current refits will stay fitted.</p>',
      '<button id="cancel">Keep playing</button><button id="restart" class="primary">Restart</button>');
    get('cancel').onclick=close;
    get('restart').onclick=()=>{close();actions.reset();};
  }
  return {guide,refit,reset};
}
