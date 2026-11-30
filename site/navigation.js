const prefetched = new Set();
let hoverTimer;

function prefetch(link) {
  if (!link || link.hasAttribute('aria-current') || navigator.connection?.saveData ||
      navigator.connection?.effectiveType?.endsWith('2g')) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || url.pathname === location.pathname || prefetched.has(url.pathname)) return;
  prefetched.add(url.pathname);
  const hint = document.createElement('link');
  hint.rel = 'prefetch';
  hint.href = url.pathname;
  document.head.append(hint);
}

const internalLink = target => target instanceof Element
  ? target.closest('.ft-case-link, .ft-side-community')
  : null;
document.addEventListener('pointerover', event => {
  const link = internalLink(event.target);
  if (event.pointerType !== 'mouse' || !link || link.contains(event.relatedTarget)) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => prefetch(link), 100);
});
document.addEventListener('pointerout', event => {
  const link = internalLink(event.target);
  if (link && !link.contains(event.relatedTarget)) clearTimeout(hoverTimer);
});
document.addEventListener('focusin', event => prefetch(internalLink(event.target)));

const root = document.documentElement;
const colorScheme = matchMedia('(prefers-color-scheme: dark)');
const themeButton = document.querySelector('[data-ft-theme-toggle]');
function updateThemeButton() {
  const next = root.dataset.theme === 'dark' ? '浅色' : '深色';
  const label = '切换到' + next + '主题';
  themeButton.setAttribute('aria-label', label);
  themeButton.title = label;
}
function setTheme(mode) {
  root.dataset.themeMode = mode;
  root.dataset.theme = mode === 'system' ? (colorScheme.matches ? 'dark' : 'light') : mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', root.dataset.theme === 'dark' ? '#09171f' : '#f2f6f6');
  updateThemeButton();
  window.dispatchEvent(new CustomEvent('ftshare:theme-change'));
}
themeButton.hidden = false;
themeButton.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('ftshare-theme', next); } catch {}
  setTheme(next);
});
updateThemeButton();
// The ETF page also supports theme changes in its standalone build.
window.addEventListener('ftshare:theme-change', updateThemeButton);
if (document.body.dataset.ftNavigation !== 'etf') {
  colorScheme.addEventListener('change', () => {
    if (root.dataset.themeMode === 'system') setTheme('system');
  });
}

const chapters = [...document.querySelectorAll('.ft-etf-chapters a')].map(link => ({
  link, target: document.getElementById(link.hash.slice(1))
}));
if (chapters.length) {
  const header = document.querySelector('.ft-nav');
  let frame;
  function updateChapter() {
    frame = undefined;
    const readingLine = header.getBoundingClientRect().bottom + 36;
    const visible = chapters.filter(({ target }) => target && !target.hidden);
    const current = visible.findLast(({ target }) => target.getBoundingClientRect().top <= readingLine);
    for (const chapter of chapters) {
      if (chapter === current) chapter.link.setAttribute('aria-current', 'location');
      else chapter.link.removeAttribute('aria-current');
    }
  }
  function scheduleChapterUpdate() {
    frame ??= requestAnimationFrame(updateChapter);
  }
  window.addEventListener('scroll', scheduleChapterUpdate, { passive: true });
  window.addEventListener('resize', scheduleChapterUpdate);
  window.addEventListener('pageshow', scheduleChapterUpdate);
  scheduleChapterUpdate();
}
