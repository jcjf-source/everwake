/**
 * The hand bar (G04; design: docs/EXPEDITION_DECK.md §1, "always shown").
 *
 * DOM only: what it shows comes from ui/strideText.js, and every card it
 * plays is a `playCard` action through the turn pipeline (main.js).
 *  - the stride pool, with the effect in use ("Stride 7 · Climb: 4"), the
 *    deck and discard counts, and the Home estimate;
 *  - one button per card in hand (name, stride, effect). Weary shows but is
 *    marked unavailable (`aria-disabled`, still focusable, so it can be
 *    found with the keyboard and read);
 *  - the short-on-stride prompt after travel stops for stride: the
 *    suggested card, played with one tap, after which travel goes on.
 *
 * The bar has `pointer-events: auto`, so a tap on it never reaches the map
 * below (ui/pointerInput.js listens on the canvas only).
 */

/**
 * @param {{ root: HTMLElement, pool: HTMLElement, counts: HTMLElement, home: HTMLElement,
 *   cards: HTMLElement, prompt: HTMLElement, promptText: HTMLElement, promptButton: HTMLButtonElement }} el
 * @param {{ onPlayCard: (index: number) => void, onPromptPlay: () => void }} handlers
 */
export function createHandBar(el, handlers) {
  el.cards.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-card-index]');
    if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
    handlers.onPlayCard(Number(btn.dataset.cardIndex));
  });
  el.promptButton.addEventListener('click', () => handlers.onPromptPlay());

  let cardsSig = null;

  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  function cardButton(c, enabled) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hand-card';
    btn.dataset.card = c.card;
    btn.dataset.cardIndex = String(c.index);
    if (c.suggested) btn.dataset.suggested = '';
    if (!enabled) btn.disabled = true;
    else if (!c.playable) btn.setAttribute('aria-disabled', 'true');
    btn.setAttribute('aria-label', c.label);
    btn.title = c.label;
    const name = document.createElement('span');
    name.className = 'hand-card__name';
    name.textContent = c.name;
    btn.append(name);
    if (c.playable) {
      const stride = document.createElement('span');
      stride.className = 'hand-card__stride';
      stride.textContent = String(c.stride);
      btn.append(stride);
    }
    if (c.tag) {
      const tag = document.createElement('span');
      tag.className = 'hand-card__tag';
      tag.textContent = c.tag;
      btn.append(tag);
    }
    return btn;
  }

  return {
    /**
     * @param {{ pool: string, poolLabel: string, counts: string, home: string,
     *   cards: object[], enabled: boolean,
     *   prompt: { text: string, button: { text: string, label: string } | null } | null }} v
     *   `cards`: strideText.handButtons; `enabled`: false between expeditions.
     */
    show(v) {
      setText(el.pool, v.pool);
      if (el.pool.getAttribute('aria-label') !== v.poolLabel) el.pool.setAttribute('aria-label', v.poolLabel);
      setText(el.counts, v.counts);
      setText(el.home, v.home);

      // Rebuild the cards only when they change, so focus survives a refresh;
      // when a played card leaves the hand, focus moves to its neighbour.
      const sig = JSON.stringify([v.cards, v.enabled]);
      if (sig !== cardsSig) {
        cardsSig = sig;
        const focused = el.cards.contains(document.activeElement) ? Number(document.activeElement.dataset.cardIndex) : null;
        el.cards.replaceChildren(...v.cards.map((c) => cardButton(c, v.enabled)));
        if (focused !== null && v.cards.length > 0) {
          el.cards.children[Math.min(focused, v.cards.length - 1)].focus({ preventScroll: true });
        }
      }

      const p = v.prompt;
      el.prompt.hidden = !p;
      if (p) {
        setText(el.promptText, p.text);
        el.promptButton.hidden = !p.button;
        if (p.button) {
          setText(el.promptButton, p.button.text);
          el.promptButton.setAttribute('aria-label', p.button.label);
        }
      }
    },
  };
}
