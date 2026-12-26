// Christmas (snow) or Harmattan (dusty haze). The choice is saved on the device.
const KEY = 'car3d.season';
let value = 'christmas';
try { value = localStorage.getItem(KEY) || 'christmas'; } catch (e) { /* storage blocked */ }

export const HARMATTAN = value === 'harmattan';

export function initSeasonButton() {
  const btn = document.getElementById('btn-season');
  if (!btn) return;
  btn.textContent = HARMATTAN ? 'Season: Harmattan (tap for Christmas)' : 'Season: Christmas (tap for Harmattan)';
  btn.addEventListener('click', () => {
    try { localStorage.setItem(KEY, HARMATTAN ? 'christmas' : 'harmattan'); } catch (e) { return; }
    window.location.reload();
  });
}
