// Line engravings for the wheel, weapons and the two crests.
const ship=(sails)=>`<path d="M1 17 Q12 19 23 15 L19 20 Q10 22 5 20 Z M18 16 L22 13 M12 17V3 L17 5 L12 6"/>
  <path fill="currentColor" fill-opacity=".39" d="${sails}"/>`;
const spokes=Array.from({length:8},(_,i)=>`<path transform="rotate(${i*45} 12 12)" d="M12 10V1.3"/>`).join('');
const icons={
  mute:'<path d="M2 9H6L12 4V20L6 15H2ZM16 9L22 15M22 9L16 15"/>',
  sound:'<path d="M2 9H6L12 4V20L6 15H2ZM16 8Q20 12 16 16M19 4.5Q26 12 19 19.5"/>',
  seal:`<path d="M12 0L13 4 12 7 11 4ZM12 24L13 20 12 17 11 20Z M0 12L4 11 7 12 4 13Z M24 12L20 11 17 12 20 13Z" fill="currentColor"/>
    <circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="7.3" stroke-dasharray=".35 1.55"/>
    <path d="M8.5 15.5 12 6 15.5 15.5 12 13.5Z" fill="currentColor"/><path d="M12 6V13.5" stroke="#271726"/>`,
  book:'<path d="M12 6C8 3 5 4 2 4v14c4-1 7-1 10 2 3-3 6-3 10-2V4c-4-1-7 0-10 2v14M5 8l4 1M5 11l4 1M19 8l-4 1M19 11l-4 1"/>',
  reset:'<path d="M4 10a8.4 8.4 0 1 1 1.9 8M4 4v6h6"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  north:'<path d="M12 2l2 8 8 2-8 2-2 8-2-8-8-2 8-2Z" fill="currentColor"/>',
  brig:ship('M10 13 3 15 Q6 10 10 7Z M14 15 L21 13 14 7Z'),
  raider:ship('M10 5 4 7 Q7 12 3 14 L10 13Z M14 7Q20 9 20 12L14 14Z'),
  target:'<circle cx="12" cy="12" r="7"/><path d="M12 1v6 M12 17v6M1 12h6M17 12h6"/><circle cx="12" cy="12" r="1.6"/>',
  wave:'<path d="M1 16c6-1 7-13 16-10 3 1 4 4 3 6-1-4-8-2-5 2 1 2 5 3 8 2 M3 20q5 1 9-3 4 4 9 3"/>',
  over:'<path d="m2 9 10-6 10 6-10 6Z M2 14l10 6 10-6 M8 9h8M12 7v4"/>',
  replay:'<path d="M5 8 1 9V4 M2 9a10 10 0 1 1 .7 8"/><path fill="currentColor" d="M10 8 16 12 10 16Z"/>',
  undo:'<path d="m9 4-6 6 6 6M3 10h10q8 0 8 10-2-6-10-5"/>',
  cannon:'<path d="m6 10 13-7 2 5-12 6M17 5l2 4 M5 16l-3 4h19l-3-4h-5 M3 15q-3-6 4-5 M8 16l2-2 M10 17l-2-3"/><circle cx="9" cy="16" r="4"/><path d="m22 3 1-1m-1 5h1"/>',
  harpoon:'<path d="m2 22 16-16 M15 10 11 9 22 2l-6 12-1-4Z M6 18l-4-1 M6 18l1 4M10 14l-2-2M5 19c2 2 5 2 9 0 5-2 6-3 8-2"/>',
  brace:'<path d="M12 2 3 5l1 9q2 5 8 8 6-3 8-8l1-9Z M12 5v13M7 11l5-3 5 3M8 14l4-2 4 2"/>',
  wheel:spokes+'<circle cx="12" cy="12" r="2.1"/><circle cx="12" cy="12" r="8"/>',
  left:'<path d="M21 18Q9 20 6 6M3 11 5 4 12 7"/>',
  through:'<path d="M12 21V4M6 9l6-6 6 6"/>',
  right:'<path d="M3 18Q15 20 18 6M21 11 19 4 12 7"/>',
};

export const icon=id=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${id==='seal'?.84:1.52}" stroke-linejoin="round" stroke-linecap="round">${icons[id]}</svg>`;
export function engrave() {
  for(const el of document.querySelectorAll('[data-icon]')) el.innerHTML=icon(el.dataset.icon);
}
