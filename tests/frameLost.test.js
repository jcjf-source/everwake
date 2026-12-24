import test from 'node:test';
import assert from 'node:assert/strict';
import { whenLost } from '../src/ui/frameLost.js';

test('A view that never came is told from one that has, and from the empty page before it',()=>{
  const view=(page)=>{
    let heard,lost=0;
    const frame={contentDocument:null,addEventListener:(_,f)=>{heard=f;}};
    whenLost(frame,()=>lost++);
    frame.contentDocument=page;
    heard();
    return lost;
  };
  const page=(URL,...ids)=>({URL,getElementById:id=>ids.includes(id)?{}:null});
  assert.equal(view(page('about:blank')),0);
  assert.equal(view(page('https://host/tools/crew-1.html','loading')),0);
  assert.equal(view(page('https://host/tools/crew-1.html')),1,'the host’s “not found” page');
  assert.equal(view(null),1,'the browser’s “no connection” page');
});
