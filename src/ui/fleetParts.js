/** The small pieces every page of the ship's dialog is made of (ui/fleet.js). */
export const buttons = (rows,lit='') => rows.map(o=>`<button ${o.id===lit?'class="coast-course" ':''}data-order="${o.id}" ${o.disabled?'disabled':''}><strong>${o.label}</strong>
  <small>${o.hint}</small></button>`).join('');
export const tab = (id,name)=>`<button data-tab="${id}">${name}</button>`;
export const text = str => String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export const face = (o,sub,desc,cls='')=>`<button data-order="${o.id}" class="fitting ${cls}" ${o.disabled?'disabled':''}>
  <small>${sub}</small><strong>${o.label}</strong><span>${desc}</span><b>${o.hint}</b></button>`;
