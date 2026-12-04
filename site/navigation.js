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
  ? target.closest('.ft-case-link, .ft-nav-community')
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
const themePicker = document.querySelector('[data-ft-theme-picker]');
function updateThemeButton() {
  if (themePicker) themePicker.value = root.dataset.themeMode;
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
themeButton.hidden = Boolean(themePicker);
if (themePicker) {
  themePicker.hidden = false;
  themePicker.addEventListener('change', () => {
    const mode = themePicker.value;
    try { localStorage.setItem('ftshare-theme', mode); } catch {}
    setTheme(mode);
  });
}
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
    const headerBottom = header.getBoundingClientRect().bottom;
    const current = chapters.findLast(({ target }) => {
      if (!target || !target.getClientRects().length) return false;
      const anchorOffset = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
      return target.getBoundingClientRect().top <= Math.max(headerBottom + 36, anchorOffset + 2);
    });
    for (const chapter of chapters) {
      if (chapter === current) chapter.link.setAttribute('aria-current', 'location');
      else chapter.link.removeAttribute('aria-current');
    }
  }
  function scheduleChapterUpdate() {
    frame ??= requestAnimationFrame(updateChapter);
  }
  document.querySelectorAll('.section-toggle').forEach(button => button.addEventListener('click', scheduleChapterUpdate));
  window.addEventListener('scroll', scheduleChapterUpdate, { passive: true });
  window.addEventListener('resize', scheduleChapterUpdate);
  window.addEventListener('pageshow', scheduleChapterUpdate);
  scheduleChapterUpdate();
}

function setupCaseDirectory() {
  const side = document.getElementById('ft-side');
  const button = side?.querySelector('.nav-toggle');
  if (!button) return;
  button.hidden = false;
  const desktop = window.matchMedia('(min-width: 941px)');
  const phone = window.matchMedia('(max-width: 660px)');
  const cases = side.querySelectorAll('.ft-case-link');
  const chapters = side.querySelector('.ft-case-chapters');
  if (chapters) {
    const original = chapters.parentElement;
    const row = document.createElement('li');
    row.className = 'ft-mobile-chapters';
    function placeChapters() {
      if (desktop.matches) {
        original.append(chapters);
        row.remove();
      } else {
        side.querySelector('#case-directory').append(row);
        row.append(chapters);
      }
    }
    placeChapters();
    desktop.addEventListener('change', placeChapters);
  }
  function updateLinkNames() {
    for (const link of cases) {
      const fullName = link.querySelector('.case-full-name').textContent.trim();
      const name = phone.matches ? link.querySelector('.case-short-name').textContent : fullName;
      link.setAttribute('aria-label', name);
      if (name === fullName) link.removeAttribute('aria-description');
      else link.setAttribute('aria-description', fullName);
    }
  }
  updateLinkNames();
  phone.addEventListener('change', updateLinkNames);
  const tip = document.createElement('div');
  tip.id = 'sidebar-label-tip';
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  document.body.append(tip);

  function hideTip() { tip.hidden = true; }
  function showTip(target) {
    hideTip();
    if (!target || !desktop.matches) return;
    if (target !== button && !document.body.hasAttribute('data-nav-folded')) return;
    const bounds = target.getBoundingClientRect();
    tip.textContent = target.getAttribute('aria-label');
    tip.hidden = false;
    tip.style.left = (side.getBoundingClientRect().right + 5) + 'px';
    tip.style.top = Math.max(4, Math.min(innerHeight - tip.offsetHeight - 4,
      bounds.top + (bounds.height - tip.offsetHeight) / 2)) + 'px';
  }
  const buttonText = button.querySelector('.nav-toggle-label');
  function updateSelectedLabel() {
    const current = side.querySelector('.ft-case-link[aria-current="page"]');
    buttonText.textContent = current?.querySelector('.case-short-name')?.textContent || '展开导航';
    const folded = button.getAttribute('aria-expanded') === 'false';
    button.setAttribute('aria-label', folded && current && !desktop.matches
      ? '展开导航，当前为' + buttonText.textContent
      : folded ? '展开导航' : '收起导航');
  }
  let foldedBySelection = false;
  function setExpanded(expanded, bySelection = false) {
    foldedBySelection = bySelection;
    document.body.toggleAttribute('data-nav-folded', !expanded);
    button.setAttribute('aria-expanded', String(expanded));
    updateSelectedLabel();
    hideTip();
    // Canvas charts on older case pages measure their container on resize.
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') === 'false';
    setExpanded(open);
    if (open && !desktop.matches) {
      const selected = side.querySelector('.ft-case-link[aria-current="page"]');
      const list = side.querySelector('#case-directory');
      if (selected && list.scrollHeight > list.clientHeight) {
        const bounds = list.getBoundingClientRect();
        const item = selected.getBoundingClientRect();
        if (item.top < bounds.top) list.scrollTop += item.top - bounds.top;
        else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
      }
    }
  });
  desktop.addEventListener('change', () => {
    if (desktop.matches && foldedBySelection) setExpanded(true);
    else updateSelectedLabel();
  });

  const url = new URL(location.href);
  if (url.searchParams.get('case-nav') === 'picked') {
    url.searchParams.delete('case-nav');
    history.replaceState(history.state, '', url);
    if (!desktop.matches) setExpanded(false, true);
  }
  side.addEventListener('click', event => {
    const link = event.target.closest('.ft-case-link');
    if (!link || desktop.matches || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        (link.target && link.target !== '_self')) return;
    const next = new URL(link.href);
    if (next.origin !== location.origin) return;
    event.preventDefault();
    if (link.hasAttribute('aria-current') && next.pathname === location.pathname) {
      setExpanded(false, true);
      button.focus({preventScroll:true});
    } else {
      next.searchParams.set('case-nav','picked');
      location.assign(next.href);
    }
  });
  updateSelectedLabel();
  const item = target => target instanceof Element && target.closest('.ft-case-link, .nav-toggle');
  side.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') showTip(item(e.target)); });
  side.addEventListener('pointerout', e => { if (item(e.target) !== item(e.relatedTarget)) hideTip(); });
  side.addEventListener('focusin', e => showTip(item(e.target)));
  side.addEventListener('focusout', hideTip);
  window.addEventListener('resize', hideTip);
  window.addEventListener('scroll', hideTip, { capture: true, passive: true });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
  window.addEventListener('pageshow', e => { if (e.persisted) setExpanded(true); });
}
setupCaseDirectory();
