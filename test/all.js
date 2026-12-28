// Runs every test file at the same time and prints each one's output when it is done.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs');
Promise.all(fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && f !== 'all.js').map(f => new Promise(done => {
  const p = spawn(process.execPath, [path.join(__dirname, f)]); let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', c => { console.log('== ' + f + '\n' + out.trimEnd()); done(c); });
}))).then(r => process.exit(r.some(Boolean) ? 1 : 0));
