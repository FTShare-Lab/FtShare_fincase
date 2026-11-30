const anchor = location.hash.slice(1);
if (new URLSearchParams(location.search).has('view')) {
  location.replace('/workbench' + location.search + location.hash);
} else if (document.body.dataset.etfAnchors.split(' ').includes(anchor)) {
  location.replace('/etf/' + location.search + location.hash);
}
