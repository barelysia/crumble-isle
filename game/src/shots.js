// Screenshot scenes behind ?shot=start|play|end. Each starts a fresh world from the seed and
// settles the camera on a representative frame, setting nothing network-related.
import { STEP } from './config.js';
import { MODE_PLAY, MODE_TITLE } from './game.js';

export function stageShot(name, game) {
  game.reset();
  if (name !== 'play' && name !== 'end') {
    game.run.mode = MODE_TITLE;
    return 0;
  }
  game.run.mode = MODE_PLAY;
  // Walk a few steps so the camera leaves the spawn and shows the island and rim.
  for (let i = 0; i < 60; i += 1) game.step(STEP, { forward: 1, strafe: 0, jump: false, sprint: false, dig: false, place: false, slot: -1 });
  if (name === 'end') {
    // Step toward the rim so a warning is visible in the frame.
    for (let i = 0; i < 40; i += 1) game.step(STEP, { forward: 1, strafe: 0, jump: false, sprint: false, dig: false, place: false, slot: -1 });
  }
  return 0;
}