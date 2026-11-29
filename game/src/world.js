// The voxel island: a floating lens of turf, loam and slate with a handful of trees and sunstone
// pockets. This module owns the grid only — reading and writing cells, deciding which cells are
// solid, which are rim cells, which faces the mesher must draw, and the ray a look direction
// travels through. The crumbling rule itself lives in crumble.js.
import { BLOCK, BLOCKS, WORLD } from './config.js';
import { createNoise2D, intBetween } from './random.js';

export function createWorld(random) {
  const { sx, sy, sz, radius, top: TOP } = WORLD;
  const cells = new Uint8Array(sx * sy * sz);
  const placed = new Set();
  const state = { solidCount: 0, seedRolls: 0 };
  const noise = createNoise2D(random);

  const index = (x, y, z) => (y * sz + z) * sx + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;
  const get = (x, y, z) => (inside(x, y, z) ? cells[index(x, y, z)] : BLOCK.AIR);

  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    const i = index(x, y, z);
    const before = cells[i];
    if (before === id) return;
    if (BLOCKS[before].solid && !BLOCKS[id].solid) state.solidCount -= 1;
    if (!BLOCKS[before].solid && BLOCKS[id].solid) state.solidCount += 1;
    cells[i] = id;
    if (id === BLOCK.AIR) placed.delete(i);
  }

  const solid = (x, y, z) => BLOCKS[get(x, y, z)].solid;
  const isPlaced = (x, y, z) => placed.has(index(x, y, z));
  const key = (x, y, z) => index(x, y, z);

  const centerX = (sx - 1) / 2;
  const centerZ = (sz - 1) / 2;

  /** How much the island's outline wobbles at a given angle (1 = the base radius). */
  function rimScale(angle) {
    return 1 + 0.085 * Math.sin(angle * 3 + 1.7) + 0.05 * Math.sin(angle * 5 + 4.1) + 0.035 * Math.cos(angle * 7 + 2.2);
  }

  /** The top solid cell of a column, or -1 when the column is empty sky. */
  function topAt(x, z) {
    for (let y = sy - 1; y >= 0; y -= 1) if (solid(x, y, z)) return y;
    return -1;
  }

  /** Is this solid cell on the rim: one of its four sides opens onto air or the void? */
  function isEdge(x, y, z) {
    if (!solid(x, y, z)) return false;
    if (isPlaced(x, y, z)) return false;
    if (!BLOCKS[get(x, y, z)].ground) return false;
    return !solid(x + 1, y, z) || !solid(x - 1, y, z) || !solid(x, y, z + 1) || !solid(x, y, z - 1);
  }

  /** Does this face of the block have to be drawn (its neighbour is not a solid block)? */
  function visible(x, y, z) {
    if (!solid(x, y, z)) return false;
    return (
      !solid(x + 1, y, z) || !solid(x - 1, y, z) ||
      !solid(x, y + 1, z) || !solid(x, y - 1, z) ||
      !solid(x, y, z + 1) || !solid(x, y, z - 1)
    );
  }

  function generate() {
    cells.fill(0);
    placed.clear();
    state.seedRolls += 1;

    // The island: a lens carved from a wobbly circle, with a rolling grass crown and a point below.
    for (let x = 0; x < sx; x += 1) {
      for (let z = 0; z < sz; z += 1) {
        const nx = (x - centerX) / radius;
        const nz = (z - centerZ) / radius;
        const r = Math.hypot(nx, nz) / rimScale(Math.atan2(nz, nx));
        if (r > 1) continue;

        const roll = noise(x * 0.19, z * 0.19);
        let top = TOP + Math.round(roll * 1.7 - r * r * 1.4);
        top = Math.max(TOP - 2, Math.min(TOP + 2, top));
        const thickness = Math.max(2, Math.round(2 + (1 - r * r) * 13));
        const bottom = Math.max(1, top - thickness + 1);

        for (let y = bottom; y <= top; y += 1) {
          const depth = top - y;
          const id = depth === 0 ? BLOCK.TURF : depth <= 2 ? BLOCK.LOAM : BLOCK.SLATE;
          cells[index(x, y, z)] = id;
        }
      }
    }

    // Sunstone pockets: short veins buried in the slate, a few blocks under the crown.
    let veins = 0;
    for (let attempt = 0; attempt < 60 && veins < 10; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const reach = 0.18 + random() * 0.6;
      const x = Math.round(centerX + Math.cos(angle) * reach * radius);
      const z = Math.round(centerZ + Math.sin(angle) * reach * radius);
      const surface = topAt(x, z);
      if (surface < 0) continue;
      const y = surface - 3 - intBetween(random, 0, 7);
      if (get(x, y, z) !== BLOCK.SLATE) continue;
      const size = intBetween(random, 2, 5);
      let laid = 0;
      for (let i = 0; i < size * 4 && laid < size; i += 1) {
        const ox = intBetween(random, -1, 1);
        const oy = intBetween(random, -1, 1);
        const oz = intBetween(random, -1, 1);
        if (get(x + ox, y + oy, z + oz) === BLOCK.SLATE) {
          cells[index(x + ox, y + oy, z + oz)] = BLOCK.SUNSTONE;
          laid += 1;
        }
      }
      if (laid > 0) veins += 1;
    }

    // A few trees, kept away from the spawn clearing at the centre.
    let trees = 0;
    for (let attempt = 0; attempt < 90 && trees < 4; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const reach = 0.24 + random() * 0.4;
      const x = Math.round(centerX + Math.cos(angle) * reach * radius);
      const z = Math.round(centerZ + Math.sin(angle) * reach * radius);
      if (Math.hypot(x - centerX, z - centerZ) < 5) continue;
      const ground = topAt(x, z);
      if (ground < 0 || get(x, ground, z) !== BLOCK.TURF) continue;
      if (get(x, ground + 1, z) !== BLOCK.AIR) continue;

      const height = intBetween(random, 4, 5);
      for (let y = 1; y <= height; y += 1) set(x, ground + y, z, BLOCK.WOOD);
      const crownY = ground + height;
      for (let dy = -2; dy <= 1; dy += 1) {
        const spread = dy >= 0 ? 1 : 2;
        for (let dx = -spread; dx <= spread; dx += 1) {
          for (let dz = -spread; dz <= spread; dz += 1) {
            if (dx * dx + dz * dz > spread * spread + (dy < 0 ? 1 : 0)) continue;
            if (dx === 0 && dz === 0 && dy <= 0) continue;
            const id = get(x + dx, crownY + dy, z + dz);
            if (id === BLOCK.AIR) set(x + dx, crownY + dy, z + dz, BLOCK.CANOPY);
          }
        }
      }
      trees += 1;
    }

    // Count after the direct writes above (set() was used for the trees only).
    state.solidCount = 0;
    for (let i = 0; i < cells.length; i += 1) if (BLOCKS[cells[i]].solid) state.solidCount += 1;
    // The spawn clearing: two columns of air over the centre so the walker never wakes in a tree.
    const cx = Math.round(centerX);
    const cz = Math.round(centerZ);
    for (let x = cx - 2; x <= cx + 2; x += 1) {
      for (let z = cz - 2; z <= cz + 2; z += 1) {
        for (let y = TOP; y < TOP + 8; y += 1) {
          if (get(x, y, z) !== BLOCK.AIR && !BLOCKS[get(x, y, z)].ground) set(x, y, z, BLOCK.AIR);
        }
      }
    }
  }

  /** The best place to wake up: near the middle, on ground, two blocks of headroom and not on the rim. */
  function findSpawn() {
    const cx = Math.round(centerX);
    const cz = Math.round(centerZ);
    let best = null;
    for (let ring = 0; ring <= Math.max(sx, sz); ring += 1) {
      for (let x = cx - ring; x <= cx + ring; x += 1) {
        for (let z = cz - ring; z <= cz + ring; z += 1) {
          if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== ring) continue;
          if (x < 1 || z < 1 || x >= sx - 1 || z >= sz - 1) continue;
          const y = topAt(x, z);
          if (y < 0 || isEdge(x, y, z)) continue;
          if (solid(x, y + 1, z) || solid(x, y + 2, z)) continue;
          if (!solid(x + 1, y - 1, z) && !solid(x - 1, y - 1, z) && !solid(x, y - 1, z + 1) && !solid(x, y - 1, z - 1)) continue;
          if (!best) best = { x: x + 0.5, y: y + 1.001, z: z + 0.5 };
        }
      }
      if (best) return best;
    }
    return { x: centerX + 0.5, y: TOP + 4, z: centerZ + 0.5 };
  }

  /** A rim column and a safe inland spot facing it, for the staged play scene. */
  function findRim() {
    let best = null;
    for (let x = 2; x < sx - 2; x += 1) {
      for (let z = 2; z < sz - 2; z += 1) {
        const surface = topAt(x, z);
        if (surface < TOP - 3 || surface > TOP + 3) continue;
        if (!isEdge(x, surface, z)) continue;
        const dx = centerX - x;
        const dz = centerZ - z;
        const length = Math.hypot(dx, dz) || 1;
        const inX = Math.round(x + (dx / length) * 2.4);
        const inZ = Math.round(z + (dz / length) * 2.4);
        const inY = topAt(inX, inZ);
        if (inY < 0 || isEdge(inX, inY, inZ)) continue;
        const score = Math.abs(Math.hypot(x - centerX, z - centerZ) - radius * 0.82);
        if (!best || score < best.score) {
          best = {
            score,
            edge: { x, y: surface, z },
            stand: { x: inX + 0.5, y: inY + 1.001, z: inZ + 0.5 },
            look: { x: x + 0.5 - (inX + 0.5), z: z + 0.5 - (inZ + 0.5) },
          };
        }
      }
    }
    return best;
  }

  /** Remove a block and return what it was (0 when nothing could be removed). */
  function breakBlock(x, y, z) {
    if (!inside(x, y, z)) return BLOCK.AIR;
    const id = get(x, y, z);
    if (id === BLOCK.AIR) return BLOCK.AIR;
    set(x, y, z, BLOCK.AIR);
    return id;
  }

  /** Put block `id` into an empty cell and mark it as the walker's own (so it never crumbles). */
  function placeBlock(x, y, z, id) {
    if (!inside(x, y, z)) return false;
    if (get(x, y, z) !== BLOCK.AIR) return false;
    if (!BLOCKS[id] || !BLOCKS[id].solid) return false;
    set(x, y, z, id);
    placed.add(index(x, y, z));
    return true;
  }

  /**
   * The first solid block a ray from `origin` along `dir` meets, within `maxDistance`.
   * Returns {x, y, z, nx, ny, nz, distance} — n is the face the ray entered through.
   */
  function raycast(origin, dir, maxDistance) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : -1;
    const stepY = dir.y > 0 ? 1 : -1;
    const stepZ = dir.z > 0 ? 1 : -1;
    const tDeltaX = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
    const tDeltaY = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
    const tDeltaZ = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
    let tMaxX = dir.x === 0 ? Infinity : ((dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX);
    let tMaxY = dir.y === 0 ? Infinity : ((dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY);
    let tMaxZ = dir.z === 0 ? Infinity : ((dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let distance = 0;

    if (solid(x, y, z)) return { x, y, z, nx, ny, nz, distance: 0 };

    for (let guard = 0; guard < 256; guard += 1) {
      if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
        x += stepX;
        distance = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY <= tMaxZ) {
        y += stepY;
        distance = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        distance = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      if (distance > maxDistance) return null;
      if (y < -1 || y > sy) return null;
      if (x < 0 || x >= sx || z < 0 || z >= sz) return null;
      if (solid(x, y, z)) return { x, y, z, nx, ny, nz, distance };
    }
    return null;
  }

  generate();
  return {
    state,
    get,
    set,
    solid,
    isPlaced,
    isEdge,
    visible,
    key,
    topAt,
    findSpawn,
    findRim,
    breakBlock,
    placeBlock,
    raycast,
    generate,
    width: sx,
    height: sy,
    depth: sz,
  };
}
