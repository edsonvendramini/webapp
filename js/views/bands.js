import * as db from '../db.js';
import * as backup from '../backup.js';
import { setTopBar, showBottomNav, escapeHtml, confirmDialog, toast, bulkBarHtml, setupBulkSelection } from '../ui.js';
import { navigate } from '../router.js';

export async function renderBandList(root) {
  showBottomNav(true);
  setTopBar({
    title: 'Bandas',
    actions: [
      { label: '&#128260;', title: 'Atualizar (sincronizar do GitHub Pages)', onClick: () => triggerUpdate(root) },
      { label: '&#128228;', title: 'Exportar todas as bandas', onClick: () => triggerExportAll() }
    ]
  });

  const bands = await db.getBands();
  root.innerHTML = `
    ${bands.length ? bulkBarHtml() : ''}
    <div class="list">
      ${
        bands
          .map(
            (b) => `
        <div class="list-row" data-id="${b.id}">
          <input type="checkbox" class="row-checkbox" data-id="${b.id}" aria-label="Selecionar ${escapeHtml(b.name)}" />
          <div class="row-main">
            <div class="row-title">${escapeHtml(b.name)}</div>
            ${b.notes ? `<div class="row-sub">${escapeHtml(b.notes)}</div>` : ''}
          </div>
          <div class="row-actions">
            <button class="icon-btn export-btn" aria-label="Exportar banda">&darr;</button>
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
    rowEl.querySelector('.row-main').onclick = () => navigate(`/bands/${id}`);
    rowEl.querySelector('.export-btn').onclick = async (e) => {
      e.stopPropagation();
      const data = await backup.buildBackup(id);
      backup.downloadBackup(data);
      toast('Banda exportada com sucesso');
    };
  });

  setupBulkSelection(root, {
    itemLabel: 'banda',
    onDeleteSelected: async (ids) => {
      for (const id of ids) await db.deleteBand(id);
      renderBandList(root);
    }
  });
}

async function triggerUpdate(root) {
  try {
    const remote = await backup.fetchRemoteBandsBackup();
    const bandIds = await backup.importAllBandsBackup(remote);
    if (bandIds.length === 0) {
      toast('Nenhuma banda encontrada em data/bandas.json');
    } else {
      toast(`${bandIds.length} banda${bandIds.length === 1 ? '' : 's'} sincronizada${bandIds.length === 1 ? '' : 's'} com sucesso`);
    }
    renderBandList(root);
  } catch (err) {
    toast(`Falha ao atualizar: ${err.message}`);
  }
}

async function triggerExportAll() {
  const allBandsBackup = await backup.buildAllBandsBackup();
  if (allBandsBackup.bands.length === 0) {
    toast('Nenhuma banda cadastrada para exportar');
    return;
  }
  backup.downloadAllBandsBackup(allBandsBackup);
  toast('bandas.json gerado — suba esse arquivo em data/bandas.json no repositório');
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
