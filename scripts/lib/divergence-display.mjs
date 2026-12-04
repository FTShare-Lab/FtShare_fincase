import { validateMarketSnapshot } from '../../cases/etf-divergence/scripts/snapshot-schema.mjs';

export async function divergenceDaily(request, store, embedded) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });

  let snapshot = embedded;
  let source = 'embedded';
  if (store) {
    try {
      const candidate = await store.get('divergence:daily:display:v1', { type: 'json', cacheTtl: 60 });
      if (candidate?.source?.kind === 'api' && candidate.engine?.x?.at(-1) === candidate.source.marketDate) {
        const validated = validateMarketSnapshot(candidate);
        const next = validated.source;
        const previous = embedded?.source;
        if (!previous || (next.marketDate >= previous.marketDate && next.flowDate >= previous.flowDate &&
            (!previous.retrievedAt || Date.parse(next.retrievedAt) >= Date.parse(previous.retrievedAt)))) {
          snapshot = validated;
          source = 'published';
        }
      }
    } catch {
      // Keep the validated build snapshot when the daily read or validation fails.
    }
  }
  if (!snapshot) return new Response(null, { status: 404 });
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(snapshot), {
    headers: {
      'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, max-age=120',
      'x-robots-tag': 'noindex, nofollow', 'x-ftshare-daily-source': source
    }
  });
}
