// Click to assign, or drag a card half / existing order to a bell on
// the rail or on the ocean. Capture once the drag threshold is crossed
// so an ordinary tap keeps its normal keyboard-equivalent click.
export function gestures(actions) {
  const host=document.getElementById('game');
  let drag=null,block=false;
  function cleanup() {
    actions.clearPeek();
    drag?.ghost?.remove();
    drag?.target?.classList.remove('drop');
    host.classList.remove('dragging');
    drag=null;
  }
  host.addEventListener('pointerdown',e=>{
    if(!actions.available() || !e.isPrimary || e.button!==0) return;
    cleanup();
    block=false;
    const steer=actions.charted() && (e.target.id==='water' || e.target.closest('[data-bell="3"]'));
    const source=e.target.closest('.filled [data-slot],[data-card]');
    if(!steer && !source) return;
    if(source?.dataset.card && e.pointerType==='touch') actions.peek(source,240);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,steer,source,started:false};
  });
  host.addEventListener('pointermove',e=>{
    if(!drag || drag.id!==e.pointerId || !actions.available()) return;
    const {clientX:x,clientY:y}=e;
    if(!drag.started) {
      if(Math.hypot(x-drag.x,y-drag.y)<6) return;
      host.setPointerCapture(drag.id);
      actions.clearPeek();
      drag.started=block=true;
      if(!drag.steer) {
        const ghost=document.createElement('div');
        ghost.className='ghost';
        ghost.textContent=drag.source.querySelector('strong,b').textContent;
        host.append(ghost);
        drag.ghost=ghost;
        host.classList.add('dragging');
      }
    }
    if(drag.steer) {actions.steer(x,y);return;}
    drag.ghost.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-125%)';
    const dest=document.elementFromPoint(x,y)?.closest('[data-index],[data-bell]');
    if(dest!==drag.target) {
      drag.target?.classList.remove('drop');
      drag.target=dest;
      dest?.classList.add('drop');
      if(dest && drag.source.dataset.card) actions.peek(drag.source,0,+(dest.dataset.index??dest.dataset.bell));
      else actions.clearPeek();
    }
  });
  host.addEventListener('pointerup',e=>{
    if(!drag || drag.id!==e.pointerId) return;
    if(actions.available() && drag.target) {
      const t=drag.target.dataset;
      const i=Number(t.index??t.bell);
      const src=drag.source.dataset;
      if(src.card) actions.face(src.card,+src.face,i);
      else actions.swap(+src.slot,i);
    }
    cleanup();
  });
  host.addEventListener('pointercancel',cleanup);
  host.addEventListener('lostpointercapture',e=>{
    // A finger implicitly captures the child it touched. Moving capture
    // up to the board bubbles a loss from that child during the drag.
    if(e.target===host && e.pointerId===drag?.id) cleanup();
  });
  host.addEventListener('click',e=>{
    if(block && e.detail) {block=false;e.stopPropagation();e.preventDefault();}
  },true);
}
