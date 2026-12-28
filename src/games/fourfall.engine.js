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
