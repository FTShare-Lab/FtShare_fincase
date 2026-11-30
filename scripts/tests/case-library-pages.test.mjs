import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { contributionFiles } from '../../cases/workbench/public/case-export.js';
import { stageCaseLibraryPages } from '../stage-case-library-pages.mjs';
import { renderFlowPreview } from '../lib/flow-preview.mjs';

test('the home chart stops at the archived date and leaves incomplete days blank', () => {
  const homeChart = renderFlowPreview({ latest_flow_date: '2026-11-26', broad: {
    dates: ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'], total: [-115.3, 462.8, null, 99]
  } });
  assert.match(homeChart, /<strong>—<\/strong> 亿元/);
  assert.match(homeChart, /2026-11-26<\/time> 日度归档/);
  assert.match(homeChart, /1 个交易日数据缺失/);
  assert.equal((homeChart.match(/<rect /g) ?? []).length, 2);
  assert.doesNotMatch(homeChart, /2026-11-27/);
  assert.match(renderFlowPreview(), /资金数据暂不可用/);
});

test('the official Pages package keeps case pages, the library catalog and the workbench', async t => {
  const fixture = await mkdtemp(join(tmpdir(), 'ftshare-case-library-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const vixDirectory = join(fixture, 'vix');
  const day = '2026-11-27';
  const archivedVix = { calendar: [day], minDate: day, asOf: day,
    series: [{ id: 'csi300', records: [{ date: day, close: 4010, vix: 18, turnover: 1234 }] }],
    etfs: [{ id: 'csi300', symbol: '510300.SH', records: [{ date: day, close: 4.12, netFlow: 2, nav: 9, shares: 1234 }] }] };
  const files = {
    'index.html': '<html><head><link href="data/view.json"><script type="module" src="/assets/attribution.js"></script></head><body><a class="official" href="/">ETF资金看板</a><nav id="vixNav"></nav></body></html>',
    'app.js': "let res=await fetch('data/view.json',options);\n if(res.status===404)res=await fetch('data/board.json',options);",
    'style.css': '', 'math.js': '', 'data-status.js': '',
    'assets/echarts.min.js': '', 'assets/ftai-mark.svg': '', 'assets/ECHARTS-LICENSE.txt': '',
    'data/board.json': JSON.stringify(archivedVix), 'data/view.json': '{}', 'data/update-status.json': '{}', 'data/health.json': '{}',
    '../assets/attribution.js': 'import "./analytics-catalog.js";', '../assets/analytics-catalog.js': '',
    'excluded.tmp': 'not a public asset'
  };
  for (const [name, content] of Object.entries(files)) {
    const path = join(vixDirectory, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  }

  const { directory } = await stageCaseLibraryPages(vixDirectory, { buildDirectory: fixture });
  const read = path => readFile(join(directory, path), 'utf8');
  const home = await read('index.html');
  assert.match(home, /<h1 id="hero-title">金融数据看板<\/h1>/);
  assert.match(home, /<figure class="flow-chart">/);
  assert.equal((home.match(/<rect class="flow-bar/g) ?? []).length, 14);
  assert.doesNotMatch(home, /<iframe|echarts|\/api\//);
  assert.match(await read('etf/index.html'), /ETF 资金观测台/);
  const basis = await read('basis/index.html');
  assert.match(basis, /合成样例/);
  assert.doesNotMatch(basis, /\/library\/home\.css|\/echarts\.min\.js/);
  const basisBundle = basis.match(/src="\/basis\/(app-[a-f0-9]{16}\.js)"/)?.[1];
  assert.ok(basisBundle);
  assert.ok((await read('basis/' + basisBundle)).length < 0.65 * (await read('echarts.min.js')).length);
  assert.ok((await read('_headers')).includes('/basis/' + basisBundle + '\n  Cache-Control: public, max-age=31536000, immutable'));
  const divergence = await read('cases/etf-divergence/index.html');
  assert.match(divergence, /宽基 ETF 份额背离信号/);
  assert.match(divergence, /合成样例/);
  assert.match(divergence, /href="\/library\/navigation.css"/);
  for (const file of ['app.mjs', 'sample.mjs', 'signal.mjs', 'style.css', 'plotly.min.js', 'PLOTLY-LICENSE.txt']) {
    assert.ok((await read('cases/etf-divergence/' + file)).length);
  }
  await assert.rejects(read('cases/etf-divergence/data.js'), { code: 'ENOENT' });
  await assert.rejects(read('cases/synthetic-csi300-vix-observation/index.html'), { code: 'ENOENT' });
  assert.match(await read('vix/index.html'), /\/api\/vix\/charts/);
  await assert.rejects(read('vix/data/view.json'), { code: 'ENOENT' });
  await assert.rejects(read('vix/data/board.json'), { code: 'ENOENT' });
  assert.equal(await read('assets/attribution.js'), files['../assets/attribution.js']);
  await assert.rejects(read('vix/excluded.tmp'), { code: 'ENOENT' });
  assert.match(await read('contribute/index.html'), /FTShare-Lab\/FtShare_fincase\/blob\/main\/CONTRIBUTING\.md/);
  assert.equal(await read('_redirects'), '/cases/etf-flow /etf/ 302\n/cases/vix-watch /vix/ 302\n/cases/basis-monitor /basis/ 302\n/vix/assets/echarts.min.js /echarts.min.js 301\n');
  const caseRoutes = ['/etf/', '/vix/', '/basis/', '/cases/etf-divergence/'];
  const linkPaths = html => [...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]);
  function checkNavigation(html, active) {
    const nav = html.match(/<nav id="ft-site-links" class="ft-nav-links" aria-label="全站导航">([\s\S]+?)<\/nav>/)?.[1];
    assert.ok(nav);
    if (caseRoutes.includes(active)) {
      const links = html.match(/<nav class="ft-side-cases" aria-label="案例导航">([\s\S]+?)<\/nav>/)?.[1];
      assert.ok(links);
      assert.deepEqual(linkPaths(links), caseRoutes);
      assert.equal(links.match(/href="([^"]+)" aria-current="page"/)?.[1], active);
      assert.deepEqual(linkPaths(nav), ['/create', '/contribute/']);
      assert.match(html, /aria-controls="ft-side" aria-expanded="false"/);
    } else {
      const menu = nav.match(/<details class="ft-case-menu">\s*<summary class="ft-case-trigger">案例库<\/summary>([\s\S]+?)<\/details>/);
      assert.ok(menu);
      assert.deepEqual(linkPaths(menu[1]), ['/#case-library', ...caseRoutes]);
      assert.deepEqual(linkPaths(nav.replace(menu[0], '')), ['/create', '/contribute/']);
      assert.equal(nav.match(/href="([^"]+)" aria-current="page"/)?.[1], active);
    }
    assert.match(html, /href="\/library\/navigation.css"/);
    assert.match(html, /<header class="ft-nav">[\s\S]+class="ft-nav-toggle" aria-controls="ft-site-links" aria-expanded="false"/);
    assert.equal((html.match(/体验 FtShare/g) ?? []).length, 1);
    assert.match(html, /<footer class="ft-footer">[\s\S]*href="https:\/\/ftai\.chat\/ftshare\?/);
  }
  for (const [file, active] of [['index.html', '/#case-library'], ['etf/index.html', '/etf/'], ['vix/index.html', '/vix/'],
    ['basis/index.html', '/basis/'], ['cases/etf-divergence/index.html', '/cases/etf-divergence/'],
    ['contribute/index.html', '/contribute/']]) checkNavigation(await read(file), active);
  for (const file of ['etf/index.html', 'vix/index.html', 'basis/index.html']) {
    const chartPage = await read(file);
    assert.match(chartPage, /aria-controls="ft-side" aria-expanded="false"/);
    const sidebar = chartPage.match(/<aside class="ft-side"[\s\S]*?<\/aside>/)?.[0];
    assert.match(sidebar, /图表目录/);
    assert.doesNotMatch(sidebar, /全站导航/);
    assert.doesNotMatch(chartPage, /class="(?:section-nav|chart-sidebar)"/);
  }

  let redirect;
  runInNewContext(await read('library/home.js'), {
    document: { body: { dataset: { etfAnchors: home.match(/data-etf-anchors="([^"]+)"/)[1] } } },
    URLSearchParams,
    location: { hash: '#radar', search: '?utm_source=github', replace: url => { redirect = url; } }
  });
  assert.equal(redirect, '/etf/?utm_source=github#radar');
  runInNewContext(await read('library/home.js'), {
    document: { body: { dataset: { etfAnchors: 'radar' } } },
    URLSearchParams,
    location: { hash: '', search: '?view=existing-share', replace: url => { redirect = url; } }
  });
  assert.equal(redirect, '/workbench?view=existing-share');

  const { default: worker } = await import(pathToFileURL(join(directory, '_worker.js')));
  const origin = 'https://etf.jtxaionline.com';
  const assets = {
    async fetch(request) {
      assert.equal(new URL(request.url).pathname, '/library/catalog.json');
      return new Response(request.method === 'HEAD' ? null : await read('library/catalog.json'), {
        headers: { 'content-type': 'application/json' }
      });
    }
  };
  const catalog = await worker.fetch(new Request(origin + '/api/cases'), { ASSETS: assets });
  const data = await catalog.json();
  assert.equal(data.repository, 'https://github.com/FTShare-Lab/FtShare_fincase');
  assert.deepEqual(data.cases.map(item => item.entry), caseRoutes);
  for (const entry of data.cases) {
    assert.ok(!home.includes(`src="${entry.preview}"`));
    const image = await readFile(join(directory, entry.preview));
    assert.deepEqual([...image.subarray(0, 3)], [255, 216, 255]);
  }
  assert.equal(await (await worker.fetch(new Request(origin + '/api/cases', { method: 'HEAD' }), { ASSETS: assets })).text(), '');
  assert.equal((await worker.fetch(new Request(origin + '/api/cases', { method: 'POST' }), { ASSETS: assets })).status, 405);
  const health = await (await worker.fetch(new Request(origin + '/api/health'))).json();
  assert.match(health.latest_flow_date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Object.hasOwn(health, 'latest_market_date'));
  const request = (route, options) => worker.fetch(new Request(origin + route, options), { ASSETS: assets });
  const vix = await (await request('/api/vix/charts')).json();
  assert.deepEqual(vix.series[0].records[0], { date: day, close: 4010, vix: 18 });
  assert.deepEqual(vix.etfs[0].records[0], { date: day, close: 4.12, netFlow: 2 });
  assert.equal((await request('/vix/data/board.json')).status, 410);
  assert.equal((await request('/vix/data/view.json')).status, 410);
  assert.equal((await request('/api/vix/charts', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.match(await (await request('/create')).text(), /从空白开始/);
  assert.match(await (await request('/workbench')).text(), /保存草稿/);
  const preview = await (await request('/preview')).text();
  for (const path of ['/create', '/workbench', '/preview']) checkNavigation(await (await request(path)).text(), '/create');
  assert.match(preview, /FTShare-Lab\/FtShare_fincase\/fork/);
  assert.doesNotMatch(preview, /ftshare-dashboard-cases/);
  const workbench = await (await request('/api/catalog')).json();
  assert.ok(workbench.datasets.every(dataset => dataset.snapshots.every(snapshot => snapshot.mode === 'sample')));
  const resolveView = config => request('/api/resolve', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  });
  const resolved = await resolveView(workbench.presets.find(preset => preset.id === 'etf').config);
  assert.equal(resolved.status, 200);
  const board = await resolved.json();
  assert.ok(board.charts.length > 0);
  assert.match(await (await request(board.viewUrl)).text(), /保存草稿/);
  const legacy = await (await resolveView(workbench.templates[0].example)).json();
  const legacySearch = new URL(legacy.viewUrl, origin).search;
  assert.match(await (await request('/workbench' + legacySearch)).text(), /src="\/app.js"/);
  const exportFiles = contributionFiles(board, { slug: 'etf-example', author: 'FtShare', description: '验证样例贡献包' });
  assert.deepEqual(Object.keys(exportFiles), ['cases/etf-example/README.md', 'cases/etf-example/view.json']);
  assert.deepEqual(JSON.parse(exportFiles['cases/etf-example/view.json']), board.config);
  assert.equal((await resolveView({ ...board.config, records: [{ nav: 123 }] })).status, 422);
  assert.throws(() => contributionFiles(board,
    { slug: 'basis-monitor', author: 'FtShare', description: '保留的案例地址' }), /新的英文案例标识/);
  assert.equal((await request('/api/load', { method: 'POST' })).status, 405);
});
