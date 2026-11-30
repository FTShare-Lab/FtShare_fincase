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

const caseMenu = document.querySelector('.ft-case-menu');
if (caseMenu) {
  const trigger = caseMenu.querySelector('summary');
  document.addEventListener('click', event => {
    if (!caseMenu.contains(event.target) || event.target.closest('.ft-case-list a')) caseMenu.open = false;
  });
  caseMenu.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !caseMenu.open) return;
    event.preventDefault();
    caseMenu.open = false;
    trigger.focus();
  });
}

for (const button of document.querySelectorAll('[data-ft-toggle]')) {
  const target = document.getElementById(button.getAttribute('aria-controls'));
  const key = 'ftshare:site-nav-folded';
  function setFolded(folded) {
    target.hidden = folded;
    document.body.toggleAttribute('data-ft-site-folded', folded);
    button.setAttribute('aria-expanded', String(!folded));
    const action = folded ? '展开' : '收起';
    button.setAttribute('aria-label', action + '全站导航');
    button.textContent = action + '导航';
  }
  let folded = false;
  try { folded = localStorage.getItem(key) === '1'; } catch {}
  setFolded(folded);
  button.hidden = false;
  button.addEventListener('click', () => {
    folded = !folded;
    setFolded(folded);
    try { localStorage.setItem(key, folded ? '1' : '0'); } catch {}
  });
}

const sidebar = document.getElementById('ft-side');
if (sidebar) {
  const launch = document.getElementById('ft-side-launch');
  const close = document.getElementById('ft-side-close');
  const backdrop = document.getElementById('ft-side-backdrop');
  const directory = sidebar.querySelector('.ft-side-directory');
  const compact = matchMedia('(max-width: 940px)');
  const desktopKey = 'ftshare:sidebar-folded';
  const directoryKey = 'ftshare:' + document.body.dataset.ftNavigation + '-directory-folded';
  const read = key => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  };
  const save = (key, folded) => {
    try { localStorage.setItem(key, folded ? '1' : '0'); } catch {}
  };
  let desktopFolded = read(desktopKey);
  const rest = [...document.body.children].filter(node => ![sidebar, launch, backdrop].includes(node));

  function setOpen(open) {
    const drawer = compact.matches && open;
    if (!open && caseMenu) caseMenu.open = false;
    sidebar.hidden = !open;
    launch.hidden = open;
    launch.setAttribute('aria-expanded', String(open));
    backdrop.hidden = !drawer;
    document.body.toggleAttribute('data-ft-side-folded', !open);
    document.body.toggleAttribute('data-ft-drawer-open', drawer);
    for (const node of rest) node.inert = drawer;
    if (drawer) {
      sidebar.setAttribute('role', 'dialog');
      sidebar.setAttribute('aria-modal', 'true');
    } else {
      sidebar.removeAttribute('role');
      sidebar.removeAttribute('aria-modal');
    }
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  function toggle(open, moveFocus = true) {
    if (!compact.matches) {
      desktopFolded = !open;
      save(desktopKey, desktopFolded);
    }
    setOpen(open);
    if (moveFocus) (open ? close : launch).focus({ preventScroll: true });
  }
  close.hidden = false;
  directory.open = !read(directoryKey);
  directory.addEventListener('toggle', () => save(directoryKey, !directory.open));
  if (location.hash && directory.querySelector('a[href="' + CSS.escape(location.hash) + '"]')) directory.open = true;
  setOpen(!compact.matches && !desktopFolded);
  launch.addEventListener('click', () => toggle(true));
  close.addEventListener('click', () => toggle(false));
  backdrop.addEventListener('click', () => toggle(false));
  compact.addEventListener('change', () => setOpen(!compact.matches && !desktopFolded));
  sidebar.addEventListener('click', event => {
    if (compact.matches && event.target.closest('a[href^="#"]')) toggle(false);
  });
  sidebar.addEventListener('keydown', event => {
    if (!compact.matches || event.defaultPrevented) return;
    if (event.key === 'Escape') toggle(false);
    if (event.key !== 'Tab') return;
    const visible = [...sidebar.querySelectorAll('a[href],button,summary')].filter(node => node.getClientRects().length);
    const edge = event.shiftKey ? visible[0] : visible.at(-1);
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? visible.at(-1) : visible[0])?.focus();
  });
}
