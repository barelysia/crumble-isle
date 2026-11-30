// The voxel island: a floating lens of turf, loam and slate with a stand of trees and sunstone
// pockets. This module owns the grid only — reading and writing cells, deciding which cells are
// solid, which are rim cells, which faces the mesher must draw, and the ray a look direction
// travels through. The crumbling rule itself lives in crumble.js.
import { BLOCK, BLOCKS, WORLD } from './config.js';
import { chance, createNoise2D, intBetween } from './random.js';

export function createWorld(random) {
  const { sx, sy, sz, radius, top: TOP } = WORLD;
  const cells = new Uint8Array(sx * sy * sz);
  const placed = new Set();
  const state = { solidCount: 0, seedRolls: 0, trees: 0, oreVeins: 0 };
  const noise = createNoise2D(random);

  // One flat array with x fastest, both so the mesher's inner loop over x reads adjacent cells and
  // so a cell's key is a single small integer the warnings and the placed set can hold.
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

  /** A wobbly circular lens: rolling turf on top, loam beneath, slate tapering to a point. */
  function carveIsland() {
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
  }

  /** Short sunstone veins buried in the slate, a few blocks under the crown. */
  function seedOres() {
    let veins = 0;
    for (let attempt = 0; attempt < 80 && veins < WORLD.oreVeins; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const reach = 0.16 + random() * 0.64;
      const x = Math.round(centerX + Math.cos(angle) * reach * radius);
      const z = Math.round(centerZ + Math.sin(angle) * reach * radius);
      const surface = topAt(x, z);
      if (surface < 0) continue;
      const y = surface - 3 - intBetween(random, 0, 6);
      if (get(x, y, z) !== BLOCK.SLATE) continue;
      const size = intBetween(random, 2, 6);
      let laid = 0;
      for (let i = 0; i < size * 5 && laid < size; i += 1) {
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
    state.oreVeins = veins;
  }

  /** Is there room for a full crown around this trunk without hanging over the rim? */
  function treeFits(x, ground, z) {
    if (ground < TOP - 2 || get(x, ground, z) !== BLOCK.TURF) return false;
    if (isEdge(x, ground, z)) return false;
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        if (topAt(x + dx, z + dz) < ground - 1) return false;
      }
    }
    return get(x, ground + 1, z) === BLOCK.AIR;
  }

  /** A stand of trees with two crown silhouettes, kept clear of the spawn and the rim. */
  function plantTrees() {
    let trees = 0;
    for (let attempt = 0; attempt < 180 && trees < WORLD.trees; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const reach = 0.26 + random() * 0.46;
      const x = Math.round(centerX + Math.cos(angle) * reach * radius);
      const z = Math.round(centerZ + Math.sin(angle) * reach * radius);
      if (Math.hypot(x - centerX, z - centerZ) < 5.5) continue;
      const ground = topAt(x, z);
      if (ground < 0 || !treeFits(x, ground, z)) continue;

      const tall = chance(random, 0.55);
      const height = tall ? intBetween(random, 5, 6) : intBetween(random, 4, 4);
      for (let y = 1; y <= height; y += 1) set(x, ground + y, z, BLOCK.WOOD);
      const crownY = ground + height;
      const broad = tall && chance(random, 0.5);
      const spreads = broad ? [2, 2, 1] : [2, 1, 1];
      for (let layer = 0; layer < spreads.length; layer += 1) {
        const spread = spreads[layer];
        const y = crownY + 1 - layer;
        for (let dx = -spread; dx <= spread; dx += 1) {
          for (let dz = -spread; dz <= spread; dz += 1) {
            if (dx === 0 && dz === 0 && layer > 0) continue;
            if (Math.abs(dx) === spread && Math.abs(dz) === spread && spread > 1) continue;
            if (get(x + dx, y, z + dz) === BLOCK.AIR) set(x + dx, y, z + dz, BLOCK.CANOPY);
          }
        }
      }
      // A single leaf over the trunk's cut top so the tree reads as a crown from below.
      if (get(x, crownY + 1, z) === BLOCK.AIR) set(x, crownY + 1, z, BLOCK.CANOPY);
      trees += 1;
    }
    state.trees = trees;
  }

  /** Clear the centre so the walker never wakes inside a trunk or a leaf. */
  function clearSpawn() {
    const cx = Math.round(centerX);
    const cz = Math.round(centerZ);
    for (let x = cx - 2; x <= cx + 2; x += 1) {
      for (let z = cz - 2; z <= cz + 2; z += 1) {
        for (let y = TOP; y < TOP + 9; y += 1) {
          const id = get(x, y, z);
          if (id !== BLOCK.AIR && !BLOCKS[id].ground) set(x, y, z, BLOCK.AIR);
        }
      }
    }
  }

  function generate() {
    cells.fill(0);
    placed.clear();
    state.seedRolls += 1;
    carveIsland();
    seedOres();
    plantTrees();
    clearSpawn();
    state.solidCount = 0;
    for (let i = 0; i < cells.length; i += 1) if (BLOCKS[cells[i]].solid) state.solidCount += 1;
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

  /**
   * A rim column and a safe inland spot facing it, for the staged play scene. The score targets a
   * ring just inside the island's outline, so this finds a cracked-looking edge rather than the
   * outermost column: a bridge wants a lip with sky past it, and shots.js finds that itself.
   */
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

  /** The tallest trunk and a safe inland stance looking at it, for a repeatable scenery frame. */
  function findTreeView(distance = 7) {
    const trunks = new Map();
    for (let y = 0; y < sy; y += 1) {
      for (let z = 0; z < sz; z += 1) {
        for (let x = 0; x < sx; x += 1) {
          if (get(x, y, z) !== BLOCK.WOOD) continue;
          const k = `${x},${z}`;
          const at = trunks.get(k) ?? { x, z, low: y, high: y };
          at.low = Math.min(at.low, y);
          at.high = Math.max(at.high, y);
          trunks.set(k, at);
        }
      }
    }
    const sorted = [...trunks.values()].sort((a, b) => (b.high - b.low) - (a.high - a.low));
    const tree = sorted[0];
    if (!tree) return null;
    const dx = tree.x + 0.5 - centerX;
    const dz = tree.z + 0.5 - centerZ;
    const length = Math.hypot(dx, dz) || 1;
    const standX = Math.round(tree.x + 0.5 - (dx / length) * distance);
    const standZ = Math.round(tree.z + 0.5 - (dz / length) * distance);
    const standY = topAt(standX, standZ);
    if (standY < 0) return null;
    return {
      tree: { x: tree.x, y: tree.low, z: tree.z },
      stand: { x: standX + 0.5, y: standY + 1.001, z: standZ + 0.5 },
      look: { x: tree.x + 0.5 - (standX + 0.5), z: tree.z + 0.5 - (standZ + 0.5) },
    };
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
    findTreeView,
    breakBlock,
    placeBlock,
    raycast,
    generate,
    width: sx,
    height: sy,
    depth: sz,
  };
}
