// Keyboard and mouse for a first-person game: pointer lock for the look, WASD plus Space for the
// body, left click to mine and right click to build. Clicks go into a small queue the frame loop
// drains the moment it runs, so a click is never swallowed by a frame that happens to contain no
// fixed simulation step; each press is one action. The browser's context menu is swallowed so
// right-click can never interrupt a build. Look deltas are gathered the same way.
export function createInput(canvas) {
  const held = new Set();
  const actions = [];
  const look = { x: 0, y: 0 };
  let locked = false;
  let onLock = () => {};

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (/^Digit[1-6]$/.test(event.code) && !event.repeat) {
      actions.push({ type: 'select', slot: Number(event.code.slice(5)) - 1 });
    }
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    actions.length = 0;
  });

  window.addEventListener('contextmenu', (event) => event.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      look.x = 0;
      look.y = 0;
      actions.length = 0;
    }
    onLock(locked);
  });
  // A refused lock is a normal state, not a fault: the shell keeps the game running with a free
  // mouse, and the card's own button is still clickable.
  document.addEventListener('pointerlockerror', () => onLock(false));

  canvas.addEventListener('mousedown', (event) => {
    if (!locked) return;
    if (event.button === 0) actions.push({ type: 'dig' });
    if (event.button === 2) actions.push({ type: 'place' });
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

  /** Give the mouse back, so a card's button can be clicked (the fail card's RESTART). */
  function releaseLock() {
    if (document.pointerLockElement !== canvas) return;
    if (typeof document.exitPointerLock === 'function') document.exitPointerLock();
  }

  /** Mouse movement gathered since the last call, in pixels. */
  function takeLook() {
    const taken = { x: look.x, y: look.y };
    look.x = 0;
    look.y = 0;
    return taken;
  }

  /** Every click and slot press since the last drain, in the order they happened. */
  function takeActions() {
    if (actions.length === 0) return [];
    return actions.splice(0, actions.length);
  }

  /** The held movement keys for one simulation step. */
  function poll() {
    return {
      forward: (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0),
      strafe: (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0),
      jump: held.has('Space'),
      sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
    };
  }

  return {
    get locked() {
      return locked;
    },
    setLockHandler(handler) {
      onLock = handler;
    },
    requestLock,
    releaseLock,
    takeLook,
    takeActions,
    poll,
  };
}
