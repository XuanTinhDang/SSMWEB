import { useCallback, useEffect, useMemo, useState } from 'react';
import Icon from '../../components/icons';
import DataTable from '../../components/DataTable';
import SyncButton from './SyncButton';
import { Field, Loading, PageHeader, SearchBox, StatusBadge, useToast } from '../../components/ui';
import { daysAgo, downloadCsv, fmtNum, toInputDate } from '../../components/format';
import { ORDER_STATUS, listOrders, syncOrders } from './ErpData';

// "ERP Production Order" (bbiERPProductionOrder). The desktop has the button but no form behind it yet: this page lists
// the production orders of the ERP with the PCS lot they produced, as the other ERP pages.
const statusOf = (v) => ORDER_STATUS.find((s) => s.value === v) || { label: v, tone: 'neutral' };
const progress = (r) => (Number(r.PlannedQty) ? (Number(r.CompletedQty) / Number(r.PlannedQty)) * 100 : 0);

const COLUMNS = [
  { key: 'DocNum', label: 'Số lệnh', type: 'code' },
  { key: 'StartDate', label: 'Ngày bắt đầu', type: 'datetime' },
  { key: 'DueDate', label: 'Hạn hoàn thành', type: 'date' },
  { key: 'ItemCode', label: 'Mã thành phẩm' },
  { key: 'ItemName', label: 'Tên thành phẩm' },
  { key: 'RecipeCode', label: 'Công thức', render: (r) => `${r.RecipeCode} · v${r.Version}`, csv: (r) => `${r.RecipeCode} v${r.Version}` },
  { key: 'PlannedQty', label: 'Kế hoạch (kg)', type: 'num', digits: 0, total: 'sum' },
  { key: 'CompletedQty', label: 'Hoàn thành (kg)', type: 'num', digits: 1, total: 'sum' },
  { key: 'Progress', label: 'Tiến độ', type: 'pct', sortable: false, render: (r) => `${fmtNum(progress(r), 0)}%`, csv: (r) => fmtNum(progress(r), 1) },
  { key: 'LotNumber', label: 'Số lô PCS', type: 'code' },
  { key: 'Status', label: 'Trạng thái', render: (r) => <StatusBadge tone={statusOf(r.Status).tone}>{statusOf(r.Status).label}</StatusBadge>, csv: (r) => statusOf(r.Status).label },
  { key: 'SyncDate', label: 'Đồng bộ lúc', type: 'datetime' }
];

export default function ErpOrdersPage({ can, perm }) {
  const toast = useToast();
  const [filter, setFilter] = useState(() => ({ from: toInputDate(daysAgo(30)), to: toInputDate(daysAgo(-7)), status: '' }));
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (filter.from > filter.to) { toast('"Từ ngày" phải trước "Đến ngày"', 'danger'); return; }
    setLoading(true);
    listOrders(filter)
      .then((list) => { setError(''); setRows(list); })
      .catch((err) => { setRows([]); if (err.status === 501 || err.status === 503) setError(err.message); else toast(err.message, 'danger'); })
      .finally(() => setLoading(false));
  }, [filter, toast]);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- first load; then on "Làm mới"

  const shown = useMemo(() => {
    const text = q.trim().toLowerCase();
    return text ? rows.filter((r) => [r.DocNum, r.ItemCode, r.ItemName, r.LotNumber, r.RecipeCode].some((v) => String(v || '').toLowerCase().includes(text))) : rows;
  }, [rows, q]);
  const set = (key) => (e) => setFilter((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader title="Lệnh sản xuất ERP" subtitle="Lệnh sản xuất đồng bộ từ ERP và số lô PCS tương ứng"
          actions={(
            <>
              <button type="button" className="ui-btn" disabled={!shown.length || !can(perm, 'IsPrint')}
                onClick={() => downloadCsv(`Lenh san xuat ERP ${filter.from} ${filter.to}.csv`, COLUMNS, shown)}><Icon name="excel" size={16} />Xuất Excel</button>
              <SyncButton label="Đồng bộ lệnh sản xuất" what="lệnh sản xuất" sync={syncOrders} onDone={load} disabled={!can(perm, 'IsUpdate')} />
            </>
          )}
          toolbar={(
            <form className="filter-bar" onSubmit={(e) => { e.preventDefault(); load(); }}>
              <Field label="Từ ngày"><input type="date" value={filter.from} max={filter.to} onChange={set('from')} /></Field>
              <Field label="Đến ngày"><input type="date" value={filter.to} min={filter.from} onChange={set('to')} /></Field>
              <Field label="Trạng thái">
                <select value={filter.status} onChange={set('status')}>
                  <option value="">Tất cả</option>
                  {ORDER_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
              <button type="submit" className="ui-btn ui-btn-primary" disabled={loading}><Icon name="refresh" size={16} className={loading ? 'spin' : ''} />Làm mới</button>
              <div className="filter-actions"><SearchBox value={q} onChange={setQ} placeholder="Tìm số lệnh, thành phẩm, số lô..." /></div>
            </form>
          )} />
        <div className="page-body">
          {error && <div className="ui-alert ui-tone-warning"><Icon name="info" size={16} />{error}</div>}
          {loading && !rows.length && !error ? <Loading /> : (
            <DataTable columns={COLUMNS} rows={shown} rowKey={(r) => r.DocEntry} pageSize={100}
              rowClass={(r) => (r.Status === 'C' ? 'row-muted' : '')} empty="Không có lệnh sản xuất trong khoảng ngày đã chọn." />
          )}
        </div>
      </section>
    </div>
  );
}
