/** One sheet of the game's isle in every state, at the size a phone shows it
 * and close up. Run node tools/harbour/states.mjs [file] [--wide] from the
 * repo root. Without a file it writes shots/harbour/states.png. */
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {buildings,states} from '../../src/render/isle/plan.js';
import {startSession} from '../browser/cdp.mjs';

const args=process.argv.slice(2),wide=args.includes('--wide');
const out=resolve(args.find(a=>!a.startsWith('--'))??'shots/harbour/states.png');
const [w,h]=wide?[960,640]:[390,300];
const every=n=>Object.fromEntries(buildings.map(id=>[id,n]));
const jobs=states.map((label,n)=>({label:'Whole island, '+label,levels:every(n)}));
jobs.push({label:'Whole island, great lamp and lanterns lit',levels:every(2),lamp:true,lanterns:true});
for(const focus of buildings){
  for(const [n,state] of states.entries()) jobs.push({label:focus+', '+state,focus,levels:every(n)});
  jobs.push(focus==='beacon'?{label:'beacon, great lamp',focus,levels:every(2),lamp:true}
    :{label:focus+', ruin beside finished ones',focus,levels:{...every(2),[focus]:0}});
}
const s=await startSession();
try{
  await s.send('Page.navigate',{url:s.appUrl+'assets/harbour/horizon.webp'});
  await s.until(()=>s.ev("document.readyState==='complete'&&location.pathname.endsWith('.webp')"),10000);
  const picture=await s.ev(`(async()=>{
    const {plates}=await import('/tools/harbour/plates.js'),plate=await plates();
    const jobs=${JSON.stringify(jobs)},w=${w},h=${h},dpr=${wide?1:2},bar=22*dpr,cols=4;
    const sheet=document.createElement('canvas');
    sheet.width=cols*w*dpr;sheet.height=Math.ceil(jobs.length/cols)*(h*dpr+bar);
    const g=sheet.getContext('2d');
    g.fillStyle='#10151b';g.fillRect(0,0,sheet.width,sheet.height);
    g.fillStyle='#f2e6cf';g.font=13*dpr+'px sans-serif';
    jobs.forEach((job,i)=>{
      const x=i%cols*w*dpr,y=Math.floor(i/cols)*(h*dpr+bar);
      g.fillText(job.label,x+8*dpr,y+bar*.7);
      g.drawImage(plate({w,h,dpr,...job}),x,y+bar);
    });
    return sheet.toDataURL('image/png').split(',')[1];})()`);
  if(!picture) throw Error('No picture\n'+s.logs.join('\n'));
  mkdirSync(dirname(out),{recursive:true});
  writeFileSync(out,Buffer.from(picture,'base64'));
  console.log(out);
}finally{await s.close();}
