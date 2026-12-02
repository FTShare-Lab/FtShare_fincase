import { instruments } from './instruments.mjs';

const byId = id => document.getElementById(id);
const format = (value, unit, digits) => Number.isFinite(value)
  ? new Intl.NumberFormat('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value) + unit
  : '—';
const chartRoot = byId('basis-chart');
const picker = byId('instrument');
const range = byId('range');

function spreadValue(points) {
  if (!Number.isFinite(points)) return '—';
  if (points === 0) return '约 0.0 点';
  return (points > 0 ? '+' : '') + format(points, ' 点', 1);
}

function spreadLabel(points) {
  if (!Number.isFinite(points) || points === 0) return '';
  return points < 0 ? '（贴水）' : '（升水）';
}

async function start() {
  const chart = globalThis.echarts.init(chartRoot);
  const cache = new Map();
  function updateChartTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    const color = dark ? '#a9bec7' : '#506461';
    chart.setOption({
      color: dark ? ['#79baff', '#ffaf69', '#91a4b3'] : ['#1759a8', '#b04c0b', '#748591'],
      legend: { textStyle: { color } },
      xAxis: { axisLabel: { color } },
      yAxis: [{ axisLabel: { color }, splitLine: { lineStyle: { color: dark ? '#28414b' : '#e5eeeb' } } }, { axisLabel: { color } }]
    });
  }
  for (const [code, { name, contract }] of Object.entries(instruments)) {
    picker.add(new Option(`${name}（${contract}）`, code));
  }
  picker.value = '000300.SH';
  picker.disabled = range.disabled = false;
  async function render() {
    const code = picker.value;
    chartRoot.setAttribute('aria-busy', 'true');
    let data = cache.get(code);
    if (!data) {
      byId('as-of').textContent = '正在加载基差数据';
      for (const id of ['annual', 'spread', 'close', 'change', 'coverage']) byId(id).textContent = '—';
      byId('spread-previous').hidden = true;
      chart.clear();
      try {
        const response = await fetch('/api/basis/charts?index=' + encodeURIComponent(code));
        if (!response.ok) throw new Error('基差数据暂不可用');
        data = await response.json();
        cache.set(code, data);
      } catch {
        if (code === picker.value) {
          byId('as-of').textContent = '基差数据暂不可用';
          chartRoot.setAttribute('aria-busy', 'false');
        }
        return;
      }
    }
    if (code !== picker.value) return;
    byId('as-of').textContent = `数据截至 ${data.date} · A 股日频`;
    const rows = data[range.value];
    const [latest, close, annual, spread, change] = rows.at(-1);
    byId('annual').textContent = format(annual, '%', 2);
    const current = byId('spread');
    current.textContent = spreadValue(spread);
    const label = spreadLabel(spread);
    if (label) {
      const state = document.createElement('span');
      state.className = spread < 0 ? 'spread-discount' : 'spread-premium';
      state.textContent = label;
      current.append(state);
    }
    const previous = data.daily.at(-2);
    const note = byId('spread-previous');
    note.hidden = !Number.isFinite(spread) || !Number.isFinite(previous?.[3]);
    if (!note.hidden) {
      note.textContent = '上日 ' + spreadValue(previous[3]) + spreadLabel(previous[3]);
      note.title = previous[0] + ' · 当日主力期货结算价减现货收盘价';
    }
    byId('close').textContent = format(close, ' 点', 1);
    byId('change').textContent = format(change, ' 个百分点', 2);
    const granularity = range.value === 'monthly' ? '月末采样（当月截至最新交易日）' : '交易日';
    byId('coverage').textContent = `${rows[0][0]} 至 ${latest} · ${granularity} · F061 覆盖始于 ${data.coverage}`;
    chart.setOption({
      animation: false,
      legend: { top: 0, itemWidth: 30, itemHeight: 10 },
      tooltip: { trigger: 'axis', confine: true },
      grid: { left: 57, right: 55, top: 47, bottom: 61 },
      xAxis: { type: 'category', data: rows.map(row => row[0]), axisLabel: { hideOverlap: true } },
      yAxis: [
        { type: 'value', axisLabel: { formatter: '{value}%' } },
        { type: 'value', scale: true, splitLine: { show: false } }
      ],
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8, showDataShadow: false }],
      series: [
        { name: '年化基差（%）', type: 'line', lineStyle: { type: 'solid', width: 2.5 }, showSymbol: false, connectNulls: false, data: rows.map(row => row[2]) },
        { name: '现货收盘（点）', type: 'line', lineStyle: { type: 'dashed', width: 2 }, showSymbol: false, connectNulls: false, yAxisIndex: 1, data: rows.map(row => row[1]) },
        { name: '两日变化（百分点）', type: 'bar', itemStyle: { opacity: 0.42 }, data: rows.map(row => row[4]) }
      ]
    }, { notMerge: true });
    updateChartTheme();
    chartRoot.setAttribute('aria-busy', 'false');
  }
  picker.addEventListener('change', render);
  range.addEventListener('change', render);
  window.addEventListener('ftshare:theme-change', () => {
    if (cache.has(picker.value)) updateChartTheme();
  });
  const observer = new ResizeObserver(() => chart.resize());
  observer.observe(chartRoot);
  await render();
}

try {
  await start();
} catch {
  byId('as-of').textContent = '基差数据暂不可用';
} finally {
  chartRoot.setAttribute('aria-busy', 'false');
}
