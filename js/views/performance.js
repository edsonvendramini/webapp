import * as db from '../db.js';
import * as audio from '../audio.js';
import { setTopBar, showBottomNav, escapeHtml, el } from '../ui.js';
import { navigate } from '../router.js';

export async function renderPerformance(root, params) {
  showBottomNav(false);
  const setlistId = Number(params.id);
  const entries = await db.getSongsForSetlist(setlistId);
  const songs = entries.map((e) => e.song);
  let currentIndex = 0;
  let metronomeRunning = false;
  let metronomeTimer = null;
  let wakeLock = null;

  await audio.loadCustomSoundFromDb();

  setTopBar({
    title: 'Apresentação',
    onBack: () => {
      cleanup();
      navigate('/setlists');
    },
    actions: [{ label: '&#9776;', title: 'Ver todas as músicas', onClick: () => openSongListSheet() }]
  });

  root.innerHTML = `
    <div class="performance">
      <div class="perf-info" id="perf-info"></div>
      <div class="perf-metronome">
        <div class="dots" id="dots">
          ${[0, 1, 2, 3].map(() => '<span class="dot"></span>').join('')}
        </div>
        <button type="button" class="btn-primary" id="metro-toggle">&#9654; Ligar metrônomo</button>
        <div class="click-sound-row">
          <span id="click-sound-label"></span>
          <button type="button" class="icon-btn" id="import-sound-btn" title="Importar som do clique">&uarr;</button>
          <button type="button" class="icon-btn" id="clear-sound-btn" title="Restaurar som padrão" style="display:none">&#10005;</button>
          <input type="file" id="sound-file-input" accept="audio/*" hidden />
        </div>
      </div>
      <div class="perf-nav">
        <button type="button" class="btn-outline" id="prev-btn">&#9664; Anterior</button>
        <button type="button" class="btn-outline" id="next-btn">Próxima &#9654;</button>
      </div>
    </div>
  `;

  const infoEl = root.querySelector('#perf-info');
  const prevBtn = root.querySelector('#prev-btn');
  const nextBtn = root.querySelector('#next-btn');
  const metroBtn = root.querySelector('#metro-toggle');
  const soundLabelEl = root.querySelector('#click-sound-label');
  const clearSoundBtn = root.querySelector('#clear-sound-btn');

  function renderInfo() {
    const song = songs[currentIndex];
    const next = songs[currentIndex + 1];
    if (!song) {
      infoEl.innerHTML = '<p class="empty">Este setlist não possui músicas.</p>';
      return;
    }
    infoEl.innerHTML = `
      <div class="perf-counter">${currentIndex + 1} / ${songs.length}</div>
      <h1 class="perf-title">${escapeHtml(song.nomeMusica)}</h1>
      <div class="perf-artist">${escapeHtml(song.interprete)}</div>
      <div class="perf-bpm">${song.bpm} BPM</div>
      <div class="next-frame">
        ${
          next
            ? `<div class="next-title">Próxima: ${escapeHtml(next.nomeMusica)}</div><div class="next-artist">${escapeHtml(next.interprete)}</div>`
            : '<div class="next-title">Última música do setlist</div>'
        }
      </div>
    `;
  }

  function updateNavButtons() {
    prevBtn.disabled = currentIndex <= 0;
    nextBtn.disabled = currentIndex >= songs.length - 1 || songs.length === 0;
  }

  function setActiveBeat(beat) {
    root.querySelectorAll('#dots .dot').forEach((d, i) => d.classList.toggle('active', i === beat));
  }

  function stopMetronomeUi() {
    if (metronomeTimer) {
      clearInterval(metronomeTimer);
      metronomeTimer = null;
    }
    metronomeRunning = false;
    setActiveBeat(-1);
    metroBtn.innerHTML = '&#9654; Ligar metrônomo';
  }

  function startMetronomeUi() {
    const song = songs[currentIndex];
    if (!song || song.bpm <= 0) return;
    metronomeRunning = true;
    metroBtn.innerHTML = '&#9632; Parar metrônomo';
    const intervalMs = 60000 / song.bpm;
    let beat = 0;
    setActiveBeat(beat);
    audio.playClick();
    metronomeTimer = setInterval(() => {
      beat = (beat + 1) % 4;
      setActiveBeat(beat);
      audio.playClick();
    }, intervalMs);
  }

  function goTo(index) {
    stopMetronomeUi();
    currentIndex = Math.max(0, Math.min(songs.length - 1, index));
    renderInfo();
    updateNavButtons();
  }

  prevBtn.onclick = () => goTo(currentIndex - 1);
  nextBtn.onclick = () => goTo(currentIndex + 1);
  metroBtn.onclick = () => (metronomeRunning ? stopMetronomeUi() : startMetronomeUi());

  function refreshSoundLabel() {
    const hasCustom = audio.hasCustomSound();
    soundLabelEl.textContent = hasCustom ? 'Som do clique: personalizado' : 'Som do clique: padrão';
    clearSoundBtn.style.display = hasCustom ? '' : 'none';
  }
  refreshSoundLabel();

  const soundFileInput = root.querySelector('#sound-file-input');
  root.querySelector('#import-sound-btn').onclick = () => soundFileInput.click();
  soundFileInput.onchange = async () => {
    const file = soundFileInput.files[0];
    soundFileInput.value = '';
    if (!file) return;
    try {
      await audio.setCustomSound(file);
    } catch (err) {
      alert(`Falha ao importar som: ${err.message}`);
    }
    refreshSoundLabel();
  };
  clearSoundBtn.onclick = async () => {
    await audio.clearCustomSound();
    refreshSoundLabel();
  };

  function openSongListSheet() {
    const overlay = el(`
      <div class="modal-overlay">
        <div class="modal sheet">
          <h3>Músicas do setlist</h3>
          <div class="modal-list">
            ${songs
              .map(
                (s, i) => `
              <div class="list-row picker-row ${i === currentIndex ? 'current' : ''}" data-index="${i}">
                <div class="row-main">
                  <div class="row-title">${i + 1}. ${escapeHtml(s.nomeMusica)}</div>
                  <div class="row-sub">${escapeHtml(s.interprete)} &bull; ${s.bpm} BPM</div>
                </div>
              </div>`
              )
              .join('')}
          </div>
          <button type="button" class="btn-text" id="close-sheet">Fechar</button>
        </div>
      </div>
    `);
    document.body.appendChild(overlay);
    overlay.querySelector('#close-sheet').onclick = () => overlay.remove();
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
    overlay.querySelectorAll('.picker-row').forEach((row) => {
      row.onclick = () => {
        goTo(Number(row.dataset.index));
        overlay.remove();
      };
    });
  }

  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) {
        wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (err) {
      /* wake lock unavailable/denied — app still works, screen may just dim */
    }
  }
  function releaseWakeLock() {
    if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
  }
  function handleVisibility() {
    if (document.visibilityState === 'visible' && !wakeLock) requestWakeLock();
  }

  document.addEventListener('visibilitychange', handleVisibility);
  requestWakeLock();

  renderInfo();
  updateNavButtons();

  function cleanup() {
    stopMetronomeUi();
    releaseWakeLock();
    document.removeEventListener('visibilitychange', handleVisibility);
  }

  return cleanup;
}
