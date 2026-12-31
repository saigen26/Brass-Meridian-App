// The 3D renderer. It is given a description of the land and two flat painters, and never sees the save.
// Drawing, the overlay and taps all use the camera from map-camera.js.
import { BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, HemisphereLight,
  Mesh, MeshBasicMaterial, Scene, SRGBColorSpace, WebGLRenderer } from './vendor/three.module.min.js';
import { makeCamera, hexEdges } from './map-camera.js';
import { makeDistrict } from './map-models.js';

const SEA = -0.22;          // height of the water below the land
const GRACE = 1500;         // how long a lost WebGL context may take to come back
const MARGIN = 1.5;         // room around the land for the pale coastal water

export function createLiveMap(canvas, { lost, restored, failed }) {
  // Throws where WebGL is unavailable. The caller then keeps the flat map.
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  let broken = false, timer = 0, key = null, shape = null, size = '', pose = '', triangles = 0, shown = [];
  renderer.debug.onShaderError = () => { broken = true; };

  const bounds = makeCamera({ width: 1, height: 1 }).bounds;
  const area = { x: bounds.minX - MARGIN, y: bounds.minY - MARGIN, w: bounds.maxX - bounds.minX + 2 * MARGIN, h: bounds.maxY - bounds.minY + 2 * MARGIN };
  const scene = new Scene(), sun = new DirectionalLight(0xfff2d8, 2.1);
  sun.position.set(-4, 8, 3);
  scene.add(new HemisphereLight(0xeaf6ff, 0x6d5a40, 1.9), sun);

  // A flat picture of the whole map, painted on a canvas and laid onto the 3D surfaces.
  const surface = scale => {
    const picture = document.createElement('canvas');
    picture.width = Math.floor(area.w * scale);
    picture.height = Math.floor(area.h * scale);
    const texture = new CanvasTexture(picture);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return { picture, texture, scale, pen: picture.getContext('2d') };
  };
  const most = Math.min(4096, renderer.capabilities.maxTextureSize);
  const ground = surface(Math.min(96, most / Math.max(area.w, area.h))), coast = surface(24);
  const uvAt = (s, x, y) => [(x - area.x) * s.scale / s.picture.width, 1 - (y - area.y) * s.scale / s.picture.height];

  const landSkin = new MeshBasicMaterial({ map: ground.texture });
  const cliffSkin = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  const seaSkin = new MeshBasicMaterial({ map: coast.texture, transparent: true, depthWrite: false });
  const earth = new Color('#7f6343'), deep = new Color('#4c3a2a');

  const solid = (position, name, values, itemSize, material) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
    geometry.setAttribute(name, new Float32BufferAttribute(values, itemSize));
    const mesh = new Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    return mesh;
  };

  // The water near the coast.
  const sea = (() => {
    const x0 = area.x, x1 = area.x + area.w, y0 = area.y, y1 = area.y + area.h, position = [], uv = [];
    for (const [x, y] of [[x0, y0], [x0, y1], [x1, y1], [x0, y0], [x1, y1], [x1, y0]]) {
      position.push(x, SEA - 0.002, y);
      uv.push(...uvAt(coast, x, y));
    }
    return solid(position, 'uv', uv, 2, seaSkin);
  })();

  // The top of a district, built from the same wandering edges that neighbours share.
  const landTop = t => {
    const rim = hexEdges(t.i).flatMap(edge => edge.slice(0, -1)), position = [], uv = [];
    rim.forEach((a, n) => {
      for (const [x, y] of [[t.x, t.y], rim[(n + 1) % rim.length], a]) {
        position.push(x, 0, y);
        uv.push(...uvAt(ground, x, y));
      }
    });
    return solid(position, 'uv', uv, 2, landSkin);
  };

  // Walls down to the water along the coast.
  const cliff = t => {
    const position = [], color = [];
    hexEdges(t.i).forEach((edge, k) => {
      if (!t.coast[k]) return;
      for (let n = 1; n < edge.length; n++) {
        const a = edge[n - 1], b = edge[n];
        for (const [p, h] of [[a, 0], [b, 0], [b, SEA], [a, 0], [b, SEA], [a, SEA]]) {
          const c = h ? deep : earth;
          position.push(p[0], h, p[1]);
          color.push(c.r, c.g, c.b);
        }
      }
    });
    return position.length ? solid(position, 'color', color, 3, cliffSkin) : null;
  };

  const cells = new Map(), kept = new Set();       // kept: model geometry and material shared between districts
  const clearLand = () => {
    for (const cell of cells.values()) {
      for (const mesh of [cell.top, cell.side]) if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
      if (cell.model) scene.remove(cell.model);
    }
    cells.clear();
    shape = null;
  };

  const repaint = (s, backing, painter) => {
    const g = s.pen;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s.picture.width, s.picture.height);
    if (backing) { g.fillStyle = backing; g.fillRect(0, 0, s.picture.width, s.picture.height); }
    painter(g, area.x, area.y, s.scale);
    s.texture.needsUpdate = true;
  };

  const rebuild = world => {
    const next = world.land.map(t => t.i).join();
    if (next !== shape) {
      clearLand();
      shape = next;
      for (const t of world.land) cells.set(t.i, { top: landTop(t), side: cliff(t), model: null, spec: t });
      repaint(coast, null, world.coast);
    }
    for (const t of world.land) cells.get(t.i).spec = t;
    repaint(ground, '#857653', world.ground);
  };

  // Show only the districts in view, each with the detail its distance calls for.
  const arrange = (eye, world) => {
    shown = eye.visible(world.land);
    const seen = new Set(shown);
    for (const [i, cell] of cells) {
      const on = seen.has(i);
      cell.top.visible = on;
      if (cell.side) cell.side.visible = on;
      if (on) {
        const { kind, lvl, x, y } = cell.spec, detail = eye.detail(i);
        if (cell.model?.name !== `${kind}:${lvl}:${detail}`) {
          if (cell.model) scene.remove(cell.model);
          cell.model = makeDistrict(kind, lvl, detail);
          cell.model.position.set(x, 0, y);
          cell.model.updateMatrix();
          cell.model.matrixAutoUpdate = false;
          kept.add(cell.model.geometry).add(cell.model.material);
          scene.add(cell.model);
        }
      }
      if (cell.model) cell.model.visible = on;
    }
  };

  // Draws only when the camera, the size or the land has changed. The last picture stays up otherwise.
  const draw = (eye, world, ratio) => {
    if (broken) throw new Error('The 3D shaders did not compile');
    const nextSize = [eye.width, eye.height, ratio].join(), nextPose = [nextSize, eye.zoom, eye.center, eye.lift, eye.cover].join();
    const moved = nextPose !== pose, changed = world.key !== key;
    let painted = null;
    if (nextSize !== size) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(eye.width, eye.height, false);
      size = nextSize;
    }
    if (changed) {
      const start = performance.now();
      rebuild(world);
      key = world.key;
      painted = Math.round(performance.now() - start);
    }
    if (moved || changed) {
      arrange(eye, world);
      renderer.render(scene, eye.camera);
      if (broken) throw new Error('The 3D shaders did not compile');
      triangles = renderer.info.render.triangles;
      pose = nextPose;
    }
    return { moved, triangles, painted };
  };

  const onLost = e => {
    e.preventDefault();
    clearTimeout(timer);
    timer = setTimeout(failed, GRACE);
    lost();
  };
  const onBack = () => {
    clearTimeout(timer);
    key = null; size = ''; pose = '';
    restored();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onBack);

  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

  const dispose = () => {
    clearTimeout(timer);
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onBack);
    clearLand();
    sea.geometry.dispose();
    for (const item of [...kept, landSkin, cliffSkin, seaSkin, ground.texture, coast.texture]) item.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  return { camera: makeCamera, draw, dispose, name, visible: () => shown.slice() };
}
