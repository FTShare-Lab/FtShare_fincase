import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../../site/', import.meta.url));
const tools = [
  ['workbench', '/create', '工作台'],
  ['contribute', '/contribute/', '贡献']
];
const characters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = value => value.replace(/[&<>"']/g, character => characters[character]);

export function addSiteNavigation(html, section, cases, activeCaseId) {
  const side = section === 'etf' || section === 'vix';
  const current = isCurrent => isCurrent ? ' aria-current="page"' : '';
  const brand = '<a class="ft-nav-brand" href="/" aria-label="FtShare 案例库首页"><span class="ft-nav-mark" aria-hidden="true"><i></i><i></i><i></i></span>FtShare</a>';
  const siteLinks = `<nav id="ft-site-links" class="ft-nav-links" aria-label="全站导航">
    <details class="ft-case-menu">
      <summary class="ft-case-trigger">案例库</summary>
      <div class="ft-case-list">
        <a class="ft-case-overview" href="/#case-library"${current(section === 'home')}>查看全部案例</a>
        ${cases.map(item => `<a href="${item.entry}"${current(item.id === activeCaseId)}>${escapeHtml(item.title)}</a>`).join('\n')}
      </div>
    </details>
    ${tools.map(([name, path, label]) => `<a href="${path}"${current(section === name)}>${label}</a>`).join('\n')}
  </nav>`;
  const github = '<a class="ft-nav-source" href="https://github.com/FTShare-Lab/FtShare_fincase">GitHub <span aria-hidden="true">↗</span></a>';
  const product = section === 'etf' ? 'a-share-etf-board' : section === 'vix' ? 'a-share-vix-board' : 'fincase-' + section;
  const experience = `<a class="ft-nav-experience" data-ftshare-link="header_cta" href="https://ftai.chat/ftshare?utm_source=${product}&amp;utm_medium=referral&amp;utm_campaign=ftshare-ecosystem&amp;utm_content=header_cta" target="_blank" rel="noopener noreferrer">即刻体验 FtShare <span aria-hidden="true">↗</span></a>`;
  let chartLinks = '';
  if (side) {
    html = html.replace(/<a class="official(?:-link)?"[^>]*href="https:\/\/ftai\.chat\/ftshare[^"]*"[^>]*>\s*即刻体验 FtShare[\s\S]*?<\/a>/, '');
    const source = section === 'etf' ? /<nav class="chart-directory"[\s\S]*?<\/nav>/ : /<nav id="vixNav"[\s\S]*?<\/nav>/;
    html = html.replace(source, match => { chartLinks = match; return ''; });
    if (!chartLinks) throw new Error('Missing chart directory for ' + section);
    if (section === 'etf') html = html.replace(/<aside class="chart-sidebar"[\s\S]*?<\/aside>/, '')
      .replace(/<button class="nav-backdrop"[^>]*><\/button>/, '')
      .replace(/<nav class="section-nav"[\s\S]*?<\/nav>/, '');
  }
  const nav = `<header class="ft-nav">
    <div class="ft-nav-inner">
      ${brand}
      ${siteLinks}
      <div class="ft-nav-actions">
        ${github}
        ${experience}
        <button class="ft-nav-toggle" data-ft-toggle="site" aria-controls="ft-site-links" aria-expanded="true" aria-label="收起全站导航" type="button" hidden>收起导航</button>
      </div>
    </div>
  </header>`;
  const sidebar = `<button id="ft-side-launch" class="ft-side-button" type="button" aria-controls="ft-side" aria-expanded="false" aria-label="展开侧边导航" hidden>
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M8 4v12"/></svg>
  </button>
  <div class="ft-side-backdrop" id="ft-side-backdrop" hidden></div>
  <aside class="ft-side" id="ft-side" aria-label="侧边导航">
    <div class="ft-side-head">${brand}<button id="ft-side-close" class="ft-side-button" type="button" aria-label="收起侧边导航" hidden>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M8 4v12m5-9-3 3 3 3"/></svg>
    </button></div>
    <div class="ft-side-scroll">${siteLinks}
      <details class="ft-side-directory" open><summary>图表目录</summary>${chartLinks}</details>
    </div>
    <div class="ft-side-footer">${experience}${github}</div>
  </aside>`;
  return html
    .replace('</head>', '<link rel="stylesheet" href="/library/navigation.css">\n<script type="module" src="/library/navigation.js"></script>\n</head>')
    .replace(/<body\b([^>]*)>/i, ($match, attributes) => `<body${attributes} data-ft-navigation="${section}"${side ? ' data-ft-sidebar' : ''}>\n${side ? sidebar : nav}`);
}

export async function copyNavigationAssets(output) {
  const dest = join(output, 'library');
  await mkdir(dest, { recursive: true });
  await Promise.all(['navigation.css', 'navigation.js'].map(name => copyFile(join(directory, name), join(dest, name))));
}

export function inlineNavigationCSS() {
  return readFile(join(directory, 'navigation.css'), 'utf8');
}
