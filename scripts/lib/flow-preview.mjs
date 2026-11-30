const signedAmount = new Intl.NumberFormat('zh-CN', {
  signDisplay: 'exceptZero', minimumFractionDigits: 1, maximumFractionDigits: 1
});
const axisLabel = new Intl.NumberFormat('zh-CN');

function flowChart(rows) {
  const values = rows.map(row => row.value).filter(Number.isFinite);
  const magnitude = Math.max(1, ...values.map(Math.abs));
  const step = 10 ** Math.floor(Math.log10(magnitude));
  const min = Math.floor(Math.min(0, ...values) / step) * step;
  const max = Math.ceil(Math.max(0, ...values) / step) * step || (min === 0 ? 1 : 0);
  const width = 280;
  const height = 88;
  const position = value => (max - value) / (max - min) * height;
  const zero = position(0);
  const slot = width / rows.length;
  const barWidth = Math.min(18, slot * .65);
  const ticks = [max, ...(zero >= 13 && zero <= height - 13 ? [0] : []), min];
  const start = rows[0].date;
  const end = rows.at(-1).date;
  const dates = [start, ...(rows.length >= 5 ? [rows[Math.floor((rows.length - 1) / 2)].date] : []), end];
  const bars = rows.map(({ date, value }, index) => {
    if (!Number.isFinite(value)) return '';
    const y = position(value);
    const x = (index + .5) * slot - barWidth / 2;
    const state = index === rows.length - 1 ? ' latest' : value < 0 ? ' negative' : '';
    return `<rect class="flow-bar${state}" x="${x.toFixed(2)}" y="${Math.min(y, zero).toFixed(2)}" width="${barWidth.toFixed(2)}" height="${Math.abs(y - zero).toFixed(2)}" rx="1"><title>${date} ${signedAmount.format(value)} 亿元</title></rect>`;
  });
  return `<figure class="flow-chart">
    <div class="flow-scale" aria-hidden="true">${ticks.map(value => `<span style="top:${(position(value) / height * 100).toFixed(1)}%">${axisLabel.format(value)}</span>`).join('')}</div>
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${start} 至 ${end} 的宽基 ETF 日度净流入，单位亿元">
      ${[...new Set([max, 0, min])].map(value => `<line class="${value === 0 ? 'flow-zero' : 'flow-guide'}" x1="0" x2="${width}" y1="${position(value)}" y2="${position(value)}"/>`).join('')}
      ${bars.join('')}
    </svg>
    <div class="flow-dates" aria-hidden="true">${[...new Set(dates)].map(date => `<span>${date.slice(5)}</span>`).join('')}</div>
  </figure>`;
}

export function renderFlowPreview(board) {
  const rows = (board?.broad?.dates ?? []).map((date, index) => ({ date, value: board.broad.total?.[index] }))
    .filter(({ date }) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= board.latest_flow_date)
    .slice(-14);
  const latest = rows.at(-1);
  const missing = rows.filter(({ value }) => !Number.isFinite(value)).length;
  return `<section class="flow-preview" aria-labelledby="flow-preview-title">
    <div class="flow-preview-head">
      <h2 id="flow-preview-title">宽基 ETF 净流入</h2>
      <a href="/etf/#chartBroad" aria-label="打开 ETF 资金观测台的宽基净流入图表"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 15 15 5M7 5h8v8"/></svg></a>
    </div>
    ${missing < rows.length ? `<p class="flow-value"><strong>${Number.isFinite(latest.value) ? signedAmount.format(latest.value) : '—'}</strong> 亿元</p>
    <p class="flow-date"><time datetime="${latest.date}">${latest.date}</time> ${board.demo ? '合成样例' : '日度归档'}</p>
    ${flowChart(rows)}${missing ? `<p class="flow-coverage">${missing} 个交易日数据缺失，图中留空。</p>` : ''}` : '<p class="flow-unavailable">资金数据暂不可用</p>'}
  </section>`;
}
