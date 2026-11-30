import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addSiteNavigation, copyNavigationAssets, inlineNavigationCSS } from './lib/site-navigation.mjs';

const origin = 'https://etf.jtxaionline.com';
const repository = 'https://github.com/FTShare-Lab/FtShare_fincase';
const guide = repository + '/blob/main/CONTRIBUTING.md';
const root = fileURLToPath(new URL('../', import.meta.url));
const characters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => value.replace(/[&<>"']/g, character => characters[character]);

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
  return `<a class="case-card" data-case="${entry.id}" href="${entry.entry}">
    <div class="case-card-art"><img src="${entry.preview}" alt="${escape(entry.title)}图表预览" loading="lazy" decoding="async"></div>
    <p class="case-card-status">${escape(entry.data)}</p>
    <h3>${escape(entry.title)}</h3>
    <p class="case-card-question">${escape(entry.description)}</p>
    <span class="case-card-footer"><span>作者 ${escape(entry.author)}</span><span class="case-card-open">打开案例</span></span>
  </a>`;
}

export async function buildCaseLibrary(output, { previewPath } = {}) {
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
  const home = addSiteNavigation(homeTemplate.replaceAll('<!-- REPOSITORY -->', repository)
    .replace('<!-- ETF_ANCHORS -->', anchors.join(' '))
    .replace('<!-- CASE_COUNT -->', `<span class="case-count">${cases.length} 个案例</span>`)
    .replace('<!-- CASE_CARDS -->', () => cases.map(card).join('\n')), 'home');

  await Promise.all([
    mkdir(join(output, 'library/previews'), { recursive: true }),
    mkdir(join(output, 'contribute'), { recursive: true })
  ]);
  await Promise.all([
    writeFile(join(output, 'index.html'), home),
    writeFile(join(output, 'contribute/index.html'), addSiteNavigation(contribution.replaceAll('<!-- REPOSITORY -->', repository), 'contribute')),
    copyNavigationAssets(output),
    writeFile(join(output, 'library/home.css'), css),
    writeFile(join(output, 'library/home.js'), js),
    writeFile(join(output, 'library/catalog.json'), JSON.stringify({ version: 1, repository, origin: 'bundled', cases }, null, 2) + '\n'),
    ...images.map(image => writeFile(join(output, image.route), image.content))
  ]);
  if (previewPath) {
    const navigationCss = await inlineNavigationCSS();
    let preview = home.replace('<link rel="stylesheet" href="/library/home.css">', () => '<style>' + css + '</style>')
      .replace('<link rel="stylesheet" href="/library/navigation.css">', () => '<style>' + navigationCss + '</style>')
      .replace('<script type="module" src="/library/navigation.js"></script>', '')
      .replace('<script type="module" src="/library/home.js"></script>', '')
      .replace(/\s*<a href="\/create">创建看板<\/a>/, '')
      .replaceAll('href="/contribute/"', `href="${guide}"`)
      .replaceAll('href="/', `href="${origin}/`);
    for (const image of images) {
      preview = preview.replaceAll(`src="${image.route}"`, `src="data:image/jpeg;base64,${image.content.toString('base64')}"`);
    }
    await writeFile(previewPath, preview);
  }
  return cases;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cases = await buildCaseLibrary(join(root, 'dist/case-library'), {
    previewPath: join(root, 'dist/FtShare-case-library-preview.html')
  });
  console.log(`Built ${cases.length} FtShare cases in dist/case-library`);
}
