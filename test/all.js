// Runs every test file at the same time and prints each one's output when it is done.
// online.js checks short time limits, so on a small machine it runs first and alone: the bot games would take all its time.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
const run = f => new Promise(done => {
  const p = spawn(process.execPath, [path.join(__dirname, f)]); let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', c => { console.log('== ' + f + '\n' + out.trimEnd()); done(c); });
});
(async () => {
  const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'all.js'), first = os.availableParallelism() < 8 ? ['online.js'] : [];
  const r = await Promise.all(first.map(run)); r.push(...await Promise.all(files.filter(f => !first.includes(f)).map(run)));
  process.exit(r.some(Boolean) ? 1 : 0);
})();
