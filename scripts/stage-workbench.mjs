import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetFiles } from '../cases/workbench/src/http.js';

const root = fileURLToPath(new URL('../cases/workbench/', import.meta.url));
const requireEtf = createRequire(new URL('../cases/etf/package.json', import.meta.url));
const api = ['/api', '/api/catalog', '/api/instruments', '/api/search', '/api/dates', '/api/resolve'];

export async function stageWorkbench(directory) {
  const { build } = requireEtf('esbuild');
  const assets = await Promise.all(assetFiles.map(async ([route, filename, type]) => [
    route, { file: await readFile(join(root, 'public', filename), 'utf8'), type }
  ]));
  const routes = api.concat(assetFiles.map(([route]) => route));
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
          const assets = new Map(${JSON.stringify(assets)});
          const workbenchRoutes = new Set(${JSON.stringify(routes)});
          let workbench;
          export default {
            async fetch(request, env, context) {
              if (workbenchRoutes.has(new URL(request.url).pathname)) {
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
    await writeFile(pagesRoutes, JSON.stringify(config) + '\n');
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
