import { api } from '../../api/client';
import { DESKTOP_OTHER, desktopColor } from '../../components/charts';

// frmSSMDosingTolerance ("Dashboards"): SSMDosingToleranceCtrl.GetListDosingToleranceDashboard =
// usp_SSMGetDosingToleranceDashboard @Fromdate, @ToDate, @Option, @Para1, @Para2.
export const getGroups = () => api('/dosing-tolerance/groups'); // DosingGroup WHERE Status = 0 (tabs Macro / LIQ / Micro)
export const getChart = (option, query) => api(`/dosing-tolerance/dashboard/${option}`, { query });
// Rows behind a point (FrmSSMDialogShowDataChart): usp_SSMGetDosingToleranceReport with the @Option of the chart, as
// rptSSMToleranceReport calls it: { columns, rows, total, truncated }.
export const getReport = (option, query) => api(`/dosing-tolerance/report/${option}`, { query });
// "Export Excel": usp_SSM_Export2Excel @Option = 1.
export const getExport = (query) => api('/export2excel/1', { query });
// Company of the factory database (StCompanyInformation): header of the printed report.
export const getCompanyInfo = () => api('/company-info');

// @Option of each chart of the desktop. What the procedure returns (checked on the PCS database of DHBD):
//   1 count per band;  2 count per scale (points) and band (series), @Para2 = group of scales;
//   3 % of each band (series) per silo (points), @Para2 = group;  4 count per band (points) and dosing weight (series),
//   @Para2 = one band;  5 % of each band per month, the last 12 months (no year);  6 dosings over 10% per raw material.
export const CHARTS = {
  overall: { option: 1, title: 'Dung sai định lượng', note: 'Số lần định lượng theo khoảng sai lệch so với định mức' },
  byScale: { option: 2, title: 'Dung sai theo cân', note: 'Số lần định lượng theo khoảng dung sai của mỗi cân' },
  inSilo: { option: 3, title: 'Dung sai trong silo', note: 'Tỷ lệ (%) các khoảng dung sai trong mỗi silo / bồn' },
  byRange: { option: 4, title: 'Dung sai theo khoảng định lượng', note: 'Số lần định lượng theo khoảng dung sai, chia theo khối lượng định mức' },
  byYear: { option: 5, title: 'Dung sai 12 tháng gần nhất', note: 'Tỷ lệ (%) các khoảng dung sai theo tháng' },
  byCode: { option: 6, title: 'Dung sai theo mã nguyên liệu', note: 'Số lần lệch quá 10% của từng nguyên liệu, nhiều nhất ở trên' }
};

// Tolerance band of a point or a series (1 = 0-5% .. 5 = over 20%; 0 = not a band), read from its text: the procedure
// names them "1.Tolerance(0%-5%)", "Tolerance(0% - 5%)", "Tolerance 5%-10%", "5.Tolerance(>=20%)"...
export function bandNo(item) {
  const text = `${item?.no ?? ''} ${item?.name ?? ''}`;
  const range = /(\d+)\s*%?\s*-\s*\d+\s*%/.exec(text);
  if (range) {
    const low = Number(range[1]);
    return low < 5 ? 1 : low < 10 ? 2 : low < 15 ? 3 : low < 20 ? 4 : 5;
  }
  return /(>|≥)\s*=?\s*20/.test(text) ? 5 : 0;
}

// cmbRange of the desktop: the value sent as @Para2 is the text of the item (= PointName of @Option 4).
export const RANGES = [
  { value: '', label: 'Tất cả' },
  { value: 'Tolerance(0% - 5%)', label: 'Dung sai 0% - 5%' },
  { value: 'Tolerance(5% - 10%)', label: 'Dung sai 5% - 10%' },
  { value: 'Tolerance(10% - 15%)', label: 'Dung sai 10% - 15%' },
  { value: 'Tolerance(15% - 20%)', label: 'Dung sai 15% - 20%' },
  { value: 'Tolerance(>20%)', label: 'Dung sai > 20%' }
];
export const bandLabel = (no, name) => { const b = bandNo({ no, name }); return b ? RANGES[b].label : name; };
export const weightLabel = (name) => String(name ?? '').replace(/\s*kg$/i, ' kg').replace(/(\d)\s*-\s*(\d)/, '$1 - $2').replace(/^>\s*/, '> ');
const monthOf = (r) => {
  const m = /^(\d{1,2})\/(\d{4})$/.exec(String(r.PointNo ?? '').trim());
  return m ? { month: Number(m[1]), year: Number(m[2]) } : { month: Number(r.PeriodMonth) || 0, year: Number(r.PeriodYear) || 0 };
};

// Rows of the procedure -> rows of the chart: the bands get the labels of cmbRange, the months "12/2025" (instead of
// "December # 2025"), the weights "0 - 5 kg"; PointNo / SeriesNo stay as returned (they go back to the report).
// Option 6: one series, the raw materials.
export function chartRows(key, rows) {
  const list = Array.isArray(rows) ? rows : [];
  switch (key) {
    case 'overall': return list.map((r) => ({ ...r, PointName: bandLabel(r.PointNo, r.PointName) }));
    case 'byScale':
    case 'inSilo': return list.map((r) => ({ ...r, SeriesName: bandLabel(r.SeriesNo, r.SeriesName) }));
    case 'byRange': return list.map((r) => ({ ...r, PointName: bandLabel(r.PointNo, r.PointName), SeriesName: weightLabel(r.SeriesName) }));
    case 'byYear': return list
      .map((r) => { const { month, year } = monthOf(r); return { ...r, SeriesName: bandLabel(r.SeriesNo, r.SeriesName), PointName: month ? `${String(month).padStart(2, '0')}/${year}` : r.PointName, order: year * 100 + month }; })
      .sort((a, b) => a.order - b.order);
    case 'byCode': return list.map((r) => ({ ...r, SeriesNo: '1', SeriesName: 'Số lần lệch > 10%', PointName: String(r.PointName || r.PointNo).replace(/^#/, '') }));
    default: return list;
  }
}

// What a click sends to usp_SSMGetDosingToleranceReport. The report returns the tables of the printed report
// (rptSSMToleranceReport): 1 the bands; 2 the bands of one scale (@Para1 = its name; @Para2 would be an IdInFo);
// 3 the bands per silo (@Para1 = a scale); 4 bands x dosing weights (@Para2 = a group of scales); 5 the bands per month;
// 6 the batches with dosings over 10%. The desktop has no detail (DisplayGridviewSummaryComm is empty).
export function reportParams(key, point) {
  switch (key) {
    case 'byScale': return { para1: point.no };
    case 'byYear': return { para2: point.no };
    case 'inSilo':
    case 'byRange': return {};
    default: return { para1: point.no };
  }
}

// Rows of the report kept for the point clicked: the report of the silos holds every silo, the one of the weights every
// band (the sample data, a list of dosings, has the columns Silo and Band).
export function reportRows(key, point, data) {
  const rows = data?.rows || [];
  const first = rows[0] || {};
  const keep = (list) => ({ ...data, rows: list, total: list.length, truncated: false });
  if (key === 'inSilo' && 'Silo' in first) return keep(rows.filter((r) => String(r.Silo).trim() === String(point.no).trim()));
  const bandCol = 'Tolerance' in first ? 'Tolerance' : 'Band' in first ? 'Band' : '';
  if (key === 'byRange' && bandCol) return keep(rows.filter((r) => bandNo({ name: r[bandCol] }) === bandNo(point)));
  return data;
}

// Colour of a tolerance band: the desktop colour of its place (customColors: 0-5% MediumSeaGreen, 5-10% Yellow, 10-15%
// Orange, 15-20% DarkViolet, > 20% Red), kept in every chart and whatever the filter (band read from its text, bandNo).
export const bandColor = (s) => (bandNo(s) ? desktopColor(bandNo(s) - 1) : DESKTOP_OTHER);

// Rows of a band report shown in red / amber (deviation above 20% / 5%).
export const rowTone = (row) => {
  const dev = Math.abs(Number(row.DeviationPct));
  if (dev > 20 || Number(row.Actual) === 0) return 'row-danger';
  if (dev > 5) return 'row-warning';
  return '';
};
