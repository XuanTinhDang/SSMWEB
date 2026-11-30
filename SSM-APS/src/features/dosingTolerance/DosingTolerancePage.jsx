import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DosingTolerancePageView from './DosingTolerancePageView';
import DosingToleranceReport from './DosingToleranceReport';
import { CHARTS, chartRows, getChart, getExport, getGroups, getReport, reportParams, reportRows } from './DosingToleranceData';
import { useToast } from '../../components/ui';
import { downloadCsv, fmtDate, monthsAgo, toInputDate } from '../../components/format';

const compact = (d) => fmtDate(d).replace(/\//g, '');

// frmSSMDosingTolerance: filter From / To (a month back, as Now.AddMonths(-1)), "View", "Print", "Export Excel"; tab
// "Master" (tolerance, range of dosing, last 12 months, by code) and tab "Scale & Silo" (by scale, in silo, per group of
// scales). A click on a chart opens the table of the report behind it (usp_SSMGetDosingToleranceReport).
// The year of the desktop (cmbYear) is not kept: the procedure always reads the last 12 months.
export default function DosingTolerancePage({ factory, can, perm }) {
  const toast = useToast();
  const [range, setRange] = useState(() => ({ from: toInputDate(monthsAgo(1)), to: toInputDate() }));
  const [applied, setApplied] = useState(range);
  const [tab, setTab] = useState('master');
  const [groups, setGroups] = useState([]);
  const [group, setGroup] = useState(0);
  const [tolerance, setTolerance] = useState('');
  const [charts, setCharts] = useState({}); // key -> { rows, loading, error }
  const [views, setViews] = useState({}); // key -> 'chart' | 'table'
  const [maximized, setMaximized] = useState('');
  const [detail, setDetail] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [report, setReport] = useState(false); // preview of the printed report
  const seq = useRef({});

  // One chart: the last request of a chart wins (a slow answer never replaces a newer one).
  const load = useCallback((key, query) => {
    const n = (seq.current[key] || 0) + 1;
    seq.current[key] = n;
    setCharts((c) => ({ ...c, [key]: { ...c[key], loading: true, error: '' } }));
    getChart(CHARTS[key].option, query)
      .then((rows) => { if (seq.current[key] === n) setCharts((c) => ({ ...c, [key]: { rows: chartRows(key, rows), loading: false, error: '' } })); })
      .catch((err) => { if (seq.current[key] === n) setCharts((c) => ({ ...c, [key]: { rows: null, loading: false, error: err.message } })); });
  }, []);

  useEffect(() => {
    getGroups()
      .then((list) => { setGroups(list); setGroup((g) => g || list[0]?.IdGroup || 1); })
      .catch((err) => toast(err.message, 'danger'));
  }, [toast]);

  const { from, to } = applied;
  const reportRange = useMemo(() => ({ from, to }), [from, to]);
  useEffect(() => { load('overall', { from, to }); load('byCode', { from, to }); }, [applied, from, to, load]);
  useEffect(() => { load('byRange', { from, to, para2: tolerance }); }, [applied, from, to, tolerance, load]);
  useEffect(() => { load('byYear', {}); }, [applied, load]); // last 12 months whatever the dates; "Xem" reloads it
  useEffect(() => {
    if (!group) return;
    load('byScale', { from, to, para2: group });
    load('inSilo', { from, to, para2: group });
  }, [applied, from, to, group, load]);

  const apply = () => {
    if (!range.from || !range.to) { toast('Chọn "Từ ngày" và "Đến ngày"', 'danger'); return; }
    if (range.from > range.to) { toast('"Từ ngày" phải trước "Đến ngày"', 'danger'); return; }
    setApplied({ ...range, n: Date.now() }); // "Xem" always reloads, even for the same dates
  };

  const openDetail = (key, { point }) => {
    const chart = CHARTS[key];
    const caption = key === 'byYear' ? `${chart.title}: ${point.name}` : `${chart.title}: ${point.name} · ${fmtDate(from)} đến ${fmtDate(to)}`;
    const token = Date.now();
    setDetail({ token, title: point.name, subtitle: caption, loading: true });
    getReport(chart.option, { from, to, ...reportParams(key, point) })
      .then((data) => setDetail((d) => (d?.token === token ? { ...d, data: reportRows(key, point, data), loading: false } : d)))
      .catch((err) => setDetail((d) => (d?.token === token ? { ...d, error: err.message, loading: false } : d)));
  };

  const exportExcel = async () => {
    setExporting(true);
    try {
      const data = await getExport({ from, to });
      if (!data.rows.length) { toast('Không có dữ liệu định lượng trong khoảng ngày này', 'info'); return; }
      downloadCsv(`${factory.PlantId} Dosing Tolerance Report ${compact(from)} ${compact(to)}.csv`, data.columns, data.rows);
      if (data.total > data.rows.length) toast(`Đã xuất ${data.rows.length} / ${data.total} dòng mới nhất`, 'info');
    } catch (err) {
      toast(err.message, 'danger');
    } finally {
      setExporting(false);
    }
  };

  // "Print" (rptSSMToleranceReport.ShowReport): the report of the dates shown, previewed first (ShowPreviewDialog).
  const closeReport = useCallback(() => setReport(false), []);

  return (
    <>
      <DosingTolerancePageView
        factory={factory} range={range} onRange={setRange} applied={applied} onApply={apply}
        tab={tab} onTab={setTab} groups={groups} group={group} onGroup={setGroup}
        tolerance={tolerance} onTolerance={setTolerance}
        charts={charts} views={views} onView={(key, v) => setViews((s) => ({ ...s, [key]: v }))}
        maximized={maximized} onMaximize={(key) => setMaximized((m) => (m === key ? '' : key))}
        onSelect={openDetail} detail={detail} onCloseDetail={() => setDetail(null)}
        canPrint={can(perm, 'IsPrint')} exporting={exporting} onExport={exportExcel} onPrint={() => setReport(true)}
      />
      {report && <DosingToleranceReport factory={factory} range={reportRange} groups={groups} onClose={closeReport} />}
    </>
  );
}
