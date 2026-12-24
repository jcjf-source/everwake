/**
 * Tell when a view of the game's own, shown in a frame, has not come: the site answered with some other page (the file has
 * gone in an update), or nothing answered. The views carry a `#loading` line, by which they are known. A view whose
 * script is missing says so itself (tools/browser/mockups/sea-duel/standalone.mjs). Call it once the frame's address is set.
 * @param {HTMLIFrameElement} frame
 * @param {() => void} lost
 */
export function whenLost(frame, lost) {
  frame.addEventListener('load', () => {
    const page = frame.contentDocument; // (none for the browser's own page saying that it couldn't connect)
    if (page?.URL === 'about:blank') return;
    if (!page?.getElementById('loading')) lost();
  });
}
