const routes = [];

export function registerRoute(pattern, handler) {
  const paramNames = [];
  const regexStr =
    '^' +
    pattern.replace(/:[^/]+/g, (m) => {
      paramNames.push(m.slice(1));
      return '([^/]+)';
    }) +
    '$';
  routes.push({ regex: new RegExp(regexStr), paramNames, handler });
}

function matchRoute(path) {
  for (const r of routes) {
    const m = path.match(r.regex);
    if (m) {
      const params = {};
      r.paramNames.forEach((name, i) => {
        params[name] = decodeURIComponent(m[i + 1]);
      });
      return { handler: r.handler, params };
    }
  }
  return null;
}

let currentCleanup = null;
let renderToken = 0;

async function render() {
  const token = ++renderToken;

  if (currentCleanup) {
    try {
      currentCleanup();
    } catch (err) {
      console.error(err);
    }
    currentCleanup = null;
  }

  const path = location.hash.replace(/^#/, '') || '/bands';
  const root = document.getElementById('app');
  const matched = matchRoute(path);

  if (matched) {
    const result = await matched.handler(root, matched.params);
    if (token !== renderToken) {
      // A newer navigation started while this view was still rendering — this
      // view's result is stale, so just run its cleanup (if any) and bail out
      // without touching the DOM or becoming the "current" cleanup.
      if (typeof result === 'function') {
        try {
          result();
        } catch (err) {
          console.error(err);
        }
      }
      return;
    }
    if (typeof result === 'function') currentCleanup = result;
  } else if (token === renderToken) {
    root.innerHTML = '<p class="empty">Página não encontrada.</p>';
  }

  if (token === renderToken) {
    window.dispatchEvent(new CustomEvent('routechange', { detail: { path } }));
  }
}

export function startRouter() {
  window.addEventListener('hashchange', render);
  render();
}

export function navigate(path) {
  location.hash = path;
}
