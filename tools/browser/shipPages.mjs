/** Opening a page of the ship's dialog, for the browser checks, by the buttons a player would press.
 * Pages keep their ids, but not their places: at Lantern Isle in 3D the tabs are the places on the island
 * (HOME in src/ui/fleetTabs.js), at any other dock Dock, Ship, Crew, Work and Log, and at sea Chart, Leads and Log. */
import assert from 'node:assert/strict';

/** What to press for a page that has no button in sight: first at a place on the island, then on an ordinary tab. */
const place=id=>`nav [data-place=${id}]`,tab=id=>`nav [data-tab=${id}]`;
const WAY={
  deck:[place('boat')],bounties:[place('boat')],
  ships:[place('yard'),tab('locker')],systems:[place('yard'),tab('locker')],
  locker:[place('forge')],
  leads:[place('chart')],escorts:[place('chart'),tab('bounties')],pilots:[place('chart'),tab('bounties')],
  signals:[place('beacon'),'leads'],
  crew:[place('refuge')],launch:[place('refuge'),tab('crew')],hone:[place('refuge'),tab('crew')],banners:[place('refuge'),tab('crew')],
  log:[place('fire'),tab('log')],record:[place('fire'),tab('log')],
  // Pages that are opened from another one.
  prows:['banners'],cut:['hone'],stations:['systems'],prizes:['deck'],
  ports:['leads'],progress:['leads'],legends:['leads'],salvage:['leads'],dives:['leads'],stories:['leads'],
};
const dialog='#voyage[open]';

/** The selector of a button in sight that opens `id`, or null. The Log's tab is called `log` and opens another page. */
const opens=(s,id)=>s.ev(`(()=>{
  // (A list of leads has buttons of its own in folds, and those that are closed come before the ones in sight.)
  for(const box of ['.page-tabs','nav','.lead-books',''])
    for(const sel of ['[data-tab="${id}"]:not([data-open])','[data-open="${id}"]'].map(b=>'${dialog} '+box+' '+b+':not(details:not([open]) *)')) {
      const e=document.querySelector(sel);
      if(e && !e.disabled && e.checkVisibility()) return sel;
    }
  return null;
})()`);

/** Open the page `id` wherever it stands. `press(selector)` is the check's own click or tap. Returns how many it took. */
export async function openPage(s,id,press=async sel=>assert.ok(await s.click(sel),sel)) {
  const page=()=>s.ev(`document.querySelector('${dialog}')?.dataset.page`);
  if(await page()===id) return 0;
  let presses=0;
  let button=await opens(s,id);
  for(const step of button?[]:WAY[id]??[]) {
    if(/^\w+$/.test(step)) presses+=await openPage(s,step,press);
    else if(await s.ev(`!!document.querySelector('${dialog} ${step}')`)) { await press(`${dialog} ${step}`);presses++; }
    else continue;
    if(await page()===id) return presses;
    button=await opens(s,id);
    if(button) break;
  }
  assert.ok(button,`no button leads to "${id}" from "${await page()}"`);
  await press(button);
  assert.ok(await s.until(async()=>await page()===id,4000),`"${id}" opens, not "${await page()}"`);
  return presses+1;
}
