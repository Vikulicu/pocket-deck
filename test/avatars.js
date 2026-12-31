// The avatar collection: every old id finds a new one, nobody loses any, and a purchase is paid exactly once whatever happens in between.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), A = require('../src/avatars.js'), PORT = (+process.env.SMOKE_PORT || 3999) + 50, URL = 'http://127.0.0.1:' + PORT;
let fail = 0; const check = (ok, what) => { if (!ok) fail++; console.log(what, ok ? 'ok' : 'FAILED'); };
// Every avatar there was before, with its rarity (0-3, mythic counts as 3)
const WAS = {}; const put = (g, ids, r) => ids.split(' ').forEach((k, i) => { WAS[g + ':' + (k === '-' ? i : k)] = +r[i]; });
put('riffle', Array(36).fill('-').join(' '), '000111231223' + '00011123' + '00011223' + '00011123');
put('nona', 'b1 b2 b3 b4 b5 b7 b8 b9 bc a_fox a_cat a_frog a_panda a_owl a_wolf a_shiba a_koi a_dragon p_classic p_coder p_skater p_chef p_explore p_dj p_astro p_cyber f_onigiri f_avo f_crois f_donut f_boba f_sushi f_ramen f_matcha f_truffle', '000112233' + '000112233' + '00112233' + '001112233');
put('radix', 'root ring orbit delta tri eclipse sigma nova inf', '000011122');
const ids = Object.keys(WAS), START = ['riffle:0', 'riffle:12', 'riffle:20', 'riffle:28', 'nona:a_fox', 'nona:p_classic', 'radix:root', 'radix:ring', 'radix:orbit', 'radix:delta'];
const old = (own, av) => ({ id: 'x', name: 'Test', av: av || 'riffle:12', unlocked: [...new Set(START.concat(own))], games: {} });
const swap = p => { const a = JSON.parse(JSON.stringify(p)); A.migrate(a, a.saves); return a; }, rar = id => A.MAP[id].rar;

check(ids.length === 80 && A.CAT.length === 40 && A.CAT.filter(a => a.kind === 'a').length === 20 && [0, 1, 2, 3].every(r => A.CAT.some(a => a.rar === r)), '80 old avatars, 40 new ones, half of them animals, four rarities');
check(ids.every(id => A.MAP[A.now(id)] && (A.MAP[id] || A.OLD[id]) && rar(A.now(id)) >= WAS[id]) && Object.keys(A.OLD).every(id => id in WAS), 'every old id has a new avatar, never of lower rarity');
check(ids.every(id => { const p = swap(old([id], id)); return p.av === A.now(id) && p.unlocked.includes(p.av) && p.unlocked.length === new Set(START.concat(id)).size; }), 'each old avatar alone: still worn, still owned');
check(ids.every(a => ids.every(b => { const p = swap(old([a, b])), n = p.unlocked.filter(x => !A.STARTERS.includes(x)).map(rar).sort(), o = [...new Set([a, b])].filter(x => !START.includes(x)).map(x => WAS[x]).sort(); return n.length === o.length && o.every((r, i) => n[i] >= r); })), 'any two old avatars become two new ones, each as rare or rarer');
let same = true, count = true; for (let i = 0; i < 3000; i++) { const own = ids.filter(() => Math.random() < i / 3000), o = old(own), p = swap(o), q = swap(p); same = same && JSON.stringify(p) === JSON.stringify(q) && !A.migrate(p, {}); count = count && p.unlocked.length === Math.min(40, o.unlocked.length) && p.unlocked.every(id => A.MAP[id]); }
check(count, 'random collections: as many as before, up to all 40'); check(same, 'a second run changes nothing');
const all = swap(old(ids)); check(all.unlocked.length === 40, 'owner of everything gets everything');
check(swap(Object.assign(all, { unlocked: all.unlocked.concat(ids) })).unlocked.length === 40 && swap({ ...swap(old(['nona:b4'])), unlocked: swap(old(['nona:b4'])).unlocked.concat('nona:b4') }).unlocked.length === 11, 'old ids sent again by an old page give nothing twice');
check(swap({ ...old([]), saves: { nona: JSON.stringify({ unlockedAvatars: ['bc'] }), riffle: JSON.stringify({ own: { av: [34] } }), radix: '{broken' } }).unlocked.length === 12, 'avatars only a game knew about are found');
check(A.now('nonsense') === A.DEFAULT && A.now('__proto__') === A.DEFAULT && A.now('constructor') === A.DEFAULT, 'an unknown id shows the default');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatars-')), data = path.join(dir, 'data'); fs.mkdirSync(data);
  for (const f of ['server.js', 'parlor.html', 'online.js']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  const season = (d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'))(new Date()), g = { nona: { xp: 500, streak: 1, best: 1, season, level: 1, coins: 5 } }, file = id => path.join(data, id + '.json');
  const A1 = 'a'.repeat(32), A2 = 'b'.repeat(32), A3 = 'c'.repeat(32), raw = JSON.stringify({ ...old(ids, 'nona:a_dragon'), id: A1, name: 'Everything', nm: 'Everything', upd: 5, games: g });
  fs.writeFileSync(file(A1), raw); fs.writeFileSync(file(A2), JSON.stringify({ id: A2, name: 'Standalone', nm: 'Standalone', upd: 5, av: 27, own: { av: [0, 12, 20, 28, 27] }, xp: 900, bal: 70, season }));
  let srv, exit; const up = async () => { srv = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT } }); exit = new Promise(r => srv.once('exit', r)); await new Promise(r => srv.stdout.on('data', d => String(d).includes('pocket deck on') && r())); }, down = async () => { srv.kill(); await exit; };
  await up(); const b = await chromium.launch();
  try {
    /* ---- server ---- */
    const read = id => JSON.parse(fs.readFileSync(file(id), 'utf8')), s1 = fs.readFileSync(file(A1), 'utf8');
    check(read(A1).unlocked.length === 40 && read(A1).av === 'pd:axolotl' && read(A1).name === 'Everything' && read(A1).upd === 5, 'server: the stored profile has the new avatars, the rest is as it was');
    check(fs.readFileSync(path.join(data, '_before-avatars', A1 + '.json'), 'utf8') === raw, 'server: the file from before is kept');
    check(read(A2).unlocked.includes('pd:axolotl') && read(A2).av === 'pd:axolotl' && JSON.parse(read(A2).saves.riffle).bal === 70, 'server: a profile from standalone Riffle too');
    await down(); await up(); check(fs.readFileSync(file(A1), 'utf8') === s1 && fs.readFileSync(path.join(data, '_before-avatars', A1 + '.json'), 'utf8') === raw, 'server: a restart changes nothing');
    const r = await fetch(URL + '/api/profile/' + A3, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...old(['nona:b4'], 'nona:b4'), id: A3, name: 'OldPage', nm: 'OldPage', upd: 9, games: g }) });
    check(r.ok && read(A3).av === 'pd:clock' && read(A3).unlocked.length === 11, 'server: a page still open on the old version is swapped when it saves');

    /* ---- device ---- */
    const open = async (seed, w = 412, h = 892) => { const c = await b.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(); p.on('pageerror', e => { fail++; console.log('PAGE ERROR', e.message); }); if (seed) { await p.route('**/seed', r => r.fulfill({ contentType: 'text/html', body: '' })); await p.goto(URL + '/seed'); await p.evaluate(s => { for (const k in s) localStorage.setItem(k, s[k]); }, seed); } await p.goto(URL); await p.waitForTimeout(600); return p; };
    const P = p => p.evaluate(() => JSON.parse(localStorage.getItem('parlor-v1'))), prof = o => ({ 'parlor-v1': JSON.stringify({ ...o, sync: 0, claimed: {}, upd: 7 }) });
    let p = await open(prof(old(ids, 'nona:p_cyber'))), d = await P(p); check(d.unlocked.length === 40 && d.av === 'nona:a_koi' && d.upd === 7, 'device: everything is swapped on opening');
    await p.reload(); await p.waitForTimeout(500); check(JSON.stringify(await P(p)) === JSON.stringify(d), 'device: a reload changes nothing');
    check(await p.evaluate(ids => ids.every(id => { const e = document.createElement('div'); e.innerHTML = avHtml(id, 38); return e.querySelector('img').src.length > 500; }), ids), 'device: every old id still has a picture'); await p.context().close();
    p = await open({ ...prof(old([])), nona_v2: JSON.stringify({ unlockedAvatars: ['a_fox', 'p_classic', 'b4'] }) }); check((await P(p)).unlocked.includes('pd:clock'), 'device: avatars from a game\'s own save'); 
    await p.evaluate(() => { openGame('nona'); }); await p.waitForFunction('loaded.nona && !deckBusy'); check((await P(p)).unlocked.length === 11, 'opening that game adds nothing'); await p.context().close();

    /* ---- the page ---- */
    p = await open(); const buy = async (av, g) => { await p.evaluate(() => ACT.avatars()); await p.click('[data-av="' + av + '"]'); if (g) await p.click('[data-pay=' + g + ']'); };
    await p.evaluate(() => ACT.avatars()); const grid = await p.evaluate(() => [...document.querySelectorAll('.ag [data-av]')].map(e => e.dataset.av)), R = grid.slice(10).map(rar);
    check(grid.length === 40 && grid.slice(0, 10).every(id => A.STARTERS.includes(id)) && R.every((r, i) => !i || r >= R[i - 1]), 'page: owned first, then by rarity');
    await p.click('[data-kind=a]'); const an = await p.locator('.ag [data-av]').count(); await p.click('[data-kind=o]'); check(an === 20 && await p.locator('.ag [data-av]').count() === 20, 'page: animals and objects'); await p.click('[data-kind=""]');
    await p.click('[data-av="riffle:19"]'); check(await p.locator('[data-act=buyav]').count() === 0 && (await p.textContent('.avb')).includes('cases'), 'page: a case-only avatar cannot be bought');

    /* ---- buying, in each of the games ---- */
    const SK = await p.evaluate('SK'), games = Object.keys(SK), coins = g => p.evaluate(([k, g]) => { const s = JSON.parse(localStorage.getItem(k)); return g === 'riffle' ? s.bal : g === 'radix' ? s.progression.coins : s.coins; }, [SK[g], g]);
    const paid = g => p.evaluate(k => (JSON.parse(localStorage.getItem(k)).paid || []).length, SK[g]), done = () => p.waitForFunction('!P.buy && !avBusy', null, { timeout: 20000 });
    const frame = async g => { await p.evaluate(g => openGame(g), g); await p.waitForFunction(g => loaded[g] && active === g && !deckBusy, g); return (await (await p.evaluateHandle(g => frames[g], g)).asElement().contentFrame()); }, leave = async () => { await p.evaluate('closeGame()'); await p.waitForFunction('!active && !deckBusy'); };
    const setCoins = async (g, n) => { const f = await frame(g); await f.evaluate(([g, n]) => { if (g === 'riffle') S.bal = n; else if (g === 'nona') state.coins = n; else if (g !== 'radix') S.coins = n; __save(); }, [g, n]); await leave(); };
    for (const g of games) if (g !== 'radix') await setCoins(g, 5000);
    // Radix keeps its state to itself: write its save while it is not loaded
    await frame('radix'); await leave(); await p.evaluate('askSave("radix")'); await p.evaluate('killFrame("radix")'); await p.waitForTimeout(100); await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.progression.coins = 5000; localStorage.setItem(k, JSON.stringify(s)); }, SK.radix);
    const cheap = A.CAT.filter(a => a.price && a.price <= 4000 && !A.STARTERS.includes(a.id)); let good = '';
    for (const [i, g] of games.entries()) { const a = cheap[i], was = await coins(g); await buy(a.id, g); if (i % 2) await p.click('[data-act=buyav]'); else await p.evaluate(() => { ACT.buyav(); ACT.buyav(); }); await done(); const x = await P(p); if (was - await coins(g) !== a.price || !x.unlocked.includes(a.id) || x.av !== a.id || await paid(g) !== 1) good += ' ' + g + ' ' + was + '>' + await coins(g); }
    check(!good, 'buying: every game pays once and only its own coins' + good);
    await p.waitForTimeout(2500); check(await p.evaluate('Object.keys(frames).length') <= 3, 'buying: games loaded only to pay are closed again');
    // what was paid is still known after the game was closed, opened and saved again
    let lost = ''; for (const g of games) { await p.evaluate(g => killFrame(g), g); await frame(g); await leave(); await p.evaluate(g => askSave(g), g); if (await paid(g) !== 1) lost += ' ' + g; } check(!lost, 'buying: every game remembers what was paid' + lost);
    const poor = await coins('sweep'), big = 'riffle:18'; await buy(big); check(await p.locator('[data-act=buyav]').isDisabled() && await p.locator('[data-pay]:enabled').count() === 0, 'not enough coins: nothing to press');
    // the shell can be wrong about a balance; the game has the last word
    await p.evaluate(av => { avPay = 'sweep'; P.buy = { id: gid(), av, g: 'sweep', cost: 18000 }; saveP(); settle(); }, big); await done(); check(await coins('sweep') === poor && !(await P(p)).unlocked.includes(big) && (await p.textContent('#sheet')).includes('Not enough'), 'not enough coins: the game says no and nothing changes');

    /* ---- reloads in the middle ---- */
    const reload = async () => { await p.reload(); await p.waitForFunction('typeof settle === "function"'); await p.waitForTimeout(300); await done(); };
    const left = A.CAT.filter(a => a.price && a.price <= 6000 && !cheap.slice(0, games.length).includes(a) && !A.STARTERS.includes(a.id)); await setCoins('twofold', 90000); await p.reload(); await p.waitForTimeout(500);
    let c0 = await coins('twofold'), n0 = await paid('twofold'), a = left.shift();
    await p.evaluate(av => { P.buy = { id: gid(), av, g: 'twofold', cost: AvCat.MAP[av].price }; saveP(); }, a.id); await reload(); check(c0 - await coins('twofold') === a.price && (await P(p)).unlocked.includes(a.id), 'reload before the game was asked: paid once, unlocked');
    a = left.shift(); c0 = await coins('twofold'); await p.evaluate(([k, av]) => { const b = P.buy = { id: gid(), av, g: 'twofold', cost: AvCat.MAP[av].price }; saveP(); const s = JSON.parse(localStorage.getItem(k)); s.coins -= b.cost; s.paid.push(b.id); localStorage.setItem(k, JSON.stringify(s)); }, [SK.twofold, a.id]);
    await reload(); check(c0 - await coins('twofold') === a.price && (await P(p)).unlocked.includes(a.id), 'reload after the game paid: not charged again, unlocked');
    let bad = ''; for (const ms of [0, 40, 120, 260, 500]) { const a = left.shift(); if (!a) break; c0 = await coins('twofold'); n0 = await paid('twofold'); await buy(a.id, 'twofold'); await p.evaluate(() => { ACT.buyav(); }); await p.waitForTimeout(ms); await reload(); if (c0 - await coins('twofold') !== a.price || await paid('twofold') !== n0 + 1 || !(await P(p)).unlocked.includes(a.id)) bad += ' ' + ms + 'ms'; }
    check(!bad, 'reload at any moment: paid once, unlocked' + bad); await p.reload(); await p.waitForTimeout(700); check((await P(p)).buy === null, 'nothing is left open');
    await p.context().close();

    /* ---- cases, and the buttons that used to open a shop ---- */
    p = await open(); let f = await (async () => { await p.evaluate(() => openGame('riffle')); await p.waitForFunction('loaded.riffle && !deckBusy'); return p.frames().at(-1); })();
    await f.evaluate(() => { ['fc', 'bk', 'cs'].forEach(k => { S.own[k] = ITEMS[k].map((_, i) => i); }); S.cases = 1; AC.open(); }); await p.waitForFunction('P.unlocked.length === 11', null, { timeout: 9000 });
    const won = await f.evaluate('S.won[0]'); check((await P(p)).unlocked.includes(won), 'a Riffle case holds an avatar'); await p.waitForTimeout(6000); await f.evaluate(() => PB.openAvatars()); await p.waitForFunction(`curSheet === 'avs' && !document.getElementById('sheet').hidden`); check(true, 'games open the shared page');
    if (process.env.SHOTS) for (const [w, h] of [[360, 640], [412, 892], [1440, 810]]) { await p.setViewportSize({ width: w, height: h }); const s = n => p.waitForTimeout(500).then(() => p.screenshot({ path: process.env.SHOTS + '/' + n + '-' + w + '.png' })); await p.evaluate(() => ACT.avatars()); await s('grid'); await p.evaluate(() => { P.name = 'Player'; avSel = 'nona:f_avo'; openAvatars(); }); await s('buy'); await p.evaluate(() => openProfile()); await s('prof'); }
    await p.context().close();
  } catch (e) { fail++; console.log('stopped: ' + e.stack.split('\n').slice(0, 4).join(' | ') + ' FAILED'); } finally { await b.close(); await down(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log(fail ? fail + ' problem(s)' : 'all good'); process.exit(fail ? 1 : 0);
})();
