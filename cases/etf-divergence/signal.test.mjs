import assert from 'node:assert/strict';
import test from 'node:test';
import { divergenceDaily } from '../../scripts/lib/divergence-display.mjs';
import { families, indexes } from './scripts/snapshot-schema.mjs';
import { compute } from './site/signal.mjs';
import { analyzeSample, createSample } from './site/sample.mjs';
import { analyzeMarket } from './site/study.mjs';
import { validateMarketSnapshot } from './scripts/market-snapshot.mjs';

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
  const market = createSample();
  assert.throws(() => validateMarketSnapshot(market), /not validated/);
  const summary = analyzeMarket(market.engine);
  assert.equal(summary.replicate.expanding.buy.n, analyzeSample(market.engine).replicate.expanding.buy.n);
  market.source = {
    provider: 'FtShare', kind: 'archive', fundCount: market.overview.meta.length,
    marketDate: market.engine.x.at(-1), flowDate: market.engine.x.at(-2),
    reportedStart: market.engine.x[0], observedDays: market.engine.x.length,
    completeDays: market.engine.x.length - 1
  };
  market.overview.topIn = market.overview.top.filter(row => row.flow > 0);
  market.overview.topOut = market.overview.top.filter(row => row.flow < 0);
  market.overview.flows['中证2000'] ??= market.engine.x.map(() => null);
  market.overview.total = market.engine.x.map((_, i) => i === market.engine.x.length - 1 ? null :
    Object.values(market.overview.flows).reduce((total, values) => total + (values[i] ?? 0), 0));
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
  const tabIds = ['s-rep', 's-flow', 's-test'];
  let scrolledTo;
  const sections = tabIds.map(id => Object.assign(get(id), {
    id, dataset: { title: id }, scrollIntoView() { scrolledTo = id; }
  }));
  const chapters = tabIds.map(id => ({
    hash: '#' + id,
    addEventListener(name, callback) { this[name] = callback; },
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; }
  }));
  const location = { hash: '' };
  const historyEvents = {};
  const charts = new Map();
  const environment = {
    document: {
      getElementById: get,
      querySelectorAll: selector => selector === 'main > section' ? sections : chapters,
      createElement() {
        const node = element();
        Object.defineProperty(node, 'id', { set: id => elements.set(id, node) });
        return node;
      }
    },
    localStorage: { getItem: () => null, setItem() {} },
    fetch: async url => {
      assert.equal(url, '/api/divergence/charts');
      return { ok: true, json: async () => market };
    },
    window: { location, history: { pushState(_state, _unused, hash) { location.hash = hash; } },
      addEventListener(name, callback) { historyEvents[name] = callback; }, echarts: { init: node => ({
      setOption: option => charts.set([...elements].find(([, element]) => element === node)[0], option),
      resize() {}, getDom: () => node
    }) } }
  };
  const previous = Object.fromEntries(Object.keys(environment).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    for (const [key, value] of Object.entries(environment)) {
      Object.defineProperty(globalThis, key, { configurable: true, value });
    }
    await import('./site/app.mjs');
    assert.match(get('market-status').textContent, /FtShare 历史存档/);
    assert.ok(charts.has('rep-chart'));
    assert.equal(chapters[0]['aria-current'], 'location');
    assert.match(get('rep-table').innerHTML, /簇首日/);
    assert.equal(get('ctrl').children.length, 6);
    assert.equal(get('advanced-ctrl').children.length, 5);
    get('c-w').value = '10';
    get('c-w').onchange();
    assert.match(get('rep-banner').innerHTML, /滚动10D/);
    get('c-L').value = '10';
    get('reset-filters').onclick();
    assert.equal(get('c-L').value, '5');
    assert.match(get('rep-banner').innerHTML, /滚动5D/);

    get('flow-agg').value = '1';
    chapters[1].click({ button: 0, preventDefault() {} });
    assert.equal(location.hash, '#s-flow');
    assert.equal(scrolledTo, 's-flow');
    assert.equal(chapters[1]['aria-current'], 'location');
    assert.equal(chapters[0]['aria-current'], undefined);
    const daily = charts.get('flow-chart').xAxis.data.length;
    get('flow-agg').value = '5';
    get('flow-agg').onchange();
    assert.equal(charts.get('flow-chart').xAxis.data.length, Math.ceil(daily / 5));
    assert.match(get('meta-table').innerHTML, /SIM-/);

    get('ctl-mode').value = 'expanding';
    get('ctl-h').value = '20';
    get('split-mode').value = 'expanding';
    get('nav').children[2].onclick();
    assert.equal(location.hash, '#s-test');
    assert.equal(chapters[2]['aria-current'], 'location');
    for (const id of ['ctl-buy', 'ctl-sell', 'split-chart', 'path-chart']) assert.ok(charts.has(id), id);
    assert.match(get('t-rep').innerHTML, /扩展窗口/);
    location.hash = '#s-flow';
    historyEvents.hashchange();
    assert.equal(chapters[1]['aria-current'], 'location');
  } finally {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test('daily chart reads accept validated updates and fall back on stale, damaged or unavailable data', async () => {
  const x = ['2026-01-05', '2026-01-06'];
  const values = [1, 2];
  const series = keys => Object.fromEntries(keys.map(key => [key, values]));
  const base = {
    schema: 1,
    source: {
      provider: 'FtShare', kind: 'api', digest: 'a'.repeat(64), marketDate: x[1], flowDate: x[1],
      retrievedAt: '2026-01-07T01:00:00Z', refreshWindow: { start: x[0], end: x[1] },
      reportedStart: x[0], observedDays: 2, completeDays: 2, fundCount: 1
    },
    engine: { x, sse_t150: values, ...series(indexes.map(symbol => 'idx_' + symbol.slice(0, 6))),
      ...series(['all', ...families].map(name => 'fr_' + name)) },
    overview: { x, total: values, sse: values, coverage: { valid: [1, 1], expected: [1, 1] },
      meta: [{ code: '510300.SH', name: '示例', family: '沪深300', track: '000300', inception: x[0], aum_last: null, aum_date: null }],
      flows: series(families), topIn: [], topOut: [] }
  };
  const latest = structuredClone(base);
  latest.source.retrievedAt = '2026-01-07T02:00:00Z';
  const get = value => ({ get: async (key, options) => {
    assert.equal(key, 'divergence:daily:display:v1');
    assert.equal(options.type, 'json');
    return value;
  } });
  const request = new Request('https://example.org/api/divergence/charts');
  const updated = await divergenceDaily(request, get(latest), base);
  assert.equal(updated.headers.get('x-ftshare-daily-source'), 'published');
  assert.deepEqual(await updated.json(), validateMarketSnapshot(latest));
  const invalid = structuredClone(latest);
  invalid.overview.total = [];
  for (const store of [get(base), get(invalid), get(null), { get: async () => { throw new Error('unavailable'); } }]) {
    const fallback = await divergenceDaily(request, store, latest);
    assert.equal(fallback.headers.get('x-ftshare-daily-source'), 'embedded');
    assert.deepEqual(await fallback.json(), latest);
  }
  assert.equal((await divergenceDaily(request, get(null), null)).status, 404);
  const head = await divergenceDaily(new Request(request, { method: 'HEAD' }), get(latest), null);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});
