import { api } from '../../api/client';
import { ORDINAL } from '../../components/charts';

// frmSSMDosingTolerance ("Dashboards"): SSMDosingToleranceCtrl.GetListDosingToleranceDashboard =
// usp_SSMGetDosingToleranceDashboard @Fromdate, @ToDate, @Option, @Para1, @Para2.
export const getGroups = () => api('/dosing-tolerance/groups'); // DosingGroup WHERE Status = 0 (tabs Macro / LIQ / Micro)
export const getChart = (option, query) => api(`/dosing-tolerance/dashboard/${option}`, { query });
// Rows behind a point (FrmSSMDialogShowDataChart): usp_SSMGetDosingToleranceReport with the @Option of the chart, as
// rptSSMToleranceReport calls it: { columns, rows, total, truncated }.
export const getReport = (option, query) => api(`/dosing-tolerance/report/${option}`, { query });
// "Export Excel": usp_SSM_Export2Excel @Option = 1.
export const getExport = (query) => api('/export2excel/1', { query });

// @Option of each chart of the desktop.
export const CHARTS = {
  overall: { option: 1, title: 'Dung sai định lượng', note: 'Số lần định lượng theo khoảng sai lệch so với định mức' },
  byScale: { option: 2, title: 'Dung sai theo cân', note: 'Sai lệch trung bình (giá trị tuyệt đối) của mỗi cân' },
  inSilo: { option: 3, title: 'Dung sai trong silo', note: 'Số lần vượt dung sai 5% theo silo / bồn' },
  byRange: { option: 4, title: 'Dung sai theo khoảng định lượng', note: 'Tỷ lệ (%) các lần định lượng theo khối lượng định mức' },
  byYear: { option: 5, title: 'Dung sai 12 tháng', note: 'Tỷ lệ lần định lượng đạt dung sai ≤ 5% theo tháng' },
  byCode: { option: 6, title: 'Dung sai theo mã nguyên liệu', note: 'Cơ cấu sai lệch của từng nguyên liệu, nguyên liệu kém nhất ở trên' }
};

// @Para1 / @Para2 of the report behind a point: @Para1 = the point (PointNo), @Para2 = what the chart was drawn for
// (group of scales, tolerance band); the 12 months: @Para1 = the year, @Para2 = the month (PointNo yyyy/MM).
export function reportParams(key, point, { group, tolerance, year }) {
  switch (key) {
    case 'byScale':
    case 'inSilo': return { para1: point.no, para2: group };
    case 'byRange': return { para1: point.no, para2: tolerance };
    case 'byYear': return { para1: year, para2: point.no };
    default: return { para1: point.no };
  }
}

// cmbRange of the desktop: the value sent as @Para2 is the text of the item.
export const RANGES = [
  { value: '', label: 'Tất cả' },
  { value: 'Tolerance(0% - 5%)', label: 'Dung sai 0% - 5%' },
  { value: 'Tolerance(5% - 10%)', label: 'Dung sai 5% - 10%' },
  { value: 'Tolerance(10% - 15%)', label: 'Dung sai 10% - 15%' },
  { value: 'Tolerance(15% - 20%)', label: 'Dung sai 15% - 20%' },
  { value: 'Tolerance(>20%)', label: 'Dung sai > 20%' }
];

// cmbYear: 2022 .. 2030 on the desktop; here from 2022 to the current year.
export const YEARS = Array.from({ length: Math.max(1, new Date().getFullYear() - 2021) }, (_, i) => 2022 + i).reverse();

// The tolerance bands are ordered (0-5% best .. >20% worst): one blue ramp, light -> dark. A band keeps its colour in
// every chart and whatever the filter (colour follows the band, SeriesNo / PointNo 1..5).
export const bandColor = (s) => ORDINAL[(Number(s.no) || 1) - 1] || ORDINAL[4];

// Rows of a band report shown in red / amber (deviation above 20% / 5%).
export const rowTone = (row) => {
  const dev = Math.abs(Number(row.DeviationPct));
  if (dev > 20 || Number(row.Actual) === 0) return 'row-danger';
  if (dev > 5) return 'row-warning';
  return '';
};
