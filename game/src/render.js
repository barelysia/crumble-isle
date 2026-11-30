// Drawing with Three.js: one merged mesh for the island's exposed faces, a neutral outline on
// the mining target, a cyan ghost in the cell a click would fill, cracked amber warnings on rim
// cells that are about to drop, tumbling debris, a dust burst, a gradient sky, a cloud sea below
// and an original first-person pick. Nothing is fetched: the renderer is vendored beside this game.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS, CRUMBLE, CRUMBLE_VISUAL, HAND, PLAYER, PREVIEW, SKY, WORLD } from './config.js';
import { hash3 } from './random.js';

// The six cube faces in the order the mesher walks them: +x, -x, +y, -y, +z, -z. `part` names which
// of a block kind's three colours (top, side, bottom) the face is shaded from.
const FACE_DATA = [
  { n: [1, 0, 0], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], shade: 0.78, part: 'side' },
  { n: [-1, 0, 0], corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], shade: 0.76, part: 'side' },
  { n: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], shade: 1.0, part: 'top' },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.5, part: 'bottom' },
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.88, part: 'side' },
  { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.86, part: 'side' },
];

const linear = (hex) => {
  const color = new THREE.Color(hex);
  color.convertSRGBToLinear();
  return [color.r, color.g, color.b];
};

/** Append a translated box to a non-indexed vertex list; used to build the thick amber cage once. */
function addBox(positions, normals, width, height, depth, x, y, z) {
  const geometry = new THREE.BoxGeometry(width, height, depth).toNonIndexed();
  geometry.translate(x, y, z);
  for (const value of geometry.getAttribute('position').array) positions.push(value);
  for (const value of geometry.getAttribute('normal').array) normals.push(value);
  geometry.dispose();
}

/** One unit cage of twelve 0.05-thick bars: a bright edge that reads at a glance. */
function buildEdgeCage(thickness) {
  const positions = [];
  const normals = [];
  const h = 0.5;
  for (const a of [-h, h]) {
    for (const b of [-h, h]) {
      addBox(positions, normals, thickness, 1, thickness, a, 0, b);
      addBox(positions, normals, 1, thickness, thickness, 0, a, b);
      addBox(positions, normals, thickness, thickness, 1, a, b, 0);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

/**
 * Jagged crack branches on all six faces, in unit-cube space and just proud of each surface.
 * Each branch is a ribbon (two triangles per segment) rather than a 1px line, so the break stays
 * bold in a small screenshot and does not disappear against a bright amber edge.
 */
function buildCrackGeometry() {
  const faceMaps = [
    (u, v) => [0.504, u, v],
    (u, v) => [-0.504, u, v],
    (u, v) => [u, 0.504, v],
    (u, v) => [u, -0.504, v],
    (u, v) => [u, v, 0.504],
    (u, v) => [u, v, -0.504],
  ];
  const starts = [[-0.5, -0.22], [-0.5, 0.24], [-0.22, -0.5], [0.24, -0.5], [0.5, 0.1], [0.1, 0.5]];
  const ends = [[0.02, 0.03], [-0.04, -0.05], [0.05, -0.02], [-0.05, 0.06], [-0.02, -0.05], [0.04, 0.02]];
  const width = 0.026;
  const positions = [];
  for (let f = 0; f < faceMaps.length; f += 1) {
    const map = faceMaps[f];
    for (let b = 0; b < starts.length; b += 1) {
      const [su, sv] = starts[b];
      const [eu, ev] = ends[b];
      const du = eu - su;
      const dv = ev - sv;
      const len = Math.hypot(du, dv) || 1;
      const pu = -dv / len;
      const pv = du / len;
      const points = [];
      for (let k = 0; k < 4; k += 1) {
        const t = k / 3;
        const wiggle = (hash3(f, b, k, 91) - 0.5) * 0.16 * Math.sin(t * Math.PI);
        points.push([su + du * t + pu * wiggle, sv + dv * t + pv * wiggle]);
      }
      for (let k = 0; k < points.length - 1; k += 1) {
        const [u0, v0] = points[k];
        const [u1, v1] = points[k + 1];
        const corners = [
          map(u0 + pu * width, v0 + pv * width),
          map(u1 + pu * width, v1 + pv * width),
          map(u1 - pu * width, v1 - pv * width),
          map(u0 - pu * width, v0 - pv * width),
        ];
        for (const index of [0, 1, 2, 0, 2, 3]) positions.push(...corners[index]);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

/**
 * The first-person pick: driftwood handle, slate head, a sunstone chip and a coral grip. The parts
 * are merged into one vertex-coloured mesh so the tool costs one draw call, and its depth test is
 * off so it always sits in front of the world without ever z-fighting the blocks.
 */
function createHand() {
  const hand = new THREE.Group();
  hand.frustumCulled = false;
  hand.renderOrder = 100;
  const positions = [];
  const colors = [];

  const add = (width, height, depth, x, y, z, color, rotZ = 0) => {
    const geometry = new THREE.BoxGeometry(width, height, depth).toNonIndexed();
    if (rotZ) geometry.rotateZ(rotZ);
    geometry.translate(x, y, z);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const base = new THREE.Color(color);
    for (let i = 0; i < position.count; i += 1) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      const shade = normal.getY(i) > 0.5 ? 1.1 : normal.getY(i) < -0.5 ? 0.7 : 0.92;
      colors.push(base.r * shade, base.g * shade, base.b * shade);
    }
    geometry.dispose();
  };

  add(0.055, 0.52, 0.055, 0, 0.1, 0, 0x7c5736, -0.16);
  add(0.075, 0.13, 0.075, -0.012, -0.1, 0, 0xe85f3d);
  add(0.36, 0.09, 0.1, 0.06, 0.36, 0, 0x6f7d89);
  add(0.12, 0.16, 0.11, 0.24, 0.35, 0, 0x8d9aa6);
  add(0.07, 0.09, 0.07, 0.24, 0.44, 0, 0xe6b45f);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  material.depthTest = false;
  material.depthWrite = false;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 100;
  mesh.frustumCulled = false;
  hand.add(mesh);

  hand.scale.setScalar(0.62);
  const base = new THREE.Vector3(0.32, -0.42, -0.8);
  hand.position.copy(base);
  hand.rotation.set(0.12, -0.28, -0.58);
  hand.userData = { base, mine: 0, place: 0, serial: 0, kind: '' };
  return hand;
}

export function createRenderer(canvas) {
  // Opaque canvas, retained frame: the island is fully painted every frame, and keeping the buffer
  // lets the screenshot pipeline read back the exact frame the browser displayed.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY.fog, 62, 195);

  const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 700);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const centreX = (WORLD.sx - 1) / 2;
  const centreZ = (WORLD.sz - 1) / 2;

  // ---- sky dome -------------------------------------------------------------
  const skyGeometry = new THREE.SphereGeometry(440, 32, 20);
  const skyPosition = skyGeometry.getAttribute('position');
  const skyColors = new Float32Array(skyPosition.count * 3);
  const top = linear(SKY.top);
  const horizon = linear(SKY.horizon);
  const cloud = linear(SKY.cloudSea);
  for (let i = 0; i < skyPosition.count; i += 1) {
    const h = skyPosition.getY(i) / 440;
    let color;
    if (h < 0.02) color = cloud;
    else {
      const t = Math.min(1, Math.max(0, (h - 0.02) / 0.6));
      const eased = t * t * (3 - 2 * t);
      color = [horizon[0] + (top[0] - horizon[0]) * eased, horizon[1] + (top[1] - horizon[1]) * eased, horizon[2] + (top[2] - horizon[2]) * eased];
    }
    skyColors[i * 3] = color[0];
    skyColors[i * 3 + 1] = color[1];
    skyColors[i * 3 + 2] = color[2];
  }
  skyGeometry.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const sky = new THREE.Mesh(skyGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.renderOrder = -10;
  scene.add(sky);

  // ---- light ----------------------------------------------------------------
  scene.add(new THREE.HemisphereLight(0xdff3ff, 0x6f5b43, 1.15));
  const sun = new THREE.DirectionalLight(0xfff0cf, 1.5);
  sun.position.set(centreX + 40, 72, centreZ + 26);
  sun.target.position.set(centreX, 16, centreZ);
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xb9d8ff, 0.35);
  fill.position.set(centreX - 36, 20, centreZ - 30);
  scene.add(fill);

  // ---- the cloud sea and a few banks far below ------------------------------
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(820, 820),
    new THREE.MeshBasicMaterial({ color: SKY.cloudSea, transparent: true, opacity: 0.94, fog: false }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(centreX, -52, centreZ);
  scene.add(sea);

  const cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xf7fdff, transparent: true, opacity: 0.9, fog: false });
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2 + 0.4;
    const radius = 62 + (i % 3) * 18;
    const bank = new THREE.Group();
    for (let j = 0; j < 3; j += 1) {
      const puff = new THREE.Mesh(new THREE.BoxGeometry(18 + j * 7, 1.4 + (j % 2), 9 + j * 4), cloudMaterial);
      puff.position.set((j - 1) * 9, -j * 0.7, (j % 2) * 3);
      bank.add(puff);
    }
    bank.position.set(centreX + Math.cos(angle) * radius, -40 - (i % 3) * 3, centreZ + Math.sin(angle) * radius);
    scene.add(bank);
  }

  // ---- the island's merged face mesh ---------------------------------------
  const palette = BLOCKS.map((def) => ({
    top: linear(def.top),
    side: linear(def.side),
    bottom: linear(def.bottom),
  }));
  const blockMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const islandGeometry = new THREE.BufferGeometry();
  const island = new THREE.Mesh(islandGeometry, blockMaterial);
  island.matrixAutoUpdate = false;
  scene.add(island);
  let dirty = true;

  function markDirty() {
    dirty = true;
  }

  /**
   * One vertex's shade: a soft corner speckle, a lighter upper edge on side faces, horizontal
   * strata in stone, and a faint checker on turf tops. The geometry stays one merged mesh.
   */
  function cornerShade(id, x, y, z, faceIndex, face, corner, cornerIndex) {
    const h = hash3(x * 3 + cornerIndex, y * 5, z * 7, faceIndex + id * 13);
    let shade = 0.95 + h * 0.1;
    if (face.part === 'top') {
      shade *= 0.975 + 0.035 * (((x + z) & 1) ? 1 : 0);
      shade *= 1 + (id === 1 ? 0.02 : 0);
    } else if (face.part === 'side') {
      shade *= 0.9 + 0.14 * corner[1];
      if (id === 3) shade *= 1 + Math.sin((y + corner[1]) * 6.8 + z * 0.9) * 0.035;
      if (id === 2) shade *= 1 + Math.sin((y + corner[1]) * 9.2 + x * 0.7) * 0.028;
    } else {
      shade *= 0.94 + h * 0.08;
    }
    return shade;
  }

  function rebuild(world) {
    const positions = [];
    const normals = [];
    const colors = [];
    for (let y = 0; y < WORLD.sy; y += 1) {
      for (let z = 0; z < WORLD.sz; z += 1) {
        for (let x = 0; x < WORLD.sx; x += 1) {
          const id = world.get(x, y, z);
          if (id === 0) continue;
          const tint = 0.945 + hash3(x, y, z, 17) * 0.11;
          const faces = palette[id];
          for (let f = 0; f < FACE_DATA.length; f += 1) {
            const face = FACE_DATA[f];
            const [nx, ny, nz] = face.n;
            if (world.solid(x + nx, y + ny, z + nz)) continue;
            const base = faces[face.part];
            const corners = face.corners;
            const triangles = [0, 1, 2, 0, 2, 3];
            for (let tIndex = 0; tIndex < 6; tIndex += 1) {
              const cornerIndex = triangles[tIndex];
              const corner = corners[cornerIndex];
              const shade = face.shade * tint * cornerShade(id, x, y, z, f, face, corner, cornerIndex);
              positions.push(x + corner[0], y + corner[1], z + corner[2]);
              normals.push(nx, ny, nz);
              colors.push(base[0] * shade, base[1] * shade, base[2] * shade);
            }
          }
        }
      }
    }
    islandGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    islandGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    islandGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    islandGeometry.computeBoundingSphere();
    dirty = false;
  }

  // ---- mining outline and placement ghost ----------------------------------
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
    new THREE.LineBasicMaterial({ color: PREVIEW.outline, transparent: true, opacity: PREVIEW.outlineOpacity }),
  );
  outline.renderOrder = 6;
  outline.visible = false;
  scene.add(outline);

  const ghost = new THREE.Group();
  const ghostFill = new THREE.Mesh(
    new THREE.BoxGeometry(0.98, 0.98, 0.98),
    new THREE.MeshBasicMaterial({ color: PREVIEW.ghost, transparent: true, opacity: PREVIEW.ghostOpacity, depthWrite: false }),
  );
  const ghostEdge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
    new THREE.LineBasicMaterial({ color: PREVIEW.ghost, transparent: true, opacity: PREVIEW.ghostEdgeOpacity }),
  );
  ghostFill.renderOrder = 5;
  ghostEdge.renderOrder = 7;
  ghost.add(ghostFill, ghostEdge);
  ghost.visible = false;
  scene.add(ghost);

  function syncAim(run, time) {
    if (run.target) {
      outline.visible = true;
      outline.position.set(run.target.x + 0.5, run.target.y + 0.5, run.target.z + 0.5);
      outline.scale.setScalar(1 + Math.sin(time * 4.2) * 0.004);
    } else {
      outline.visible = false;
    }
    if (run.preview) {
      ghost.visible = true;
      ghost.position.set(run.preview.x + 0.5, run.preview.y + 0.5, run.preview.z + 0.5);
      ghost.scale.setScalar(1 + Math.sin(time * 5.6) * PREVIEW.ghostPulse);
      ghostFill.material.opacity = PREVIEW.ghostOpacity + Math.sin(time * 5.6) * 0.035;
    } else {
      ghost.visible = false;
    }
  }

  // ---- cracked, burning rim warnings ---------------------------------------
  const cageGeometry = buildEdgeCage(CRUMBLE_VISUAL.edgeThickness);
  const crackGeometry = buildCrackGeometry();
  const shellGeometry = new THREE.BoxGeometry(1, 1, 1);
  const warningVisuals = new Map();
  const edgeCold = new THREE.Color(CRUMBLE_VISUAL.edge);
  const edgeHot = new THREE.Color(CRUMBLE_VISUAL.hot);

  function warningVisual(warning) {
    const group = new THREE.Group();
    const shellMaterial = new THREE.MeshBasicMaterial({
      color: CRUMBLE_VISUAL.edge,
      transparent: true,
      opacity: CRUMBLE_VISUAL.fillOpacity,
      depthWrite: false,
    });
    const shell = new THREE.Mesh(shellGeometry, shellMaterial);
    shell.renderOrder = 7;
    const cageMaterial = new THREE.MeshBasicMaterial({
      color: CRUMBLE_VISUAL.edge,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const cage = new THREE.Mesh(cageGeometry, cageMaterial);
    cage.renderOrder = 9;
    const crackMaterial = new THREE.MeshBasicMaterial({
      color: CRUMBLE_VISUAL.crack,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cracks = new THREE.Mesh(crackGeometry, crackMaterial);
    cracks.renderOrder = 8;
    group.add(shell, cracks, cage);
    group.position.set(warning.x + 0.5, warning.y + 0.5, warning.z + 0.5);
    group.rotation.y = ((warning.seed >>> 0) % 4) * (Math.PI / 2);
    group.userData = { shellMaterial, cageMaterial, crackMaterial };
    scene.add(group);
    return group;
  }

  function syncWarnings(game, time) {
    const { crumble, player, run, world } = game;
    // Every armed cell still crumbles on schedule; only the five nearest (and whatever the
    // crosshair is on) are outlined, so a crowded rim stays readable instead of becoming a grid.
    const nearest = [...crumble.warnings.entries()]
      .map(([key, warning]) => ({
        key,
        d: (warning.x + 0.5 - player.body.x) ** 2 + (warning.y + 0.5 - player.body.y) ** 2 + (warning.z + 0.5 - player.body.z) ** 2,
      }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 5)
      .map((entry) => entry.key);
    const shown = new Set(nearest);
    if (run.target) shown.add(world.key(run.target.x, run.target.y, run.target.z));
    for (const [key, warning] of crumble.warnings) {
      let visual = warningVisuals.get(key);
      if (!visual) {
        visual = warningVisual(warning);
        warningVisuals.set(key, visual);
      }
      visual.visible = shown.has(key);
      if (!visual.visible) continue;
      const fraction = Math.max(0, Math.min(1, warning.time / warning.total));
      const progress = 1 - fraction;
      const hot = Math.max(0, 1 - fraction / CRUMBLE.hotFraction);
      const pulse = 0.5 + 0.5 * Math.sin(time * CRUMBLE_VISUAL.pulseHz * 2 + warning.seed * 0.001);
      const flash = fraction < 0.3 ? (Math.sin(time * 32) > 0 ? 1 : 0.45) : 1;
      visual.userData.shellMaterial.color.copy(edgeCold).lerp(edgeHot, hot);
      visual.userData.cageMaterial.color.copy(edgeCold).lerp(edgeHot, hot);
      visual.userData.shellMaterial.opacity = (0.04 + progress * 0.1 + pulse * 0.06) * flash;
      visual.userData.cageMaterial.opacity = (0.68 + pulse * 0.32) * flash;
      visual.userData.crackMaterial.opacity = 0.82 + hot * 0.18;
      visual.scale.setScalar(1.006 + pulse * 0.008 + progress * 0.012);
    }
    for (const [key, visual] of warningVisuals) {
      if (crumble.warnings.has(key)) continue;
      scene.remove(visual);
      visual.userData.shellMaterial.dispose();
      visual.userData.cageMaterial.dispose();
      visual.userData.crackMaterial.dispose();
      warningVisuals.delete(key);
    }
  }

  // ---- falling blocks ------------------------------------------------------
  const fallGeometry = new THREE.BoxGeometry(0.97, 0.97, 0.97);
  const fallMaterials = new Map();
  const fallVisuals = new Map();

  function fallMaterial(id) {
    let material = fallMaterials.get(id);
    if (!material) {
      material = new THREE.MeshLambertMaterial({ color: BLOCKS[id].side });
      fallMaterials.set(id, material);
    }
    return material;
  }

  function syncFalling(crumble) {
    const live = new Set();
    for (const block of crumble.falling) {
      live.add(block);
      let mesh = fallVisuals.get(block);
      if (!mesh) {
        mesh = new THREE.Mesh(fallGeometry, fallMaterial(block.id));
        scene.add(mesh);
        fallVisuals.set(block, mesh);
        dustBurst(block.x, block.y, block.z, 10);
      }
      mesh.position.set(block.x, block.y, block.z);
      mesh.rotation.set(block.tilt * 0.7, block.tilt, block.tilt * 0.45);
    }
    for (const [block, mesh] of fallVisuals) {
      if (live.has(block)) continue;
      scene.remove(mesh);
      fallVisuals.delete(block);
    }
  }

  // ---- dust ----------------------------------------------------------------
  const DUST_MAX = 280;
  const dustPositions = new Float32Array(DUST_MAX * 3);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeometry.setDrawRange(0, 0);
  const dustMaterial = new THREE.PointsMaterial({
    color: 0xf1dfba,
    size: 0.17,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const dustPoints = new THREE.Points(dustGeometry, dustMaterial);
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);
  const dust = [];

  function dustBurst(x, y, z, count = 8) {
    for (let i = 0; i < count && dust.length < DUST_MAX; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 2.6;
      dust.push({
        x: x + (Math.random() - 0.5) * 0.7,
        y: y + (Math.random() - 0.5) * 0.7,
        z: z + (Math.random() - 0.5) * 0.7,
        vx: Math.cos(angle) * speed,
        vy: 1 + Math.random() * 2.2,
        vz: Math.sin(angle) * speed,
        life: 0.7 + Math.random() * 0.7,
      });
    }
  }

  function updateDust(dt) {
    for (let i = dust.length - 1; i >= 0; i -= 1) {
      const particle = dust[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        dust.splice(i, 1);
        continue;
      }
      particle.vy -= 9 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
    }
    for (let i = 0; i < dust.length; i += 1) {
      dustPositions[i * 3] = dust[i].x;
      dustPositions[i * 3 + 1] = dust[i].y;
      dustPositions[i * 3 + 2] = dust[i].z;
    }
    dustGeometry.setDrawRange(0, dust.length);
    dustGeometry.attributes.position.needsUpdate = true;
  }

  // ---- first-person pick ---------------------------------------------------
  const hand = createHand();
  camera.add(hand);
  let lastHandSerial = 0;

  function updateHand(game, dt, time, title) {
    const run = game.run;
    // The pick belongs to play alone: the title card shows the island, and the fail card shows the
    // run's numbers, not a tool swinging at the cloud sea.
    hand.visible = !title && run.mode === 'play';
    if (!hand.visible) return;
    const state = hand.userData;
    if (run.handSerial !== lastHandSerial) {
      lastHandSerial = run.handSerial;
      state.serial = run.handSerial;
      state.kind = run.handKind;
      if (state.kind === 'mine') state.mine = 0.0001;
      if (state.kind === 'place') state.place = 0.0001;
      const point = state.kind === 'mine' ? run.target : run.preview;
      if (point) dustBurst(point.x + 0.5, point.y + 0.5, point.z + 0.5, state.kind === 'mine' ? 12 : 7);
    }
    if (state.mine > 0) {
      state.mine = Math.min(1, state.mine + dt / HAND.mineDuration);
      if (state.mine >= 1) state.mine = 0;
    }
    if (state.place > 0) {
      state.place = Math.min(1, state.place + dt / HAND.placeDuration);
      if (state.place >= 1) state.place = 0;
    }
    const bob = Math.sin(time * 1.7) * HAND.idleSway + Math.sin(time * 3.4) * 0.004;
    const body = game.player.body;
    const walk = Math.min(1, Math.hypot(body.vx, body.vz) / PLAYER.speed) * 0.012;
    const swing = state.mine > 0 ? Math.sin(state.mine * Math.PI) : 0;
    const push = state.place > 0 ? Math.sin(state.place * Math.PI) : 0;
    hand.position.set(
      state.base.x + Math.sin(time * 2.1) * 0.004,
      state.base.y + bob + Math.sin(time * 5.2) * walk - swing * 0.1 + push * 0.035,
      state.base.z + swing * 0.07 - push * 0.16,
    );
    hand.rotation.set(
      0.12 - swing * 0.95 + push * 0.12,
      -0.28 + swing * 0.16,
      -0.52 - swing * 0.2,
    );
  }

  // ---- camera and frame ----------------------------------------------------
  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function draw(game, dt, time, title) {
    if (dirty) rebuild(game.world);
    syncWarnings(game, time);
    syncFalling(game.crumble);
    updateDust(dt);
    syncAim(game.run, time);
    updateHand(game, dt, time, title);

    if (title) {
      const angle = time * 0.075;
      camera.position.set(centreX + Math.cos(angle) * 27, 21.5, centreZ + Math.sin(angle) * 27);
      camera.lookAt(centreX, 16.6, centreZ);
    } else {
      const body = game.player.body;
      camera.position.set(body.x, body.y + PLAYER.eye, body.z);
      camera.rotation.set(body.pitch, body.yaw, 0);
    }
    renderer.render(scene, camera);
  }

  return { draw, markDirty, dustBurst, resize, info: renderer.info };
}
