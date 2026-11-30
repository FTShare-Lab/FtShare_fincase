const slugPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const reserved = new Set(['etf-flow', 'vix-watch', 'basis', 'basis-monitor', 'index-futures-basis', 'workbench']);
const encode = new TextEncoder();
const escapeHtml = value => value.replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function canContribute(output) {
  const series = output.charts.flatMap(item => item.data.series);
  return series.length > 0 && series.every(item => item.mode === 'sample')
    && output.charts.some(item => item.data.status !== 'empty' && item.data.series.length);
}

export function contributionFiles(output, fields, assets) {
  if (!canContribute(output)) throw new Error('案例包只支持有图可预览的模拟样例。');
  const slug = fields.slug.trim();
  const author = fields.author.trim();
  const description = fields.description.trim();
  if (!slugPattern.test(slug) || slug.length > 64 || reserved.has(slug)) throw new Error('请填写新的英文案例标识。');
  if (!author || author.length > 48 || !description || description.length > 140) throw new Error('请填写作者署名和看板简介。');
  const title = output.config.title;
  const charts = output.charts.filter(item => item.data.series.length);
  const metadata = {
    id: slug, title, description, tags: [], author, kind: 'local', entry: 'index.html', data: '模拟样例',
    charts: charts.map((item, index) => ({ id: 'chart-' + (index + 1), label: item.config.title.slice(0, 40) }))
  };
  const path = 'cases/' + slug + '/';
  const files = {
    [path + 'case.json']: JSON.stringify(metadata, null, 2) + '\n',
    [path + 'README.md']: '# ' + title + '\n\n' + description + '\n\n作者 · ' + author +
      '\n\n示例由 FtShare 可视化工作台生成。图表使用模拟样例，可公开分发。\n',
    [path + 'site/index.html']: `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="./style.css">
<script defer src="/echarts.min.js"></script>
<script type="module" src="./app.js"></script>
<main class="author-wrap author-main">
<h1 id="title">${escapeHtml(title)}</h1><p class="muted" id="summary">模拟样例</p>
<p class="feedback" id="status" role="status"></p>
<section class="preview-charts" id="charts"></section>
</main>
</html>
`,
    [path + 'site/app.js']: "import { renderPreview } from './preview-render.js';\n" +
      "const el = id => document.getElementById(id);\n" +
      "try { const response = await fetch('./board.json'); if (!response.ok) throw new Error();\n" +
      "renderPreview(await response.json(), el('title'), el('summary'), el('charts'));\n" +
      "} catch { el('status').textContent = '看板数据暂不可用。'; }\n",
    [path + 'site/board.json']: JSON.stringify({ config: output.config, charts }) + '\n',
    [path + 'site/style.css']: assets.css,
    [path + 'site/charts.js']: assets.charts,
    [path + 'site/preview-render.js']: assets.render
  };
  if (Object.values(files).reduce((size, value) => size + encode.encode(value).length, 0) > 640_000) {
    throw new Error('案例包超过 640 KB。请减少图表或缩短日期区间。');
  }
  return files;
}

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function zipFiles(files) {
  const local = [];
  const directory = [];
  let offset = 0;
  let directorySize = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = encode.encode(path);
    const data = encode.encode(text);
    const crc = crc32(data);
    const header = new Uint8Array(30);
    const l = new DataView(header.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x0800, true);
    l.setUint16(12, 33, true);
    l.setUint32(14, crc, true);
    l.setUint32(18, data.length, true);
    l.setUint32(22, data.length, true);
    l.setUint16(26, name.length, true);
    local.push(header, name, data);
    const central = new Uint8Array(46);
    const c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(14, 33, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    directory.push(central, name);
    directorySize += central.length + name.length;
    offset += header.length + name.length + data.length;
  }
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, directory.length / 2, true);
  e.setUint16(10, directory.length / 2, true);
  e.setUint32(12, directorySize, true);
  e.setUint32(16, offset, true);
  return new Blob([...local, ...directory, end], { type: 'application/zip' });
}
