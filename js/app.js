import { startRouter, registerRoute, navigate } from './router.js';
import { renderBandList, renderBandEdit } from './views/bands.js';
import { renderSongList, renderSongEdit } from './views/songs.js';
import { renderSetlistList, renderSetlistEdit } from './views/setlists.js';
import { renderPerformance } from './views/performance.js';

registerRoute('/bands', renderBandList);
registerRoute('/bands/:id', renderBandEdit);
registerRoute('/songs', renderSongList);
registerRoute('/songs/:id', renderSongEdit);
registerRoute('/setlists', renderSetlistList);
registerRoute('/setlists/:id', renderSetlistEdit);
registerRoute('/performance/:id', renderPerformance);

document.querySelectorAll('#bottom-nav a').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    navigate(a.dataset.route);
  });
});

function updateActiveNav() {
  const path = location.hash.replace(/^#/, '') || '/bands';
  document.querySelectorAll('#bottom-nav a').forEach((a) => {
    a.classList.toggle('active', path === a.dataset.route);
  });
}
window.addEventListener('routechange', updateActiveNav);

startRouter();
updateActiveNav();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  });
}
