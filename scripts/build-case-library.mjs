import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addSiteNavigation, copyNavigationAssets, escapeHtml } from './lib/site-navigation.mjs';
import { loadCommunityCases } from './lib/community-cases.mjs';

const repository = 'https://github.com/FTShare-Lab/FtShare_fincase';
const root = fileURLToPath(new URL('../', import.meta.url));

function casesFrom(text) {
  const ids = new Set();
  return JSON.parse(text).map(entry => {
    if (!/^[a-z][a-z0-9-]*$/.test(entry.id) || ids.has(entry.id) ||
        !/^\/(?:[a-z0-9-]+\/)+$/.test(entry.entry) ||
        !/^cases\/(?:[a-z0-9-]+\/)+$/.test(entry.source)) {
      throw new Error('无效或重复的案例入口 ' + entry.id);
    }
    ids.add(entry.id);
    return { ...entry, kind: 'local', preview: '/library/previews/' + entry.id + '.jpg' };
  });
}

async function writeCommunityCase(output, entry, board, cases) {
  const data = JSON.stringify(board).replaceAll('<', '\\u003c');
  const title = escapeHtml(entry.title);
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} · FtShare</title>
  <link rel="stylesheet" href="/author.css">
  <script defer src="/echarts.min.js"></script>
  <script type="module" src="/community-case.js"></script>
</head><body>
<main class="author-wrap author-main community-page">
  <header class="community-heading">
    <h1 id="preview-title">${title}</h1>
    <p>${escapeHtml(entry.description)}</p>
    <p id="preview-summary" class="muted">模拟样例</p>
    <p class="community-byline">作者 <strong>${escapeHtml(entry.author)}</strong>
      <a href="${entry.source}">查看源码</a>
      <a href="${escapeHtml(board.viewUrl)}">在工作台打开</a>
    </p>
  </header>
  <p id="case-status" class="feedback" role="status"></p>
  <div id="preview-charts" class="preview-charts" aria-busy="true"></div>
</main>
<script id="case-board" type="application/json">${data}</script>
</body></html>`;
  const folder = join(output, entry.entry);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'index.html'), addSiteNavigation(html, 'community', cases, entry.id));
}

export async function buildCaseLibrary(output, { communityDirectory = join(root, 'cases') } = {}) {
  const [contribution, manifest, css] = await Promise.all([
    readFile(join(root, 'site/contribute.html'), 'utf8'),
    readFile(join(root, 'site/cases.json'), 'utf8'),
    readFile(join(root, 'site/contribute.css'), 'utf8')
  ]);
  const builtIn = casesFrom(manifest);
  const community = await loadCommunityCases(communityDirectory, new Set(builtIn.map(item => item.id)));
  const cases = [...builtIn, ...community].map(({ board, ...item }) => ({
    ...item, url: '/cases/' + item.id, source: repository + '/tree/main/' + item.source
  }));
  const catalogEntries = new Map(cases.map(item => [item.id, item]));
  await Promise.all([
    mkdir(join(output, 'library/previews'), { recursive: true }),
    mkdir(join(output, 'contribute'), { recursive: true })
  ]);
  await Promise.all([
    writeFile(join(output, 'contribute/index.html'), addSiteNavigation(contribution.replaceAll('<!-- REPOSITORY -->', repository), 'contribute', cases)),
    copyNavigationAssets(output),
    writeFile(join(output, 'library/contribute.css'), css),
    writeFile(join(output, 'library/catalog.json'), JSON.stringify({ version: 1, repository, origin: 'bundled', cases }, null, 2) + '\n'),
    ...builtIn.map(async item => writeFile(join(output, item.preview), await readFile(join(root, 'site/previews', item.id + '.jpg')))),
    ...community.map(item => writeCommunityCase(output, catalogEntries.get(item.id), item.board, cases))
  ]);
  return cases;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cases = await buildCaseLibrary(join(root, 'dist/case-library'));
  console.log(`Built ${cases.length} FtShare cases in dist/case-library`);
}
