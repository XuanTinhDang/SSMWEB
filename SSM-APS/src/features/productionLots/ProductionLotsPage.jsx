import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import Icon from '../../components/icons';
import DataTable from '../../components/DataTable';
import { Field, Loading, Modal, PageHeader, StatusBadge, useToast } from '../../components/ui';
import { daysAgo, downloadCsv, fmtDateTime, fmtInt, fmtNum, toInputDate } from '../../components/format';

// frmSSMProductionsLOTReport: filter (From / To date, Item code, Lot number, Status), "List productions Lot report",
// then "List batches" of the lot chosen (Code, Name, Lot number, Refresh, "Check fault" -> frmSSMDialogCheckFaultLOT).
const listLots = (query) => api('/production-lots', { query });
const listBatches = (lot) => api(`/production-lots/${encodeURIComponent(lot)}/batches`);
const checkBatch = (lot, id) => api(`/production-lots/${encodeURIComponent(lot)}/batches/${id}/check`);

export const LOT_STATUS = [
  { value: 0, label: 'Kế hoạch', tone: 'neutral' },
  { value: 1, label: 'Đang sản xuất', tone: 'info' },
  { value: 2, label: 'Hoàn tất', tone: 'success' },
  { value: 3, label: 'Có lỗi', tone: 'danger' },
  { value: 9, label: 'Đã hủy', tone: 'violet' }
];
const statusOf = (v) => LOT_STATUS.find((s) => s.value === Number(v)) || LOT_STATUS[0];

const LOT_COLUMNS = [
  { key: 'LotNumber', label: 'Số lô', type: 'code' },
  { key: 'ProductionDate', label: 'Ngày sản xuất', type: 'datetime' },
  { key: 'ItemName', label: 'Thành phẩm', render: (r) => <><span className="ui-code">{r.ItemCode}</span> · {r.ItemName}</>, csv: (r) => `${r.ItemCode} ${r.ItemName}` },
  { key: 'RecipeCode', label: 'Công thức', render: (r) => `${r.RecipeCode} · v${r.Version}`, csv: (r) => `${r.RecipeCode} v${r.Version}` },
  { key: 'Line', label: 'Dây chuyền' },
  { key: 'DoneBatches', label: 'Mẻ', type: 'int', render: (r) => `${r.DoneBatches} / ${r.PlannedBatches}`, csv: (r) => `${r.DoneBatches}/${r.PlannedBatches}` },
  { key: 'PlannedQty', label: 'Kế hoạch (kg)', type: 'num', digits: 0, total: 'sum' },
  { key: 'ActualQty', label: 'Thực tế (kg)', type: 'num', digits: 1, total: 'sum' },
  { key: 'Faults', label: 'Lỗi', type: 'int', total: 'sum', render: (r) => (r.Faults ? <span className="cell-danger">{r.Faults}</span> : '0') },
  { key: 'Status', label: 'Trạng thái', render: (r) => <StatusBadge tone={statusOf(r.Status).tone}>{statusOf(r.Status).label}</StatusBadge>, csv: (r) => statusOf(r.Status).label }
];

const BATCH_COLUMNS = [
  { key: 'BatchNo', label: 'Mẻ', type: 'int' },
  { key: 'IdBatch', label: 'Id mẻ', type: 'code' },
  { key: 'StartTime', label: 'Bắt đầu', type: 'datetime', seconds: true },
  { key: 'EndTime', label: 'Kết thúc', type: 'datetime', seconds: true },
  { key: 'Target', label: 'Định mức (kg)', type: 'num', digits: 1, total: 'sum' },
  { key: 'Actual', label: 'Thực tế (kg)', type: 'num', digits: 1, total: 'sum' },
  { key: 'DeviationPct', label: 'Sai lệch mẻ', type: 'pct', digits: 2 },
  { key: 'MaxDev', label: 'Sai lệch NL lớn nhất', type: 'pct', digits: 1, render: (r) => <span className={r.MaxDev > 20 ? 'cell-danger' : r.MaxDev > 5 ? 'cell-warning' : ''}>{fmtNum(r.MaxDev, 1)}%</span> },
  { key: 'Faults', label: 'Lỗi', type: 'int', total: 'sum' },
  { key: 'StatusName', label: 'Trạng thái', render: (r) => <StatusBadge tone={r.Faults ? 'danger' : 'success'}>{r.StatusName}</StatusBadge> }
];

export default function ProductionLotsPage({ can, perm }) {
  const toast = useToast();
  const [filter, setFilter] = useState(() => ({ from: toInputDate(daysAgo(7)), to: toInputDate(), item: '', lot: '', status: '' }));
  const [lots, setLots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lot, setLot] = useState(null);
  const [batches, setBatches] = useState([]);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batch, setBatch] = useState(null);
  const [check, setCheck] = useState(null);
  const [error, setError] = useState(''); // source of the lots not available (procedure missing...)

  const refresh = useCallback(() => {
    if (filter.from > filter.to) { toast('"Từ ngày" phải trước "Đến ngày"', 'danger'); return; }
    setLoading(true);
    listLots(filter)
      .then((rows) => { setError(''); setLots(rows); setLot((l) => rows.find((r) => r.LotNumber === l?.LotNumber) || rows[0] || null); })
      .catch((err) => { setLots([]); setLot(null); if (err.status === 501 || err.status === 503) setError(err.message); else toast(err.message, 'danger'); })
      .finally(() => setLoading(false));
  }, [filter, toast]);
  useEffect(() => { refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- first load; then on "Làm mới"

  const loadBatches = useCallback(() => {
    if (!lot) { setBatches([]); return; }
    setBatchesLoading(true);
    listBatches(lot.LotNumber)
      .then((rows) => { setBatches(rows); setBatch((b) => rows.find((r) => r.IdBatch === b?.IdBatch) || rows.find((r) => r.Faults) || rows[0] || null); })
      .catch((err) => toast(err.message, 'danger'))
      .finally(() => setBatchesLoading(false));
  }, [lot, toast]);
  useEffect(loadBatches, [loadBatches]);

  const openCheck = (b = batch) => {
    if (!b) { toast('Chọn một mẻ để kiểm tra', 'info'); return; }
    setCheck({ loading: true, batch: b });
    checkBatch(lot.LotNumber, b.IdBatch)
      .then((data) => setCheck({ loading: false, batch: b, data }))
      .catch((err) => { setCheck(null); toast(err.message, 'danger'); });
  };

  const counts = useMemo(() => LOT_STATUS.map((s) => ({ ...s, n: lots.filter((l) => Number(l.Status) === s.value).length })).filter((s) => s.n), [lots]);
  const set = (key) => (e) => setFilter((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader title="Lô sản xuất PCS" subtitle="Lô sản xuất và các mẻ định lượng ghi nhận từ hệ thống PCS"
          actions={(
            <button type="button" className="ui-btn" disabled={!lots.length || !can(perm, 'IsPrint')}
              onClick={() => downloadCsv(`Lo san xuat ${filter.from} ${filter.to}.csv`, LOT_COLUMNS, lots)}>
              <Icon name="excel" size={16} />Xuất Excel
            </button>
          )}
          toolbar={(
            <form className="filter-bar" onSubmit={(e) => { e.preventDefault(); refresh(); }}>
              <Field label="Từ ngày"><input type="date" value={filter.from} max={filter.to} onChange={set('from')} /></Field>
              <Field label="Đến ngày"><input type="date" value={filter.to} min={filter.from} onChange={set('to')} /></Field>
              <Field label="Mã thành phẩm" className="wide"><input value={filter.item} onChange={set('item')} placeholder="Mã hoặc tên thành phẩm" /></Field>
              <Field label="Số lô"><input value={filter.lot} onChange={set('lot')} placeholder="VD: L2611" /></Field>
              <Field label="Trạng thái">
                <select value={filter.status} onChange={set('status')}>
                  <option value="">Tất cả</option>
                  {LOT_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </Field>
              <button type="submit" className="ui-btn ui-btn-primary" disabled={loading}><Icon name="refresh" size={16} className={loading ? 'spin' : ''} />Làm mới</button>
            </form>
          )} />
        <div className="page-body">
          {error && <div className="ui-alert ui-tone-warning"><Icon name="info" size={16} />{error}</div>}
          <div className="split-v">
            <div className="pane">
              <div className="pane-head">
                <h2 className="pane-title"><Icon name="layers" size={17} />Danh sách lô sản xuất</h2>
                <div className="summary-chips">
                  {counts.map((s) => <span key={s.value} className={`summary-chip ${s.tone === 'danger' ? 'tone-danger' : ''}`}>{s.label}<b>{s.n}</b></span>)}
                </div>
              </div>
              {loading && !lots.length ? <Loading /> : (
                <DataTable columns={LOT_COLUMNS} rows={lots} rowKey={(r) => r.LotNumber} selected={lot?.LotNumber} onRowClick={setLot}
                  rowClass={(r) => (Number(r.Status) === 3 ? 'row-danger' : Number(r.Status) === 9 ? 'row-muted' : '')}
                  empty="Không có lô sản xuất trong khoảng ngày và điều kiện đã chọn." />
              )}
            </div>
            <div className="pane">
              <div className="pane-head">
                <h2 className="pane-title"><Icon name="list" size={17} />Danh sách mẻ{lot ? ` · lô ${lot.LotNumber}` : ''}</h2>
                <div className="filter-actions">
                  <button type="button" className="ui-btn ui-btn-sm" onClick={loadBatches} disabled={!lot || batchesLoading}>
                    <Icon name="refresh" size={14} className={batchesLoading ? 'spin' : ''} />Làm mới
                  </button>
                  <button type="button" className="ui-btn ui-btn-sm ui-btn-primary" onClick={() => openCheck()} disabled={!batch}>
                    <Icon name="bug" size={14} />Kiểm tra lỗi
                  </button>
                </div>
              </div>
              {lot && (
                <dl className="kv-grid" style={{ '--cols': 4 }}>
                  <div><dt>Mã thành phẩm</dt><dd>{lot.ItemCode}</dd></div>
                  <div><dt>Tên thành phẩm</dt><dd>{lot.ItemName}</dd></div>
                  <div><dt>Số lô</dt><dd>{lot.LotNumber}</dd></div>
                  <div><dt>Công thức</dt><dd>{`${lot.RecipeCode} · phiên bản ${lot.Version}`}</dd></div>
                </dl>
              )}
              {!lot ? <p className="pane-note">Chọn một lô để xem các mẻ.</p> : batchesLoading && !batches.length ? <Loading /> : (
                <DataTable columns={BATCH_COLUMNS} rows={batches} rowKey={(r) => r.IdBatch} selected={batch?.IdBatch} onRowClick={setBatch}
                  rowClass={(r) => (r.Faults ? 'row-danger' : '')}
                  empty={Number(lot.Status) === 0 ? 'Lô đang ở trạng thái kế hoạch, chưa có mẻ nào.' : 'Lô chưa có mẻ nào.'} />
              )}
            </div>
          </div>
        </div>
      </section>
      {check && <CheckFaultDialog check={check} canExport={can(perm, 'IsPrint')} onClose={() => setCheck(null)} />}
    </div>
  );
}

// frmSSMDialogCheckFaultLOT: Id Batch, Batch number, Num Version, Lot number; "List of production materials formula"
// against "List of production materials" (what was dosed), each line checked against the 5% tolerance.
const FORMULA_COLUMNS = [
  { key: 'LineNum', label: '#', type: 'int' },
  { key: 'ItemCode', label: 'Mã NL', type: 'code' },
  { key: 'ItemName', label: 'Tên nguyên liệu' },
  { key: 'Pct', label: 'Tỷ lệ (%)', type: 'num', digits: 3, total: 'sum' },
  { key: 'Target', label: 'Định mức (kg)', type: 'num', digits: 3, total: 'sum' }
];
const RESULT_TONE = { 0: 'success', 1: 'warning', 2: 'danger' };
// Time, scale and silo of each dosing are in the Excel file and in the tooltip of the name.
const ACTUAL_COLUMNS = [
  { key: 'ItemCode', label: 'Mã NL', type: 'code' },
  { key: 'ItemName', label: 'Tên nguyên liệu', render: (r) => <span title={`${fmtDateTime(r.DateTime, true)} · ${r.Scale} · silo ${r.Silo}`}>{r.ItemName}</span> },
  { key: 'Target', label: 'Định mức (kg)', type: 'num', digits: 3, total: 'sum' },
  { key: 'Actual', label: 'Thực tế (kg)', type: 'num', digits: 3, total: 'sum' },
  { key: 'DeviationPct', label: 'Sai lệch', type: 'pct', digits: 2 },
  { key: 'Result', label: 'Kết quả', render: (r) => <StatusBadge tone={RESULT_TONE[r.Fault]}>{r.Result}</StatusBadge> }
];

function CheckFaultDialog({ check, canExport, onClose }) {
  const { data, batch } = check;
  const ok = data?.actual.filter((a) => a.Fault === 0).length || 0;
  const warn = data?.actual.filter((a) => a.Fault === 1).length || 0;
  const bad = data?.actual.filter((a) => a.Fault === 2).length || 0;
  return (
    <Modal title="Kiểm tra lỗi mẻ" subtitle={`Lô ${batch.LotNumber} · mẻ ${batch.BatchNo}: so sánh nguyên liệu theo công thức và thực tế định lượng (dung sai 5%)`}
      size="xl" onClose={onClose} footer={(
        <>
          <button type="button" className="ui-btn" disabled={!data || !canExport}
            onClick={() => downloadCsv(`Kiem tra loi ${batch.LotNumber} me ${batch.BatchNo}.csv`, [
              { key: 'DateTime', label: 'Thời gian', type: 'datetime', seconds: true }, ...ACTUAL_COLUMNS.slice(0, 2).map((c) => ({ ...c, render: undefined })),
              { key: 'Scale', label: 'Cân' }, { key: 'Silo', label: 'Silo' }, ...ACTUAL_COLUMNS.slice(2, -1), { key: 'Result', label: 'Kết quả' }
            ], data.actual)}>
            <Icon name="excel" size={16} />Xuất Excel
          </button>
          <button type="button" className="ui-btn ui-btn-primary" onClick={onClose}>Đóng</button>
        </>
      )}>
      {check.loading ? <Loading /> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <dl className="kv-grid" style={{ '--cols': 4 }}>
            <div><dt>Id mẻ</dt><dd>{data.batch.IdBatch}</dd></div>
            <div><dt>Số mẻ</dt><dd>{data.batch.BatchNo}</dd></div>
            <div><dt>Phiên bản công thức</dt><dd>{data.batch.RecipeCode} · v{data.batch.Version}</dd></div>
            <div><dt>Số lô</dt><dd>{data.batch.LotNumber}</dd></div>
            <div><dt>Thành phẩm</dt><dd>{data.batch.ItemCode} · {data.batch.ItemName}</dd></div>
            <div><dt>Bắt đầu</dt><dd>{fmtDateTime(data.batch.StartTime, true)}</dd></div>
            <div><dt>Kết thúc</dt><dd>{fmtDateTime(data.batch.EndTime, true)}</dd></div>
          </dl>
          <div className="summary-chips">
            <span className="summary-chip">Đạt<b>{fmtInt(ok)}</b></span>
            <span className={`summary-chip ${warn ? 'tone-warning' : ''}`}>Vượt dung sai<b>{fmtInt(warn)}</b></span>
            <span className={`summary-chip ${bad ? 'tone-danger' : ''}`}>Lỗi (&gt; 20% hoặc thiếu)<b>{fmtInt(bad)}</b></span>
          </div>
          <div className="check-grid">
            <div className="pane">
              <h3 className="pane-title"><Icon name="flask" size={16} />Nguyên liệu theo công thức</h3>
              <DataTable columns={FORMULA_COLUMNS} rows={data.formula} rowKey={(r) => r.LineNum} indicator={false} maxHeight={420} />
            </div>
            <div className="pane">
              <h3 className="pane-title"><Icon name="target" size={16} />Nguyên liệu định lượng thực tế</h3>
              <DataTable columns={ACTUAL_COLUMNS} rows={data.actual} rowKey={(r, i) => i} maxHeight={420}
                rowClass={(r) => (r.Fault === 2 ? 'row-danger' : r.Fault === 1 ? 'row-warning' : '')} />
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
