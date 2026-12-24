/** Pack the study's painted sky for the game, in Chrome, as cards.mjs packs
 * the small pictures. Run node tools/harbour/horizon.mjs from the repo root. */
import {readFileSync,writeFileSync} from 'node:fs';
import {startSession} from '../browser/cdp.mjs';

const painting=readFileSync(new URL('./horizon.png',import.meta.url)).toString('base64');
const s=await startSession();
try{
  const data=await s.ev(`(async()=>{
    const i=new Image();i.src='data:image/png;base64,${painting}';await i.decode();
    const c=document.createElement('canvas');c.width=i.width;c.height=i.height;
    c.getContext('2d').drawImage(i,0,0);
    return c.toDataURL('image/webp',.9).split(',')[1];})()`);
  const bytes=Buffer.from(data,'base64');
  writeFileSync(new URL('../../assets/harbour/horizon.webp',import.meta.url),bytes);
  console.log('horizon.webp',bytes.length);
}finally{await s.close();}
