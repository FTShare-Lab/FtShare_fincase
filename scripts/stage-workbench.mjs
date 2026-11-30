import { copyFile, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetFiles } from '../cases/workbench/src/http.js';
import { addSiteNavigation } from './lib/site-navigation.mjs';

const root = fileURLToPath(new URL('../cases/workbench/', import.meta.url));
const requireEtf = createRequire(new URL('../cases/etf/package.json', import.meta.url));
const api = ['/api', '/api/catalog', '/api/instruments', '/api/search', '/api/dates', '/api/resolve'];

export async function stageWorkbench(directory, vix, cases) {
  const { build } = requireEtf('esbuild');
  const pages = assetFiles.filter(([, , type]) => type === 'text/html');
  await Promise.all(assetFiles.filter(([, , type]) => type !== 'text/html')
    .map(([route, filename]) => copyFile(join(root, 'public', filename), join(directory, route))));
  const assets = await Promise.all(pages.map(async ([route, filename, type]) => [
    route, { file: addSiteNavigation(await readFile(join(root, 'public', filename), 'utf8'), 'workbench', cases), type }
  ]));
  const routes = api.concat(pages.map(([route]) => route));
  const worker = join(directory, '_worker.js');
  const scratch = await mkdtemp(join(tmpdir(), 'ftshare-case-worker-'));
  try {
    const etf = join(scratch, 'etf.mjs');
    await rename(worker, etf);
    await build({
      stdin: {
        contents: `
          import etf from ${JSON.stringify(etf)};
          import { createEngine } from ${JSON.stringify(join(root, 'src/engine.js'))};
          import { createRequestHandler } from ${JSON.stringify(join(root, 'src/http.js'))};
          import { limitPresentation } from ${JSON.stringify(fileURLToPath(new URL('./lib/presentation-access.mjs', import.meta.url)))};
          const assets = new Map(${JSON.stringify(assets)});
          const workbenchRoutes = new Set(${JSON.stringify(routes)});
          const vix = ${JSON.stringify(JSON.stringify(vix))};
          let workbench;
          export default {
            async fetch(request, env, context) {
              const path = new URL(request.url).pathname;
              const limited = limitPresentation(request, path);
              if (limited) return limited;
              if (path === '/api/vix/charts') {
                if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
                return new Response(request.method === 'HEAD' ? null : vix, { headers: {
                  'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=120',
                  'x-robots-tag': 'noindex, nofollow', 'x-content-type-options': 'nosniff'
                } });
              }
              if (path === '/vix/data/board.json' || path === '/vix/data/view.json') {
                return new Response(null, { status: 410, headers: { 'cache-control': 'no-store' } });
              }
              if (workbenchRoutes.has(path)) {
                workbench ||= createEngine().then(engine => createRequestHandler(engine, assets));
                return (await workbench)(request);
              }
              return etf.fetch(request, env, context);
            }
          };
        `,
        resolveDir: root
      },
      outfile: worker, bundle: true, format: 'esm', platform: 'browser',
      target: 'es2022', minify: true, legalComments: 'inline'
    });
    const pagesRoutes = join(directory, '_routes.json');
    const config = JSON.parse(await readFile(pagesRoutes, 'utf8'));
    config.include.push(...routes.filter(route => !route.startsWith('/api/')));
    config.include.push('/vix/data/board.json', '/vix/data/view.json');
    await writeFile(pagesRoutes, JSON.stringify(config) + '\n');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
