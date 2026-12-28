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
