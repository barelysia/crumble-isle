// The rules of Crumble Isle: the island, the walker, the loose rim, the blocks carried and the
// score strip's numbers. One step advances the walker, the twist, the block in front of the
// crosshair and the rescue line under the island. Nothing here touches the DOM or WebGL, so the
// whole loop can be played through in a plain Node process.
import { BLOCK, BLOCKS, HOTBAR, STARTING_BLOCKS } from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createCrumble } from './crumble.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';

const WAKE_MESSAGE = 'WASD to walk · the rim crumbles when you come close';

export function createGame(random) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const crumble = createCrumble(world);
  const run = {
    mode: MODE_TITLE,
    time: 0,
    blocksMined: 0,
    placed: 0,
    falls: 0,
    inventory: { ...STARTING_BLOCKS },
    selected: BLOCK.LOAM,
    message: '',
    messageTime: 0,
    warningNear: 0,
    warningTime: 0,
    warningUnderfoot: false,
  };

  const centre = () => ({ x: player.body.x, y: player.body.y + 0.9, z: player.body.z });

  function say(text, seconds = 2.2) {
    run.message = text;
    run.messageTime = seconds;
  }

  function reset() {
    world.generate();
    player.spawn(world.findSpawn());
    crumble.reset();
    Object.assign(run, {
      mode: MODE_TITLE,
      time: 0,
      blocksMined: 0,
      placed: 0,
      falls: 0,
      inventory: { ...STARTING_BLOCKS },
      selected: BLOCK.LOAM,
      message: '',
      messageTime: 0,
      warningNear: 0,
      warningTime: 0,
      warningUnderfoot: false,
    });
  }

  function start() {
    run.mode = MODE_PLAY;
    say(WAKE_MESSAGE, 4.5);
  }

  function pause() {
    if (run.mode === MODE_PLAY) run.mode = MODE_PAUSED;
  }

  function resume() {
    if (run.mode === MODE_PAUSED) run.mode = MODE_PLAY;
  }

  /** Put the walker back on the safest ground near the middle; the island's damage stays. */
  function respawn() {
    player.spawn(world.findSpawn());
    run.falls += 1;
    run.warningNear = 0;
    run.warningUnderfoot = false;
    say(`You fell into the cloud sea — the isle set you down again (${run.falls})`, 3.4);
  }

  /** What the crosshair is on, within reach. */
  function aim() {
    return world.raycast(player.eye(), player.forward(), 5.6);
  }

  function addBlock(id) {
    run.inventory[id] = (run.inventory[id] || 0) + 1;
    run.selected = id;
  }

  function digAt(x, y, z) {
    const id = world.breakBlock(x, y, z);
    if (id === BLOCK.AIR) return false;
    crumble.cancel(x, y, z);
    addBlock(id);
    run.blocksMined += 1;
    say(`+1 ${BLOCKS[id].name}`, 1.1);
    return true;
  }

  function placeAt(x, y, z) {
    if (player.intersectsBlock(x, y, z)) return false;
    const id = run.selected;
    if ((run.inventory[id] || 0) <= 0) return false;
    if (!world.placeBlock(x, y, z, id)) return false;
    run.inventory[id] -= 1;
    run.placed += 1;
    say(`Placed ${BLOCKS[id].name} — yours stays put`, 1.4);
    return true;
  }

  function digAimed() {
    const hit = aim();
    return hit ? digAt(hit.x, hit.y, hit.z) : false;
  }

  function placeAimed() {
    const hit = aim();
    if (!hit) return false;
    return placeAt(hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz);
  }

  /**
   * One step of play. `controls` carries { forward, strafe, jump, sprint, dig, place, slot,
   * lookX, lookY } (look is applied once per frame by the shell). Returns { changed, events }:
   * `changed` means the voxel mesh needs a rebuild.
   */
  function step(dt, controls = {}) {
    if (run.mode !== MODE_PLAY) return { changed: false, events: { started: [], dropped: [] } };
    run.time += dt;
    if (run.messageTime > 0) {
      run.messageTime -= dt;
      if (run.messageTime <= 0) run.message = '';
    }

    if (typeof controls.slot === 'number' && controls.slot >= 0 && controls.slot < HOTBAR.length) {
      run.selected = HOTBAR[controls.slot];
    }

    const walked = player.update(dt, controls);
    const events = crumble.update(dt, centre());
    let changed = events.dropped.length > 0;

    if (controls.dig && digAimed()) changed = true;
    if (controls.place && placeAimed()) changed = true;

    const info = crumble.nearInfo(centre());
    run.warningNear = info.count;
    run.warningTime = info.time;
    run.warningUnderfoot = Boolean(crumble.underfoot({ x: player.body.x, y: player.body.y + 0.05, z: player.body.z }));

    if (walked.fell) respawn();

    return { changed, events };
  }

  reset();
  return {
    world,
    player,
    crumble,
    run,
    reset,
    start,
    pause,
    resume,
    step,
    aim,
    digAt,
    placeAt,
    digAimed,
    placeAimed,
    say,
  };
}
