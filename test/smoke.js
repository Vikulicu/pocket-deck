// Starts a throwaway server, opens every game on phone and desktop sizes (side by side), fails on any page error.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), PORT = 3999;
let fail = 0;
const check = (ok, what) => { if (!ok) fail++; console.log(what, ok ? 'ok' : 'FAILED'); };
async function open(b, w, h, touch) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }), p = await c.newPage();
  p.on('pageerror', e => { fail++; console.log('PAGE ERROR', w, e.message); });
  await p.goto('http://127.0.0.1:' + PORT); await p.waitForTimeout(900);
  return p;
}
async function games(b, w, h) {
  const p = await open(b, w, h, false), ids = await p.evaluate('META.map(m=>m.id)');
  check(await p.evaluate('safe.top') === 0, w + 'x' + h + ' desktop keeps its top');
  for (let i = 0; i < ids.length; i++) {
    await p.evaluate(i => { pos = i; layout(); }, i); await p.waitForTimeout(600);
    await p.click('#play'); await p.waitForTimeout(1500);
    check(await p.evaluate(id => active === id && !!loaded[id], ids[i]), w + 'x' + h + ' ' + ids[i]);
    await p.evaluate('closeGame()'); await p.waitForTimeout(900);
  }
  await p.context().close();
}
// The camera inset has to reach the shell and every running game, live.
async function safeTop(b, w, h) {
  const p = await open(b, w, h, true), ids = await p.evaluate('META.map(m=>m.id)'), tag = w + 'x' + h + ' safe-top ';
  for (const id of ids) await p.evaluate(id => mkFrame(id), id);
  await p.waitForFunction(n => Object.keys(loaded).length === n, ids.length);
  const read = async () => { const o = [await p.evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--safe-top')`)];
    for (const f of p.frames().slice(1)) o.push(await f.evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--safe-top')`)); return o; };
  const all = (a, v) => a.length === ids.length + 1 && a.every(x => x.trim() === v);
  check(all(await read(), '6px'), tag + 'windowed');
  await p.click('#bfs'); await p.waitForTimeout(500);
  check(await p.evaluate('!!document.fullscreenElement') && all(await read(), '36px'), tag + 'fullscreen');
  await p.evaluate(() => { document.getElementById('sp').style.height = '48px'; }); await p.waitForTimeout(300);
  check(all(await read(), '48px'), tag + 'bigger inset');
  await p.evaluate(() => { document.getElementById('sp').style.height = ''; return document.exitFullscreen(); }); await p.waitForTimeout(500);
  check(all(await read(), '6px'), tag + 'back to windowed');
  await p.context().close();
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parlor-'));
  for (const f of ['server.js', 'parlor.html']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  const srv = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT } }), gone = new Promise(r => srv.once('exit', r));
  const b = await chromium.launch();
  try {
    await new Promise(r => srv.stdout.once('data', r));
    await Promise.all([games(b, 360, 640), games(b, 412, 892), games(b, 1440, 810), safeTop(b, 412, 892)]);
  } finally { await b.close(); srv.kill(); await gone; fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log(fail ? fail + ' problem(s)' : 'all good'); process.exit(fail ? 1 : 0);
})();
