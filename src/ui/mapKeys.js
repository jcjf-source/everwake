/** Non-turn shortcuts use the very same controls as the pointer. */
const KEYS = Object.freeze({
  m: 'map-button', l: 'log-button', p: 'pack-button', i: 'pack-button', s: 'songs-button',
  c: 'recenter', '=': 'zoom-in', '+': 'zoom-in', '-': 'zoom-out',
  q: 'turn-left', e: 'turn-right',
});

export function mapShortcut(event) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return null;
  const key = event.key.toLowerCase();
  if (event.repeat && !['=', '+', '-'].includes(key)) return null;
  return Object.hasOwn(KEYS, key) ? KEYS[key] : null;
}

export function attachMapKeys(blocked) {
  for (const id of new Set(Object.values(KEYS))) {
    const keys = Object.keys(KEYS).filter((k) => KEYS[k] === id);
    const button = document.getElementById(id);
    button.setAttribute('aria-keyshortcuts', keys.join(' '));
    button.title += ` (${keys.map((key) => key.toUpperCase()).join(' / ')})`;
  }
  window.addEventListener('keydown', (event) => {
    const id = mapShortcut(event);
    if (!id || blocked() || document.querySelector('dialog[open]')) return;
    if (event.target.isContentEditable || event.target.closest?.('input, textarea, select')) return;
    const button = document.getElementById(id);
    if (button.disabled || button.hidden) return;
    event.preventDefault();
    button.click();
  });
}
