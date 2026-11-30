import { compute } from './signal.mjs';
import { createSample, analyzeSample } from './sample.mjs';

const R = createSample();
const E = R.engine, X = E.x, N = X.length;
const Plotly = window.Plotly;
document.getElementById('sample-range').textContent = X[0] + ' 至 ' + X.at(-1);
const pct = (v, d = 2) => v == null || isNaN(v) ? '—' : (v * 100).toFixed(d) + '%';
const sgn = (v, d = 2) => v == null || isNaN(v) ? '—' : `<span class="${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${v > 0 ? '+' : ''}${(v * 100).toFixed(d)}%</span>`;
const f2 = (v, d = 2) => v == null || isNaN(v) ? '—' : (+v).toFixed(d);
const PL = {displaylogo: false, responsive: true, modeBarButtonsToRemove: ['lasso2d', 'select2d']};
const LAY = (o = {}) => Object.assign({margin: {l: 55, r: 20, t: 30, b: 40}, paper_bgcolor: '#fff', plot_bgcolor: '#fff',
  font: {family: '-apple-system,"PingFang SC","Microsoft YaHei",sans-serif', size: 12, color: '#1f2933'},
  xaxis: {gridcolor: '#eef0f3'}, yaxis: {gridcolor: '#eef0f3'}, legend: {orientation: 'h', y: 1.12}}, o);

/* ---------------- 导航 ---------------- */
const secs = [...document.querySelectorAll('main > section')], nav = document.getElementById('nav');
const drawn = {};
function show(id) {
  secs.forEach(s => s.classList.toggle('on', s.id === id));
  for (const button of nav.children) {
    const selected = button.dataset.id === id;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  try { localStorage.setItem('ftshare:etf-divergence-tab', id); } catch {}
  if (!drawn[id] && DRAW[id]) { DRAW[id](); drawn[id] = 1 }
  window.dispatchEvent(new Event('resize'));
}
secs.forEach(s => { const b = document.createElement('button'); b.textContent = s.dataset.title; b.dataset.id = s.id; b.onclick = () => show(s.id); nav.appendChild(b) });

/* ---------------- 复现页 ---------------- */
const IDXN = {"000001": "上证指数", "000300": "沪深300", "000016": "上证50", "000905": "中证500", "000852": "中证1000", "399006": "创业板指", "000688": "科创50"};
const FLOWN = {all: "全部宽基 ETF", hj: "汇金持有 ETF", nonhj: "其他 ETF", "沪深300": "仅沪深300 ETF", "中证A500": "仅 A500 ETF", "科创": "仅科创 ETF", "创业板": "仅创业板 ETF", "中证1000": "仅 1000 ETF", "中证500": "仅 500 ETF"};
const CTRL = [
  ['cal', '口径', {dev: '背离口径', flow: '纯资金口径', price: '纯价格口径'}, 'dev'],
  ['w', '周期', {3: '滚动3D', 5: '滚动5D', 10: '滚动10D', 20: '滚动20D'}, '5'],
  ['q', '极端分位', {0.01: '1%', 0.025: '2.5%', 0.05: '5%', 0.1: '10%'}, '0.025'],
  ['idx', '标的', IDXN, '000001'],
  ['flow', '资金口径', FLOWN, 'all'],
  ['mode', '分位方式', {full: '全样本（事后，原图）', expanding: '扩展窗口（无未来信息）'}, 'full'],
  ['L', '密度回看', {3: '近3交易日', 5: '近5交易日', 10: '近10交易日'}, '5'],
  ['trend', '事件卖出过滤', {1: '上证150日收益为正', 0: '不过滤'}, '1'],
  ['sign', '方向约束(仅背离口径)', {1: '资金与指数反向', 0: '不要求'}, '1'],
  ['count', '计数方式', {first: '每簇各等级首次达到', all: '全部信号日'}, 'first'],
  ['year', '图与明细年份', {all: '全部', ...Object.fromEntries([...new Set(X.map(date => date.slice(0, 4)))].map(year => [year, year]))}, 'all'],
];
function buildCtrl() {
  const c = document.getElementById('ctrl');
  CTRL.forEach(([k, lab, opts, def]) => {
    const l = document.createElement('label'); l.innerHTML = lab + ' ';
    const s = document.createElement('select'); s.id = 'c-' + k;
    Object.entries(opts).forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; if (v == def) o.selected = true; s.appendChild(o) });
    s.onchange = drawRep; l.appendChild(s); c.appendChild(l);
  });
  const b = document.createElement('button'); b.className = 'b'; b.textContent = '恢复默认'; b.onclick = () => { CTRL.forEach(([k, , , d]) => document.getElementById('c-' + k).value = d); drawRep() }; c.appendChild(b);
}
const opt = () => { const o = {}; CTRL.forEach(([k]) => o[k] = document.getElementById('c-' + k).value); o.w = +o.w; o.q = +o.q; o.L = +o.L; o.trend = o.trend === '1'; o.sign = o.sign === '1'; return o };
const LV = ['', '弱', '强', '超强'];
function fwdRet(P, i, h) { const a = i + 1, b = i + 1 + h; return b < N && P[a] != null && P[b] != null ? P[b] / P[a] - 1 : null }
function baseMean(P, h, from) { let s = 0, n = 0; for (let i = from; i < N; i++) { const r = fwdRet(P, i, h); if (r != null) { s += r; n++ } } return s / n }
function drawRep() {
  const o = opt(), r = compute(E, o), P = r.P;
  const yr = o.year, inY = i => yr === 'all' || X[i].slice(0, 4) === yr;
  const tr = [{x: X, y: P, type: 'scatter', mode: 'lines', name: IDXN[o.idx], line: {color: '#2d3a45', width: 1.2}, hovertemplate: '%{x}<br>%{y:.2f}<extra></extra>'}];
  const groups = [
    ['买入', r.buy, r.B, 'triangle-up', ['#f4b4ae', '#e0675e', '#c0392b'], -1],
    ['保留卖出', r.keep, r.S, 'triangle-down', ['#a6dcc6', '#3fae85', '#0f7a52'], 1],
    ['取消卖出', r.cancel, r.S, 'x', ['#d5dade', '#aab3bd', '#8a96a3'], 1]];
  groups.forEach(([nm, arr, sd, sym, cols, off]) => {
    for (let lv = 1; lv <= 3; lv++) {
      const xs = [], ys = [], tx = [];
      for (let i = 0; i < N; i++) {
        if (!arr[i] || sd.lvl[i] !== lv || !inY(i)) continue;
        if (o.count === 'first' && !sd.first[i]) continue;
        xs.push(X[i]); ys.push(P[i]); tx.push(`${o.w}日涨跌 ${pct(r.R[i])}<br>累计申购 ${f2(r.F[i])}%<br>分位 ${f2(r.pc[i], 3)}`);
      }
      tr.push({x: xs, y: ys, text: tx, type: 'scatter', mode: 'markers', name: `${nm}·${LV[lv]} ${xs.length}`,
        marker: {symbol: sym, size: [0, 8, 11, 14][lv], color: cols[lv - 1], line: {width: sym === 'x' ? 0 : 0.5, color: '#fff'}},
        hovertemplate: `<b>${nm}·${LV[lv]}</b> %{x}<br>%{text}<extra></extra>`});
    }
  });
  // 下方两个子图：背离度分位 & 5日资金
  tr.push({x: X, y: r.F, type: 'bar', name: `${o.w}日累计净申购(占规模%)`, yaxis: 'y2', marker: {color: r.F.map(v => v > 0 ? '#e7a19a' : '#8fcbb2')}, showlegend: false, hovertemplate: '%{x}<br>%{y:.2f}%<extra>累计申购</extra>'});
  tr.push({x: X, y: r.pc, type: 'scatter', mode: 'lines', name: '信号分位', yaxis: 'y3', line: {color: '#6366f1', width: 1}, showlegend: false, hovertemplate: '%{x}<br>%{y:.3f}<extra>分位</extra>'});
  let xr = null; if (yr !== 'all') xr = [yr + '-01-01', yr + '-12-31'];
  const lay = LAY({margin: {l: 60, r: 20, t: 10, b: 30}, legend: {orientation: 'h', y: 1.08, font: {size: 11}},
    xaxis: {gridcolor: '#eef0f3', range: xr, rangeslider: {visible: false}},
    yaxis: {domain: [0.38, 1], gridcolor: '#eef0f3', title: {text: IDXN[o.idx]}},
    yaxis2: {domain: [0.19, 0.34], gridcolor: '#eef0f3', title: {text: '累计申购%', font: {size: 11}}},
    yaxis3: {domain: [0, 0.15], gridcolor: '#eef0f3', range: [0, 1], title: {text: '分位', font: {size: 11}}},
    shapes: [{type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y3', y0: 1 - o.q, y1: 1 - o.q, line: {color: '#c0392b', width: 1, dash: 'dot'}},
      {type: 'line', xref: 'paper', x0: 0, x1: 1, yref: 'y3', y0: o.q, y1: o.q, line: {color: '#13865d', width: 1, dash: 'dot'}}],
    hovermode: 'closest'});
  Plotly.react('rep-chart', tr, lay, PL);
  const calN = {dev: '背离', flow: '纯资金', price: '纯价格'}[o.cal];
  document.getElementById('rep-banner').innerHTML = `${calN}·滚动${o.w}D ${o.q * 100}%·${o.trend ? '趋势150日' : '无趋势过滤'}；${IDXN[o.idx]}；资金：${FLOWN[o.flow]}；${o.mode === 'full' ? '<b>全样本分位（事后视角）</b>' : '<b>扩展窗口分位（只用当时数据）</b>'}。颜色深浅与大小表示密度等级；当前按${o.count === 'first' ? '每簇各等级首次达到' : '全部信号日'}标注。`;
  // 事件表
  const rows = [], H = [5, 20, 60];
  const base = Object.fromEntries(H.map(h => [h, baseMean(P, h, 0)]));
  const addSide = (nm, arr, sd) => {
    const byC = {};
    for (let i = 0; i < N; i++) if (arr[i]) { const c = sd.cid[i]; (byC[c] = byC[c] || []).push(i) }
    Object.values(byC).forEach(ix => {
      const i = ix[0]; if (!inY(i)) return;
      rows.push({nm, i, days: ix.length, lvl: Math.max(...ix.map(k => sd.lvl[k])), R: r.R[i], F: r.F[i], f: H.map(h => fwdRet(P, i, h))});
    });
  };
  addSide('买入', r.buy, r.B);
  // 卖出簇按首日的过滤结果归类
  const byS = {}; for (let i = 0; i < N; i++) if (r.sell[i]) { const c = r.S.cid[i]; (byS[c] = byS[c] || []).push(i) }
  Object.values(byS).forEach(ix => { const i = ix[0]; if (!inY(i)) return; rows.push({nm: r.keep[i] ? '保留卖出' : '取消卖出', i, days: ix.length, lvl: Math.max(...ix.map(k => r.S.lvl[k])), R: r.R[i], F: r.F[i], f: H.map(h => fwdRet(P, i, h))}) });
  rows.sort((a, b) => a.i - b.i);
  let html = '<tr><th>簇首日</th><th>类型</th><th>天数</th><th>最高等级</th><th>' + o.w + '日涨跌</th><th>' + o.w + '日申购%</th>' + H.map(h => `<th>后${h}日</th><th>超额</th>`).join('') + '</tr>';
  rows.forEach(e => { html += `<tr><td>${X[e.i]}</td><td>${e.nm}</td><td>${e.days}</td><td>${LV[e.lvl]}</td><td>${sgn(e.R)}</td><td>${f2(e.F)}</td>` + e.f.map((v, k) => `<td>${sgn(v)}</td><td>${v == null ? '—' : sgn(v - base[H[k]])}</td>`).join('') + '</tr>' });
  document.getElementById('rep-table').innerHTML = html;
  const kp = []; ['买入', '保留卖出', '取消卖出'].forEach(nm => {
    const rr = rows.filter(e => e.nm === nm);
    [20, 60].forEach(h => { const k = H.indexOf(h); const v = rr.map(e => e.f[k]).filter(a => a != null);
      const m = v.length ? v.reduce((a, b) => a + b, 0) / v.length - base[h] : null;
      kp.push(`<div class="kpi"><div class="l">${nm} · ${rr.length} 簇 · 后${h}日平均超额</div><div class="v">${sgn(m)}</div><div class="l">胜率 ${v.length ? Math.round(v.filter(a => a > 0).length / v.length * 100) + '%' : '—'}（${v.length} 个有完整后续）</div></div>`) });
  });
  document.getElementById('rep-kpis').innerHTML = kp.join('');
}
/* ---------------- 资金流全景 ---------------- */
const FAMC = {"沪深300": "#c0392b", "上证50": "#e67e22", "中证500": "#f1c40f", "中证1000": "#16a085", "中证2000": "#1abc9c", "中证A500": "#8e44ad", "创业板": "#2980b9", "科创": "#34495e", "其他宽基": "#95a5a6"};
function drawFlow() {
  const ov = R.overview;
  const agg = () => {
    const k = +document.getElementById('flow-agg').value; const tr = [];
    Object.keys(FAMC).forEach(f => {
      const v = ov.flows[f]; const xs = [], ys = [];
      for (let i = 0; i < v.length; i += k) { let s = 0; for (let j = i; j < Math.min(i + k, v.length); j++) s += v[j] || 0; xs.push(ov.x[Math.min(i + k - 1, v.length - 1)]); ys.push(s) }
      tr.push({x: xs, y: ys, type: 'bar', name: f, marker: {color: FAMC[f]}, hovertemplate: `${f} %{x}<br>%{y:.1f} 亿<extra></extra>`});
    });
    tr.push({x: ov.x, y: ov.sse, type: 'scatter', mode: 'lines', name: '上证指数', yaxis: 'y2', line: {color: '#111', width: 1.2}});
    Plotly.react('flow-chart', tr, LAY({barmode: 'relative', yaxis: {title: {text: '净申购（亿元）'}, gridcolor: '#eef0f3'}, yaxis2: {overlaying: 'y', side: 'right', showgrid: false, title: {text: '上证'}}, legend: {orientation: 'h', y: 1.1}}), PL);
  };
  document.getElementById('flow-agg').onchange = agg; agg();
  const tr2 = Object.keys(FAMC).map(f => { let s = 0; return {x: ov.x, y: ov.flows[f].map(v => (s += v || 0)), type: 'scatter', mode: 'lines', name: f, line: {color: FAMC[f], width: 1.5}} });
  tr2.push({x: ov.x, y: ov.sse, type: 'scatter', mode: 'lines', name: '上证指数', yaxis: 'y2', line: {color: '#111', width: 1, dash: 'dot'}});
  Plotly.react('cum-chart', tr2, LAY({yaxis: {title: {text: '累计净申购（亿元）'}, gridcolor: '#eef0f3'}, yaxis2: {overlaying: 'y', side: 'right', showgrid: false}}), PL);
  const tb = (rows, title) => '<tr><th>' + title + '</th><th>净申购(亿)</th><th>汇金ETF</th><th>当日上证</th><th>后5日</th><th>后20日</th><th>后60日</th><th>主要来源</th></tr>' + rows.map(e => {
    const fam = Object.entries(e.fam).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2).map(([k, v]) => `${k} ${v.toFixed(0)}`).join('，');
    return `<tr><td>${e.date}</td><td>${e.flow.toFixed(0)}</td><td>${e.hj.toFixed(0)}</td><td>${sgn(e.ret1)}</td><td>${sgn(e.f5)}</td><td>${sgn(e.f20)}</td><td>${sgn(e.f60)}</td><td style="text-align:left">${fam}</td></tr>` }).join('');
  document.getElementById('top-in').innerHTML = tb(ov.top.slice(0, 20), '净申购最大');
  document.getElementById('top-out').innerHTML = tb(ov.top.slice(20), '净赎回最大');
  document.getElementById('meta-table').innerHTML = '<tr><th>代码</th><th>名称</th><th>家族</th><th>跟踪指数</th><th>汇金持有</th><th>成立</th><th>最新规模(亿)</th></tr>' +
    ov.meta.sort((a, b) => b.aum_last - a.aum_last).map(m => `<tr><td>${m.code}</td><td style="text-align:left">${m.name}</td><td>${m.family}</td><td style="text-align:left">${m.track}</td><td>${m.huijin ? '✓' : ''}</td><td>${m.inception}</td><td>${m.aum_last.toFixed(0)}</td></tr>`).join('');
}

/* ---------------- 信号检验 ---------------- */
const SIDE = {buy: '买入', sell_keep: '保留卖出', sell_cancel: '取消卖出'};
function evRow(label, e, side) {
  return `<tr><td>${label}</td><td>${e.n}</td>` + ['5', '10', '20', '60'].map(h => { const d = e[h]; if (!d || !d.n) return '<td>—</td><td>—</td><td>—</td>';
    const p = side === 'buy' ? d.p_boot : d.p_low; return `<td>${sgn(d.excess)}</td><td>${d.win == null ? '—' : Math.round(d.win * 100) + '%'}</td><td>${p == null ? '—' : (p < 0.05 ? '<b>' + f2(p) + '</b>' : f2(p))}</td>` }).join('') + '</tr>';
}
const evHead = first => `<tr><th>${first}</th><th>簇数</th>` + ['5', '10', '20', '60'].map(h => `<th>${h}日超额</th><th>胜率</th><th>p</th>`).join('') + '</tr>';
function drawTest() {
  Object.assign(R, analyzeSample(E));
  let h = evHead('口径 / 信号');
  ['full', 'expanding'].forEach(m => ['buy', 'sell_keep', 'sell_cancel'].forEach(s => h += evRow(`${m === 'full' ? '全样本' : '扩展窗口'} · ${SIDE[s]}`, R.replicate[m][s], s)));
  document.getElementById('t-rep').innerHTML = h + `<tr><td colspan="14" class="note" style="text-align:left">信号日期（扩展窗口·买入）：${R.replicate.expanding.buy.dates.join('，')}；（全样本·买入）：${R.replicate.full.buy.dates.join('，')}</td></tr>`;
  const drawCtl = () => {
    const m = document.getElementById('ctl-mode').value, hh = document.getElementById('ctl-h').value;
    const cals = [['dev', '背离'], ['flow', '纯资金'], ['price', '纯价格']];
    ['buy', 'sell_keep'].forEach(s => {
      const ys = cals.map(([c]) => R.control[`${c}|${m}`][s][hh]?.excess), ns = cals.map(([c]) => R.control[`${c}|${m}`][s].n);
      Plotly.react(s === 'buy' ? 'ctl-buy' : 'ctl-sell', [{x: cals.map(c => c[1]), y: ys.map(v => v == null ? null : v * 100), type: 'bar', text: ys.map((v, i) => `${v == null ? '' : (v * 100).toFixed(2) + '%'}<br>${ns[i]}簇`), textposition: 'outside',
        marker: {color: ys.map(v => v > 0 ? '#e0675e' : '#3fae85')}}], LAY({title: {text: `${SIDE[s]}信号 · 后${hh}日平均超额（%）`, font: {size: 13}}, yaxis: {gridcolor: '#eef0f3', zeroline: true}, showlegend: false}), PL);
    });
    let t = evHead('口径 · 信号');
    cals.forEach(([c, n]) => ['buy', 'sell_keep'].forEach(s => t += evRow(`${n} · ${SIDE[s]}`, R.control[`${c}|${m}`][s], s)));
    document.getElementById('t-ctl').innerHTML = t;
  };
  document.getElementById('ctl-mode').onchange = drawCtl; document.getElementById('ctl-h').onchange = drawCtl; drawCtl();
  const drawSplit = () => {
    const rows = R.price_split[document.getElementById('split-mode').value];
    const g = [['有资金确认', rows.filter(e => e.confirmed)], ['无资金确认', rows.filter(e => !e.confirmed)]];
    const tr = g.map(([n, rr], k) => ({x: ['后5日', '后20日', '后60日'], y: ['f5', 'f20', 'f60'].map(f => { const v = rr.map(e => e[f]).filter(a => a != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length * 100 : null }),
      type: 'bar', name: `${n}（${rr.length}次）`, marker: {color: k ? '#aab3bd' : '#c0392b'}}));
    Plotly.react('split-chart', tr, LAY({yaxis: {title: {text: '平均收益 %'}, gridcolor: '#eef0f3'}}), PL);
    document.getElementById('t-split').innerHTML = '<tr><th>暴跌簇首日</th><th>资金确认</th><th>5日涨跌</th><th>5日申购%</th><th>后5日</th><th>后20日</th><th>后60日</th></tr>' +
      rows.map(e => `<tr><td>${e.date}</td><td>${e.confirmed ? '✓' : ''}</td><td>${sgn(e.R5)}</td><td>${f2(e.F5)}</td><td>${sgn(e.f5)}</td><td>${sgn(e.f20)}</td><td>${sgn(e.f60)}</td></tr>`).join('');
  };
  document.getElementById('split-mode').onchange = drawSplit; drawSplit();
  const ps = document.getElementById('path-sel'); Object.keys(R.paths).forEach(k => { if (R.paths[k]) { const o = document.createElement('option'); o.textContent = k; ps.appendChild(o) } });
  const drawPath = () => {
    const p = R.paths[ps.value];
    Plotly.react('path-chart', [
      {x: p.k, y: p.ret_hi, mode: 'lines', line: {width: 0}, showlegend: false, hoverinfo: 'skip'},
      {x: p.k, y: p.ret_lo, mode: 'lines', line: {width: 0}, fill: 'tonexty', fillcolor: 'rgba(99,102,241,.15)', showlegend: false, hoverinfo: 'skip'},
      {x: p.k, y: p.ret, mode: 'lines', name: `上证累计收益（${p.n} 个事件均值）`, line: {color: '#4f46e5', width: 2}},
      {x: p.k, y: p.flow, mode: 'lines', name: 'ETF 累计净申购（占规模 %）', yaxis: 'y2', line: {color: '#c0392b', width: 2}}],
      LAY({xaxis: {title: {text: '相对事件日（交易日）'}, gridcolor: '#eef0f3', zeroline: true, anchor: 'y2'}, yaxis: {domain: [0.45, 1], title: {text: '累计收益 %'}, gridcolor: '#eef0f3'},
        yaxis2: {domain: [0, 0.38], title: {text: '累计申购 %'}, gridcolor: '#eef0f3'}, shapes: [{type: 'line', x0: 0, x1: 0, yref: 'paper', y0: 0, y1: 1, line: {color: '#999', dash: 'dot'}}]}), PL);
  };
  if (ps.options.length) { ps.onchange = drawPath; drawPath(); }
  else document.getElementById('path-chart').textContent = '暂无完整事件窗口';
  let t = evHead('资金口径 · 信号');
  [['all', '全部宽基'], ['hj', '汇金持有'], ['nonhj', '其他 ETF']].forEach(([f, n]) => ['full', 'expanding'].forEach(m => ['buy', 'sell_keep'].forEach(s => t += evRow(`${n} · ${m === 'full' ? '全样本' : '扩展'} · ${SIDE[s]}`, R.source[`${f}|${m}`][s], s))));
  document.getElementById('t-src').innerHTML = t;
}

const DRAW = {'s-rep': () => { buildCtrl(); drawRep() }, 's-flow': drawFlow, 's-test': drawTest};
let t0 = 's-rep'; try { t0 = localStorage.getItem('ftshare:etf-divergence-tab') || t0 } catch (e) {}
show(Object.hasOwn(DRAW, t0) ? t0 : 's-rep');
