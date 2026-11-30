import assert from 'node:assert/strict';
import test from 'node:test';
import { compute } from './site/signal.mjs';
import { analyzeSample, createSample } from './site/sample.mjs';

const options = { idx: '000001', flow: 'all', mode: 'expanding', cal: 'dev', w: 5, q: 0.025, L: 5, trend: true, sign: true };

test('a missing observation leaves its rolling windows empty and zero dispersion produces no ranks', () => {
  const engine = {
    x: Array(12).fill('day'),
    idx_000001: Array(12).fill(100),
    fr_all: [0, 0, 0, 0, 0, null, 0, 0, 0, 0, 0, 0],
    sse_t150: Array(12).fill(1)
  };
  const signal = compute(engine, { ...options, mode: 'full', w: 3 });
  assert.deepEqual(signal.F.slice(4, 9), [0, null, null, null, 0]);
  assert.ok(signal.pc.every(rank => rank === null));
  assert.ok(signal.buy.every(flag => !flag) && signal.sell.every(flag => !flag));
});

test('expanding ranks and signals are unchanged when future sample days are removed', () => {
  const { engine } = createSample();
  const prefix = Object.fromEntries(Object.entries(engine).map(([key, series]) => [key, series.slice(0, 600)]));
  const full = compute(engine, options);
  const known = compute(prefix, options);
  for (const field of ['R', 'F', 'dev', 'pc', 'buy', 'sell', 'keep', 'cancel']) {
    assert.deepEqual(known[field], full[field].slice(0, 600), field);
  }
  assert.ok(known.buy.some(Boolean));
});

test('synthetic overview and event study agree with the signal rules and have complete chart data', () => {
  const { engine, overview } = createSample();
  const summary = analyzeSample(engine);
  assert.equal(overview.meta.length, 18);
  assert.ok(overview.meta.every(({ code }) => code.startsWith('SIM-')));
  assert.ok(Object.values(overview.flows).every(series => series.length === engine.x.length));
  assert.equal(overview.top.length, 40);
  assert.ok(Math.abs(overview.top[0].flow - Object.values(overview.top[0].fam).reduce((a, b) => a + b, 0)) < 1e-8);
  for (const mode of ['full', 'expanding']) {
    const result = compute(engine, { ...options, mode });
    const buyClusters = new Set(result.B.cid.filter(Boolean));
    const sellClusters = new Set(result.S.cid.filter(Boolean));
    const { buy, sell_keep, sell_cancel } = summary.replicate[mode];
    assert.equal(buy.n, buyClusters.size);
    assert.equal(sell_keep.n + sell_cancel.n, sellClusters.size);
    assert.equal(sell_keep.dates.filter(date => sell_cancel.dates.includes(date)).length, 0);
    assert.ok(summary.control['price|' + mode].buy.n > 0);
    assert.ok(summary.source['hj|' + mode].buy.n > 0);
    assert.ok(summary.price_split[mode].length);
  }
  for (const path of Object.values(summary.paths)) {
    assert.equal(path.k.length, 81);
    assert.ok(path.ret.every(Number.isFinite));
    assert.equal(path.ret[20], 0);
    assert.equal(path.flow[20], 0);
  }
});

test('all three case pages render and respond to their main controls', async () => {
  function element() {
    return {
      children: [], dataset: {}, value: '', classList: { toggle() {} },
      get options() { return this.children; },
      appendChild(child) {
        this.children.push(child);
        if (child.selected || this.children.length === 1) this.value = child.value || child.textContent;
      },
      setAttribute() {}
    };
  }
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  const sections = ['s-rep', 's-flow', 's-test'].map(id => ({ ...get(id), id, dataset: { title: id } }));
  const charts = new Map();
  const environment = {
    document: {
      getElementById: get,
      querySelectorAll: () => sections,
      createElement() {
        const node = element();
        Object.defineProperty(node, 'id', { set: id => elements.set(id, node) });
        return node;
      }
    },
    localStorage: { getItem: () => null, setItem() {} },
    window: { dispatchEvent() {}, Plotly: { react: (id, series) => charts.set(id, series) } }
  };
  const previous = Object.fromEntries(Object.keys(environment).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    for (const [key, value] of Object.entries(environment)) {
      Object.defineProperty(globalThis, key, { configurable: true, value });
    }
    await import('./site/app.mjs');
    assert.ok(charts.has('rep-chart'));
    assert.match(get('rep-table').innerHTML, /簇首日/);
    get('c-w').value = '10';
    get('c-w').onchange();
    assert.match(get('rep-banner').innerHTML, /滚动10D/);

    get('flow-agg').value = '1';
    get('nav').children[1].onclick();
    const daily = charts.get('flow-chart')[0].x.length;
    get('flow-agg').value = '5';
    get('flow-agg').onchange();
    assert.equal(charts.get('flow-chart')[0].x.length, Math.ceil(daily / 5));
    assert.match(get('meta-table').innerHTML, /SIM-/);

    get('ctl-mode').value = 'expanding';
    get('ctl-h').value = '20';
    get('split-mode').value = 'expanding';
    get('nav').children[2].onclick();
    for (const id of ['ctl-buy', 'ctl-sell', 'split-chart', 'path-chart']) assert.ok(charts.has(id), id);
    assert.match(get('t-rep').innerHTML, /扩展窗口/);
  } finally {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
