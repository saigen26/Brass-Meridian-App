// District scenery for the live map. The ground surface belongs to the renderer (see hexEdges).
//
// Integration contract:
//   makeDistrict(kind, level 0..3, 'far' | 'near') returns a new Mesh with its origin at the district
//   centre on the ground (y = 0). Place it at position (mapX, 0, mapY). +z faces the camera.
//   Each kind, level and detail has one cached geometry, and all meshes share one material, so one
//   district is one draw call. Do not edit them per district. Disposing them is for renderer teardown.
//   The material is lit: add a hemisphere light and a directional light to the scene.
//   Scenery stays within about 0.7 hex units of the centre and below 1 unit high.
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Euler,
  Float32BufferAttribute, IcosahedronGeometry, Matrix4, Mesh, MeshLambertMaterial, OctahedronGeometry,
  Quaternion, SphereGeometry, Vector3 } from './vendor/three.module.min.js';

const points = g => Array.from((g.index ? g.toNonIndexed() : g).attributes.position.array);
const based = g => points(g.translate(0, 0.5, 0));
const TURN = Math.PI * 2;

// Shared unit parts. Solids of revolution and boxes stand on y = 0; rocks and blobs are centred.
const CUBE = based(new BoxGeometry(1, 1, 1));
const CYL8 = based(new CylinderGeometry(0.5, 0.5, 1, 8));
const CYL5 = based(new CylinderGeometry(0.5, 0.5, 1, 5));
const TAPER8 = based(new CylinderGeometry(0.32, 0.5, 1, 8));
const TAPER4 = points(new CylinderGeometry(0.32, 0.5, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0));
const CONE7 = based(new ConeGeometry(0.5, 1, 7));
const CONE4 = based(new ConeGeometry(0.5, 1, 4, 1, true));
const ICO = points(new IcosahedronGeometry(0.5, 0));
const OCT = points(new OctahedronGeometry(0.5, 0));
const DODE = points(new DodecahedronGeometry(0.5, 0));
const DOME = points(new SphereGeometry(0.5, 10, 4, 0, TURN, 0, Math.PI / 2));
const DOME_LOW = points(new SphereGeometry(0.5, 6, 2, 0, TURN, 0, Math.PI / 2));
const GABLE = (() => {
  const a = [-0.5, 0, -0.5], b = [0.5, 0, -0.5], c = [0.5, 0, 0.5], d = [-0.5, 0, 0.5], e = [-0.5, 1, 0], f = [0.5, 1, 0];
  return [d, c, f, d, f, e, b, a, e, b, e, f, c, b, f, a, d, e].flat();
})();

const jit = (a, b) => { const v = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return v - Math.floor(v); };
const UP = new Vector3(0, 1, 0);
const COLORS = new Map();
const tone = hex => COLORS.get(hex) ?? COLORS.set(hex, new Color(hex)).get(hex);

function builder(near) {
  const pos = [], col = [], m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3(), v = new Vector3();
  const vertex = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
  const emit = (src, color) => {
    const c = tone(color);
    for (let i = 0; i < src.length; i += 3) { v.set(src[i], src[i + 1], src[i + 2]).applyMatrix4(m); vertex(v.x, v.y, v.z, c); }
  };
  return {
    near,
    add(src, color, x, y, z, sx, sy, sz, ry = 0) {
      m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), s.set(sx, sy, sz));
      emit(src, color);
    },
    // A part stretched from point a to point b.
    strut(color, a, b, w, src = CUBE) {
      s.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const length = s.length();
      q.setFromUnitVectors(UP, s.normalize());
      m.compose(p.set(...a), q, s.set(w, length, w));
      emit(src, color);
    },
    tri(color, ...corners) { const c = tone(color); for (const [x, y, z] of corners) vertex(x, y, z, c); },
    build() {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return g;
    },
  };
}

// ---- reusable pieces ----
function house(b, x, z, { w = 0.18, d = 0.13, h = 0.1, ry = 0, wall = '#e8dcc0', roof = '#a84b32', beam = '#4a2f1e' } = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx, y, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
  b.add(CUBE, wall, x, 0, z, w, h, d, ry);
  b.add(GABLE, roof, x, h, z, w * 1.12, h * 0.75, d * 1.18, ry);
  if (!b.near) return;
  const f = d / 2 + 0.004;
  b.add(CUBE, beam, ...at(0, 0, f), 0.033, h * 0.6, 0.008, ry);
  for (const side of [-1, 1]) {
    b.add(CUBE, '#31424f', ...at(side * w * 0.28, h * 0.62, f), 0.028, h * 0.24, 0.008, ry);
    for (const end of [-1, 1]) b.add(CUBE, beam, ...at(side * w / 2, 0, end * d / 2), 0.014, h, 0.014, ry);
    b.strut(beam, at(side * w * 0.48, 0, f), at(side * w * 0.14, h * 0.55, f), 0.01);
  }
  b.add(CUBE, beam, ...at(0, h * 0.55, f), w, 0.012, 0.008, ry);
  b.add(CUBE, '#7d5548', ...at(w * 0.3, h, -d * 0.15), 0.028, h * 0.85, 0.028, ry);
}

function tree(b, x, z, h, leaf) {
  if (!b.near) { b.add(CONE4, leaf, x, 0, z, h * 0.55, h, h * 0.55); return; }
  b.add(CYL5, '#5b3c25', x, 0, z, h * 0.11, h * 0.3, h * 0.11);
  for (let k = 0; k < 3; k++) b.add(CONE7, leaf, x, h * (0.18 + k * 0.22), z, h * (0.56 - k * 0.11), h * (0.46 - k * 0.04), h * (0.56 - k * 0.11), k);
}

function bush(b, x, z, size, leaf = '#4f7a35') {
  b.add(b.near ? ICO : OCT, leaf, x, size * 0.35, z, size, size * 0.8, size);
  if (b.near) b.add(ICO, '#628f40', x + size * 0.35, size * 0.25, z + size * 0.2, size * 0.65, size * 0.55, size * 0.65);
}

function rock(b, x, z, size, color, seed) {
  b.add(b.near ? DODE : OCT, color, x, size * 0.28, z, size, size * 0.7, size * 0.85, seed);
}

function peak(b, x, z, r, h, rockA, rockB, cap, seed, cut = 0.64, waist = 0.36) {
  const n = b.near ? 7 : 5;
  const rings = b.near ? [[0, 1], [cut * 0.5, (1 + waist) / 2], [cut, waist]] : [[0, 1], [cut, waist]];
  const loop = rings.map(([y, rr], level) => Array.from({ length: n }, (_, k) => {
    const a = TURN * (k + jit(seed, 9)) / n, s = r * rr * (0.9 + 0.2 * jit(seed + level, k));
    const rise = level ? (jit(seed + level * 3, k + 5) - 0.5) * h * 0.1 : 0;
    return [x + Math.cos(a) * s, y * h + rise, z + Math.sin(a) * s];
  }));
  const top = [x + (jit(seed, 1) - 0.5) * r * 0.15, h, z];
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n, face = k % 2 ? rockA : rockB;
    for (let level = 0; level < loop.length - 1; level++) {
      const low = loop[level], high = loop[level + 1];
      b.tri(face, low[k], high[k], high[j]);
      b.tri(face, low[k], high[j], low[j]);
    }
    const last = loop[loop.length - 1];
    b.tri(cap, last[k], top, last[j]);
  }
}

function chimney(b, x, z, h, w = 0.07) {
  b.add(b.near ? TAPER8 : TAPER4, '#9a4e3a', x, 0, z, w, h, w);
  if (!b.near) return;
  b.add(CYL8, '#3a302b', x, h, z, w * 0.82, 0.025, w * 0.82);
  b.add(CYL8, '#cdbb9c', x, h * 0.82, z, w * 0.82, 0.018, w * 0.82);
}

function cart(b, x, z, load) {
  b.add(CUBE, '#6b4a2f', x, 0.025, z, 0.1, 0.045, 0.07);
  rock(b, x, z, 0.075, load, x * 7);
  b.add(b.near ? DODE : OCT, load, x, 0.08, z, 0.08, 0.045, 0.06);
  if (!b.near) return;
  for (const dx of [-0.03, 0.03]) for (const dz of [-0.044, 0.032]) b.strut('#2b2725', [x + dx, 0.022, z + dz], [x + dx, 0.022, z + dz + 0.012], 0.04, CYL8);
}

function track(b, x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, length = Math.hypot(dx, dz), ox = -dz / length * 0.025, oz = dx / length * 0.025;
  if (!b.near) { b.strut('#4a3b30', [x0, 0.01, z0], [x1, 0.01, z1], 0.02); return; }
  for (const side of [-1, 1]) b.strut('#39332f', [x0 + ox * side, 0.018, z0 + oz * side], [x1 + ox * side, 0.018, z1 + oz * side], 0.01);
  for (let k = 0, n = Math.ceil(length / 0.055); k <= n; k++) {
    const x = x0 + dx * k / n, z = z0 + dz * k / n;
    b.strut('#7a5a3d', [x - ox * 1.6, 0.008, z - oz * 1.6], [x + ox * 1.6, 0.008, z + oz * 1.6], 0.014);
  }
}

function fence(b, path) {
  const wood = '#8b6a45';
  for (let k = 1; k < path.length; k++) {
    const [ax, az] = path[k - 1], [cx, cz] = path[k];
    for (const y of b.near ? [0.035, 0.07] : [0.055]) b.strut(wood, [ax, y, az], [cx, y, cz], b.near ? 0.011 : 0.018);
    if (b.near) for (let n = 0; n <= 4; n++) b.add(CUBE, wood, ax + (cx - ax) * n / 4, 0, az + (cz - az) * n / 4, 0.018, 0.09, 0.018);
  }
}

function logPile(b, x, z, length = 0.2) {
  if (!b.near) { b.add(GABLE, '#8a5a33', x, 0, z, length, 0.12, 0.15); return; }
  [3, 2, 1].forEach((count, row) => {
    for (let k = 0; k < count; k++) {
      const lz = z + (k - (count - 1) / 2) * 0.048, y = 0.025 + row * 0.041;
      b.strut(row % 2 ? '#9c6a3d' : '#85552f', [x - length / 2, y, lz], [x + length / 2, y, lz], 0.048, CYL8);
      for (const end of [-1, 1]) b.strut('#d6ab73', [x + end * length / 2, y, lz], [x + end * (length / 2 + 0.004), y, lz], 0.036, CYL8);
    }
  });
}

function lumber(b, x, z) {
  if (!b.near) { b.add(CUBE, '#d3a86a', x, 0, z, 0.15, 0.07, 0.09); return; }
  for (let row = 0; row < 4; row++) for (let k = 0; k < 3; k++) b.add(CUBE, (row + k) % 2 ? '#dcb377' : '#c89a5c', x, row * 0.019, z + (k - 1) * 0.031, 0.15, 0.015, 0.027);
}

// ---- districts ----
function grain(b, level) {
  const slots = [[-0.24, 0.24, 0.36, 0.26], [0.22, -0.34, 0.33, 0.24], [0.2, 0.27, 0.38, 0.23], [-0.36, -0.06, 0.28, 0.26], [-0.2, -0.36, 0.32, 0.23], [0.37, -0.02, 0.26, 0.25]];
  const crops = ['#d9b441', '#c4952e', '#e5c75c', '#a7a63e', '#d3a83a', '#b9ad45'];
  slots.slice(0, [2, 3, 4, 6][level]).forEach(([x, z, w, d], n) => {
    b.add(CUBE, crops[n], x, 0, z, w, 0.022, d);
    if (!b.near) return;
    for (let k = 0; k < 6; k++) b.add(GABLE, k % 2 ? '#f0d676' : '#b78a2b', x, 0.022, z + (k - 2.5) * d / 6.4, w * 0.92, 0.032 + level * 0.004, d / 11);
  });
  if (level === 0) {
    for (const [x, z, s] of [[0.1, -0.04, 1], [-0.05, -0.1, 0.75]].slice(0, b.near ? 2 : 1)) {
      b.add(b.near ? CYL8 : CYL5, '#caa23c', x, 0, z, 0.11 * s, 0.07 * s, 0.11 * s);
      b.add(b.near ? CONE7 : CONE4, '#e2bd55', x, 0.07 * s, z, 0.13 * s, 0.1 * s, 0.13 * s);
    }
    return;
  }
  house(b, 0.13, -0.08, { ry: -0.2 });
  if (level >= 2) house(b, -0.09, 0.04, { w: 0.21, d: 0.15, h: 0.12, ry: 0.15, wall: '#a9432f', roof: '#5f4636', beam: '#f0e2c6' });
  if (level < 3) return;
  b.add(b.near ? CYL8 : CYL5, '#c9c3b4', -0.18, 0, -0.16, 0.11, 0.29, 0.11);
  b.add(b.near ? DOME : DOME_LOW, '#8d3f2c', -0.18, 0.29, -0.16, 0.12, 0.12, 0.12);
  // Windmill
  b.add(b.near ? TAPER8 : TAPER4, '#efe4cb', 0.01, 0, -0.23, 0.17, 0.35, 0.17);
  b.add(b.near ? CONE7 : CONE4, '#6c4a35', 0.01, 0.35, -0.23, 0.14, 0.1, 0.14);
  const hub = [0.01, 0.37, -0.15];
  for (let k = 0; k < 4; k++) {
    const a = TURN * k / 4 + 0.45, c = Math.cos(a), s = Math.sin(a);
    const end = [hub[0] + c * 0.21, hub[1] + s * 0.21, hub[2]];
    b.strut('#5a3f2c', hub, end, 0.016);
    b.strut('#f7f1e1', [hub[0] + c * 0.06 - s * 0.022, hub[1] + s * 0.06 + c * 0.022, hub[2]], [end[0] - s * 0.022, end[1] + c * 0.022, end[2]], b.near ? 0.03 : 0.04);
  }
  if (b.near) {
    b.add(ICO, '#3a2c22', ...hub, 0.04, 0.04, 0.04);
    b.add(CUBE, '#5a3f2c', 0.01, 0, -0.147, 0.04, 0.08, 0.012);
  }
}

function timber(b, level) {
  const spots = [[-0.1, -0.52], [0.2, -0.5], [-0.36, -0.4], [0.4, -0.34], [-0.52, -0.16], [0.54, -0.1], [-0.2, -0.3], [0.1, -0.3], [-0.53, 0.1], [0.52, 0.16],
    [-0.42, 0.34], [0.38, 0.38], [-0.18, -0.12], [0.2, -0.08], [-0.14, 0.5], [0.12, 0.52], [-0.02, 0.2], [-0.3, 0.1], [0.3, 0.1], [0, -0.1]];
  const leaves = ['#2f5d34', '#3f6e38', '#27513a'];
  spots.slice(0, [20, 16, 12, 11][level]).forEach(([x, z], n) => tree(b, x, z, 0.27 + jit(n, 2) * 0.11, leaves[n % 3]));
  const hut = { wall: '#9a693d', roof: '#5a3b26' };
  if (level === 1) {
    house(b, -0.02, 0.17, { ...hut, w: 0.2, d: 0.15 });
    logPile(b, 0.23, 0.29);
  }
  if (level === 2) {
    house(b, 0, 0.13, { ...hut, w: 0.3, d: 0.19, h: 0.12 });
    logPile(b, 0.24, 0.32);
    logPile(b, -0.24, 0.31);
    lumber(b, 0, 0.35);
  }
  if (level === 3) {
    house(b, 0, 0.09, { w: 0.36, d: 0.22, h: 0.16, wall: '#d8bd8e', roof: '#7b3f2a' });
    house(b, -0.24, 0.17, { ...hut, w: 0.13, d: 0.17, h: 0.1 });
    chimney(b, -0.22, -0.01, 0.46);
    // Water wheel
    b.strut('#6b4527', [0.21, 0.09, 0.12], [0.25, 0.09, 0.12], 0.18, b.near ? CYL8 : CYL5);
    if (b.near) for (let k = 0; k < 8; k++) {
      const a = TURN * k / 8;
      b.strut('#c29360', [0.255, 0.09, 0.12], [0.255, 0.09 + Math.sin(a) * 0.1, 0.12 + Math.cos(a) * 0.1], 0.014);
    }
    logPile(b, 0.27, 0.33, 0.22);
    logPile(b, -0.27, 0.34);
    lumber(b, -0.06, 0.32);
    lumber(b, 0.1, 0.43);
  }
  if (b.near && level) for (const [x, z] of [[0.34, -0.02], [-0.36, 0.2], [0.06, 0.45], [0.28, 0.18]].slice(0, level + 1)) {
    b.add(CYL8, '#7a5130', x, 0, z, 0.05, 0.035, 0.05);
    b.add(CYL8, '#d6ab73', x, 0.035, z, 0.042, 0.005, 0.042);
  }
}
function sheep(b, x, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx, y, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
  b.add(b.near ? ICO : OCT, '#f4efe2', x, 0.068, z, 0.125, 0.085, 0.09, ry);
  b.add(b.near ? ICO : CUBE, '#3c332d', ...at(0.066, b.near ? 0.086 : 0.065, 0), 0.046, 0.042, 0.04, ry);
  if (!b.near) return;
  b.add(ICO, '#fffaf0', ...at(-0.025, 0.088, 0), 0.075, 0.062, 0.075, ry);
  for (const lx of [-0.032, 0.032]) for (const lz of [-0.022, 0.022]) b.add(CUBE, '#3c332d', ...at(lx, 0, lz), 0.012, 0.045, 0.012, ry);
  for (const lz of [-0.022, 0.022]) b.add(CUBE, '#3c332d', ...at(0.06, 0.095, lz), 0.012, 0.01, 0.022, ry);
}

function wool(b, level) {
  const flock = [[-0.2, 0.24], [0.14, 0.32], [0.3, 0.06], [-0.38, 0.04], [-0.03, 0.43], [0.34, 0.27], [-0.34, 0.29], [0.02, 0.12], [0.47, -0.08], [-0.5, -0.14], [-0.16, 0.03]];
  flock.slice(0, [3, 6, 8, 11][level]).forEach(([x, z], n) => sheep(b, x, z, jit(n, 4) * TURN));
  for (const [x, z, s] of [[-0.46, -0.3, 0.12], [0.42, -0.34, 0.13], [0.04, -0.54, 0.1]]) bush(b, x, z, s);
  if (level === 0) {
    bush(b, 0.02, -0.1, 0.11);
    rock(b, -0.22, -0.2, 0.13, '#b4b0a0', 1);
  }
  if (b.near) for (let n = 0; n < 9; n++) b.add(CONE4, '#6f9540', (jit(n, 7) - 0.5) * 0.8, 0, (jit(n, 8) - 0.5) * 0.8, 0.035, 0.04, 0.035, n);
  if (level >= 1) fence(b, [[-0.53, 0.19], [-0.31, 0.47], [0.04, 0.57], [0.35, 0.45], [0.53, 0.18]]);
  if (level === 1) fence(b, [[-0.26, -0.14], [-0.04, -0.24], [0.2, -0.14]]);
  if (level >= 2) {
    house(b, -0.22, -0.23, { wall: '#c8c0ad', roof: '#566270', h: 0.11, ry: 0.25 });
    fence(b, [[-0.5, 0.05], [-0.28, -0.07], [-0.08, -0.08]]);
  }
  if (level === 3) {
    house(b, 0.15, -0.28, { w: 0.34, d: 0.17, h: 0.14, ry: -0.12, wall: '#e2d3ae', roof: '#8d3f2c' });
    for (const [x, y, z] of [[0.27, 0, -0.12], [0.36, 0, -0.14], [0.315, 0.07, -0.13]]) {
      b.add(CUBE, '#f1ead8', x, y, z, 0.08, 0.07, 0.07);
      if (b.near) b.add(CUBE, '#6b4a2f', x, y - 0.001, z, 0.014, 0.073, 0.073);
    }
  }
}

function headframe(b, x, z, h) {
  const wood = '#5a3d28', s = h * 0.27;
  for (const side of [-1, 1]) {
    b.strut(wood, [x + side * s, 0, z + 0.05], [x + side * 0.035, h, z], 0.025);
    b.strut(wood, [x + side * s * 0.6, 0, z - s], [x + side * 0.035, h, z], 0.022);
  }
  b.strut('#2e2a28', [x, h, z - 0.018], [x, h, z + 0.018], h * 0.34, b.near ? CYL8 : CYL5);
  if (!b.near) return;
  for (const f of [0.3, 0.62]) {
    const half = s + (0.035 - s) * f;
    b.strut(wood, [x - half, h * f, z + 0.05 * (1 - f)], [x + half, h * f, z + 0.05 * (1 - f)], 0.018);
  }
  for (let k = 0; k < 4; k++) {
    const a = TURN * k / 8, dx = Math.cos(a) * h * 0.16, dy = Math.sin(a) * h * 0.16;
    b.strut('#c9b896', [x - dx, h - dy, z + 0.022], [x + dx, h + dy, z + 0.022], 0.01);
  }
  b.strut('#1f1c1a', [x + h * 0.16, h, z], [x + h * 0.16, 0.04, z], 0.008);
  b.add(CUBE, '#3b302a', x, 0, z, s * 1.3, 0.035, 0.11);
}

function coal(b, level) {
  peak(b, -0.2, -0.2, 0.33, 0.36, '#6c7150', '#5c6146', '#4a4b3c', 3, 0.68, 0.66);
  peak(b, 0.23, -0.26, 0.29, 0.29, '#73754f', '#626645', '#45463a', 5, 0.68, 0.66);
  if (level < 2) peak(b, 0.3, 0.15, 0.21, 0.18, '#6c7150', '#5c6146', '#4a4b3c', 7, 0.68, 0.66);
  if (level === 0) peak(b, -0.32, 0.2, 0.2, 0.16, '#73754f', '#626645', '#45463a', 8, 0.68, 0.66);
  [[-0.04, -0.06], [0.1, 0.04], [-0.14, 0.02], [0.02, 0.26], [-0.44, -0.04]].slice(0, level ? 2 : 5)
    .forEach(([x, z], n) => rock(b, x, z, 0.1 + (n % 2) * 0.03, '#252321', n));
  if (level === 0) return;
  const heap = (x, z, s) => {
    b.add(b.near ? CONE7 : CONE4, '#201e1d', x, 0, z, s, s * 0.6, s);
    if (b.near) for (let k = 0; k < 5; k++) rock(b, x + (jit(k, x * 9) - 0.5) * s, z + s * 0.35 + jit(k, 3) * 0.03, 0.04, '#2d2a28', k);
  };
  headframe(b, 0.04, 0.13, 0.42);
  heap(-0.25, 0.24, 0.2);
  if (level >= 2) {
    house(b, 0.28, 0.17, { w: 0.2, d: 0.14, h: 0.12, wall: '#a2583f', roof: '#3f4248' });
    chimney(b, 0.41, 0.01, 0.52, 0.08);
    heap(-0.42, 0.14, 0.17);
    cart(b, -0.04, 0.4, '#1d1b1a');
    track(b, -0.18, 0.4, 0.2, 0.4);
  }
  if (level === 3) {
    headframe(b, -0.22, 0.03, 0.36);
    heap(0.3, 0.36, 0.16);
    cart(b, -0.17, 0.4, '#1d1b1a');
    cart(b, 0.09, 0.4, '#1d1b1a');
    track(b, -0.34, 0.4, -0.18, 0.4);
    chimney(b, 0.45, -0.12, 0.4, 0.065);
  }
}

function ore(b, level) {
  peak(b, -0.06, -0.22, 0.35, 0.86, '#8e8577', '#756d63', '#f6f7f4', 11);
  peak(b, 0.27, -0.1, 0.26, 0.6, '#99897a', '#807265', '#eef1ee', 13);
  peak(b, -0.34, 0.05, 0.23, 0.46, '#8e8577', '#756d63', '#e7ebe8', 17, 0.7, 0.3);
  if (level === 0) {
    peak(b, 0.2, 0.25, 0.2, 0.3, '#9a7d68', '#82695a', '#a95f3b', 19);
    peak(b, -0.14, 0.3, 0.15, 0.2, '#99897a', '#807265', '#b3a697', 23);
  }
  [[0.45, 0.14], [-0.3, 0.34], [0.08, 0.44], [0.38, 0.32], [-0.48, 0.2]].slice(0, level ? 2 : 5)
    .forEach(([x, z], n) => rock(b, x, z, 0.09, '#a3582f', n * 2));
  if (level === 0) return;
  // Mine entrance
  b.add(CUBE, '#211c19', 0.02, 0, 0.13, 0.13, 0.13, 0.06);
  for (const side of [-1, 1]) b.add(CUBE, '#8a5a33', 0.02 + side * 0.075, 0, 0.17, 0.03, 0.15, 0.03);
  b.add(CUBE, '#8a5a33', 0.02, 0.14, 0.17, 0.2, 0.035, 0.04);
  if (b.near) b.add(GABLE, '#5a3b26', 0.02, 0.175, 0.15, 0.22, 0.055, 0.1);
  track(b, 0.02, 0.18, 0.02, 0.54);
  cart(b, 0.02, 0.33, '#a3582f');
  if (level >= 2) {
    house(b, 0.3, 0.22, { w: 0.19, d: 0.14, h: 0.11, wall: '#b79a72', roof: '#8d3f2c', ry: -0.25 });
    b.add(b.near ? CONE7 : CONE4, '#8f4d2c', 0.2, 0, 0.4, 0.17, 0.1, 0.17);
    cart(b, 0.02, 0.46, '#a3582f');
  }
  if (level === 3) {
    // Crusher tower on legs, with a chute down to the track
    for (const dx of [-0.07, 0.07]) for (const dz of [-0.05, 0.05]) b.strut('#5a3d28', [-0.23 + dx, 0, 0.29 + dz], [-0.23 + dx * 0.8, 0.2, 0.29 + dz * 0.8], 0.022);
    house(b, -0.23, 0.29, { w: 0.02, d: 0.02, h: 0.001, wall: '#5a3d28', roof: '#5a3d28' });
    b.add(CUBE, '#9b7652', -0.23, 0.18, 0.29, 0.16, 0.17, 0.13);
    b.add(GABLE, '#46505c', -0.23, 0.35, 0.29, 0.19, 0.09, 0.16);
    b.strut('#4d4641', [-0.17, 0.22, 0.31], [-0.02, 0.07, 0.34], 0.035);
    if (b.near) {
      for (const dx of [-0.04, 0.04]) b.add(CUBE, '#31424f', -0.23 + dx, 0.25, 0.357, 0.03, 0.04, 0.008);
      for (const dz of [0.245, 0.335]) b.strut('#5a3d28', [-0.3, 0.02, dz], [-0.174, 0.18, dz], 0.012);
    }
    house(b, 0.35, 0.05, { w: 0.13, d: 0.11, h: 0.09, wall: '#b79a72', roof: '#46505c', ry: 0.4 });
    chimney(b, 0.45, -0.03, 0.34, 0.06);
  }
}

function derrick(b, x, z, h) {
  const steel = '#3f3833', base = h * 0.2, top = h * 0.055;
  const leg = (sx, sz, f) => { const s = base + (top - base) * f; return [x + sx * s, h * f, z + sz * s]; };
  const sidesOf = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of sidesOf) b.strut(steel, leg(sx, sz, 0), leg(sx, sz, 1), b.near ? 0.018 : 0.026);
  b.add(CUBE, '#a8432f', x, h, z, top * 2.8, 0.04, top * 2.8);
  if (!b.near) return;
  sidesOf.forEach((a, k) => {
    const c = sidesOf[(k + 1) % 4];
    for (let n = 0; n < 3; n++) {
      b.strut(steel, leg(...a, n / 3), leg(...c, (n + 1) / 3), 0.009);
      b.strut(steel, leg(...c, n / 3), leg(...a, (n + 1) / 3), 0.009);
      b.strut(steel, leg(...a, (n + 1) / 3), leg(...c, (n + 1) / 3), 0.011);
    }
  });
  b.add(CUBE, '#8a6a48', x, 0, z, base * 2.3, 0.03, base * 2.3);
  b.strut('#1f1c1a', [x, h, z], [x, 0.03, z], 0.008);
}

function pumpjack(b, x, z) {
  const iron = '#2f2c2b';
  b.add(CUBE, '#77624a', x, 0, z, 0.22, 0.025, 0.09);
  for (const side of b.near ? [-1, 1] : [0]) {
    b.strut(iron, [x - 0.04, 0.02, z + side * 0.025], [x, 0.16, z], 0.02);
    b.strut(iron, [x + 0.04, 0.02, z + side * 0.025], [x, 0.16, z], 0.02);
  }
  b.strut('#b4472f', [x - 0.11, 0.135, z], [x + 0.11, 0.19, z], 0.03);
  b.add(CUBE, '#b4472f', x + 0.12, 0.14, z, 0.035, 0.075, 0.045);
  if (!b.near) return;
  b.strut(iron, [x - 0.085, 0.07, z - 0.035], [x - 0.085, 0.07, z + 0.035], 0.085, CYL8);
  b.strut(iron, [x - 0.085, 0.07, z + 0.04], [x - 0.11, 0.135, z + 0.02], 0.012);
  b.strut('#d8d0c0', [x + 0.125, 0.14, z], [x + 0.125, 0.02, z], 0.008);
}

function tank(b, x, z, w, h) {
  b.add(b.near ? CYL8 : CYL5, '#d8d3c6', x, 0, z, w, h, w);
  b.add(b.near ? DOME : DOME_LOW, '#b9b3a6', x, h, z, w, w * 0.35, w);
  if (!b.near) return;
  for (const f of [0.3, 0.72]) b.add(CYL8, '#8d867a', x, h * f, z, w * 1.04, 0.012, w * 1.04);
  for (const dx of [-0.018, 0.018]) b.strut('#4a4440', [x + dx, 0, z + w * 0.52], [x + dx, h, z + w * 0.52], 0.008);
  for (let k = 1; k < 6; k++) b.strut('#4a4440', [x - 0.018, h * k / 6, z + w * 0.52], [x + 0.018, h * k / 6, z + w * 0.52], 0.006);
}

function cactus(b, x, z, h) {
  const green = '#5e7d46';
  b.add(b.near ? CYL8 : CUBE, green, x, 0, z, 0.032, h, 0.032);
  if (!b.near) return;
  b.add(DOME, green, x, h, z, 0.032, 0.032, 0.032);
  for (const [side, y] of [[-1, 0.4], [1, 0.55]]) {
    b.strut(green, [x, h * y, z], [x + side * 0.045, h * y, z], 0.022, CYL5);
    b.strut(green, [x + side * 0.045, h * y, z], [x + side * 0.045, h * (y + 0.3), z], 0.022, CYL5);
  }
}

function oil(b, level) {
  for (const [x, z, w] of [[0.27, 0.22, 0.23], [-0.3, 0.22, 0.17], [0.0, 0.08, 0.13]].slice(0, level ? 2 : 3)) {
    b.add(b.near ? CYL8 : CYL5, '#221d1c', x, 0, z, w, 0.012, w * 0.7);
  }
  b.add(b.near ? TAPER8 : TAPER4, '#bd8354', -0.34, 0, -0.24, 0.3, 0.17, 0.24);
  if (b.near) {
    b.add(CYL8, '#d79f68', -0.34, 0.17, -0.24, 0.19, 0.025, 0.15);
    b.add(TAPER8, '#a86f48', -0.19, 0, -0.29, 0.14, 0.09, 0.14);
  }
  cactus(b, 0.48, 0.04, 0.17);
  cactus(b, -0.48, 0.08, 0.13);
  rock(b, 0.12, 0.45, 0.1, '#b98a60', 2);
  rock(b, -0.18, 0.44, 0.075, '#a97c58', 5);
  if (level === 0) {
    cactus(b, 0.2, -0.24, 0.2);
    rock(b, 0.36, -0.28, 0.17, '#bd8354', 4);
    return;
  }
  derrick(b, 0.02, -0.06, 0.66);
  if (level >= 2) {
    pumpjack(b, 0.27, 0.22);
    tank(b, -0.3, 0.17, 0.17, 0.14);
    b.strut('#55504b', [0.02, 0.025, -0.06], [-0.3, 0.025, 0.17], 0.022);
  }
  if (level === 3) {
    derrick(b, 0.31, -0.24, 0.54);
    derrick(b, -0.09, -0.41, 0.5);
    tank(b, -0.03, 0.31, 0.15, 0.12);
    house(b, -0.37, -0.02, { w: 0.14, d: 0.11, h: 0.08, wall: '#c9a97c', roof: '#6d5142' });
    b.strut('#55504b', [0.31, 0.025, -0.24], [0.02, 0.025, -0.06], 0.022);
    b.strut('#55504b', [-0.03, 0.025, 0.31], [0.19, 0.025, 0.22], 0.022);
  }
}

function city(b, level) {
  const lots = [[-0.22, 0.23], [0.19, 0.26], [0.36, 0.03], [-0.38, 0.02], [-0.04, 0.42], [0.37, -0.24], [-0.35, -0.27], [0.03, 0.14], [-0.12, -0.47], [0.17, -0.46], [-0.45, 0.24], [0.44, 0.23]];
  const walls = ['#e8dcc0', '#d9c3a0', '#c9a27e', '#efe6d2'], roofs = ['#a84b32', '#8d3f2c', '#5f6472', '#b5623a'];
  lots.slice(0, [4, 7, 10, 12][level]).forEach(([x, z], n) => house(b, x, z, {
    w: 0.16 + jit(n, 1) * 0.025, d: 0.125, h: 0.085 + level * 0.014 + jit(n, 2) * 0.025,
    ry: (jit(n, 3) - 0.5) * 0.7, wall: walls[n % 4], roof: roofs[(n + 1) % 4],
  }));
  if (level === 0) {
    // Village well
    b.add(b.near ? CYL8 : CYL5, '#a49c8b', 0.03, 0, -0.08, 0.11, 0.055, 0.11);
    for (const dx of [-0.045, 0.045]) b.add(CUBE, '#5a3d28', 0.03 + dx, 0, -0.08, 0.016, 0.15, 0.016);
    b.add(GABLE, '#8d3f2c', 0.03, 0.15, -0.08, 0.14, 0.06, 0.1);
    return;
  }
  // Church with a spire
  house(b, 0.16, -0.12, { w: 0.18, d: 0.12, h: 0.13, wall: '#d8d0bd', roof: '#4f5968', beam: '#8d8474' });
  b.add(CUBE, '#d8d0bd', 0.04, 0, -0.12, 0.09, 0.28, 0.09);
  b.add(b.near ? CONE7 : CONE4, '#4f5968', 0.04, 0.28, -0.12, 0.13, 0.22, 0.13, Math.PI / 4);
  if (b.near) {
    b.add(CUBE, '#d9b441', 0.04, 0.49, -0.12, 0.009, 0.06, 0.009);
    b.add(CUBE, '#d9b441', 0.04, 0.52, -0.12, 0.035, 0.009, 0.009);
    b.add(CUBE, '#31424f', 0.04, 0.19, -0.072, 0.03, 0.05, 0.008);
  }
  if (level >= 2) {
    house(b, -0.2, -0.13, { w: 0.22, d: 0.15, h: 0.19, wall: '#e6d5ae', roof: '#8d3f2c' });
    chimney(b, 0.5, -0.11, 0.42, 0.065);
  }
  if (level === 3) {
    // Clock tower over the town hall
    b.add(CUBE, '#e6d5ae', -0.2, 0.19, -0.13, 0.085, 0.27, 0.085);
    b.add(b.near ? CONE7 : CONE4, '#35766c', -0.2, 0.46, -0.13, 0.13, 0.15, 0.13, Math.PI / 4);
    if (b.near) {
      b.strut('#fffaf0', [-0.2, 0.4, -0.09], [-0.2, 0.4, -0.082], 0.055, CYL8);
      b.add(CUBE, '#2b2623', -0.2, 0.398, -0.08, 0.006, 0.023, 0.004);
    }
    // Domed great hall
    b.add(CUBE, '#ede3ca', 0.0, 0, -0.3, 0.25, 0.14, 0.15);
    b.add(b.near ? CYL8 : CYL5, '#ede3ca', 0.0, 0.14, -0.3, 0.14, 0.1, 0.14);
    b.add(b.near ? DOME : DOME_LOW, '#d9a93a', 0.0, 0.24, -0.3, 0.16, 0.17, 0.16);
    if (b.near) {
      b.add(CUBE, '#d9a93a', 0.0, 0.32, -0.3, 0.012, 0.08, 0.012);
      for (let k = -2; k <= 2; k++) b.add(CYL8, '#fffaf0', k * 0.047, 0, -0.215, 0.018, 0.12, 0.018);
      b.add(CUBE, '#fffaf0', 0.0, 0.12, -0.215, 0.23, 0.022, 0.035);
    }
    chimney(b, -0.5, -0.12, 0.38, 0.06);
  }
  if (b.near) for (const [x, z] of [[-0.09, 0.08], [0.21, 0.1], [-0.3, 0.13], [0.3, 0.38]].slice(0, level + 1)) bush(b, x, z, 0.065);
}

const BUILD = { grain, timber, wool, coal, ore, oil, city };
const MATERIAL = new MeshLambertMaterial({ vertexColors: true });
const CACHE = new Map();

export function makeDistrict(kind, level, detail) {
  if (!Object.hasOwn(BUILD, kind)) throw new Error('Unknown district kind: ' + kind);
  const lvl = Math.min(3, Math.max(0, Math.floor(level) || 0)), lod = detail === 'near' ? 'near' : 'far';
  const key = kind + ':' + lvl + ':' + lod;
  let geometry = CACHE.get(key);
  if (!geometry) {
    const b = builder(lod === 'near');
    BUILD[kind](b, lvl);
    geometry = b.build();
    CACHE.set(key, geometry);
  }
  const mesh = new Mesh(geometry, MATERIAL);
  mesh.name = key;
  mesh.userData = { kind, level: lvl, detail: lod };
  return mesh;
}
