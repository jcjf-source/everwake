/** A small copy of the card in each row (Mastery, and Craft for the pouch), with one full-size face shared by them all. */
import { createCardFace } from './cardFace.js';
import { cardFaceOf } from './eventText.js';

export function createMasteryPreview(sanctuary, scroller) {
  // Outside the scrolling station so the card can sit over the landscape.
  const pop = document.createElement('div');
  pop.className = 'pack-card-pop mastery-preview';
  pop.hidden = true;
  pop.setAttribute('aria-hidden', 'true');
  sanctuary.append(pop);

  // A tap or Enter holds the card open. The modal keeps a dismissal tap off the
  // purchases behind it, and gives focus back to the thumbnail when it closes.
  const viewer = document.createElement('dialog');
  viewer.className = 'mastery-viewer';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'hud-button';
  close.textContent = 'Close';
  viewer.append(close);
  sanctuary.after(viewer);
  viewer.addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => {
    pop.hidden = true;
    pop.setAttribute('aria-hidden', 'true');
    pop.replaceChildren();
    sanctuary.append(pop);
  });

  let active = null;
  function hide() {
    if (!active) return false;
    active.removeAttribute('data-previewing');
    active = null;
    pop.hidden = true;
    pop.replaceChildren();
    return true;
  }

  function place() {
    if (!active) return;
    const rect = active.getBoundingClientRect();
    const bounds = scroller.getBoundingClientRect();
    if (rect.bottom <= bounds.top || rect.top >= bounds.bottom) return hide();
    const gap = 16;
    const { offsetWidth: w, offsetHeight: h } = pop;
    const x = bounds.left - w - gap;
    const y = rect.top + (rect.height - h) / 2;
    pop.style.left = `${Math.round(x >= gap ? x : Math.min(rect.right + gap, innerWidth - w - gap))}px`;
    pop.style.top = `${Math.round(Math.max(gap, Math.min(y, innerHeight - h - gap)))}px`;
  }
  scroller.addEventListener('scroll', place);
  window.addEventListener('resize', place);

  function inspect(button) {
    hide();
    viewer.prepend(pop);
    viewer.setAttribute('aria-label', button.getAttribute('aria-label'));
    pop.removeAttribute('aria-hidden');
    pop.replaceChildren(button.querySelector('.battle-card').cloneNode(true));
    pop.hidden = false;
    button.focus({ preventScroll: true });
    viewer.showModal();
  }

  function thumbnail({ id, honed, kind, charges }) {
    const face = cardFaceOf(id, { honed, kind, charges });
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mastery-thumb';
    button.dataset.cardPreview = id;
    button.setAttribute('aria-label', `View ${face.title} card`);
    button.setAttribute('aria-haspopup', 'dialog');
    const card = createCardFace(face);
    button.append(card);
    button.insertAdjacentHTML('beforeend', `<span class="mastery-thumb__label">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>
      </svg>View</span>`);

    function show() {
      // Focus returns before the viewer's close event.
      if (active === button || viewer.contains(pop)) return;
      hide();
      active = button;
      button.setAttribute('data-previewing', '');
      pop.replaceChildren(card.cloneNode(true));
      pop.hidden = false;
      place();
    }
    button.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(); });
    button.addEventListener('pointerleave', () => { if (active === button) hide(); });
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) show(); });
    button.addEventListener('blur', () => { if (active === button) hide(); });
    return button;
  }
  return { thumbnail, inspect, hide };
}
