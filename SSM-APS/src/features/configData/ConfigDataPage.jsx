import { useCallback, useEffect, useState } from 'react';
import Icon from '../../components/icons';
import DataTable from '../../components/DataTable';
import { ConfirmDialog, Field, Loading, PageHeader, Tabs, useToast } from '../../components/ui';
import { downloadCsv } from '../../components/format';
import { CONFIG_TABS, PARTITION_COLUMNS, deleteConfig, listConfig, listFunctions, listPartitions, saveConfig, validate, valuesOf } from './ConfigDataData';

// frmSSMConfigData ("Config data"): a click on a row loads it into the form (linkEdit*_OpenLink), "Save" writes it
// (PostData), "Thêm mới" empties the form, "Xóa" removes the row (DeleteData). Rights of bbiConfigData.
export default function ConfigDataPage({ can, perm }) {
  const toast = useToast();
  const [tabKey, setTabKey] = useState(CONFIG_TABS[0].key);
  const tab = CONFIG_TABS.find((t) => t.key === tabKey);
  const [rows, setRows] = useState({}); // tab -> rows
  const [loading, setLoading] = useState(false);
  const [functions, setFunctions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [values, setValues] = useState(() => valuesOf(tab, null));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [partitions, setPartitions] = useState(null);

  const load = useCallback((key) => {
    setLoading(true);
    return listConfig(key)
      .then((list) => setRows((r) => ({ ...r, [key]: list })))
      .catch((err) => toast(err.message, 'danger'))
      .finally(() => setLoading(false));
  }, [toast]);

  useEffect(() => { listFunctions().then(setFunctions).catch(() => {}); }, []);
  useEffect(() => {
    if (!rows[tabKey]) load(tabKey);
  }, [tabKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Another tab: its empty form in the same render (the fields of the new tab never read the values of the old one).
  const changeTab = (key) => {
    const next = CONFIG_TABS.find((t) => t.key === key);
    setTabKey(key); setSelected(null); setValues(valuesOf(next, null)); setError(null); setPartitions(null);
  };

  const pick = (row) => {
    setSelected(row); setValues(valuesOf(tab, row)); setError(null);
    if (tab.key === 'log-servers') {
      setPartitions(null);
      listPartitions(row.IdRow).then(setPartitions).catch((err) => toast(err.message, 'danger'));
    }
  };
  const reset = () => { setSelected(null); setValues(valuesOf(tab, null)); setError(null); setPartitions(null); };

  const save = async (e) => {
    e.preventDefault();
    const invalid = validate(tab, values);
    if (invalid) { setError(invalid); return; }
    setSaving(true);
    try {
      const saved = await saveConfig(tab.key, selected?.IdRow, values);
      toast(selected ? 'Đã lưu thay đổi' : 'Đã thêm cấu hình');
      await load(tab.key);
      setSelected(saved); setValues(valuesOf(tab, saved)); setError(null);
    } catch (err) {
      setError({ field: err.field, message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await deleteConfig(tab.key, selected.IdRow);
      toast('Đã xóa dòng cấu hình');
      setConfirm(false);
      reset();
      await load(tab.key);
    } catch (err) {
      toast(err.message, 'danger');
      setConfirm(false);
    }
  };

  const canWrite = can(perm, selected ? 'IsUpdate' : 'IsInsert');
  const list = rows[tabKey] || [];
  const set = (key, value) => { setValues((v) => ({ ...v, [key]: value })); if (error?.field === key) setError(null); };

  const input = (f) => {
    const cls = error?.field === f.key ? 'has-error' : '';
    if (f.type === 'checkbox') {
      return (
        <label key={f.key} className="check-row">
          <input type="checkbox" checked={Boolean(values[f.key])} onChange={(e) => set(f.key, e.target.checked)} disabled={!canWrite} />
          {f.label}
        </label>
      );
    }
    return (
      <Field key={f.key} label={f.label} required={f.required} className={cls}>
        {f.type === 'function' ? (
          <select value={values[f.key]} onChange={(e) => set(f.key, e.target.value)} disabled={!canWrite}>
            {functions.length === 0 && <option value={values[f.key]}>{values[f.key]}</option>}
            {functions.map((fn) => <option key={fn.Code} value={fn.Code}>{fn.Code} · {fn.Functions}</option>)}
          </select>
        ) : f.type === 'textarea' ? (
          <textarea value={values[f.key]} onChange={(e) => set(f.key, e.target.value)} maxLength={500} disabled={!canWrite} />
        ) : (
          <input value={values[f.key]} onChange={(e) => set(f.key, e.target.value)} className={f.type === 'path' ? 'path-text' : ''}
            placeholder={f.type === 'path' ? '\\\\máy-chủ\\thư-mục hoặc D:\\thư-mục' : ''} maxLength={250} disabled={!canWrite} />
        )}
      </Field>
    );
  };

  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader title="Cấu hình dữ liệu" subtitle="Các chức năng dịch vụ SSM chạy trên máy chủ của nhà máy"
          actions={(
            <>
              <button type="button" className="ui-btn" onClick={() => load(tabKey)} disabled={loading}><Icon name="refresh" size={16} className={loading ? 'spin' : ''} />Làm mới</button>
              <button type="button" className="ui-btn" disabled={!list.length || !can(perm, 'IsPrint')}
                onClick={() => downloadCsv(`${tab.title}.csv`, tab.columns, list)}><Icon name="excel" size={16} />Xuất Excel</button>
            </>
          )}
          toolbar={<Tabs value={tabKey} onChange={changeTab}tabs={CONFIG_TABS.map((t) => ({ key: t.key, label: t.label, icon: t.icon, count: rows[t.key]?.length }))} />} />
        <div className="page-body">
          <div className="config-layout">
            <div className="pane">
              <div className="pane-head">
                <h2 className="pane-title"><Icon name={tab.icon} size={17} />{tab.list}</h2>
                <span className="pane-note">{tab.note}</span>
              </div>
              {loading && !rows[tabKey] ? <Loading /> : (
                <DataTable key={tabKey} columns={tab.columns} rows={list} rowKey={(r) => r.IdRow} selected={selected?.IdRow} onRowClick={pick}
                  rowClass={tab.rowClass} pageSize={tab.key === 'log-servers' || tab.key === 'checks' ? 50 : 0} />
              )}
              {tab.key === 'log-servers' && selected && (
                <div>
                  <h3 className="pane-title" style={{ fontSize: 13.5, margin: '4px 0 8px' }}><Icon name="hardDrive" size={16} />Phân vùng ổ đĩa · {selected.PCName}</h3>
                  {!partitions ? <Loading /> : <DataTable columns={PARTITION_COLUMNS} rows={partitions} rowKey={(r) => r.IdRow} indicator={false} footer={false}
                    rowClass={(r) => (Number(r.UsedPercent) >= 90 ? 'row-danger' : '')} />}
                </div>
              )}
            </div>
            <form className="pane config-form" onSubmit={save} noValidate>
              <div className="pane-head">
                <h2 className="pane-title"><Icon name={selected ? 'edit' : 'plus'} size={17} />{selected ? `${tab.title} #${selected.IdRow}` : `Thêm ${tab.title.toLowerCase()}`}</h2>
              </div>
              {!canWrite && <p className="pane-note"><Icon name="lock" size={13} /> Nhóm của bạn chỉ được xem cấu hình này.</p>}
              {tab.fields.map(input)}
              {error && <p className="login-error" role="alert">{error.message}</p>}
              <div className="config-form-actions">
                {selected && (
                  <button type="button" className="ui-btn" onClick={() => setConfirm(true)} disabled={!can(perm, 'IsDelete')} style={{ marginRight: 'auto' }}>
                    <Icon name="trash" size={16} />Xóa
                  </button>
                )}
                <button type="button" className="ui-btn" onClick={reset}><Icon name="plus" size={16} />Thêm mới</button>
                <button type="submit" className="ui-btn ui-btn-primary" disabled={saving || !canWrite}><Icon name="check" size={16} />{saving ? 'Đang lưu...' : 'Lưu'}</button>
              </div>
            </form>
          </div>
        </div>
      </section>
      {confirm && (
        <ConfirmDialog title="Xóa cấu hình" danger confirmText="Xóa"
          message={`Xóa dòng #${selected.IdRow} khỏi ${tab.table}? Chức năng SSM sẽ không còn chạy cho dòng này.`}
          onClose={() => setConfirm(false)} onConfirm={remove} />
      )}
    </div>
  );
}
