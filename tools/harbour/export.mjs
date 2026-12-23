/** The review copy opens directly from disk, including its GLBs, fonts,
 * shader modules, artwork and a set of still views for devices without GL. */
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,extname,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {serve} from '../browser/mockups/sea-duel/standalone.mjs';
import {designs} from './plans.js';

const dir=dirname(fileURLToPath(import.meta.url)),root=resolve(dir,'../..');
export const output=join(root,'shots','Everwake-Harbours.html');
const read=file=>readFileSync(file,'utf8');
const type={'.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.gz':'application/gzip'};
const url=(mime,data)=>'data:'+mime+';base64,'+Buffer.from(data).toString('base64');
const resource=name=>url(type[extname(name)],readFileSync(resolve(dir,name)));
const notice=`Copyright 2010-2023 Three.js Authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.`;

export function build(){
  const imports={};
  function visit(file){
    const id='everwake/'+relative(root,file).split(sep).join('/');
    if(Object.hasOwn(imports,id))return id;
    if(!id.endsWith('.js')||!/^everwake\/(src|tools\/harbour)\//.test(id))throw Error('Unexpected module '+id);
    imports[id]=null;
    const code=read(file).replace(/^\/\/# sourceMappingURL=.*$/gm,'')
      .replace(/(^import\b[^;]*?\bfrom\s*)(['"])(\.[^'"]+)\2/gm,
        (_,line,quote,path)=>line+quote+visit(resolve(dirname(file),path))+quote);
    imports[id]=url('text/javascript',code);
    return id;
  }
  const entry=visit(join(dir,'app.js'));
  const css=read(join(dir,'harbour.css')).replace(/url\("([^"]+)"\)/g,(_,name)=>`url("${resource(name)}")`);
  const files=['skiff.glb.gz'];
  for (const {id} of designs) {
    files.push(id+'.glb.gz');
    for(const state of ['ruins','now','lit'])files.push('views/'+id+'-'+state+'.webp');
  }
  const assets=Object.fromEntries(files.map(name=>[name,resource(name)]));
  const fonts=['Marcellus','AlegreyaSans'].map(x=>read(resolve(root,'assets/fonts/OFL-'+x+'.txt')));
  const boot=`<script type="text/plain" id="licences">${[notice,...fonts].join('\n\n')}</script>
    <script>globalThis.harbourFiles=${JSON.stringify(assets)}</script>
    <script type="importmap">${JSON.stringify({imports})}</script>
    <script type="module">import '${entry}';</script>`;
  const html=read(join(dir,'index.html'))
    .replace('<link rel="stylesheet" href="harbour.css">',()=>`<style>${css}</style>`)
    .replace('src="horizon.png"',()=>`src="${resource('horizon.png')}"`)
    .replace('<script type="module" src="app.js"></script>',()=>boot);
  mkdirSync(dirname(output),{recursive:true});
  writeFileSync(output,html);
  return output;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log(build());
  if(process.argv.includes('--serve'))console.log((await serve(output)).url);
}
