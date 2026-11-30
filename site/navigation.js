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
  ? target.closest('.ft-nav-links a, .ft-side-cases a, .ft-side-tools a')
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

const header = document.querySelector('.ft-nav');
const caseMenu = header.querySelector('.ft-case-menu');
const navToggle = header.querySelector('.ft-nav-toggle');
const mobile = matchMedia('(max-width: 620px)');
const navOpen = () => navToggle.getAttribute('aria-expanded') === 'true';

function setNavOpen(open) {
  navToggle.setAttribute('aria-expanded', String(open));
  if (!open && caseMenu) caseMenu.open = false;
}

navToggle.hidden = false;
navToggle.addEventListener('click', () => setNavOpen(!navOpen()));
mobile.addEventListener('change', () => setNavOpen(false));
document.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest('.ft-nav a');
  if (caseMenu && (!caseMenu.contains(event.target) || link)) caseMenu.open = false;
  if (navOpen() && (!header.contains(event.target) || link)) setNavOpen(false);
});
header.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (caseMenu?.open) {
    event.preventDefault();
    caseMenu.open = false;
    caseMenu.querySelector('summary').focus();
  } else if (navOpen()) {
    event.preventDefault();
    setNavOpen(false);
    navToggle.focus();
  }
});

const sidebar = document.getElementById('ft-side');
if (sidebar) {
  const launch = document.getElementById('ft-side-launch');
  const close = document.getElementById('ft-side-close');
  const backdrop = document.getElementById('ft-side-backdrop');
  const compact = matchMedia('(max-width: 940px)');
  const desktopKey = 'ftshare:dashboard-sidebar-folded';
  const read = key => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  };
  const save = (key, folded) => {
    try { localStorage.setItem(key, folded ? '1' : '0'); } catch {}
  };
  let desktopFolded = read(desktopKey);
  const rest = [...document.body.children].filter(node => node !== sidebar && node !== backdrop);
  const chartDirectory = sidebar.querySelector('.ft-side-charts');
  if (chartDirectory && location.hash) {
    chartDirectory.open = [...chartDirectory.querySelectorAll('a')].some(link => link.hash === location.hash);
  }

  function setOpen(open) {
    const drawer = compact.matches && open;
    if (drawer) setNavOpen(false);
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
