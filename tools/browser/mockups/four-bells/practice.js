import { opening } from '../../../../src/bells/encounter.js';
import { trialShip, trialResult } from '../../../../src/bells/shipTrial.js';
import { whenLost } from '../../../../src/ui/frameLost.js';
import { deckChoice } from './workshop.js';

// A fresh, disposable instance of the same Four Bells renderer and rules.
// Its port has no campaign command, prize, purchase or save methods.
export function testDraft(berth,draft,done,port) {
  const ship=trialShip(berth,deckChoice(draft));
  if(!ship) return done(null);
  const dialog=document.createElement('dialog');
  const frame=document.createElement('iframe');
  const back=document.createElement('button');
  dialog.id='ship-trial';
  dialog.setAttribute('aria-label','Free sea trial');
  frame.title='Practice battle · No progress or silver at risk';
  back.textContent='Preparing sea trial… · Back to yard';
  dialog.append(frame,back);
  document.body.append(dialog);
  function close(history) {
    if(!dialog.open) return;
    const result=Array.isArray(history)?trialResult(history):null;
    dialog.close();
    dialog.remove();
    done(result);
  }
  const lost=()=>{if(back.isConnected) back.textContent='The sea trial couldn’t be loaded. Reload the game to try it · Back to yard';};
  frame.orders={
    mode:'trial',
    read:()=>structuredClone(ship),
    resume:()=>opening(ship),
    ready(){back.remove();frame.focus();},
    close,
    lost,
    // Heard and drawn by the game's own settings, like the campaign's battles.
    sound:port?.sound,
    unlock:port?.unlock,
    quality:port?.quality,
    tiles:port?.tiles,
  };
  frame.src=new URL('?trial',location.href);
  whenLost(frame,lost);
  back.onclick=close;
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(back.isConnected) close();});
  dialog.showModal();
}
