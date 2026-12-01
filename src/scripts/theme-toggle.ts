const SUN_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
const MOON_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
const PDF_LINK =
  '<a class="theme-icon-btn" id="kb-pdf-link" href="/loopctl-knowledge-base.pdf" download aria-label="Download the knowledge base as PDF" title="Download the knowledge base as PDF"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg></a>';
const MOBILE_QUERY = '(max-width: calc(50rem - 0.01rem))';

function iconFor(theme: string | undefined) {
  return theme === 'dark' ? SUN_ICON : MOON_ICON;
}

let themeWatchInstalled = false;

/**
 * Place the action cluster (PDF link and toggle) where the current viewport
 * can show it: inside the right-side group on desktop (the header grid has
 * exactly three columns and a fourth child would wrap), or on the header's
 * own container on mobile, where Starlight hides the right-side group and
 * the mobile grid places the cluster in its last column. Re-mounting an
 * existing node moves it and keeps its listeners attached.
 */
function mountActions(actions: HTMLElement) {
  const headerHost = document.querySelector('header .header') ?? document.querySelector('header');
  if (!headerHost) return;
  const mobile = window.matchMedia(MOBILE_QUERY).matches;
  const rightGroup = document.querySelector<HTMLElement>('header .right-group');
  if (!mobile && rightGroup) {
    rightGroup.prepend(actions);
  } else {
    headerHost.appendChild(actions);
  }
}

export function initThemeToggle() {
  if (document.getElementById('theme-icon-toggle')) return;
  const headerHost = document.querySelector('header .header') ?? document.querySelector('header');
  if (!headerHost) return;

  const root = document.documentElement;
  const actions = document.createElement('div');
  actions.className = 'header-actions';
  actions.id = 'header-actions';
  actions.innerHTML = PDF_LINK;

  const btn = document.createElement('button');
  btn.id = 'theme-icon-toggle';
  btn.className = 'theme-icon-btn';
  btn.setAttribute('aria-label', 'Toggle dark mode');
  btn.innerHTML = iconFor(root.dataset.theme);
  btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try {
      localStorage.setItem('starlight-theme', next);
    } catch {}
    btn.innerHTML = iconFor(next);
  });
  actions.appendChild(btn);
  mountActions(actions);

  if (themeWatchInstalled) return;
  themeWatchInstalled = true;
  let currentButton = btn;
  new MutationObserver(() => {
    const active = document.getElementById('theme-icon-toggle');
    if (active) currentButton = active;
    currentButton.innerHTML = iconFor(root.dataset.theme);
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  window.matchMedia(MOBILE_QUERY).addEventListener('change', () => {
    const active = document.getElementById('header-actions');
    if (active) mountActions(active);
  });
}
