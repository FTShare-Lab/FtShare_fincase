// These keys are written by the scheduled collector. Browser requests never fetch upstream.
export async function sectorDisplay(request, cache, now = Date.now()) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, {status:405});
  const path = new URL(request.url).pathname;
  let key = 'sector:week';
  if (path !== '/api/sector-flow/week') {
    const day = /^\/api\/sector-flow\/day\/(\d{8})$/.exec(path)?.[1];
    const chinaDay = ms => new Date(ms + 8 * 3600000).toISOString().slice(0,10).replaceAll('-','');
    if (!day || day < chinaDay(now - 6 * 86400000) || day > chinaDay(now)) return new Response(null, {status:404});
    key = 'sector:day:' + day;
  }
  const headers = {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff'};
  let value;
  try { value = await cache?.get(key); } catch { /* retain the dated chart in the viewer */ }
  if (!value) return new Response(request.method === 'HEAD' ? null : '{"error":"行情快照暂不可用"}', {status:503,headers});
  return new Response(request.method === 'HEAD' ? null : value, {headers});
}
