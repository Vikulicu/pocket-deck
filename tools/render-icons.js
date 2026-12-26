// Renders the models in tools/icon-models.js to src/icons/<name>.webp (256px, transparent).
// Run: node tools/render-icons.js [name ...] [--sheet file.png]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'src/icons'), args = process.argv.slice(2), si = args.indexOf('--sheet');
const sheet = si >= 0 ? args.splice(si, 2)[1] : null, SIZE = 256, SS = 4;
const page = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">import{ICONS,studio}from'/tools/icon-models.js';const shot=studio(${SIZE * SS});window.names=Object.keys(ICONS);
window.render=n=>{let c=shot(n);for(let w=c.width/2;w>=${SIZE};w/=2){const d=document.createElement('canvas');d.width=d.height=w;const x=d.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,w,w);c=d}return c.toDataURL('image/webp',.88)}</script>`;
const srv = http.createServer((q, r) => {
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end(page); }
  const f = /^\/(three|@fontsource)\//.test(q.url) ? path.join(root, 'node_modules', q.url) : path.join(root, q.url);
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(f));
}).listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ready = async () => { const p = await b.newPage(); p.on('pageerror', e => { console.error(e.message); process.exitCode = 1; }); p.on('console', m => m.type() === 'error' && console.error(m.text())); await p.goto('http://127.0.0.1:' + srv.address().port); await p.waitForFunction('window.render', null, { timeout: 15000 }); return p; };
    const pages = await Promise.all([ready(), ready(), ready(), ready()]), p = pages[0]; // four at a time
    
    const all = await p.evaluate('names'), names = args.length ? args : all; fs.mkdirSync(out, { recursive: true });
    const queue = names.slice(); await Promise.all(pages.map(async p => { for (let n; (n = queue.shift());) { const d = Buffer.from((await p.evaluate(n => render(n), n)).split(',')[1], 'base64'); fs.writeFileSync(path.join(out, n + '.webp'), d); console.log(n, (d.length / 1024).toFixed(1) + ' KB'); } }));
    const files = fs.readdirSync(out), total = files.reduce((t, f) => t + fs.statSync(path.join(out, f)).size, 0);
    console.log('all icons', (total / 1024).toFixed(0) + ' KB of 700');
    if (sheet) {
      const q = await b.newPage({ viewport: { width: names.length > 3 ? 1300 : 900, height: 200 }, deviceScaleFactor: 2 }), src = n => 'data:image/webp;base64,' + fs.readFileSync(path.join(out, n + '.webp')).toString('base64');
      await q.setContent('<style>body{margin:0;padding:24px;background:#232327;font:17px system-ui;color:#ddd;display:grid;grid-template-columns:repeat('+Math.min(names.length,8)+',1fr);gap:14px}div{background:#2f2f34;border-radius:26px;padding:24px 8px 18px;text-align:center}img{display:block;margin:0 auto 12px}p{margin:0;display:flex;gap:16px;justify-content:center;align-items:center}p img{margin:0}</style>'
        + names.map(n => `<div><img width=110 height=110 src="${src(n)}"><p>${n[0].toUpperCase() + n.slice(1)}<img width=40 src="${src(n)}"><img width=20 src="${src(n)}"></p></div>`).join(''));
      await q.waitForTimeout(300); await q.screenshot({ path: sheet, fullPage: true });
    }
  } finally { await b.close(); srv.close(); }
});
