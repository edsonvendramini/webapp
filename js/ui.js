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

export function toast(message) {
  const t = el(`<div class="toast">${escapeHtml(message)}</div>`);
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 300);
  }, 2600);
}
