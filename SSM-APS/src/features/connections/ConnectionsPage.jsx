import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import Icon from '../../components/icons';
import DataTable from '../../components/DataTable';
import { Field, Loading, PageHeader, Tabs, useToast } from '../../components/ui';
import { beginOfMonth, downloadCsv, endOfMonth, fmtDate, fmtInt, fmtMinutes, toInputDate } from '../../components/format';

// frmSSMConnectionEquimentReport: From / To (begin / end of the month), "View", "Export Excel" and four tabs, each one
// SSMConnectionEquimentCtrl.GetListConnectionEquiment = usp_SSM_Export2Excel @Option:
//   3 Network status, 4 Operation history, 5 Dosing scale: only for the factory DHPRM (the other ones do not log them);
//   2 Connections equipment: every factory.
const getReport = (option, query) => api(`/export2excel/${option}`, { query });
const FULL_LOG_PLANTS = ['DHPRM'];

const TABS = [
  { key: 'network', option: 3, label: 'Trạng thái mạng', icon: 'network', full: true, file: 'Network status report' },
  { key: 'operations', option: 4, label: 'Lịch sử thao tác', icon: 'list', full: true, file: 'Operation history report' },
  { key: 'scale', option: 5, label: 'Cân định lượng', icon: 'target', full: true, file: 'Dosing scale report' },
  { key: 'connections', option: 2, label: 'Kết nối thiết bị', icon: 'unplug', full: false, file: 'Connection equiment report' }
];

export default function ConnectionsPage({ factory, can, perm }) {
  const toast = useToast();
  const full = FULL_LOG_PLANTS.includes(factory?.PlantId);
  const tabs = TABS.filter((t) => full || !t.full);
  const [range, setRange] = useState(() => ({ from: toInputDate(beginOfMonth()), to: toInputDate(endOfMonth()) }));
  const [tab, setTab] = useState(full ? 'network' : 'connections');
  const [data, setData] = useState({}); // key -> { columns, rows, total }
  const [loading, setLoading] = useState(true);

  // RefreshData: every tab of the factory at once, as the desktop.
  const refresh = useCallback(() => {
    if (range.from > range.to) { toast('"Từ ngày" phải trước "Đến ngày"', 'danger'); return; }
    setLoading(true);
    Promise.allSettled(tabs.map((t) => getReport(t.option, range)))
      .then((results) => {
        const next = {};
        results.forEach((r, i) => {
          if (r.status === 'fulfilled') next[tabs[i].key] = r.value;
          else next[tabs[i].key] = { error: r.reason.message, columns: [], rows: [] };
        });
        setData(next);
      })
      .finally(() => setLoading(false));
  }, [range, tabs.length, toast]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- first load; then on "Xem"

  const exportExcel = async () => {
    const list = tabs.filter((t) => data[t.key]?.rows?.length);
    if (!list.length) { toast('Không có dữ liệu để xuất', 'info'); return; }
    for (const t of list) {
      downloadCsv(`${t.file} ${fmtDate(range.from).replace(/\//g, '')} ${fmtDate(range.to).replace(/\//g, '')}.csv`, data[t.key].columns, data[t.key].rows);
      await new Promise((resolve) => { setTimeout(resolve, 400); }); // browsers refuse several downloads at the same instant
    }
  };

  const current = data[tab];
  const summary = useMemo(() => {
    const rows = current?.rows || [];
    if (tab === 'connections') {
      return [
        ['Lần mất kết nối', fmtInt(rows.length), rows.length ? 'tone-warning' : ''],
        ['Thiết bị', fmtInt(new Set(rows.map((r) => r.EquipName)).size)],
        ['Tổng thời gian mất', fmtMinutes(rows.reduce((a, r) => a + (Number(r.TotalLost) || 0), 0))],
        ['Chưa kết nối lại', fmtInt(rows.filter((r) => !r.Connected).length), rows.some((r) => !r.Connected) ? 'tone-danger' : '']
      ];
    }
    if (tab === 'network') {
      return [['Thiết bị', fmtInt(rows.length)], ['Lần mất kết nối', fmtInt(rows.reduce((a, r) => a + Number(r.CountTimesLost || 0), 0))],
        ['Tổng thời gian mất', fmtMinutes(rows.reduce((a, r) => a + Number(r.DuringTime || 0), 0))]];
    }
    if (tab === 'operations') return [['Thao tác', fmtInt(rows.length)], ['Màn hình', fmtInt(new Set(rows.map((r) => r.Menu)).size)]];
    return [['Lần cân', fmtInt(current?.total ?? rows.length)], ['Điểm định lượng', fmtInt(new Set(rows.map((r) => r.Name)).size)]];
  }, [current, tab]);

  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader title="Kết nối thiết bị"
          subtitle={full ? 'Trạng thái mạng, lịch sử thao tác, cân định lượng và kết nối thiết bị của hệ thống PCS'
            : `Kết nối thiết bị. ${factory?.PlantName} không ghi nhật ký mạng, thao tác và cân định lượng (chỉ có ở DHPRM).`}
          actions={(
            <button type="button" className="ui-btn" onClick={exportExcel} disabled={loading || !can(perm, 'IsPrint')}>
              <Icon name="excel" size={16} />Xuất Excel
            </button>
          )}
          toolbar={(
            <form className="filter-bar" onSubmit={(e) => { e.preventDefault(); refresh(); }}>
              <Field label="Từ ngày"><input type="date" value={range.from} max={range.to} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></Field>
              <Field label="Đến ngày"><input type="date" value={range.to} min={range.from} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></Field>
              <button type="submit" className="ui-btn ui-btn-primary" disabled={loading}><Icon name="search" size={16} />Xem</button>
            </form>
          )} />
        <div className="page-body">
          <Tabs value={tab} onChange={setTab}
            tabs={tabs.map((t) => ({ key: t.key, label: t.label, icon: t.icon, count: data[t.key]?.rows ? (data[t.key].total ?? data[t.key].rows.length) : undefined }))} />
          {loading && !current ? <Loading /> : current?.error ? <div className="ui-alert ui-tone-danger"><Icon name="alert" size={16} />{current.error}</div> : (
            <>
              <div className="summary-chips">
                {summary.map(([label, value, tone]) => <span key={label} className={`summary-chip ${tone || ''}`}>{label}<b>{value}</b></span>)}
              </div>
              <DataTable key={tab} columns={current?.columns || []} rows={current?.rows || []} rowKey={(r, i) => `${tab}-${i}`}
                pageSize={tab === 'scale' || tab === 'operations' ? 200 : 0}
                rowClass={tab === 'connections' ? (r) => (!r.Connected ? 'row-danger' : Number(r.TotalLost) >= 30 ? 'row-warning' : '') : undefined}
                empty="Không có dữ liệu trong khoảng ngày đã chọn." />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
