import { useCallback, useEffect, useState } from 'react';
import Icon from '../../components/icons';
import DataTable from '../../components/DataTable';
import SyncButton from './SyncButton';
import { Field, Loading, PageHeader, StatusBadge, Tabs, useToast } from '../../components/ui';
import { fmtNum } from '../../components/format';
import { getRecipe, listRecipes, syncRecipes } from './ErpData';

// frmSSMRecipe ("Công thức"): filter Code, "Refresh", "Sync"; "List version of recipe" (viewMaster), then the raw
// materials (layoutRM) and the packing (LayoutPacking) of the version chosen.
const VERSION_COLUMNS = [
  { key: 'RecipeCode', label: 'Mã công thức', type: 'code' },
  { key: 'RecipeName', label: 'Tên công thức' },
  { key: 'Version', label: 'Phiên bản', type: 'int' },
  { key: 'BatchSize', label: 'Cỡ mẻ (kg)', type: 'num', digits: 0 },
  { key: 'ValidFrom', label: 'Hiệu lực từ', type: 'date' },
  { key: 'Active', label: 'Trạng thái', render: (r) => (Number(r.Active) ? <StatusBadge tone="success">Đang dùng</StatusBadge> : <StatusBadge tone="neutral">Phiên bản cũ</StatusBadge>) }
];
const RM_COLUMNS = [
  { key: 'LineNum', label: '#', type: 'int' },
  { key: 'ItemCode', label: 'Mã NL', type: 'code' },
  { key: 'ItemName', label: 'Tên nguyên liệu' },
  { key: 'Pct', label: 'Tỷ lệ (%)', type: 'num', digits: 3, total: 'sum' },
  { key: 'Qty', label: 'Định mức / mẻ (kg)', type: 'num', digits: 3, total: 'sum' },
  { key: 'Scale', label: 'Cân' },
  { key: 'Silo', label: 'Silo' }
];
const PACKING_COLUMNS = [
  { key: 'LineNum', label: '#', type: 'int' },
  { key: 'ItemCode', label: 'Mã bao bì', type: 'code' },
  { key: 'ItemName', label: 'Tên bao bì' },
  { key: 'UOM', label: 'ĐVT' },
  { key: 'Qty', label: 'Số lượng / mẻ', type: 'num', digits: 0 }
];
const keyOf = (r) => `${r.RecipeCode}|${r.Version}`;

export default function ErpRecipesPage({ can, perm }) {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [tab, setTab] = useState('rm');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    listRecipes({ code })
      .then((rows) => { setError(''); setVersions(rows); setSelected((s) => rows.find((r) => s && keyOf(r) === keyOf(s)) || rows.find((r) => Number(r.Active)) || rows[0] || null); })
      .catch((err) => { setVersions([]); setSelected(null); if (err.status === 501 || err.status === 503) setError(err.message); else toast(err.message, 'danger'); })
      .finally(() => setLoading(false));
  }, [code, toast]);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- first load; then on "Làm mới"

  useEffect(() => {
    if (!selected) { setDetail(null); return undefined; }
    let alive = true;
    setDetail(null);
    getRecipe(selected.RecipeCode, selected.Version)
      .then((d) => { if (alive) setDetail(d); })
      .catch((err) => toast(err.message, 'danger'));
    return () => { alive = false; };
  }, [selected, toast]);

  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader title="Công thức ERP" subtitle="Các phiên bản công thức sản xuất đồng bộ từ ERP"
          actions={<SyncButton label="Đồng bộ công thức" what="công thức và phiên bản" sync={syncRecipes} onDone={load} disabled={!can(perm, 'IsUpdate')} />}
          toolbar={(
            <form className="filter-bar" onSubmit={(e) => { e.preventDefault(); load(); }}>
              <Field label="Mã" className="wide"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Mã công thức, mã hoặc tên thành phẩm" /></Field>
              <button type="submit" className="ui-btn ui-btn-primary" disabled={loading}><Icon name="refresh" size={16} className={loading ? 'spin' : ''} />Làm mới</button>
            </form>
          )} />
        <div className="page-body">
          {error && <div className="ui-alert ui-tone-warning"><Icon name="info" size={16} />{error}</div>}
          <div className="split detail-wide">
            <div className="pane">
              <h2 className="pane-title"><Icon name="flask" size={17} />Danh sách phiên bản công thức</h2>
              {loading && !versions.length ? <Loading /> : (
                <DataTable columns={VERSION_COLUMNS} rows={versions} rowKey={keyOf} selected={selected ? keyOf(selected) : null} onRowClick={setSelected}
                  rowClass={(r) => (Number(r.Active) ? '' : 'row-muted')} empty="Không có công thức khớp mã đã nhập." />
              )}
            </div>
            <div className="pane">
              <div className="pane-head">
                <h2 className="pane-title"><Icon name="list" size={17} />{selected ? `${selected.RecipeCode} · phiên bản ${selected.Version}` : 'Chi tiết công thức'}</h2>
                {selected && <span className="pane-note">{`${selected.ItemCode} · ${selected.RecipeName} · ${selected.Lines} nguyên liệu · cỡ mẻ ${fmtNum(selected.BatchSize, 0)} kg`}</span>}
              </div>
              <Tabs value={tab} onChange={setTab} tabs={[
                { key: 'rm', label: 'Nguyên liệu', icon: 'box', count: detail?.rm.length },
                { key: 'packing', label: 'Bao bì', icon: 'archive', count: detail?.packing.length }
              ]} />
              {!selected ? <p className="pane-note">Chọn một phiên bản công thức.</p> : !detail ? <Loading /> : (
                tab === 'rm'
                  ? <DataTable key="rm" columns={RM_COLUMNS} rows={detail.rm} rowKey={(r) => r.LineNum} indicator={false} />
                  : <DataTable key="packing" columns={PACKING_COLUMNS} rows={detail.packing} rowKey={(r) => r.LineNum} indicator={false} />
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
