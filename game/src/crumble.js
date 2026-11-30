// The twist: the island's rim is loose. When the walker comes near a rim cell it shivers for
// CRUMBLE.warnTime seconds — the warning stretch, long enough to step back — then loses its
// collision and drops away as a falling block. A cell that the drop newly exposes on the next
// row inland becomes a rim cell too, so the edge eats inward wherever the walker lingers.
//
// The module holds no rendering: it reports what armed, how far each warning has run, and what
// fell, and render.js turns that into the amber frame and the cracks. It does not decide what a
// drop means for the walker: game.js watches those falling cells and ends the run if one takes
// the ground out from under you.
import { CRUMBLE } from './config.js';

export function createCrumble(world) {
  /** key -> { x, y, z, id, time, total, age, seed } */
  const warnings = new Map();
  /** Falling debris: { x, y, z, id, vy, spin, tilt } in world coordinates. */
  const falling = [];
  let spawnSerial = 0;

  function reset() {
    warnings.clear();
    falling.length = 0;
    spawnSerial = 0;
  }

  /** Stop the warning on a cell (the walker dug it first). */
  function cancel(x, y, z) {
    warnings.delete(world.key(x, y, z));
  }

  /** How many armed cells sit within `radius` of a point (used by the HUD's warning banner). */
  function nearCount(point, radius = 2.8) {
    let count = 0;
    for (const warning of warnings.values()) {
      const dx = warning.x + 0.5 - point.x;
      const dy = warning.y + 0.5 - point.y;
      const dz = warning.z + 0.5 - point.z;
      if (dx * dx + dy * dy + dz * dz <= radius * radius) count += 1;
    }
    return count;
  }

  /** The warning on the cell under this point, or null. (HUD reads it as "underfoot".) */
  function underfoot(point) {
    const x = Math.floor(point.x);
    const z = Math.floor(point.z);
    const y = Math.floor(point.y);
    for (let dy = 0; dy <= 1; dy += 1) {
      const warning = warnings.get(world.key(x, y - dy, z));
      if (warning) return warning;
    }
    return null;
  }

  /** How many armed cells sit near a point, how soon the first drops, and how far the worst has run. */
  function nearInfo(point, radius = 3.4) {
    let count = 0;
    let time = Infinity;
    let progress = 0;
    for (const warning of warnings.values()) {
      const dx = warning.x + 0.5 - point.x;
      const dy = warning.y + 0.5 - point.y;
      const dz = warning.z + 0.5 - point.z;
      if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
      count += 1;
      if (warning.time < time) time = warning.time;
      progress = Math.max(progress, warning.age / warning.total);
    }
    return { count, time: count > 0 ? time : 0, progress };
  }

  /**
   * Advance the twist: arm rim cells near the walker's centre, count warnings down, detach the
   * cells whose warning ran out, and drop the debris under gravity.
   * Returns { started: [...], dropped: [...] } for the renderer and the HUD.
   */
  function update(dt, point) {
    const started = [];
    const dropped = [];
    const radius = CRUMBLE.warnRadius;
    const x0 = Math.floor(point.x - radius);
    const x1 = Math.floor(point.x + radius);
    const y0 = Math.floor(point.y - radius);
    const y1 = Math.floor(point.y + radius);
    const z0 = Math.floor(point.z - radius);
    const z1 = Math.floor(point.z + radius);

    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) {
          if (!world.isEdge(x, y, z)) continue;
          const k = world.key(x, y, z);
          if (warnings.has(k)) continue;
          const dx = x + 0.5 - point.x;
          const dy = y + 0.5 - point.y;
          const dz = z + 0.5 - point.z;
          if (dx * dx + dy * dy + dz * dz > radius * radius) continue;
          const id = world.get(x, y, z);
          warnings.set(k, {
            x,
            y,
            z,
            id,
            time: CRUMBLE.warnTime,
            total: CRUMBLE.warnTime,
            age: 0,
            // Stable across frames and reloads: the crack pattern belongs to the cell.
            seed: (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0,
          });
          started.push({ x, y, z, id });
        }
      }
    }

    for (const [k, warning] of warnings) {
      if (world.get(warning.x, warning.y, warning.z) !== warning.id) {
        warnings.delete(k);
        continue;
      }
      warning.time -= dt;
      warning.age = Math.min(warning.total, warning.age + dt);
      if (warning.time > 0) continue;
      const id = world.breakBlock(warning.x, warning.y, warning.z);
      warnings.delete(k);
      if (id === 0) continue;
      spawnSerial += 1;
      falling.push({
        x: warning.x + 0.5,
        y: warning.y + 0.5,
        z: warning.z + 0.5,
        id,
        vy: 0,
        spin: 0.6 + ((spawnSerial * 37) % 9) / 10,
        tilt: 0,
      });
      dropped.push({ x: warning.x, y: warning.y, z: warning.z, id });
    }

    for (let i = falling.length - 1; i >= 0; i -= 1) {
      const block = falling[i];
      block.vy -= CRUMBLE.fallGravity * dt;
      block.y += block.vy * dt;
      block.tilt += block.spin * dt;
      // Cull far below the cloud sea: a block that deep is out of every frame, and keeping it
      // would leave debris tumbling forever on a long run.
      if (block.y < -46) falling.splice(i, 1);
    }

    return { started, dropped };
  }

  return { warnings, falling, reset, cancel, nearCount, nearInfo, underfoot, update };
}
