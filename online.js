// Built by build.js from src/online.js and src/games/*.engine.js. Do not edit.
// Rooms for playing online with friends. No dependencies; everything is decided here, players only say what they want to do.
// build.js writes this file together with the rules it needs to online.js, which server.js loads. Without that file the server runs without online play.
// A player is known to others by a public id. The profile id works like a password: it comes in once, in the body of "hello",
// and is answered with a session key that lives in memory only. It must never be part of anything sent from here.
const fs = require('fs'), crypto = require('crypto');
const FF = (() => { const module = { exports: {} };
/* Fourfall: rules and bots as pure functions. No page, no clock, no Math.random in here.
   Both are plain functions without outside references, so the page can put their source into a web worker. */

/* ---------- rules: a state and a column go in, a new state or null comes out ----------
   b: 42 cells, row by row from the bottom, 0 empty, 1 or 2 the player. m: every move so far as a column.
   t: whose turn it is. w: 0 running, 1 or 2 the winner, 3 a draw. l: the cells of the winning line(s). */
function FourfallRules() {
  const W = 7, H = 6, DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  const create = first => ({ b: Array(W * H).fill(0), m: [], t: first === 2 ? 2 : 1, w: 0, l: [] });
  // the free cell a disc would land in, or -1
  function land(g, c) { if (!Number.isInteger(c) || c < 0 || c >= W) return -1; for (let r = 0; r < H; r++) if (!g.b[r * W + c]) return r * W + c; return -1; }
  // every cell that is part of a line of four or more through cell i
  function line(b, i) {
    const p = b[i], out = [i], x = i % W, y = i / W | 0;
    for (const [dx, dy] of DIRS) {
      const run = []; for (const s of [1, -1]) for (let c = x + s * dx, r = y + s * dy; c >= 0 && c < W && r >= 0 && r < H && b[r * W + c] === p; c += s * dx, r += s * dy) run.push(r * W + c);
      if (run.length >= 3) out.push(...run);
    }
    return out.length > 1 ? out.sort((a, c) => a - c) : [];
  }
  function drop(g, c) {
    const i = g.w ? -1 : land(g, c); if (i < 0) return null;
    const b = g.b.slice(), m = g.m.concat(c); b[i] = g.t; const l = line(b, i);
    return { b, m, t: 3 - g.t, w: l.length ? g.t : m.length === W * H ? 3 : 0, l };
  }
  // the same position with the players swapped: online everybody sees themselves as player 1
  const flip = g => ({ ...g, b: g.b.map(p => p && 3 - p), t: 3 - g.t, w: g.w === 1 || g.w === 2 ? 3 - g.w : g.w });
  return { W, H, create, land, drop, flip };
}

/* ---------- bots: a position, a level and a seed go in, a column comes out ----------
   The same input gives the same column, so a bot that was interrupted answers the same way again
   (unless lim.go, the caller's clock, cuts the search short). */
function FourfallBot(FR) {
  const W = FR.W, H = FR.H, N = W * H, WIN = 10000, ORDER = [3, 2, 4, 1, 5, 0, 6];
  // depth in plies, positions looked at, and how much taste (0 to noise points for a cell) blurs the judgement
  const LEVELS = [{ name: 'Easy' }, { name: 'Medium', depth: 4, nodes: 60000, noise: 5 }, { name: 'Hard', depth: N, nodes: 500000, noise: 1.5 }];
  const LINES = [], KIND = [], AT = Array.from({ length: N }, () => []); // KIND: 0 across, 1 upright, 2 diagonal
  [[1, 0, 0], [0, 1, 1], [1, 1, 2], [1, -1, 2]].forEach(([dx, dy, kind]) => {
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const x = c + 3 * dx, y = r + 3 * dy; if (x >= W || y < 0 || y >= H) continue; const l = [0, 1, 2, 3].map(k => (r + k * dy) * W + c + k * dx); l.forEach(i => AT[i].push(LINES.length)); LINES.push(l); KIND.push(kind); }
  });
  // mulberry32 as a generator function
  const dice = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // a line with discs of both is worth nothing, otherwise more the fuller it is
  const V = [0, 1, 5, 18, 18], VAL = new Int16Array(25); for (let i = 1; i < 5; i++) { VAL[i * 5] = V[i]; VAL[i] = -V[i]; }

  // A position with everything the search needs kept up to date. Score is from player 1's side.
  function board(g, noise, rnd) {
    const b = Int8Array.from(g.b), h = new Int8Array(W), cnt = [null, new Int8Array(LINES.length), new Int8Array(LINES.length)], taste = [];
    for (let i = 0; i < N; i++) taste.push(3 - Math.abs(3 - i % W) + noise * rnd());
    const s = { b, h, n: 0, score: 0, k1: 0, k2: 0 }, [, one, two] = cnt;
    const count = (i, p, d) => { const a = AT[i], c = cnt[p]; let v = 0; for (let j = 0; j < a.length; j++) { const l = a[j]; v -= VAL[one[l] * 5 + two[l]]; c[l] += d; v += VAL[one[l] * 5 + two[l]]; } s.score += v + (p === 1 ? d : -d) * taste[i]; const z = (p - 1) * N + i; s.k1 ^= Z1[z]; s.k2 ^= Z2[z]; };
    s.put = (c, p) => { const i = h[c]++ * W + c; b[i] = p; s.n++; count(i, p, 1); };
    s.take = (c, p) => { const i = --h[c] * W + c; b[i] = 0; s.n--; count(i, p, -1); };
    // would p complete a line in this empty cell?
    s.wins = (i, p) => { const a = AT[i], c = cnt[p]; for (let j = 0; j < a.length; j++) if (c[a[j]] === 3) return true; return false; };
    // the kinds of line p would complete there
    s.kinds = (i, p) => AT[i].filter(l => cnt[p][l] === 3).map(l => KIND[l]);
    // Lines with three discs and a gap that cannot be filled yet decide the endgame. The player who made the first
    // move of the game gets the 1st, 3rd and 5th row when the board fills up, the other one the even rows.
    s.late = () => { let v = 0; for (let l = 0; l < LINES.length; l++) { const p = one[l] === 3 && !two[l] ? 1 : two[l] === 3 && !one[l] ? 2 : 0; if (!p) continue; const q = LINES[l], i = !b[q[0]] ? q[0] : !b[q[1]] ? q[1] : !b[q[2]] ? q[2] : q[3], r = i / W | 0; if (r > h[i % W] && (r % 2 === 0) === (p === s.first)) v += p === 1 ? 22 : -22; } return v; };
    s.first = g.m.length % 2 ? 3 - g.t : g.t;
    g.b.forEach((p, i) => { if (p) { h[i % W]++; s.n++; count(i, p, 1); } });
    return s;
  }
  const zr = dice(20260), Z1 = Int32Array.from({ length: 2 * N }, () => zr() * 4294967296 | 0), Z2 = Int32Array.from({ length: 2 * N }, () => zr() * 4294967296 | 0);

  /* ---------- Medium and Hard: alpha-beta, one ply deeper each round, best move of the last round first ---------- */
  const BITS = 18, tKey = [], TT = {};
  function search(g, L, seed, lim) {
    const s = board(g, L.noise, dice(seed)), max = lim.nodes || L.nodes, go = lim.go || (() => true); let nodes = 0, stop = false;
    if (!TT.key) Object.assign(TT, { key: new Int32Array(1 << BITS), val: new Float32Array(1 << BITS), inf: new Int16Array(1 << BITS) }); else TT.inf.fill(0); // inf: depth, kind of bound and best column, 0 = free
    const top = 1 << BITS - 1;
    // Value for the player to move. A win counts more the sooner it comes, a loss less the later.
    function value(p, depth, alpha, beta) {
      if (++nodes >= max || ((nodes & 2047) === 0 && !go())) { stop = true; return 0; }
      if (s.n === N) return 0;
      const h = s.h, q = 3 - p; let must = -1;
      for (let c = 0; c < W; c++) if (h[c] < H && s.wins(h[c] * W + c, p)) return WIN - s.n;
      for (let c = 0; c < W; c++) if (h[c] < H && s.wins(h[c] * W + c, q)) { if (must >= 0) return s.n + 1 - WIN; must = c; }
      if (depth <= 0 && must < 0) { const v = s.score + s.late(); return p === 1 ? v : -v; }
      const slot = (s.k1 ^ (p === 2 ? 0x5bd1e995 : 0)) >>> 0 & (1 << BITS) - 1, inf = TT.inf[slot], hit = inf && TT.key[slot] === s.k2; let first = -1;
      if (hit) { first = (inf & 7); const v = TT.val[slot], kind = inf >> 3 & 3; if (inf >> 5 >= depth + 1 && (kind === 1 || (kind === 2 && v >= beta) || (kind === 3 && v <= alpha))) return v; }
      const a0 = alpha; let best = -Infinity, bc = 0;
      for (let j = -1; j < W; j++) {
        const c = must >= 0 ? must : j < 0 ? first : ORDER[j]; if (must < 0 && (c < 0 || (j >= 0 && c === first))) continue; if (h[c] >= H) continue;
        let v;
        if (h[c] + 1 < H && s.wins((h[c] + 1) * W + c, q)) v = s.n + 1 - WIN; // opens a win for the other side
        else { s.put(c, p); v = -value(q, must >= 0 ? depth : depth - 1, -beta, -alpha); s.take(c, p); if (stop) return 0; }
        if (v > best) { best = v; bc = c; if (v > alpha) alpha = v; if (alpha >= beta) break; }
        if (must >= 0) break;
      }
      if (nodes < max) { TT.key[slot] = s.k2; TT.val[slot] = best; TT.inf[slot] = Math.max(1, Math.min(63, depth + 1)) << 5 | (best <= a0 ? 3 : best >= beta ? 2 : 1) << 3 | bc; }
      return best;
    }
    const p = g.t, q = 3 - p, root = ORDER.filter(c => s.h[c] < H); let pick = root[0], val = 0, depth = 0;
    const own = root.find(c => s.wins(s.h[c] * W + c, p)); if (own !== undefined) return { c: own, depth: 1, nodes, v: WIN - s.n };
    const danger = root.find(c => s.wins(s.h[c] * W + c, q)); if (danger !== undefined) return { c: danger, depth: 1, nodes, v: 0 };
    for (let d = 1; d <= Math.min(L.depth, N - s.n) && !stop; d++) {
      let a = -Infinity, bc = -1;
      for (const c of root) {
        s.put(c, p); const v = -value(q, d - 1, -Infinity, -a); s.take(c, p); if (stop) break;
        if (v > a) { a = v; bc = c; }
      }
      if (bc < 0) break; // out of time before the first column was done: the last full round counts
      pick = bc; val = a; if (!stop) depth = d; root.splice(root.indexOf(bc), 1); root.unshift(bc);
      if (Math.abs(a) > WIN / 2) break; // decided: looking further changes nothing
    }
    return { c: pick, depth, nodes, v: val };
  }

  /* ---------- Easy plays like a beginner: it looks one move ahead and does not see everything ----------
     Upright and level lines catch the eye, diagonals often do not. What it misses, it plays past. */
  const EYE = { win: [.95, .97, .8], block: [.85, .93, .5], under: [.6, .7, .3] };
  function human(g, seed) {
    const rnd = dice(seed), s = board(g, 7, rnd), p = g.t, q = 3 - p, h = s.h, cols = ORDER.filter(c => h[c] < H), cell = c => h[c] * W + c;
    const sees = (i, who, eye) => s.kinds(i, who).some(k => rnd() < eye[k]);
    let missed = []; const look = (who, eye) => { for (const c of cols) if (s.wins(cell(c), who)) { if (sees(cell(c), who, eye)) return c; missed.push(c); } return -1; };
    let c = look(p, EYE.win); if (c < 0) c = look(q, EYE.block); if (c >= 0) return { c };
    let best = -Infinity, pick = cols[0]; if (missed.length >= cols.length) missed = [];
    for (const c of cols) { if (missed.includes(c)) continue; const above = cell(c) + W, bad = above < N && s.wins(above, q) && sees(above, q, EYE.under);
      s.put(c, p); const v = (p === 1 ? s.score : -s.score) - (bad ? 1000 : 0); s.take(c, p); if (v > best) { best = v; pick = c; } }
    return { c: pick };
  }
  // lim: { nodes, go() } to search less than the level would; go returns false when time is up
  const think = (g, lv, seed, lim) => { seed = (seed + Math.imul(g.m.length + 1, 0x9E3779B1)) >>> 0; return lv ? search(g, LEVELS[lv], seed, lim || {}) : human(g, seed); };
  return { LEVELS, think };
}

/* ---------- pay: only against bots, more for stronger ones, up to CAP xp a day ---------- */
const FourfallPay = (() => {
  const CAP = 600, WINS = [15, 60, 180], DRAWS = [5, 20, 60], LOSSES = [0, 3, 8];
  // xp for a finished game of player me; losing on purpose in a few moves pays nothing
  const reward = (g, lv, me) => !g.w ? 0 : g.w === me ? WINS[lv] : g.w === 3 ? DRAWS[lv] : g.b.filter(p => p === me).length < 8 ? 0 : LOSSES[lv];
  // Against a friend, me won, drew (3) or lost: little, because two people could just let each other win. Nothing when it stopped before anyone could have won.
  const CAPF = 100, friend = (g, w, me) => g.m.length < 7 ? 0 : w === me ? 20 : w === 3 ? 10 : g.b.filter(p => p === me).length < 6 ? 0 : 5;
  const left = (day, today, cap = CAP) => cap - (day.d === today ? day.xp : 0);
  // day: { d: local date, xp: paid on it }
  function pay(day, today, xp, cap = CAP) { const n = Math.max(0, Math.min(xp, left(day, today, cap))); return { xp: n, coins: n * 2, day: { d: today, xp: cap - left(day, today, cap) + n } }; }
  return { CAP, CAPF, WINS, reward, friend, left, pay };
})();

const FR = FourfallRules(), FB = FourfallBot(FR);
if (typeof module !== 'undefined') module.exports = { ...FR, ...FB, ...FourfallPay };

return module.exports; })();

/* ---------- what a room needs to know about a game ----------
   turn: the seat to move, -1 when over. act: the state after what a seat asked for, or null if that is not allowed.
   over: {w: seat, -1 = draw} or null. view: what one seat may see (Fourfall has no secrets). */
const TABLES = {
  fourfall: {
    seats: 2, levels: 3,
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
  const AWAY = T('AWAY', 60000), TURN = T('TURN', 120000), IDLE = T('IDLE', 30 * 60000), BEAT = T('BEAT', 20000), TICK = T('TICK', 5000), STALE = BEAT * 2.5, QUIET = T('QUIET', 4000), BOT = T('BOT', 900);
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
    for (const r of o.rooms || []) if (TABLES[r.game]) { rooms.set(r.code, r); r.turnAt = now(); for (const s of r.seats) if (s && s.pub) { at.set(s.pub, r.code); s.away = now(); } setTimeout(() => botTurn(r), 1000); }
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
      code: r.code, game: r.game, phase: r.phase, n: r.n, gid: r.gid, me, host: seatOf(r, r.host), score: r.score, res: r.res, turn, g: r.phase === 'lobby' ? null : t.view(r.g, me),
      seats: r.seats.map(s => !s ? null : s.gone ? { gone: 1, name: s.name, av: s.av } : s.pub ? { pub: s.pub, ...who(ids.get(s.pub)), ready: s.ready, away: s.away ? n - s.away : 0 } : { bot: s.bot + 1, ready: 1 }),
      // milliseconds until the win can be claimed, or null
      claim: claimIn(r, me)
    };
  }
  function claimIn(r, me) {
    if (r.phase !== 'play' || me < 0) return null; const n = now(), turn = TABLES[r.game].turn(r.g), o = [];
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
    Object.assign(r, { phase: 'play', g: t.start(r.first), gid: rnd(10), seed: crypto.randomInt(2 ** 31), res: null, turnAt: now() }); r.seats.forEach(s => { s.ready = 0; }); changed(r); botTurn(r);
  }
  function finish(r, w, why) { r.phase = 'end'; r.res = { w, why }; if (w >= 0) r.score[w]++; r.seats.forEach(s => { s.ready = 0; }); }
  function act(r, seat, o) {
    const t = TABLES[r.game], g = t.act(r.g, seat, o); if (!g) return false;
    r.g = g; r.turnAt = now(); const e = t.over(g); if (e) finish(r, e.w, 'game'); changed(r); if (!e) botTurn(r); return true;
  }
  function botTurn(r) {
    if (r.phase !== 'play') return; const t = TABLES[r.game], i = t.turn(r.g), s = r.seats[i]; if (!s || s.pub || s.gone) return;
    const g = r.g; setTimeout(() => { if (rooms.get(r.code) === r && r.phase === 'play' && r.g === g) act(r, i, t.bot(g, s.bot, r.seed)); }, BOT);
  }
  // back to the lobby: seats of people who left are free again
  function lobby(r) { r.phase = 'lobby'; r.g = null; r.res = null; r.seats = r.seats.map(s => s && s.gone ? null : s); r.seats.forEach(s => { if (s) s.ready = 0; }); }
  function leave(r, pub) {
    const i = seatOf(r, pub), s = r.seats[i], rest = people(r).filter(p => p !== s); at.delete(pub);
    if (!rest.length) return close(r, 'empty');
    if (r.host === pub) r.host = rest[0].pub;
    if (r.phase === 'lobby') r.seats[i] = null; else { r.seats[i] = { gone: 1, ...who(ids.get(pub)) }; if (r.phase === 'play') finish(r, seatOf(r, rest[0].pub), 'left'); }
    changed(r);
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
      if (r.seats.every(x => x && !x.gone && (!x.pub || x.ready))) begin(r); else changed(r); return {};
    },
    bot(s, o, r) {
      const x = r.seats[o.seat]; if (r.host !== s.pub || r.phase === 'play' || !Number.isInteger(o.seat) || o.seat < 0 || o.seat >= r.seats.length || (x && x.pub)) return { err: 'bad' };
      if (o.lv !== null && !(Number.isInteger(o.lv) && o.lv >= 0 && o.lv < TABLES[r.game].levels)) return { err: 'bad' };
      lobby(r); r.seats[o.seat] = o.lv === null ? null : { bot: o.lv }; r.score = r.score.map(() => 0); changed(r); return {};
    },
    back(s, o, r) { if (r.phase !== 'end') return { err: 'bad' }; lobby(r); changed(r); return {}; },
    act(s, o, r, i) { if (r.phase !== 'play') return { err: 'late' }; if (TABLES[r.game].turn(r.g) !== i) return { err: 'turn' }; return act(r, i, o) ? {} : { err: 'illegal' }; },
    claim(s, o, r, i) { if (claimIn(r, i) !== 0) return { err: 'early' }; finish(r, i, 'claim'); changed(r); return {}; },
    react(s, o, r, i) { if (!Number.isInteger(o.e) || o.e < 0 || o.e >= FACES) return { err: 'bad' }; if (now() - s.face < 1000) return { err: 'slow' }; s.face = now(); every(r, () => ({ t: 'react', seat: i, e: o.e })); return {}; }
  };
  const ROOMLESS = ['ping', 'create', 'join'];

  /* ---------- being there: an open connection that answered the last heartbeats ---------- */
  function back(pub) { const r = roomOf(pub), p = r && r.seats[seatOf(r, pub)]; if (p && p.away) { p.away = 0; changed(r); } }
  function gone(pub, since) {
    const r = roomOf(pub), p = r && r.seats[seatOf(r, pub)]; if (!p || p.away || here(pub)) return; p.away = since; save();
    // a short gap, like a reload, is not worth telling anyone
    setTimeout(() => { if (rooms.get(r.code) === r && p.away === since) { if (r.phase !== 'play') p.ready = 0; changed(r); } }, QUIET);
  }
  let beat = now(), minute = now();
  const timer = setInterval(() => {
    const n = now(), hb = n - beat >= BEAT; if (hb) beat = n; if (n - minute >= 60000) { minute = n; sess.forEach(s => { s.hits = 0; }); }
    for (const [k, s] of sess) { if (s.res && hb) s.res.write('event: hb\ndata: 1\n\n'); if (s.res && n - s.seen > STALE) gone(s.pub, s.seen); if (!s.res && n - s.seen > 10 * 60000) sess.delete(k); }
    for (const r of [...rooms.values()]) if (n - r.at > IDLE) close(r, 'idle');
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
