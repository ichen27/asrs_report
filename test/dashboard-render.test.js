import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { describe, expect, test } from 'vitest';
import { escapeText, formatDate, statusClass } from '../src/public/dashboard/render.js';
import { renderShell } from '../src/public/dashboard/shell.js';

const STYLES_PATH = new URL('../src/public/dashboard/styles.css', import.meta.url);
const styles = readFileSync(STYLES_PATH, 'utf8');

describe('dashboard render helpers', () => {
  test('escapes user-provided HTML', () => {
    expect(escapeText('<img src=x onerror=alert(1)>'))
      .toBe('&lt;img src=x onerror=alert(1)&gt;');
  });

  test('escapes every HTML-sensitive character and treats absent values as empty', () => {
    expect(escapeText('&<>"\'')).toBe('&amp;&lt;&gt;&quot;&#39;');
    expect(escapeText(null)).toBe('');
    expect(escapeText(undefined)).toBe('');
    expect(escapeText(42)).toBe('42');
  });

  test('maps status values to constrained classes', () => {
    expect(statusClass('published')).toBe('status-success');
    expect(statusClass('failed')).toBe('status-danger');
    expect(statusClass('unexpected')).toBe('status-neutral');
  });

  test.each(['active', 'published', 'completed', 'resolved'])(
    'maps success status %s case-insensitively',
    (status) => {
      expect(statusClass(status.toUpperCase())).toBe('status-success');
    },
  );

  test.each(['pending', 'generating', 'in review'])(
    'maps warning status %s case-insensitively',
    (status) => {
      expect(statusClass(status.toUpperCase())).toBe('status-warning');
    },
  );

  test.each(['failed', 'deleted', 'rejected'])(
    'maps danger status %s case-insensitively',
    (status) => {
      expect(statusClass(status.toUpperCase())).toBe('status-danger');
    },
  );

  test.each([null, undefined, '', 0, {}, 'unknown'])(
    'maps unsupported status %j to neutral',
    (status) => {
      expect(statusClass(status)).toBe('status-neutral');
    },
  );

  test('formats absent dates as an em dash', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
    expect(formatDate('')).toBe('—');
  });

  test('formats valid dates in en-US without timezone assumptions', () => {
    expect(formatDate(new Date(Date.UTC(2026, 5, 6, 12)))).toBe('Jun 6, 2026');
  });

  test('formats backend date strings identically across client timezones', () => {
    const renderDate = (timezone) => execFileSync(
      process.execPath,
      [
        '--no-warnings',
        '--input-type=module',
        '--eval',
        `import { formatDate } from ${JSON.stringify(
          new URL('../src/public/dashboard/render.js', import.meta.url).href,
        )}; process.stdout.write(formatDate('2026-06-06'));`,
      ],
      {
        encoding: 'utf8',
        env: { ...process.env, TZ: timezone },
      },
    );

    expect(renderDate('UTC')).toBe('Jun 6, 2026');
    expect(renderDate('America/Chicago')).toBe('Jun 6, 2026');
  });

  test('formats numeric zero as an absent date', () => {
    expect(formatDate(0)).toBe('—');
  });

  test('returns invalid date input as a string', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date');
    expect(formatDate({ source: 'legacy' })).toBe('[object Object]');
    expect(formatDate(Symbol('invalid'))).toBe('Symbol(invalid)');
  });
});

describe('dashboard shell', () => {
  test('renders required shell regions and explicit button types', () => {
    const html = renderShell({});

    expect(html).toContain('id="dashboard-sidebar" class="sidebar" data-sidebar');
    expect(html).toContain(
      'data-close-menu aria-controls="dashboard-sidebar" aria-label="Close navigation"',
    );
    expect(html).toContain(
      'data-open-menu class="menu-button" aria-controls="dashboard-sidebar" aria-expanded="false" aria-label="Open navigation"',
    );
    expect(html).toContain('ASRS Initiatives');
    expect(html).toContain('data-page-title');
    expect(html).toContain('data-global-search');
    expect(html).toContain('aria-label="Search initiatives and reports"');
    expect(html).toContain('data-notifications');
    expect(html).toContain('data-account-menu');
    expect(html).toContain('data-content');
    expect(html).toContain('data-toast-region');
    expect(html).toContain('data-modal-root');
    expect(html.match(/<button\b/g)).toHaveLength(
      html.match(/<button\b[^>]*type="button"/g).length,
    );
  });

  test('falls back to useful public navigation and access defaults', () => {
    const html = renderShell();

    expect(html).toContain('data-module="dashboard"');
    expect(html).toContain('data-module="profile"');
    expect(html).toContain('<strong>Member</strong>');
    expect(html).toContain('<small>public</small>');
    expect(html).toContain('<span class="avatar" aria-hidden="true">M</span>');
  });

  test.each([
    null,
    42,
    'invalid',
    {},
    [{ label: 'Broken' }],
    [{ label: 'Broken', items: 'invalid' }],
  ])('handles malformed navigation %j safely', (navigation) => {
    const html = renderShell({ navigation, access: null });

    expect(html).toContain('data-module="dashboard"');
    expect(html).toContain('data-module="profile"');
    expect(html).not.toContain('undefined');
    expect(html).not.toContain('[object Object]');
  });

  test('escapes malicious navigation, access, and active values', () => {
    const attack = '"><img src=x onerror=alert(1)>';
    const html = renderShell({
      navigation: [{
        label: `<script>${attack}</script>`,
        items: [{ id: attack, label: `<b>${attack}</b>` }],
      }],
      activeModule: attack,
      access: {
        displayName: `<svg>${attack}</svg>`,
        email: `<a>${attack}</a>`,
        role: `<iframe>${attack}</iframe>`,
      },
    });

    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<iframe');
    expect(html).toContain('data-module="&quot;&gt;&lt;img');
    expect(html).toContain('&lt;b&gt;&quot;&gt;&lt;img');
    expect(html).toContain('&lt;a&gt;&quot;&gt;&lt;img');
    expect(html).toContain('&lt;iframe&gt;&quot;&gt;&lt;img');
  });

  test('marks only the active item and uses its label as the page title', () => {
    const html = renderShell({
      navigation: [{
        label: 'Main',
        items: [
          { id: 'dashboard', label: 'Dashboard' },
          { id: 'reports', label: 'Reports & Reviews' },
        ],
      }],
      activeModule: 'reports',
    });

    expect(html).toContain(
      'class="nav-item active" data-module="reports" aria-current="page"',
    );
    expect(html).toContain(
      'class="nav-item" data-module="dashboard"',
    );
    expect(html).toContain(
      '<h1 data-page-title>Reports &amp; Reviews</h1>',
    );
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  });

  test('skips malformed navigation labels, ids, and item labels', () => {
    const html = renderShell({
      navigation: [
        { label: '', items: [{ id: 'hidden-group', label: 'Hidden Group' }] },
        { label: '   ', items: [{ id: 'spaced-group', label: 'Spaced Group' }] },
        { label: {}, items: [{ id: 'object-group', label: 'Object Group' }] },
        {
          label: 'Valid',
          items: [
            { id: '', label: 'Empty ID' },
            { id: '   ', label: 'Spaced ID' },
            { id: {}, label: 'Object ID' },
            { id: 'empty-label', label: '' },
            { id: 'spaced-label', label: '   ' },
            { id: 'object-label', label: {} },
            { id: 'valid', label: 'Valid Item' },
          ],
        },
      ],
      activeModule: {},
    });

    expect(html).toContain('data-module="valid"');
    expect(html).toContain('>Valid Item</span>');
    expect(html).not.toContain('hidden-group');
    expect(html).not.toContain('spaced-group');
    expect(html).not.toContain('object-group');
    expect(html).not.toContain('Empty ID');
    expect(html).not.toContain('Spaced ID');
    expect(html).not.toContain('Object ID');
    expect(html).not.toContain('empty-label');
    expect(html).not.toContain('spaced-label');
    expect(html).not.toContain('object-label');
    expect(html).not.toContain('[object Object]');
    expect(html).not.toContain('aria-current="page"');
  });

  test('deduplicates navigation ids globally and preserves the first item', () => {
    const html = renderShell({
      navigation: [
        {
          label: 'Main',
          items: [{ id: 'reports', label: 'First Reports' }],
        },
        {
          label: 'Other',
          items: [
            { id: 'reports', label: 'Duplicate Reports' },
            { id: 'profile', label: 'Profile' },
          ],
        },
      ],
      activeModule: 'reports',
    });

    expect(html.match(/data-module="reports"/g)).toHaveLength(1);
    expect(html).toContain('First Reports');
    expect(html).not.toContain('Duplicate Reports');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  });

  test('derives escaped initials from names and email addresses', () => {
    const named = renderShell({
      access: { displayName: 'Ada Lovelace', email: 'ada@example.com' },
    });
    const emailed = renderShell({
      access: { email: 'grace.hopper@example.com' },
    });
    const escaped = renderShell({
      access: { displayName: '<script> alert' },
    });

    expect(named.match(/>AL</g)).toHaveLength(2);
    expect(emailed.match(/>GH</g)).toHaveLength(2);
    expect(escaped).not.toContain('<script>');
    expect(escaped.match(/>&lt;A</g)).toHaveLength(2);
  });
});

describe('dashboard shell styles', () => {
  test('keeps the closed mobile sidebar hidden and non-interactive', () => {
    expect(styles).toMatch(
      /\.sidebar \{[^}]*visibility: visible;[^}]*pointer-events: auto;/,
    );
    expect(styles).toMatch(
      /@media \(max-width: 1024px\)[\s\S]*?\.sidebar \{[^}]*transform: translateX\(-100%\);[^}]*visibility: hidden;[^}]*pointer-events: none;[^}]*transition: transform \.2s ease, visibility 0s linear \.2s;/,
    );
    expect(styles).toMatch(
      /\.sidebar\.open \{[^}]*transform: translateX\(0\);[^}]*visibility: visible;[^}]*pointer-events: auto;[^}]*transition-delay: 0s;/,
    );
    expect(styles).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.sidebar \{[^}]*transition-delay: 0s !important;/,
    );
  });

  test('uses accessible foregrounds for semantic and primary treatments', () => {
    expect(styles).toMatch(
      /\.button-primary \{[^}]*background: var\(--primary\);[^}]*color: var\(--text\);/,
    );
    expect(styles).toMatch(
      /\.button-primary:hover \{[^}]*background: var\(--primary\);[^}]*box-shadow: inset 0 0 0 2px var\(--primary-hover\);/,
    );
    expect(styles).toMatch(
      /\.nav-item\.active \{[^}]*background: var\(--primary\);[^}]*color: var\(--text\);/,
    );
    expect(styles).toMatch(
      /\.status-success \{[^}]*border-color: var\(--success\);[^}]*color: var\(--text\);/,
    );
    expect(styles).toMatch(
      /\.status-warning \{[^}]*border-color: var\(--warning\);[^}]*color: var\(--text\);/,
    );
    expect(styles).toMatch(
      /\.status-danger \{[^}]*border-color: var\(--danger\);[^}]*color: var\(--text\);/,
    );
    expect(styles).not.toMatch(
      /(?:^|[;{]\s*)color:\s*var\(--(?:primary|success|warning|danger)\)/m,
    );
  });
});

describe('dashboard embed artifact', () => {
  test('generated embed is self-contained', async () => {
    const html = await readFile(
      new URL('../src/public/dashboard-embed.html', import.meta.url),
      'utf8',
    );

    expect(html).toContain('<style>');
    expect(html).toContain('asrs-dashboard');
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).not.toMatch(/<link[^>]+href=/);
  });
});
