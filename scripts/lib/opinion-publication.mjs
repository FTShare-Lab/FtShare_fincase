// Use the same receipt and chunk tables as the existing opinion snapshot publisher.
const latest = 'SELECT * FROM kol_snapshot ORDER BY date DESC, updated DESC, merged DESC, pr DESC LIMIT 1';
const limit = 16 * 1024 * 1024;
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function opinionPublication(request, env) {
  const db = env.CASE_PUBLICATIONS;
  if (request.method === 'GET') return db ? reply(await db.prepare(latest).first()) : reply(null, 503);
  if (request.method !== 'POST') return reply(null, 405);
  if (!env.KOL_PUBLISH_KEY || request.headers.get('authorization') !== 'Bearer ' + env.KOL_PUBLISH_KEY) return reply(null, 403);
  if (!db) return reply(null, 503);
  if (Number(request.headers.get('content-length')) > limit) return reply(null, 413);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > limit) return reply(null, 413);

  const sha = request.headers.get('x-merge-sha') ?? '';
  const pr = Number(request.headers.get('x-pr'));
  const merged = request.headers.get('x-merged-at') ?? '';
  const updated = request.headers.get('x-snapshot-updated') ?? '';
  let date;
  try {
    date = JSON.parse(new TextDecoder().decode(bytes))?.meta?.date;
  } catch {
    return reply(null, 400);
  }
  if (!/^[0-9a-f]{40}$/.test(sha) || !Number.isSafeInteger(pr) || pr < 1 ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(merged) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(updated) ||
      !/^\d{4}-\d\d-\d\d$/.test(date)) return reply(null, 400);

  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
  const receipt = db.prepare('SELECT digest FROM kol_snapshot WHERE sha=?').bind(sha);
  if (!(await receipt.first())) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    const packed = new Uint8Array(await new Response(stream).arrayBuffer());
    const writes = [];
    const chunkSize = 256 * 1024;
    const insertPart = db.prepare('INSERT OR IGNORE INTO kol_part(sha,part,body) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM kol_snapshot WHERE sha=?)');
    for (let offset = 0; offset < packed.length; offset += chunkSize) {
      writes.push(insertPart.bind(sha, writes.length, packed.slice(offset, offset + chunkSize).buffer, sha));
    }
    writes.push(db.prepare('INSERT OR IGNORE INTO kol_snapshot(sha,pr,date,updated,merged,digest) VALUES(?,?,?,?,?,?)')
      .bind(sha, pr, date, updated, merged, digest));
    await db.batch(writes);
  }
  if ((await receipt.first())?.digest !== digest) return reply({ error: 'Immutable commit differs' }, 409);
  return reply(await db.prepare(latest).first());
}

export async function opinionPage(request, env) {
  if (!['GET', 'HEAD'].includes(request.method)) return reply(null, 405);
  if (!env.CASE_PUBLICATIONS) return env.ASSETS.fetch(request);
  const shell = await env.ASSETS.fetch(new Request(request.url));
  if (!shell.ok) return shell;
  const { results } = await env.CASE_PUBLICATIONS.prepare(
    'SELECT p.body,s.digest FROM (' + latest + ') s JOIN kol_part p ON p.sha=s.sha ORDER BY p.part'
  ).all();
  if (!results.length) return request.method === 'HEAD' ? new Response(null, shell) : shell;
  const headers = new Headers(shell.headers);
  for (const name of ['etag', 'content-length', 'last-modified', 'content-encoding']) headers.delete(name);
  headers.set('cache-control', 'no-store');
  headers.set('x-ftshare-snapshot', results[0].digest);
  if (request.method === 'HEAD') return new Response(null, { headers });
  const stored = new Blob(results.map(row => new Uint8Array(row.body))).stream().pipeThrough(new DecompressionStream('gzip'));
  const json = await new Response(stored).text();
  const page = await shell.text();
  const marker = '&lt;script&gt;window.BOARD=';
  const start = page.indexOf(marker);
  const end = page.indexOf(';&lt;/script&gt;', start);
  if (start < 0 || end < 0) throw new Error('Missing opinion snapshot slot');
  const escape = { '&': '&amp;', '"': '&quot;', "'": '&#39;', '<': '\\u003c', '>': '\\u003e' };
  return new Response(page.slice(0, start + marker.length) + json.replace(/[&"'<>]/g, c => escape[c]) + page.slice(end), { headers });
}
