// Boot and the one loop: input is read every frame, clicks are applied immediately, the game
// advances in fixed 1/60 s steps and the renderer paints what is there. Title, play and paused
// screens. Pointer lock gives mouse look.
//
// ?seed=N fixes the world. ?shot=start|play|end|bench|escape (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createGame, MODE_PAUSED, MODE_PLAY, MODE_TITLE } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.2; // cap frame spikes so a stalled tab cannot tunnel through a wall
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const game = createGame(createRandom(seed));
const renderer = createRenderer(canvas);
const hud = createHud();
const input = createInput(canvas);

// A live handle for the screenshot runner and the acceptance play-test: no gameplay code reads
// it, and it only exposes objects the page already owns.
window.__crumble = { game, renderer, hud, input, seed };

input.setLockHandler((locked) => {
  if (locked) {
    if (game.run.mode === MODE_TITLE) {
      game.start();
      hud.hideTitle();
    }
    if (game.run.mode === MODE_PAUSED) {
      game.resume();
      hud.hidePause();
    }
  } else {
    if (game.run.mode === MODE_PLAY) {
      game.pause();
      hud.showPause();
    }
  }
});

document.getElementById('start').addEventListener('click', () => input.requestLock());
document.getElementById('resume').addEventListener('click', () => input.requestLock());
canvas.addEventListener('click', () => {
  if (!input.locked) input.requestLock();
});

hud.showTitle();

function runShot(name) {
  stageShot(name, game);
  const title = game.run.mode === MODE_TITLE;
  if (title) hud.showTitle();
  else {
    hud.hideTitle();
    hud.hidePause();
    hud.update(game);
  }
  let painted = 0;
  function paint() {
    renderer.draw(game, STEP, performance.now() / 1000, game.run.mode === MODE_TITLE);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotMode = game.run.mode;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const frameSeconds = Math.min((now - last) / 1000, MAX_FRAME);
    accumulator += frameSeconds;
    last = now;

    const look = input.takeLook();
    if (input.locked && game.run.mode === MODE_PLAY) game.player.look(look.x, look.y);

    const actions = input.takeActions();
    if (game.run.mode === MODE_PLAY) {
      let clicked = false;
      for (const action of actions) {
        if (action.type === 'select') game.act('select', action.slot);
        else if (game.act(action.type)) clicked = true;
      }
      if (clicked) renderer.markDirty();
    }

    if (game.run.mode === MODE_TITLE) hud.showTitle();
    else hud.hideTitle();
    if (game.run.mode === MODE_PAUSED) hud.showPause();
    else hud.hidePause();

    if (game.run.mode === MODE_PLAY) {
      // The same held keys feed every fixed substep; one-shot clicks were already applied above.
      const controls = input.poll();
      while (accumulator >= STEP) {
        const res = game.step(STEP, controls);
        if (res.changed) renderer.markDirty();
        accumulator -= STEP;
      }
      // Keep the outline and ghost glued to the crosshair even on frames with no simulation step.
      game.refreshAim();
    } else {
      accumulator = 0;
    }

    hud.update(game);
    renderer.draw(game, frameSeconds, now / 1000, game.run.mode === MODE_TITLE);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.run.mode === MODE_PLAY) {
      game.pause();
      hud.showPause();
    }
  });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
