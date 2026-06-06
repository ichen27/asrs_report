import { visibleNavigation } from './navigation.js';
import { escapeText } from './render.js';

const DEFAULT_ACCESS = Object.freeze({
  email: 'Member',
  role: 'public',
});

function normalizedAccess(access) {
  if (!access || typeof access !== 'object' || Array.isArray(access)) {
    return DEFAULT_ACCESS;
  }

  return {
    displayName: access.displayName,
    name: access.name,
    email: access.email || DEFAULT_ACCESS.email,
    role: access.role || DEFAULT_ACCESS.role,
  };
}

function normalizedNavigation(navigation) {
  if (!Array.isArray(navigation)) {
    return visibleNavigation();
  }

  const groups = navigation
    .filter((group) => group && typeof group === 'object' && Array.isArray(group.items))
    .map((group) => ({
      label: group.label ?? '',
      items: group.items.filter((item) => (
        item
        && typeof item === 'object'
        && item.id !== null
        && item.id !== undefined
        && item.label !== null
        && item.label !== undefined
      )),
    }))
    .filter((group) => group.items.length > 0);

  return groups.length > 0 ? groups : visibleNavigation();
}

function initials(access) {
  const source = access.displayName || access.name || String(access.email).split('@')[0];
  const parts = String(source).trim().split(/[\s._-]+/).filter(Boolean);

  if (parts.length === 0) {
    return 'M';
  }

  return parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || 'M';
}

function renderNavigation(navigation, activeModule) {
  const activeId = String(activeModule ?? 'dashboard');

  return navigation.map((group) => `
    <div class="nav-group">
      <div class="nav-group-label">${escapeText(group.label)}</div>
      <div class="nav-items">
        ${group.items.map((item) => {
    const itemId = String(item.id);
    const active = itemId === activeId;
    return `
          <button type="button" class="nav-item${active ? ' active' : ''}" data-module="${escapeText(itemId)}"${active ? ' aria-current="page"' : ''}>
            <span>${escapeText(item.label)}</span>
          </button>
        `;
  }).join('')}
      </div>
    </div>
  `).join('');
}

function pageTitle(navigation, activeModule) {
  const activeId = String(activeModule ?? 'dashboard');
  const activeItem = navigation
    .flatMap((group) => group.items)
    .find((item) => String(item.id) === activeId);

  return activeItem?.label ?? 'Dashboard';
}

export function renderShell(options = {}) {
  const safeOptions = options && typeof options === 'object' && !Array.isArray(options)
    ? options
    : {};
  const navigation = normalizedNavigation(safeOptions.navigation);
  const access = normalizedAccess(safeOptions.access);
  const activeModule = safeOptions.activeModule ?? 'dashboard';
  const avatarText = escapeText(initials(access));

  return `
    <aside class="sidebar" data-sidebar>
      <button type="button" class="sidebar-close" data-close-menu aria-label="Close navigation">×</button>
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">ASRS</div>
        <div class="brand-copy"><strong>ASRS Initiatives</strong><span>Reporting System</span></div>
      </div>
      <nav class="sidebar-nav" aria-label="Dashboard navigation">
        ${renderNavigation(navigation, activeModule)}
      </nav>
      <div class="sidebar-user">
        <span class="avatar" aria-hidden="true">${avatarText}</span>
        <span class="sidebar-user-copy">
          <strong>${escapeText(access.email)}</strong>
          <small>${escapeText(access.role)}</small>
        </span>
      </div>
    </aside>
    <main class="workspace">
      <header class="topbar">
        <button type="button" data-open-menu class="menu-button" aria-label="Open navigation">☰</button>
        <h1 data-page-title>${escapeText(pageTitle(navigation, activeModule))}</h1>
        <label class="visually-hidden" for="global-search">Search initiatives and reports</label>
        <input id="global-search" data-global-search type="search" aria-label="Search initiatives and reports" placeholder="Search initiatives, reports..." />
        <button type="button" data-notifications class="icon-button" aria-label="Notifications">🔔</button>
        <button type="button" data-account-menu class="avatar account-button" aria-label="Open account menu">${avatarText}</button>
      </header>
      <section class="content" data-content></section>
      <div class="toast-region" data-toast-region aria-live="polite" aria-atomic="true"></div>
      <div class="modal-root" data-modal-root></div>
    </main>
  `;
}
