import * as db from '../db.js';
import { setTopBar, showBottomNav, escapeHtml, confirmDialog, el } from '../ui.js';
import { navigate } from '../router.js';

export async function renderSetlistList(root) {
  showBottomNav(true);
  setTopBar({ title: 'Setlists' });

  const [setlists, bands] = await Promise.all([db.getSetlists(), db.getBands()]);
  const bandName = Object.fromEntries(bands.map((b) => [b.id, b.name]));

  root.innerHTML = `
    <div class="list">
      ${
        setlists
          .map(
            (sl) => `
        <div class="list-row" data-id="${sl.id}">
          <div class="row-main">
            <div class="row-title">${escapeHtml(sl.name)}</div>
            <div class="row-sub">${escapeHtml(bandName[sl.bandId] || '—')}</div>
          </div>
          <div class="row-actions">
            <button class="icon-btn play-btn" aria-label="Iniciar apresentação">&#9654;</button>
            <button class="icon-btn delete-btn" aria-label="Excluir setlist">&#128465;</button>
          </div>
        </div>`
          )
          .join('') || '<p class="empty">Nenhum setlist cadastrado.</p>'
      }
    </div>
    <button class="fab" id="add-setlist" aria-label="Adicionar setlist">+</button>
  `;

  root.querySelector('#add-setlist').onclick = () => navigate('/setlists/new');

  root.querySelectorAll('.list-row').forEach((rowEl) => {
    const id = Number(rowEl.dataset.id);
    const sl = setlists.find((s) => s.id === id);
    rowEl.querySelector('.row-main').onclick = () => navigate(`/setlists/${id}`);
    rowEl.querySelector('.play-btn').onclick = (e) => {
      e.stopPropagation();
      navigate(`/performance/${id}`);
    };
    rowEl.querySelector('.delete-btn').onclick = async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog('Excluir setlist', `Tem certeza que deseja excluir "${sl.name}"?`);
      if (ok) {
        await db.deleteSetlist(id);
        renderSetlistList(root);
      }
    };
  });
}

export async function renderSetlistEdit(root, params) {
  showBottomNav(false);
  const isNew = params.id === 'new';
  const setlist = isNew ? { id: null, name: '', notes: '', bandId: null } : await db.getSetlist(Number(params.id));
  const bands = await db.getBands();
  const allSongs = await db.getSongs();
  const songsInSetlist = isNew ? [] : (await db.getSongsForSetlist(setlist.id)).map((e) => e.song);

  setTopBar({
    title: isNew ? 'Novo setlist' : 'Editar setlist',
    onBack: () => navigate('/setlists'),
    actions: isNew
      ? []
      : [
          {
            label: '&#128465;',
            title: 'Excluir',
            onClick: async () => {
              const ok = await confirmDialog('Excluir setlist', 'Tem certeza que deseja excluir este setlist?');
              if (ok) {
                await db.deleteSetlist(setlist.id);
                navigate('/setlists');
              }
            }
          }
        ]
  });

  root.innerHTML = `
    <form class="form" id="setlist-form">
      <label>Nome do setlist
        <input type="text" name="name" value="${escapeHtml(setlist.name)}" required />
      </label>
      <label>Banda
        <select name="bandId" required>
          <option value="" disabled ${setlist.bandId ? '' : 'selected'}>Selecione...</option>
          ${bands
            .map(
              (b) =>
                `<option value="${b.id}" ${b.id === setlist.bandId ? 'selected' : ''}>${escapeHtml(b.name)}</option>`
            )
            .join('')}
        </select>
      </label>
      <label>Observações (opcional)
        <textarea name="notes" rows="3">${escapeHtml(setlist.notes || '')}</textarea>
      </label>
      <div class="section-header">
        <span id="song-count">Músicas (${songsInSetlist.length})</span>
        <button type="button" class="btn-outline" id="add-song-btn">+ Adicionar música</button>
      </div>
      <div id="song-list" class="reorder-list"></div>
      <button type="submit" class="btn-primary">Salvar</button>
    </form>
  `;

  const listContainer = root.querySelector('#song-list');
  const countEl = root.querySelector('#song-count');

  function refreshCount() {
    countEl.textContent = `Músicas (${songsInSetlist.length})`;
  }

  function refreshList() {
    refreshCount();
    renderReorderableList(listContainer, songsInSetlist, refreshCount);
  }
  refreshList();

  root.querySelector('#add-song-btn').onclick = () => {
    const available = allSongs.filter((s) => !songsInSetlist.some((x) => x.id === s.id));
    openSongPicker(available, (song) => {
      songsInSetlist.push(song);
      refreshList();
    });
  };

  root.querySelector('#setlist-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = fd.get('name').trim();
    const bandId = Number(fd.get('bandId'));
    if (!name || !bandId) return;
    const id = await db.saveSetlist({
      id: isNew ? undefined : setlist.id,
      name,
      bandId,
      notes: fd.get('notes').trim() || null
    });
    await db.replaceSetlistSongs(id, songsInSetlist.map((s) => s.id));
    navigate('/setlists');
  };
}

function renderReorderableList(container, songs, onChange) {
  container.innerHTML = songs
    .map(
      (s, i) => `
    <div class="song-row" data-index="${i}">
      <span class="drag-handle" aria-label="Arrastar para reordenar">&#9776;</span>
      <div class="song-info">
        <div class="song-title">${i + 1}. ${escapeHtml(s.nomeMusica)}</div>
        <div class="song-sub">${escapeHtml(s.interprete)} &bull; ${s.bpm} BPM</div>
      </div>
      <button type="button" class="icon-btn remove-btn" aria-label="Remover">&#10005;</button>
    </div>`
    )
    .join('');

  container.querySelectorAll('.remove-btn').forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.closest('.song-row').dataset.index);
      songs.splice(idx, 1);
      renderReorderableList(container, songs, onChange);
      onChange();
    };
  });

  container.querySelectorAll('.drag-handle').forEach((handle) => {
    handle.addEventListener('pointerdown', (e) => startDrag(e, handle));
  });

  function startDrag(e, handle) {
    const rowEl = handle.closest('.song-row');
    let index = Number(rowEl.dataset.index);
    const rowHeight = rowEl.offsetHeight;
    let startY = e.clientY;
    let offset = 0;
    rowEl.classList.add('dragging');
    handle.setPointerCapture(e.pointerId);

    function onMove(ev) {
      offset = ev.clientY - startY;
      rowEl.style.transform = `translateY(${offset}px)`;
      if (offset > rowHeight / 2 && index < songs.length - 1) {
        const sibling = rowEl.nextElementSibling;
        container.insertBefore(sibling, rowEl);
        [songs[index], songs[index + 1]] = [songs[index + 1], songs[index]];
        index += 1;
        startY += rowHeight;
        offset -= rowHeight;
      } else if (offset < -rowHeight / 2 && index > 0) {
        const sibling = rowEl.previousElementSibling;
        container.insertBefore(rowEl, sibling);
        [songs[index], songs[index - 1]] = [songs[index - 1], songs[index]];
        index -= 1;
        startY -= rowHeight;
        offset += rowHeight;
      }
    }

    function onUp() {
      handle.releasePointerCapture(e.pointerId);
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      rowEl.classList.remove('dragging');
      rowEl.style.transform = '';
      renderReorderableList(container, songs, onChange);
    }

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  }
}

function openSongPicker(songs, onPick) {
  const overlay = el(`
    <div class="modal-overlay">
      <div class="modal">
        <h3>Adicionar música</h3>
        <div class="modal-list">
          ${
            songs.length
              ? songs
                  .map(
                    (s) => `
              <div class="list-row picker-row" data-id="${s.id}">
                <div class="row-main">
                  <div class="row-title">${escapeHtml(s.nomeMusica)}</div>
                  <div class="row-sub">${escapeHtml(s.interprete)} &bull; ${s.bpm} BPM</div>
                </div>
              </div>`
                  )
                  .join('')
              : '<p class="empty">Todas as músicas cadastradas já estão neste setlist.</p>'
          }
        </div>
        <button type="button" class="btn-text" id="close-picker">Fechar</button>
      </div>
    </div>
  `);
  document.body.appendChild(overlay);
  overlay.querySelector('#close-picker').onclick = () => overlay.remove();
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });
  overlay.querySelectorAll('.picker-row').forEach((row) => {
    row.onclick = () => {
      const id = Number(row.dataset.id);
      const song = songs.find((s) => s.id === id);
      onPick(song);
      overlay.remove();
    };
  });
}
