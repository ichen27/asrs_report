import {
  getInitiativeReportData,
  listInitiativeOptions,
} from 'backend/initiatives.jsw';
import {
  formatSummary,
  normalizeChartRows,
  normalizeTrendRows,
} from 'public/visual-data-view';

function element(selector, scope = $w) {
  try {
    return scope(selector);
  } catch (error) {
    return null;
  }
}

function setVisible(selector, visible) {
  const selected = element(selector);
  if (!selected) return;
  if (visible) selected.show();
  else selected.hide();
}

function setText(selector, value, scope = $w) {
  const selected = element(selector, scope);
  if (selected) selected.text = String(value || '');
}

function showState(state) {
  setVisible('#loadingState', state === 'loading');
  setVisible('#emptyState', state === 'empty');
  setVisible('#errorState', state === 'error');
}

function renderRepeater(selector, data, renderer) {
  const repeater = element(selector);
  if (!repeater) return;
  repeater.onItemReady(($item, itemData) => renderer($item, itemData));
  repeater.data = data;
}

function renderReport(report) {
  setText('#initiativeTitle', report.name);
  setText('#initiativeDescription', report.description);
  setText('#summaryText', formatSummary(report.summary));

  const charts = normalizeChartRows(report.chartData);
  const trends = normalizeTrendRows(report.trends);

  renderRepeater('#chartRepeater', charts, ($item, item) => {
    setText('#chartLabel', item.label, $item);
    setText('#chartValue', item.value, $item);
  });
  renderRepeater('#trendRepeater', trends, ($item, item) => {
    setText('#trendTitle', item.title, $item);
    setText('#trendDescription', item.description, $item);
    setText('#trendValue', item.value, $item);
  });

  showState(charts.length || trends.length || report.summary ? 'ready' : 'empty');
}

async function loadInitiative(initiativeId) {
  showState('loading');
  try {
    const report = await getInitiativeReportData(initiativeId);
    if (!report) {
      showState('empty');
      return;
    }
    renderReport(report);
  } catch (error) {
    console.error('Unable to load initiative report data', error);
    showState('error');
  }
}

$w.onReady(async function () {
  showState('loading');
  try {
    const options = await listInitiativeOptions();
    const dropdown = element('#initiativeDropdown');
    if (!dropdown || !options.length) {
      showState('empty');
      return;
    }

    dropdown.options = options.map((option) => ({
      label: option.name,
      value: String(option.id),
    }));
    dropdown.value = String(options[0].id);
    dropdown.onChange(() => loadInitiative(dropdown.value));
    await loadInitiative(dropdown.value);
  } catch (error) {
    console.error('Unable to load initiative options', error);
    showState('error');
  }
});
