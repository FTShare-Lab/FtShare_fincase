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
  ? target.closest('.ft-nav-links a, .case-card, .hero-art')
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

for (const button of document.querySelectorAll('[data-ft-toggle]')) {
  const target = document.getElementById(button.getAttribute('aria-controls'));
  const scope = button.dataset.ftToggle;
  const site = scope === 'site';
  const key = site ? 'ftshare:site-nav-folded' : 'ftshare:' + document.body.dataset.ftNavigation + '-chart-nav-folded';
  function setFolded(folded) {
    target.hidden = folded;
    document.body.toggleAttribute(site ? 'data-ft-site-folded' : 'data-ft-charts-folded', folded);
    button.setAttribute('aria-expanded', String(!folded));
    const action = folded ? '展开' : '收起';
    button.setAttribute('aria-label', action + (site ? '全站导航' : '图表导航'));
    button.textContent = action + (site ? '导航' : '图表导航');
  }
  let folded = false;
  try { folded = localStorage.getItem(key) === '1'; } catch {}
  setFolded(folded);
  button.hidden = false;
  button.addEventListener('click', () => {
    folded = !folded;
    setFolded(folded);
    try { localStorage.setItem(key, folded ? '1' : '0'); } catch {}
    if (!site) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  });
}
