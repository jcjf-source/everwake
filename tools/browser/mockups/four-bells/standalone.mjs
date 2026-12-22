// node tools/browser/mockups/four-bells/standalone.mjs [--serve]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standalone, serve } from '../sea-duel/standalone.mjs';

const dir=dirname(fileURLToPath(import.meta.url));
export const output=resolve(dir,'../../../../shots/Drowned-Reach-Four-Bells.html');

export function build() {
  let html=standalone(dir,'deck.css');
  for(const file of ['library.css','outfit.css']) {
    const css=readFileSync(resolve(dir,file),'utf8');
    html=html.replace('<link rel="stylesheet" href="'+file+'">',()=>'<style>'+css+'</style>');
  }
  mkdirSync(dirname(output),{recursive:true});
  writeFileSync(output,html);
  return output;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  console.log(build());
  if(process.argv.includes('--serve')) console.log((await serve(output)).url);
}
