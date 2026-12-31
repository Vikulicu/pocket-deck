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
