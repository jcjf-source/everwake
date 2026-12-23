/** The printable before / after sheet uses the nine views in the review
 * page. Only called from the capture tool once the interactive shots exist. */
import {ink} from './marks.js';
import {designs} from './plans.js';

export async function renderBoard(s,path) {
  const size={w:2048,h:1276,mobile:false,dpr:1};
  await s.setViewport(size);
  const markup=`
    <div id="sheet" class="frame">
      <div class="mast">
        <div class="name">${ink('crest',74)}
          <div><small>Everwake · The Drowned Reach</small><h2>Lantern Isle</h2></div>
        </div>
        <div class="legend">Harbour studies <span>First landing &amp; restoration</span></div>
      </div>
      <div class="columns">${designs.map(d=>`
        <section>
          <div class="lead"><h2><b>${d.number}</b>${d.name}</h2><span>${d.short}</span></div>
          <figure><img src="views/${d.id}-ruins.webp" alt=""><figcaption>First landing</figcaption></figure>
          <figure><img src="views/${d.id}-lit.webp" alt=""><figcaption>Restored</figcaption></figure>
        </section>`).join('')}
      </div>
    </div>
    <style>
      #sheet{height:100vh;display:flex;flex-direction:column;padding:15px 28px 25px;
        background:radial-gradient(ellipse at 76% 0,#422a251c,transparent 50%),var(--stone)}
      .mast,.name,.columns,.legend,.lead{display:flex;align-items:center;gap:20px}
      .mast{justify-content:space-between;height:111px;border-bottom:1px solid #a7998349;padding:0 1px 14px}
      .name h2{font-size:54px;letter-spacing:.01em}
      .name small{font-size:20px;letter-spacing:.172em;color:#b8c6cb}
      .name svg{color:#e7c59d}
      .legend{color:#edd4af;font:400 32px var(--title);flex-direction:column;align-items:flex-end;gap:4px}
      .legend span{font:500 23px Alegreya;color:var(--ash)}
      .columns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;flex:1}
      .lead{height:105px;align-items:flex-start;flex-direction:column;gap:5px;padding-top:10px}
      .lead h2{font:400 36px var(--title);letter-spacing:.01em}
      .lead b{font-weight:400;color:#efb87b;display:inline-block;margin-right:18px}
      .lead span{color:#c7cfd0;font-size:23px}
      figure{position:relative;margin:0;box-shadow:0 6px 16px #0008;border:1px solid #738290}
      figure+figure{margin-top:18px;border-color:#b1825c}
      figure img{width:100%;height:auto;display:block}
      figcaption{position:absolute;bottom:0;left:0;padding:12px 19px;
        font:700 18px Alegreya;text-transform:uppercase;letter-spacing:.143em;color:#c6d6e2;background:#0a1017db}
      figure+figure figcaption{color:#ffca91}
    </style>`;
  await s.ev(`document.body.innerHTML=${JSON.stringify(markup)};Promise.all(Array.from(document.images,im=>im.decode())).then(()=>true)`);
  await s.frame();
  await s.screenshot(path);
}
