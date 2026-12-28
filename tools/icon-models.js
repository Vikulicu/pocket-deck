// Every icon is a small Three.js model. All of them share the materials, lights and camera in studio().
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const { PI, cos, sin } = Math;

/* ---------- one material family: smooth toy plastic with a soft clear coat ---------- */
const C = { gold: '#ffc637', goldDeep: '#ff9a1f', cream: '#fff1dc', violet: '#7a4dff', violetDeep: '#4a2bd0', teal: '#12c9b0', coral: '#ff5a6e', ink: '#2c2752', mint: '#5ff0bd', sky: '#3d9bff' };
const plastic = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .42, metalness: 0, clearcoat: .55, clearcoatRoughness: .3, sheen: .3, sheenRoughness: .6, sheenColor: new THREE.Color(color), ...o });
const metal = (color, o = {}) => plastic(color, { metalness: .12, roughness: .32, clearcoat: .8, clearcoatRoughness: .2, ...o });

/* ---------- shape helpers ---------- */
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const box = (w, h, d, r, m, x, y, z) => mesh(new RoundedBoxGeometry(w, h, d, 8, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)), m, x, y, z);
const ball = (r, m, x, y, z) => mesh(new THREE.SphereGeometry(r, 48, 32), m, x, y, z);
const group = (...a) => { const g = new THREE.Group(); if (a.length) g.add(...a); return g; };
// Rounded polyline as a lathe profile: points are [radius, height, cornerRadius]
function lathe(pts, m, seg = 128) {
  const p = new THREE.Path(), v = pts.map(a => new THREE.Vector2(a[0], a[1]));
  p.moveTo(v[0].x, v[0].y);
  for (let i = 1; i < v.length - 1; i++) {
    const r = pts[i][2] || 0, a = v[i].clone().sub(v[i - 1]), b = v[i + 1].clone().sub(v[i]), k = Math.min(r, a.length() / 2, b.length() / 2);
    const s = v[i].clone().addScaledVector(a.normalize(), -k), e = v[i].clone().addScaledVector(b.normalize(), k);
    p.lineTo(s.x, s.y); if (k) p.quadraticCurveTo(v[i].x, v[i].y, e.x, e.y);
  }
  p.lineTo(v.at(-1).x, v.at(-1).y);
  const pt = []; for (const c of p.curves) { const q = c.getPoints(c.isLineCurve ? 1 : 10); if (pt.length) q.shift(); pt.push(...q); }
  const g = new THREE.LatheGeometry(pt, seg); return mesh(g, m);
}
// Extrude with a fat rounded bevel, centred on z
function puff(shape, depth, bevel, m) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(.001, depth - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 10, curveSegments: 40 });
  g.translate(0, 0, -Math.max(.001, depth - 2 * bevel) / 2); return mesh(g, m);
}
// Polygon with every corner rounded by r
function rounded(points, r) {
  const s = new THREE.Shape(), n = points.length, v = points.map(p => new THREE.Vector2(...p));
  v.forEach((c, i) => { const a = v[(i + n - 1) % n].clone().sub(c), b = v[(i + 1) % n].clone().sub(c), k = Math.min(r, a.length() / 2, b.length() / 2);
    const p = c.clone().addScaledVector(a.normalize(), k), q = c.clone().addScaledVector(b.normalize(), k);
    i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y); s.quadraticCurveTo(c.x, c.y, q.x, q.y); });
  s.closePath(); return s;
}

/* ---------- shared parts ---------- */
document.fonts.add(await new FontFace('Icon', 'url(/@fontsource/nunito/files/nunito-latin-900-normal.woff2)').load()); // OFL, used only while rendering
const at = (o, x = 0, y = 0, z = 0, rz = 0, k = 1) => { o.position.set(x, y, z); o.rotation.z = rz; o.scale.multiplyScalar(k); return o; };
// Printed text, centred: painted on a clear plate that takes the same light as the surface under it. size = letter height
function text(t, size, _, m) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), F = '900 300px Icon'; x.font = F; const b = x.measureText(t), w = Math.ceil(b.actualBoundingBoxLeft + b.actualBoundingBoxRight) + 20, h = Math.ceil(b.actualBoundingBoxAscent + b.actualBoundingBoxDescent) + 20;
  c.width = w; c.height = h; x.font = F; x.fillStyle = '#fff'; x.fillText(t, 10 + b.actualBoundingBoxLeft, 10 + b.actualBoundingBoxAscent);
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 8; const k = size / 210, mm = m.clone(); mm.alphaMap = null; mm.map = tex; mm.transparent = true; mm.alphaTest = .02;
  const o = mesh(new THREE.PlaneGeometry(w * k, h * k), mm); o.geometry.translate(0, 0, .012); o.castShadow = false; return o;
}
// Suits, about 2 units tall
const SUIT = {
  heart() { const h = new THREE.Shape(); h.moveTo(0, -1); h.bezierCurveTo(-.5, -.62, -1.08, -.2, -1.08, .36); h.bezierCurveTo(-1.08, 1.1, -.2, 1.16, 0, .52); h.bezierCurveTo(.2, 1.16, 1.08, 1.1, 1.08, .36); h.bezierCurveTo(1.08, -.2, .5, -.62, 0, -1); return [h]; },
  diamond() { return [rounded([[0, 1.12], [.86, 0], [0, -1.12], [-.86, 0]], .2)]; },
  spade() { const h = new THREE.Shape(); h.moveTo(-.12, 1.02); h.quadraticCurveTo(0, 1.14, .12, 1.02); h.bezierCurveTo(.45, .6, 1.08, .3, 1.08, -.2); h.bezierCurveTo(1.08, -.84, .3, -.88, .1, -.42); h.quadraticCurveTo(0, -.3, -.1, -.42); h.bezierCurveTo(-.3, -.88, -1.08, -.84, -1.08, -.2); h.bezierCurveTo(-1.08, .3, -.45, .6, -.12, 1.02); return [h, stem()]; },
  club() { const c = (x, y) => { const q = new THREE.Shape(); q.absarc(x, y, .5, 0, PI * 2); return q; }; return [c(0, .56), c(-.54, -.18), c(.54, -.18), rounded([[-.3, .3], [.3, .3], [.3, -.3], [-.3, -.3]], .1), stem()]; }
};
const stem = () => Object.assign(rounded([[-.17, 0], [.17, 0], [.2, -.55], [.52, -1.08], [-.52, -1.08], [-.2, -.55]], .09), { thin: 1 });
const suit = (n, depth, bevel, m) => group(...SUIT[n]().map(s => puff(s, s.thin ? depth * .8 : depth, s.thin ? Math.min(bevel, .1) : bevel, m)));
const RED = '#ff4058', INK = '#2a2740';
function card(rank, sn, w = 2, h = 2.8) {
  const m = plastic(sn === 'heart' || sn === 'diamond' ? RED : INK, { roughness: .35 }), g = group(puff(rounded([[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]], .3), .2, .07, plastic('#fffaf2')));
  g.add(at(text(rank, w * .25, 0, m), -w * .27, h * .32, .1), at(suit(sn, .16, .05, m), w * .08, -h * .13, .1, 0, w * .31)); return g;
}
function back(color, w = 2, h = 2.8) {
  const g = group(puff(rounded([[-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2], [-w / 2, -h / 2]], .3), .2, .07, plastic('#fffaf2')), at(puff(rounded([[-w / 2 + .17, h / 2 - .17], [w / 2 - .17, h / 2 - .17], [w / 2 - .17, -h / 2 + .17], [-w / 2 + .17, -h / 2 + .17]], .2), .12, .05, plastic(color)), 0, 0, .08));
  const p = plastic('#fff', { color: new THREE.Color(color).lerp(new THREE.Color('#fff'), .55) });
  for (let y = -2; y <= 2; y++) for (let x = -1; x <= 1; x++) if (!((x + y) % 2)) g.add(at(puff(rounded([[0, .24], [.2, 0], [0, -.24], [-.2, 0]], .05), .1, .035, p), x * .46, y * .46, .15));
  return g;
}
function chip(color, label) {
  const g = group(), r = lathe([[0, -.2], [1.4, -.2, .1], [1.4, .2, .1], [1.02, .2, .04], [.98, .13, .03], [0, .13]], plastic(color), 96); r.rotation.x = PI / 2; g.add(r);
  for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6, b = box(.36, .5, .44, .08, plastic(C.cream), 1.2 * cos(a), 1.2 * sin(a), 0); b.rotation.z = a; g.add(b); }
  if (label) g.add(at(text(label, label.length > 2 ? .56 : .74, .07, plastic('#fff')), 0, 0, .13)); return g;
}
const lay = (o, y) => { const g = group(o); o.rotation.x = -PI / 2; g.position.y = y; return g; };
function trophy() {
  const gold = metal(C.gold), g = group(lathe([[0, -.35], [.3, -.35, .08], [.95, .25, .5], [1.12, 1.5, .1], [1.24, 1.62, .06], [1.1, 1.7, .06], [.96, 1.5, .1], [.8, .5, .4], [0, .2]], gold), lathe([[0, -1], [.42, -1, .05], [.2, -.78, .1], [.17, -.4, .1], [.3, -.3, .05], [0, -.25]], metal(C.goldDeep)));
  for (const s of [-1, 1]) g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.98, 1.3], [1.5, 1.32], [1.68, .9], [1.36, .4], [.82, .26]].map(p => new THREE.Vector3(p[0] * s, p[1], 0))), 64, .13, 20), gold));
  g.add(box(1.5, .5, 1.5, .14, plastic(C.violet), 0, -1.24, 0), box(1.9, .3, 1.9, .13, plastic(C.violetDeep), 0, -1.6, 0));
  const st = puff(star(.42, .2), .22, .08, plastic(C.cream)); st.position.set(0, .86, 1.03); st.rotation.x = .12; g.add(st); return g;
}
const star = (R, r, n = 5) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = i * PI / n + PI / 2, q = i % 2 ? r : R; p.push([q * cos(a), q * sin(a)]); } return rounded(p, R * .16); };
function medal(color, ribbon) {
  const g = group(), n = 14, p = []; for (let i = 0; i < n * 2; i++) { const a = i * PI / n, q = i % 2 ? 1.22 : 1.44; p.push([q * cos(a), q * sin(a)]); }
  for (const s of [-1, 1]) { const t = puff(rounded([[-.4, .9], [.4, .9], [.4, -.98], [0, -.66], [-.4, -.98]], .08), .2, .07, plastic(ribbon)); at(t, s * .66, -1.32, -.16, s * .3); g.add(t); }
  g.add(puff(rounded(p, .16), .42, .14, metal(color)));
  const ring = lathe([[0, 0], [1.05, 0, .02], [1.05, .14, .06], [.92, .14, .05], [.88, .05, .03], [0, .05]], metal(new THREE.Color(color).multiplyScalar(.72)), 96); ring.rotation.x = PI / 2; ring.position.z = .18; g.add(ring); return g;
}
function bars(cols) { const g = group(box(3, .3, 1.1, .14, plastic(C.violetDeep), 0, -1.35, 0)); cols.forEach((c, i) => { const h = .9 + i * .72; g.add(box(.72, h, .72, .2, plastic(c), -.95 + i * .95, -1.2 + h / 2, 0)); }); return g; }
function gear() {
  const p = [], n = 8; for (let i = 0; i < n; i++) { const a = i * 2 * PI / n; for (const [d, r] of [[-.24, 1.12], [-.17, 1.5], [.17, 1.5], [.24, 1.12]]) p.push([r * cos(a + d), r * sin(a + d)]); }
  const s = rounded(p, .1), h = new THREE.Path(); h.absarc(0, 0, .56, 0, PI * 2, true); s.holes.push(h);
  const g = group(puff(s, .7, .16, plastic('#a9b4d6'))), r = lathe([[.5, -.2], [.74, -.2, .06], [.74, .2, .1], [.5, .2, .06], [.5, -.2]], plastic(C.violet), 96); r.rotation.x = PI / 2; r.position.z = .3; g.add(r); return g;
}
function mineBall(r) {
  const g = group(ball(r, plastic('#3b3560', { roughness: .3 }), 0, 0, 0)), horn = metal(C.coral);
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [.62, .62, .48], [-.62, .62, .48], [.62, -.62, .48], [-.62, -.62, .48], [0, 0, 1]]) { const v = new THREE.Vector3(x, y, z).normalize(), m = mesh(new THREE.CapsuleGeometry(r * .17, r * .34, 8, 24), horn); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); m.position.copy(v.multiplyScalar(r * 1.05)); g.add(m); }
  return g;
}
const tile = (x, y, c, t, tc = '#fff', z = 0) => { const g = group(box(.92, .92, .42, .17, plastic(c))); if (t) g.add(at(text(t, .5, .05, plastic(tc)), 0, 0, .21)); g.position.set(x, y, z); return g; };

/* ---------- the objects ---------- */
export const ICONS = {
  coin() {
    const g = group(), body = lathe([[0, -.2], [1.18, -.2, .02], [1.24, -.26, .06], [1.5, -.26, .13], [1.5, .26, .13], [1.24, .26, .06], [1.18, .17, .05], [0, .17]], metal(C.gold));
    body.rotation.x = PI / 2; g.add(body);
    const face = mesh(new THREE.CylinderGeometry(1.16, 1.16, .02, 96), metal(C.goldDeep), 0, 0, .175); face.rotation.x = PI / 2; g.add(face);
    // raised pip: a soft four-point star
    const pts = []; for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 2, r = i % 2 ? .46 : .98; pts.push([r * cos(a), r * sin(a)]); }
    const star = puff(rounded(pts, .2), .4, .13, metal('#ffdc62')); star.position.z = .2; g.add(star);
    const n = 44; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, r = box(.07, .1, .32, .035, metal(C.goldDeep), 1.485 * cos(a), 1.485 * sin(a), 0); r.rotation.z = a - PI / 2; g.add(r); }
    return g;
  },
  wheel() {
    const g = group(), n = 8, cols = [C.sky, C.cream, C.teal, C.cream, C.coral, C.cream, C.gold, C.cream];
    const rim = lathe([[0, -.24], [1.52, -.24, .16], [1.52, .3, .16], [1.24, .3, .1], [1.2, .02, .04], [0, .02]], plastic(C.violet)); rim.rotation.x = PI / 2;
    const w = group(rim);
    for (let i = 0; i < n; i++) {
      const a = i * PI * 2 / n, h = PI / n - .035, r0 = .3, r1 = 1.2, pts = [[r0 * cos(-h), r0 * sin(-h)]];
      for (let k = 0; k <= 10; k++) { const t = -h + 2 * h * k / 10; pts.push([r1 * cos(t), r1 * sin(t)]); }
      pts.push([r0 * cos(h), r0 * sin(h)]);
      const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), seg = puff(s, .22, .07, plastic(cols[i])); seg.position.z = .11; seg.rotation.z = a; w.add(seg);
      const b = a + PI / n; w.add(ball(.085, metal(C.gold), 1.38 * cos(b), 1.38 * sin(b), .31));
    }
    const hub = lathe([[0, -.1], [.4, -.1, .05], [.4, .2, .14], [0, .26]], metal(C.gold), 64); hub.rotation.x = PI / 2; hub.position.z = .2; w.add(hub);
    const back = mesh(new THREE.CylinderGeometry(1.21, 1.21, .02, 96), plastic(C.ink), 0, 0, .03); back.rotation.x = PI / 2; w.add(back);
    w.position.y = .3; w.scale.setScalar(1.12); g.add(w);
    const ptr = puff(rounded([[-.3, .3], [.3, .3], [0, -.36]], .12), .3, .1, plastic(C.mint)); ptr.position.set(0, 1.93, .42); g.add(ptr);
    const leg = s => { const l = box(.34, 1.4, .3, .14, plastic(C.violetDeep), s * .66, -1.0, -.42); l.rotation.z = s * .38; return l; };
    g.add(leg(1), leg(-1), box(2.5, .4, 1.1, .19, plastic(C.violetDeep), 0, -1.62, -.1));
    return g;
  },
  case() {
    const g = group(), body = plastic(C.violet), dark = plastic(C.violetDeep), gold = metal(C.gold);
    g.add(box(2.9, 1.12, 1.5, .3, body, 0, -.6, 0), box(2.9, .92, 1.5, .3, body, 0, .48, 0), box(2.7, .22, 1.34, .05, plastic(C.ink), 0, 0, 0));
    for (const s of [-1, 1]) {
      g.add(box(.36, 1.2, 1.6, .16, gold, s * .92, -.6, 0), box(.36, 1.0, 1.6, .16, gold, s * .92, .48, 0));
      g.add(ball(.07, plastic(C.cream), s * .92, .5, .82), ball(.07, plastic(C.cream), s * .92, -.72, .82));
    }
    g.add(box(.82, .78, .3, .16, gold, 0, -.02, .78), mesh(new THREE.SphereGeometry(.13, 32, 24).scale(1, 1, .4), dark, 0, .06, .93), box(.11, .3, .1, .05, dark, 0, -.13, .91));
    const arc = new THREE.CatmullRomCurve3([[-.55, 0, 0], [-.52, .3, 0], [-.3, .46, 0], [.3, .46, 0], [.52, .3, 0], [.55, 0, 0]].map(p => new THREE.Vector3(...p)));
    g.add(mesh(new THREE.TubeGeometry(arc, 64, .115, 24), dark, 0, .92, 0), box(.34, .16, .34, .07, gold, -.55, .95, 0), box(.34, .16, .34, .07, gold, .55, .95, 0));
    return g;
  },
  trophy,
  slots() {
    const g = group(box(2.7, 2.7, 1.4, .36, plastic(C.coral), -.1, 0, 0), box(2.3, 1.24, .2, .12, plastic(C.ink), -.1, .25, .66), box(1.9, .4, .5, .16, metal(C.gold), -.1, -.92, .7), box(2.2, .42, 1, .2, metal(C.gold), -.1, 1.45, 0));
    for (let i = -1; i <= 1; i++) { g.add(box(.66, 1.0, .16, .1, plastic(C.cream), -.1 + i * .73, .25, .74)); }
    g.add(at(suit('heart', .2, .06, plastic(RED)), -.83, .25, .84, 0, .25), at(puff(star(1.1, .52), .3, .1, metal(C.gold)), -.1, .25, .84, 0, .27), at(suit('club', .2, .06, plastic(C.teal)), .63, .25, .84, 0, .26));
    const arm = mesh(new THREE.CapsuleGeometry(.09, 1.1, 8, 24), plastic('#c9cfe6'), 1.62, .55, 0); g.add(box(.34, .5, .5, .12, metal(C.gold), 1.38, -.1, 0), arm, ball(.27, plastic(C.mint), 1.62, 1.25, 0)); return g;
  },
  faces() { return group(at(card('Q', 'heart'), -.55, .1, -.3, .16), at(card('K', 'spade'), .5, -.1, .12, -.12)); },
  backs() { return group(at(back(C.coral), -.55, .1, -.3, .16), at(back(C.violet), .5, -.1, .12, -.12)); },
  chips() { const g = group(), c = [C.teal, C.coral, C.gold, C.teal, C.coral]; c.forEach((k, i) => { const o = lay(chip(k), -1.1 + i * .43); o.position.x = [-.25, -.1, -.3, -.15, -.25][i]; o.rotation.y = i * .4; g.add(o); }); const f = chip(C.violet, '50'); f.scale.setScalar(.82); f.position.set(.95, -.35, 1.7); f.rotation.x = -.18; g.add(f); return g; },
  settings: gear,
  deck() { return group(at(puff(rounded([[-.95, 1.35], [.95, 1.35], [.95, -1.35], [-.95, -1.35]], .3), .24, .09, plastic(C.teal)), -.85, 0, -.5, .24), at(puff(rounded([[-.95, 1.35], [.95, 1.35], [.95, -1.35], [-.95, -1.35]], .3), .24, .09, plastic(C.coral)), -.1, .1, -.15, .02), at(group(puff(rounded([[-.95, 1.35], [.95, 1.35], [.95, -1.35], [-.95, -1.35]], .3), .24, .09, plastic(C.violet)), at(puff(star(.62, .3, 4), .24, .08, metal(C.gold)), 0, 0, .14)), .7, 0, .2, -.2)); },
  play() { return group(box(2.9, 2.9, .8, .7, plastic(C.teal)), at(puff(rounded([[-.62, .86], [.95, 0], [-.62, -.86]], .26), .5, .16, plastic(C.cream)), 0, 0, .42)); },
  avatars() { const body = mesh(new THREE.SphereGeometry(1.35, 64, 48, 0, PI * 2, 0, PI / 2).scale(1, 1, .72), plastic(C.sky), 0, -1.5, 0), g = group(body, mesh(new THREE.SphereGeometry(1.35, 64, 24).scale(1, .14, .72), plastic(C.sky), 0, -1.5, 0), ball(.86, plastic('#ffd0a0'), 0, .58, 0), mesh(new THREE.SphereGeometry(.92, 64, 48, 0, PI * 2, 0, PI * .42), plastic(C.violet), 0, .64, -.04)); g.children[3].rotation.x = -.35; g.add(ball(.095, plastic(C.ink), -.27, .55, .8), ball(.095, plastic(C.ink), .27, .55, .8)); return g; },
  profile() { const g = group(box(3.1, 2.2, .4, .19, plastic(C.cream)), box(3.1, .52, .44, .19, plastic(C.violet), 0, .9, 0), box(1.02, 1.12, .16, .07, plastic(C.sky), -.85, -.2, .2)); g.add(ball(.24, plastic('#ffd0a0'), -.85, -.02, .3), mesh(new THREE.SphereGeometry(.38, 40, 24, 0, PI * 2, 0, PI / 2).scale(1, .9, .4), plastic(C.coral), -.85, -.66, .28), box(1.25, .2, .14, .06, plastic(C.ink), .62, .12, .2), box(1.25, .2, .14, .06, plastic('#b9add6'), .62, -.24, .2), box(.8, .2, .14, .06, plastic('#b9add6'), .4, -.6, .2), box(.62, .16, .16, .07, plastic(C.ink), 0, .92, .2)); return g; },
  customize() {
    const s = new THREE.Shape(); s.moveTo(.35, -1.3); s.bezierCurveTo(-.9, -1.5, -1.65, -.7, -1.62, .1); s.bezierCurveTo(-1.58, 1.0, -.7, 1.45, .2, 1.4); s.bezierCurveTo(1.2, 1.34, 1.7, .7, 1.62, .1); s.bezierCurveTo(1.55, -.45, 1.0, -.42, .62, -.45); s.bezierCurveTo(.2, -.5, .85, -1.2, .35, -1.3);
    const g = group(puff(s, .4, .15, plastic('#f2c08a'))); [[-.95, -.45, C.coral], [-1.0, .4, C.gold], [-.3, .92, C.teal], [.55, .85, C.sky], [1.1, .28, C.violet]].forEach(([x, y, c]) => g.add(mesh(new THREE.SphereGeometry(.29, 40, 24).scale(1, 1, .6), plastic(c), x, y, .22)));
    const b = group(mesh(new THREE.CapsuleGeometry(.12, 1.5, 8, 24), plastic(C.violet), 0, -.5, 0), mesh(new THREE.CylinderGeometry(.17, .15, .36, 32), metal(C.gold), 0, .45, 0), mesh(new THREE.SphereGeometry(.2, 32, 24).scale(1, 1.9, 1), plastic(C.coral), 0, .82, 0)); b.position.set(.55, -.45, .62); b.rotation.z = .75; g.add(b); return g;
  },
  stats: () => bars([C.coral, C.gold, C.teal]),
  history() { const g = group(), r = lathe([[0, -.35], [1.5, -.35, .16], [1.5, .35, .16], [1.22, .35, .08], [1.18, .16, .04], [0, .16]], plastic(C.coral)); r.rotation.x = PI / 2; const f = mesh(new THREE.CylinderGeometry(1.19, 1.19, .03, 96), plastic(C.cream), 0, 0, .17); f.rotation.x = PI / 2; g.add(r, f); for (let i = 0; i < 12; i++) { const a = i * PI / 6; g.add(ball(i % 3 ? .05 : .09, plastic(C.ink), .98 * cos(a), .98 * sin(a), .2)); } const hand = (l, w, a, c) => { const h = box(w, l, .13, .06, plastic(c), -sin(a) * l * .42, cos(a) * l * .42, .27); h.rotation.z = a; return h; }; g.add(hand(.72, .17, .95, C.ink), hand(.95, .13, -.55, C.violet), ball(.14, metal(C.gold), 0, 0, .3), box(.5, .36, .4, .12, metal(C.gold), 0, 1.6, 0)); return g; },
  season() { const g = group(box(2.8, 2.6, .5, .24, plastic(C.cream), 0, -.15, 0), box(2.8, .86, .56, .24, plastic(C.coral), 0, .86, 0)); for (const s of [-1, 1]) g.add(mesh(new THREE.CapsuleGeometry(.12, .4, 8, 24), plastic(C.ink), s * .72, 1.32, .1)); g.add(at(puff(star(.78, .37), .34, .12, metal(C.gold)), 0, -.48, .3)); return g; },
  xp() { const g = group(); [C.violet, C.sky, C.mint].forEach((c, i) => g.add(at(puff(rounded([[0, .62], [1.3, -.32], [1.3, -.92], [0, 0], [-1.3, -.92], [-1.3, -.32]], .16), .6, .16, plastic(c)), 0, -.8 + i * .85, i * .1))); return g; },
  refill() { const g = chip(C.mint); g.add(at(puff(rounded([[-.2, .66], [.2, .66], [.2, .2], [.66, .2], [.66, -.2], [.2, -.2], [.2, -.66], [-.2, -.66], [-.2, -.2], [-.66, -.2], [-.66, .2], [-.2, .2]], .07), .3, .09, plastic('#fff')), 0, 0, .2)); return g; },
  mystery() { const m = plastic('#b48cff'), c = new THREE.CatmullRomCurve3([[-.72, .72], [-.6, 1.25], [0, 1.52], [.66, 1.22], [.7, .62], [.2, .16], [0, -.2], [0, -.52]].map(p => new THREE.Vector3(...p, 0))); return group(mesh(new THREE.TubeGeometry(c, 100, .31, 32), m), ball(.31, m, -.72, .72, 0), ball(.31, m, 0, -.52, 0), ball(.37, metal(C.gold), 0, -1.36, 0)); },
  hint() { const g = group(lathe([[0, -.95], [.5, -.95, .1], [.62, -.55, .2], [1.2, .35, .6], [.95, 1.35, .7], [0, 1.62]], plastic('#ffd84a', { emissive: '#ff9d00', emissiveIntensity: .18 }), 96)); [-1.05, -1.32].forEach((y, i) => g.add(lathe([[0, y - .14], [.52 - i * .05, y - .14, .1], [.52 - i * .05, y + .14, .1], [0, y + .14]], plastic('#aab3d0'), 64))); g.add(ball(.26, plastic(C.ink), 0, -1.5, 0)); return g; },
  gem() { const mk = (pts) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 6).toNonIndexed(); g.computeVertexNormals(); return g; }; const m = plastic('#36b4ff', { roughness: .16, clearcoat: 1, clearcoatRoughness: .08, flatShading: true, emissive: '#0a4cff', emissiveIntensity: .12 }), g = group(mesh(mk([[0, -1.45], [1.45, .3], [1.45, .5], [.85, 1.05], [0, 1.05]]), m)); g.rotation.x = .12; return g; },
  club: () => suit('club', .7, .22, plastic(C.teal)), diamond: () => suit('diamond', .7, .24, plastic('#ff8a3c')), heart: () => suit('heart', .7, .24, plastic(RED)), spade: () => suit('spade', .7, .22, plastic('#8b9cff')),
  flame() { const f = k => { const s = new THREE.Shape(); s.moveTo(0, -1.4); s.bezierCurveTo(-1.0, -1.4, -1.35, -.6, -1.05, .1); s.bezierCurveTo(-.95, .4, -.86, .62, -.72, .72); s.bezierCurveTo(-.56, .8, -.5, .72, -.42, .62); s.bezierCurveTo(-.2, .85, -.12, 1.2, -.16, 1.5); s.bezierCurveTo(-.17, 1.78, .1, 1.76, .24, 1.62); s.bezierCurveTo(.95, 1.1, 1.25, .35, 1.12, -.35); s.bezierCurveTo(1.0, -1.1, .6, -1.4, 0, -1.4); return s; }; return group(puff(f(), .7, .17, plastic('#ff6a2b')), at(puff(f(), .7, .17, plastic('#ffd23f')), .02, -.5, .34, 0, .55)); },
  lock() { const c = new THREE.CatmullRomCurve3([[-.68, 0], [-.68, .7], [-.4, 1.2], [0, 1.36], [.4, 1.2], [.68, .7], [.68, 0]].map(p => new THREE.Vector3(...p, 0))); return group(mesh(new THREE.TubeGeometry(c, 80, .2, 24), plastic('#c3cbe4')), box(2.3, 1.8, .95, .36, metal(C.gold), 0, -.6, 0), mesh(new THREE.SphereGeometry(.25, 32, 24).scale(1, 1, .4), plastic(C.ink), 0, -.45, .47), box(.2, .55, .16, .07, plastic(C.ink), 0, -.8, .44)); },
  // medals, one per tier name
  bronze: () => medal('#e08a4a', C.coral), silver: () => medal('#cfd8ea', C.sky), gold: () => medal(C.gold, C.violet), emerald: () => medal('#25d08f', C.gold), amethyst: () => medal('#a566ff', C.mint), diamondtier: () => medal('#6fd6ff', C.violet), obsidian: () => medal('#4a4766', C.gold),
  // home deck art
  cardace: () => card('A', 'spade'), cardjack: () => card('J', 'heart'),
  chip5: () => chip('#1fc08a', '5'), chip50: () => chip('#f0468f', '50'), chip100: () => chip('#ff8f33', '100'),
  board() {
    const g = group(box(3.5, 3.5, .4, .19, plastic('#0f6b55'), 0, 0, -.28)), v = ['5', '3', '', '', '7', '1', '8', '', '2'];
    v.forEach((t, i) => g.add(tile((i % 3 - 1) * 1.06, (1 - (i / 3 | 0)) * 1.06, t === '7' ? C.gold : t ? C.cream : '#1f9c7c', t, t === '7' ? '#fff' : '#17604d'))); return g;
  },
  // a toy sea mine: dark ball, blunt horns
  mine: () => mineBall(1.25),
  // a corner of the field: closed ground, two numbers, a flag and what hides below
  sweep() {
    const g = group(box(3.5, 3.5, .4, .19, plastic('#3a1d1a'), 0, 0, -.28)), sand = ['#f7b267', '#f49a62', '#ee835f', '#e06d60'];
    ['', '', 'f', '1', '2', '', 'm', '1', ''].forEach((t, i) => { const c = i % 3, r = i / 3 | 0, x = (c - 1) * 1.06, y = (1 - r) * 1.06, open = t && t !== 'f';
      g.add(open ? tile(x, y, '#57302b', t === 'm' ? '' : t, t === '1' ? '#8fd0ff' : '#86ecb4', -.12) : tile(x, y, sand[Math.min(3, c + r)], '')); });
    const pole = mesh(new THREE.CylinderGeometry(.07, .07, 1.15, 20), plastic(C.cream), .92, 1.35, .5), flag = at(puff(rounded([[0, .36], [.82, 0], [0, -.36]], .1), .18, .07, plastic(C.mint)), .95, 1.6, .5);
    g.add(pole, flag, at(mineBall(.44), -1.06, -1.06, .42)); return g;
  },
  // pieces of cut glass finding their places, the last one still on its way down
  tessel() {
    const part = (c, cells, x, y, z, a) => { const g = group(), s = rounded([[-.5, .44], [-.24, .52], [.5, .47], [.47, -.28], [.26, -.52], [-.47, -.5]], .08);
      cells.forEach(([u, v], i) => { const o = at(puff(s, .72, .15, plastic(c, { roughness: .2, clearcoat: 1 })), u * 1.08, v * 1.08); if (i % 2) o.rotation.z = PI; g.add(o); }); return at(g, x, y, z, a); };
    return group(part('#ff6f98', [[0, 0], [0, 1], [0, 2], [1, 0]], -1.62, -1.3, 0, 0), part('#23b9c4', [[0, 0], [1, 0], [1, 1]], .54, -1.3, 0, 0), part('#f6e8d2', [[0, 0]], -.54, -.22, 0, 0), part('#4f7dff', [[0, 0], [0, 1], [-1, 1]], .66, .98, .3, -.13));
  },
  // a house of cards: two tents, a card across them and a third tent on top
  patience() {
    const leaf = (c, s, x, y) => { const g = back(c); g.scale.setScalar(.72); g.rotation.set(0, s * PI / 2, 0); const h = group(g); h.rotation.z = s * .44; h.position.set(x + s * .46, y, 0); return h; }, tent = (x, y, c) => group(leaf(c, -1, x, y), leaf(c, 1, x, y));
    const flat = back('#5b6cff'); flat.scale.set(.72, .8, .72); flat.rotation.set(-PI / 2, 0, PI / 2); flat.position.set(0, .02, 0);
    const g = group(tent(-.98, -.95, '#ff5f9a'), tent(.98, -.95, '#ff5f9a'), flat, tent(0, 1.08, C.gold)); g.rotation.y = -.4; return g;
  },
  // two sheets of card folding into one another, a corner turned over on each
  twofold() {
    const sheet = (s, c, flap, t) => { const h = s / 2, f = s * .3, d = .5, g = group(puff(rounded([[-h, h], [h - f, h], [h, h - f], [h, -h], [-h, -h]], .24), d, .16, plastic(c)));
      g.add(at(puff(rounded([[h - f, h], [h, h - f], [h - f, h - f]], .1), .2, .07, plastic(flap)), 0, 0, d / 2 + .02), at(text(t, s * .44, 0, plastic('#fff')), -s * .04, -s * .06, d / 2)); return g; };
    return group(at(sheet(2.1, '#5b6cff', '#c3ccff', '2'), -.95, .85, -.35, .1), at(sheet(2.3, C.coral, '#ffd0d6', '4'), .6, -.68, .35, -.07));
  },
  // three letters from the game: a round seal, a square with its dot and a pale one still to be turned
  glyph() {
    const seal = lathe([[0, -.3], [1.06, -.3, .16], [1.06, .3, .16], [.84, .3, .04], [.8, .24, .03], [0, .24]], plastic('#cfe85a'), 96); seal.rotation.x = PI / 2;
    const sq = (c, t, tc, dot) => { const g = group(box(1.86, 1.86, .6, .3, plastic(c)), at(text(t, .98, 0, plastic(tc)), 0, dot ? .12 : 0, .31)); if (dot) g.add(at(ball(.11, plastic('#fff')), 0, -.68, .28)); return g; };
    return group(at(sq('#7a66ff', 'B', '#fff', 1), -.98, -.72, .1, .12), at(sq(C.cream, 'C', C.ink), 1.02, -.86, -.35, -.14), at(group(seal, at(text('A', 1.06, 0, plastic('#2a3208')), 0, 0, .25)), .1, 1.0, .4, -.06));
  },
  // two players side by side, arms over shoulders implied by the overlap
  friends() {
    const one = (c, x, z, k) => { const g = group(lathe([[0, -1], [.92, -1, .3], [.92, -.2, .75], [.2, .34, .2], [0, .34]], plastic(c), 96), ball(.62, plastic(c === C.gold ? '#ffe2ad' : '#c9d4ff'), 0, .95, 0)); g.position.set(x, -.35, z); g.scale.setScalar(k); return g; };
    return group(one('#5b6cff', -.72, -.35, 1), one(C.gold, .72, .3, 1.02));
  },
  // a small robot: nobody should take it for a person
  bot() {
    const g = group(box(2.5, 1.95, 1.5, .5, plastic('#cfd6e6'), 0, -.15, 0), box(1.9, 1.05, .3, .24, plastic('#1d2233'), 0, -.12, .7), ball(.2, plastic('#5ff0bd'), -.44, -.1, .86), ball(.2, plastic('#5ff0bd'), .44, -.1, .86), mesh(new THREE.CylinderGeometry(.08, .08, .6, 20), plastic('#8d97ad'), 0, 1.05, 0), ball(.24, plastic(C.coral), 0, 1.42, 0));
    for (const s of [-1, 1]) g.add(box(.3, .8, .7, .13, plastic('#8d97ad'), s * 1.36, -.15, 0)); return g;
  },
  // four open lanes: rings and full discs, a slanted four of rings, the last one still falling in
  fourfall() {
    const g = group(box(3.7, .42, 1.1, .2, plastic('#4b1f5c'), 0, -1.72, 0)), ring = '#f07fdd', full = '#ffeccb';
    const token = (x, y, own, z = .1) => { const o = own ? mesh(new THREE.TorusGeometry(.275, .145, 28, 56), plastic(ring)) : lathe([[0, -.15], [.42, -.15, .1], [.42, .15, .1], [.3, .15, .03], [.27, .1, .03], [0, .1]], plastic(full), 64); if (!own) o.rotation.x = PI / 2; g.add(at(o, x, y, z)); };
    for (let c = 0; c < 4; c++) { const x = (c - 1.5) * .9; g.add(box(.84, 3.3, .22, .1, plastic(c % 2 ? '#7d3c94' : '#6c3083'), x, -.05, -.2));
      for (let r = 0; r <= c; r++) token(x, -1.18 + r * .87 + (c === 3 && r === 3 ? .62 : 0), r === c, c === 3 && r === 3 ? .3 : .1); }
    return g;
  },
  abacus() {
    const f = plastic(C.violet), g = group(box(.34, 3.1, .5, .16, f, -1.6, 0, 0), box(.34, 3.1, .5, .16, f, 1.6, 0, 0), box(3.5, .34, .5, .16, f, 0, 1.5, 0), box(3.5, .34, .5, .16, f, 0, -1.5, 0)), bead = c => mesh(new THREE.SphereGeometry(.36, 40, 28).scale(.68, 1, 1), plastic(c));
    [[C.coral, 4, 1], [C.gold, 2, 3], [C.mint, 3, 2]].forEach(([c, l, r], i) => { const y = .9 - i * .9, rod = mesh(new THREE.CylinderGeometry(.06, .06, 3.1, 20), plastic('#cbd2ea'), 0, y, 0); rod.rotation.z = PI / 2; g.add(rod); for (let k = 0; k < l; k++) g.add(at(bead(c), -1.2 + k * .5, y)); for (let k = 0; k < r; k++) g.add(at(bead(c), 1.2 - k * .5, y)); }); return g;
  },
  // poker
  cardking: () => card('K', 'diamond'), cardqueen: () => card('Q', 'club'),
  dealer() { const g = group(), r = lathe([[0, -.24], [1.4, -.24, .16], [1.4, .24, .16], [1.12, .24, .04], [1.08, .18, .03], [0, .18]], plastic(C.cream), 96); r.rotation.x = PI / 2; g.add(r, at(text('D', 1.1, .08, plastic(C.ink)), 0, 0, .18)); return g; },
  hands() { const g = group(); ['10', 'J', 'Q', 'K', 'A'].forEach((r, i) => { const a = (2 - i) * .27, c = card(r, 'heart', 1.5, 2.2); at(c, -sin(a) * 2.9, cos(a) * 2.9 - 2.9, i * .13, a, 1); g.add(c); }); return g; }
};

/* ---------- studio: same camera, lights and finish for every object ---------- */
export function studio(px) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(px, px); r.setClearColor(0, 0); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.08;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  // a dim room with big soft boxes gives broad, gentle highlights
  const env = new THREE.Scene(), panel = (w, h, i, c, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); env.add(m); };
  env.background = new THREE.Color('#5a5670');
  panel(9, 6, 7, '#fff6ea', [-5, 8, 5]); panel(4, 8, 3, '#cfd8ff', [9, 2, 3]); panel(10, 3, 1.6, '#ffb6d8', [0, -7, 4]); panel(8, 5, 3, '#b9a8ff', [2, 4, -9]);
  const pm = new THREE.PMREMGenerator(r), envMap = pm.fromScene(env, .06).texture;
  const cam = new THREE.PerspectiveCamera(20, 1, 1, 60), yaw = 24 * PI / 180, pitch = 17 * PI / 180;
  const dir = new THREE.Vector3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  return name => {
    const s = new THREE.Scene(), o = ICONS[name](); s.environment = envMap; s.environmentIntensity = .72; s.add(o);
    const key = new THREE.DirectionalLight('#fff4e6', 2.1); key.position.set(-3.5, 7, 7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; key.shadow.normalBias = .03;
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 }); s.add(key);
    const rim = new THREE.DirectionalLight('#e6defF', .7); rim.position.set(5, 3, -5); s.add(rim);
    const fill = new THREE.DirectionalLight('#fff', .9); fill.position.copy(dir).multiplyScalar(10); s.add(fill);
    // frame: centre on the projected outline and fill the same share of every tile
    cam.position.copy(dir).multiplyScalar(14); cam.lookAt(0, 0, 0); cam.zoom = 1; cam.clearViewOffset(); cam.updateProjectionMatrix(); s.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    let a = [9, 9], b = [-9, -9]; const v = new THREE.Vector3();
    o.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(cam); a = [Math.min(a[0], v.x), Math.min(a[1], v.y)]; b = [Math.max(b[0], v.x), Math.max(b[1], v.y)]; } });
    const span = Math.max(b[0] - a[0], b[1] - a[1]), k = 1.88 / span, z = px / k;
    cam.setViewOffset(px, px, px / 2 + (a[0] + b[0]) / 4 * px - z / 2, px / 2 - (a[1] + b[1]) / 4 * px - z / 2, z, z);
    r.render(s, cam); return r.domElement;
  };
}
