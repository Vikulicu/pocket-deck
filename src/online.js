// Rooms for playing online with friends. No dependencies; everything is decided here, players only say what they want to do.
// build.js writes this file together with the rules it needs to online.js, which server.js loads. Without that file the server runs without online play.
// A player is known to others by a public id. The profile id works like a password: it comes in once, in the body of "hello",
// and is answered with a session key that lives in memory only. It must never be part of anything sent from here.
const fs = require('fs'), crypto = require('crypto');
const FF = require('./games/fourfall.engine.js');
const KE = require('./games/kicker.engine.js');
const TE = require('./games/tali.engine.js');

/* ---------- what a room needs to know about a game ----------
   turn: the seat to move, -1 when over. act: the state after what a seat asked for, or null if that is not allowed.
   over: {w: seat, -1 = draw} or null. view: what one seat may see (Fourfall has no secrets). left: who wins when a seat is given up, null = play on.
   auto: what happens by itself and after how long. States are never changed, only replaced, so a timer can tell whether it is still wanted.
   clock: a turn has a time limit, then pass is played. subs: a bot plays for people who are away or left. Otherwise the other one may claim the win. */
const deck = () => { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = crypto.randomInt(i + 1); [d[i], d[j]] = [d[j], d[i]]; } return d; };
const fair = () => crypto.randomInt(2 ** 32) / 2 ** 32, KINDS = ['tight', 'loose', 'aggressive'], STACK = 2000;
const kick = (g, ev, f) => { const T = structuredClone(g.T); f(T); return { T, k: g.k + 1, ev }; }; // k counts what happened, ev says what it was
const inGame = T => T.seats.map((s, i) => s.out || (T.h.phase === 'done' && !s.stack) ? -1 : i).filter(i => i >= 0);
const leader = T => T.seats.reduce((b, s, i) => s.stack > T.seats[b].stack ? i : b, 0);
const TABLES = {
  kicker: {
    seats: 4, min: 2, levels: 3, uniq: true, clock: true, subs: true,
    start: (first, r) => { const T = KE.newTable(r.seats.map(s => s ? STACK : 0)); KE.newHand(T, fair, deck()); return { T, k: 0, ev: { n: 1 } }; },
    turn: g => g.T.h.phase === 'act' ? g.T.h.cur : -1,
    act: (g, seat, o) => {
      if (g.T.h.phase !== 'act' || g.T.h.cur !== seat || o.at !== g.k || !['fold', 'check', 'call', 'raise'].includes(o.t) || (o.t === 'raise' && !Number.isInteger(o.to))) return null;
      const a = o.t === 'raise' ? { t: 'raise', to: o.to } : { t: o.t }; try { return kick(g, { i: seat, a, b: g.T.h.bet }, T => KE.act(T, a)); } catch (e) { return null; }
    },
    auto: g => {
      const h = g.T.h; if (h.phase === 'act') return null;
      if (h.phase === 'done') return { ms: h.result.shown ? 7000 : 3800, run: () => kick(g, { n: 1 }, T => KE.newHand(T, fair, deck())) };
      return { ms: g.ev.s ? 1900 : 1000, run: () => kick(g, { s: 1 }, T => KE.step(T)) };
    },
    over: (g, r) => { if (g.T.h.phase !== 'done') return null; const a = inGame(g.T); return a.length === 1 ? { w: a[0] } : a.some(i => r.seats[i] && r.seats[i].pub) ? null : { w: leader(g.T) }; },
    left: (g, i, r) => { const a = inGame(g.T), o = a.filter(x => x !== i); return o.length === 1 && a.length === 2 ? o[0] : o.some(x => r.seats[x].pub) ? null : leader(g.T); },
    pass: g => ({ t: KE.legal(g.T).check ? 'check' : 'fold', at: g.k }),
    bot: (g, lv) => ({ ...KE.decide(KE.view(g.T, g.T.h.cur), KINDS[lv], fair, 100), at: g.k }),
    view: (g, i) => ({ T: KE.seen(g.T, i), k: g.k, ev: g.ev })
  },
  // everything on the table is public; the next die is rolled only when the one before it is placed
  tali: {
    seats: 2, min: 2, levels: 3, left: (g, i) => 1 - i,
    start: first => TE.create(first + 1, crypto.randomInt(1, 7)),
    turn: g => g.w ? -1 : g.t - 1,
    act: (g, seat, o) => g.w || g.t - 1 !== seat || o.at !== g.n ? null : TE.place(g, o.c, crypto.randomInt(1, 7)),
    over: g => g.w ? { w: g.w === 3 ? -1 : g.w - 1 } : null,
    bot: (g, lv, seed) => ({ c: TE.think(g, lv, seed).c, at: g.n }),
    view: g => g
  },
  fourfall: {
    seats: 2, min: 2, levels: 3, left: (g, i) => 1 - i,
    start: first => FF.create(first + 1),
    turn: g => g.w ? -1 : g.t - 1,
    act: (g, seat, o) => g.w || g.t - 1 !== seat || o.at !== g.m.length ? null : FF.drop(g, o.c),
    over: g => g.w ? { w: g.w === 3 ? -1 : g.w - 1 } : null,
    // far less searching than in the browser: the server is small and other people are waiting
    bot: (g, lv, seed) => { const end = Date.now() + 40; return { c: FF.think(g, lv, seed, { nodes: 30000, go: () => Date.now() < end }).c, at: g.m.length }; },
    view: g => g
  }
};
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', FACES = 6;

module.exports = function online({ file, send, body, accOf, who, env = {} }) {
  const T = (k, d) => +env['ONLINE_' + k] || d; // tests run with shorter times
  const AWAY = T('AWAY', 60000), TURN = T('TURN', 120000), IDLE = T('IDLE', 30 * 60000), BEAT = T('BEAT', 20000), TICK = T('TICK', 5000), STALE = BEAT * 2.5, QUIET = T('QUIET', 4000), BOT = T('BOT', 900), CLOCK = T('CLOCK', 40000), PACE = T('PACE', 100) / 100; // CLOCK: a turn in poker, a quarter of it for somebody who let the last one run out
  const MAXROOMS = 200, MAXSESS = 400, PERMIN = 240;
  const rooms = new Map(), sess = new Map(), pubs = new Map(), at = new Map(); // code, session key, profile id -> public id, public id -> code
  const now = () => Date.now(), rnd = (n, abc = ABC) => Array.from({ length: n }, () => abc[crypto.randomInt(abc.length)]).join(''), ids = new Map(); // public id -> profile id

  /* ---------- kept on disk, so a restart loses nothing ---------- */
  let saving = null;
  const write = () => { clearTimeout(saving); saving = null; fs.writeFileSync(file + '.tmp', JSON.stringify({ v: 1, pubs: Object.fromEntries(pubs), rooms: [...rooms.values()] })); fs.renameSync(file + '.tmp', file); };
  const save = () => { if (!saving) saving = setTimeout(() => { try { write(); } catch (e) { console.error('online: could not save', e.message); } }, 120); };
  try {
    const o = JSON.parse(fs.readFileSync(file, 'utf8')); for (const [id, p] of Object.entries(o.pubs || {})) { pubs.set(id, p); ids.set(p, id); }
    // everybody is away until they are back, and nobody loses time to the restart
    for (const r of o.rooms || []) if (TABLES[r.game]) { rooms.set(r.code, r); r.turnAt = now(); for (const s of r.seats) if (s && s.pub) { at.set(s.pub, r.code); s.away = now(); s.sub = 0; } }
  } catch (e) { if (e.code !== 'ENOENT') console.error('online: could not read', e.message); }
  const stop = () => { if (saving) try { write(); } catch (e) {} };
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { stop(); process.exit(0); });

  const pubOf = id => { let p = pubs.get(id); if (!p) { p = rnd(12); pubs.set(id, p); ids.set(p, id); save(); } return p; };
  const roomOf = pub => rooms.get(at.get(pub)) || null, seatOf = (r, pub) => r.seats.findIndex(s => s && s.pub === pub), people = r => r.seats.filter(s => s && s.pub);
  const links = pub => [...sess.values()].filter(s => s.pub === pub && s.res), here = pub => links(pub).some(s => now() - s.seen < STALE);

  /* ---------- what a player sees ---------- */
  function view(r, pub) {
    const t = TABLES[r.game], me = seatOf(r, pub), turn = r.phase === 'play' ? t.turn(r.g) : -1, n = now();
    return {
      code: r.code, game: r.game, phase: r.phase, n: r.n, gid: r.gid, min: t.min, pals: r.pals, me, host: seatOf(r, r.host), score: r.score, res: r.res, turn, g: r.phase === 'lobby' ? null : t.view(r.g, me),
      seats: r.seats.map(s => !s ? null : s.gone ? { gone: 1, name: s.name, av: s.av } : s.pub ? { pub: s.pub, ...who(ids.get(s.pub)), ready: s.ready, away: s.away ? n - s.away : 0, sub: s.sub ? 1 : 0 } : { bot: s.bot + 1, ready: 1 }),
      // milliseconds until the win can be claimed, or null
      claim: claimIn(r, me),
      // milliseconds this turn still has, or null
      left: turn >= 0 && t.clock && r.seats[turn] && r.seats[turn].pub && !r.seats[turn].sub ? Math.max(0, until(r, turn) - n) : null
    };
  }
  const until = (r, i) => r.turnAt + (r.seats[i].slow ? CLOCK / 4 : CLOCK);
  function claimIn(r, me) {
    if (r.phase !== 'play' || me < 0 || TABLES[r.game].subs) return null; const n = now(), turn = TABLES[r.game].turn(r.g), o = [];
    r.seats.forEach((s, i) => { if (i === me || !s || !s.pub) return; if (s.away) o.push(s.away + AWAY - n); if (turn === i) o.push(r.turnAt + TURN - n); });
    return o.length ? Math.max(0, Math.min(...o)) : null;
  }
  const tell = (s, d) => { if (!s.res) return; if (s.res.writableLength > 200000) return s.res.destroy(); s.res.write('data: ' + JSON.stringify(d) + '\n\n'); };
  const every = (r, f) => people(r).forEach(p => links(p.pub).forEach(s => tell(s, f(p.pub))));
  const changed = r => { r.n++; save(); every(r, p => ({ t: 'room', room: view(r, p) })); };
  function close(r, why) { rooms.delete(r.code); for (const p of people(r)) at.delete(p.pub); every(r, () => ({ t: 'closed', why })); save(); }

  /* ---------- the course of a game ---------- */
  function begin(r) {
    const t = TABLES[r.game]; r.first = r.first === undefined ? crypto.randomInt(t.seats) : (r.first + 1) % t.seats;
    r.seats = r.seats.map(s => s && s.gone ? null : s); r.seats.forEach(s => { if (s) s.ready = s.sub = s.slow = 0; });
    Object.assign(r, { phase: 'play', g: t.start(r.first, r), gid: rnd(10), seed: crypto.randomInt(2 ** 31), res: null, turnAt: now(), pals: people(r).length }); changed(r); drive(r);
  }
  function finish(r, w, why) { r.phase = 'end'; r.res = { w, why }; if (w >= 0) r.score[w]++; r.seats.forEach(s => { if (s) s.ready = s.sub = 0; }); }
  function act(r, seat, o) {
    const t = TABLES[r.game], g = t.act(r.g, seat, o); if (!g) return false;
    put(r, g); return true;
  }
  function put(r, g) { r.g = g; r.turnAt = now(); const e = TABLES[r.game].over(g, r); if (e) finish(r, e.w, 'game'); changed(r); drive(r); }
  // Sets off whatever comes next without a person: a bot's move, the next card, the end of somebody's time. Waits while nobody is there to see it.
  function drive(r) {
    const there = () => people(r).some(p => !p.away); if (r.phase !== 'play' || !there()) return;
    const t = TABLES[r.game], g = r.g, later = (ms, f) => setTimeout(() => { if (rooms.get(r.code) === r && r.phase === 'play' && r.g === g && there()) f(); }, ms), a = t.auto && t.auto(g);
    if (a) return later(a.ms * PACE, () => put(r, a.run()));
    const i = t.turn(g), s = r.seats[i], bot = () => r.seats[i].sub || !r.seats[i].pub; if (!s) return;
    if (bot()) return later(BOT * (g.ev && g.ev.n ? 3 : 1), () => { if (bot()) act(r, i, t.bot(g, r.seats[i].bot || 0, r.seed)); });
    if (t.clock) later(until(r, i) - now(), () => { const p = r.seats[i]; if (bot() || now() < until(r, i) - 20) return; p.slow = 1; act(r, i, t.pass(g)); });
  }
  // back to the lobby: seats of people who left are free again
  function lobby(r) { r.phase = 'lobby'; r.g = null; r.res = null; r.seats = r.seats.map(s => s && s.gone ? null : s); r.seats.forEach(s => { if (s) s.ready = s.sub = 0; }); }
  function leave(r, pub) {
    const i = seatOf(r, pub), s = r.seats[i], rest = people(r).filter(p => p !== s); at.delete(pub);
    if (!rest.length) return close(r, 'empty');
    if (r.host === pub) r.host = rest[0].pub;
    if (r.phase === 'lobby') r.seats[i] = null; else { r.seats[i] = { gone: 1, ...who(ids.get(pub)) }; if (r.phase === 'play') { const w = TABLES[r.game].left(r.g, i, r); if (w !== null) finish(r, w, 'left'); } }
    changed(r); drive(r);
  }
  // leaves another room first. A running game has to be finished or left on purpose.
  function free(pub) { const r = roomOf(pub); if (!r) return true; if (r.phase === 'play') return false; leave(r, pub); return true; }

  const DO = {
    ping: () => ({}),
    create(s, o) {
      if (typeof o.game !== 'string' || !Object.hasOwn(TABLES, o.game)) return { err: 'bad' }; if (!free(s.pub)) return { err: 'busy' }; if (rooms.size >= MAXROOMS) return { err: 'crowded' };
      let code; do code = rnd(5); while (rooms.has(code)); const n = TABLES[o.game].seats, r = { code, game: o.game, host: s.pub, phase: 'lobby', n: 0, gid: '', score: Array(n).fill(0), res: null, g: null, seats: Array(n).fill(null), at: now(), turnAt: 0 };
      r.seats[0] = { pub: s.pub, ready: 0, away: 0 }; rooms.set(code, r); at.set(s.pub, code); changed(r); return {};
    },
    join(s, o) {
      const code = String(o.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), r = rooms.get(code);
      if (!r) { if (++s.wrong > 10) return { err: 'slow' }; return { err: 'nocode' }; } if (seatOf(r, s.pub) >= 0) return {};
      if (r.phase === 'play') return { err: people(r).length < r.seats.length ? 'started' : 'full' };
      let i = r.seats.findIndex(x => !x); if (i < 0) i = r.seats.findIndex(x => x.gone); if (i < 0) i = r.seats.findIndex(x => !x.pub); if (i < 0) return { err: 'full' };
      if (!free(s.pub)) return { err: 'busy' }; lobby(r); r.seats[i] = { pub: s.pub, ready: 0, away: here(s.pub) ? 0 : now() }; r.score = r.score.map(() => 0); at.set(s.pub, r.code); changed(r); return {};
    },
    leave(s, o, r) { leave(r, s.pub); return {}; },
    ready(s, o, r, i) {
      if (r.phase === 'play') return { err: 'bad' }; r.seats[i].ready = o.on ? 1 : 0;
      if (r.seats.filter(x => x && !x.gone).length >= TABLES[r.game].min && people(r).every(x => x.ready)) begin(r); else changed(r); return {};
    },
    bot(s, o, r) {
      const x = r.seats[o.seat]; if (r.host !== s.pub || r.phase === 'play' || !Number.isInteger(o.seat) || o.seat < 0 || o.seat >= r.seats.length || (x && x.pub)) return { err: 'bad' };
      if (o.lv !== null && !(Number.isInteger(o.lv) && o.lv >= 0 && o.lv < TABLES[r.game].levels)) return { err: 'bad' };
      if (o.lv !== null && TABLES[r.game].uniq && r.seats.some(y => y && y.bot === o.lv)) return { err: 'bad' };
      lobby(r); r.seats[o.seat] = o.lv === null ? null : { bot: o.lv }; r.score = r.score.map(() => 0); changed(r); return {};
    },
    back(s, o, r) { if (r.phase !== 'end') return { err: 'bad' }; lobby(r); changed(r); return {}; },
    act(s, o, r, i) { if (r.phase !== 'play') return { err: 'late' }; if (TABLES[r.game].turn(r.g) !== i) return { err: 'turn' }; if (!act(r, i, o)) return { err: 'illegal' }; if (r.seats[i]) r.seats[i].slow = 0; return {}; },
    claim(s, o, r, i) { if (claimIn(r, i) !== 0) return { err: 'early' }; finish(r, i, 'claim'); changed(r); return {}; },
    react(s, o, r, i) { if (!Number.isInteger(o.e) || o.e < 0 || o.e >= FACES) return { err: 'bad' }; if (now() - s.face < 1000) return { err: 'slow' }; s.face = now(); every(r, () => ({ t: 'react', seat: i, e: o.e })); return {}; }
  };
  const ROOMLESS = ['ping', 'create', 'join'];

  /* ---------- being there: an open connection that answered the last heartbeats ---------- */
  function back(pub) { const r = roomOf(pub), p = r && r.seats[seatOf(r, pub)]; if (!p || !p.away) return; const paused = people(r).every(x => x.away);
    p.away = 0; p.sub = 0; if (r.phase === 'play' && TABLES[r.game].clock && (paused || r.seats[TABLES[r.game].turn(r.g)] === p)) r.turnAt = now(); changed(r); if (paused || TABLES[r.game].subs) drive(r); }
  function gone(pub, since) {
    const r = roomOf(pub), p = r && r.seats[seatOf(r, pub)]; if (!p || p.away || here(pub)) return; p.away = since; save();
    // a short gap, like a reload, is not worth telling anyone
    setTimeout(() => { if (rooms.get(r.code) === r && p.away === since) { if (r.phase !== 'play') p.ready = 0; changed(r); } }, QUIET);
  }
  let beat = now(), minute = now();
  const timer = setInterval(() => {
    const n = now(), hb = n - beat >= BEAT; if (hb) beat = n; if (n - minute >= 60000) { minute = n; sess.forEach(s => { s.hits = 0; }); }
    for (const [k, s] of sess) { if (s.res && hb) s.res.write('event: hb\ndata: 1\n\n'); if (s.res && n - s.seen > STALE) gone(s.pub, s.seen); if (!s.res && n - s.seen > 10 * 60000) sess.delete(k); }
    for (const r of [...rooms.values()]) {
      if (n - r.at > IDLE) { close(r, 'idle'); continue; }
      // away for too long: a bot plays on for them until they are back, as long as somebody is there to play with
      if (r.phase === 'play' && TABLES[r.game].subs && people(r).some(p => !p.away)) { const l = people(r).filter(p => p.away && !p.sub && n - p.away >= AWAY); if (l.length) { l.forEach(p => { p.sub = 1; }); changed(r); drive(r); } }
    }
  }, TICK); timer.unref();

  function hello(req, res, o) {
    const id = String(o.id || ''); if (!accOf(id) || !who(id)) return send(res, 200, '{"err":"account"}');
    if (sess.size >= MAXSESS) for (const [k, s] of sess) if (!s.res) { sess.delete(k); break; } if (sess.size >= MAXSESS) return send(res, 200, '{"err":"crowded"}');
    const mine = [...sess].filter(x => x[1].id === id); if (mine.length >= 5) { const [k, s] = mine.sort((a, b) => a[1].seen - b[1].seen)[0]; sess.delete(k); if (s.res) s.res.end(); }
    const key = crypto.randomBytes(18).toString('hex'); sess.set(key, { id, pub: pubOf(id), res: null, seen: now(), hits: 0, wrong: 0, face: 0 }); send(res, 200, JSON.stringify({ ok: 1, s: key }));
  }
  function stream(req, res, s) {
    const old = s.res; res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', 'Access-Control-Allow-Origin': '*' });
    s.res = res; s.seen = now(); if (old) old.end(); res.on('error', () => {}); req.on('error', () => {});
    res.on('close', () => { if (s.res !== res) return; s.res = null; gone(s.pub, now()); });
    back(s.pub); const r = roomOf(s.pub); res.write('retry: 2000\n\n'); tell(s, { t: 'hello', me: { pub: s.pub, ...who(s.id) }, room: r ? view(r, s.pub) : null });
  }
  // Friends behind one address each have their own count: 0 = no session, 1 = may ask once more this minute, -1 = may not
  const known = u => { const s = sess.get(u.searchParams.get('s') || ''); return !s ? 0 : ++s.hits <= PERMIN ? 1 : -1; };
  function handle(req, res, u) {
    const cmd = u.pathname.slice('/api/online/'.length), s = sess.get(u.searchParams.get('s') || '');
    if (req.method === 'GET' && cmd === 'events') return s ? stream(req, res, s) : send(res, 403, '{"err":"session"}');
    if (req.method !== 'POST') return send(res, 404, '{}');
    body(req, o => {
      if (!o || typeof o !== 'object' || Array.isArray(o)) return send(res, 400, '{"err":"bad"}'); if (cmd === 'hello') return hello(req, res, o);
      if (!s) return send(res, 403, '{"err":"session"}'); if (!Object.hasOwn(DO, cmd)) return send(res, 404, '{"err":"bad"}');
      s.seen = now(); if (s.res) back(s.pub); let r = roomOf(s.pub); if (!r && !ROOMLESS.includes(cmd)) return send(res, 200, '{"err":"noroom","room":null}');
      if (r && cmd !== 'ping') r.at = now(); const a = DO[cmd](s, o, r, r ? seatOf(r, s.pub) : -1); r = roomOf(s.pub); if (r && cmd !== 'ping') r.at = now();
      send(res, 200, JSON.stringify(cmd === 'ping' ? { ok: 1 } : { ...(a.err ? a : { ok: 1 }), room: r ? view(r, s.pub) : null }));
    });
  }
  return { handle, known, stop, rooms, TABLES };
};
