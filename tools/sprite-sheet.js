// Shows sprites from src/sprites.svg at 96, 48 and 24px on the tile colour. Run: node tools/sprite-sheet.js file.png [name ...]
const { chromium } = require('playwright'), all = require('./sprites.js')(), [file, ...only] = process.argv.slice(2);
if (!file) throw Error('give a file name for the sheet');
const names = only.length ? only : Object.keys(all), img = (n, s) => `<img width="${s}" height="${s}" src="${all[n]}">`;
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1500, height: 200 }, deviceScaleFactor: names.length > 12 ? 1 : 2 });
    await p.setContent('<style>body{margin:0;padding:24px;background:#232327;font:15px system-ui;color:#ddd;display:grid;grid-template-columns:repeat(' + Math.min(names.length, 7) + ',1fr);gap:10px}div{background:#2f2f34;border-radius:26px;padding:16px 4px 12px;text-align:center}p{margin:0 0 8px;display:flex;gap:10px;justify-content:center;align-items:center}</style>'
      + names.map(n => `<div><p>${img(n, 96)}${img(n, 48)}${img(n, 24)}</p>${n}</div>`).join(''));
    await p.screenshot({ path: file, fullPage: true });
  } finally { await b.close(); }
})();
