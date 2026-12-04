import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chinaDate, dateISO, fundDaily } from '../../etf/src/server/model.js';
import { fundStartDate } from '../../etf/src/assets/flow-math.js';

import {
  families, familyByIndex, fundSymbol, indexes, isDate, isValue, pcfTools, toolNames, validateMarketSnapshot
} from './snapshot-schema.mjs';
export { familyByIndex, indexes, validateMarketSnapshot } from './snapshot-schema.mjs';

const sum = values => values.reduce((total, value) => total + value, 0);
const dayClose = row => chinaDate(Number(row.ts_millis));
function uniqueByDate(rows, key, value, label) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Missing ' + label);
  const result = new Map();
  for (const row of rows) {
    const date = key(row);
    if (!isDate(date) || !isValue(Number(value(row))) || Number(value(row)) <= 0) {
      throw new Error('Invalid ' + label + ' observation');
    }
    const previous = result.get(date);
    if (previous && Number(value(previous)) !== Number(value(row))) {
      throw new Error('Conflicting ' + label + ' records on ' + date);
    }
    result.set(date, row);
  }
  return result;
}

export async function readMarketArchive(directory, options = {}) {
  const hash = createHash('sha256');
  async function load(name) {
    const bytes = await readFile(join(directory, name));
    hash.update(name + '\n').update(bytes);
    return JSON.parse(bytes);
  }
  const universe = await load('universe.json');
  const files = {};
  for (const row of universe) {
    if (!fundSymbol(row.symbol) || !isDate(row.inception) || !familyByIndex[row.track] || files[row.symbol]) {
      throw new Error('Invalid or duplicate research universe member');
    }
    const code = row.symbol.slice(0, 6);
    files[row.symbol] = { shares: await load('share/' + code + '.json'), navs: await load('nav/' + code + '.json') };
  }
  const market = {};
  for (const symbol of indexes) market[symbol] = await load('index/' + symbol.slice(0, 6) + '.json');
  return assembleSnapshot({ universe, files, market, options, digest: hash.digest('hex') });
}

function assembleSnapshot({ universe, files, market, options, digest }) {
  const indexMaps = {};
  for (const symbol of indexes) {
    indexMaps[symbol] = uniqueByDate(market[symbol], dayClose, row => row.close, symbol + ' index');
  }
  // The ChiNext index had the longest coverage in the supplied market archive.
  const calendar = [...indexMaps['399006.SZ'].keys()].sort();
  const nextShareDay = options.nextShareDay;
  if (nextShareDay && (!isDate(nextShareDay) || nextShareDay <= calendar.at(-1))) throw Error('Invalid next trading date for Shenzhen share attribution');
  const shareCalendar = nextShareDay ? [...calendar,nextShareDay] : calendar;
  const x = calendar.slice(1);
  const daily = new Map();
  const startByFund = new Map();
  const meta = universe.map(fund => {
    const { shares, navs } = files[fund.symbol];
    const regularShares = shares.filter(row => row.statistics_period === '日' && Number(row.fund_share) > 0);
    const regularNav = navs.filter(row => Number(row.unit_nav) > 0);
    const quotedShares = uniqueByDate(regularShares, row => dateISO(row.trade_date), row => row.fund_share, fund.symbol + ' shares');
    const quotedNav = uniqueByDate(regularNav, row => dateISO(row.nav_date), row => row.unit_nav, fund.symbol + ' NAV');
    const config = { symbol: fund.symbol, inception_date: fund.inception, listed_date: fund.listed_date };
    startByFund.set(fund.symbol, fundStartDate(config));
    const rows = fundDaily(config, [...quotedShares.values()], [...quotedNav.values()], shareCalendar);
    daily.set(fund.symbol, rows);
    return { code: fund.symbol, name: fund.name, family: familyByIndex[fund.track], track: fund.track_name,
      inception: fund.inception, aum_last: null, aum_date: null };
  });

  const overview = { x, flows: {}, total: [], coverage: { valid: [], expected: [] }, topIn: [], topOut: [], meta };
  const engine = { x, sse_t150: [] };
  const members = new Map(families.map(family => [family, meta.filter(fund => fund.family === family)]));
  members.set('all', meta);
  for (const group of members.keys()) engine['fr_' + group] = [];
  for (const family of families) overview.flows[family] = [];
  for (const symbol of indexes) {
    const rows = indexMaps[symbol];
    engine['idx_' + symbol.slice(0, 6)] = x.map(date => rows.has(date) ? Number(rows.get(date).close) : null);
  }
  const prices = overview.sse = engine.idx_000001;
  for (const [i, date] of x.entries()) {
    const previous = calendar[i];
    const priorIndex = i >= 149 ? Number(indexMaps['000001.SH'].get(calendar[i - 149])?.close) : null;
    engine.sse_t150.push(priorIndex > 0 && prices[i] !== null ? prices[i] / priorIndex - 1 : null);
    for (const [group, funds] of members) {
      const eligible = funds.filter(fund => date >= startByFund.get(fund.code));
      const records = eligible.map(fund => daily.get(fund.code));
      const flows = records.map(rows => rows[date]?.flow ?? null);
      const valid = flows.filter(isValue).length;
      const total = eligible.length && valid === eligible.length ? sum(flows) : null;
      const previousAum = records.map(rows => aum(rows[previous]));
      const denominator = previousAum.length && previousAum.every(isValue) ? sum(previousAum) : null;
      engine['fr_' + group].push(total !== null && denominator > 0 ? total / denominator * 100 : null);
      if (group === 'all') {
        overview.total.push(total);
        overview.coverage.valid.push(valid);
        overview.coverage.expected.push(eligible.length);
      } else {
        overview.flows[group].push(total);
      }
    }
    for (const fund of meta) {
      const value = aum(daily.get(fund.code)[date]);
      if (value !== null) {
        fund.aum_last = value;
        fund.aum_date = date;
      }
    }
  }
  const complete = overview.total.flatMap((value, i) => value === null ? [] : [i]);
  const marketDate = x[prices.findLastIndex(isValue)];
  const flowDate = x[complete.at(-1)];
  const source = {
    provider: 'FtShare', kind: options.kind ?? 'archive', digest, tools: toolNames,
    reportedStart: x[0], marketDate, flowDate, fundCount: meta.length,
    completeDays: complete.length, observedDays: x.length
  };
  if (Object.values(files).some(({navs}) => navs.some(r => r.filename && /^[a-f0-9]{64}$/.test(r.sha256) &&
      r.source === 'FtShare ft_v2_etf_pre_single + ft_v1_etf_pcf_etf_pcf_download'))) source.tools = [...toolNames, ...pcfTools];
  if (options.retrievedAt) source.retrievedAt = options.retrievedAt;
  if (options.refreshWindow) source.refreshWindow = options.refreshWindow;
  function describe(i) {
    const ret = window => prices[i + 1 + window] > 0 && prices[i + 1] > 0 ? prices[i + 1 + window] / prices[i + 1] - 1 : null;
    return { date: x[i], flow: overview.total[i], ret1: prices[i - 1] > 0 && prices[i] > 0 ? prices[i] / prices[i - 1] - 1 : null,
      f5: ret(5), f20: ret(20), f60: ret(60),
      fam: Object.fromEntries(families.map(family => [family, overview.flows[family][i]])) };
  }
  overview.topIn = complete.filter(i => overview.total[i] > 0).sort((a, b) => overview.total[b] - overview.total[a]).slice(0, 20).map(describe);
  overview.topOut = complete.filter(i => overview.total[i] < 0).sort((a, b) => overview.total[a] - overview.total[b]).slice(0, 20).map(describe);
  return validateMarketSnapshot({ schema: 1, source, engine, overview });
}

function aum(row) {
  if (!(Number(row?.shares) > 0 && Number(row?.nav) > 0)) return null;
  return Number(row.shares) * Number(row.nav) / 1e8;
}
