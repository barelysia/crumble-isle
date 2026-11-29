// Keyboard and mouse for a first-person game: pointer lock for the look, WASD plus Space for the
// body, left click to mine and right click to build. The browser's context menu is swallowed so
// right-click can never interrupt a build. Look deltas and one-shot clicks are queued and taken
// by the frame loop exactly once.

export function createInput(canvas) {
  const held = new Set();
  const look = { x: 0, y: 0 };
  let locked = false;
  let dig = false;
  let place = false;
  let slot = -1;
  let onLock = () => {};

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (/^Digit[1-6]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  window.addEventListener('contextmenu', (event) => event.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      dig = false;
      place = false;
      look.x = 0;
      look.y = 0;
    }
    onLock(locked);
  });
  document.addEventListener('pointerlockerror', () => onLock(false));

  canvas.addEventListener('mousedown', (event) => {
    if (!locked) return;
    if (event.button === 0) dig = true;
    if (event.button === 2) place = true;
    event.preventDefault();
  });

  document.addEventListener('mousemove', (event) => {
    if (!locked) return;
    look.x += event.movementX || 0;
    look.y += event.movementY || 0;
  });

  function requestLock() {
    if (document.pointerLockElement === canvas) return;
    try {
      const pending = canvas.requestPointerLock();
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch {
      // A browser that refuses the lock simply keeps the mouse free; the game still runs.
    }
  }

  /** Mouse movement gathered since the last call, in pixels. */
  function takeLook() {
    const taken = { x: look.x, y: look.y };
    look.x = 0;
    look.y = 0;
    return taken;
  }

  /**
   * The controls for one simulation step. One-shot actions (dig, place, slot) are only handed
   * out when `withActions` is true, so a slow frame with several sub-steps cannot mine twice.
   */
  function poll(withActions = true) {
    const forward = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
    const strafe = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
    const controls = {
      forward,
      strafe,
      jump: held.has('Space'),
      sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
      dig: withActions ? dig : false,
      place: withActions ? place : false,
      slot: withActions ? slot : -1,
    };
    if (withActions) {
      dig = false;
      place = false;
      slot = -1;
    }
    return controls;
  }

  return {
    get locked() {
      return locked;
    },
    setLockHandler(handler) {
      onLock = handler;
    },
    requestLock,
    takeLook,
    poll,
  };
}
