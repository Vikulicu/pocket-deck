// Rooms over real HTTP against a throwaway server: full games, cheating, dropped connections, restarts, bots, limits, and nothing secret in any message.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), FF = require('../src/games/fourfall.engine.js');
const root = path.join(__dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rooms-')); let fail = 0, base = '', srv, count = 0;
const check = (ok, what) => { count++; if (!ok) { fail++; console.log('FAILED ' + what); } }, wait = ms => new Promise(r => setTimeout(r, ms)), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const until = async (f, ms = 8000) => { for (let t = Date.now(); Date.now() - t < ms; await wait(15)) { const v = await f(); if (v) return v; } return null; };
async function up(env = {}, port = 0) {
  for (const f of ['server.js', 'parlor.html', 'online.js']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  srv = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT: port, ONLINE_AWAY: 1500, ONLINE_TURN: 60000, ONLINE_BEAT: 400, ONLINE_TICK: 100, ONLINE_QUIET: 100, ONLINE_BOT: 20, ...env } }); srv.stderr.on('data', d => { fail++; console.log('SERVER ' + d); });
  const p = await new Promise(r => srv.stdout.on('data', d => { const m = String(d).match(/pocket deck on (\d+)/); if (m) r(m[1]); })); base = 'http://127.0.0.1:' + p; return +p;
}
const down = () => new Promise(r => { srv.once('exit', r); srv.kill('SIGKILL'); });
const ids = [], raw = []; // every profile id, every byte the server sent about rooms
class Player {
  constructor(name, ip = '10.1.0.1') { this.name = name; this.ip = ip; this.id = 'secret' + name.padEnd(14, 'x') + ids.length + 'q'; ids.push(this.id); this.room = null; this.events = []; this.beats = 0; }
  h() { return { 'Content-Type': 'application/json', 'X-Forwarded-For': this.ip }; }
  async signup(account = true) { const o = { id: this.id, name: this.name, av: 'nona:a_fox', games: {}, saves: {}, upd: 1 }; await fetch(base + '/api/profile/' + this.id, { method: 'PUT', headers: this.h(), body: JSON.stringify(o) }); if (account) await fetch(base + '/api/account/register', { method: 'POST', headers: this.h(), body: JSON.stringify({ id: this.id, password: 'hunter22' }) }); return this; }
  async post(cmd, o = {}) { const r = await fetch(base + '/api/online/' + cmd + (cmd === 'hello' ? '' : '?s=' + this.s), { method: 'POST', headers: this.h(), body: JSON.stringify(o) }), t = await r.text(); raw.push(t); const j = JSON.parse(t); this.status = r.status; if ('room' in j) this.take(j.room); return j; }
  take(r) { if (!r || !this.room || r.code !== this.room.code || r.n >= this.room.n) this.room = r; }
  async hello() { const j = await this.post('hello', { id: this.id }); if (j.s) this.s = j.s; return j; }
  async listen(quiet) { // quiet: does not answer heartbeats, like a phone that is gone
    this.events = []; this.ctl = new AbortController(); const r = await fetch(base + '/api/online/events?s=' + this.s, { signal: this.ctl.signal, headers: { 'X-Forwarded-For': this.ip } }); this.head = r.headers; if (!r.ok) return r.status;
    this.live = (async () => { let b = ''; const dec = new TextDecoder(); try { for await (const c of r.body) { const t = dec.decode(c, { stream: true }); raw.push(t); b += t; let i; while ((i = b.indexOf('\n\n')) >= 0) { const m = b.slice(0, i); b = b.slice(i + 2); if (m.startsWith('event: hb')) { this.beats++; if (!quiet) this.post('ping').catch(() => {}); } else if (m.startsWith('data: ')) { const d = JSON.parse(m.slice(6)); this.events.push(d); if ('room' in d) this.take(d.room); if (d.t === 'closed') this.room = null; } } } } catch (e) {} this.over = true; })();
    await until(() => this.events.some(e => e.t === 'hello')); return 200;
  }
  drop() { this.ctl.abort(); }
  async on() { await this.hello(); await this.listen(); return this; }
  act(c, at) { return this.post('act', { c, at: at === undefined ? this.room.g.m.length : at }); }
}
const make = (n, ip) => Promise.all(Array.from({ length: n }, (_, i) => new Player('Pal' + ids.length + '_' + i, ip).signup().then(p => p.on())));
// plays until it is over; each move only when this player's own stream says it is their turn
async function play(ps, seed, stopAt = 99) {
  for (;;) { const p = await until(() => ps.find(p => p.room && p.room.phase === 'end') || ps.find(p => p.room && p.room.phase === 'play' && p.room.turn === p.room.me)); if (!p) throw Error('nobody can move'); if (p.room.phase === 'end') return; if (p.room.g.m.length >= stopAt) return;
    const g = p.room.g, r = await p.act(FF.think(g, 0, seed).c); if (r.err) throw Error('a legal move was refused: ' + r.err); }
}
const same = ps => until(() => ps.every(p => p.room && p.room.n === ps[0].room.n && eq(p.room.g, ps[0].room.g) && p.room.phase === ps[0].room.phase));
async function table(ps) { await ps[0].post('create', { game: 'fourfall' }); await ps[1].post('join', { code: ps[0].room.code.toLowerCase() }); await ps[0].post('ready', { on: 1 }); await ps[1].post('ready', { on: 1 }); await until(() => ps.every(p => p.room.phase === 'play')); }

const groups = {
  async games() { // four players in two rooms at once, two games each
    const all = await make(4), A = all.slice(0, 2), B = all.slice(2); await Promise.all([table(A), table(B)]);
    check(all[0].head.get('x-accel-buffering') === 'no' && all[0].head.get('content-type').startsWith('text/event-stream'), 'headers for nginx'); check(A[0].room.code !== B[0].room.code && eq(A.map(p => p.room.me), [0, 1]), 'two rooms, two seats');
    const first = A[0].room.g.t, gid = A[0].room.gid; await Promise.all([play(A, 1), play(B, 2)]); check(await same(A) && await same(B), 'both players end with the same state');
    for (const [a] of [A, B]) { const g = a.room.g; let r = FF.create(a === A[0] ? first : g.m.length % 2 ? (g.w === 3 ? 1 : g.w) : 1); if (a === A[0]) { for (const c of g.m) r = FF.drop(r, c); check(eq(r, g), 'the moves lead to the result'); } check(a.room.res.why === 'game' && a.room.score.reduce((x, y) => x + y) === (g.w < 3 ? 1 : 0), 'the winner gets a point'); }
    await A[1].post('ready', { on: 1 }); check(A[1].room.phase === 'end' && A[1].room.seats[1].ready, 'one rematch is not enough'); await A[0].post('ready', { on: 1 }); check(A[0].room.phase === 'play' && A[0].room.g.t === 3 - first && A[0].room.gid !== gid, 'the other one starts the rematch'); await play(A, 3); check(await same(A), 'rematch ends');
    await all[2].post('react', { e: 3 }); check(await until(() => all[3].events.some(e => e.t === 'react' && e.e === 3 && e.seat === 0)), 'reaction arrives'); check(!all[0].events.some(e => e.t === 'react'), 'reaction stays in the room'); check((await all[2].post('react', { e: 1 })).err === 'slow' && (await all[3].post('react', { e: 'hi' })).err === 'bad', 'no floods, no free text');
  },
  async cheating() {
    const [a, b, c] = await make(3); await table([a, b]); const t = a.room.turn === 0 ? a : b, o = t === a ? b : a, n = t.room.n, before = JSON.stringify(t.room.g);
    check((await o.act(3)).err === 'turn', 'out of turn'); for (const x of [-1, 7, 1.5, '3', null, {}, 1e9]) check((await t.act(x)).err === 'illegal', 'illegal lane ' + x); check((await t.act(3, 5)).err === 'illegal' && (await t.post('act', { c: 3 })).err === 'illegal', 'a move for another position');
    check((await c.post('act', { c: 3, at: 0 })).err === 'noroom', 'a stranger cannot move'); check((await t.post('claim')).err === 'early', 'no early claim'); for (const x of ['begin', '__proto__', 'constructor', 'toString']) check((await t.post(x)).err === 'bad', 'unknown command ' + x);
    check((await t.post('bot', { seat: 1, lv: 0 })).err === 'bad' && (await o.post('ready', { on: 1 })).err === 'bad' && (await t.post('create', { game: 'fourfall' })).err === 'busy', 'nothing else during a game'); check((await c.post('join', { code: a.room.code })).err === 'full', 'no third player'); check((await c.post('create', { game: '__proto__' })).err === 'bad' && (await c.post('create', { game: 'riffle' })).err === 'bad', 'only games for friends');
    await t.post('ping'); check(t.room.n === n && JSON.stringify(t.room.g) === before, 'none of it changed the game');
    // the same move sent twice counts once
    const r = await Promise.all([t.act(2, 0), t.act(2, 0)]); check(r.filter(x => !x.err).length === 1 && t.room.g.m.length === 1, 'a repeated move counts once');
    for (let i = 0; i < 5; i++) { const p = [a, b].find(p => p.room.turn === p.room.me); await p.act(2); await same([a, b]); } check((await [a, b].find(p => p.room.turn === p.room.me).act(2)).err === 'illegal', 'a full lane');
    // without an account, with a made up session, with rubbish
    const d = await new Player('NoAcc').signup(false); check((await d.hello()).err === 'account', 'an account is needed'); d.s = 'f'.repeat(36); await d.post('create', { game: 'fourfall' }); check(d.status === 403 && await d.listen() === 403, 'a made up session is refused'); const bad = await fetch(base + '/api/online/act?s=' + a.s, { method: 'POST', body: '{nope' }); check(bad.status === 400, 'rubbish is refused');
    for (let i = 0; i < 10; i++) await c.post('join', { code: 'QQQQQ' }); check((await c.post('join', { code: 'QQQQQ' })).err === 'slow', 'codes cannot be guessed through');
  },
  async dropping() {
    const [a, b] = await make(2); await table([a, b]); await play([a, b], 5, 5); await same([a, b]); const g = JSON.stringify(a.room.g), seat = b.room.me;
    b.drop(); check(await until(() => a.room.seats[seat].away > 0), 'the other one sees who is away'); check((await a.post('claim')).err === 'early', 'not before the time is up');
    // comes back in time with a new session, on the same seat
    b.room = null; b.events = []; await b.on(); check(b.room.me === seat && JSON.stringify(b.room.g) === g && await until(() => !a.room.seats[seat].away), 'back on the same seat with the same state'); await wait(1600); check((await a.post('claim')).err === 'early', 'coming back stops the clock');
    b.drop(); const t0 = Date.now(); await until(() => a.room.seats[seat].away > 0); await wait(a.room.claim); await until(async () => !(await a.post('claim')).err); check(Date.now() - t0 >= 1450 && a.room.phase === 'end' && a.room.res.why === 'claim' && a.room.res.w === a.room.me && a.room.score[a.room.me] === 1, 'the win can be claimed after the time away');
    await b.on(); check(b.room.phase === 'end' && b.room.res.why === 'claim', 'the other one finds the result'); // a phone that is simply gone: the connection stays open, the heartbeats stay unanswered
    const [c, d] = [new Player('Quiet1'), new Player('Quiet2')]; await c.signup(); await d.signup(); await c.on(); await d.hello(); await d.listen(true); await table([c, d]); check(await until(() => c.room.seats[1].away > 0, 5000), 'silence counts as away'); await d.post('ping'); check(await until(() => !c.room.seats[1].away), 'and an answer as back');
    await d.post('leave'); check(await until(() => c.room.phase === 'end') && c.room.res.why === 'left' && c.room.res.w === 0 && c.room.seats[1].gone && !('pub' in c.room.seats[1]) && d.room === null, 'leaving gives the win away'); check((await d.post('join', { code: c.room.code })).ok && d.room.phase === 'lobby' && d.room.me === 1, 'and the seat can be taken again');
    await c.post('leave'); await until(() => d.room.host === 1); check(d.room.host === 1 && d.room.seats[0] === null, 'the host passes on');
  },
  async bots() {
    const [a, b] = await make(2); await a.post('create', { game: 'fourfall' }); check((await a.post('bot', { seat: 0, lv: 0 })).err === 'bad' && (await a.post('bot', { seat: 1, lv: 9 })).err === 'bad' && (await a.post('bot', { seat: 'length', lv: 1 })).err === 'bad', 'bots only on free seats'); await a.post('bot', { seat: 1, lv: 2 }); const s = a.room.seats[1]; check(s.bot === 3 && !s.name && !s.pub, 'a bot is marked as one');
    await a.post('ready', { on: 1 }); check(a.room.phase === 'play', 'starts with a bot'); check((await b.post('join', { code: a.room.code })).err === 'started', 'nobody joins in the middle'); await play([a], 4); check(a.room.phase === 'end' && a.room.g.m.length >= 7, 'a full game against a bot');
    await b.post('join', { code: a.room.code }); check(b.room.me === 1 && await until(() => a.room.phase === 'lobby') && a.room.seats[1].pub && eq(a.room.score, [0, 0]), 'a friend takes the seat of the bot'); check((await b.post('bot', { seat: 0, lv: 0 })).err === 'bad', 'only the host sets bots');
  }
};
(async () => {
  try {
    let port = await up(); check((await fetch(base + '/?join=ABCDE')).status === 200, 'the share link opens the app');
    await Promise.all(Object.entries(groups).map(([n, f]) => f().catch(e => { fail++; console.log('FAILED ' + n + ' stopped: ' + e.stack.split('\n').slice(0, 3).join(' ')); })));
    // a restart in the middle of a game, without a chance to say goodbye
    const [a, b] = await make(2); await table([a, b]); await play([a, b], 9, 6); await same([a, b]); const g = JSON.stringify(a.room.g), code = a.room.code, pub = a.room.seats[0].pub; await wait(250); await down(); port = await up({ ONLINE_IDLE: 1200 }, port);
    await a.on(); await b.on(); check(a.room && a.room.code === code && JSON.stringify(b.room.g) === g && a.room.seats[0].pub === pub && a.room.me === 0 && b.room.me === 1, 'the game survives a restart'); await play([a, b], 9); check(await same([a, b]) && a.room.phase === 'end', 'and can be finished');
    check(await until(() => a.events.some(e => e.t === 'closed' && e.why === 'idle') && a.room === null, 4000), 'idle rooms close'); check((await b.post('ready', { on: 1 })).err === 'noroom', 'and are gone');
    // six friends behind one address, each busy: nobody is cut off; a stranger from there without a profile still is
    const six = await make(6, '10.9.9.9'); const st = (await Promise.all(six.map(async p => { const o = []; for (let i = 0; i < 90; i++) { await p.post('ping'); o.push(p.status); } return o; }))).flat(); check(st.length === 540 && st.every(x => x === 200), 'friends on one Wi-Fi are not limited together');
    const lone = []; for (let i = 0; i < 210; i++) lone.push((await fetch(base + '/nothing', { headers: { 'X-Forwarded-For': '10.8.8.8' } })).status); check(lone[150] === 404 && lone[209] === 429, 'the limit for one address still works'); const log = []; for (let i = 0; i < 205; i++) log.push((await fetch(base + '/api/account/none?id=' + six[1].id, { method: 'POST', body: '{}', headers: { 'X-Forwarded-For': '10.8.8.9' } })).status); check(log[204] === 429, 'a known profile does not lift the limit for account requests'); const s6 = []; for (let i = 0; i < 260; i++) { await six[0].post('ping'); s6.push(six[0].status); } check(s6.at(-1) === 429, 'one session has a limit too');
    // nothing secret in anything that was sent, nor in the public ids
    const text = raw.join('\n'); check(raw.length > 500 && !ids.some(i => text.includes(i)) && !text.includes('secret'), 'no message contains a profile id (' + raw.length + ' checked)'); check(!/hunter22|"hash"|"salt"/.test(text), 'no message contains account data');
    // the server runs without online.js as well
    await down(); fs.rmSync(path.join(dir, 'online.js')); srv = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT: port } }); await new Promise(r => srv.stdout.on('data', d => String(d).includes('pocket deck on') && r())); check((await fetch(base + '/api/lb?game=nona')).status === 200 && (await fetch(base + '/api/online/hello', { method: 'POST', body: '{}' })).status === 404, 'without online.js only online play is off');
  } catch (e) { fail++; console.log('FAILED stopped: ' + e.stack); }
  finally { await down(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log('online rooms: ' + (count - fail) + ' of ' + count + ' ok'); process.exit(fail ? 1 : 0);
})();
