import { readFile } from 'node:fs/promises';
import { instruments } from '../../cases/basis/site/instruments.mjs';

const isoDate = value => {
  const date = String(value ?? '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  const stamp = Date.parse(date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== date) {
    throw new Error('基差交易日格式无效');
  }
  return date;
};

function parseExport(file) {
  if (file.trimStart().startsWith('<!doctype html>')) {
    const data = file.match(/^const DATA = (\[[^\n]+\]);\s*\nconst LOCAL_IMPORT_STATE = /m);
    if (!data) throw new Error('旧基差预览缺少导出记录');
    return JSON.parse(data[1]).flatMap(group => group.rows.map(row => ({
      index_code: row.code, trade_date: row.date,
      index_close: row.close, futures_settle: row.settle, annualized_basis: row.annualizedBasis
    })));
  }
  return file.trim().split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
}

const round = (value, places) => value === null ? null : Number(value.toFixed(places)) || 0;
const number = (row, key) => {
  const value = row[key];
  if (value === null || (Number.isFinite(value) && (key === 'annualized_basis' || value > 0))) return value;
  throw new Error('基差导出字段无效或缺失：' + key);
};

export function validateBasisDisplay({ date, series }) {
  if (isoDate(date) !== date || !series || Object.keys(series).length !== Object.keys(instruments).length) {
    throw new Error('基差图表数据缺少快照日期或指数');
  }
  const display = {};
  for (const code of Object.keys(instruments)) {
    const { coverage, daily, monthly } = series[code] ?? {};
    if (isoDate(coverage) !== coverage || coverage > date || !Array.isArray(daily) || daily.length > 252 ||
        !Array.isArray(monthly) || daily.length < 2 || monthly.length < 1) {
      throw new Error(code + ' 基差图表覆盖范围无效');
    }
    for (const rows of [daily, monthly]) {
      let previous = '';
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 5 || isoDate(row[0]) !== row[0] || row[0] <= previous ||
            row.slice(1).some(value => value !== null && !Number.isFinite(value))) {
          throw new Error(code + ' 基差图表记录无效');
        }
        previous = row[0];
      }
      if (previous !== date) throw new Error(code + ' 基差图表截止日期不一致');
    }
    display[code] = { coverage, daily, monthly };
  }
  return { date, series: display };
}

export async function loadBasisDisplay(file, updates = []) {
  const groups = new Map(Object.keys(instruments).map(code => [code, new Map()]));
  for (const path of [file, ...updates]) {
    const seen = new Set();
    for (const row of parseExport(await readFile(path, 'utf8'))) {
      const code = row.index_code ?? row.code;
      const records = groups.get(code);
      if (!records) throw new Error('基差导出包含未知指数');
      const date = isoDate(row.trade_date ?? row.date);
      const key = `${code} ${date}`;
      if (seen.has(key)) throw new Error('基差导出有重复指数日期：' + key);
      seen.add(key);
      records.set(date, {
        close: number(row, 'index_close'), settle: number(row, 'futures_settle'), basis: number(row, 'annualized_basis')
      });
    }
  }
  const calendar = [...new Set([...groups.values()].flatMap(group => [...group.keys()]))].sort();
  const display = {};
  for (const [code, records] of groups) {
    const valid = [...records.values()].filter(row => row.basis !== null && row.close !== null && row.settle !== null);
    if (valid.length < 2) throw new Error(code + ' 缺少可用基差历史');
    const coverage = calendar.find(date => (records.get(date)?.basis ?? null) !== null);
    const rows = calendar.map((date, i) => {
      const { close = null, settle = null, basis = null } = records.get(date) ?? {};
      const previous = records.get(calendar[i - 2])?.basis ?? null;
      return [date, round(close, 1), round(basis === null ? null : basis * 100, 2),
        round(close === null || settle === null ? null : settle - close, 1),
        round(basis === null || previous === null ? null : (basis - previous) * 100, 2)];
    });
    const months = new Map(rows.map(row => [row[0].slice(0, 7), row]));
    display[code] = { coverage, daily: rows.slice(-252), monthly: [...months.values()] };
  }
  return validateBasisDisplay({ date: calendar.at(-1), series: display });
}
