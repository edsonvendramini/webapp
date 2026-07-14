import * as db from '../db.js';
import * as backup from '../backup.js';
import { setTopBar, showBottomNav, escapeHtml, confirmDialog, toast } from '../ui.js';
import { navigate } from '../router.js';

export async function renderBandList(root) {
  showBottomNav(true);
  setTopBar({
    title: 'Bandas',
    actions: [{ label: '&uarr;', title: 'Importar banda', onClick: () => triggerImport(root) }]
  });

  const bands = await db.getBands();
  root.innerHTML = `
    <div class="list">
      ${
        bands
          .map(
            (b) => `
        <div class="list-row" data-id="${b.id}">
          <div class="row-main">
            <div class="row-title">${escapeHtml(b.name)}</div>
            ${b.notes ? `<div class="row-sub">${escapeHtml(b.notes)}</div>` : ''}
          </div>
          <div class="row-actions">
            <button class="icon-btn export-btn" aria-label="Exportar banda">&darr;</button>
            <button class="icon-btn delete-btn" aria-label="Excluir banda">&#128465;</button>
          </div>
        </div>`
          )
          .join('') || '<p class="empty">Nenhuma banda cadastrada.</p>'
      }
    </div>
    <button class="fab" id="add-band" aria-label="Adicionar banda">+</button>
  `;

  root.querySelector('#add-band').onclick = () => navigate('/bands/new');

  root.querySelectorAll('.list-row').forEach((rowEl) => {
    const id = Number(rowEl.dataset.id);
    const band = bands.find((b) => b.id === id);
    rowEl.querySelector('.row-main').onclick = () => navigate(`/bands/${id}`);
    rowEl.querySelector('.export-btn').onclick = async (e) => {
      e.stopPropagation();
      const data = await backup.buildBackup(id);
      backup.downloadBackup(data);
      toast('Banda exportada com sucesso');
    };
    rowEl.querySelector('.delete-btn').onclick = async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog(
        'Excluir banda',
        `Tem certeza que deseja excluir "${band.name}"? Todos os setlists dessa banda também serão excluídos.`
      );
      if (ok) {
        await db.deleteBand(id);
        renderBandList(root);
      }
    };
  });
}

function triggerImport(root) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      const json = await backup.readFileAsJson(file);
      const bandId = await backup.importBackup(json);
      const band = await db.getBand(bandId);
      toast(`Banda "${band.name}" importada/atualizada com sucesso`);
      renderBandList(root);
    } catch (err) {
      toast(`Falha ao importar: ${err.message}`);
    }
  };
  input.click();
}

export async function renderBandEdit(root, params) {
  showBottomNav(false);
  const isNew = params.id === 'new';
  const band = isNew ? { id: null, name: '', notes: '' } : await db.getBand(Number(params.id));

  setTopBar({
    title: isNew ? 'Nova banda' : 'Editar banda',
    onBack: () => navigate('/bands'),
    actions: isNew
      ? []
      : [
          {
            label: '&#128465;',
            title: 'Excluir',
            onClick: async () => {
              const ok = await confirmDialog(
                'Excluir banda',
                'Tem certeza que deseja excluir esta banda? Todos os setlists dessa banda também serão excluídos.'
              );
              if (ok) {
                await db.deleteBand(band.id);
                navigate('/bands');
              }
            }
          }
        ]
  });

  root.innerHTML = `
    <form class="form" id="band-form">
      <label>Nome da banda
        <input type="text" name="name" value="${escapeHtml(band.name)}" required />
      </label>
      <label>Observações (opcional)
        <textarea name="notes" rows="3">${escapeHtml(band.notes || '')}</textarea>
      </label>
      <button type="submit" class="btn-primary">Salvar</button>
    </form>
  `;

  root.querySelector('#band-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = fd.get('name').trim();
    if (!name) return;
    await db.saveBand({
      id: isNew ? undefined : band.id,
      name,
      notes: fd.get('notes').trim() || null
    });
    navigate('/bands');
  };
}
