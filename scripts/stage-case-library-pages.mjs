import { createHash } from 'node:crypto';
import { appendFile, copyFile, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { preparePages } from '../cases/etf/scripts/lib/pages.mjs';
import { buildCaseLibrary } from './build-case-library.mjs';
import { stageWorkbench } from './stage-workbench.mjs';
import { vixDisplay } from './lib/vix-display.mjs';
import { addSiteNavigation } from './lib/site-navigation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const requireEtf = createRequire(new URL('../cases/etf/package.json', import.meta.url));
const vixFiles = [
  'style.css', 'math.js', 'data-status.js',
  'assets/ftai-mark.svg', 'assets/ECHARTS-LICENSE.txt',
  'data/update-status.json', 'data/health.json'
];

async function requireFile(path) {
  const file = await lstat(path).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    throw new Error('缺少发布文件 ' + path);
  });
  if (!file.isFile()) throw new Error('发布文件须为普通文件 ' + path);
}

async function stageBasis(directory, cases) {
  const { build } = requireEtf('esbuild');
  const source = join(root, 'cases/basis/site');
  const output = join(directory, 'basis');
  const dependencies = join(root, 'cases/etf/node_modules');
  const [{ outputFiles }, html] = await Promise.all([
    build({ entryPoints: [join(source, 'app.js')], nodePaths: [dependencies],
      bundle: true, write: false, format: 'esm', target: 'es2022', minify: true, legalComments: 'eof' }),
    readFile(join(source, 'index.html'), 'utf8')
  ]);
  const [{ contents }] = outputFiles;
  const bundle = 'app-' + createHash('sha256').update(contents).digest('hex').slice(0, 16) + '.js';
  await Promise.all([
    copyFile(join(source, 'basis.css'), join(output, 'basis.css')),
    copyFile(join(source, 'sample.mjs'), join(output, 'sample.mjs')),
    copyFile(join(dependencies, 'echarts/LICENSE'), join(output, 'ECHARTS-LICENSE.txt')),
    copyFile(join(dependencies, 'echarts/NOTICE'), join(output, 'ECHARTS-NOTICE.txt')),
    copyFile(join(dependencies, 'zrender/LICENSE'), join(output, 'ZRENDER-LICENSE.txt')),
    copyFile(join(dependencies, 'echarts/node_modules/tslib/LICENSE.txt'), join(output, 'TSLIB-LICENSE.txt')),
    writeFile(join(output, bundle), contents),
    writeFile(join(output, 'index.html'), addSiteNavigation(html.replace('/basis/app.js', '/basis/' + bundle), 'basis', cases, 'basis-monitor')),
    appendFile(join(directory, '_headers'), `/basis/${bundle}\n  Cache-Control: public, max-age=31536000, immutable\n`)
  ]);
}

export async function stageCaseLibraryPages(vixDirectory, { buildDirectory = join(root, 'dist') } = {}) {
  const [vixHtml, vixApp, data] = await Promise.all(['index.html', 'app.js', 'data/board.json']
    .map(file => readFile(join(vixDirectory, file), 'utf8')));
  const vix = vixDisplay(JSON.parse(data));
  const chartEndpoint = '/api/vix/charts';
  const sourceFetch = "let res=await fetch('data/view.json',options);\n if(res.status===404)res=await fetch('data/board.json',options);";
  if (!vixApp.includes(sourceFetch)) throw new Error('The VIX chart loader changed; verify its public data boundary');
  const attributionFiles = vixHtml.includes('src="/assets/attribution.js"')
    ? ['assets/attribution.js', 'assets/analytics-catalog.js']
    : [];
  await Promise.all([
    ...vixFiles.map(file => requireFile(join(vixDirectory, file))),
    ...attributionFiles.map(file => requireFile(join(vixDirectory, '..', file)))
  ]);

  await mkdir(buildDirectory, { recursive: true });
  const directory = await mkdtemp(join(buildDirectory, 'case-library-pages-'));
  try {
    const etf = await preparePages(join(root, 'cases/etf'), { destination: directory });
    await mkdir(join(directory, 'etf'));
    await mkdir(join(directory, 'basis'));
    const divergenceRoute = 'cases/etf-divergence';
    const divergenceSource = join(root, divergenceRoute, 'site');
    const divergenceOutput = join(directory, divergenceRoute);
    await mkdir(divergenceOutput, { recursive: true });
    const etfHtml = await readFile(join(directory, 'index.html'), 'utf8');
    // The workbench build replaces this entrypoint later, so keep this import separate.
    const { default: etfWorker } = await import(pathToFileURL(join(directory, '_worker.js')).href + '?flow-preview');
    const flow = await etfWorker.fetch(new Request('https://etf.jtxaionline.com/api/board'));
    if (!flow.ok) throw new Error('无法读取已构建的 ETF 日度数据');
    const cases = await buildCaseLibrary(directory, { flowBoard: await flow.json() });
    await Promise.all([
      writeFile(join(directory, 'etf/index.html'), addSiteNavigation(etfHtml, 'etf', cases, 'etf-flow')),
      copyFile(join(directory, 'style.css'), join(directory, 'etf/style.css')),
      stageBasis(directory, cases),
      ...['app.mjs', 'signal.mjs', 'sample.mjs', 'style.css', 'plotly.min.js', 'PLOTLY-LICENSE.txt'].map(file =>
        copyFile(join(divergenceSource, file), join(divergenceOutput, file))),
      readFile(join(divergenceSource, 'index.html'), 'utf8')
        .then(html => writeFile(join(divergenceOutput, 'index.html'), addSiteNavigation(html, 'etf-divergence', cases, 'etf-divergence'))),
      ...vixFiles.map(async file => {
        const destination = join(directory, 'vix', file);
        await mkdir(dirname(destination), { recursive: true });
        await copyFile(join(vixDirectory, file), destination);
      }),
      ...attributionFiles.map(file => copyFile(join(vixDirectory, '..', file), join(directory, file)))
    ]);
    const publicVixHtml = vixHtml.replace('href="data/view.json"', 'href="' + chartEndpoint + '"')
      .replace('src="assets/echarts.min.js"', 'src="/echarts.min.js"')
      .replace('<a class="official" href="/">ETF资金看板</a>', '');
    await writeFile(join(directory, 'vix/index.html'), addSiteNavigation(publicVixHtml, 'vix', cases, 'vix-watch'));
    await writeFile(join(directory, 'vix/app.js'), vixApp.replace(sourceFetch,
      "const res=await fetch('" + chartEndpoint + "',options);")
      .replace('AbortSignal.timeout(20000)', 'AbortSignal.timeout(12000)')
      .replace('const edge=nav.getBoundingClientRect().bottom+48;', 'const edge=100;')
      .replace("const link=links[index];nav.scrollTo({left:link.offsetLeft-nav.offsetLeft-(nav.clientWidth-link.offsetWidth)/2,behavior:'auto'});", ''));
    await writeFile(join(directory, 'robots.txt'), 'User-agent: *\nDisallow: /api/\nDisallow: /vix/data/\n');

    await Promise.all(cases.map(item => requireFile(join(directory, item.entry, 'index.html'))));
    const aliases = cases.filter(item => item.url + '/' !== item.entry);
    await writeFile(join(directory, '_redirects'), aliases.map(item => `${item.url} ${item.entry} 302`).join('\n') +
      '\n/vix/assets/echarts.min.js /echarts.min.js 301\n');
    await stageWorkbench(directory, vix, cases);
    return { ...etf, cases: cases.map(item => item.url) };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [flag, directory, ...rest] = process.argv.slice(2);
  if (flag !== '--vix' || !directory || rest.length) {
    throw new Error('用法 node scripts/stage-case-library-pages.mjs --vix <VIX 发布目录>');
  }
  console.log(JSON.stringify(await stageCaseLibraryPages(resolve(directory))));
}
