import { visibleNavigation } from './navigation.js';
import { escapeText } from './render.js';

const DEFAULT_ACCESS = Object.freeze({
  email: 'Member',
  role: 'public',
});

function normalizedString(value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null;
  }

  return value.trim();
}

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

  const itemIds = new Set();
  const groups = [];

  navigation.forEach((group) => {
    if (!group || typeof group !== 'object' || !Array.isArray(group.items)) {
      return;
    }

    const label = normalizedString(group.label);
    if (!label) {
      return;
    }

    const items = [];
    group.items.forEach((item) => {
      if (!item || typeof item !== 'object') {
        return;
      }

      const id = normalizedString(item.id);
      const itemLabel = normalizedString(item.label);
      if (!id || !itemLabel || itemIds.has(id)) {
        return;
      }

      itemIds.add(id);
      items.push({ id, label: itemLabel });
    });

    if (items.length > 0) {
      groups.push({ label, items });
    }
  });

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

function renderNavigation(navigation, activeId) {
  return navigation.map((group) => `
    <div class="nav-group">
      <div class="nav-group-label">${escapeText(group.label)}</div>
      <div class="nav-items">
        ${group.items.map((item) => {
    const active = item.id === activeId;
    return `
          <button type="button" class="nav-item${active ? ' active' : ''}" data-module="${escapeText(item.id)}"${active ? ' aria-current="page"' : ''}>
            <span>${escapeText(item.label)}</span>
          </button>
        `;
  }).join('')}
      </div>
    </div>
  `).join('');
}

function activeNavigationId(navigation, activeModule) {
  const candidate = normalizedString(activeModule ?? 'dashboard');
  if (!candidate) {
    return null;
  }

  return navigation.some((group) => group.items.some((item) => item.id === candidate))
    ? candidate
    : null;
}

function pageTitle(navigation, activeId) {
  const activeItem = navigation
    .flatMap((group) => group.items)
    .find((item) => item.id === activeId);

  return activeItem?.label ?? 'Dashboard';
}

export function renderShell(options = {}) {
  const safeOptions = options && typeof options === 'object' && !Array.isArray(options)
    ? options
    : {};
  const navigation = normalizedNavigation(safeOptions.navigation);
  const access = normalizedAccess(safeOptions.access);
  const activeId = activeNavigationId(navigation, safeOptions.activeModule);
  const avatarText = escapeText(initials(access));

  return `
    <aside id="dashboard-sidebar" class="sidebar" data-sidebar>
      <button type="button" class="sidebar-close" data-close-menu aria-controls="dashboard-sidebar" aria-label="Close navigation">×</button>
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">ASRS</div>
        <div class="brand-copy"><strong>ASRS Initiatives</strong><span>Reporting System</span></div>
      </div>
      <nav class="sidebar-nav" aria-label="Dashboard navigation">
        ${renderNavigation(navigation, activeId)}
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
        <button type="button" data-open-menu class="menu-button" aria-controls="dashboard-sidebar" aria-expanded="false" aria-label="Open navigation">☰</button>
        <h1 data-page-title>${escapeText(pageTitle(navigation, activeId))}</h1>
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
