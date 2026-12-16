import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Rebuild the review copy without touching any of the game's entry points.
const dir = dirname(fileURLToPath(import.meta.url));
const out = resolve(dir, '../../shots');
mkdirSync(out, {recursive:true});
if (process.argv.includes('--capture')) {
  const { capture } = await import('./capture.mjs');
  await capture(dir, out);
}

function embed(file) {
  const mime = {'.svg':'image/svg+xml', '.webp':'image/webp', '.woff':'font/woff', '.woff2':'font/woff2'}[extname(file)];
  if (!mime) throw new Error(`Unrecognised file format ${file}`);
  return `data:${mime};base64,${readFileSync(file).toString('base64')}`;
}
const source = file => readFileSync(file, 'utf8');
function inlineStylesheet(_, name) {
  const path = resolve(dir,name);
  const content = source(path).replace(/url\("([^"]+\.(?:woff2?|webp|svg))"\)/g,
    (_,file) => `url("${embed(resolve(dirname(path),file))}")`);
  return `<style>\n${content}\n</style>`;
}
const inlineAssets = text => text.replace(/\.\.\/\.\.\/(?:assets\/[a-zA-Z/]+\.webp|favicon\.svg)/g, f=>embed(resolve(dir,f)));
const script = inlineAssets(source(resolve(dir,'sanctuary.js')));
const fonts = resolve(dir, '../../assets/fonts');
const notices = readdirSync(fonts).filter(f=>/^OFL-.*\.txt$/.test(f)).map(f=>source(resolve(fonts,f)));
const credits = `<script type="text/plain" id="font-licences">${notices.join('\n\n')}</script>`;
const html = inlineAssets(source(resolve(dir,'index.html')))
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, inlineStylesheet)
  .replace('<script defer src="sanctuary.js"></script>','')
  .replace('</body>', ()=>`${credits}\n<script>\n${script}\n</script>\n</body>`);
const path = resolve(out,'Everwake-Sanctuaries.html');
writeFileSync(path,html);
console.log(`Wrote ${path} · ${(Buffer.byteLength(html)/1e6).toFixed(1)} MB`);
