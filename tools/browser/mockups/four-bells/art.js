import { icon } from '../sea-duel/icons.js';

const stamps={
  bell:'M3 17h18l-2.6-3.7V10A6.5 6.5 0 0 0 5.5 10v3.3ZM9.5 20Q12 23 14.5 20M10 3Q12 0 14 3M9 8q-1 2-1 4M7 14h10',
  stars:'M11 1L13.6 9 21 12 13.6 14.6 11 23 8.4 14.6 1 12 8.4 9ZM19 2v5M16.5 4.5h5M20 17v4M18 19h4',
  sweep:'M4 16 15 3l7 6-9 11H8ZM8 11l8 7M12 20h10M2 20h2',
  anvil:'M3 5h18v4h-4q-6 0-4 7l4 2v2H5v-2l4-2V9H6L1 5ZM9 9h5M16 2v2',
  sailor:'M12 2a4 4 0 1 0 .01 8A4 4 0 0 0 12 2ZM4 20l1-5 4-2 3 4 3-4 4 2 1 5Z',
  chain:'M13 6l2-2c5-5 11 1 6 6l-4 4q-3 3-6 0M11 18l-2 2c-5 5-11-1-6-6l4-4q3-3 6 0M8 16l8-8',
  repair:'M3 19l10-9 2 2L6 22ZM9 6l5-4 7 7-3 4-6-6-4 1Z',
  anchor:'M12 8a3 3 0 1 1 .01-6 3 3 0 1 1-.01 6ZM12 8v14M7 11h10M2 14q1 5 10 8 9-3 10-8M2 18v-5l5 2M22 18v-5l-5 2',
  pump:'M5 8h14l-2 12H7ZM3 8h18M7 8V6a5 4 0 0 1 10 0v2M6 13q3-2 6 0t6 0M16 17h-4',
  barrel:'M6 4q6-3 12 0 5 8 0 16-6 3-12 0-5-8 0-16ZM5 7q7-2 14 0M5 17q7 2 14 0M10 4q-2 7 0 16M14 4q2 7 0 16',
  lamp:'M9 5V4a3 3 0 0 1 6 0v1M7 8h10l-1 11H8ZM5 8l7-4 7 4ZM6 21h12l-2-2H8ZM12 12q-3 3 0 4 3-1 0-4Z',
  moon:'M18 17A9 9 0 0 1 7 4a9.4 9.4 0 1 0 11 13ZM16 2v8M12 6h8M21 9v4M19 11h4',
  storm:'M2 10C1 7 3 5 6 5c2-5 8-5 10 0q6-1 6 5H2ZM12 10l-5 7h5l-2 6 8-10h-5l2-3',
  sail:'M3 19h18l-4 3H7ZM11 2v15L2 16q7-4 9-14ZM14 5l7 11-7 1Z',
  check:'M3 12l6 6L21 5',
  swap:'M3 7h17l-4-4M21 17H4l4 4',
  pause:'M8 4v16M16 4v16',
  play:'M6 3v18L21 12Z',
};
export const art=name=>stamps[name]?
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${stamps[name]}"/></svg>`:icon(name);

export function engrave() {
  for(const el of document.querySelectorAll('[data-art]')) el.innerHTML=art(el.dataset.art);
}

// Engraved fan behind each suit. Each stroke fades towards the rim.
const rays=Array.from({length:38},(_,i)=>{
  const a=i*Math.PI/19;
  const r=14+(i%4)*.6;
  const n=17+((i*13)%7);
  return `<path opacity="${.22+(i%3)*.11}" d="M${(32+r*Math.cos(a)).toFixed(1)} ${(24+r*Math.sin(a)).toFixed(1)}L${(32+n*Math.cos(a)).toFixed(1)} ${(24+n*Math.sin(a)).toFixed(1)}"/>`;
}).join('');
export const insignia=name=>`<span class="seal"><svg viewBox="0 0 64 48" fill="none" stroke-width=".82" stroke="currentColor" aria-hidden="true">
 <path d="M4 24 14 22 14 26ZM60 24 50 22 50 26Z" fill="currentColor"/>
 ${rays}<circle cx="32" cy="24" r="14" stroke-width=".8" opacity=".55"/><circle cx="32" cy="24" r="16" opacity=".46" stroke-dasharray="1 3"/></svg>${art(name)}</span>`;
