import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE };
// ---- pseudo-random determinístico
let seed = 7; export const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const rr = (a, b) => a + (b - a) * rnd();
export const reseed = s => { seed = s; };
// ---- estado de emissão
export const root = new THREE.Group();
let cur = null, M = new THREE.Matrix4();
const targets = [];
export const colliders = [], actions = [];
function mkTarget(parent, pos) {
  const g = new THREE.Group(); g.position.copy(pos); parent.add(g);
  const t = { g, o: pos.clone().add(parent.userData.wo || new THREE.Vector3()), b: new Map(), moving: false };
  g.userData.wo = t.o; targets.push(t); return t;
}
const base = mkTarget(root, new THREE.Vector3()); cur = base;
// grupo nomeado (opções, tetos etc.)
export function group(name, fn) {
  const p = cur, t = mkTarget(p.g, new THREE.Vector3()); t.g.name = name; t.moving = p.moving; cur = t; fn(t.g); cur = p; return t.g;
}
// opção a que a peça pertence (colisão só vale com a opção visível)
export const optDe = () => { for (let g = cur.g; g; g = g.parent) if (g.name && g.name.startsWith('opt:')) return g.name; };
// referencial local: x,z no mundo + rotação em Y (graus)
export function at(x, y, z, rot, fn) {
  const p = M.clone();
  M = M.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationY(rot * Math.PI / 180));
  fn(); M = p;
}
export const world = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M);
// peça móvel e interativa. kind: 'rot' (eixo, graus) | 'slide' (vetor, metros) | 'custom'
export function movable(px, py, pz, o, fn) {
  const p = cur, w = world(px, py, pz);
  const t = mkTarget(p.g, w.clone().sub(p.o)); t.moving = true; cur = t; fn(t.g); cur = p;
  const dir = o.axis ? new THREE.Vector3(...o.axis).transformDirection(M) : null;
  const a = { g: t.g, home: t.g.position.clone(), kind: o.kind || 'rot', dir, val: (o.kind || 'rot') === 'rot' ? (o.val || 90) * Math.PI / 180 : o.val, label: o.label, open: false, k: 0, on: o.on, verbs: o.verbs || ['Abrir', 'Fechar'], room: o.room };
  t.g.userData.action = a; actions.push(a); return a;
}
// objeto clicável sem movimento
export const clickable = (label, verbs, on, fn) => movable(0, 0, 0, { kind: 'custom', label, verbs, on }, fn);

// ---- UV em metros pela normal dominante
function uvWorld(geo, grain, size) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, uv = new Float32Array(n * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ou = rnd(), ov = rnd();
  const gi = 'xyz'.indexOf(grain);
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const nn = b.clone().sub(a).cross(c.clone().sub(a)); const m = [Math.abs(nn.x), Math.abs(nn.y), Math.abs(nn.z)];
    const ax = m[1] >= m[0] && m[1] >= m[2] ? 1 : m[0] >= m[2] ? 0 : 2;
    let v, u;
    if (ax !== gi) { v = gi; u = 3 - ax - gi; } else { v = ax === 1 ? 2 : 1; u = 3 - ax - v; }
    [a, b, c].forEach((q, k) => { const r = [q.x, q.y, q.z]; uv[(i + k) * 2] = r[u] / size[0] + (size[2] ? 0 : ou); uv[(i + k) * 2 + 1] = r[v] / size[1] + (size[2] ? 0 : ov); });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// emite geometria no grupo atual; keepUV mantém a UV original
export function emit(geo, mat, o = {}) {
  let g = geo;
  if (!o.keepUV) {
    g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3());
    const gr = o.grain || mat.userData.grain || (s.y >= s.x && s.y >= s.z ? 'y' : s.x >= s.z ? 'x' : 'z');
    g = uvWorld(g, gr, mat.userData.size || [1, 1]);
  } else if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {}; g.clearGroups();
  g.applyMatrix4(M); g.translate(-cur.o.x, -cur.o.y, -cur.o.z);
  if (!cur.b.has(mat)) cur.b.set(mat, []); cur.b.get(mat).push(g);
}
export function finish() {
  for (const t of targets) for (const [mat, list] of t.b) {
    const m = new THREE.Mesh(mergeGeometries(list, false), mat);
    m.castShadow = !mat.userData.noShadow; m.receiveShadow = true;
    if (mat.userData.glass) m.visibleToShadowRays = false;
    t.g.add(m); list.forEach(g => g.dispose());
  }
  targets.forEach(t => t.b.clear());
}
// ---- primitivas
export function box(mat, x0, x1, y0, y1, z0, z1, o = {}) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0, r = o.r === undefined ? .0015 : o.r;
  const g = r > 0 && Math.min(w, h, d) > r * 2.2 ? new RoundedBoxGeometry(w, h, d, o.seg || (r > .008 ? 3 : 1), r) : new THREE.BoxGeometry(w, h, d);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); emit(g, mat, o);
  if (o.solid !== false && !cur.moving && y0 < 1.3 && y1 > .2) {
    const a = world(x0, 0, z0), b = world(x1, 0, z1); colliders.push([Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z), optDe()]);
  }
}
export function cyl(mat, x, y, z, r, h, o = {}) { // base em y
  const g = new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg || 28, 1, !!o.open);
  if (o.axis === 'x') g.rotateZ(Math.PI / 2); else if (o.axis === 'z') g.rotateX(Math.PI / 2); else g.translate(0, h / 2, 0);
  g.translate(x, y, z); emit(g, mat, o);
}
export function sph(mat, x, y, z, r, s = [1, 1, 1], o = {}) { const g = new THREE.SphereGeometry(r, o.seg || 24, o.seg ? o.seg * .7 | 0 : 16); g.scale(...s); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); emit(g, mat, o); }
export function lathe(mat, x, y, z, pts, o = {}) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), o.seg || 32); g.translate(x, y, z); emit(g, mat, o); }
export function tube(mat, pts, r, o = {}) {
  const v = pts.map(p => new THREE.Vector3(...p)); let c;
  if (o.smooth) c = new THREE.CatmullRomCurve3(v, !!o.closed, 'catmullrom', o.tension ?? .5);
  else { c = new THREE.CurvePath(); const f = o.bend || 0;
    for (let i = 0; i < v.length - 1; i++) { let a = v[i].clone(), b = v[i + 1].clone(); const d = b.clone().sub(a).normalize();
      if (f && i > 0) a.addScaledVector(d, f); if (f && i < v.length - 2) b.addScaledVector(d, -f);
      c.add(new THREE.LineCurve3(a, b));
      if (f && i < v.length - 2) { const e = v[i + 2].clone().sub(v[i + 1]).normalize(); c.add(new THREE.QuadraticBezierCurve3(b, v[i + 1], v[i + 1].clone().addScaledVector(e, f))); } } }
  emit(new THREE.TubeGeometry(c, o.n || (o.smooth ? 40 : Math.max(8, v.length * 8)), r, o.seg || 8, !!o.closed), mat, o);
}
export function torus(mat, x, y, z, R, r, o = {}) { const g = new THREE.TorusGeometry(R, r, 10, 40, o.arc || Math.PI * 2); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); emit(g, mat, o); }
export function plane(mat, x, y, z, w, h, face = 'z+', o = {}) { // UV 0..1
  const g = new THREE.PlaneGeometry(w, h); const r = { 'z+': 0, 'x+': Math.PI / 2, 'z-': Math.PI, 'x-': -Math.PI / 2 }[face];
  if (face === 'y+') { g.rotateX(-Math.PI / 2); if (o.ry) g.rotateY(o.ry); } else if (face === 'y-') g.rotateX(Math.PI / 2); else g.rotateY(r); g.translate(x, y, z); emit(g, mat, { keepUV: true });
}
// forma 2D extrudada (no plano xy, espessura em z)
export function shape(mat, pts, t, x, y, z, o = {}) {
  const s = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: !!o.bevel, bevelSize: o.bevel || 0, bevelThickness: o.bevel || 0, bevelSegments: 2, curveSegments: 24 });
  if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); emit(g, mat, o);
}
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
}
function smoothGeo(g) { g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-5); g.computeVertexNormals(); return g; }
// estofado: caixa macia com abaulado e ondulação
export function soft(mat, x, y, z, w, h, d, o = {}) { // centro em x,z; base em y
  const n = o.n || 18, r = Math.min(o.r || .05, w / 2, h / 2, d / 2), puff = o.puff || 0, wr = o.wrinkle || 0, f = o.freq || 7;
  let g = new THREE.BoxGeometry(w, h, d, n, Math.max(6, n * h / w | 0), Math.max(6, Math.min(n, n * d / w | 0)));
  const p = g.attributes.position, s = rr(0, 50);
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const q = new THREE.Vector3(THREE.MathUtils.clamp(v.x, r - w / 2, w / 2 - r), THREE.MathUtils.clamp(v.y, r - h / 2, h / 2 - r), THREE.MathUtils.clamp(v.z, r - d / 2, d / 2 - r));
    const k = v.clone().sub(q); if (k.lengthSq() > 1e-12) k.normalize(); v.copy(q).addScaledVector(k, r);
    const bx = 1 - (2 * v.x / w) ** 2, by = 1 - (2 * v.y / h) ** 2, bz = 1 - (2 * v.z / d) ** 2;
    v.y += Math.sign(v.y) * puff * Math.max(0, bx * bz) * (v.y > 0 || o.both ? 1 : 0); if (o.puffz) v.z += Math.sign(v.z) * o.puffz * Math.max(0, bx * by);
    if (wr) v.addScaledVector(k, wr * (noise(v.x * f + s, v.y * f, v.z * f) + .5 * noise(v.x * f * 2.3, v.y * f * 2.3 + s, v.z * f * 2.3)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g = smoothGeo(g); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry); if (o.rz) g.rotateZ(o.rz);
  g.translate(x, y + h / 2, z); emit(g, mat, o);
}
// almofada
export function pillow(mat, x, y, z, w, h, t, o = {}) {
  const n = 22; let g = new THREE.BoxGeometry(w, h, t, n, n, 2); const p = g.attributes.position, s = rr(0, 50);
  for (let i = 0; i < p.count; i++) {
    let a = p.getX(i) / (w / 2), b = p.getY(i) / (h / 2), c = Math.sign(Math.round(p.getZ(i) * 1e4));
    const th = Math.pow(Math.max(0, (1 - Math.abs(a) ** 2.4) * (1 - Math.abs(b) ** 2.4)), .5);
    const px = a * (1 - .07 * (1 - b * b)) * w / 2, py = b * (1 - .07 * (1 - a * a)) * h / 2;
    const e = .012 * noise(a * 2.5 + s, b * 2.5, c * 2) * th; p.setXYZ(i, px, py, c * (th * t / 2 + e) + .0);
  }
  g = smoothGeo(g); g.rotateX(o.rx || 0); g.rotateZ(o.rz || 0); g.rotateY(o.ry || 0); g.translate(x, y, z); emit(g, mat, o);
}
// tecido que cobre a cama: desce dos dois lados. L=comprimento em z
export function drape(mat, x, top, z, W, L, dropL, dropR, o = {}) {
  const r = .06, t = o.t || .02, prof = [], W2 = W / 2, N = 64;
  const total = dropL + W + dropR; for (let i = 0; i <= N; i++) { let s = i / N * total, px, py;
    if (s < dropL) { px = -W2; py = -(dropL - s); } else if (s < dropL + W) { px = s - dropL - W2; py = 0; } else { px = W2; py = -(s - dropL - W); }
    const ex = W2 - Math.abs(px); if (py > -r && ex < r) { const k = s < dropL + W / 2 ? s - dropL : dropL + W - s; const th = THREE.MathUtils.clamp((k + r) / (2 * r), 0, 1) * Math.PI / 2; px = Math.sign(px || 1) * (W2 - r + r * Math.cos(th)); py = -r + r * Math.sin(th); }
    prof.push([px, py]); }
  const nz = o.nz || 40, pos = [], idx = [], sd = rr(0, 40), amp = o.amp || .012, fq = o.freq || 5;
  const P = (i, j, sgn) => { const [a, b] = prof[i], v = j / nz; let zz = (v - .5) * L; const side = Math.min(1, -b / .15);
    const nn = noise(a * fq + sd, b * fq, zz * fq) * amp + noise(a * fq * 2.6, zz * fq * 2.6 + sd, 1) * amp * .45 + (o.fold || 0) * Math.sin(zz * 38 + a * 5 + 3 * noise(a * 3, zz * 3, sd)) * (.4 + .6 * side);
    const ox = Math.abs(b) > r ? Math.sign(a) : 0, oy = Math.abs(b) > r ? 0 : 1; const edge = Math.min(1, Math.min(v, 1 - v) * nz / 3), tt = sgn * t / 2 * Math.sqrt(edge * (2 - edge));
    return [a + ox * (nn + tt + .01), b + oy * (nn + tt + .01) + (b < -.1 ? .02 * noise(zz * 4, sd, 0) : 0), zz + (o.wave || 0) * noise(a * 2, b * 2 + sd, v > .5 ? 9 : 0)]; };
  for (const sg of [1, -1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= nz; j++) pos.push(...P(i, j, sg));
  const S = (N + 1) * (nz + 1), I = (i, j, k) => k * S + i * (nz + 1) + j;
  const quad = (a, b, c, d, f) => f ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c);
  for (let i = 0; i < N; i++) for (let j = 0; j < nz; j++) { quad(I(i, j, 0), I(i, j + 1, 0), I(i + 1, j + 1, 0), I(i + 1, j, 0), true); quad(I(i, j, 1), I(i, j + 1, 1), I(i + 1, j + 1, 1), I(i + 1, j, 1), false); }
  for (let j = 0; j < nz; j++) { quad(I(0, j, 0), I(0, j + 1, 0), I(0, j + 1, 1), I(0, j, 1), false); quad(I(N, j, 0), I(N, j + 1, 0), I(N, j + 1, 1), I(N, j, 1), true); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.translate(x, top, z); emit(g, mat, o);
}
// cortina ondulada ao longo de z
export function curtain(mat, x, y0, y1, z0, z1, o = {}) {
  const nz = Math.round((z1 - z0) * 90), ny = 10, pos = [], idx = [];
  for (let i = 0; i <= ny; i++) for (let j = 0; j <= nz; j++) { const v = i / ny, z = z0 + (z1 - z0) * j / nz; const a = (o.amp || .03) * (.75 + .25 * v); pos.push(x + a * Math.sin(z * (o.k || 62) + .8 * noise(z * 3, v * 1.2, 1)) + .006 * noise(z * 9, v * 3, 4), y1 + (y0 - y1) * v, z); }
  for (let i = 0; i < ny; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j; idx.push(a, a + 1, a + nz + 2, a, a + nz + 2, a + nz + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); emit(g, mat, o);
}
// concha curva (encosto). raio, ângulo de abertura, altura, espessura
export function shell(mat, y, R, ang, h, t, o = {}) {
  const na = 36, nh = 12, pos = [], idx = []; const dz = o.dz || 0, sx = o.sx || 1;
  const P = (i, j, s) => { const a = (i / na - .5) * ang, v = j / nh, ed = 1 - Math.abs(i / na * 2 - 1) ** 3; const top = h * (1 - (o.drop || 0) * (1 - ed)), vv = v * top;
    const e = Math.min(1, Math.min(v, 1 - v) * 5, Math.min(i, na - i) / 2.5), tt = s * t / 2 * Math.sqrt(Math.max(0, e * (2 - e))), rad = R + tt + (o.lean || 0) * v; return [Math.sin(a) * rad * sx, y + vv, Math.cos(a) * rad + dz]; };
  for (const s of [1, -1]) for (let i = 0; i <= na; i++) for (let j = 0; j <= nh; j++) pos.push(...P(i, j, s));
  const S = (na + 1) * (nh + 1), I = (i, j, k) => k * S + i * (nh + 1) + j;
  for (let i = 0; i < na; i++) for (let j = 0; j < nh; j++) { const a = I(i, j, 0), b = I(i + 1, j, 0), c = I(i + 1, j + 1, 0), d = I(i, j + 1, 0); idx.push(a, b, c, a, c, d, a + S, c + S, b + S, a + S, d + S, c + S); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = mergeVertices(g, 1e-5); g.computeVertexNormals(); emit(g, mat, o);
}
// folhas
export function leaf(mat, x, y, z, len, wid, yaw, pitch, curl = .3) {
  const n = 6, pos = [], idx = []; for (let i = 0; i <= n; i++) { const t = i / n, w = wid * Math.sin(Math.PI * Math.pow(t, .75)) * .5; for (const s of [-1, 0, 1]) pos.push(s * w, -curl * t * t * len + Math.abs(s) * w * .25, t * len); }
  for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) { const a = i * 3 + s; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.rotateX(pitch); g.rotateY(yaw); g.translate(x, y, z); emit(g, mat);
}
