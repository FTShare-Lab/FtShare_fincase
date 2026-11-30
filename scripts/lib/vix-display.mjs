const fields = (value, keys) => Object.fromEntries(keys.filter(key => value?.[key] !== undefined)
  .map(key => [key, value[key]]));

export function vixDisplay(board) {
  const calendar = board.calendar.filter(date => date >= board.minDate && date <= board.asOf).slice(-252);
  if (!calendar.length || calendar.at(-1) !== board.asOf) throw new Error('Invalid VIX chart date range');
  const minDate = calendar[0];
  const earliest = board.calendar[board.calendar.indexOf(minDate) - 1] ?? minDate;
  const ids = new Set([...board.etfs.map(item => item.id), 'sh', 'sz', 'chinext']);
  const series = (source, recordKeys) => source.filter(item => ids.has(item.id)).map(item => ({
    ...fields(item, ['id', 'name', 'symbol']),
    records: item.records.filter(row => row.date >= earliest && row.date <= board.asOf)
      .map(row => fields(row, recordKeys))
  }));
  const quality = board.quality;
  return {
    asOf: board.asOf, minDate, calendar,
    quality: {
      ...fields(quality, ['completeThrough', 'status']),
      funds: (quality?.funds ?? []).map(row => ({
        id: row.id, latest: fields(row.latest, ['price', 'vix', 'flow']),
        pending: row.pending.filter(key => ['nav', 'shares'].includes(key))
      })),
      issues: (quality?.issues ?? []).filter(row => row.date >= minDate && row.date <= board.asOf)
        .map(row => fields(row, ['symbol', 'date', 'code', 'severity']))
    },
    update: fields(board.update, ['runId']),
    audit: { flows: board.etfs.map(item => ({
      symbol: item.symbol,
      first: item.records.find(row => row.date >= minDate && row.date <= board.asOf && Number.isFinite(row.netFlow))?.date ?? minDate
    })) },
    series: series(board.series, ['date', 'close', 'vix', 'status', 'warning', 'vixSource']),
    etfs: series(board.etfs, ['date', 'close', 'netFlow', 'flowStatus', 'qualityFlags'])
  };
}
