import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../../site/', import.meta.url));
const links = [
  ['home', '/', '案例库'],
  ['etf', '/etf/', 'ETF'],
  ['vix', '/vix/', 'VIX'],
  ['basis', '/basis/', '基差'],
  ['workbench', '/create', '工作台'],
  ['contribute', '/contribute/', '贡献']
];

export function addSiteNavigation(html, section) {
  const nav = `<header class="ft-nav">
    <div class="ft-nav-inner">
      <a class="ft-nav-brand" href="/" aria-label="FtShare 案例库首页"><span class="ft-nav-mark" aria-hidden="true"><i></i><i></i><i></i></span>FtShare</a>
      <nav id="ft-site-links" class="ft-nav-links" aria-label="全站导航">${links.map(([name, path, label]) =>
        `<a href="${path}"${section === name ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
      <div class="ft-nav-actions">
        <a class="ft-nav-source" href="https://github.com/FTShare-Lab/FtShare_fincase">GitHub <span aria-hidden="true">↗</span></a>
        <button class="ft-nav-toggle" data-ft-toggle="site" aria-controls="ft-site-links" aria-expanded="true" aria-label="收起全站导航" type="button" hidden>收起导航</button>
      </div>
    </div>
  </header>`;
  const page = html
    .replace('</head>', '<link rel="stylesheet" href="/library/navigation.css">\n<script type="module" src="/library/navigation.js"></script>\n</head>')
    .replace(/<body\b([^>]*)>/i, ($match, attributes) => `<body${attributes} data-ft-navigation="${section}">\n${nav}`);
  const chartNav = section === 'etf' ? /<nav class="section-nav"[\s\S]*?<\/nav>/
    : section === 'vix' ? /<nav id="vixNav"[\s\S]*?<\/nav>/ : null;
  return chartNav ? page.replace(chartNav, navigation => `<div class="ft-chart-nav">
    <div class="ft-chart-links" id="ft-chart-links">${navigation}</div>
    <button class="ft-nav-toggle" data-ft-toggle="charts" aria-controls="ft-chart-links" aria-expanded="true" aria-label="收起图表导航" type="button" hidden>收起图表导航</button>
  </div>`) : page;
}

export async function copyNavigationAssets(output) {
  const dest = join(output, 'library');
  await mkdir(dest, { recursive: true });
  await Promise.all(['navigation.css', 'navigation.js'].map(name => copyFile(join(directory, name), join(dest, name))));
}

export function inlineNavigationCSS() {
  return readFile(join(directory, 'navigation.css'), 'utf8');
}
