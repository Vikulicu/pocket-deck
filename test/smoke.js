// Starts a throwaway server, opens every game on phone and desktop sizes, fails on any page error.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), PORT = 3999;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parlor-'));
  for (const f of ['server.js', 'parlor.html']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  const srv = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT } });
  let fail = 0; const b = await chromium.launch();
  try {
    await new Promise(r => srv.stdout.once('data', r));
    for (const [w, h] of [[360, 640], [412, 892], [1440, 810]]) {
      const p = await b.newPage({ viewport: { width: w, height: h } });
      p.on('pageerror', e => { fail++; console.log('PAGE ERROR', w, e.message); });
      await p.goto('http://127.0.0.1:' + PORT); await p.waitForTimeout(900);
      const ids = await p.evaluate('META.map(m=>m.id)');
      for (let i = 0; i < ids.length; i++) {
        await p.evaluate(i => { pos = i; layout(); }, i); await p.waitForTimeout(600);
        await p.click('#play'); await p.waitForTimeout(1500);
        const ok = await p.evaluate(id => active === id && !!loaded[id], ids[i]);
        if (!ok) fail++; console.log(w + 'x' + h, ids[i], ok ? 'ok' : 'FAILED');
        await p.evaluate('closeGame()'); await p.waitForTimeout(900);
      }
      await p.close();
    }
  } finally { await b.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(fail ? fail + ' problem(s)' : 'all good'); process.exit(fail ? 1 : 0);
})();
