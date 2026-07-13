import * as db from '../db.js';
import { setTopBar, showBottomNav, escapeHtml, confirmDialog } from '../ui.js';
import { navigate } from '../router.js';

export async function renderSongList(root) {
  showBottomNav(true);
  setTopBar({ title: 'Músicas' });

  const songs = await db.getSongs();
  root.innerHTML = `
    <div class="list">
      ${
        songs
          .map(
            (s) => `
        <div class="list-row" data-id="${s.id}">
          <div class="row-main">
            <div class="row-title">${escapeHtml(s.nomeMusica)}</div>
            <div class="row-sub">${escapeHtml(s.interprete)} &bull; ${s.bpm} BPM</div>
          </div>
          <div class="row-actions">
            <button class="icon-btn delete-btn" aria-label="Excluir música">&#128465;</button>
          </div>
        </div>`
          )
          .join('') || '<p class="empty">Nenhuma música cadastrada.</p>'
      }
    </div>
    <button class="fab" id="add-song" aria-label="Adicionar música">+</button>
  `;

  root.querySelector('#add-song').onclick = () => navigate('/songs/new');

  root.querySelectorAll('.list-row').forEach((rowEl) => {
    const id = Number(rowEl.dataset.id);
    const song = songs.find((s) => s.id === id);
    rowEl.querySelector('.row-main').onclick = () => navigate(`/songs/${id}`);
    rowEl.querySelector('.delete-btn').onclick = async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog(
        'Excluir música',
        `Tem certeza que deseja excluir "${song.nomeMusica}"? Ela será removida de todos os setlists.`
      );
      if (ok) {
        await db.deleteSong(id);
        renderSongList(root);
      }
    };
  });
}

export async function renderSongEdit(root, params) {
  showBottomNav(false);
  const isNew = params.id === 'new';
  const song = isNew ? { id: null, interprete: '', nomeMusica: '', bpm: '' } : await db.getSong(Number(params.id));

  setTopBar({
    title: isNew ? 'Nova música' : 'Editar música',
    onBack: () => navigate('/songs'),
    actions: isNew
      ? []
      : [
          {
            label: '&#128465;',
            title: 'Excluir',
            onClick: async () => {
              const ok = await confirmDialog(
                'Excluir música',
                'Tem certeza que deseja excluir esta música? Ela será removida de todos os setlists.'
              );
              if (ok) {
                await db.deleteSong(song.id);
                navigate('/songs');
              }
            }
          }
        ]
  });

  root.innerHTML = `
    <form class="form" id="song-form">
      <label>Intérprete
        <input type="text" name="interprete" value="${escapeHtml(song.interprete)}" required />
      </label>
      <label>Nome da música
        <input type="text" name="nomeMusica" value="${escapeHtml(song.nomeMusica)}" required />
      </label>
      <label>BPM
        <input type="number" name="bpm" min="1" step="1" value="${song.bpm || ''}" required />
      </label>
      <button type="submit" class="btn-primary">Salvar</button>
    </form>
  `;

  root.querySelector('#song-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const interprete = fd.get('interprete').trim();
    const nomeMusica = fd.get('nomeMusica').trim();
    const bpm = parseInt(fd.get('bpm'), 10);
    if (!interprete || !nomeMusica || !bpm || bpm <= 0) return;
    await db.saveSong({
      id: isNew ? undefined : song.id,
      interprete,
      nomeMusica,
      bpm
    });
    navigate('/songs');
  };
}
