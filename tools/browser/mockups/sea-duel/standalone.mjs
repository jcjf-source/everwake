// node tools/browser/mockups/sea-duel/standalone.mjs [--serve]
// Native ES modules, including the Reach shaders, work offline via an
// import map. This page needs no dependencies and no access to save data.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir=dirname(fileURLToPath(import.meta.url));
const root=resolve(dir,'../../../..');
const src=join(root,'src');
const fonts=join(root,'assets','fonts');
export const output=join(root,'shots','Drowned-Reach-Duels.html');
const read=path=>readFileSync(path,'utf8');
const embed=(type,data)=>'data:'+type+';base64,'+Buffer.from(data).toString('base64');

// A `bundle` (tools/stage-site.mjs) is the address of a script holding all of
// them, which the page then loads instead.
export function standalone(source=dir,stylesheet='helm.css',hosted=false,bundle='') {
  const imports={};
  // This mockup and its rendering dependencies use static relative imports.
  // Only a hosted view asks for one later, and only of the game's own files.
  function visit(path) {
    if(!path.endsWith('.js') || !(path.startsWith(dir+sep) || path.startsWith(source+sep) || path.startsWith(src+sep))) {
      throw Error('Unexpected module '+path);
    }
    const key='everwake/'+relative(root,path).split(sep).join('/');
    if(Object.hasOwn(imports,key)) return key;
    // Locally hosted sessions share the game's real asset URLs. Keep
    // standalone exports self-contained, including Three and the shaders.
    if(hosted && path.startsWith(src+sep)) {
      imports[key]='../'+relative(root,path).split(sep).join('/');
      return key;
    }
    imports[key]=null;
    let code=read(path).replace(/^\/\/# sourceMappingURL=.*$/gm,'')
      .replace(/(^import\b[^;]*?\bfrom\s+)(['"])(\.[^'"]+)\2/gm,
        (_,before,quote,name)=>before+quote+visit(resolve(dirname(path),name))+quote);
    if(hosted) code=code.replace(/\bimport\((['"])(\.[^'"]+)\1\)/g,
      (_,quote,name)=>'import('+quote+visit(resolve(dirname(path),name))+quote+')');
    // (A data: address has no folder to look for one from.)
    const left=/^(?:import\s*|(?:import|export)\b[^;'"]*?\bfrom\s*)(['"])\.[^'"]*\1/m.exec(code);
    if(left) throw Error(key+': write it as an import ... from: '+left[0]);
    imports[key]=embed('text/javascript',code);
    return key;
  }
  const entry=bundle?'':visit(join(source,'lab.js'));
  const icon=embed('image/svg+xml',readFileSync(join(root,'favicon.svg')));
  const css=read(join(source,stylesheet)).replace(/url\(\.\.\/\.\.\/\.\.\/\.\.\/assets\/fonts\/([\w-]+\.woff2)\)/g,
    (_,font)=>'url('+embed('font/woff2',readFileSync(join(fonts,font)))+')');
  const licences=['OFL-InstrumentSans.txt','OFL-Marcellus.txt'].map(file=>read(join(fonts,file))).join('\n');
  return read(join(source,'index.html'))
    .replace('../../../../favicon.svg',()=>icon)
    .replace('<link rel="stylesheet" href="'+stylesheet+'">',()=>'<style>\n'+css+'\n</style>')
    .replace('<script type="module" src="lab.js"></script>',()=>[
      '<script type="text/plain" id="font-licences">'+licences+'</script>',
      // A script that never came is told to the page this one is shown in.
      ...(bundle?['<script type="module" src="'+bundle+'" onerror="frameElement?.orders?.lost?.()"></script>']:[
        '<script type="importmap">'+JSON.stringify({imports})+'</script>',
        '<script type="module">import "'+entry+'";</script>',
      ]),
    ].join('\n'));
}

// One random address on loopback serving just the generated file.
export function serve(file=output) {
  const address='/'+randomBytes(16).toString('hex')+'/';
  const server=createServer((req,res)=>{
    if(req.headers.host!=='127.0.0.1:'+req.socket.localPort || req.url!==address ||
       !['GET','HEAD'].includes(req.method)) return res.writeHead(404).end();
    try {
      const html=readFileSync(file);
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':html.length,
        'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});
      res.end(req.method==='HEAD'?undefined:html);
    } catch {
      res.writeHead(503).end('No preview file');
    }
  });
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>resolve({server,url:'http://127.0.0.1:'+server.address().port+address}));
  });
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const html=standalone();
  mkdirSync(dirname(output),{recursive:true});
  writeFileSync(output,html);
  console.log(output);
  if(process.argv.includes('--serve')) {
    const {url}=await serve();
    console.log(url);
  }
}
