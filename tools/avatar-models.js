// The avatars: small Three.js models, animals and everyday objects. All share the matte material, lights and camera in studio().
// Each entry is [background colour, () => model]. +z faces the viewer, about 3 units tall. The frame is a circle, see studio().
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const { PI, cos, sin, sqrt } = Math, INK = '#2b2540', CREAM = '#fff3e2', GOLD = '#f7b93e', PINK = '#f58aa8';

/* ---------- shapes ---------- */
const matte = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .78, sheen: .35, sheenRoughness: .7, sheenColor: new THREE.Color(c) });
const mesh = (g, c, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, matte(c)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const egg = (rx, ry, rz, c, x, y, z) => mesh(new THREE.SphereGeometry(1, 56, 40).scale(rx, ry, rz), c, x, y, z);
const box = (w, h, d, r, c, x, y, z) => mesh(new RoundedBoxGeometry(w, h, d, 8, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)), c, x, y, z);
const pill = (r, len, c, x, y, z) => mesh(new THREE.CapsuleGeometry(r, len, 14, 36), c, x, y, z);
const group = (...a) => { const g = new THREE.Group(); g.add(...a); return g; };
const turn = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
const both = f => [-1, 1].flatMap(s => f(s)); // left and right
const curve = (pts, r, c) => { const p = new THREE.CatmullRomCurve3(pts.map(a => new THREE.Vector3(...a))), e = pts.length - 1; return group(mesh(new THREE.TubeGeometry(p, 60, r, 18), c), egg(r, r, r, c, ...pts[0]), egg(r, r, r, c, ...pts[e])); };
// how far the front of an egg at the origin reaches at x,y, to put things on it
const front = (e, x, y) => e[2] * sqrt(Math.max(0, 1 - (x / e[0]) ** 2 - (y / e[1]) ** 2));
// rounded lathe: points are [radius, height, corner radius]
function lathe(pts, c) {
  const v = pts.map(a => new THREE.Vector2(a[0], a[1])), out = [v[0]];
  for (let i = 1; i < v.length - 1; i++) {
    const a = v[i].clone().sub(v[i - 1]), b = v[i + 1].clone().sub(v[i]), k = Math.min(pts[i][2] || .001, a.length() / 2, b.length() / 2);
    out.push(...new THREE.QuadraticBezierCurve(v[i].clone().addScaledVector(a.normalize(), -k), v[i], v[i].clone().addScaledVector(b.normalize(), k)).getPoints(10));
  }
  return mesh(new THREE.LatheGeometry([...out, v.at(-1)], 96), c);
}
// rounded cone standing on y = 0, flattened front to back: ears, beaks, horns
const cone = (r, h, flat, c, tip = .12) => { const o = lathe([[0, 0], [r, 0, r * .4], [tip, h, tip * .95], [0, h]], c); o.geometry.scale(1, 1, flat); return o; };
const put = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
// dark eye with a small light dot, sitting on egg e
const eye = (e, x, y, r = .17) => { const z = front(e, x, y); return group(egg(r, r * 1.12, r * .6, INK, x, y, z), egg(r * .3, r * .3, r * .2, CREAM, x - r * .3, y + r * .42, z + r * .5)); };

// flat outline with rounded corners (r at least .12), extruded
function plate(points, r, depth, c, b = .1) {
  const h = new THREE.Shape(), n = points.length, v = points.map(p => new THREE.Vector2(...p));
  v.forEach((q, i) => { const a = v[(i + n - 1) % n].clone().sub(q), d = v[(i + 1) % n].clone().sub(q), k = Math.min(r, a.length() / 2, d.length() / 2), p = q.clone().addScaledVector(a.normalize(), k), e = q.clone().addScaledVector(d.normalize(), k); i ? h.lineTo(p.x, p.y) : h.moveTo(p.x, p.y); h.quadraticCurveTo(q.x, q.y, e.x, e.y); });
  h.closePath(); const w = depth - 2 * b, g = new THREE.ExtrudeGeometry(h, { depth: w, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 8, curveSegments: 24 }); g.translate(0, 0, -w / 2); return mesh(g, c);
}
const disc = (r, d, c, k = .06) => turn(lathe([[0, 0], [r, 0, k], [r, d, k], [0, d]], c), PI / 2); // faces the viewer
const ring = (R, t, c) => mesh(new THREE.TorusGeometry(R, t, 24, 80), c);
const smile = (e, w, y, c, r = .045) => curve([-1, -.5, 0, .5, 1].map(k => { const yy = y + .12 * k * k; return [k * w, yy, front(e, k * w, yy)]; }), r, c);

/* ---------- avatars ---------- */
export const AVATARS = {
  fox: ['#8fcfe4', () => {
    const e = [1.34, 1.18, 1.08], O = '#f2803a';
    return group(egg(...e, O), egg(.44, .34, .56, CREAM, 0, -.42, .86), egg(.17, .13, .13, INK, 0, -.26, 1.4),
      ...both(s => [put(turn(cone(.56, 1.25, .5, O), -.1, 0, -s * .26), s * .76, .66, -.05), put(turn(cone(.34, .86, .3, INK), -.1, 0, -s * .26), s * .8, .84, .17), egg(.62, .5, .62, CREAM, s * .62, -.5, .38), eye(e, s * .5, .16, .2)]));
  }],
  frog: ['#ffc4d6', () => {
    const e = [1.55, 1.08, 1.15], G = '#5fbf5a', m = [-.85, -.45, 0, .45, .85].map(x => { const y = -.42 + .3 * (x / .85) ** 2; return [x, y, front(e, x, y) + .0]; });
    return group(egg(...e, G), curve(m, .055, '#2c6b3c'),
      ...both(s => [egg(.54, .54, .5, G, s * .8, .86, .3), egg(.38, .38, .2, CREAM, s * .82, .92, .66), egg(.22, .25, .12, INK, s * .8, .92, .83), egg(.06, .06, .04, CREAM, s * .8 - .07, 1.02, .94), turn(egg(.2, .13, .07, PINK, s * 1.02, -.12, front(e, 1.02, -.12)), 0, s * .75), egg(.05, .05, .05, '#2c6b3c', s * .14, .16, front(e, .14, .16))]));
  }],
  owl: ['#f8d071', () => {
    const e = [1.22, 1.4, 1.05], V = '#7a63c9';
    return group(egg(...e, V), egg(.8, .72, .5, '#c3b4f2', 0, -.68, .6), put(turn(cone(.2, .46, .8, GOLD, .07), PI - .3), 0, .32, 1.12),
      ...both(s => [put(turn(cone(.4, .95, .6, V, .1), 0, 0, -s * .32), s * .62, .84, .1), egg(.56, .56, .24, CREAM, s * .5, .4, .84), egg(.36, .36, .14, GOLD, s * .47, .4, 1.02), egg(.23, .25, .1, INK, s * .45, .4, 1.13), egg(.07, .07, .04, CREAM, s * .45 - .08, .5, 1.22),
        turn(egg(.32, .85, .62, '#5d48a8', s * 1.12, -.35, .1), 0, 0, s * .16)]));
  }],
  cat: ['#ffd68c', () => {
    const e = [1.36, 1.12, 1.06], G = '#69728f';
    return group(egg(...e, G), egg(.1, .075, .07, PINK, 0, -.2, 1.3), ...[-1, 0, 1].map(i => turn(pill(.065, i ? .2 : .34, '#434a66', i * .24, .72, front(e, i * .24, .72)), -.75)),
      ...both(s => [put(turn(cone(.56, 1, .5, G), -.1, 0, -s * .3), s * .78, .62, -.05), put(turn(cone(.33, .66, .3, PINK), -.1, 0, -s * .3), s * .82, .78, .18), egg(.3, .25, .26, CREAM, s * .2, -.42, 1.02), eye(e, s * .56, .1, .22),
        ...[0, 1].map(i => curve([[s * .62, -.36 - i * .2, 1.02], [s * 1.02, -.32 - i * .26, .98], [s * 1.42, -.24 - i * .34, .84]], .026, CREAM))]));
  }],
  dog: ['#9ed3ef', () => {
    const e = [1.22, 1.18, 1.06], B = '#c98a55', D = '#7a4b30';
    return group(egg(...e, B), egg(.62, .48, .6, CREAM, 0, -.4, .74), egg(.22, .16, .15, INK, 0, -.14, 1.34), egg(.17, .24, .1, '#ee6d83', .02, -.82, 1.08), egg(.46, .5, .2, CREAM, .46, .22, .82),
      ...both(s => [turn(egg(.38, .84, .3, D, s * 1.2, -.02, .12), 0, 0, s * .24), eye(e, s * .46, .2, .19)]));
  }],
  pig: ['#a4dfc8', () => {
    const e = [1.36, 1.2, 1.08], P = '#f7a3b4', D = '#d9607e';
    return group(egg(...e, P), turn(egg(.56, .42, .34, '#fbc0cb', 0, -.26, 1.06), .1), ...both(s => [egg(.09, .14, .06, D, s * .19, -.24, 1.4), eye(e, s * .56, .24, .17), put(turn(cone(.44, .78, .5, D), .75, 0, -s * .5), s * .72, .82, .16), egg(.2, .13, .06, '#f07f9a', s * .92, -.3, front(e, .92, -.3))]));
  }],
  duck: ['#86c5ee', () => {
    const e = [1.18, 1.16, 1.08], Y = '#ffd046', O = '#f58a2e';
    return group(egg(...e, Y), turn(egg(.68, .16, .62, O, 0, -.14, 1.18), -.08), turn(egg(.52, .12, .46, '#d96c1c', 0, -.36, 1.08), .16), curve([[0, 1.1, 0], [.04, 1.42, .02], [.3, 1.6, .04]], .11, Y), curve([[-.06, 1.1, 0], [-.12, 1.32, 0], [-.34, 1.42, .02]], .1, Y),
      ...both(s => [eye(e, s * .5, .3, .2), egg(.18, .12, .06, '#ffab5c', s * .84, -.1, front(e, .84, -.1))]));
  }],
  hamster: ['#c7b7f4', () => {
    const e = [1.4, 1.2, 1.1], B = '#e5a95f';
    return group(egg(...e, B), egg(.4, .62, .2, CREAM, 0, .66, .78), egg(.13, .1, .09, '#d9607e', 0, -.1, 1.26), box(.2, .26, .1, .05, '#fffaf0', 0, -.52, 1.2),
      ...both(s => [egg(.62, .54, .52, CREAM, s * .56, -.42, .62), eye(e, s * .56, .2, .19), egg(.36, .38, .2, B, s * .96, .98, -.05), egg(.22, .24, .12, PINK, s * .97, 1, .1)]));
  }],
  penguin: ['#f9b9a4', () => {
    const N = '#38466f';
    return group(egg(1.12, 1.4, 1, N), egg(.86, 1, .7, CREAM, 0, -.36, .46), ...both(s => [egg(.44, .46, .3, CREAM, s * .34, .46, .76), egg(.15, .17, .09, INK, s * .38, .46, 1.06), egg(.045, .045, .04, CREAM, s * .38 - .05, .54, 1.13), turn(egg(.24, .8, .42, N, s * 1.14, -.2, .06), 0, 0, s * .34), egg(.42, .16, .46, '#f59a35', s * .46, -1.36, .5)]), put(turn(cone(.2, .4, .7, '#f59a35', .06), PI / 2 + .25), 0, .2, .98));
  }],
  panda: ['#a7dba0', () => {
    const e = [1.36, 1.18, 1.08];
    return group(egg(...e, '#fffaf0'), egg(.42, .3, .3, '#fffaf0', 0, -.42, .96), egg(.17, .12, .1, INK, 0, -.3, 1.26),
      ...both(s => [egg(.42, .42, .26, INK, s * .96, .98, -.05), turn(egg(.34, .42, .16, INK, s * .54, .08, .9), 0, s * .4, s * .5), egg(.17, .18, .1, CREAM, s * .5, .12, 1.05), egg(.11, .12, .08, INK, s * .48, .12, 1.12)]));
  }],
  redpanda: ['#bfe3a6', () => {
    const e = [1.4, 1.12, 1.06], O = '#c9552e';
    return group(egg(...e, O), egg(.46, .34, .48, CREAM, 0, -.4, .86), egg(.17, .12, .11, INK, 0, -.24, 1.32), ...both(s => [egg(.46, .48, .24, CREAM, s * .96, .86, -.08), egg(.3, .32, .16, '#7a2f22', s * .95, .84, .1), turn(egg(.3, .17, .12, CREAM, s * .56, .5, .82), 0, 0, s * .3), turn(egg(.44, .3, .24, CREAM, s * .92, -.3, .6), 0, s * .6, s * .4), turn(egg(.12, .36, .1, '#7a2f22', s * .58, -.36, .92), 0, s * .4, s * .3), eye(e, s * .5, .14, .18)]));
  }],
  koala: ['#f7c9a8', () => {
    const e = [1.18, 1.14, 1.04], G = '#9aa3b5';
    return group(egg(...e, G), egg(.27, .42, .24, INK, 0, -.12, 1.04), smile(e, .22, -.7, INK, .035), ...both(s => [egg(.64, .62, .32, G, s * 1.18, .56, -.1), egg(.42, .4, .22, '#f3c9d2', s * 1.18, .54, .08), eye(e, s * .52, .18, .17)]));
  }],
  turtle: ['#ffd98c', () => {
    const S = '#3c8f5d', L = '#8fce6a', e = [1.5, 1.2, 1];
    const spot = (x, y, k) => { const o = egg(k, k, .1, '#66b56f', x, y, front(e, x, y)); o.lookAt(x * 2.2, y * 2.6, 4); return o; };
    return group(egg(...e, S), spot(0, .74, .34), spot(-.72, .42, .3), spot(.72, .42, .3), spot(-1.1, -.12, .22), spot(1.1, -.12, .22), egg(.72, .62, .66, L, 0, -.36, 1.05), smile([.72, .62, .66], .3, -.2, '#2f6b45', .035).translateY(-.36).translateZ(1.05), ...both(s => [egg(.4, .3, .5, L, s * 1.06, -.98, .5), egg(.15, .17, .09, INK, s * .32, -.22, 1.62), egg(.045, .045, .04, CREAM, s * .32 - .05, -.14, 1.7)]));
  }],
  bear: ['#8ed0c6', () => {
    const e = [1.32, 1.18, 1.08], B = '#8a5a3c';
    return group(egg(...e, B), egg(.54, .42, .44, '#dcb183', 0, -.36, .86), egg(.2, .15, .13, INK, 0, -.16, 1.27), ...both(s => [egg(.44, .44, .28, B, s * .94, .92, -.02), egg(.26, .26, .16, '#dcb183', s * .94, .9, .16), eye(e, s * .5, .2, .18)]));
  }],
  wolf: ['#c2cbf2', () => {
    const e = [1.32, 1.16, 1.06], G = '#5f7391';
    return group(egg(...e, G), egg(.42, .36, .66, CREAM, 0, -.4, .88), egg(.18, .14, .13, INK, 0, -.22, 1.52), ...both(s => [put(turn(cone(.52, 1.2, .5, G), -.1, 0, -s * .16), s * .74, .68, -.05), put(turn(cone(.3, .78, .3, '#39455e'), -.1, 0, -s * .16), s * .76, .86, .17), turn(egg(.66, .4, .5, CREAM, s * .74, -.5, .4), 0, 0, s * .45), turn(egg(.3, .1, .1, CREAM, s * .5, .5, .84), 0, 0, s * .35), eye(e, s * .5, .18, .17)]));
  }],
  lion: ['#a3d2f5', () => {
    const e = [1.05, 1, 1], Y = '#f5b84a', M = '#b95a24';
    return group(...Array.from({ length: 13 }, (_, i) => { const a = i / 13 * PI * 2; return egg(.46, .46, .42, i % 2 ? M : '#cc6a2c', 1.12 * cos(a), 1.08 * sin(a), -.1); }), egg(1.2, 1.15, .7, M, 0, 0, -.1), egg(...e, Y), egg(.42, .32, .34, CREAM, 0, -.36, .84), turn(egg(.2, .14, .12, '#7a2f22', 0, -.16, 1.14), .2), ...both(s => [egg(.26, .26, .18, Y, s * .74, .84, .42), eye(e, s * .4, .2, .16)]));
  }],
  octopus: ['#9be1d8', () => {
    const e = [1.16, 1.14, 1.06], O = '#ef6a6f';
    return group(put(egg(...e, O), 0, .4, 0), ...[-2.5, -1.5, -.5, .5, 1.5, 2.5].map((k, i) => curve([[k * .3, -.3, .3], [k * .42, -.95, .55 - Math.abs(k) * .1], [k * .58, -1.3, .66 - Math.abs(k) * .1], [k * .58 + (k > 0 ? .3 : -.3), -1.14, .72 - Math.abs(k) * .1]], .23, i % 2 ? O : '#dc525c')), put(smile(e, .24, -.28, '#8f2b3f', .04), 0, .4, 0), ...both(s => [put(eye(e, s * .46, .04, .2), 0, .4, 0), egg(.17, .11, .06, '#ff9aa0', s * .82, .14, front(e, .82, -.26))]), egg(.16, .16, .06, '#ff9aa0', -.42, 1.24, .68), egg(.1, .1, .05, '#ff9aa0', -.06, 1.34, .62));
  }],
  rabbit: ['#f6a6bf', () => {
    const e = [1.16, 1.02, 1], W = '#fffaf0';
    return group(egg(...e, W), egg(.12, .09, .08, '#e8708f', 0, -.12, 1.06), box(.22, .24, .1, .05, '#ffffff', 0, -.52, .98), ...both(s => [turn(egg(.32, 1.02, .22, W, s * .5, 1.42, -.1), 0, 0, -s * .14), turn(egg(.18, .76, .1, PINK, s * .5, 1.4, .09), 0, 0, -s * .14), egg(.29, .24, .24, W, s * .2, -.3, .92), eye(e, s * .48, .14, .19), egg(.17, .11, .06, '#ffc1cf', s * .78, -.16, front(e, .78, -.16))]));
  }],
  koi: ['#5fb3cf', () => {
    const e = [1.3, .84, .7], G = '#f9b233', W = '#fff6e4';
    const on = (x, y, w, h, c) => { const o = egg(w, h, .08, c, x, y, front(e, x, y) - .02); o.lookAt(x * 1.4, y * 2.6, 4); return o; };
    return turn(group(egg(...e, G), on(-.3, .36, .4, .26, W), on(.42, .3, .3, .22, '#ee6b2f'), on(-.86, .0, .16, .2, '#ee6b2f'), turn(egg(.62, .3, .12, W, 1.6, .36, 0), 0, 0, .7), turn(egg(.62, .3, .12, W, 1.6, -.36, 0), 0, 0, -.7), turn(egg(.62, .34, .12, '#ee6b2f', .16, .86, 0), 0, 0, -.3), turn(egg(.42, .2, .1, W, .1, -.4, .72), 0, .4, -.6), egg(.17, .19, .1, INK, -.84, .2, .52), egg(.05, .05, .04, CREAM, -.89, .28, .61), curve([[-1.2, -.16, .3], [-1.06, -.24, .42], [-.9, -.2, .52]], .035, '#a8531f')), 0, .3, .2);
  }],
  axolotl: ['#8edcc1', () => {
    const e = [1.36, 1.02, 1], P = '#ffb3c6', D = '#e2517e';
    return group(egg(...e, P), smile(e, .42, -.34, '#a83459', .045), ...both(s => [eye(e, s * .78, .16, .16), egg(.2, .12, .06, '#ff8aa8', s * .9, -.24, front(e, .9, -.24)), ...[[.5, 1.02, .98, 1.42], [.92, .62, 1.62, .82], [1.06, .1, 1.76, .06]].map(([x, y, X, Y]) => group(curve([[s * x, y, -.1], [s * (x + X) / 2, (y + Y) / 2 + .1, -.08], [s * X, Y, -.02]], .15, D), egg(.2, .2, .18, D, s * X, Y, 0)))]));
  }],
  donut: ['#8edac5', () => {
    const R = 1.02, T = .56, glaze = (u, v, k) => { const w = 1.12 + .2 * sin(5 * u) + .09 * sin(8 * u + 1), a = (v * 2 - 1) * w, r = T + .075 * k * sqrt(Math.max(0, 1 - (v * 2 - 1) ** 6)), q = R + r * sin(a); return [q * cos(u), q * sin(u), r * cos(a)]; };
    const N = 160, M = 32, pos = [], idx = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) pos.push(...glaze(i / N * PI * 2, j / M, 1)); for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const ice = mesh(g, '#f27aa5'); ice.material.side = THREE.DoubleSide;
    const o = group(mesh(new THREE.TorusGeometry(R, T, 40, 96), '#dfa15c'), ice), col = [CREAM, GOLD, '#66c7ec', '#7a63c9', '#7fdcae'];
    for (let i = 0; i < 15; i++) { const u = i / 15 * PI * 2 + .1, v = [.36, .62, .5][i % 3]; o.add(turn(pill(.062, .17, col[i % 5], ...glaze(u, v, 1.25)), 0, 0, i * 2.4)); }
    return turn(o, -.12, -.1);
  }],
  cactus: ['#f6a88a', () => {
    const G = '#3f9d63', rib = (r, len) => { const g = new THREE.CapsuleGeometry(r, len, 24, 120), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 + .06 * cos(Math.atan2(z, x) * 10); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g; };
    return group(mesh(rib(.62, 1.35), G, 0, .5, 0), curve([[.5, .15, 0], [1, .2, 0], [1.14, .5, 0], [1.14, .92, 0]], .27, G), curve([[-.5, .5, 0], [-.95, .54, 0], [-1.1, .82, 0], [-1.1, 1.1, 0]], .24, G),
      lathe([[0, -1.75], [.72, -1.75, .14], [.94, -.75, .05], [1.1, -.75, .09], [1.1, -.35, .09], [.92, -.35, .04], [.9, -.5, .02], [0, -.5]], '#fff0d8'), lathe([[0, -.52], [.9, -.52, .02], [.9, -.46, .02], [0, -.42]], '#6b4632'),
      ...[0, 1, 2, 3, 4].map(i => egg(.2, .13, .2, '#f45d8c', .22 * cos(i * 1.257), 1.78, .22 * sin(i * 1.257))), egg(.14, .12, .14, GOLD, 0, 1.88, 0));
  }],
  camera: ['#b7b0f4', () => {
    const ring = (r, d, c, z) => turn(lathe([[0, 0], [r, 0, .08], [r, d, .08], [r * .8, d, .03], [r * .78, d - .1, .02], [0, d - .1]], c), PI / 2).translateY(z);
    const lens = group(ring(.88, .34, CREAM, .4), ring(.68, .5, INK, .5), egg(.46, .46, .16, '#4aa8e0', 0, 0, .92), egg(.13, .13, .05, '#c9ecff', -.15, .17, 1.05)); lens.position.y = -.14;
    return group(box(3.1, 2, 1.05, .34, '#ef6f5e'), box(3.13, .56, 1.08, .26, CREAM, 0, .73, 0), box(1.05, .5, .8, .18, CREAM, 0, 1.1, 0), box(.62, .26, .2, .08, '#66c7ec', 0, 1.1, .36), turn(lathe([[0, 0], [.24, 0, .05], [.24, .22, .07], [0, .22]], GOLD)).translateX(1.02).translateY(.98), egg(.13, .13, .08, GOLD, -1.14, .72, .54), lens);
  }]
};

Object.assign(AVATARS, {
  burger: ['#8fc4ee', () => {
    const B = '#e39a48', wavy = mesh(new THREE.TorusGeometry(1.24, .17, 20, 160), '#7cc858'); { const p = wavy.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + .11 * sin(Math.atan2(p.getY(i), p.getX(i)) * 11)); wavy.geometry.computeVertexNormals(); wavy.rotation.x = PI / 2; wavy.position.y = -.02; }
    const cheese = turn(box(2.1, .12, 2.1, .05, '#ffcb3d', 0, -.24, 0), 0, .5);
    return turn(group(lathe([[0, -1.1], [1.18, -1.1, .3], [1.3, -.68, .16], [0, -.68]], B), lathe([[0, -.72], [1.38, -.72, .17], [1.38, -.3, .17], [0, -.3]], '#6d3d28'), cheese, wavy, lathe([[0, .08], [1.36, .08, .14], [1.3, .8, .5], [.7, 1.16, .5], [0, 1.2]], B),
      ...[[-.5, .5], [.1, .74], [.62, .34], [-.1, .3], [.36, 0], [-.72, .02], [-.36, -.3]].map(([x, z], i) => turn(egg(.1, .05, .065, CREAM, x, 1.14 - .22 * (x * x + z * z), z), z * .4, i, -x * .4))), .3);
  }],
  pizza: ['#b6aef3', () => turn(group(plate([[-1.3, .95], [1.3, .95], [0, -1.75]], .2, .34, '#ffd166'), turn(pill(.3, 2.3, '#d98f45', 0, 1.02, .02), 0, 0, PI / 2), ...[[-.45, .42, .3], [.5, .3, .3], [.02, -.5, .28]].map(([x, y, k]) => put(disc(k, .12, '#d6453d', .05), x, y, .15)), ...[[.08, .66], [-.24, -.14], [.3, -.2]].map(([x, y], i) => turn(egg(.13, .07, .06, '#5aa84f', x, y, .18), 0, 0, i + .6)), egg(.13, .3, .12, '#ffd166', -.6, -.62, .06)), -.12, .06, -.24)],
  avocado: ['#f7b8a0', () => {
    const pear = k => Array.from({ length: 40 }, (_, i) => { const a = i / 40 * PI * 2, y = sin(a), w = 1.12 - .34 * Math.max(0, y) ** 1.2; return [k * w * cos(a), k * (y > 0 ? y * 1.62 : y * 1.12)]; });
    return turn(group(plate(pear(1.06), .12, .9, '#3f6b38', .3), put(plate(pear(.94), .12, .3, '#b7d765', .1), 0, 0, .36), put(plate(pear(.78), .12, .2, '#eef0a0', .08), 0, 0, .47), egg(.5, .5, .36, '#8a5230', 0, -.28, .54)), 0, 0, -.2);
  }],
  mug: ['#f6cf7c', () => group(lathe([[0, -1.15], [.98, -1.15, .22], [1.02, 1.05, .07], [.86, 1.05, .05], [.86, .72, .03], [0, .72]], '#4c8fdc'), lathe([[0, .7], [.87, .7, .02], [.87, .76, .02], [0, .78]], '#6b3f2a'), lathe([[1, -.42, 0], [1.045, -.42, .02], [1.05, .22, .02], [1, .22, 0]], CREAM), put(turn(ring(.5, .16, '#4c8fdc'), 0, -.15), 1.12, -.08, 0), curve([[-.24, 1.2, 0], [-.1, 1.46, 0], [-.3, 1.7, 0], [-.18, 1.94, 0]], .08, CREAM), curve([[.24, 1.2, 0], [.38, 1.42, 0], [.2, 1.62, 0], [.3, 1.8, 0]], .08, CREAM))],
  balloon: ['#9fdcf2', () => group(egg(1.12, 1.3, 1.12, '#ee4f5f', 0, .5, 0), put(cone(.2, .26, 1, '#cc3a4c', .06), 0, -.98, 0), turn(egg(.16, .32, .05, '#ff97a0', -.52, .98, .88), -.35, -.5, -.4), curve([[0, -.98, 0], [.16, -1.3, 0], [-.1, -1.62, 0], [.08, -1.95, 0]], .045, CREAM))],
  backpack: ['#ffc27a', () => { const T = '#2fa394', D = '#1f7a70'; return group(box(2.2, 2.5, 1.2, .55, T, 0, 0, 0), box(1.7, 1.02, .5, .28, D, 0, -.58, .6), box(1.72, .3, .53, .14, '#f7b93e', 0, -.12, .6), box(.26, .34, .14, .06, CREAM, 0, -.2, .88), box(1.5, .1, .1, .04, D, 0, .62, .6), box(.12, .28, .1, .04, '#f7b93e', .6, .5, .66), curve([[-.36, 1.16, 0], [-.3, 1.52, 0], [.3, 1.52, 0], [.36, 1.16, 0]], .11, D), ...both(s => [box(.36, .96, .74, .17, D, s * 1.14, -.62, .04)])); }],
  cherries: ['#bfe5b0', () => group(egg(.78, .74, .74, '#d92f47', -.72, -.72, .1), egg(.78, .74, .74, '#e23c52', .76, -.9, 0), curve([[-.72, -.1, .1], [-.5, .7, .05], [.24, 1.4, 0]], .075, '#5c8a3c'), curve([[.76, -.26, 0], [.66, .6, 0], [.24, 1.4, 0]], .075, '#5c8a3c'), turn(egg(.66, .3, .1, '#64b454', .86, 1.36, .06), .3, -.2, -.25), ...[[-.98, -.42, .66], [.48, -.6, .56]].map(p => turn(egg(.14, .2, .05, '#f58a98', ...p), -.4, -.3, -.5)))],
  croissant: ['#a9c9f5', () => { const part = (s, x, y, a, w, h, d, c) => turn(egg(w, h, d, c, s * x, y, 0), 0, 0, -s * a); return turn(group(egg(.56, .98, .9, '#eba551', 0, .28, .08), ...both(s => [part(s, .56, .14, .3, .52, .88, .8, '#d98a3c'), part(s, 1.02, -.2, .72, .46, .7, .64, '#eba551'), part(s, 1.32, -.62, 1.1, .4, .5, .48, '#d98a3c'), part(s, 1.38, -.98, 1.5, .34, .32, .32, '#eba551')])), -.05, .28, .14); }],
  boba: ['#c9b6f5', () => group(lathe([[0, -1.35], [.68, -1.35, .16], [.92, .62, .04], [0, .62]], '#d9a878'), lathe([[.6, -1.36, 0], [.72, -1.36, .1], [.83, -.46, .02], [.6, -.46, 0]], '#c48d5d'), lathe([[.8, .56, 0], [1.02, .56, .06], [1.02, .74, .06], [.8, .74, 0]], CREAM), egg(.9, .56, .9, '#f6e6d2', 0, .72, 0), turn(pill(.13, 1.3, '#ee5d7b', .22, 1.5, .1), 0, 0, -.16), ...[[-.45, -1.05], [0, -1.12], [.42, -1.02], [-.24, -.76], [.22, -.74], [-.6, -.66], [.62, -.68]].map(([x, y]) => egg(.17, .17, .1, '#3a2530', x, y, sqrt(Math.max(0, (.72 + (y + 1.35) * .12) ** 2 - x * x)))))],
  clock: ['#a5e0c5', () => group(disc(1.2, .7, '#ee5b57', .16).translateZ(0), put(disc(1, .1, '#fffaf0', .04), 0, 0, .68), ...both(s => [put(turn(group(egg(.5, .34, .4, GOLD)), 0, 0, -s * .62), s * .78, 1.16, .32), turn(pill(.13, .4, '#b93d42', s * .74, -1.12, .34), 0, 0, s * .5)]), pill(.09, .22, '#b93d42', 0, 1.4, .32), ...[0, 1, 2, 3].map(i => egg(.07, .07, .04, INK, .8 * cos(i * PI / 2), .8 * sin(i * PI / 2), .8)), turn(pill(.075, .42, INK, -.17, .17, .84), 0, 0, PI / 4), turn(pill(.065, .56, INK, .2, .24, .86), 0, 0, -.7), egg(.13, .13, .08, '#ee5b57', 0, 0, .9)).translateZ(-.3)],
  headphones: ['#ffcf86', () => { const V = '#5b52c4', arc = Array.from({ length: 13 }, (_, i) => { const a = PI * i / 12; return [1.22 * cos(a), .1 + 1.36 * sin(a), 0]; }); return group(curve(arc, .17, V), curve(arc.slice(3, 10).map(([x, y, z]) => [x * .93, y * .93, z]), .19, '#efeafd'), ...both(s => [turn(egg(.3, .78, .7, '#efeafd', s * 1.02, -.42, 0), 0, 0, s * .06), turn(egg(.34, .68, .62, V, s * 1.3, -.42, 0), 0, 0, s * .06), turn(egg(.1, .34, .32, '#66d6c0', s * 1.6, -.42, .04), 0, 0, s * .06)])); }],
  strawberry: ['#a9dcf0', () => { const R = '#e93f55', prof = [[0, -1.45], [.34, -1.32], [.78, -.7], [1.1, .05], [1.12, .5], [.84, .86], [.4, .98], [0, .98]], g = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(p => new THREE.Vector2(...p))).getPoints(60), 80), at = y => { let i = 0; while (i < prof.length - 2 && prof[i + 1][1] < y) i++; const a = prof[i], b = prof[i + 1]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); };
    return turn(group(mesh(g, R), ...[[.42, 5, 0], [0, 5, .6], [-.42, 4, 0], [-.86, 3, .5]].flatMap(([y, n, o]) => Array.from({ length: n }, (_, i) => { const a = (i - (n - 1) / 2) * .52 + .3, q = at(y) + .01; return turn(egg(.05, .085, .035, '#ffdf7e', q * sin(a), y, q * cos(a)), .2, a, 0); })), ...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * PI * 2; return turn(egg(.24, .07, .5, '#5cb04e', .44 * sin(a), 1.02, .44 * cos(a)), .25, a, 0); }), pill(.09, .3, '#4a8f40', 0, 1.24, 0)), .16, 0, .14); }],
  ramen: ['#f4a99a', () => { const Y = '#ffd873'; return turn(group(lathe([[0, -1.1], [.62, -1.1, .06], [.66, -.9, .06], [1.36, -.1, .5], [1.5, .42, .05], [1.36, .42, .04], [1.3, .26, .03], [0, .26]], '#d8403f'), lathe([[1.42, .08, 0], [1.475, .08, .02], [1.51, .28, .02], [1.44, .28, 0]], CREAM), lathe([[0, .2], [1.33, .2, .02], [1.33, .27, .02], [0, .27]], '#d98b3a'), ...[0, 1, 2, 3, 4].map(i => put(turn(ring(.62 - i * .1, .085, Y), PI / 2 + .1 * (i % 2), 0, i), -.28 + .08 * i, .32 + i * .035, .3)), put(turn(group(egg(.4, .3, .2, '#fffaf0'), egg(.22, .17, .1, '#f59a2f', 0, 0, .15)), -.9), .62, .5, .52), box(.62, .86, .08, .04, '#2f4a3a', -.7, .72, -.62), put(turn(disc(.32, .12, '#fff', .04), -.9), .56, .42, -.34), put(turn(ring(.13, .045, '#f0708e'), -.9), .56, .55, -.26), turn(pill(.065, 2.5, '#8a5230', .7, 1.05, -.5), .3, 0, -.75), turn(pill(.065, 2.5, '#a0633b', .95, .9, -.4), .3, 0, -.82)), .42); }],
  gamepad: ['#8fd5e8', () => turn(group(box(2.7, 1.35, .7, .34, '#6a5fd0', 0, .16, 0), ...both(s => [turn(egg(.62, .98, .46, '#6a5fd0', s * 1.2, -.36, 0), 0, 0, s * .32), put(disc(.3, .14, INK, .05), s * .5, -.24, .34), egg(.23, .23, .14, '#8f86ea', s * .5, -.24, .52), box(.72, .24, .4, .1, '#4a40a8', s * .84, .86, -.06)]), box(.6, .2, .2, .07, CREAM, -.96, .32, .38), box(.2, .6, .2, .07, CREAM, -.96, .32, .38), ...[[0, .24, '#f7b93e'], [.24, 0, '#ee5d6b'], [0, -.24, '#66d6a0'], [-.24, 0, '#66c7ec']].map(([x, y, c]) => egg(.13, .13, .1, c, .96 + x, .32 + y, .37)), box(.3, .1, .1, .04, CREAM, 0, .42, .36)), -.12, 0, -.08)],
  umbrella: ['#f9d98a', () => { const n = 8, N = 160, M = 24, pos = [], col = [], idx = [], c1 = new THREE.Color('#ee5b6f'), c2 = new THREE.Color(CREAM); for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = i / N * PI * 2, v = j / M * PI / 2, sc = Math.abs(cos(u * n / 2)), y = 1.2 * cos(v) + .2 * sc * -1 * (j / M) ** 3 + .1; pos.push(1.55 * sin(v) * cos(u), y, 1.55 * sin(v) * sin(u)); const c = Math.floor(((u + PI / n) % (PI * 2)) / (PI * 2 / n)) % 2 ? c1 : c2; col.push(c.r, c.g, c.b); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); const top = mesh(g, '#ffffff'); top.material.vertexColors = true; top.material.side = THREE.DoubleSide; top.material.sheen = 0;
    return turn(group(top, egg(.12, .2, .12, GOLD, 0, 1.38, 0), curve([[0, 1.1, 0], [0, .2, 0], [0, -1, 0], [.06, -1.34, 0], [.32, -1.46, 0], [.56, -1.3, 0], [.58, -1.1, 0]], .1, '#8a5230')), .1, 0, .3); }],
  eightball: ['#f7a48f', () => { const b = group(egg(1.4, 1.4, 1.4, '#2e2b40'), egg(.74, .74, .16, '#fffaf0', 0, 0, 1.3), put(ring(.17, .075, INK), 0, .2, 1.47), put(ring(.21, .08, INK), 0, -.2, 1.46)); return turn(b, -.1, .1, -.12); }],
  matcha: ['#f5b7c8', () => { const w = [[-.05, 1.35], [-1.25, -1.05], [1.2, -1.05]], L = (y, h, c, k = 1) => { const o = plate(w.map(([x, z]) => [x * k, z * k]), .18, h, c, .06); o.rotation.x = PI / 2; o.position.y = y; return o; }; return turn(group(L(-.78, .5, '#8fbf5a'), L(-.42, .26, CREAM, .97), L(-.06, .5, '#8fbf5a'), L(.3, .26, CREAM, .97), L(.56, .34, '#6fa344', 1.02), egg(.4, .2, .4, CREAM, 0, .8, -.42), egg(.27, .16, .27, CREAM, 0, .98, -.42), egg(.28, .3, .28, '#e93f55', 0, 1.22, -.42), turn(egg(.2, .05, .1, '#5cb04e', .02, 1.5, -.4), 0, .4, .2)), .3, .75); }]
});

/* ---------- studio: same camera, lights and finish for every avatar ---------- */
export function studio(px) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(px, px); r.setClearColor(0, 0); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const env = new THREE.Scene(), panel = (w, h, i, c, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); env.add(m); };
  env.background = new THREE.Color('#8d899c'); panel(12, 9, 4, '#fff6ea', [-5, 8, 5]); panel(6, 9, 1.8, '#dfe5ff', [9, 2, 3]);
  const envMap = new THREE.PMREMGenerator(r).fromScene(env, .08).texture, cam = new THREE.PerspectiveCamera(20, 1, 1, 60), yaw = 18 * PI / 180, pitch = 10 * PI / 180, dir = new THREE.Vector3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  return name => {
    const s = new THREE.Scene(), [bg, make] = AVATARS[name], o = make(); s.environment = envMap; s.environmentIntensity = .75; s.add(o);
    const key = new THREE.DirectionalLight('#fff4e6', 2); key.position.set(-3.5, 7, 7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 10; key.shadow.normalBias = .03; Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 });
    const fill = new THREE.DirectionalLight('#fff', .7); fill.position.copy(dir).multiplyScalar(10); s.add(key, fill);
    cam.position.copy(dir).multiplyScalar(14); cam.lookAt(0, 0, 0); cam.clearViewOffset(); cam.updateProjectionMatrix(); s.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    // frame: centre the outline and scale it until its farthest point touches 88% of the circle
    const pts = [], v = new THREE.Vector3(); o.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(cam); pts.push([v.x, v.y]); } });
    const X = pts.map(p => p[0]), Y = pts.map(p => p[1]), mm = (a, f) => a.reduce((t, n) => f(t, n)); let cx = (mm(X, Math.min) + mm(X, Math.max)) / 2, cy = (mm(Y, Math.min) + mm(Y, Math.max)) / 2, far;
    for (let i = 0; i < 300; i++) { far = pts.reduce((t, p) => { const d = Math.hypot(p[0] - cx, p[1] - cy); return d > t[0] ? [d, p] : t; }, [0]); cx += (far[1][0] - cx) * .02; cy += (far[1][1] - cy) * .02; } // walks to the centre of the smallest circle around it
    const z = px * far[0] / .88; cam.setViewOffset(px, px, px / 2 + cx / 2 * px - z / 2, px / 2 - cy / 2 * px - z / 2, z, z); r.render(s, cam);
    const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, px, px); x.drawImage(r.domElement, 0, 0); return c;
  };
}
