/** Ink on the Cairn's carved medallions. Paths share a 32 unit view box. */
const paths={
  compare:'M2 6h7v20H2zM12 6h8v20h-8zM23 6h7v20h-7z',
  fire:'M12 23c-7-3-8-10-3-15 0 4 2 4 2 4s6-5 4-10q8 4 6 12l3-4q5 9-3 13m-5-9c2 3 6 7 0 10-5-3-2-6 0-10zM4 25l24 4m0-4L4 29',
  beacon:'M8 28h16m-14 0 2.6-15h6.8L22 28M10 13h12M12 5h8v8h-8zM10 5l6-4 6 4M11.5 19l8-3m-9 8 10-4M8 8l-6-2m6 4-6 2m22-4 6-2m-6 4 6 2M16 7v3',
  yard:'M3 22h26l-5 6H9zM20 21V5l-5 5h10l-5-5-15 5h10m5 7-8-7M8 11v4a2 2 0 1 0 2 2M20 6V2m0 0L5 10m15-8 5 8M4 30h24',
  forge:'M6 28l12-15m-9 16 12-14M8 9l6-5 4-1 10 9-6 6-10-9zm14 9 6-6 2 2-6 6zM5 28l3 2M8 9l2-5M4 17v-6m-2 3h5M22 27h7m-3-3v6',
  chart:'M5 9L2 27l10-3 9 3 9-3-3-16-5 2M6 10l4 1m2 3-1 10m9-6 1 9M16 1l1.8 5.2L23 8l-5.2 1.8L16 15l-1.8-5.2L9 8l5.2-1.8zM6 22q0-5 6-4t10 1l3-3m-2 0 3 2m-3 0 3-3',
  refuge:'M3 17 16 4l13 13m-23-3v13h20V14m-7 13v-9h-6v9M21 8V4h4v8M4 27h24M16 10l-2 3 2 2 2-2zM9 19v3m14-3v3',
  boat:'M3 21q11 3 26-2l-5 8H9zM14 20V3l6 2-6 2M17 8q8 4 9 9l-9 2ZM11 11 5 19h6ZM3 29q3 2 6 0t7 0 7 0 6 0',
  timber:'M4 17 21 6l6 3 1 6-17 11-7-3zM4 17l7 3v6m0-6L27 9M6 20l3 1v2m0-9 5 2m1-5 5 2',
  iron:'M3 15l7-7 16 2 4 7-8 7-17-2zM3 15l18 2 5-7m-5 7 1 7M10 9l3 6',
  glass:'M8 12 18 2l7 9-3 11-9 8-6-9zM8 12l6 3L18 2m-4 13 11-4M14 15l-1 15m-5-9 6-6 8 7',
  turn:'M9 8C1 10 1 20 10 22c9 3 20-1 20-7 0-4-4-7-8-7M5 6l5 2-2 5m14 6-2 5 6 2M16 6v20',
  reset:'M6 14a10.4 10.4 0 1 1 1.6 9M6 6v9h9',
  full:'M4 13V5h9m6 0h9v8m0 6v8h-9m-6 0H4v-8',
  pause:'M11 6v20m10-20v20',
  play:'M10 5v22l17-11z',
  next:'M6 16h20m-7-7 7 7-7 7',
  back:'M26 16H6m7-7-7 7 7 7',
  check:'M5 17l7 7L28 8',
  close:'M7 7l18 18m0-18L7 25',
  eye:'M2 16Q16-2 30 16 16 34 2 16ZM21 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z',
  zoomIn:'M5 16h22M16 5v22',zoomOut:'M5 16h22',
  lantern:'M11 12h10l-1 11-4 3-4-3zm-2 0 7-6 7 6m-7-6V2m-7 21h14m-7-8-1.5 3L16 21l1.5-3Z',
};
export function ink(key,size=24) {
  const crest=key==='crest';
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${crest?.82:key==='pause'?3.4:1.65}" stroke-linecap="round" stroke-linejoin="round">
    ${crest?'<circle cx="16" cy="16" r="10"/><path d="M13 7 16 1l3 6M6 13 1 16l5 3m20-6 5 3-5 3M13 25l3 6 3-6M7 11 5 5l6 2m10 0 6-2-2 6M7 21l-2 6 6-2m10 0 6 2-2-6"/>':''}
    <path d="${paths[crest?'lantern':key]}"/></svg>`;
}
