import './style.css';
import { Game } from './game.js';
import { initUI } from './ui.js';
import { initAudio } from './audio.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__game = game;

async function boot() {
  await game.init();
  initAudio(game);
  initUI(game);
  game.afterUI();
  game.run();
  setTimeout(() => {
    const b = document.getElementById('boot');
    if (b) { b.classList.add('gone'); setTimeout(() => b.remove(), 800); }
  }, 200);
  // Autosave every 20 seconds plus when the tab is hidden or closed.
  setInterval(() => { if (game.state) game.saveGame(true, true); }, 20000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state) game.saveGame(true, true);
  });
  window.addEventListener('pagehide', () => { if (game.state) game.saveGame(true, true); });
}

boot().catch((err) => {
  console.error('Boot failed', err);
  const b = document.getElementById('boot');
  if (b) {
    b.classList.remove('gone');
    b.innerHTML = '<div class="boot-logo">CRIME EMPIRE</div><div class="boot-txt" style="color:#ff6b6b;max-width:80vw;text-align:center">Could not start the 3D engine: ' + (err && err.message ? err.message : String(err)) + '</div>';
  }
});
