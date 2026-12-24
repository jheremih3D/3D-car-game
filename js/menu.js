import { unlockAudio } from './audio.js?v=10';
import { input } from './core.js?v=10';
import { openGarage } from './garage.js?v=10';

// =========================================================================
// TITLE SCREEN -> GARAGE -> GAME.
// "PLAY NOW" opens the car-selection garage; the game accepts driving input
// only after a car has been chosen (and never while the garage is open).
// =========================================================================
const menuState = { started: false, blocked: false, titleDone: false, photo: false };

function isGameStarted() {
  return menuState.started && !menuState.blocked && !menuState.photo;
}

/** Photo mode freezes driving input (but keeps rendering). */
function setPhotoMode(on) {
  menuState.photo = on;
  if (on) Object.keys(input).forEach((k) => { input[k] = false; });
}

function markStarted() {
  menuState.started = true;
}

/** Blocks driving input (garage open) and releases any held keys so the car doesn't run away. */
function setInputBlocked(blocked) {
  menuState.blocked = blocked;
  if (blocked) {
    Object.keys(input).forEach((k) => { input[k] = false; });
  }
}

function initMenu() {
  const overlay = document.getElementById('start-menu');
  const playBtn = document.getElementById('btn-play-now');

  // If the title screen markup is missing, never block the game.
  if (!overlay || !playBtn) {
    menuState.started = true;
    menuState.titleDone = true;
    return;
  }

  const leaveTitle = () => {
    if (menuState.titleDone) return;
    menuState.titleDone = true;
    unlockAudio();
    overlay.classList.add('menu-hide');
    setTimeout(() => overlay.remove(), 700);
    openGarage({ firstTime: true });
  };

  playBtn.addEventListener('click', leaveTitle);
  window.addEventListener('keydown', (e) => {
    if (!menuState.titleDone && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      leaveTitle();
    }
  });

  playBtn.focus({ preventScroll: true });
}

/** True on the title screen and in the garage: the world should not advance. */
function isDrivingPaused() {
  return !menuState.started || menuState.blocked;
}

/** True while the garage is open: the game pauses its own rendering to save GPU. */
function isInputBlocked() {
  return menuState.blocked;
}

export { initMenu, isGameStarted, isInputBlocked, isDrivingPaused, markStarted, setInputBlocked, setPhotoMode };
