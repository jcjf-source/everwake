// Mockup #2 "Wanderer's Satchel": charged cards as round tokens on a strap under the player;
// energy + Plays docked over the draw pile; Flee moved up beside the title; a bottom rail on a phone held upright.
const $ = (s, r = document) => r.querySelector(s);
const stage = $('#battle-stage');
const portrait = matchMedia('(max-width: 859px) and (min-height: 501px)').matches;

// The turn's budget: the cards played over the energy, one block, docked on the draw pile.
const cornerL = $('#battle-corner-left');
const budget = document.createElement('div');
budget.className = 'sv-budget';
budget.append($('#battle-plays'), $('#battle-energy'));
cornerL.prepend(budget);
// Room kept over the left corner for the satchel (it counts as standing over the field, so the plates clear it).
const reserve = document.createElement('div');
reserve.className = 'sv-reserve';
cornerL.append(reserve);

// Flee: small and dim, up by the title (wrapped so the buttons' own look still applies).
const flee = $('#battle-basics [data-kind="flee"]');
if (flee) {
  const box = document.createElement('div');
  box.className = 'battle-basics sv-flee';
  box.append(flee);
  $('.battle-top').append(box);
}

// A phone held upright: one rail along the bottom, draw | energy+Plays | discard | Keep | End turn.
if (portrait) {
  const rail = document.createElement('div');
  rail.className = 'sv-rail';
  rail.append($('.battle-pilebox--draw'), budget, $('.battle-pilebox--discard'), $('#battle-basics'));
  $('.battle-controls').append(rail);
}

// The satchel: each charged card as a round token on a short strap, under the player's plate.
const pouch = $('#battle-pouch');
const sat = document.createElement('div');
sat.id = 'sv-satchel';
sat.className = 'sv-satchel';
for (const b of pouch.querySelectorAll('.battle-belt-card')) {
  const card = b.querySelector('.battle-card');
  const kind = (card.className.match(/battle-card--(attack|skill|guard|power|spell)/) || [])[1] || 'attack';
  const t = document.createElement('button');
  t.type = 'button';
  t.className = `sv-token sv-token--${kind}`;
  t.title = b.title;
  t.setAttribute('aria-label', b.getAttribute('aria-label') || '');
  const pic = document.createElement('span');
  pic.className = 'sv-token__pic';
  const art = card.querySelector('.battle-card__art svg, .battle-card__art img');
  if (art) pic.append(art.cloneNode(true));
  const cost = document.createElement('i');
  cost.className = 'sv-token__cost';
  cost.textContent = card.querySelector('.battle-card__cost')?.textContent ?? '';
  const uses = document.createElement('b');
  uses.className = 'sv-token__uses';
  const lit = b.querySelectorAll('.battle-belt-card__pip.is-lit').length || b.querySelectorAll('.battle-belt-card__pip').length;
  uses.textContent = String(lit);
  t.append(pic, cost, uses);
  sat.append(t);
}
stage.append(sat);

function place() {
  const you = $('#battle-you').getBoundingClientRect();
  const st = stage.getBoundingClientRect();
  const w = sat.offsetWidth;
  // Under the health bar and statuses, centred on the player; kept on screen.
  const start = getComputedStyle(sat).getPropertyValue('--sat-align').trim() === 'start';
  let x = start ? you.left - st.left - 4 : you.left + you.width / 2 - st.left - w / 2;
  x = Math.max(8, Math.min(st.width - w - 8, x));
  sat.style.left = `${x}px`;
  sat.style.top = `${you.bottom - st.top + (portrait ? 8 : 6)}px`;
}

window.dispatchEvent(new Event('resize'));
setTimeout(place, 120);
setTimeout(place, 320);
