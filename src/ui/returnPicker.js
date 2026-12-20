/** Safe return. Picks stay local until the player confirms departure. */
import { cardFaceOf } from './eventText.js';
import { createCardFace } from './cardFace.js';

export function createReturnPicker(dialog, depart) {
  const cards = dialog.querySelector('.return-choice__cards');
  const status = dialog.querySelector('#return-status');
  const confirm = dialog.querySelector('[data-depart]');
  const selected = new Set();

  dialog.querySelector('[data-back]').addEventListener('click', () => dialog.close());
  confirm.addEventListener('click', () => {
    if (!dialog.open) return;
    dialog.close();
    depart([...selected]);
  });

  function update(limit) {
    const count = selected.size;
    const names = [...selected].map((id) => cardFaceOf(id).title);
    status.textContent = [`${count} of ${limit} selected`, ...names].join(' · ');
    confirm.textContent = count ? `Set out with ${count}` : 'Skip and set out';
    confirm.classList.toggle('hud-button--primary', count > 0);
    for (const button of cards.children) {
      const picked = selected.has(button.dataset.carry);
      button.setAttribute('aria-pressed', String(picked));
      button.disabled = !picked && count >= limit;
      button.querySelector('.return-choice__action').textContent = picked ? 'Selected' : 'Select';
    }
  }

  return function open({ choices, limit }, next) {
    selected.clear();
    if (!limit) return depart([]);
    dialog.querySelector('#return-title').textContent = limit === 1 ? 'Take a technique' : `Take up to ${limit} techniques`;
    dialog.querySelector('#return-note').textContent = `Bring unmastered cards on expedition ${next} for free.`;
    cards.replaceChildren(...choices.map((id) => {
      const face = cardFaceOf(id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'return-choice__pick';
      button.dataset.carry = id;
      button.setAttribute('aria-label', `${face.title}. ${face.cost} energy. ${face.about}`);
      const action = document.createElement('span');
      action.className = 'return-choice__action';
      button.append(createCardFace(face), action);
      button.addEventListener('click', () => {
        if (!selected.delete(id) && selected.size < limit) selected.add(id);
        update(limit);
      });
      return button;
    }));
    update(limit);
    if (!dialog.open) dialog.showModal();
    cards.scrollTop = 0;
  };
}
