function titleCase(value) {
  return String(value || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
    .trim();
}

function displayValue(value) {
  if (Array.isArray(value)) return value.join(', ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return String(value ?? '');
}

export function formatSummary(summary) {
  if (!summary) return '';
  if (typeof summary === 'string') return summary;
  if (typeof summary !== 'object' || Array.isArray(summary)) return String(summary);
  return Object.entries(summary)
    .map(([key, value]) => `${titleCase(key)}: ${displayValue(value)}`)
    .join('\n');
}

export function normalizeChartRows(chartData) {
  if (!chartData || typeof chartData !== 'object' || Array.isArray(chartData)) return [];
  const output = [];
  for (const [group, values] of Object.entries(chartData)) {
    if (!Array.isArray(values)) continue;
    values.forEach((item, index) => {
      output.push({
        _id: `${group}-${index}`,
        label: `${titleCase(group)}: ${displayValue(item?.name ?? item?.label ?? index + 1)}`,
        value: displayValue(item?.value ?? item?.count ?? ''),
      });
    });
  }
  return output;
}

export function normalizeTrendRows(trends) {
  if (!Array.isArray(trends)) return [];
  return trends.map((trend, index) => {
    const direction = titleCase(trend.direction || 'stable');
    const magnitude = Number(trend.magnitude || 0);
    const period = String(trend.timePeriod || '').trim();
    return {
      _id: `${trend.key || 'trend'}-${index}`,
      title: titleCase(trend.key || `Trend ${index + 1}`),
      description: String(trend.description || ''),
      value: `${direction} ${magnitude}%${period ? ` | ${period}` : ''}`,
    };
  });
}
