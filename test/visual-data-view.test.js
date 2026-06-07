import { describe, expect, test } from 'vitest';
import {
  formatSummary,
  normalizeChartRows,
  normalizeTrendRows,
} from '../src/public/visual-data-view.js';

describe('Visual Data view shaping', () => {
  test('formats summary objects and flattens chart groups', () => {
    expect(formatSummary({
      totalParticipants: 12,
      completionRate: 75,
    })).toBe('Total Participants: 12\nCompletion Rate: 75');

    expect(normalizeChartRows({
      grade: [{ name: '7', value: 8 }],
      rating: [{ name: '5', value: 4 }],
    })).toEqual([
      { _id: 'grade-0', label: 'Grade: 7', value: '8' },
      { _id: 'rating-0', label: 'Rating: 5', value: '4' },
    ]);
  });

  test('normalizes public trend rows for repeaters', () => {
    expect(normalizeTrendRows([{
      key: 'attendance',
      direction: 'up',
      magnitude: 12,
      timePeriod: '30 days',
      description: 'Improved',
    }])).toEqual([{
      _id: 'attendance-0',
      title: 'Attendance',
      description: 'Improved',
      value: 'Up 12% | 30 days',
    }]);
  });
});
