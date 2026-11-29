// The 2D layer over the canvas: the crosshair, the score strip, the hotbar, the rim warning and
// the title and pause cards. It only reads the run; game.js owns every number.
import { BLOCKS, HOTBAR } from './config.js';

const hex = (value) => `#${value.toString(16).padStart(6, '0')}`;

export function createHud() {
  const hud = document.getElementById('hud');
  const title = document.getElementById('title');
  const pause = document.getElementById('pause');
  const mined = document.getElementById('mined');
  const built = document.getElementById('built');
  const falls = document.getElementById('falls');
  const isle = document.getElementById('isle');
  const banner = document.getElementById('banner');
  const bannerTitle = banner.querySelector('b');
  const bannerLine = banner.querySelector('span');
  const toast = document.getElementById('toast');
  const hotbar = document.getElementById('hotbar');

  const slots = HOTBAR.map((id, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(i + 1);
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = hex(BLOCKS[id].top);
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
  let toastTimer = 0;

  function update(game) {
    const { run, world } = game;
    mined.textContent = String(run.blocksMined);
    built.textContent = String(run.placed);
    falls.textContent = String(run.falls);
    isle.textContent = String(world.state.solidCount);

    for (const entry of slots) {
      entry.slot.classList.toggle('selected', entry.id === run.selected);
      entry.count.textContent = String(run.inventory[entry.id] || 0);
    }

    const warned = run.mode === 'play' && run.warningNear > 0;
    banner.classList.toggle('hidden', !warned);
    if (warned) {
      const seconds = Math.max(0, run.warningTime).toFixed(1);
      banner.classList.toggle('danger', run.warningUnderfoot);
      bannerTitle.textContent = run.warningUnderfoot ? 'THE GROUND UNDER YOU IS CRUMBLING' : 'THE RIM IS GIVING WAY';
      bannerLine.textContent = run.warningUnderfoot
        ? `it drops in ${seconds}s — move inward now`
        : `step back — the edge drops in ${seconds}s`;
    }

    if (run.messageTime > 0 && run.message) {
      if (run.message !== lastToast) {
        lastToast = run.message;
        toast.textContent = run.message;
        toast.classList.add('show');
        toastTimer = run.messageTime;
      }
    } else if (toastTimer > 0 || lastToast) {
      toastTimer = 0;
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

  function hideHud() {
    hud.classList.add('hidden');
  }

  return { update, showTitle, hideTitle, showPause, hidePause, hideHud };
}
