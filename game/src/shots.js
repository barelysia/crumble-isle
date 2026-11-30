// Screenshot scenes behind ?shot=start|play|twist|fail|end|bench|escape. Each starts a fresh
// island from the URL's seed and settles a representative frame; nothing here is network-related
// and none of it runs in a normal session. Every scene goes through the game's own API — blocks
// are mined and placed with the clicks' own checks, the crumble runs on the real clock, and the
// fail card opens because the walker really did fall — so a shot shows what play shows.
import { BLOCK, CRUMBLE, STEP } from './config.js';
import { MODE_PLAY, MODE_TITLE } from './game.js';

function advance(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    game.step(STEP, { forward: 0, strafe: 0, jump: false, sprint: false });
  }
}

/**
 * The four horizontal directions a bridge can leave the island in, in a fixed order, so the same
 * seed always finds the same rim and the shots stay byte-comparable between runs.
 */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * The island's true outer rim: a surface cell whose next step outward is open sky all the way
 * down, with a stance a few blocks inland at its own height. world.js's findRim scores a ring
 * inside the rim, which is right for showing a cracked edge but wrong for a bridge that has to
 * hang over the void: a bridge laid on the next shelf down reads as a path, not a way out.
 */
function findOuterRim(game) {
  const { world } = game;
  let best = null;
  for (let x = 2; x < world.width - 2; x += 1) {
    for (let z = 2; z < world.depth - 2; z += 1) {
      const y = world.topAt(x, z);
      if (y < 0) continue;
      for (const [sx, sz] of SIDES) {
        if (world.topAt(x + sx, z + sz) >= 0) continue;
        if (!world.solid(x, y - 1, z)) continue;
        const inX = x - sx * 3;
        const inZ = z - sz * 3;
        const inY = world.topAt(inX, inZ);
        if (inY < 0 || inY !== y || world.isEdge(inX, inY, inZ)) continue;
        if (world.solid(inX, inY + 1, inZ) || world.solid(inX, inY + 2, inZ)) continue;
        // Prefer a rim near the island's crown and a stance exactly level with it.
        const score = Math.abs(y - 18) + Math.abs(inX - x) * 0;
        if (!best || score < best.score) {
          best = {
            score,
            edge: { x, y, z },
            dirX: sx,
            dirZ: sz,
            stand: { x: inX + 0.5, y: inY + 1.001, z: inZ + 0.5, cell: { x: inX, y: inY, z: inZ } },
          };
        }
      }
    }
  }
  return best;
}

/**
 * Build `length` blocks straight out from a rim cell over the void, through the same support and
 * inventory checks a right click uses. Returns the cells laid.
 */
function bridgeOut(game, edge, dirX, dirZ, length) {
  game.run.selected = BLOCK.LOAM;
  const cells = [];
  for (let k = 1; k <= length; k += 1) {
    const x = edge.x + dirX * k;
    const z = edge.z + dirZ * k;
    if (!game.placeAt(x, edge.y, z)) break;
    cells.push({ x, y: edge.y, z });
  }
  return cells.length === length ? cells : null;
}

/**
 * A stance off the bridge's line, `across` blocks to one side of it, so the bridge runs away at an
 * angle and both its length and the drop beneath read in one frame. Standing dead in line with an
 * axis-aligned bridge also puts the camera's yaw on a grid axis, which the renderer's Euler order
 * turns into a rolled horizon; a diagonal stance keeps the pitch honest.
 */
function stanceNear(game, rim, back, across) {
  const { world } = game;
  const perpX = -rim.dirZ;
  const perpZ = rim.dirX;
  for (const side of [1, -1]) {
    for (const b of [back, back + 1]) {
      for (const a of [across, across - 1, across + 1]) {
        if (a < 1) continue;
        const x = Math.round(rim.edge.x - rim.dirX * b + perpX * a * side);
        const z = Math.round(rim.edge.z - rim.dirZ * b + perpZ * a * side);
        const y = world.topAt(x, z);
        if (y < 0 || Math.abs(y - rim.edge.y) > 1) continue;
        if (world.solid(x, y + 1, z) || world.solid(x, y + 2, z)) continue;
        return { x: x + 0.5, y: y + 1.001, z: z + 0.5, cell: { x, y, z }, perpX: perpX * side, perpZ: perpZ * side };
      }
    }
  }
  return null;
}

/** The title card: the renderer keeps its slow orbit over the island. */
function stageTitle(game) {
  game.run.mode = MODE_TITLE;
}

/**
 * Live play: a loam bridge the walker built out past the rim, a pit where they mined the surface
 * beside the bridge, and the crosshair on the bridge's far end with the cyan ghost on the cell
 * beyond — the next block of the way back. HUD: blocks mined, blocks built, sunstone, isle left.
 */
function stagePlay(game) {
  game.start();
  const rim = findOuterRim(game);
  if (!rim) return;
  const bridge = bridgeOut(game, rim.edge, rim.dirX, rim.dirZ, 5);
  if (!bridge) return;
  // A post on the far end: one block up turns a flat walkway into a landmark you can read in a
  // thumbnail, and the ghost beside it is then a block of the same tower.
  const end = bridge[bridge.length - 1];
  game.run.selected = BLOCK.LOAM;
  game.placeAt(end.x, end.y + 1, end.z);
  // A trench in the rim beside the bridge: a real pit, and real turf in the inventory, dug through
  // the same check a left click uses. The rim block itself stays, since it holds the span.
  const perp = { x: -rim.dirZ, z: rim.dirX };
  for (const [back, across] of [[4, 1], [5, 1], [4, 2]]) {
    const x = rim.edge.x - rim.dirX * back + perp.x * across;
    const z = rim.edge.z - rim.dirZ * back + perp.z * across;
    const y = game.world.topAt(x, z);
    if (y >= 0) game.digAt(x, y, z);
  }

  // Stand back on the turf, a couple of blocks off the walkway's line, and look at the rim: the
  // frame then holds grass and the trench in the foreground, the loam leaving the island and the
  // tower on its far end against the cloud sea.
  const stand = stanceNear(game, rim, 3, 2) ?? stanceNear(game, rim, 2, 2);
  if (!stand) return;
  const near = bridge[1];
  game.player.setPose(stand.x, stand.y, stand.z, 0, 0);
  game.player.aimAt(near.x + 0.5, near.y + 0.5, near.z + 0.5);
  game.refreshAim();
  advance(game, 0.3);
  game.player.aimAt(near.x + 0.5, near.y + 0.5, near.z + 0.5);
  game.refreshAim();
  game.run.message = '';
  game.run.messageTime = 0;
}

/**
 * The twist, mid-crumble: the walker stands at the rim long enough for the edge to let go. The
 * nearest cells drop, the blocks are still tumbling below the lip, and the row inland has just
 * armed — amber cages and dark cracks over the cloud sea showing through the gap they left.
 */
function stageTwist(game) {
  game.start();
  const rim = findOuterRim(game);
  if (!rim) return;
  const edge = rim.edge;
  const stand = stanceNear(game, rim, 2, 1) ?? { x: rim.stand.x, y: rim.stand.y, z: rim.stand.z, cell: rim.stand.cell };
  game.player.setPose(stand.x, stand.y, stand.z, 0, 0);
  // Look just past the lip and a little below it: the cracked row sits across the near half of the
  // frame, the edge of the drop crosses the middle and the cloud sea shows past it.
  const look = { x: edge.x + rim.dirX * 0.5 + 0.5, y: edge.y - 1.2, z: edge.z + rim.dirZ * 0.5 + 0.5 };
  game.player.aimAt(look.x, look.y, look.z);
  // One full warning, so the first batch lets go and the next row inland comes up cracked and amber.
  advance(game, CRUMBLE.warnTime);
  // A heartbeat more: the dropped blocks are a block or two down, clear of the lip and still in the
  // frame. Falling is fast here, so a late frame would put them below the picture entirely.
  advance(game, 0.16);
  // Swing a little toward the fresh cracks, and clear the aim: this frame is the fall, not a
  // placement. The outline and the ghost belong to the play shot, and here they cover the gap.
  game.player.aimAt(edge.x + stand.perpX * 2.5 + 0.5, edge.y - 1, edge.z + stand.perpZ * 2.5 + 0.5);
  game.run.target = null;
  game.run.preview = null;
  game.run.message = '';
  game.run.messageTime = 0;
}

/**
 * The fail card: the walker builds a bridge out past the rim, mines a couple of blocks, then steps
 * off into the void. Nothing here sets the fail mode by hand: gravity and the rescue line end the
 * run, and the card prints the numbers it ended on over the isle they shaped.
 */
function stageFail(game) {
  game.start();
  const rim = findOuterRim(game);
  if (!rim) return;
  const edge = rim.edge;
  const bridge = bridgeOut(game, rim.edge, rim.dirX, rim.dirZ, 3);
  if (!bridge) return;
  const last = bridge[bridge.length - 1];

  // A small pit beside the stance, so the run has a score worth reading on the card.
  let mined = 0;
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]]) {
    if (mined >= 2) break;
    const x = rim.stand.cell.x + dx;
    const z = rim.stand.cell.z + dz;
    const y = game.world.topAt(x, z);
    if (y >= 0 && game.digAt(x, y, z)) mined += 1;
  }

  game.player.setPose(rim.stand.x, rim.stand.y, rim.stand.z, 0, 0);
  game.player.aimAt(last.x + 0.5, last.y - 1.1, last.z + 0.5);
  game.refreshAim();
  advance(game, 0.25);
  // Step out past the rim into open sky and let the walker drop.
  const outX = edge.x + rim.dirX * 4;
  const outZ = edge.z + rim.dirZ * 4;
  game.player.teleport(outX + 0.5, edge.y + 1.001, outZ + 0.5);
  for (let i = 0; i < 400 && game.run.mode === MODE_PLAY; i += 1) {
    game.step(STEP, { forward: 0, strafe: 0, jump: false, sprint: false });
  }
}

/** The milestone-1 comparison viewpoint: seed 7, fixed stance and the same look angles. */
function stageBench(game) {
  game.run.mode = MODE_PLAY;
  game.player.setPose(22.5, 18.001, 22.5, -1.2926933813990606, -0.1);
  game.refreshAim();
  game.run.message = '';
  game.run.messageTime = 0;
}

export function stageShot(name, game) {
  game.reset();
  if (name === 'start') {
    stageTitle(game);
    return 0;
  }
  if (name === 'twist' || name === 'end' || name === 'escape') {
    stageTwist(game);
    return 0;
  }
  if (name === 'fail') {
    stageFail(game);
    return 0;
  }
  if (name === 'bench') {
    stageBench(game);
    return 0;
  }
  stagePlay(game);
  return 0;
}
