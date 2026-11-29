// Screenshot scenes behind ?shot=start|play|end|bench|escape. Each starts a fresh island from the
// URL's seed and settles a representative frame; nothing here is network-related and none of it
// runs in a normal session. `bench` reproduces the milestone-1 comparison viewpoint exactly.
import { BLOCK, STEP } from './config.js';
import { MODE_PLAY, MODE_TITLE } from './game.js';

function advance(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    game.step(STEP, { forward: 0, strafe: 0, jump: false, sprint: false });
  }
}

/** The title card: the renderer keeps its slow orbit over the island. */
function stageTitle(game) {
  game.run.mode = MODE_TITLE;
}

/** Gameplay: stand back from a tall trunk, outline the wood and show the cyan ghost on its side. */
function stagePlay(game) {
  game.start();
  game.run.message = '';
  const view = game.world.findTreeView(3.6);
  if (!view) return;
  game.player.setPose(view.stand.x, view.stand.y, view.stand.z, 0, 0);
  game.player.aimAt(view.tree.x + 0.5, view.tree.y + 2.2, view.tree.z + 0.5);
  game.refreshAim();
  // A short settle lets the body find the ground and the HUD toast clear.
  advance(game, 0.12);
  game.run.message = '';
  game.refreshAim();
}

/**
 * The finale frame: a two-block loam bridge the player built out past the rim, seen from the far
 * end while the natural block beside it cracks amber. The bridge is real: it was placed through
 * the same inventory and support checks a click uses, so standing on it is not a camera trick.
 */
function stageEnd(game) {
  game.start();
  game.run.message = '';
  const rim = game.world.findRim();
  if (!rim) return;
  const edge = rim.edge;
  game.run.selected = BLOCK.LOAM;
  // Build out through an open side of the rim block, not toward more terrain.
  let first = null;
  let last = null;
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [sx, sz] of sides) {
    if (!first) {
      if (game.world.get(edge.x + sx, edge.y, edge.z + sz) !== BLOCK.AIR) continue;
      for (let k = 1; k <= 2; k += 1) {
        const x = edge.x + sx * k;
        const z = edge.z + sz * k;
        if (!game.placeAt(x, edge.y, z)) break;
        if (!first) first = { x, y: edge.y, z };
        last = { x, y: edge.y, z };
      }
    }
  }
  if (!first || !last) return;
  // Stand close, inland and a little to one side, so the bridge runs away past the cracked natural
  // block instead of being hidden under the camera. Aim over the near rim at the bridge's far end.
  const dirX = Math.sign(first.x - edge.x) || 1;
  const dirZ = Math.sign(first.z - edge.z) || 0;
  const perpX = -dirZ;
  const perpZ = dirX;
  let cameraSpot = { x: rim.stand.x, z: rim.stand.z };
  let cameraY = rim.stand.y;
  for (const side of [1.4, -1.4, 2, -2]) {
    const x = Math.round(edge.x + 0.5 - dirX * 1.6 + perpX * side);
    const z = Math.round(edge.z + 0.5 - dirZ * 1.6 + perpZ * side);
    const y = game.world.topAt(x, z);
    if (y < edge.y - 1 || game.world.isEdge(x, y, z)) continue;
    if (game.world.solid(x, y + 1, z) || game.world.solid(x, y + 2, z)) continue;
    cameraSpot = { x: x + 0.5, z: z + 0.5 };
    cameraY = y + 1.001;
    break;
  }
  const aimX = last.x + 0.5;
  const aimZ = last.z + 0.5;
  game.player.setPose(cameraSpot.x, cameraY, cameraSpot.z, 0, 0);
  game.player.aimAt(aimX, edge.y + 1.02, aimZ);
  game.refreshAim();
  advance(game, 0.95);
  game.player.aimAt(aimX, edge.y + 1.02, aimZ);
  game.refreshAim();
  game.run.message = '';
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
  if (name === 'end' || name === 'escape') {
    stageEnd(game);
    return 0;
  }
  if (name === 'bench') {
    stageBench(game);
    return 0;
  }
  stagePlay(game);
  return 0;
}
