// Mockup 4 "Top Belt": the charged items as round slots in a slim run bar across the top;
// energy and Plays docked together by the draw pile. (A look, not a build: run by battle-shot.mjs --js.)
const stage = document.getElementById('battle-stage');
const top = stage.querySelector('.battle-top');
const pouch = document.getElementById('battle-pouch');
const CAPACITY = 3;

// The belt: a round slot per charged item (its picture in a ring, its uses as dots beneath), a dashed ring per empty place.
const belt = document.createElement('div');
belt.className = 'mk4-belt';
belt.setAttribute('aria-label', 'Belt');
const items = [...(pouch?.querySelectorAll('.battle-belt-card') ?? [])];
for (const it of items) {
  const slot = document.createElement('button');
  slot.type = 'button';
  slot.className = 'mk4-slot';
  slot.title = it.title;
  const ring = document.createElement('span');
  ring.className = 'mk4-ring';
  const card = it.querySelector('.battle-card');
  const rarity = [...(card?.classList ?? [])].find((c) => /--(common|uncommon|rare|epic|legendary)$/.test(c));
  if (rarity) ring.dataset.rarity = rarity.split('--')[1];
  const art = it.querySelector('.battle-card__art svg');
  if (art) ring.append(art.cloneNode(true));
  const cost = it.querySelector('.battle-card__cost');
  if (cost) { const c = document.createElement('b'); c.className = 'mk4-cost'; c.textContent = cost.textContent; slot.append(c); }
  slot.prepend(ring);
  const uses = it.querySelector('.battle-belt-card__uses');
  if (uses) slot.append(uses.cloneNode(true));
  belt.append(slot);
}
for (let i = items.length; i < CAPACITY; i++) {
  const slot = document.createElement('span');
  slot.className = 'mk4-slot mk4-slot--empty';
  slot.innerHTML = '<span class="mk4-ring mk4-ring--empty"></span><span class="mk4-dots"></span>';
  belt.append(slot);
}
top.querySelector('#battle-turn').after(belt);

// The turn's budget as one dock: energy over Plays, by the draw pile.
const cornerL = document.getElementById('battle-corner-left');
const dock = document.createElement('div');
dock.className = 'mk4-dock';
dock.append(document.getElementById('battle-energy'), document.getElementById('battle-plays'));
cornerL.prepend(dock);

// (Portrait: a mark the scene treats as cover, so the field rises under the bar instead of floating mid-screen.)
const lift = document.createElement('div');
lift.className = 'mk4-lift';
document.getElementById('battle-corner-right').append(lift);

const settle = () => window.dispatchEvent(new Event('resize'));
settle();
requestAnimationFrame(() => requestAnimationFrame(settle));
