import { unlockAudio } from './audio.js';

// =========================================================================
// TITLE SCREEN: "PLAY NOW" gate (also satisfies browser audio-autoplay rules)
// =========================================================================
const menuState = { started: false };

function isGameStarted() {
  return menuState.started;
}

function initMenu() {
  const overlay = document.getElementById('start-menu');
  const playBtn = document.getElementById('btn-play-now');

  // If the title screen markup is missing, never block the game.
  if (!overlay || !playBtn) {
    menuState.started = true;
    return;
  }

  const startGame = () => {
    if (menuState.started) return;
    menuState.started = true;
    unlockAudio();
    overlay.classList.add('menu-hide');
    setTimeout(() => overlay.remove(), 700);
    window.focus();
  };

  playBtn.addEventListener('click', startGame);
  window.addEventListener('keydown', (e) => {
    if (!menuState.started && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      startGame();
    }
  });

  playBtn.focus({ preventScroll: true });
}

export { initMenu, isGameStarted };
