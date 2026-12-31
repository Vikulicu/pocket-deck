// Pocket Deck server (no dependencies). Stores one small JSON file per profile code in ./data
// and keeps an in-memory index for the monthly XP leaderboard, unique usernames and month-end prizes.
// Playing online with friends lives in online.js; without that file everything else still works.
// Deploy:  put server.js + online.js + parlor.html in /var/www/riffle, then:  PORT=3301 pm2 restart riffle --update-env
// nginx proxies riffle.voicu.fun -> 127.0.0.1:3301 (with X-Forwarded-For).
// Note: scores are reported by the game itself, so the leaderboard is trust-based (fine for friends).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3301, DIR = path.join(__dirname, 'data'), MAX = 300000, CAP = 2000;
const PRIZES = { riffle: [50000, 25000, 15000, 10000, 5000], kicker: [25000, 15000, 10000, 6000, 3000], nona: [25000, 15000, 10000, 6000, 3000], radix: [10000, 6000, 4000, 2500, 1500], twofold: [10000, 6000, 4000, 2500, 1500], sweep: [10000, 6000, 4000, 2500, 1500], tessel: [10000, 6000, 4000, 2500, 1500], glyph: [10000, 6000, 4000, 2500, 1500], fourfall: [10000, 6000, 4000, 2500, 1500], tali: [10000, 6000, 4000, 2500, 1500], patience: [10000, 6000, 4000, 2500, 1500] };
const GAMES = Object.keys(PRIZES), isGame = g => GAMES.includes(g);
fs.mkdirSync(DIR, { recursive: true });

// ---- accounts: username (= profile name) + password, stored hashed with scrypt ----
const ACCF = path.join(DIR, '_acc.json'); let accs = {};
try { accs = JSON.parse(fs.readFileSync(ACCF, 'utf8')); } catch (e) {}
const saveAcc = () => { fs.writeFileSync(ACCF + '.tmp', JSON.stringify(accs)); fs.renameSync(ACCF + '.tmp', ACCF); };
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const sameHash = (pw, a) => crypto.timingSafeEqual(Buffer.from(hashPw(pw, a.salt), 'hex'), Buffer.from(a.hash, 'hex'));
const accOf = id => Object.keys(accs).find(k => accs[k].id === id);
const fails = new Map();
const throttled = k => { const f = fails.get(k); return f && f.n >= 8 && Date.now() - f.t < 15 * 60000; };
const failed = k => { const f = fails.get(k); fails.set(k, { n: f && Date.now() - f.t < 15 * 60000 ? f.n + 1 : 1, t: Date.now() }); };
function body(req, cb) { let s = ''; req.on('data', c => { s += c; if (s.length > 4000) req.destroy(); }); req.on('end', () => { try { cb(JSON.parse(s)); } catch (e) { cb(null); } }); }
function account(req, res, which) {
  body(req, o => {
    if (!o || typeof o !== 'object') return send(res, 400, '{"err":"Bad request"}');
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const pw = typeof o.password === 'string' ? o.password : '';
    if (which === 'register') {
      const id = String(o.id || ''); if (!/^[A-Za-z0-9_-]{16,64}$/.test(id)) return send(res, 400, '{"err":"Bad request"}');
      if (pw.length < 6 || pw.length > 64) return send(res, 200, '{"err":"Password needs 6 to 64 characters"}');
      let prof; try { prof = JSON.parse(fs.readFileSync(path.join(DIR, id + '.json'), 'utf8')); } catch (e) { return send(res, 200, '{"err":"Sync your profile first"}'); }
      if (accOf(id)) return send(res, 200, '{"err":"This profile already has an account"}');
      const k = String(prof.name || '').toLowerCase(); if (!k || accs[k]) return send(res, 200, '{"err":"That username already has an account"}');
      const salt = crypto.randomBytes(16).toString('hex'); accs[k] = { id, salt, hash: hashPw(pw, salt) }; saveAcc();
      return send(res, 200, JSON.stringify({ ok: true, name: prof.name }));
    }
    if (which === 'login') {
      const k = String(o.name || '').toLowerCase(), tk = ip + '|' + k;
      if (throttled(tk)) return send(res, 200, '{"err":"Too many attempts, try again in 15 minutes"}');
      const a = accs[k];
      if (!a || !sameHash(pw, a)) { failed(tk); return send(res, 200, '{"err":"Wrong username or password"}'); }
      fails.delete(tk); return send(res, 200, JSON.stringify({ ok: true, id: a.id }));
    }
    if (which === 'password') {
      const id = String(o.id || ''), k = accOf(id), np = typeof o.new === 'string' ? o.new : '';
      if (!k) return send(res, 200, '{"err":"No account"}');
      if (np.length < 6 || np.length > 64) return send(res, 200, '{"err":"New password needs 6 to 64 characters"}');
      const tk = ip + '|' + k; if (throttled(tk)) return send(res, 200, '{"err":"Too many attempts, try again later"}');
      const a = accs[k];
      if (!sameHash(String(o.old || ''), a)) { failed(tk); return send(res, 200, '{"err":"Current password is wrong"}'); }
      a.salt = crypto.randomBytes(16).toString('hex'); a.hash = hashPw(np, a.salt); saveAcc();
      return send(res, 200, '{"ok":true}');
    }
    send(res, 404, '{}');
  });
}

const mkey = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const prevKey = () => { const n = new Date(); return mkey(new Date(n.getFullYear(), n.getMonth() - 1, 1)); };

// ---- username rules (keep in sync with the game) ----
const BADS = ['fuck','shit','bitch','cunt','nigg','fagg','whore','slut','rapist','nazi','hitler','porn','asshole','bastard','retard','tranny','kike','chink','spick','wetback','pussy','twat','wank','jizz','blowjob','cocksuck','penis','vagina','pizda','cacat','labagiu','dickhead','motherf','cumshot','molest','paedo','incest'];
const BADX = ['ass','dick','cock','cum','fag','sex','pula','pule','muie','curva','coon','rape','kkk','anal','tit','tits','nig','hoe','fut'];
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i', '|': 'i' };
function bad(n) {
  const l = String(n).toLowerCase(), k = l.replace(/[013457@$!|]/g, c => LEET[c]).replace(/[^a-z]/g, ''), t = k.replace(/(.)\1+/g, '$1');
  return BADS.some(w => k.includes(w) || t.includes(w)) || BADX.includes(k) || l.split(/[^a-z0-9]+/).some(x => x && BADX.includes(x));
}
const okName = n => typeof n === 'string' && /^[A-Za-z0-9_.-]{3,16}$/.test(n) && !bad(n);
const num = (v, max) => Math.max(0, Math.min(max, Math.round(+v || 0)));

// ---- rooms (online.js, built from src/online.js) and the avatar list, which comes in the same file ----
let makeRooms = null; try { makeRooms = require('./online.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; console.log('no online.js, playing online is off'); }
const AV = makeRooms && makeRooms.avatars;
// Old avatars become new ones, see src/avatars.js. True if the profile changed.
const swapAvatars = o => !!(AV && o && o.games) && AV.migrate(o, o.saves);

// ---- in-memory index ----
const idx = new Map(), names = new Map();
// Profiles saved by the standalone Riffle have the game state at the top level: convert on the fly.
function migrate(o) {
  if (!o || o.games) return o;
  const own = (o.own && Array.isArray(o.own.av)) ? o.own.av : [0, 12, 20, 28];
  return {
    id: o.id, name: o.name, nm: o.nm || '', acct: o.acct ? 1 : 0, upd: o.upd || 0, sync: 1,
    av: 'riffle:' + (Number.isInteger(o.av) ? o.av : 12),
    unlocked: [...new Set([0, 12, 20, 28, ...own].map(i => 'riffle:' + i)), 'nona:a_fox', 'nona:p_classic', 'radix:root', 'radix:ring', 'radix:orbit', 'radix:delta'],
    claimed: o.claimed ? { riffle: String(o.claimed) } : {},
    games: { riffle: { xp: o.xp || 0, streak: o.bs || 0, best: o.bw || 0, season: o.season || '', level: Math.floor((o.xp || 0) / 500), coins: o.bal || 0 } },
    saves: { riffle: JSON.stringify(o) }
  };
}
function reg(id, o) {
  const old = idx.get(id);
  if (old && old.name && names.get(old.name.toLowerCase()) === id) names.delete(old.name.toLowerCase());
  const e = { name: String(o.name || 'Player'), av: String(o.av || '').slice(0, 40), games: {}, claimed: o.claimed || {} };
  for (const g of GAMES) { const s = o.games && o.games[g]; if (s) e.games[g] = { xp: num(s.xp, 1e7), streak: num(s.streak, 9999), best: num(s.best, 1e12), top: num(s.top, 1e9), times: Array.isArray(s.times) ? [0, 1, 2].map(i => num(s.times[i], 1e9)) : undefined, season: String(s.season || '') }; }
  idx.set(id, e); names.set(e.name.toLowerCase(), id);
}
for (const f of fs.readdirSync(DIR)) {
  if (!f.endsWith('.json') || f[0] === '_') continue;
  try {
    const file = path.join(DIR, f), raw = fs.readFileSync(file, 'utf8'), o = migrate(JSON.parse(raw));
    if (swapAvatars(o)) { // happens once per profile; the file as it was is kept
      const keep = path.join(DIR, '_before-avatars'); fs.mkdirSync(keep, { recursive: true });
      if (!fs.existsSync(path.join(keep, f))) fs.writeFileSync(path.join(keep, f), raw);
      fs.writeFileSync(file + '.tmp', JSON.stringify(o)); fs.renameSync(file + '.tmp', file);
    }
    reg(f.slice(0, -5), o);
  } catch (e) { console.log('skipped ' + f + ': ' + e.message); }
}
const free = (n, id) => { const h = names.get(n.toLowerCase()); return !h || h === id; };
function gen(id) { let n; do { n = 'Player' + (1000 + Math.floor(Math.random() * 90000)); } while (!free(n, id)); return n; }

function put(id, o) {
  const f = path.join(DIR, id + '.json');
  let old = {}; try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {}
  o.id = id;
  if (!o.games || typeof o.games !== 'object') o = migrate(o);
  swapAvatars(o); // a page that was still open on the old version
  let name = typeof o.name === 'string' ? o.name.trim() : '';
  const cur = old.name, nm = old.nm || '';
  if (!cur) { if (!(okName(name) && free(name, id))) name = gen(id); o.nm = ''; }
  else if (name !== cur) {
    if (nm === mkey() || !okName(name) || !free(name, id)) { name = cur; o.nm = nm; } else o.nm = mkey();
  } else o.nm = nm;
  o.name = name;
  if (cur && name !== cur) { const ok = cur.toLowerCase(), a = accs[ok]; if (a && a.id === id) { delete accs[ok]; accs[name.toLowerCase()] = a; saveAcc(); } }
  fs.writeFileSync(f + '.tmp', JSON.stringify(o)); fs.renameSync(f + '.tmp', f);
  reg(id, o); track(id);
  return { ok: true, name: o.name, nm: o.nm };
}

const ranked = (g, season) => [...idx.entries()].map(([id, e]) => [id, e, e.games[g]]).filter(x => x[2] && x[2].season === season && x[2].xp > 0).sort((a, b) => b[2].xp - a[2].xp || b[2].best - a[2].best);
function lb(g, id) {
  const arr = ranked(g, mkey()), row = ([k, e, s], i) => ({ rank: i + 1, name: e.name, av: e.av, xp: s.xp, streak: s.streak, best: s.best, top: s.top, times: s.times, me: k === id });
  const pos = arr.findIndex(x => x[0] === id);
  return { game: g, season: mkey(), rows: arr.slice(0, 25).map(row), me: pos >= 25 ? row(arr[pos], pos) : null, prizes: PRIZES[g] };
}
// Standings are snapshotted per game, so a player whose game already rolled over to the new month still counts.
const BOARD = path.join(DIR, '_board.json'); let board = {};
try { board = JSON.parse(fs.readFileSync(BOARD, 'utf8')); } catch (e) {}
function track(id) {
  const e = idx.get(id); let ch = false;
  for (const g of GAMES) { const s = e.games[g]; if (!s || !s.season) continue;
    const m = ((board[s.season] = board[s.season] || {})[g] = board[s.season][g] || {}); if (m[id] !== s.xp) { m[id] = s.xp; ch = true; } }
  if (ch) { for (const k of Object.keys(board)) if (k < prevKey()) delete board[k]; fs.writeFileSync(BOARD + '.tmp', JSON.stringify(board)); fs.renameSync(BOARD + '.tmp', BOARD); }
}
for (const id of idx.keys()) track(id);
let fin = '';
function finalize() {
  const pk = prevKey(); if (fin === pk) return; fin = pk;
  const f = path.join(DIR, '_prizes2_' + pk + '.json'); if (fs.existsSync(f)) return;
  const out = {};
  for (const g of GAMES) out[g] = Object.entries((board[pk] || {})[g] || {}).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id], i) => ({ id, place: i + 1, coins: PRIZES[g][i] }));
  fs.writeFileSync(f, JSON.stringify(out));
}
function prize(g, id, claimed) {
  const pk = prevKey(); if (!(String(claimed || '') < pk)) return {};
  try {
    const w = JSON.parse(fs.readFileSync(path.join(DIR, '_prizes2_' + pk + '.json'), 'utf8'))[g].find(x => x.id === id);
    return w ? { month: pk, place: w.place, coins: w.coins } : {};
  } catch (e) { return {}; }
}

const hits = new Map(); setInterval(() => hits.clear(), 60000).unref();
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
  res.end(body);
};
const rooms = makeRooms && makeRooms({ file: path.join(DIR, '_online.json'), send, body, accOf, who: id => { const e = idx.get(id); return e ? { name: e.name, av: e.av } : null; }, env: process.env });
const srv = http.createServer((req, res) => {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (req.method === 'OPTIONS') return send(res, 204, '');
  let u; try { u = new URL(req.url, 'http://x'); } catch (e) { return send(res, 400, '{}'); }
  const p = u.pathname, on = p.startsWith('/api/online/');
  // Per minute: 200 for an address, but saving, leaderboards and prizes of a known profile and an online session have a count of their own, so friends on one Wi-Fi don't use up each other's.
  const own = on && rooms ? rooms.known(u) : 0; if (own < 0) return send(res, 429, '{"err":"slow"}');
  if (!own) {
    const id = (p.match(/^\/api\/profile\/([^/]+)$/) || [])[1] || ((p === '/api/lb' || p === '/api/prize') && u.searchParams.get('id')) || '', key = idx.has(id) ? 'id ' + id : ip, all = 'all ' + ip;
    const n = (hits.get(key) || 0) + 1, m = (hits.get(all) || 0) + 1; hits.set(key, n); hits.set(all, m);
    if (n > 200 || m > 1500) return send(res, 429, '{}');
  }
  finalize();
  if (on) return rooms ? rooms.handle(req, res, u) : send(res, 404, '{"err":"off"}');
  const m = p.match(/^\/api\/profile\/([A-Za-z0-9_-]{16,64})$/);
  if (m) {
    const f = path.join(DIR, m[1] + '.json');
    if (req.method === 'GET') return fs.readFile(f, 'utf8', (e, b) => { if (e) return send(res, 404, '{}'); try { send(res, 200, JSON.stringify(migrate(JSON.parse(b)))); } catch (x) { send(res, 500, '{}'); } });
    if (req.method === 'PUT') {
      let s = '', big = false;
      req.on('data', c => { s += c; if (s.length > MAX) { big = true; req.destroy(); } });
      req.on('end', () => {
        if (big) return;
        try {
          const o = JSON.parse(s);
          if (!o || typeof o !== 'object') throw 0;
          if (!fs.existsSync(f) && fs.readdirSync(DIR).length >= CAP) return send(res, 507, '{}');
          send(res, 200, JSON.stringify(put(m[1], o)));
        } catch (e) { send(res, 400, '{}'); }
      });
      return;
    }
  }
  const am = p.match(/^\/api\/account\/(register|login|password)$/);
  if (am && req.method === 'POST') return account(req, res, am[1]);
  const g = u.searchParams.get('game') || 'riffle';
  if (p === '/api/lb') return isGame(g) ? send(res, 200, JSON.stringify(lb(g, u.searchParams.get('id') || ''))) : send(res, 400, '{}');
  if (p === '/api/prize') return isGame(g) ? send(res, 200, JSON.stringify(prize(g, u.searchParams.get('id') || '', u.searchParams.get('claimed')))) : send(res, 400, '{}');
  if (p === '/' || p === '/index.html')
    return fs.readFile(path.join(__dirname, 'parlor.html'), (e, b) => e ? send(res, 404, 'not found', 'text/plain') : send(res, 200, b, 'text/html; charset=utf-8'));
  send(res, 404, 'not found', 'text/plain');
}).listen(PORT, '127.0.0.1', () => console.log('pocket deck on ' + srv.address().port));
