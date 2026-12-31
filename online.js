// Built by build.js from src/online.js, src/games/*.engine.js and src/avatars.js. Do not edit.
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
const KE = (() => { const module = { exports: {} };
// Kicker rules: hand evaluator, betting, pots and bots. Pure functions over a plain JSON state, no DOM.
// build.js drops this file into kicker.html, test/poker.js loads it with require().
const KE = (() => {
  /* ---------- cards: 0..51, rank = c >> 2 (0 = two, 12 = ace), suit = c & 3 ---------- */
  const R = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], U = ['♠', '♥', '♦', '♣'];
  const ONE = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  const many = r => ONE[r] + (r === 4 ? 'es' : 's'), Cap = s => s[0].toUpperCase() + s.slice(1);
  const straightTop = m => { for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h; return (m & 0x100f) === 0x100f ? 3 : -1; };
  // Higher is better. Works for any 1 to 7 cards and always uses the best five.
  function score(cs) {
    const cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], sm = [0, 0, 0, 0], sn = [0, 0, 0, 0]; let mask = 0;
    for (const c of cs) { const r = c >> 2, s = c & 3; cnt[r]++; sm[s] |= 1 << r; sn[s]++; mask |= 1 << r; }
    const pack = (cat, a) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 16 + (a[i] === undefined ? 0 : a[i] + 1); return v; };
    const tops = (m, n, skip = 0) => { const o = []; for (let r = 12; r >= 0 && o.length < n; r--) if ((m >> r & 1) && !(skip >> r & 1)) o.push(r); return o; };
    let f = -1; for (let s = 0; s < 4; s++) if (sn[s] >= 5) f = s;
    if (f >= 0) { const h = straightTop(sm[f]); if (h >= 0) return pack(8, [h]); }
    let q = -1, t = -1, p1 = -1, p2 = -1;
    for (let r = 12; r >= 0; r--) { if (cnt[r] === 4 && q < 0) q = r; else if (cnt[r] === 3 && t < 0) t = r; else if (cnt[r] >= 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; } }
    if (q >= 0) return pack(7, [q, ...tops(mask, 1, 1 << q)]);
    if (t >= 0 && p1 >= 0) return pack(6, [t, p1]);
    if (f >= 0) return pack(5, tops(sm[f], 5));
    const st = straightTop(mask); if (st >= 0) return pack(4, [st]);
    if (t >= 0) return pack(3, [t, ...tops(mask, 2, 1 << t)]);
    if (p2 >= 0) return pack(2, [p1, p2, ...tops(mask, 1, 1 << p1 | 1 << p2)]);
    if (p1 >= 0) return pack(1, [p1, ...tops(mask, 3, 1 << p1)]);
    return pack(0, tops(mask, 5));
  }
  const cat = v => Math.floor(v / 1048576), digit = (v, i) => (Math.floor(v / 16 ** (4 - i)) % 16) - 1;
  function name(v) {
    const a = digit(v, 0), b = digit(v, 1);
    switch (cat(v)) {
      case 8: return a === 12 ? 'Royal flush' : Cap(ONE[a]) + '-high straight flush';
      case 7: return 'Four ' + many(a);
      case 6: return 'Full house, ' + many(a) + ' over ' + many(b);
      case 5: return Cap(ONE[a]) + '-high flush';
      case 4: return Cap(ONE[a]) + '-high straight';
      case 3: return 'Three ' + many(a);
      case 2: return 'Two pair, ' + many(a) + ' and ' + many(b);
      case 1: return 'Pair of ' + many(a);
      default: return Cap(ONE[a]) + ' high';
    }
  }
  // The five cards that make the hand (fewer when fewer are dealt)
  function best(cs) {
    if (cs.length <= 5) return cs.slice();
    let top = -1, out = null;
    const go = (from, pick) => { if (pick.length === 5) { const v = score(pick); if (v > top) { top = v; out = pick.slice(); } return; } for (let i = from; i <= cs.length - (5 - pick.length); i++) { pick.push(cs[i]); go(i + 1, pick); pick.pop(); } };
    go(0, []); return out;
  }
  function shuffled(rnd = Math.random) { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }

  /* ---------- pots ---------- */
  // seats: [{put, folded}] -> [{amount, who:[seat]}], main pot first
  function pots(seats) {
    const out = []; let prev = 0;
    const levels = [...new Set(seats.filter(s => !s.folded && s.put > 0).map(s => s.put))].sort((a, b) => a - b);
    levels.forEach((lv, k) => {
      const last = k === levels.length - 1;
      const amount = seats.reduce((t, s) => t + Math.max(0, (last ? s.put : Math.min(s.put, lv)) - prev), 0), who = [];
      seats.forEach((s, i) => { if (!s.folded && s.put >= lv) who.push(i); });
      const p = out[out.length - 1];
      if (p && p.who.length === who.length) p.amount += amount; else out.push({ amount, who });
      prev = lv;
    });
    return out;
  }
  // Split evenly; odd chips go one by one to the winners closest to the left of the button
  function split(amount, winners, btn, n) {
    const order = winners.slice().sort((a, b) => (a - btn - 1 + n) % n - (b - btn - 1 + n) % n), each = Math.floor(amount / order.length), odd = amount % order.length, r = {};
    order.forEach((w, i) => { r[w] = each + (i < odd ? 1 : 0); }); return r;
  }

  /* ---------- table ---------- */
  const BLINDS = [[10, 20], [15, 30], [25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [250, 500], [500, 1000], [1000, 2000]];
  const blinds = no => BLINDS[Math.min(BLINDS.length - 1, Math.floor((no - 1) / 10))];
  const newTable = stacks => ({ no: 0, btn: -1, bbAt: -1, seats: stacks.map(stack => ({ stack })), h: null });
  const alive = t => t.seats.map((s, i) => s.stack > 0 ? i : -1).filter(i => i >= 0);
  const after = (list, i) => list.find(x => x > i) ?? list[0];
  function pay(s, n) { n = Math.min(n, s.stack); s.stack -= n; s.bet += n; s.put += n; return n; }

  // Deals a hand into table.h. The deck order is fixed here, so a saved hand always plays out the same.
  function newHand(t, rnd = Math.random, deck = shuffled(rnd)) {
    const a = alive(t); if (a.length < 2) return null;
    t.no++; const [sb, bb] = blinds(t.no); deck = deck.slice();
    let btn = t.no === 1 ? a[Math.floor(rnd() * a.length)] : after(a, t.btn), s, b;
    if (a.length === 2) { b = after(a, btn); if (b === t.bbAt) { b = btn; btn = after(a, b); } s = btn; } // heads-up: the button is the small blind, and nobody pays the big blind twice in a row
    else { s = after(a, btn); b = after(a, s); }
    t.btn = btn; t.bbAt = b;
    t.seats.forEach((x, i) => Object.assign(x, { bet: 0, put: 0, folded: !a.includes(i), out: !a.includes(i), at: null, last: '', cards: [] }));
    let i = btn; for (let k = 0; k < a.length * 2; k++) { i = after(a, i); t.seats[i].cards.push(deck.pop()); }
    pay(t.seats[s], sb); pay(t.seats[b], bb); t.seats[s].last = 'Small blind'; t.seats[b].last = 'Big blind'; for (const x of [s, b]) if (!t.seats[x].stack) t.seats[x].last = 'All-in';
    t.h = { sb, bb, btn, sbAt: s, deck, board: [], street: 0, bet: bb, minRaise: bb, raises: 0, cur: b, phase: 'act', result: null };
    advance(t); return t.h;
  }
  const live = t => t.seats.filter(s => !s.folded), canAct = s => !s.folded && s.stack > 0;
  const total = t => t.seats.reduce((n, s) => n + s.put, 0);
  function advance(t) {
    const h = t.h, n = t.seats.length;
    if (live(t).length === 1) return close(t);
    const actors = t.seats.filter(canAct);
    for (let k = 1; k <= n; k++) {
      const i = (h.cur + k) % n, s = t.seats[i]; if (!canAct(s)) continue;
      if (s.bet < h.bet && (actors.length > 1 || s.bet < Math.max(...t.seats.map((x, j) => j === i || x.folded ? 0 : x.bet)))) { h.cur = i; h.phase = 'act'; return; }
      if (s.at === null && s.bet >= h.bet && actors.length > 1) { h.cur = i; h.phase = 'act'; return; }
    }
    close(t);
  }
  // Betting round is over: hand back whatever nobody called
  function close(t) {
    const h = t.h, by = t.seats.map((s, i) => [s.bet, i]).sort((a, b) => b[0] - a[0]), extra = by[0][0] - by[1][0], s = t.seats[by[0][1]];
    if (extra > 0) { s.stack += extra; s.bet -= extra; s.put -= extra; h.back = { i: by[0][1], n: extra }; }
    h.cur = -1; h.phase = live(t).length === 1 || h.street === 3 ? 'show' : 'deal';
  }
  // What the player to act may do. Raises are always "to" a total bet for this street.
  function legal(t) {
    const h = t.h, s = t.seats[h.cur], call = Math.min(s.stack, Math.max(0, h.bet - s.bet)), max = s.bet + s.stack;
    // A short all-in does not reopen the betting: whoever already acted needs a full raise in front of them to raise again
    const open = s.at === null || h.bet - s.at >= h.minRaise, rivals = t.seats.some(x => x !== s && canAct(x));
    return { call, check: call === 0, raise: open && rivals && max > h.bet, min: Math.min(max, h.bet + h.minRaise), max };
  }
  function act(t, a) {
    const h = t.h, s = t.seats[h.cur], l = legal(t); if (h.phase !== 'act') throw Error('nobody to act');
    if (a.t === 'fold') { s.folded = true; s.last = 'Fold'; }
    else if (a.t === 'raise') {
      const to = Math.floor(a.to); if (!l.raise || !(to >= l.min && to <= l.max)) throw Error('illegal raise to ' + a.to);
      const size = to - h.bet, opened = h.bet === 0; pay(s, to - s.bet); if (size >= h.minRaise) h.minRaise = size; h.bet = to; h.raises++;
      s.last = s.stack ? (opened ? 'Bet ' : 'Raise ') + to.toLocaleString('en-US') : 'All-in';
    } else if (a.t === 'check') { if (!l.check) throw Error('cannot check'); s.last = 'Check'; }
    else if (a.t === 'call') { if (l.check) throw Error('nothing to call'); const n = pay(s, l.call); s.last = s.stack ? 'Call ' + n.toLocaleString('en-US') : 'All-in'; }
    else throw Error('unknown action');
    s.at = h.bet; advance(t);
  }
  // Moves a closed betting round on: next street, or the showdown
  function step(t) {
    const h = t.h;
    if (h.phase === 'show') return settle(t);
    if (h.phase !== 'deal') throw Error('nothing to step');
    h.deck.pop(); for (let k = h.street === 0 ? 3 : 1; k--;) h.board.push(h.deck.pop());
    h.street++; h.bet = 0; h.minRaise = h.bb; h.raises = 0; h.cur = h.btn; delete h.back;
    t.seats.forEach(s => { s.bet = 0; s.at = null; if (!s.folded && s.stack) s.last = ''; });
    advance(t);
  }
  function settle(t) {
    const h = t.h, list = pots(t.seats), shown = live(t).length > 1, win = {}, hands = {};
    if (shown) t.seats.forEach((s, i) => { if (!s.folded) { const cs = s.cards.concat(h.board), v = score(cs); hands[i] = { v, name: name(v), best: best(cs) }; } });
    const res = list.map(p => {
      const top = shown ? Math.max(...p.who.map(i => hands[i].v)) : 0, winners = shown ? p.who.filter(i => hands[i].v === top) : p.who, shares = split(p.amount, winners, h.btn, t.seats.length);
      for (const i in shares) { win[i] = (win[i] || 0) + shares[i]; t.seats[i].stack += shares[i]; }
      return { amount: p.amount, winners };
    });
    h.result = { shown, pots: res, win, hands, pot: list.reduce((n, p) => n + p.amount, 0) }; h.phase = 'done';
  }

  /* ---------- bots ---------- */
  const BOTS = {
    tight: { enter: .76, open: .87, loose: -.05, push: .4, bluff: .03 },
    loose: { enter: .44, open: .9, loose: .08, push: .22, bluff: .06 },
    aggressive: { enter: .6, open: .7, loose: .03, push: .68, bluff: .15 }
  };
  // Only what the player in seat i could see at a real table
  function view(t, i) {
    const h = t.h, s = t.seats[i], n = t.seats.length, order = []; for (let k = 1; k <= n; k++) { const j = (h.btn + k) % n; if (!t.seats[j].folded) order.push(j); }
    return { cards: s.cards.slice(), board: h.board.slice(), street: h.street, bb: h.bb, pot: total(t), bet: h.bet, mine: s.bet, stack: s.stack, rivals: live(t).length - 1, raises: h.raises, late: order.indexOf(i) / Math.max(1, order.length - 1), ...legal(t) };
  }
  // Chance to win against random hands, sampled from the cards this player cannot see
  function equity(cards, board, rivals, n, rnd) {
    const used = new Set(cards.concat(board)), pool = []; for (let c = 0; c < 52; c++) if (!used.has(c)) pool.push(c);
    const need = 5 - board.length, take = need + rivals * 2; let w = 0;
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < take; i++) { const j = i + Math.floor(rnd() * (pool.length - i)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const b = board.concat(pool.slice(0, need)), me = score(cards.concat(b)); let tie = 1, lost = false;
      for (let r = 0; r < rivals && !lost; r++) { const v = score([pool[need + r * 2], pool[need + r * 2 + 1], ...b]); if (v > me) lost = true; else if (v === me) tie++; }
      if (!lost) w += 1 / tie;
    }
    return w / n;
  }
  // Points for a starting hand (pairs, high cards, suited, connected)
  function points([a, b]) {
    let hi = Math.max(a >> 2, b >> 2), lo = Math.min(a >> 2, b >> 2), gap = hi - lo;
    const base = r => r === 12 ? 10 : r === 11 ? 8 : r === 10 ? 7 : r === 9 ? 6 : (r + 2) / 2;
    let v = gap === 0 ? Math.max(5, base(hi) * 2) : base(hi) + (lo >= 8 ? 1.5 : 0) + ((a & 3) === (b & 3) ? 2 : 0) - [0, 0, 1, 2, 4][Math.min(4, gap)] * (gap > 0 ? 1 : 0) - (gap > 4 ? 1 : 0) + (gap <= 2 && hi < 10 ? 1 : 0);
    return v + lo / 100;
  }
  // Share of all starting hands this one beats, 0..1
  let table = null;
  function preflop(cs) {
    if (!table) { table = []; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) table.push(points([a, b])); table.sort((x, y) => x - y); }
    const v = points(cs); let lo = 0, hi = table.length; while (lo < hi) { const m = (lo + hi) >> 1; table[m] < v ? lo = m + 1 : hi = m; } return lo / table.length;
  }
  function decide(v, kind, rnd = Math.random, sims = 140) {
    const p = BOTS[kind], noise = (rnd() - .5) * .09, odds = v.call / (v.pot + v.call || 1), pass = v.check ? { t: 'check' } : { t: 'fold' }, stay = v.check ? { t: 'check' } : { t: 'call' };
    const raise = k => {
      if (!v.raise) return stay;
      let to = v.bet + Math.max(v.bb, (v.pot + v.call) * k); const unit = Math.max(5, v.bb / 2); to = Math.round(to / unit) * unit;
      if (to - v.mine > v.stack * .6) to = v.max; return { t: 'raise', to: Math.max(v.min, Math.min(v.max, to)) };
    };
    const risk = v.call / Math.max(1, v.stack + v.mine);
    if (v.street === 0) {
      const s = preflop(v.cards) + noise + (v.late - .5) * .1, cost = Math.min(1, Math.max(0, v.call / v.bb - 1) / 12), need = v.check ? 0 : p.enter + (1 - p.enter) * (cost * .55 + Math.max(0, risk - .25) * .9);
      if (s < need) return v.raise && v.raises === 0 && rnd() < p.bluff * .5 ? raise(.8) : pass;
      if (s > p.open + (1 - p.open) * Math.min(.9, v.raises * .45) && rnd() < .55 + p.push * .5) return raise(.6 + rnd() * .5);
      return stay;
    }
    const e = equity(v.cards, v.board, v.rivals, sims, rnd), fair = 1 / (v.rivals + 1), bet = v.call / Math.max(1, v.pot - v.call);
    const s = e + noise + (v.late - .5) * .05 + p.loose - Math.min(1.5, bet) * .1 - Math.max(0, v.raises - 1) * .05; // a big bet usually means a real hand
    if (e > .8 && rnd() > .25 + v.raises * .15) return raise(.5 + rnd() * .6);
    if (v.check) return s > fair + .2 && rnd() < p.push + .12 || rnd() < p.bluff * (1.3 - v.rivals * .25) ? raise(.4 + rnd() * .4) : { t: 'check' };
    if (s > .7 && v.raises < 2 && rnd() < p.push * .8) return raise(.5 + rnd() * .5);
    if (s > odds + .05 + Math.max(0, risk - .4) * .2) return { t: 'call' };
    return v.raise && v.raises < 2 && rnd() < p.bluff * .4 ? raise(.7) : { t: 'fold' };
  }

  /* ---------- rewards ---------- */
  const XP_CAP = 40;
  // Half an XP per big blind won, so rising blinds do not inflate it, and never more than the cap
  const xpFor = (won, put, bb) => won > put ? Math.max(1, Math.min(XP_CAP, Math.round(won / bb / 2))) : 0;

  /* ---------- online ---------- */
  // What seat i may know. Built from a list of what is public, so anything added to a table later stays secret until it is named here.
  function seen(t, i) {
    const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]])), h = t.h, open = h.phase === 'done' && h.result.shown;
    return { ...pick(t, ['no', 'btn', 'bbAt']), seats: t.seats.map((s, j) => ({ ...pick(s, ['stack', 'bet', 'put', 'folded', 'out', 'at', 'last']), cards: j === i || (open && !s.folded) ? s.cards : [] })), h: pick(h, ['sb', 'bb', 'btn', 'sbAt', 'board', 'street', 'bet', 'minRaise', 'raises', 'cur', 'phase', 'result', 'back']) };
  }
  // The same table counted from another seat: online everybody sees themselves as seat 0
  function rotate(t, by) {
    const n = t.seats.length, m = i => i < 0 ? i : (i - by + n) % n, keys = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [m(+k), v])), h = t.h, r = h.result;
    return { ...t, btn: m(t.btn), bbAt: m(t.bbAt), seats: t.seats.map((_, i) => t.seats[(i + by) % n]), h: { ...h, btn: m(h.btn), sbAt: m(h.sbAt), cur: m(h.cur), ...(h.back ? { back: { ...h.back, i: m(h.back.i) } } : {}), result: r && { ...r, win: keys(r.win), hands: keys(r.hands), pots: r.pots.map(p => ({ ...p, winners: p.winners.map(m) })) } } };
  }
  // A table with friends pays a little XP and never chips: more for beating more friends, nothing when it was given away early
  const CAPF = 100, friendXp = ({ won, left, hands, pals }) => pals < 2 || (left && hands < 5) ? 0 : won ? 20 * (pals - 1) : hands >= 10 ? 10 : 0;
  return { seen, rotate, friendXp, CAPF, R, U, score, cat, name, best, shuffled, pots, split, blinds, newTable, alive, newHand, legal, act, step, total, view, equity, preflop, decide, xpFor, XP_CAP, BOTS };
})();
if (typeof module !== 'undefined') module.exports = KE;

return module.exports; })();
const TE = (() => { const module = { exports: {} };
/* Tali: rules and bots as pure functions. No page, no clock, no dice of its own in here: whoever runs the game rolls
   and passes the number in. A bot gets the position with the die it has to place, never the one after it. */

/* ---------- rules: a state, a column and the next die go in, a new state or null comes out ----------
   b: two boards, each three columns, each a list of dice from the middle of the table outwards. t: whose turn it is, 1 or 2.
   d: the die waiting to be placed, 0 = not rolled yet (online, until the server says). n: dice placed so far.
   w: 0 running, 1 or 2 the winner, 3 a draw. l: the last move, {p player, c column, v die, x dice it removed}. */
function TaliRules() {
  const W = 3, H = 3, isDie = d => Number.isInteger(d) && d >= 1 && d <= 6;
  const create = (first, d) => ({ b: [[[], [], []], [[], [], []]], t: first === 2 ? 2 : 1, d, n: 0, w: 0, l: null });
  // equal dice count value x count x count
  const column = a => { let s = 0; for (let v = 1; v <= 6; v++) { const n = a.filter(x => x === v).length; s += v * n * n; } return s; };
  const total = b => b.reduce((s, a) => s + column(a), 0), full = b => b.every(a => a.length === H);
  const free = (g, c) => !g.w && Number.isInteger(c) && c >= 0 && c < W && g.b[g.t - 1][c].length < H;
  // what placing the waiting die there does: points for me, points the other side loses, dice that go
  function preview(g, c) {
    if (!free(g, c) || !isDie(g.d)) return null; const a = g.b[g.t - 1][c], o = g.b[2 - g.t][c], rest = o.filter(v => v !== g.d);
    return { gain: column(a.concat(g.d)) - column(a), loss: column(o) - column(rest), x: o.length - rest.length };
  }
  function place(g, c, next) {
    const p = preview(g, c); if (!p) return null; const me = g.t - 1, b = g.b.map(s => s.map(a => a.slice()));
    b[me][c].push(g.d); b[1 - me][c] = b[1 - me][c].filter(v => v !== g.d);
    const end = full(b[0]) || full(b[1]), s = b.map(total);
    return { b, t: 3 - g.t, d: end ? 0 : next, n: g.n + 1, w: !end ? 0 : s[0] === s[1] ? 3 : s[0] > s[1] ? 1 : 2, l: { p: g.t, c, v: g.d, x: p.x } };
  }
  // the same position with the players swapped: online everybody sees themselves as player 1
  const flip = g => ({ ...g, b: [g.b[1], g.b[0]], t: 3 - g.t, w: g.w === 1 || g.w === 2 ? 3 - g.w : g.w, l: g.l && { ...g.l, p: 3 - g.l.p } });
  return { W, H, create, column, total, full, free, preview, place, flip };
}

/* ---------- bots: a position, a level and a seed go in, a column comes out ----------
   The same input gives the same column, so a bot that was interrupted answers the same way again. */
function TaliBot(TR) {
  const { W, H } = TR, LEVELS = [{ name: 'Easy' }, { name: 'Medium' }, { name: 'Hard', depth: 3 }];
  const dice = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // The order inside a column does not matter for the score, so there are only 84 different columns: everything about them is looked up.
  const COLS = [[]], AT = { '': 0 }; for (let i = 0; i < COLS.length; i++) if (COLS[i].length < H) for (let v = 1; v <= 6; v++) { const a = COLS[i].concat(v).sort(), k = a.join(''); if (!(k in AT)) { AT[k] = COLS.length; COLS.push(a); } }
  const id = a => AT[a.slice().sort().join('')], PTS = COLS.map(TR.column), LEN = COLS.map(a => a.length);
  const ADD = COLS.map(a => [0, 1, 2, 3, 4, 5, 6].map(v => v && a.length < H ? id(a.concat(v)) : -1)), CUT = COLS.map(a => [0, 1, 2, 3, 4, 5, 6].map(v => id(a.filter(x => x !== v))));
  // How good a column is facing another: points, points a hit could still cost (also times the places left over there), points another
  // die could add, dice, points that are safe for good because the column is full. FIT weighs these at the start of a game, plus how that
  // changes as the boards fill up. The numbers come from fitting the results of 12,000 games Hard played against itself.
  const FIT = [[1.025, -.182, .108, .816, -.155, .16], [-1.409, .192, .15, -3.505, -.15, .123], [1.895, -.21, .092, 8.19, .164, -.072]], TURN = [-.172, .378, -1.181], N = COLS.length;
  const side = (x, y) => { let hit = 0, grow = 0; for (let v = 1; v <= 6; v++) { hit += LEN[y] < H ? PTS[x] - PTS[CUT[x][v]] : 0; grow += LEN[x] < H ? PTS[ADD[x][v]] - PTS[x] - v : 0; } return [PTS[x], hit * (H - LEN[y]), grow, LEN[x], hit, LEN[x] === H ? PTS[x] : 0]; };
  const FACE = FIT.map(w => { const o = new Float64Array(N * N); for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) { const p = side(x, y), q = side(y, x); o[x * N + y] = w.reduce((s, k, i) => s + k * (p[i] - q[i]) / 10, 0); } return o; });
  // Chance to win for a, whose opponent b moves next, from -1 to 1
  function judge(a, b) {
    const la = LEN[a[0]] + LEN[a[1]] + LEN[a[2]], lb = LEN[b[0]] + LEN[b[1]] + LEN[b[2]];
    if (la === 9 || lb === 9) { const d = PTS[a[0]] + PTS[a[1]] + PTS[a[2]] - PTS[b[0]] - PTS[b[1]] - PTS[b[2]]; return d > 0 ? 1 : d < 0 ? -1 : 0; }
    const m = Math.max(la, lb) / 9, i = a[0] * N + b[0], j = a[1] * N + b[1], k = a[2] * N + b[2], [A, B, C] = FACE;
    return Math.tanh((A[i] + A[j] + A[k] + TURN[0] + m * (B[i] + B[j] + B[k] + TURN[1]) + m * m * m * (C[i] + C[j] + C[k] + TURN[2])) / 2);
  }
  // a has just placed; b rolls. Average over the six dice of b's best answer, seen from a.
  function after(a, b, depth) {
    const v0 = judge(a, b); if (!depth || v0 === 1 || v0 === -1 || LEN[a[0]] + LEN[a[1]] + LEN[a[2]] === 9) return v0; let sum = 0;
    for (let v = 1; v <= 6; v++) { let best = -2; for (let c = 0; c < W; c++) { const n = ADD[b[c]][v]; if (n < 0) continue; const ob = b[c], oa = a[c]; b[c] = n; a[c] = CUT[oa][v]; const x = after(b, a, depth - 1); b[c] = ob; a[c] = oa; if (x > best) best = x; } sum += best; }
    return -sum / 6;
  }
  function think(g, lv, seed, o = {}) {
    const rnd = dice((seed + Math.imul(g.n + 1, 0x9E3779B1)) >>> 0), can = [0, 1, 2].filter(c => TR.free(g, c)); if (!can.length) return { c: -1 };
    // Easy often puts the die anywhere, and otherwise looks at its own board only
    if (!lv && rnd() < .4) return { c: can[Math.floor(rnd() * can.length)] };
    let best = -Infinity, pick = can[0]; const a = g.b[g.t - 1].map(id), b = g.b[2 - g.t].map(id);
    for (const c of can) {
      const p = TR.preview(g, c); let v = lv ? p.gain + p.loss : p.gain;
      if (lv === 2) { const x = a.slice(), y = b.slice(); x[c] = ADD[x[c]][g.d]; y[c] = CUT[y[c]][g.d]; v = after(x, y, o.depth || LEVELS[2].depth); }
      v += rnd() * 1e-4; if (v > best) { best = v; pick = c; }
    }
    return { c: pick };
  }
  return { LEVELS, think };
}

/* ---------- pay: only against bots, more for stronger ones, up to CAP xp a day ---------- */
const TaliPay = (() => {
  const CAP = 500, WINS = [15, 40, 100], DRAWS = [5, 15, 35], LOSSES = [0, 4, 10];
  const reward = (g, lv, me) => !g.w ? 0 : g.w === me ? WINS[lv] : g.w === 3 ? DRAWS[lv] : LOSSES[lv];
  // against a friend: little, because two people could just let each other win. Nothing when it stopped early.
  const CAPF = 100, friend = (g, w, me) => g.n < 9 ? 0 : w === me ? 20 : w === 3 ? 10 : 5;
  const left = (day, today, cap = CAP) => cap - (day.d === today ? day.xp : 0);
  // day: { d: local date, xp: paid on it }
  function pay(day, today, xp, cap = CAP) { const n = Math.max(0, Math.min(xp, left(day, today, cap))); return { xp: n, coins: n * 2, day: { d: today, xp: cap - left(day, today, cap) + n } }; }
  return { CAP, CAPF, WINS, reward, friend, left, pay };
})();

const TR = TaliRules(), TB = TaliBot(TR);
if (typeof module !== 'undefined') module.exports = { ...TR, ...TB, ...TaliPay };

return module.exports; })();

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

// the avatar list and its migration, for server.js
module.exports.avatars = (() => { const module = { exports: {} };
// The avatar collection: one list for every game. The shell and the server (through online.js) use this same file.
// Entries: [id, model in tools/avatar-models.js, name, 'a' animal or 'o' object, rarity 0-3, price; 0 = only from cases].
// Ids are in players' saves: never rename or remove one. 'riffle:' and 'nona:' ids are avatars that were kept from before.
const AvCat = (function () {
  const RARITY = ['Common', 'Rare', 'Epic', 'Legendary'];
  const CAT = [
    ['riffle:12', 'cat', 'Cat', 'a', 0, 2000], ['nona:a_fox', 'fox', 'Fox', 'a', 0, 450], ['pd:duck', 'duck', 'Duck', 'a', 0, 450], ['pd:hamster', 'hamster', 'Hamster', 'a', 0, 450], ['pd:penguin', 'penguin', 'Penguin', 'a', 0, 450],
    ['riffle:28', 'donut', 'Donut', 'o', 0, 2000], ['pd:mug', 'mug', 'Mug', 'o', 0, 450], ['pd:cactus', 'cactus', 'Cactus', 'o', 0, 450], ['pd:balloon', 'balloon', 'Balloon', 'o', 0, 450], ['pd:backpack', 'backpack', 'Backpack', 'o', 0, 450],
    ['riffle:13', 'dog', 'Dog', 'a', 0, 2000], ['riffle:14', 'pig', 'Pig', 'a', 0, 2000], ['riffle:29', 'pizza', 'Pizza', 'o', 0, 2000], ['riffle:30', 'burger', 'Burger', 'o', 0, 2000], ['nona:f_avo', 'avocado', 'Avocado', 'o', 0, 500],
    ['riffle:16', 'panda', 'Panda', 'a', 1, 6000], ['riffle:17', 'frog', 'Frog', 'a', 1, 6000], ['nona:a_owl', 'owl', 'Owl', 'a', 1, 1600], ['pd:redpanda', 'redpanda', 'Red panda', 'a', 1, 1500], ['pd:koala', 'koala', 'Koala', 'a', 1, 1500], ['pd:turtle', 'turtle', 'Turtle', 'a', 1, 1500],
    ['riffle:31', 'cherries', 'Cherries', 'o', 1, 6000], ['nona:f_crois', 'croissant', 'Croissant', 'o', 1, 1300], ['nona:f_boba', 'boba', 'Boba tea', 'o', 1, 1800], ['pd:camera', 'camera', 'Camera', 'o', 1, 1500], ['pd:clock', 'clock', 'Alarm clock', 'o', 1, 1500], ['pd:headphones', 'headphones', 'Headphones', 'o', 1, 1500],
    ['riffle:18', 'bear', 'Bear', 'a', 2, 18000], ['nona:a_wolf', 'wolf', 'Wolf', 'a', 2, 3600], ['pd:lion', 'lion', 'Lion', 'a', 2, 3800], ['pd:octopus', 'octopus', 'Octopus', 'a', 2, 3800],
    ['riffle:34', 'strawberry', 'Strawberry', 'o', 2, 18000], ['nona:f_ramen', 'ramen', 'Ramen', 'o', 2, 0], ['pd:gamepad', 'gamepad', 'Gamepad', 'o', 2, 3800], ['pd:umbrella', 'umbrella', 'Umbrella', 'o', 2, 3800],
    ['riffle:19', 'rabbit', 'Rabbit', 'a', 3, 0], ['nona:a_koi', 'koi', 'Golden koi', 'a', 3, 0], ['pd:axolotl', 'axolotl', 'Axolotl', 'a', 3, 0], ['riffle:7', 'eightball', 'Eight ball', 'o', 3, 0], ['nona:f_matcha', 'matcha', 'Matcha cake', 'o', 3, 0]
  ].map(([id, model, name, kind, rar, price]) => ({ id, model, name, kind, rar, price })), MAP = Object.assign(Object.create(null), Object.fromEntries(CAT.map(a => [a.id, a]))); // no prototype: ids come from other players too
  const DEFAULT = 'riffle:12', STARTERS = CAT.slice(0, 10).map(a => a.id);

  // Avatars that went away -> the one that replaces it, same or higher rarity. Fixed: friends' old ids are shown through it too.
  // The first seven are the old starters, which everybody owned; each has a replacement of its own.
  const OLD = Object.assign(Object.create(null), {
    'riffle:0': 'pd:balloon', 'riffle:20': 'pd:hamster', 'nona:p_classic': 'pd:penguin', 'radix:root': 'pd:mug', 'radix:ring': 'pd:duck', 'radix:orbit': 'pd:cactus', 'radix:delta': 'pd:backpack',
    // common
    'riffle:1': 'riffle:13', 'riffle:2': 'riffle:29', 'riffle:21': 'riffle:14', 'riffle:22': 'riffle:30', 'nona:b1': 'nona:f_avo', 'nona:b2': 'riffle:13', 'nona:b3': 'riffle:29', 'nona:a_cat': 'riffle:12', 'nona:a_frog': 'riffle:17', 'nona:p_coder': 'riffle:14', 'nona:f_onigiri': 'nona:f_avo',
    // rare
    'riffle:3': 'pd:clock', 'riffle:4': 'pd:camera', 'riffle:5': 'pd:turtle', 'riffle:8': 'pd:headphones', 'riffle:15': 'pd:redpanda', 'riffle:23': 'pd:koala', 'riffle:24': 'nona:a_owl', 'riffle:32': 'riffle:31', 'riffle:33': 'nona:f_crois',
    'nona:b4': 'pd:clock', 'nona:b5': 'pd:camera', 'nona:a_panda': 'riffle:16', 'nona:p_skater': 'pd:headphones', 'nona:p_chef': 'nona:f_crois', 'nona:f_donut': 'nona:f_boba', 'radix:tri': 'pd:turtle', 'radix:eclipse': 'pd:koala', 'radix:sigma': 'nona:a_owl',
    // epic
    'riffle:6': 'pd:gamepad', 'riffle:9': 'pd:umbrella', 'riffle:10': 'pd:octopus', 'riffle:25': 'pd:lion', 'riffle:26': 'riffle:18', 'nona:b7': 'pd:gamepad', 'nona:b8': 'riffle:7', 'nona:a_shiba': 'pd:lion', 'nona:p_explore': 'nona:a_wolf', 'nona:p_dj': 'pd:octopus', 'nona:f_sushi': 'nona:f_ramen', 'radix:nova': 'pd:umbrella', 'radix:inf': 'riffle:34',
    // legendary, and the four that were called mythic
    'riffle:11': 'riffle:7', 'riffle:27': 'pd:axolotl', 'riffle:35': 'nona:f_matcha', 'nona:b9': 'riffle:7', 'nona:p_astro': 'riffle:19', 'nona:bc': 'riffle:7', 'nona:a_dragon': 'pd:axolotl', 'nona:p_cyber': 'nona:a_koi', 'nona:f_truffle': 'nona:f_matcha'
  });
  const OLDS = Object.keys(OLD), OLD_STARTERS = OLDS.slice(0, 7);
  const now = id => MAP[id] ? id : OLD[id] || DEFAULT; // what any id, old or new, looks like today

  // Avatars a game wrote down itself in the old version, in case it never got to tell the shell
  function fromSaves(saves) {
    const o = [], read = (k, f) => { try { const l = f(JSON.parse(saves[k])); if (Array.isArray(l)) o.push(...l.map(x => k + ':' + x)); } catch (e) {} };
    read('riffle', s => s.own.av); read('nona', s => s.unlockedAvatars); read('radix', s => s.profile.unlockedAvatars);
    return o;
  }
  // Swaps every old avatar in a profile for a new one, in place; true if anything changed. Safe to run any number of times:
  // p.was lists the old ids that were already swapped. Device and server get the same result from the same profile.
  function migrate(p, saves) {
    const before = JSON.stringify([p.unlocked, p.was, p.av]), was = new Set(Array.isArray(p.was) ? p.was : []), all = new Set((Array.isArray(p.unlocked) ? p.unlocked : []).concat(p.av || [], fromSaves(saves || {})));
    const have = new Set([...all].filter(id => MAP[id])), todo = OLDS.filter(id => all.has(id) && !was.has(id)), twice = [];
    for (const id of todo) { if (have.has(OLD[id])) twice.push(id); else have.add(OLD[id]); was.add(id); }
    // its replacement is already owned: another one of the same or higher rarity, or the rarest that is left
    for (const id of twice) {
      const r = MAP[OLD[id]].rar, left = CAT.filter(a => !have.has(a.id)), a = left.filter(a => a.rar >= r).sort((a, b) => a.rar - b.rar)[0] || left.sort((a, b) => b.rar - a.rar)[0];
      if (a) have.add(a.id);
    }
    STARTERS.forEach(id => have.add(id)); OLD_STARTERS.forEach(id => was.add(id));
    p.unlocked = CAT.filter(a => have.has(a.id)).map(a => a.id); p.was = OLDS.filter(id => was.has(id)); p.av = now(p.av);
    return JSON.stringify([p.unlocked, p.was, p.av]) !== before;
  }
  return { CAT, MAP, RARITY, DEFAULT, STARTERS, OLD, OLD_STARTERS, now, migrate };
})();
if (typeof module !== 'undefined') module.exports = AvCat;

return module.exports; })();
