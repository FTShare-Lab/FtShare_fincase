import { backtest, contracts, createSample } from './sample.mjs';

const byId = id => document.getElementById(id);
const samples = new Map();
const number = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = value => number.format(value) + '%';
const positions = { '-1': '空头', '0': '空仓', '1': '多头' };
const basisChart = window.echarts.init(byId('basis-chart'));
const strategyChart = window.echarts.init(byId('strategy-chart'));
const palette = ['#137765', '#426ab0', '#aa6f32'];

function chartOptions(rows) {
  return {
    color: palette,
    legend: { top: 8 },
    tooltip: { trigger: 'axis' },
    grid: { left: '13%', right: '14%', top: 56, bottom: 55 },
    xAxis: { type: 'category', data: rows.map(row => row.date), boundaryGap: false },
    dataZoom: [{ type: 'inside' }, { type: 'slider', height: 20, bottom: 7 }]
  };
}

function render() {
  const contract = byId('contract').value;
  if (!samples.has(contract)) samples.set(contract, createSample(contract));
  const all = samples.get(contract);
  const end = byId('end').value || all.at(-1).date;
  const available = all.filter(row => row.date <= end);
  const rows = available.length ? available.slice(-Number(byId('range').value)) : all.slice(0, 1);
  const latest = rows.at(-1);
  byId('spread').textContent = number.format(latest.spread) + ' 点';
  byId('annual').textContent = percent(latest.annual);
  byId('close').textContent = number.format(latest.close) + ' 点';
  byId('change').textContent = latest.change === null ? '—' : number.format(latest.change) + ' pp';
  byId('window').textContent = `${contracts[contract].label} · ${rows[0].date} 至 ${latest.date} · ${rows.length} 条合成记录`;

  basisChart.setOption({
    ...chartOptions(rows),
    yAxis: [
      { type: 'value', axisLabel: { formatter: '{value}%' } },
      { type: 'value', scale: true },
      { type: 'value', show: false }
    ],
    series: [
      { name: '年化基差', type: 'line', showSymbol: false, data: rows.map(row => row.annual.toFixed(3)) },
      { name: '指数收盘', type: 'line', showSymbol: false, yAxisIndex: 1, data: rows.map(row => row.close.toFixed(2)) },
      { name: '两期变化（pp）', type: 'bar', yAxisIndex: 2, itemStyle: { opacity: 0.35 },
        data: rows.map(row => row.change === null ? null : row.change.toFixed(3)) }
    ]
  }, { notMerge: true });

  const thresholdInput = byId('threshold');
  const costInput = byId('cost');
  const threshold = thresholdInput.validity.valid && thresholdInput.value ? Number(thresholdInput.value) : 0.4;
  const cost = costInput.validity.valid && costInput.value ? Number(costInput.value) : 2;
  const result = backtest(rows, threshold, cost);
  byId('return').textContent = percent((result.equity - 1) * 100);
  byId('drawdown').textContent = percent(result.drawdown * 100);
  byId('trades').textContent = String(result.trades);
  byId('position').textContent = positions[result.position];
  strategyChart.setOption({
    ...chartOptions(rows),
    yAxis: { type: 'value', scale: true, axisLabel: { formatter: value => value.toFixed(2) } },
    series: [
      { name: '样例策略', type: 'line', showSymbol: false, data: result.points.map(([value]) => value.toFixed(4)) },
      { name: '同期指数', type: 'line', showSymbol: false, data: result.points.map(([, value]) => value.toFixed(4)) }
    ]
  }, { notMerge: true });
}

for (const id of ['contract', 'range', 'end', 'threshold', 'cost']) byId(id).addEventListener('change', render);
const observer = new ResizeObserver(() => {
  basisChart.resize();
  strategyChart.resize();
});
observer.observe(byId('basis-chart'));
observer.observe(byId('strategy-chart'));
render();
