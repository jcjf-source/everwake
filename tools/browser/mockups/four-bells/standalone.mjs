// node tools/browser/mockups/four-bells/standalone.mjs [--serve]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standalone, serve } from '../sea-duel/standalone.mjs';

const dir=dirname(fileURLToPath(import.meta.url));
export const output=resolve(dir,'../../../../shots/Drowned-Reach-Four-Bells.html');

export function documentHtml(hosted=false,bundle='') {
  let html=standalone(dir,'deck.css',hosted,bundle);
  for(const file of ['library.css','outfit.css','campaign.css','roles.css']) {
    const css=readFileSync(resolve(dir,file),'utf8');
    html=html.replace('<link rel="stylesheet" href="'+file+'">',()=>'<style>'+css+'</style>');
  }
  // The Reach's painted kit, last. Hosted at tools/crew-orders.html its ../assets addresses are the game's own;
  // an exported copy carries the pictures.
  for(const file of ['ui-kit-reach.css','ui-kit-reach-bells.css']) {
    let css=readFileSync(resolve(dir,'../../../../css',file),'utf8');
    if(!hosted) css=css.replace(/url\("\.\.\/(assets\/ui\/reach\/[\w-]+\.webp)"\)/g,(_,picture)=>
      'url(data:image/webp;base64,'+readFileSync(resolve(dir,'../../../..',picture)).toString('base64')+')');
    html=html.replace('<link rel="stylesheet" href="../../../../css/'+file+'">',()=>'<style>'+css+'</style>');
  }
  return html;
}

export function build() {
  const html=documentHtml();
  mkdirSync(dirname(output),{recursive:true});
  writeFileSync(output,html);
  return output;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  console.log(build());
  if(process.argv.includes('--serve')) console.log((await serve(output)).url);
}
