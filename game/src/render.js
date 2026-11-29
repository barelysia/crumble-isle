// Drawing with Three.js: one merged mesh for the island's exposed faces, shivering wireframes on
// cells that are about to drop, tumbling block meshes for the debris, a dust burst, a gradient sky
// and a cloud sea below. Nothing is fetched: the renderer is vendored beside this game.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS, PLAYER, SKY, WORLD } from './config.js';

const FACE_DATA = [
  { n: [1, 0, 0], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], shade: 0.8, part: 'side' },
  { n: [-1, 0, 0], corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], shade: 0.8, part: 'side' },
  { n: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], shade: 1.0, part: 'top' },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.52, part: 'bottom' },
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.9, part: 'side' },
  { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.9, part: 'side' },
];

const linear = (hex) => {
  const color = new THREE.Color(hex);
  color.convertSRGBToLinear();
  return [color.r, color.g, color.b];
};

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY.fog, 62, 195);

  const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 700);
  camera.rotation.order = 'YXZ';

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

  function rebuild(world) {
    const positions = [];
    const normals = [];
    const colors = [];
    for (let y = 0; y < WORLD.sy; y += 1) {
      for (let z = 0; z < WORLD.sz; z += 1) {
        for (let x = 0; x < WORLD.sx; x += 1) {
          const id = world.get(x, y, z);
          if (id === 0) continue;
          const tint = 0.93 + 0.13 * ((Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453) % 1 + 1) % 1;
          const faces = palette[id];
          let any = false;
          for (let f = 0; f < FACE_DATA.length; f += 1) {
            const face = FACE_DATA[f];
            const [nx, ny, nz] = face.n;
            if (world.solid(x + nx, y + ny, z + nz)) continue;
            any = true;
            const base = faces[face.part];
            const r = base[0] * face.shade * tint;
            const g = base[1] * face.shade * tint;
            const b = base[2] * face.shade * tint;
            const corners = face.corners;
            const triangles = [0, 1, 2, 0, 2, 3];
            for (let tIndex = 0; tIndex < 6; tIndex += 1) {
              const corner = corners[triangles[tIndex]];
              positions.push(x + corner[0], y + corner[1], z + corner[2]);
              normals.push(nx, ny, nz);
              colors.push(r, g, b);
            }
          }
          if (!any) continue;
        }
      }
    }
    islandGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    islandGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    islandGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    islandGeometry.computeBoundingSphere();
    dirty = false;
  }

  // ---- shivering rim warnings ----------------------------------------------
  const warningBox = new THREE.BoxGeometry(1, 1, 1);
  const warningEdges = new THREE.EdgesGeometry(warningBox);
  const warningVisuals = new Map();

  function syncWarnings(crumble, time) {
    for (const [key, warning] of crumble.warnings) {
      let visual = warningVisuals.get(key);
      if (!visual) {
        const group = new THREE.Group();
        const shell = new THREE.Mesh(
          warningBox,
          new THREE.MeshBasicMaterial({ color: 0xffa63d, transparent: true, opacity: 0.22, depthWrite: false }),
        );
        const edges = new THREE.LineSegments(
          warningEdges,
          new THREE.LineBasicMaterial({ color: 0xffa63d, transparent: true, opacity: 0.95 }),
        );
        group.add(shell, edges);
        group.position.set(warning.x + 0.5, warning.y + 0.5, warning.z + 0.5);
        group.userData = { shell, edges };
        scene.add(group);
        warningVisuals.set(key, group);
        visual = group;
      }
      const pulse = 1.005 + Math.sin(time * 17 + warning.x * 1.7 + warning.z) * 0.025;
      visual.scale.setScalar(pulse);
      const fraction = Math.max(0, warning.time / warning.total);
      const hot = fraction < 0.4;
      const color = hot ? 0xff5130 : 0xffa63d;
      visual.userData.shell.material.color.setHex(color);
      visual.userData.edges.material.color.setHex(color);
      visual.userData.shell.material.opacity = 0.16 + (0.5 + 0.5 * Math.sin(time * 17)) * 0.24;
      visual.userData.edges.material.opacity = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(time * 17));
    }
    for (const [key, visual] of warningVisuals) {
      if (crumble.warnings.has(key)) continue;
      scene.remove(visual);
      visual.userData.shell.material.dispose();
      visual.userData.edges.material.dispose();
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
    syncWarnings(game.crumble, time);
    syncFalling(game.crumble);
    updateDust(dt);

    if (title) {
      const angle = time * 0.075;
      camera.position.set(centreX + Math.cos(angle) * 37, 28, centreZ + Math.sin(angle) * 37);
      camera.lookAt(centreX, 15.5, centreZ);
    } else {
      const body = game.player.body;
      camera.position.set(body.x, body.y + PLAYER.eye, body.z);
      camera.rotation.set(body.pitch, body.yaw, 0);
    }
    renderer.render(scene, camera);
  }

  return { draw, markDirty, dustBurst, resize };
}
