import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../../site/', import.meta.url));
const tools = [
  ['workbench', '/create', '工作台'],
  ['contribute', '/contribute/', '贡献指南']
];
const chartDirectories = {
  etf: /<nav class="chart-directory"[\s\S]*?<\/nav>/,
  vix: /<nav id="vixNav"[\s\S]*?<\/nav>/,
  basis: /<nav class="basis-page-links"[\s\S]*?<\/nav>/
};
const characters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = value => value.replace(/[&<>"']/g, character => characters[character]);

export function addSiteNavigation(html, section, cases, activeCaseId) {
  const side = Boolean(activeCaseId);
  const current = isCurrent => isCurrent ? ' aria-current="page"' : '';
  const brand = '<a class="ft-nav-brand" href="/" aria-label="FtShare · ETF 资金观测台"><span class="ft-nav-mark" aria-hidden="true"><i></i><i></i><i></i></span>FtShare</a>';
  const caseLinks = cases.map(item => `<a href="${item.entry}"${current(item.id === activeCaseId)}>${escapeHtml(item.title)}</a>`).join('\n');
  const caseGroup = kind => cases.filter(item => item.kind === kind).map(item => `<a href="${item.entry}"${current(item.id === activeCaseId)}>
    <span>${escapeHtml(item.title)}</span>${kind === 'community' ? `<small>${escapeHtml(item.author)}</small>` : ''}</a>`).join('\n');
  const community = caseGroup('community');
  const toolLinks = tools.map(([name, path, label]) => `<a class="ft-nav-${name}" href="${path}"${current(section === name)}>${label}</a>`).join('\n');
  const siteLinks = `<nav id="ft-site-links" class="ft-nav-links" aria-label="全站导航">
    ${side ? '' : `<details class="ft-case-menu">
      <summary class="ft-case-trigger">案例库</summary>
      <div class="ft-case-list">
        ${caseLinks}
      </div>
    </details>`}
    ${toolLinks}
  </nav>`;
  const github = '<a href="https://github.com/FTShare-Lab/FtShare_fincase">GitHub</a>';
  const product = section === 'etf' ? 'a-share-etf-board' : section === 'vix' ? 'a-share-vix-board' : 'fincase-' + section;
  const experience = `<a data-ftshare-link="header_cta" href="https://ftai.chat/ftshare?utm_source=${product}&amp;utm_medium=referral&amp;utm_campaign=ftshare-ecosystem&amp;utm_content=header_cta" target="_blank" rel="noopener noreferrer">体验 FtShare <span aria-hidden="true">↗</span></a>`;
  let chartLinks = '';
  if (section === 'etf' || section === 'vix') {
    html = html.replace(/<a class="official(?:-link)?"[^>]*href="https:\/\/ftai\.chat\/ftshare[^"]*"[^>]*>\s*即刻体验 FtShare[\s\S]*?<\/a>/, '');
  }
  if (chartDirectories[section]) {
    html = html.replace(chartDirectories[section], match => { chartLinks = match; return ''; });
    if (!chartLinks) throw new Error('Missing chart directory for ' + section);
    if (section === 'etf') html = html.replace(/<aside class="chart-sidebar"[\s\S]*?<\/aside>/, '')
      .replace(/<button class="nav-backdrop"[^>]*><\/button>/, '')
      .replace(/<nav class="section-nav"[\s\S]*?<\/nav>/, '');
  }
  const launch = `<button id="ft-side-launch" class="ft-side-button" type="button" aria-controls="ft-side" aria-expanded="false" aria-label="展开案例导航" hidden>
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M8 4v12"/></svg>案例
  </button>`;
  const nav = `<header class="ft-nav">
    <div class="ft-nav-inner ft-site-width">
      ${brand}
      ${side ? launch : ''}
      <button class="ft-nav-toggle" aria-controls="ft-site-links" aria-expanded="false" type="button" hidden>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14"/></svg>菜单
      </button>
      ${siteLinks}
    </div>
  </header>`;
  const sidebar = `<div class="ft-side-backdrop" id="ft-side-backdrop" hidden></div>
  <aside class="ft-side" id="ft-side" aria-labelledby="ft-side-title">
    <div class="ft-side-head">${brand}<button id="ft-side-close" class="ft-side-button" type="button" aria-label="收起案例导航" hidden>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M8 4v12m5-9-3 3 3 3"/></svg>
    </button></div>
    <div class="ft-side-scroll">
      <nav class="ft-side-cases" aria-label="案例导航"><p id="ft-side-title">案例库</p>
        ${caseGroup('local')}
        ${community ? `<p>社区案例</p>${community}` : ''}
      </nav>
      ${chartLinks ? `<details class="ft-side-charts"><summary>当前看板图表</summary>${chartLinks}</details>` : ''}
    </div>
    <nav class="ft-side-tools" aria-label="工作台与贡献">${toolLinks}</nav>
  </aside>`;
  const footer = `<footer class="ft-footer">
    <div class="ft-site-width ft-footer-inner"><a class="ft-footer-brand" href="/">FtShare</a>${github}${experience}</div>
  </footer>`;
  return html
    .replace('</head>', '<link rel="stylesheet" href="/library/navigation.css">\n<script type="module" src="/library/navigation.js"></script>\n</head>')
    .replace(/<body\b([^>]*)>(\s*<a class="skip-link"[^>]*>[^<]*<\/a>)?/i, ($match, attributes, skip = '') =>
      `<body${attributes} data-ft-navigation="${section}"${side ? ' data-ft-sidebar' : ''}>${skip}\n${nav}${side ? '\n' + sidebar + '\n<div class="ft-dashboard-content">' : ''}`)
    .replace('</body>', `${side ? '</div>\n' : ''}${footer}\n</body>`);
}

export async function copyNavigationAssets(output) {
  const dest = join(output, 'library');
  await mkdir(dest, { recursive: true });
  await Promise.all(['navigation.css', 'navigation.js'].map(name => copyFile(join(directory, name), join(dest, name))));
}
