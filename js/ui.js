export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function escapeHtml(str) {
  return String(str ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

export function setTopBar({ title, onBack, actions = [] }) {
  const bar = document.getElementById('topbar');
  bar.innerHTML = `
    <div class="topbar-inner">
      ${onBack ? '<button class="icon-btn back-btn" aria-label="Voltar">&larr;</button>' : '<span class="icon-btn-spacer"></span>'}
      <h2 class="topbar-title">${escapeHtml(title)}</h2>
      <div class="topbar-actions">
        ${actions
          .map(
            (a, i) =>
              `<button class="icon-btn" data-action-index="${i}" title="${escapeHtml(a.title || '')}" aria-label="${escapeHtml(a.title || '')}">${a.label}</button>`
          )
          .join('')}
      </div>
    </div>
  `;
  if (onBack) bar.querySelector('.back-btn').onclick = onBack;
  actions.forEach((a, i) => {
    bar.querySelector(`[data-action-index="${i}"]`).onclick = a.onClick;
  });
}

export function showBottomNav(show) {
  document.getElementById('bottom-nav').style.display = show ? '' : 'none';
}

export function confirmDialog(title, message) {
  return new Promise((resolve) => {
    const overlay = el(`
      <div class="modal-overlay">
        <div class="modal">
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(message)}</p>
          <div class="modal-actions">
            <button class="btn-text" id="cancel-btn">Cancelar</button>
            <button class="btn-danger" id="confirm-btn">Excluir</button>
          </div>
        </div>
      </div>
    `);
    document.body.appendChild(overlay);
    overlay.querySelector('#cancel-btn').onclick = () => {
      overlay.remove();
      resolve(false);
    };
    overlay.querySelector('#confirm-btn').onclick = () => {
      overlay.remove();
      resolve(true);
    };
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.remove();
        resolve(false);
      }
    });
  });
}

// Wires up a "select all" checkbox + per-row `.row-checkbox` elements + a
// `#bulk-delete-btn` inside `root` into a working multi-select delete flow.
// Expects the markup produced by `bulkBarHtml()` to already be in the DOM.
export function setupBulkSelection(root, { itemLabel, onDeleteSelected }) {
  const selectAllCheckbox = root.querySelector('#select-all');
  const deleteBtn = root.querySelector('#bulk-delete-btn');
  if (!selectAllCheckbox || !deleteBtn) return;

  const rowCheckboxes = () => Array.from(root.querySelectorAll('.row-checkbox'));
  const selectedIds = () => rowCheckboxes().filter((cb) => cb.checked).map((cb) => Number(cb.dataset.id));

  function updateDeleteButton() {
    const count = selectedIds().length;
    deleteBtn.disabled = count === 0;
    deleteBtn.textContent = count > 0 ? `Excluir selecionados (${count})` : 'Excluir selecionados';
  }

  rowCheckboxes().forEach((cb) => {
    cb.addEventListener('change', () => {
      selectAllCheckbox.checked = rowCheckboxes().length > 0 && rowCheckboxes().every((c) => c.checked);
      updateDeleteButton();
    });
  });

  selectAllCheckbox.addEventListener('change', () => {
    rowCheckboxes().forEach((cb) => {
      cb.checked = selectAllCheckbox.checked;
    });
    updateDeleteButton();
  });

  deleteBtn.addEventListener('click', async () => {
    const ids = selectedIds();
    if (ids.length === 0) return;
    const ok = await confirmDialog(
      'Excluir selecionados',
      `Tem certeza que deseja excluir ${ids.length} ${itemLabel}${ids.length > 1 ? 's' : ''} selecionad${ids.length > 1 ? 'os' : 'o'}?`
    );
    if (ok) await onDeleteSelected(ids);
  });

  updateDeleteButton();
}

export function bulkBarHtml() {
  return `
    <div class="bulk-bar">
      <label class="checkbox-label">
        <input type="checkbox" id="select-all" />
        Selecionar todos
      </label>
      <button type="button" class="btn-danger" id="bulk-delete-btn" disabled>Excluir selecionados</button>
    </div>
  `;
}

export function toast(message) {
  const t = el(`<div class="toast">${escapeHtml(message)}</div>`);
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 300);
  }, 2600);
}
