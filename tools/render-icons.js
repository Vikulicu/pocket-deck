// Renders the models in tools/avatar-models.js to src/avatars/<name>.webp (256px).
// Run: node tools/render-icons.js [name ...] [--sheet file.png]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'src/avatars'), args = process.argv.slice(2), si = args.indexOf('--sheet');
const sheet = si >= 0 ? args.splice(si, 2)[1] : null, SIZE = 256, SS = 4, MAX = 600;
const page = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">import{AVATARS,studio}from'/tools/avatar-models.js';const shot=studio(${SIZE * SS});window.names=Object.keys(AVATARS);
window.render=n=>{let c=shot(n);for(let w=c.width/2;w>=${SIZE};w/=2){const d=document.createElement('canvas');d.width=d.height=w;const x=d.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,w,w);c=d}return c.toDataURL('image/webp',.88)}</script>`;
const srv = http.createServer((q, r) => {
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end(page); }
  const f = /^\/three\//.test(q.url) ? path.join(root, 'node_modules', q.url) : path.join(root, q.url);
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(f));
}).listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ready = async () => { const p = await b.newPage(); p.on('pageerror', e => { console.error(e.message); process.exitCode = 1; }); p.on('console', m => m.type() === 'error' && console.error(m.text())); await p.goto('http://127.0.0.1:' + srv.address().port); await p.waitForFunction('window.render', null, { timeout: 15000 }); return p; };
    const pages = await Promise.all([ready(), ready(), ready(), ready()]); // four at a time
    const all = await pages[0].evaluate('names'), names = args.length ? args : all, queue = names.slice(); fs.mkdirSync(out, { recursive: true });
    await Promise.all(pages.map(async p => { for (let n; (n = queue.shift());) fs.writeFileSync(path.join(out, n + '.webp'), Buffer.from((await p.evaluate(n => render(n), n)).split(',')[1], 'base64')); }));
    const kb = fs.readdirSync(out).reduce((t, f) => t + fs.statSync(path.join(out, f)).size, 0) / 1024;
    console.log(names.length + ' rendered, all avatars ' + kb.toFixed(0) + ' KB of ' + MAX); if (kb > MAX) process.exitCode = 1;
    if (sheet) { // cut to a circle, as in the app
      const q = await b.newPage({ viewport: { width: 1360, height: 200 }, deviceScaleFactor: 1 }), img = (n, s) => `<img width=${s} height=${s} src="data:image/webp;base64,${fs.readFileSync(path.join(out, n + '.webp')).toString('base64')}">`;
      await q.setContent('<style>body{margin:0;padding:20px;background:#232327;font:17px system-ui;color:#ddd;display:grid;grid-template-columns:repeat(3,1fr);gap:12px}div{background:#2c2c30;border-radius:26px;padding:20px 8px 14px;text-align:center}p{margin:0 0 10px;display:flex;gap:18px;justify-content:center;align-items:center}img{border-radius:50%}</style>'
        + names.map(n => `<div><p>${img(n, 256)}${img(n, 76)}${img(n, 38)}</p>${n[0].toUpperCase() + n.slice(1)}</div>`).join(''));
      await q.waitForTimeout(300); await q.screenshot({ path: sheet, fullPage: true });
    }
  } finally { await b.close(); srv.close(); }
});
