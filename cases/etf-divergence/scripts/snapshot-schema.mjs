export const indexes = ['000001.SH', '000300.SH', '000016.SH', '000905.SH', '000852.SH', '399006.SZ', '000688.SH'];
export const familyByIndex = {
  '000300': '沪深300', '000016': '上证50', '000905': '中证500', '000852': '中证1000',
  '932000': '中证2000', '399006': '创业板', '399673': '创业板', '000688': '科创',
  '000698': '科创', '000510': '中证A500', '000010': '其他宽基', '000001': '其他宽基',
  '000906': '其他宽基', '930050': '其他宽基', '399330': '其他宽基'
};
export const families = [...new Set(Object.values(familyByIndex))];
export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
export const isValue = value => typeof value === 'number' && Number.isFinite(value);
const optionalReal = value => value === null || isValue(value);
export const fundSymbol = value => /^[0-9]{6}\.(SH|SZ)$/.test(value);
export const pcfTools = ['ft_v2_etf_pre_single', 'ft_v1_etf_pcf_etf_pcf_download'];
export const toolNames = ['ft_v2_etf_share', 'ft_v2_etf_net_value', 'ft_v1_index_candlesticks'];

export function validateMarketSnapshot(snapshot) {
  const { schema, source, engine, overview } = snapshot ?? {};
  if (schema !== 1 || source?.provider !== 'FtShare' || !['archive', 'api'].includes(source.kind) ||
      !/^[a-f0-9]{64}$/.test(source.digest) || !isDate(source.marketDate) || !isDate(source.flowDate) ||
      source.flowDate > source.marketDate || !Array.isArray(overview?.meta) ||
      overview.meta.length !== source.fundCount || !overview.meta.length ||
      overview.meta.some(fund => !fundSymbol(fund.code)) || new Set(overview.meta.map(fund => fund.code)).size !== source.fundCount) {
    throw new Error('FtShare source, dates or research universe not validated');
  }
  const dates = engine?.x;
  if (!Array.isArray(dates) || !dates.length || dates.some((date, i) => !isDate(date) || i && date <= dates[i - 1]) ||
      source.reportedStart !== dates[0] || source.observedDays !== dates.length) {
    throw new Error('Invalid FtShare trading date sequence');
  }
  const indexKeys = indexes.map(symbol => 'idx_' + symbol.slice(0, 6));
  const flowKeys = ['all', ...families].map(group => 'fr_' + group);
  const series = [overview.total, overview.sse, engine.sse_t150,
    ...indexKeys.map(key => engine[key]), ...flowKeys.map(key => engine[key]),
    ...families.map(family => overview.flows?.[family])];
  if (series.some(values => !Array.isArray(values) || values.length !== dates.length || !values.every(optionalReal)) ||
      source.flowDate !== dates[overview.total.findLastIndex(isValue)] ||
      source.marketDate !== dates[overview.sse.findLastIndex(isValue)] ||
      source.completeDays !== overview.total.filter(isValue).length || source.completeDays < 2) {
    throw new Error('Invalid FtShare series or coverage');
  }
  const { valid, expected } = overview.coverage ?? {};
  if (!Array.isArray(overview.x) || overview.x.length !== dates.length ||
      !Array.isArray(valid) || !Array.isArray(expected) || valid.length !== dates.length || expected.length !== dates.length ||
      dates.some((date, i) => overview.x[i] !== date || overview.sse[i] !== engine.idx_000001[i] ||
        !Number.isInteger(valid[i]) || !Number.isInteger(expected[i]) || valid[i] < 0 ||
        valid[i] > expected[i] || expected[i] > source.fundCount ||
        isValue(overview.total[i]) !== (expected[i] > 0 && valid[i] === expected[i]))) {
    throw new Error('Invalid FtShare basket coverage');
  }
  const meta = overview.meta.map(({ code, name, family, track, inception, aum_last, aum_date }) => {
    if (typeof name !== 'string' || typeof track !== 'string' || !families.includes(family) || !isDate(inception) ||
        !optionalReal(aum_last) || !(aum_date === null || isDate(aum_date))) {
      throw new Error('Invalid FtShare basket metadata');
    }
    return { code, name, family, track, inception, aum_last, aum_date };
  });
  const flows = Object.fromEntries(families.map(family => [family, overview.flows[family]]));
  const datesByIndex = new Map(dates.map((date, i) => [date, i]));
  function extremeRows(rows, direction) {
    if (!Array.isArray(rows) || rows.length > 20) throw new Error('Invalid FtShare extreme days');
    return rows.map(({ date, flow, ret1, f5, f20, f60 }) => {
      const i = datesByIndex.get(date);
      if (!isValue(flow) || flow * direction <= 0 || overview.total[i] !== flow || ![ret1, f5, f20, f60].every(optionalReal)) {
        throw new Error('Invalid FtShare extreme day ' + date);
      }
      return { date, flow, ret1, f5, f20, f60, fam: Object.fromEntries(families.map(family => [family, flows[family][i]])) };
    });
  }
  const { kind, digest, reportedStart, marketDate, flowDate, fundCount, completeDays, observedDays } = source;
  const provenance = { provider: 'FtShare', kind, digest, tools: toolNames,
    reportedStart, marketDate, flowDate, fundCount, completeDays, observedDays };
  if (kind === 'api') {
    const { start, end } = source.refreshWindow ?? {};
    if (!isDate(start) || !isDate(end) || start > end || !Number.isFinite(Date.parse(source.retrievedAt))) {
      throw new Error('Invalid FtShare collection time');
    }
    provenance.retrievedAt = new Date(source.retrievedAt).toISOString();
    provenance.refreshWindow = { start, end };
    provenance.tools = [...toolNames, 'ft_v1_time_trading_calendar'];
    if (pcfTools.every(tool => source.tools?.includes(tool))) provenance.tools.push(...pcfTools);
  }
  return {
    schema, source: provenance,
    engine: { x: dates, sse_t150: engine.sse_t150, ...Object.fromEntries([...indexKeys, ...flowKeys].map(key => [key, engine[key]])) },
    overview: { x: dates, total: overview.total, sse: overview.sse, flows, coverage: { valid, expected }, meta,
      topIn: extremeRows(overview.topIn, 1), topOut: extremeRows(overview.topOut, -1) }
  };
}
