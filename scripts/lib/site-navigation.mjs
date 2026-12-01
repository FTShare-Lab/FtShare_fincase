import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = fileURLToPath(new URL('../../site/', import.meta.url));
const logo = `<img class="ft-brand-light" src="/library/ftshare-wordmark.svg" alt="" width="130" height="24"><img class="ft-brand-dark" src="/library/ftshare-wordmark-dark.svg" alt="" width="130" height="24">`;
const themeButton = `<button class="ft-theme-button" type="button" data-ft-theme-toggle aria-label="切换主题" hidden>
  <svg class="ft-theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M19 5l-1.4 1.4"/></svg>
  <svg class="ft-theme-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 14.2A9 9 0 0 1 9.8 3.2a9 9 0 1 0 11 11Z"/></svg>
</button>`;
const chartDirectories = {
  etf: /<nav class="chart-directory"[\s\S]*?<\/nav>/,
  vix: /<nav id="vixNav"[\s\S]*?<\/nav>/,
  basis: /<nav class="basis-page-links"[\s\S]*?<\/nav>/
};
const characters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = value => value.replace(/[&<>"']/g, character => characters[character]);

export function addSiteNavigation(html, section, cases, activeCaseId) {
  const side = cases.length > 0;
  const current = isCurrent => isCurrent ? ' aria-current="page"' : '';
  const brand = `<a class="ft-nav-brand" href="/" aria-label="FtShare 首页 · 有智能的金融数据">${logo}<span class="ft-nav-slogan">有智能的金融数据</span></a>`;
  const communityLink = `<a class="ft-nav-community" href="/contribute/"${current(section === 'contribute')}>开源社区</a>`;
  const product = section === 'etf' ? 'a-share-etf-board' : section === 'vix' ? 'a-share-vix-board' : 'fincase-' + section;
  const experience = `<a class="ft-nav-experience" data-ftshare-link="header_cta" href="https://ftai.chat/ftshare?utm_source=${product}&amp;utm_medium=referral&amp;utm_campaign=ftshare-ecosystem&amp;utm_content=header_cta" target="_blank" rel="noopener noreferrer"><span class="ft-nav-cta-prefix">即刻</span><span>体验 FtShare</span><span class="ft-nav-external" aria-hidden="true">↗</span></a>`;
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
  if (section === 'etf') {
    const chapters = [];
    const groups = /<div class="directory-group"><a class="directory-section" href="#(part[123])">[^<]+<\/a>([\s\S]*?)<\/div>/g;
    for (const [, id, links] of chartLinks.matchAll(groups)) {
      const content = `<div class="section-content" id="${id}Content">`;
      const title = html.match(new RegExp(`aria-controls="${id}Content"><span class="section-number">[^<]+</span><span>([^<]+)</span>`))?.[1];
      if (!title || !html.includes(content)) throw new Error('Missing ETF section ' + id);
      chapters.push({ id, title });
      html = html.replace(content, content + `<nav class="ft-etf-chart-links" aria-label="${escapeHtml(title)}图表">${links}</nav>`);
    }
    chapters.push({ id: 'radar', title: 'ETF 异动雷达', radar: true });
    if (chapters.length !== 4) throw new Error('Expected three directory groups and the ETF radar');
    chartLinks = `<div class="ft-etf-chapters" aria-label="本页章节">${chapters.map(({ id, title, radar }) =>
      `<a href="#${id}"${radar ? ' data-radar-link hidden' : ''}>${title}</a>`).join('')}</div>`;
  }
  if (section === 'etf-divergence' && activeCaseId) {
    const chapters = [...html.matchAll(/<section id="([a-z][\w-]*)" data-title="([^"]+)">/g)];
    chartLinks = `<div class="ft-divergence-chapters" role="group" aria-label="背离信号目录">${chapters.map(([, id, title]) =>
      `<a href="#${id}">${escapeHtml(title)}</a>`).join('')}</div>`;
  }
  if (section === 'etf') html = html.replace(/<div class="top-line">[\s\S]*?(?=<div class="hero-heading")/, '');
  if (section === 'vix') html = html.replace(/<div class="topline">[\s\S]*?(?=<div class="hero")/, '');
  if (section === 'workbench') html = html.replace(/<button[^>]+id="theme"[^>]*>[^<]*<\/button>/, '')
    .replace(/<a class="brand"[^>]+href="\/"[\s\S]*?<\/a>/, '');
  const nav = `<header class="ft-nav">
    <div class="ft-nav-inner">
      ${brand}
      <div class="ft-nav-actions">${themeButton}${communityLink}${experience}</div>
    </div>
  </header>`;
  const caseGroup = kind => cases.filter(item => item.kind === kind).map(item => {
    const selected = item.id === activeCaseId;
    const title = escapeHtml(item.navTitle ?? item.title);
    const chapters = selected && chartLinks ? `<div class="ft-case-chapters">${chartLinks}</div>` : '';
    return `<li class="ft-side-case"><a class="ft-case-link" href="${item.entry}"${current(selected)}>
      <span>${title}</span>${kind === 'community' ? `<small>${escapeHtml(item.author)}</small>` : ''}</a>${chapters}</li>`;
  }).join('\n');
  const community = caseGroup('community');
  const sidebar = `<aside class="ft-side" id="ft-side" aria-label="金融案例">
    <div class="ft-side-panel">
      <div class="ft-side-scroll">
        <nav aria-label="站点导航">
          <h2 class="ft-side-title">金融案例</h2>
          <ul class="ft-side-cases" aria-label="金融案例">
            ${caseGroup('local')}
            ${community}
          </ul>
        </nav>
      </div>
    </div>
  </aside>`;
  return html
    .replace('</head>', '<script src="/library/theme.js"></script>\n<link rel="stylesheet" href="/library/navigation.css">\n<script type="module" src="/library/navigation.js"></script>\n</head>')
    .replace(/<body\b([^>]*)>(\s*<a class="skip-link"[^>]*>[^<]*<\/a>)?/i, ($match, attributes, skip = '') =>
      `<body${attributes} data-ft-navigation="${section}"${side ? ' data-ft-sidebar' : ''}>${skip}\n${nav}${side ? '\n<div class="ft-page-layout">\n' + sidebar + '\n<div class="ft-dashboard-content">' : ''}`)
    .replace('</body>', side ? '</div>\n</div>\n</body>' : '</body>');
}

export async function copyNavigationAssets(output) {
  const dest = join(output, 'library');
  await mkdir(dest, { recursive: true });
  await Promise.all([
    ...['navigation.css', 'navigation.js', 'theme.js', 'ftshare-wordmark.svg', 'ftshare-wordmark-dark.svg']
      .map(name => copyFile(join(directory, name), join(dest, name))),
    copyFile(new URL('../../cases/etf/src/assets/ftai-mark.svg', import.meta.url), join(dest, 'ftai-mark.svg'))
  ]);
}
