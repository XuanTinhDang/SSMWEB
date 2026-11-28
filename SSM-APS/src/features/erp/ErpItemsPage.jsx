import { useCallback, useEffect, useState } from 'react';
import Icon from '../../components/icons';
import DataTable from '../../components/DataTable';
import SyncButton from './SyncButton';
import { Field, Loading, PageHeader, Pager, StatusBadge, useToast } from '../../components/ui';
import { ITEM_TYPES, listItems, syncItems } from './ErpData';

// frmSSMItem ("Items"): Code, Name, "Refresh", "Sync Item", pages "Pre" / "nex" (paged by the API).
const PAGE_SIZE = 20;
const typeOf = (v) => ITEM_TYPES.find((t) => t.value === v) || { label: v, tone: 'neutral' };

const COLUMNS = [
  { key: 'Code', label: 'Mã vật tư', type: 'code' },
  { key: 'Name', label: 'Tên vật tư' },
  { key: 'UOM', label: 'ĐVT' },
  { key: 'ItemGroup', label: 'Nhóm vật tư' },
  { key: 'ItemType', label: 'Loại', render: (r) => <StatusBadge tone={typeOf(r.ItemType).tone}>{typeOf(r.ItemType).label}</StatusBadge> },
  { key: 'Active', label: 'Sử dụng', render: (r) => (Number(r.Active) ? <StatusBadge tone="success">Đang dùng</StatusBadge> : <StatusBadge tone="neutral">Ngưng</StatusBadge>) },
  { key: 'SyncDate', label: 'Đồng bộ lúc', type: 'datetime' },
  { key: 'SyncWho', label: 'Người đồng bộ' }
];

export default function ErpItemsPage({ can, perm }) {
  const toast = useToast();
  const [filter, setFilter] = useState({ code: '', name: '', type: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback((p = page) => {
    setLoading(true);
    listItems({ ...filter, page: p, pageSize: PAGE_SIZE })
      .then((d) => { setError(''); setData(d); setPage(d.page); })
      .catch((err) => { if (err.status === 501 || err.status === 503) { setError(err.message); setData({ rows: [], total: 0, page: 1, pageSize: PAGE_SIZE }); } else toast(err.message, 'danger'); })
      .finally(() => setLoading(false));
  }, [filter, page, toast]);
  useEffect(() => { load(1); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- first load; then on "Làm mới"

  const set = (key) => (e) => setFilter((f) => ({ ...f, [key]: e.target.value }));
  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader title="Vật tư ERP" subtitle="Nguyên liệu, thành phẩm và bao bì đồng bộ từ ERP"
          actions={<SyncButton label="Đồng bộ vật tư" what="danh mục vật tư" sync={syncItems} onDone={() => load(page)} disabled={!can(perm, 'IsUpdate')} />}
          toolbar={(
            <form className="filter-bar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
              <Field label="Mã"><input value={filter.code} onChange={set('code')} placeholder="Mã vật tư" /></Field>
              <Field label="Tên" className="wide"><input value={filter.name} onChange={set('name')} placeholder="Tên vật tư" /></Field>
              <Field label="Loại">
                <select value={filter.type} onChange={set('type')}>
                  <option value="">Tất cả</option>
                  {ITEM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </Field>
              <button type="submit" className="ui-btn ui-btn-primary" disabled={loading}><Icon name="refresh" size={16} className={loading ? 'spin' : ''} />Làm mới</button>
            </form>
          )} />
        <div className="page-body">
          {error && <div className="ui-alert ui-tone-warning"><Icon name="info" size={16} />{error}</div>}
          {!data ? <Loading /> : (
            <>
              <DataTable columns={COLUMNS} rows={data.rows} rowKey={(r) => r.Code} footer={false} startIndex={(data.page - 1) * data.pageSize}
                rowClass={(r) => (Number(r.Active) ? '' : 'row-muted')} empty="Không có vật tư khớp điều kiện lọc." />
              <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={(p) => load(p)} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
