import { describe, expect, test, vi } from 'vitest';
import {
  dashboardViewModel,
  loadDashboardData,
  render,
} from '../src/public/dashboard/modules/dashboard.js';

describe('dashboard overview module', () => {
  test('computes dashboard metrics and recent initiatives', () => {
    const model = dashboardViewModel({
      initiatives: [
        { id: 1, name: 'Active', status: 'Active', participant_count: 4 },
        { id: 2, name: 'Draft', status: 'Draft', participant_count: 0 },
      ],
      reports: [{ id: 1, status: 'published' }],
      surveys: [{ id: 1 }, { id: 2 }],
      notifications: [{ id: 'report-1' }],
    });

    expect(model.metrics).toEqual({
      activeInitiatives: 1,
      surveysCollected: 2,
      reportsPublished: 1,
      totalInitiatives: 2,
    });
    expect(model.recentInitiatives[0].name).toBe('Active');
  });

  test('normalizes common backend collection shapes', () => {
    const model = dashboardViewModel({
      initiatives: { initiatives: [{ initiativeName: 'Named', status: 'active' }] },
      reports: { items: [{ reportName: 'Published', status: 'Published' }] },
      surveys: { surveys: [{ id: 1 }] },
      notifications: { notifications: [{ message: 'Ready' }] },
    });

    expect(model.metrics.activeInitiatives).toBe(1);
    expect(model.metrics.reportsPublished).toBe(1);
    expect(model.metrics.surveysCollected).toBe(1);
    expect(model.notifications[0].message).toBe('Ready');
  });

  test('falls back to public reports when staff reads are forbidden', async () => {
    const request = vi.fn(async (action) => {
      if (action === 'reports.list') {
        throw { code: 'FORBIDDEN' };
      }
      if (action === 'reports.public') {
        return [{ status: 'published' }];
      }
      if (action === 'initiatives.list' || action === 'surveys.list' || action === 'notifications.list') {
        throw { code: 'FORBIDDEN' };
      }
      throw new Error(action);
    });

    const data = await loadDashboardData({ request });
    const model = dashboardViewModel(data);

    expect(request).toHaveBeenCalledWith('reports.public');
    expect(model.metrics).toEqual({
      activeInitiatives: 0,
      surveysCollected: 0,
      reportsPublished: 1,
      totalInitiatives: 0,
    });
  });

  test('renders escaped dashboard cards, actions, table, and notifications', async () => {
    const html = await render({
      request: async (action) => {
        if (action === 'initiatives.list') {
          return [{ id: 1, name: '<Active>', status: 'Active', participant_count: 3 }];
        }
        if (action === 'reports.list') {
          return [{ id: 2, title: 'Report', status: 'published' }];
        }
        if (action === 'surveys.list') {
          return [{ id: 3 }];
        }
        if (action === 'notifications.list') {
          return [{ id: 'n1', message: '<Ready>', type: 'success' }];
        }
        return [];
      },
      access: {
        email: 'member@example.org',
        permissions: ['initiatives.manage', 'reporting.view'],
      },
    });

    expect(html).toContain('Good ');
    expect(html).toContain('data-module="initiatives"');
    expect(html).toContain('data-module="reports"');
    expect(html).not.toContain('data-module="users"');
    expect(html).toContain('&lt;Active&gt;');
    expect(html).toContain('&lt;Ready&gt;');
    expect(html).not.toContain('<Active>');
    expect(html).toContain('class="status-pill status-success"');
  });
});
