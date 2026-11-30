import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addSiteNavigation, copyNavigationAssets, escapeHtml, inlineNavigationCSS } from './lib/site-navigation.mjs';
import { renderFlowPreview } from './lib/flow-preview.mjs';

const origin = 'https://etf.jtxaionline.com';
const repository = 'https://github.com/FTShare-Lab/FtShare_fincase';
const guide = repository + '/blob/main/CONTRIBUTING.md';
const root = fileURLToPath(new URL('../', import.meta.url));

function casesFrom(text) {
  const entries = JSON.parse(text);
  const ids = new Set();
  return entries.map(entry => {
    if (!/^[a-z][a-z0-9-]*$/.test(entry.id) || ids.has(entry.id) ||
        !/^\/(?:[a-z0-9-]+\/)+$/.test(entry.entry) ||
        !/^cases\/(?:[a-z0-9-]+\/)+$/.test(entry.source)) {
      throw new Error('无效或重复的案例入口 ' + entry.id);
    }
    ids.add(entry.id);
    return { ...entry, kind: 'local', url: '/cases/' + entry.id, preview: '/library/previews/' + entry.id + '.jpg',
      source: repository + '/tree/main/' + entry.source };
  });
}

function card(entry) {
  return `<a class="case-card" data-case="${entry.id}" data-kind="${escapeHtml(entry.dataKind ?? '')}" href="${entry.entry}">
    <p class="case-card-status">${escapeHtml(entry.data)}</p>
    <h3>${escapeHtml(entry.title)}</h3>
    <p class="case-card-question">${escapeHtml(entry.description)}</p>
    <svg class="case-card-arrow" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 10h12m-5-5 5 5-5 5"/></svg>
    ${entry.author === 'FtShare' ? '' : `<p class="case-card-author">作者 ${escapeHtml(entry.author)}</p>`}
  </a>`;
}

export async function buildCaseLibrary(output, { previewPath, flowBoard } = {}) {
  const [homeTemplate, contribution, manifest, css, js, etf] = await Promise.all([
    readFile(join(root, 'site/index.html'), 'utf8'),
    readFile(join(root, 'site/contribute.html'), 'utf8'),
    readFile(join(root, 'site/cases.json'), 'utf8'),
    readFile(join(root, 'site/home.css'), 'utf8'),
    readFile(join(root, 'site/home.js'), 'utf8'),
    readFile(join(root, 'cases/etf/src/index.html'), 'utf8')
  ]);
  const cases = casesFrom(manifest);
  const images = await Promise.all(cases.map(async entry => ({
    route: entry.preview,
    content: await readFile(join(root, 'site/previews', entry.id + '.jpg'))
  })));
  const anchors = [...new Set(['top', ...Array.from(etf.matchAll(/href="#([\w-]+)"/g), match => match[1])])];
  const home = addSiteNavigation(homeTemplate.replace('<!-- ETF_ANCHORS -->', anchors.join(' '))
    .replace('<!-- FLOW_PREVIEW -->', () => renderFlowPreview(flowBoard))
    .replace('<!-- CASE_CARDS -->', () => cases.map(card).join('\n')), 'home', cases);

  await Promise.all([
    mkdir(join(output, 'library/previews'), { recursive: true }),
    mkdir(join(output, 'contribute'), { recursive: true })
  ]);
  await Promise.all([
    writeFile(join(output, 'index.html'), home),
    writeFile(join(output, 'contribute/index.html'), addSiteNavigation(contribution.replaceAll('<!-- REPOSITORY -->', repository), 'contribute', cases)),
    copyNavigationAssets(output),
    writeFile(join(output, 'library/home.css'), css),
    writeFile(join(output, 'library/home.js'), js),
    writeFile(join(output, 'library/catalog.json'), JSON.stringify({ version: 1, repository, origin: 'bundled', cases }, null, 2) + '\n'),
    ...images.map(image => writeFile(join(output, image.route), image.content))
  ]);
  if (previewPath) {
    const [navigationCss, navigationJs] = await Promise.all([inlineNavigationCSS(), readFile(join(root, 'site/navigation.js'), 'utf8')]);
    const preview = home.replace('<link rel="stylesheet" href="/library/home.css">', () => '<style>' + css + '</style>')
      .replace('<link rel="stylesheet" href="/library/navigation.css">', () => '<style>' + navigationCss + '</style>')
      .replace('<script type="module" src="/library/home.js"></script>', '')
      .replace('href="/#case-library"', 'href="#case-library"')
      .replaceAll('href="/contribute/"', `href="${guide}"`)
      .replaceAll('href="/', `href="${origin}/`)
      .replace('<script type="module" src="/library/navigation.js"></script>', () => '<script type="module">' + navigationJs + '</script>');
    await writeFile(previewPath, preview);
  }
  return cases;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cases = await buildCaseLibrary(join(root, 'dist/case-library'), {
    previewPath: join(root, 'dist/FtShare-case-library-preview.html'),
    flowBoard: JSON.parse(await readFile(join(root, 'cases/etf/data/demo-seed.json'), 'utf8'))
  });
  console.log(`Built ${cases.length} FtShare cases in dist/case-library`);
}
