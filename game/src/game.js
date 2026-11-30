// The rules of Crumble Isle: the island, the walker, the loose rim, the blocks carried and the
// score strip's numbers. One step advances the walker and the twist; a walker who drops past the
// rescue line ends the run on the fail card, and restart() grows a fresh isle for the next one.
// Clicks are applied the moment they arrive through act(), so a valid click never waits
// for a simulation step. The same aim pass decides the mining outline and the placement ghost,
// which means the preview and the placement cannot disagree. Nothing here touches the DOM or
// WebGL, so the whole loop can be played through in a plain Node process.
import { BLOCK, BLOCKS, HOTBAR, PLAYER, STARTING_BLOCKS } from './config.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createCrumble } from './crumble.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_FAIL = 'fail';

const WAKE_MESSAGE = 'WASD to walk · the rim cracks before it crumbles';

export function createGame(random) {
  const world = createWorld(random);
  const player = createPlayer(world);
  const crumble = createCrumble(world);
  const run = {
    mode: MODE_TITLE,
    time: 0,
    blocksMined: 0,
    placed: 0,
    sunstone: 0,
    inventory: { ...STARTING_BLOCKS },
    selected: BLOCK.LOAM,
    message: '',
    messageTime: 0,
    warningNear: 0,
    warningTime: 0,
    warningProgress: 0,
    warningUnderfoot: false,
    target: null,
    preview: null,
    // The pick's swing: render.js watches handSerial for a value it has not seen, so the tool
    // swings once per click and never once per frame.
    handSerial: 0,
    handKind: '',
    lastAction: '',
    lastSafe: null,
  };

  const centre = () => ({ x: player.body.x, y: player.body.y + 0.9, z: player.body.z });

  function say(text, seconds = 2.2) {
    run.message = text;
    run.messageTime = seconds;
  }

  function clearAim() {
    run.target = null;
    run.preview = null;
  }

  /** The cells the player's body would occupy for a placement at x,y,z. */
  function blockedByPlayer(x, y, z) {
    return player.intersectsBlock(x, y, z);
  }

  /** Is at least one face of this empty cell backed by a solid block? */
  function supported(x, y, z) {
    return (
      world.solid(x + 1, y, z) || world.solid(x - 1, y, z) ||
      world.solid(x, y + 1, z) || world.solid(x, y - 1, z) ||
      world.solid(x, y, z + 1) || world.solid(x, y, z - 1)
    );
  }

  /**
   * The one placement check both the ghost and the click use: empty cell, inside the grid,
   * touching a solid face, carrying the selected block, and clear of the walker's body.
   */
  function canPlaceAt(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= world.width || y >= world.height || z >= world.depth) return false;
    if (world.get(x, y, z) !== BLOCK.AIR) return false;
    if ((run.inventory[run.selected] || 0) <= 0) return false;
    if (blockedByPlayer(x, y, z)) return false;
    return supported(x, y, z);
  }

  /** Refresh the block under the crosshair and the cell a click would fill. */
  function refreshAim() {
    const hit = world.raycast(player.eye(), player.forward(), PLAYER.reach);
    run.target = hit ? { x: hit.x, y: hit.y, z: hit.z, nx: hit.nx, ny: hit.ny, nz: hit.nz, distance: hit.distance } : null;
    let preview = null;
    if (hit) {
      const x = hit.x + hit.nx;
      const y = hit.y + hit.ny;
      const z = hit.z + hit.nz;
      if (canPlaceAt(x, y, z)) preview = { x, y, z, nx: hit.nx, ny: hit.ny, nz: hit.nz, id: run.selected };
    }
    run.preview = preview;
    return { target: run.target, preview: run.preview };
  }

  function selectSlot(slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= HOTBAR.length) return false;
    run.selected = HOTBAR[slot];
    refreshAim();
    return true;
  }

  function swing(kind) {
    run.handSerial += 1;
    run.handKind = kind;
    run.lastAction = kind;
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
      sunstone: 0,
      inventory: { ...STARTING_BLOCKS },
      selected: BLOCK.LOAM,
      message: '',
      messageTime: 0,
      warningNear: 0,
      warningTime: 0,
      warningProgress: 0,
      warningUnderfoot: false,
      target: null,
      preview: null,
      handSerial: 0,
      handKind: '',
      lastAction: '',
      lastSafe: null,
    });
  }

  function start() {
    run.mode = MODE_PLAY;
    refreshAim();
    say(WAKE_MESSAGE, 4.5);
  }

  function pause() {
    if (run.mode === MODE_PLAY) run.mode = MODE_PAUSED;
  }

  function resume() {
    if (run.mode === MODE_PAUSED) run.mode = MODE_PLAY;
  }

  /**
   * End the run: the walker left the island and the cloud sea has them. The isle is left exactly
   * as they shaped it behind the fail card, and RESTART builds a new one. The camera is set back
   * on the last ground the walker stood on, looking where they fell from, so the card opens over
   * the island rather than over open sky.
   */
  function fail() {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_FAIL;
    if (run.lastSafe) {
      player.setPose(run.lastSafe.x, run.lastSafe.y, run.lastSafe.z, run.lastSafe.yaw, run.lastSafe.pitch);
    }
    run.warningNear = 0;
    run.warningTime = 0;
    run.warningProgress = 0;
    run.warningUnderfoot = false;
    run.message = '';
    run.messageTime = 0;
    clearAim();
  }

  /** A fresh isle and a fresh run, straight into play — the fail card's RESTART. */
  function restart() {
    reset();
    start();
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
    if (id === BLOCK.SUNSTONE) run.sunstone += 1;
    say(`+1 ${BLOCKS[id].name}`, 1.1);
    return true;
  }

  function placeAt(x, y, z) {
    if (!canPlaceAt(x, y, z)) return false;
    const id = run.selected;
    if (!world.placeBlock(x, y, z, id)) return false;
    run.inventory[id] -= 1;
    run.placed += 1;
    say(`Placed ${BLOCKS[id].name} — yours stays put`, 1.4);
    return true;
  }

  function digAimed() {
    refreshAim();
    const hit = run.target;
    if (!hit) return false;
    return digAt(hit.x, hit.y, hit.z);
  }

  function placeAimed() {
    refreshAim();
    const cell = run.preview;
    if (!cell) return false;
    return placeAt(cell.x, cell.y, cell.z);
  }

  /**
   * Apply a click the moment it arrives. One action changes at most one block. Returns true
   * when the voxel mesh changed. `act('select', slot)` changes the held block instead.
   */
  function act(action, slot = -1) {
    if (run.mode !== MODE_PLAY) return false;
    if (action === 'select') {
      selectSlot(slot);
      return false;
    }
    if (action !== 'dig' && action !== 'place') return false;
    refreshAim();
    if (action === 'dig') {
      const hit = run.target;
      if (!hit) return false;
      if (!digAt(hit.x, hit.y, hit.z)) return false;
      swing('mine');
      refreshAim();
      return true;
    }
    const cell = run.preview;
    if (!cell) return false;
    if (!placeAt(cell.x, cell.y, cell.z)) return false;
    swing('place');
    refreshAim();
    return true;
  }

  /**
   * One step of play. `controls` carries { forward, strafe, jump, sprint } (look is applied once
   * per frame by the shell). Returns { changed, events }: `changed` means the voxel mesh needs a
   * rebuild. Clicks never go through here — act() handles them immediately.
   */
  function step(dt, controls = {}) {
    if (run.mode !== MODE_PLAY) return { changed: false, events: { started: [], dropped: [] } };
    run.time += dt;
    if (run.messageTime > 0) {
      run.messageTime -= dt;
      if (run.messageTime <= 0) run.message = '';
    }

    const walked = player.update(dt, controls);
    if (player.body.onGround) {
      run.lastSafe = { x: player.body.x, y: player.body.y, z: player.body.z, yaw: player.body.yaw, pitch: player.body.pitch };
    }
    const events = crumble.update(dt, centre());
    const changed = events.dropped.length > 0;

    const info = crumble.nearInfo(centre());
    run.warningNear = info.count;
    run.warningTime = info.time;
    run.warningProgress = info.progress;
    run.warningUnderfoot = Boolean(crumble.underfoot({ x: player.body.x, y: player.body.y + 0.05, z: player.body.z }));

    if (walked.fell) fail();
    refreshAim();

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
    restart,
    fail,
    pause,
    resume,
    step,
    act,
    aim: refreshAim,
    refreshAim,
    selectSlot,
    canPlaceAt,
    digAt,
    placeAt,
    digAimed,
    placeAimed,
    say,
  };
}
