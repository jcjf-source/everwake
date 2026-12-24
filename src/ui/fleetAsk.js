/** Orders that can't be taken back ask first, in words of their own, and the
 * place a keyboard or a screen reader comes back to after any press. */
const ASKS={
  withdraw:['Release the oath?','The local challenge and its reward will be gone for this tide.','Release the oath'],
  abandon:['Release the convoy?','You will need to sail this route again from the first port.','Release the convoy'],
  tow:['Call for a tow?','The pilots take you home to Lantern Isle. You lose all the cargo aboard.','Call the tow'],
  season:['Begin the next tide?','All island stories, favours, sites, contracts, unclaimed prizes and encounters reset. Your ship and silver carry over, and the sea grows stronger.','Begin next tide'],
};
export function question(id,menu) {
  const [title,text,act]=ASKS[id]??['Cut '+menu.find(o=>o.id===id).label+'?','This spends a drill and removes one copy from your current deck.','Cut the card'];
  return `<h3>${title}</h3><p>${text}</p>
    <div class="fleet-grid"><button data-confirm>${act}</button><button data-cancel>Go back</button></div>`;
}

/** Drawing a page again throws away the button that was pressed. Go to the
 * same order if it is still there, else to the tab, else to the title. */
export function focusAfter(dialog,el) {
  const now=document.activeElement;
  if(now && now!==document.body && now!==dialog && dialog.contains(now)) return;
  const {order,tab,kind,group}=el.dataset,pages=dialog.querySelector('.fleet-pages');
  const same=order?`[data-order="${order}"]:enabled`:kind?`[data-kind="${kind}"]`:group?`[data-group="${group}"]`:null;
  const target=pages.querySelector('[data-cancel]') ?? (same && pages.querySelector(same)) ??
    (tab && pages.querySelector('.page-tabs [aria-current]')) ?? (tab && dialog.querySelector('.fleet-menu nav [aria-current]')) ?? pages.querySelector('h3');
  if(!target) return;
  if(target.tagName==='H3') target.tabIndex=-1;
  target.focus({preventScroll:true});
}
