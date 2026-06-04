import { describe, it, expect } from 'vitest';
import { applyFilters, computeMetrics, processReportData } from '../src/backend/report-engine.js';

const rows = [
  { grade: '7th', school: 'Lincoln MS', participationCount: 12, sessionRating: 4.8 },
  { grade: '8th', school: 'Washington MS', participationCount: 8, sessionRating: 4.2 },
  { grade: '6th', school: 'Lincoln MS', participationCount: 5, sessionRating: 3.5 },
];
const attributes = ['Grade', 'School', 'Participation Count', 'Session Rating'];

describe('report-engine (ported from TM17)', () => {
  it('applyFilters matches on a string attribute, ignores "All"', () => {
    expect(applyFilters(rows, { School: 'Lincoln MS' }).length).toBe(2);
    expect(applyFilters(rows, { School: 'All' }).length).toBe(3);
    expect(applyFilters(rows, {}).length).toBe(3);
  });

  it('computeMetrics produces numeric averages + category counts', () => {
    const m = computeMetrics(rows, rows, attributes);
    expect(m.totalRows).toBe(3);
    expect(m.numericAverages['Participation Count']).toBeCloseTo((12 + 8 + 5) / 3, 2);
    expect(m.numericAverages['Session Rating']).toBeCloseTo((4.8 + 4.2 + 3.5) / 3, 2);
    expect(m.categoryCounts['School']['Lincoln MS']).toBe(2);
  });

  it('processReportData runs the full filter→metrics pipeline', () => {
    const res = processReportData(rows, { School: 'Lincoln MS' }, [], null, attributes);
    expect(res.filteredData.length).toBe(2);
    expect(res.metrics.totalRows).toBe(2);
    expect(res.metrics.filterMatchRate).toBeCloseTo(66.7, 1);
    expect(res.explainability.outputRowCount).toBe(2);
    expect(res.explainability.droppedByStep.filters).toBe(1);
  });
});
