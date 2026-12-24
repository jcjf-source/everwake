import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { asksOf, pageAsks, sheetAsks, siteAsks, unanswered } from '../tools/site-asks.mjs';
import { BUNDLE, onlyOutput, ownAddress } from '../tools/site-parts.mjs';

const FILES = ['index.html', 'src/one-AB.js', 'src/audio/sfx/hit.mp3', 'css/all-AB.css', 'assets/cards/axe.webp', 'assets/lands/coast.webp', 'tools/deck-AB.html'];
/** What stops the build, for a module's text as esbuild leaves it. */
const wrong = (code, module = 'src/ui/a.js', page = '') => {
  const { asks, strays } = asksOf(code, module, page);
  return [...strays, ...unanswered(asks, FILES)];
};
const fine = (code, ...at) => assert.deepEqual(wrong(code, ...at), [], code);
const stops = (code, why, ...at) => {
  const found = wrong(code, ...at);
  assert.ok(found.some((line) => why.test(line)), `${code}: ${found.join(' | ') || 'passed'}`);
  assert.ok(found.every((line) => line.startsWith('src/')), 'and names the module');
};

test('a module may ask for what is in the built site', () => {
  fine('import{a}from"./gone.js";import"./gone.js";export*from"./gone.js";await import("./gone.js");import("./gone.js").then(f);'); // (esbuild's to follow)
  fine('new URL("../../assets/cards/axe.webp",import.meta.url).href');
  fine('new URL("../../assets/cards/axe.webp?v=2",import.meta.url)');
  fine('new URL(`../../assets/lands/${land.id}.webp`,import.meta.url)');
  fine('new URL(`./sfx/${file}`,import.meta.url);const S={hit:"sfx/hit.mp3"}', 'src/audio/sfx.js');
  fine('new URL("../css/all-AB.css",import.meta.url)', 'src/main.js');
  fine('frame.src="./tools/deck-AB.html";html=`<img src="assets/cards/axe.webp"><i style="background:url(assets/cards/axe.webp)">`');
  fine('x="../assets/cards/axe.webp"', 'src/ui/a.js', 'tools/');
  fine('new URL(import.meta.url).searchParams;new URL("?trial",location.href);new URL(window.location.href)');
  fine('node.import(x);say("and/or, 3/4, ./ or three.js r150 (caveRock.js)");fetch("https://host/a.js")');
});

test('the build stops on an import, address or stylesheet it can’t follow', () => {
  stops('import(name)', /imports a module/);
  stops('const m=await import(`./panels/${id}.js`)', /imports a module/);
  stops('new URL(file,import.meta.url)', /can’t follow/);
  stops('const here=import.meta.url;', /can’t follow/);
  stops('import.meta.resolve("./a.js")', /can’t follow/);
  stops('new URL("../src/a/"+n,document.baseURI)', /can’t follow|asks for/);
  stops('new URL(name,location.href)', /can’t follow/);
  stops('new URL(`./${part}.js`,import.meta.url)', /asks for/, 'src/main.js');
  stops('new URL(`../../${path}`,import.meta.url)', /asks for/);
  stops('link.href=base+name+".css"', /makes the name/);
  stops('link.href=`${name}-late.css`', /makes the name/);
  stops('link.href="css/"+name', /asks for css\//);
  stops('frame.src=`./tools/${name}`', /asks for/);
});

test('the build stops on a file that isn’t in the site, and on code by its old name', () => {
  stops('new Worker(new URL("./otherWorker.js",import.meta.url),{type:"module"})', /src\/ui\/a\.js: asks for \.\/otherWorker\.js/);
  stops('link.href=new URL("../../css/new.css",import.meta.url).href', /css\/new\.css/);
  stops('link.href="css/new.css"', /css\/new\.css/);
  stops('link.href="new.css"', /new\.css/);
  stops('frame.src="./tools/deck.html"', /deck\.html/);
  stops('new Worker("./late.js")', /late\.js/);
  stops('new URL("../../assets/cards/gone.webp",import.meta.url)', /gone\.webp/);
  stops('new URL(`../../assets/ships/${id}.webp`,import.meta.url)', /assets\/ships/);
  stops('new URL(`../../assets/cards/${id}.png`,import.meta.url)', /assets\/cards/);
  stops('const S={hit:"sfx/gone.mp3"}', /sfx\/gone\.mp3/, 'src/audio/sfx.js');
  stops('html=`<img src="assets/cards/gone.webp">`', /gone\.webp/);
});

test('an address that only works at the top of a host stops it: the site may lie in any folder', () => {
  stops('img.src="/assets/cards/axe.webp"', /axe\.webp/);
  stops('img.src="../assets/cards/axe.webp"', /axe\.webp/);
  assert.equal(unanswered(sheetAsks('a{background:url(/assets/cards/axe.webp)}', 'css/all-AB.css').asks, FILES).length, 1);
});

test('stylesheets and pages are read too', () => {
  const sheet = (css) => { const { asks, strays } = sheetAsks(css, 'css/all-AB.css'); return [...strays, ...unanswered(asks, FILES)].length; };
  assert.equal(sheet('a{background:url("../assets/cards/axe.webp"),url(data:image/svg+xml;x),url(#a)}/* url(b.webp) @import */'), 0);
  assert.equal(sheet('a{background:url(../assets/cards/gone.webp)}'), 1);
  assert.equal(sheet('a{}@import"./b.css";'), 1, 'lost when sheets are joined');
  const page = (html) => { const { asks, strays, scripts } = pageAsks(html, 'tools/deck-AB.html'); return [[...strays, ...unanswered(asks, FILES)].length, scripts.length]; };
  assert.deepEqual(page('<!-- <img src="b.png"> --><link rel="icon" href="data:,"><a href="#x"></a><script type="module" src="../src/one-AB.js"></script><script>go()</script>'), [0, 1]);
  assert.deepEqual(page('<link rel="stylesheet" href="extra.css"><script type="module" src="lab.js"></script>'), [2, 0], 'a stylesheet or script that was not built in');
  assert.deepEqual(page('<style>a{background:url(../assets/gone.webp)}</style><script type="importmap">{}</script>'), [2, 0]);
});

const esbuild = await import('esbuild').then((m) => m, () => null);
test('a whole build stops, or passes, by what its modules ask for', { skip: !esbuild && 'esbuild is not installed' }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'everwake-asks-'));
  /** Builds src/main.js from `files`, and checks it as the site's builds do. */
  async function build(files) {
    for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
    const asked = siteAsks(esbuild.transform), asks = asked.bundle();
    const { metafile, outputFiles } = await esbuild.build({
      ...BUNDLE, absWorkingDir: root, entryPoints: ['src/main.js'], outfile: join(root, 'out/src/main.js'), write: false, logLevel: 'silent',
      plugins: [ownAddress(root, 'src', { read: asks.read })],
    });
    onlyOutput(metafile);
    asks.made(outputFiles.find((f) => f.path.endsWith('.js')).text);
    for (const f of outputFiles) { mkdirSync(dirname(f.path), { recursive: true }); writeFileSync(f.path, f.contents); }
    await asked.check(join(root, 'out'));
    return outputFiles.find((f) => f.path.endsWith('.js')).text;
  }
  try {
    const main = "import { b } from './b.js'; // not './gone.js'\nconst fs = () => import('node:fs'); b(fs); import('./late.js').then((m) => m.go());";
    const late = "export const go = () => fetch(new URL('../assets/' + 'a.webp', import.meta.url));";
    const good = { 'out/assets/a.webp': '', 'src/main.js': main, 'src/late.js': late, 'src/b.js': "export const b = () => {};\nexport const unused = () => new Worker(new URL('./w.js', import.meta.url));" };
    assert.ok(!(await build(good)).includes('w.js'), 'what this bundle leaves out is not asked for');
    for (const [text, why] of [
      ["export const b = (n) => import(`./${n}.js`);", /src\/b\.js: imports a module/],
      ["export const b = () => new Worker(new URL('./w.js', import.meta.url));", /src\/b\.js: asks for \.\/w\.js/],
      ["export const b = () => { const l = document.createElement('link'); l.href = './css/' + 'late.css'; };", /src\/b\.js: asks for \.\/css\/late\.css/],
      ["export const b = async () => { try { return await import('./gone.js'); } catch { return null; } };", /gone\.js/], // (no error to esbuild)
      ["import x from 'https://host/x.js'; export const b = x;", /host\/x\.js/],
      ["import { readFile } from 'node:fs'; export const b = readFile;", /node:fs/],
      ["import './b.css'; export const b = 1;", /One file was to be built/],
    ]) await assert.rejects(build({ ...good, 'src/b.css': 'a{}', 'src/b.js': text }), why, text);
    await assert.rejects(build({ ...good, 'src/late.js': late.replace('a.webp', 'z.webp') }), /src\/late\.js: asks for \.\.\/assets\/z\.webp/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
