// node tools/browser/mockups/four-bells/standalone.mjs [--serve]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { standalone, serve } from '../sea-duel/standalone.mjs';

const dir=dirname(fileURLToPath(import.meta.url));
export const output=resolve(dir,'../../../../shots/Drowned-Reach-Four-Bells.html');

export function build() {
  const css=readFileSync(resolve(dir,'library.css'),'utf8');
  const html=standalone(dir,'deck.css').replace('<link rel="stylesheet" href="library.css">',()=>'<style>'+css+'</style>');
  mkdirSync(dirname(output),{recursive:true});
  writeFileSync(output,html);
  return output;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  console.log(build());
  if(process.argv.includes('--serve')) console.log((await serve(output)).url);
}
