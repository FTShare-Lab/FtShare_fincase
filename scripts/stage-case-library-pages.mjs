import { copyFile, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preparePages } from '../cases/etf/scripts/lib/pages.mjs';
import { buildCaseLibrary } from './build-case-library.mjs';
import { stageWorkbench } from './stage-workbench.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const vixFiles = [
  'index.html', 'app.js', 'style.css', 'math.js', 'data-status.js',
  'assets/echarts.min.js', 'assets/ftai-mark.svg', 'assets/ECHARTS-LICENSE.txt',
  'data/board.json', 'data/view.json', 'data/update-status.json', 'data/health.json'
];

async function requireFile(path) {
  const file = await lstat(path).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    throw new Error('缺少发布文件 ' + path);
  });
  if (!file.isFile()) throw new Error('发布文件须为普通文件 ' + path);
}

export async function stageCaseLibraryPages(vixDirectory, { buildDirectory = join(root, 'dist') } = {}) {
  const vixHtml = await readFile(join(vixDirectory, 'index.html'), 'utf8');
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
    const community = 'cases/synthetic-csi300-vix-observation';
    await mkdir(join(directory, community), { recursive: true });
    const etfHtml = await readFile(join(directory, 'index.html'), 'utf8');
    await Promise.all([
      writeFile(join(directory, 'etf/index.html'), etfHtml.replace('<div class="header-actions">',
        '<div class="header-actions"><a class="official-link" href="/">案例库</a>')),
      copyFile(join(directory, 'style.css'), join(directory, 'etf/style.css')),
      ...['index.html', 'basis.css', 'app.js', 'sample.mjs'].map(file =>
        copyFile(join(root, 'cases/basis/site', file), join(directory, 'basis', file))),
      ...['index.html', 'app.js', 'board.json'].map(file =>
        copyFile(join(root, community, 'site', file), join(directory, community, file))),
      ...vixFiles.map(async file => {
        const destination = join(directory, 'vix', file);
        await mkdir(dirname(destination), { recursive: true });
        await copyFile(join(vixDirectory, file), destination);
      }),
      ...attributionFiles.map(file => copyFile(join(vixDirectory, '..', file), join(directory, file)))
    ]);
    await writeFile(join(directory, 'vix/index.html'),
      vixHtml.replace('<a class="official" href="/">ETF资金看板</a>',
        '<a class="official" href="/">案例库</a><a class="official" href="/etf/">ETF资金看板</a>'));

    const cases = await buildCaseLibrary(directory);
    await Promise.all(cases.map(item => requireFile(join(directory, item.entry, 'index.html'))));
    const aliases = cases.filter(item => item.url + '/' !== item.entry);
    await writeFile(join(directory, '_redirects'), aliases.map(item => `${item.url} ${item.entry} 302`).join('\n') + '\n');
    await stageWorkbench(directory);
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
