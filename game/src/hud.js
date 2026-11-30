// The 2D layer over the canvas: the crosshair, the score strip, the hotbar, the rim warning and
// the title, pause and fail cards. The fail card prints the numbers the run ended on, taken from
// the run itself when it opens, so what it shows is what play left behind. It only reads the run;
// game.js owns every number. The two read-outs
// that matter during a build — what the crosshair is on, and whether the cyan ghost will place —
// are echoed as text so the HUD explains the world without the player hunting for them.
import { BLOCKS, HOTBAR } from './config.js';

const hex = (value) => `#${value.toString(16).padStart(6, '0')}`;

export function createHud() {
  const hud = document.getElementById('hud');
  const title = document.getElementById('title');
  const pause = document.getElementById('pause');
  const fail = document.getElementById('fail');
  const mined = document.getElementById('mined');
  const built = document.getElementById('built');
  const sunstone = document.getElementById('sunstone');
  const isle = document.getElementById('isle');
  const failMined = document.getElementById('fail-mined');
  const failBuilt = document.getElementById('fail-built');
  const failSunstone = document.getElementById('fail-sunstone');
  const failIsle = document.getElementById('fail-isle');
  const banner = document.getElementById('banner');
  const bannerTitle = banner.querySelector('b');
  const bannerLine = banner.querySelector('span');
  const toast = document.getElementById('toast');
  const hotbar = document.getElementById('hotbar');
  const held = document.getElementById('held');
  const target = document.getElementById('target');
  const ghost = document.getElementById('ghost');
  const rim = document.getElementById('rim');
  const rimFill = document.getElementById('rim-fill');
  const rimCount = document.getElementById('rim-count');

  const slots = HOTBAR.map((id, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(i + 1);
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = `linear-gradient(180deg, ${hex(BLOCKS[id].top)} 0 42%, ${hex(BLOCKS[id].side)} 42% 100%)`;
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = BLOCKS[id].name;
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = '0';
    slot.append(key, chip, name, count);
    hotbar.append(slot);
    return { id, slot, count };
  });

  let lastToast = '';
  let failFilled = false;

  function update(game) {
    const { run, world } = game;
    mined.textContent = String(run.blocksMined);
    built.textContent = String(run.placed);
    sunstone.textContent = String(run.sunstone);
    isle.textContent = String(world.state.solidCount);

    for (const entry of slots) {
      entry.slot.classList.toggle('selected', entry.id === run.selected);
      entry.count.textContent = String(run.inventory[entry.id] || 0);
    }

    const selectedName = BLOCKS[run.selected].name;
    const carried = run.inventory[run.selected] || 0;
    held.textContent = carried > 0 ? `${selectedName} ×${carried}` : `${selectedName} — empty`;
    held.classList.toggle('empty', carried <= 0);

    target.textContent = run.target ? BLOCKS[world.get(run.target.x, run.target.y, run.target.z)].name : '—';
    ghost.textContent = run.preview ? 'READY' : run.target ? 'BLOCKED' : '—';
    ghost.classList.toggle('ready', Boolean(run.preview));

    rim.classList.toggle('armed', run.warningNear > 0);
    rimFill.style.width = `${Math.round(Math.max(0, Math.min(1, run.warningProgress)) * 100)}%`;
    rimCount.textContent = run.warningNear > 0 ? `${run.warningNear} GIVING WAY` : 'STABLE';

    const warned = run.mode === 'play' && run.warningNear > 0;
    banner.classList.toggle('hidden', !warned);
    if (warned) {
      const seconds = Math.max(0, run.warningTime).toFixed(1);
      banner.classList.toggle('danger', run.warningUnderfoot);
      bannerTitle.textContent = run.warningUnderfoot ? 'THE GROUND UNDER YOU IS CRACKING' : 'THE RIM IS GIVING WAY';
      bannerLine.textContent = run.warningUnderfoot
        ? `it drops in ${seconds}s — move inward now`
        : `step back — the edge drops in ${seconds}s`;
    }

    if (run.messageTime > 0 && run.message) {
      if (run.message !== lastToast) {
        lastToast = run.message;
        toast.textContent = run.message;
        toast.classList.add('show');
      }
    } else if (lastToast) {
      lastToast = '';
      toast.classList.remove('show');
    }
  }

  function showTitle() {
    title.classList.remove('hidden');
    hud.classList.add('hidden');
  }

  function hideTitle() {
    title.classList.add('hidden');
    hud.classList.remove('hidden');
  }

  function showPause() {
    pause.classList.remove('hidden');
  }

  function hidePause() {
    pause.classList.add('hidden');
  }

  /** Open the fail card with the numbers this run ended on; the HUD keeps showing behind it. */
  function showFail(game) {
    if (!failFilled) {
      const { run, world } = game;
      failMined.textContent = String(run.blocksMined);
      failBuilt.textContent = String(run.placed);
      failSunstone.textContent = String(run.sunstone);
      failIsle.textContent = String(world.state.solidCount);
      failFilled = true;
    }
    fail.classList.remove('hidden');
  }

  function hideFail() {
    fail.classList.add('hidden');
    failFilled = false;
  }

  function hideHud() {
    hud.classList.add('hidden');
  }

  return { update, showTitle, hideTitle, showPause, hidePause, showFail, hideFail, hideHud };
}
