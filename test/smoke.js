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
// Plays Kicker, reloading in the middle of hands: the saved hand must come back unchanged and chips must add up.
async function kicker(b, hands, seat) {
  const p = await open(b, 412, 892, true), S = `JSON.parse(localStorage.getItem('kicker-1'))`; let reloads = 0, same = true, sums = true, n = 0;
  const enter = async () => { await p.evaluate(`openGame('kicker')`); await p.waitForFunction('loaded.kicker'); return p.frames().at(-1); };
  await p.evaluate(`localStorage.setItem('kicker-1', JSON.stringify({ cfg: { spd: 2, hap: 0, hint: 1 } }))`); let f = await enter();
  const sum = async () => p.evaluate(`(s => s.coins + s.T.seats.reduce((a, x) => a + x.stack + (s.T.h.phase === 'done' ? 0 : x.put), 0))(${S})`), ready = () => f.waitForFunction(`mode === 'acts' || mode === 'end'`, null, { timeout: 30000 });
  await ready(); await f.click('[data-e=sit]');
  for (let i = 0; i < 60 && n < hands; i++) {
    await p.waitForTimeout(120); await ready(); if (await sum() !== 16000) sums = false;
    if (i % 3 === seat) { const a = await p.evaluate(`JSON.stringify(${S}.T)`); await p.reload(); await p.waitForTimeout(500); f = await enter(); await ready(); const z = await p.evaluate(`JSON.stringify(${S}.T)`); if (a !== z) same = false; reloads++; }
    if (await f.evaluate('mode') === 'end') { n++; if (!await f.$('[data-e=next]')) break; if (n < hands) await f.click('[data-e=next]'); }
    else if (i % 5 === seat + 1 && await f.evaluate('L.raise')) { await f.click('#braise'); await p.waitForTimeout(500); await f.click('#rok'); }
    else await f.click('#bcall');
  }
  check(n > 0 && same, 'kicker table ' + (seat + 1) + ' resumes the same hand after ' + reloads + ' reloads, ' + n + ' hands'); check(sums, 'kicker chips add up');
  const left = await p.evaluate(`(s => s.coins + s.T.seats[0].stack)(${S})`); await ready(); await f.click('[data-e=leave]'); await p.waitForTimeout(300);
  check(await p.evaluate(`${S}.coins`) === left && await p.evaluate(`${S}.T`) === null, 'kicker stack comes along when leaving');
  await p.context().close();
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parlor-'));
  for (const f of ['server.js', 'parlor.html']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  const srv = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT } }), gone = new Promise(r => srv.once('exit', r));
  const b = await chromium.launch();
  try {
    await new Promise(r => srv.stdout.once('data', r));
    await Promise.all([games(b, 360, 640), games(b, 412, 892), games(b, 1440, 810), safeTop(b, 412, 892), kicker(b, 2, 0), kicker(b, 2, 1), kicker(b, 2, 2)]);
  } finally { await b.close(); srv.kill(); await gone; fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log(fail ? fail + ' problem(s)' : 'all good'); process.exit(fail ? 1 : 0);
})();
