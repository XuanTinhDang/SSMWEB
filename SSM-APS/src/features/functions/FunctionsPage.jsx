import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import Icon from '../../components/icons';
import DataTable from '../../components/DataTable';
import { Field, Loading, Modal, PageHeader, SearchBox, StatusBadge, useToast } from '../../components/ui';
import { downloadCsv } from '../../components/format';

// FrmSSMListFunctions ("List functions", Add / Save / Close) and FrmSSMFunctionAddUpdate: Function id, Function,
// Frequency standard, Frequency premium (how often the Standard / Premium service packages run the function),
// Description, Active. Table SSMListFunction.
const listFunctions = () => api('/functions');
const saveFunction = (id, values) => (id ? api(`/functions/${id}`, { method: 'PUT', body: values }) : api('/functions', { method: 'POST', body: values }));

const EMPTY = { Code: '', Functions: '', FrequencyStandard: '', FrequencyPremium: '', Description: '', Actived: true };

const COLUMNS = [
  { key: 'Code', label: 'Mã chức năng', type: 'code' },
  { key: 'Functions', label: 'Chức năng' },
  { key: 'FrequencyStandard', label: 'Tần suất gói Standard', type: 'int', hint: 'Số lần thực hiện của gói dịch vụ Standard' },
  { key: 'FrequencyPremium', label: 'Tần suất gói Premium', type: 'int', hint: 'Số lần thực hiện của gói dịch vụ Premium' },
  { key: 'Description', label: 'Mô tả', type: 'wrap' },
  { key: 'Actived', label: 'Trạng thái', render: (r) => (Number(r.Actived) ? <StatusBadge tone="success">Kích hoạt</StatusBadge> : <StatusBadge tone="neutral">Tạm ngưng</StatusBadge>), csv: (r) => (Number(r.Actived) ? 'Kích hoạt' : 'Tạm ngưng') },
  { key: 'EditWho', label: 'Người sửa' },
  { key: 'EditDate', label: 'Ngày sửa', type: 'datetime' }
];

function validate(v) {
  if (!v.Code.trim()) return { field: 'Code', message: 'Mã chức năng không được để trống' };
  if (!v.Functions.trim()) return { field: 'Functions', message: 'Tên chức năng không được để trống' };
  for (const [key, label] of [['FrequencyStandard', 'Tần suất gói Standard'], ['FrequencyPremium', 'Tần suất gói Premium']]) {
    if (!/^\d+$/.test(String(v[key]).trim())) return { field: key, message: `${label} phải là số nguyên ≥ 0` };
  }
  return null;
}

export default function FunctionsPage({ can, perm }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null); // { row, values, error, saving }

  const load = useCallback(() => {
    setLoading(true);
    return listFunctions().then(setRows).catch((err) => toast(err.message, 'danger')).finally(() => setLoading(false));
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const text = q.trim().toLowerCase();
    return text ? rows.filter((r) => [r.Code, r.Functions, r.Description].some((v) => String(v || '').toLowerCase().includes(text))) : rows;
  }, [rows, q]);

  const open = (row) => {
    setSelected(row?.IdRow ?? null);
    setEditing({ row, values: row ? { ...EMPTY, ...row, Actived: Boolean(Number(row.Actived)) } : { ...EMPTY }, error: null, saving: false });
  };
  const save = async (e) => {
    e?.preventDefault();
    const error = validate(editing.values);
    if (error) { setEditing((s) => ({ ...s, error })); return; }
    setEditing((s) => ({ ...s, saving: true, error: null }));
    try {
      const saved = await saveFunction(editing.row?.IdRow, editing.values);
      toast(editing.row ? `Đã cập nhật chức năng ${saved.Code}` : `Đã thêm chức năng ${saved.Code}`);
      setEditing(null);
      setSelected(saved.IdRow);
      load();
    } catch (err) {
      setEditing((s) => ({ ...s, saving: false, error: { field: err.field, message: err.message } }));
    }
  };

  const canEdit = (row) => can(perm, row ? 'IsUpdate' : 'IsInsert');
  const columns = [...COLUMNS, {
    key: 'actions', label: '', sortable: false,
    render: (r) => <div className="ui-row-actions"><button type="button" className="ui-action-edit" onClick={(e) => { e.stopPropagation(); open(r); }} title="Sửa"><Icon name="edit" size={14} /></button></div>
  }];

  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader title="Danh sách chức năng" subtitle="Các chức năng dịch vụ SSM và tần suất thực hiện theo gói Standard / Premium"
          actions={(
            <>
              <SearchBox value={q} onChange={setQ} placeholder="Tìm mã, tên chức năng..." />
              <button type="button" className="ui-btn" disabled={!rows.length || !can(perm, 'IsPrint')} onClick={() => downloadCsv('Danh sach chuc nang SSM.csv', COLUMNS, shown)}>
                <Icon name="excel" size={16} />Xuất Excel
              </button>
              <button type="button" className="ui-btn ui-btn-primary" onClick={() => open(null)} disabled={!canEdit(null)}><Icon name="plus" size={16} />Thêm chức năng</button>
            </>
          )} />
        <div className="page-body">
          {loading && !rows.length ? <Loading /> : (
            <DataTable columns={columns} rows={shown} rowKey={(r) => r.IdRow} selected={selected} onRowClick={(r) => setSelected(r.IdRow)}
              rowClass={(r) => (Number(r.Actived) ? '' : 'row-muted')} />
          )}
        </div>
      </section>
      {editing && (
        <FunctionDialog editing={editing} readOnly={!canEdit(editing.row)} onClose={() => setEditing(null)} onSave={save}
          onChange={(patch) => setEditing((s) => ({ ...s, values: { ...s.values, ...patch }, error: s.error && patch[s.error.field] !== undefined ? null : s.error }))} />
      )}
    </div>
  );
}

function FunctionDialog({ editing, readOnly, onClose, onSave, onChange }) {
  const { row, values, error, saving } = editing;
  const err = (key) => (error?.field === key ? 'has-error' : '');
  const input = (key, props = {}) => <input value={values[key]} onChange={(e) => onChange({ [key]: e.target.value })} disabled={readOnly} {...props} />;
  return (
    <Modal title={row ? `Sửa chức năng ${row.Code}` : 'Thêm chức năng'} subtitle="Các trường có dấu * là bắt buộc" size="md" onClose={onClose}
      footer={(
        <>
          <button type="button" className="ui-btn" onClick={onClose}>Đóng</button>
          <button type="submit" form="function-form" className="ui-btn ui-btn-primary" disabled={saving || readOnly}><Icon name="check" size={16} />{saving ? 'Đang lưu...' : 'Lưu'}</button>
        </>
      )}>
      <form id="function-form" className="ui-form-grid" style={{ '--cols': 2 }} onSubmit={onSave} noValidate>
        <Field label="Mã chức năng" required className={err('Code')}>{input('Code', { maxLength: 50, autoFocus: !row, style: { textTransform: 'uppercase' } })}</Field>
        <Field label="Chức năng" required className={err('Functions')}>{input('Functions', { maxLength: 250 })}</Field>
        <Field label="Tần suất gói Standard" required className={err('FrequencyStandard')} hint="Số lần thực hiện">{input('FrequencyStandard', { type: 'number', min: 0, step: 1 })}</Field>
        <Field label="Tần suất gói Premium" required className={err('FrequencyPremium')} hint="Số lần thực hiện">{input('FrequencyPremium', { type: 'number', min: 0, step: 1 })}</Field>
        <Field label="Mô tả" className="ui-span-full">
          <textarea value={values.Description} onChange={(e) => onChange({ Description: e.target.value })} maxLength={500} disabled={readOnly} />
        </Field>
        <label className="check-row ui-span-full">
          <input type="checkbox" checked={Boolean(values.Actived)} onChange={(e) => onChange({ Actived: e.target.checked })} disabled={readOnly} />Kích hoạt
        </label>
        {error && <p className="login-error ui-span-full" role="alert">{error.message}</p>}
      </form>
    </Modal>
  );
}
