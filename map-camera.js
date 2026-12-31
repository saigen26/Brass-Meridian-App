// Camera for the live Three.js map.
// Map coordinates are draw.js "hex units": map (x, y) is Three.js (x, 0, y). +y is south (screen down).
//
// Integration contract:
//   const cam = makeCamera({ width, height, zoom, center, cover, sel, lift });
//   - width, height, cover, lift and all screen points are CSS pixels from the canvas top-left.
//   - Render with cam.camera and size the renderer to the same width and height.
//   - Store cam.center and cam.zoom after each rebuild. The centre is clamped to the map.
//   - lift is the sheet clearance. Omit it when the sheet opens or closes, or the selection changes.
//     Otherwise pass cam.lift back, so pans and idle frames do not jump. cam.zoomAt renews it for a new zoom.
//   - tilt is measured from straight down: 15 degrees at 1x to 65 degrees at 4x.
//   - cam.zoomAt(zoom, px, py, toX, toY) returns a new camera with the ground under (px, py)
//     moved to (toX, toY), unless the map boundary stops it. Use the same zoom to pan.
//   - cam.project(x, y, up) -> [px, py]; cam.ground(px, py) -> [x, y] or null.
//   - cam.pick(px, py) -> tile index or -1, using the same wandering outlines as the ground.
//   - cam.visible(tiles) -> IDs whose bounds, including tall scenery, meet the view above the sheet.
//   - cam.detail(i) -> 'near' or 'far' for makeDistrict.
//   - hexEdges(i)[k] is the border shared with sides(i)[k] from map.js. Build the ground from these.
import { Box3, Frustum, Matrix4, PerspectiveCamera, Vector3 } from './vendor/three.module.min.js';
import { W, H } from './data.js';

const S3 = Math.sqrt(3), N = W * H;
const noise = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const mid = i => { const c = i % W, r = (i - c) / W; return [S3 * (c + 0.5 + (r % 2) / 2), 1.5 * r + 1]; };
const MID = Array.from({ length: N }, (_, i) => mid(i));

// The same shared-edge math as draw.js, so both renderers agree on every border.
function corner(i, k) {
  const a = Math.PI / 3 * k - Math.PI / 6, x = MID[i][0] + Math.cos(a), y = MID[i][1] + Math.sin(a), p = Math.round(x * 20), q = Math.round(y * 20);
  return [x + (noise(p, q) - 0.5) * 0.3, y + (noise(q, p + 9) - 0.5) * 0.3];
}
function edge(i, k) {
  const a = corner(i, k), b = corner(i, k + 1), flip = Math.abs(a[0] - b[0]) > 0.02 ? a[0] > b[0] : a[1] > b[1], [p, q] = flip ? [b, a] : [a, b];
  const s = Math.round((a[0] + b[0]) * 10), t = Math.round((a[1] + b[1]) * 10), dx = q[0] - p[0], dy = q[1] - p[1];
  const line = [p, ...[0.2, 0.4, 0.6, 0.8].map((f, n) => { const o = (noise(s + n * 7, t) - 0.5) * 0.17; return [p[0] + dx * f - dy * o, p[1] + dy * f + dx * o]; }), q];
  return flip ? line.reverse() : line;
}
const EDGE = Array.from({ length: N }, (_, i) => Array.from({ length: 6 }, (_, k) => edge(i, k)));
export const hexEdges = i => EDGE[i];

const POLY = EDGE.map(e => e.flatMap(line => line.slice(0, -1)));
const TALL = 1.6, DEEP = 0.4;
const BOX = POLY.map(poly => {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  return new Box3(new Vector3(Math.min(...xs), -DEEP, Math.min(...ys)), new Vector3(Math.max(...xs), TALL, Math.max(...ys)));
});
const BOUNDS = Object.freeze({
  minX: Math.min(...BOX.map(b => b.min.x)), maxX: Math.max(...BOX.map(b => b.max.x)),
  minY: Math.min(...BOX.map(b => b.min.z)), maxY: Math.max(...BOX.map(b => b.max.z)),
});
const MIDDLE = [(BOUNDS.minX + BOUNDS.maxX) / 2, (BOUNDS.minY + BOUNDS.maxY) / 2];

const FOV = 30, TAN_V = Math.tan(FOV * Math.PI / 360);
const tiltAt = zoom => 15 + 25 * Math.log2(zoom);

// Distance at which the whole map, with its scenery, fits the viewport at 1x.
function fitDistance(aspect) {
  const a = tiltAt(1) * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), tanH = TAN_V * aspect;
  let d = 0;
  for (const x of [BOUNDS.minX, BOUNDS.maxX]) for (const h of [0, TALL]) for (const y of [BOUNDS.minY, BOUNDS.maxY]) {
    const dx = x - MIDDLE[0], dy = y - MIDDLE[1], depth = -c * h - s * dy, up = s * h - c * dy;
    d = Math.max(d, Math.abs(dx) / tanH - depth, Math.abs(up) / TAN_V - depth);
  }
  return d * 1.01;
}

function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const limit = (v, lo, hi, half, slack) => {
  const a = lo - slack + half, b = hi + slack - half;
  return a > b ? (lo + hi) / 2 : clamp(v, a, b);
};

export function makeCamera({ width, height, zoom = 1, center = MIDDLE, cover = 0, sel = -1, lift }) {
  width = Math.max(1, width); height = Math.max(1, height);
  zoom = clamp(zoom || 1, 1, 4);
  cover = clamp(cover || 0, 0, height);
  const tilt = tiltAt(zoom), angle = tilt * Math.PI / 180, aspect = width / height;
  const distance = fitDistance(aspect) / zoom, scale = height / (2 * distance * TAN_V);
  const camera = new PerspectiveCamera(FOV, aspect, Math.max(0.1, distance * 0.15), distance * 4 + 60);
  const v = new Vector3();
  const place = (x, y) => {
    camera.position.set(x, distance * Math.cos(angle), y + distance * Math.sin(angle));
    camera.lookAt(x, 0, y);
    camera.updateMatrixWorld();
  };
  const project = (x, y, up = 0) => {
    v.set(x, up, y).project(camera);
    return [(v.x + 1) / 2 * width, (1 - v.y) / 2 * height];
  };
  const ground = (px, py) => {
    v.set(px / width * 2 - 1, 1 - py / height * 2, 0.5).unproject(camera).sub(camera.position);
    if (v.y > -1e-9) return null;
    const t = -camera.position.y / v.y;
    return [camera.position.x + v.x * t, camera.position.z + v.z * t];
  };

  // Bounds. The near half of the ground footprint limits north and south, because the far
  // half grows very long when tilted and would otherwise lock the view to the middle.
  place(0, 0);
  const nearHalf = ground(width / 2, height)[1], slack = 12 / scale;
  let [cx, cy] = center.every(Number.isFinite) ? center : MIDDLE;
  if (zoom <= 1.001) [cx, cy] = MIDDLE;
  else {
    cx = limit(cx, BOUNDS.minX, BOUNDS.maxX, width / 2 / scale, slack);
    cy = limit(cy, BOUNDS.minY, BOUNDS.maxY, nearHalf, slack);
  }
  place(cx, cy);

  // Sheet clearance: slide the picture up just enough to keep the chosen district uncovered.
  if (!cover) lift = 0;
  else if (!Number.isFinite(lift)) {
    const focus = MID[sel] ?? [cx, cy], free = height - cover;
    lift = Math.max(0, project(...focus)[1] + Math.min(scale * 1.4, free / 2) - free);
  }
  if (lift) camera.setViewOffset(width, height, 0, lift, width, height);

  const pick = (px, py) => {
    const g = ground(px, py);
    if (!g) return -1;
    return POLY.findIndex((poly, i) => Math.abs(g[0] - MID[i][0]) < 1.4 && Math.abs(g[1] - MID[i][1]) < 1.4 && inside(poly, g[0], g[1]));
  };
  const visible = tiles => {
    const open = camera.clone();               // only the part of the view above the sheet
    open.setViewOffset(width, height, 0, lift, width, Math.max(1, height - cover));
    const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(open.projectionMatrix, open.matrixWorldInverse));
    return tiles.filter(t => frustum.intersectsBox(BOX[t.i])).map(t => t.i);
  };
  const pixelsPerUnit = (x, y) => height / (2 * TAN_V * Math.max(camera.near, -v.set(x, 0, y).applyMatrix4(camera.matrixWorldInverse).z));
  const detail = i => pixelsPerUnit(...MID[i]) >= 30 ? 'near' : 'far';
  const centerFor = (point, px, py) => {
    const g = ground(px, py);
    return g ? [cx + point[0] - g[0], cy + point[1] - g[1]] : [cx, cy];
  };
  const zoomAt = (nextZoom, px, py, toX = px, toY = py) => {
    const anchor = ground(px, py), same = clamp(nextZoom || 1, 1, 4) === zoom;
    const make = (c, held) => makeCamera({ width, height, zoom: nextZoom, center: c, cover, sel, lift: held });
    // A pan keeps the sheet clearance. A new zoom needs a new one.
    let next = make([cx, cy], same ? lift : undefined);
    if (anchor) next = make(next.centerFor(anchor, toX, toY), next.lift);
    if (same || !anchor) return next;
    // If the map boundary moved the anchor, clear the sheet from where the camera ended up.
    const [ax, ay] = next.project(...anchor);
    return Math.hypot(ax - toX, ay - toY) > 1 ? make(next.center) : next;
  };

  return { camera, width, height, zoom, tilt, center: [cx, cy], cover, lift, distance, scale, bounds: BOUNDS,
    project, ground, pick, visible, pixelsPerUnit, detail, centerFor, zoomAt };
}
