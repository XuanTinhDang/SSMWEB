import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import Icon from '../../components/icons';
import { Loading, PageHeader, useToast } from '../../components/ui';
import { fmtDateTime } from '../../components/format';

// frmCW_Configure ("Config", group "Đường dẫn lưu trữ") and the other keys frmMain.InitConfigData reads from the
// configuration table (CKey / CValue): storage paths, FTP and web. One value is edited at a time.
const listConfigure = () => api('/configure');
const updateConfigure = (key, CValue) => api(`/configure/${encodeURIComponent(key)}`, { method: 'PUT', body: { CValue } });

const GROUPS = [
  { key: 'path', title: 'Đường dẫn lưu trữ', icon: 'folder', note: 'Thư mục dùng chung chứa file đính kèm, hình ảnh và tài liệu hướng dẫn' },
  { key: 'ftp', title: 'FTP, mail & web', icon: 'globe', note: 'Máy chủ cập nhật phiên bản, mail và cổng web' },
  { key: 'other', title: 'Khác', icon: 'settings', note: '' }
];

export default function ConfigurePage({ can, perm }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(null); // { key, value, saving, error }

  const load = useCallback(() => {
    setLoading(true);
    return listConfigure().then(setRows).catch((err) => toast(err.message, 'danger')).finally(() => setLoading(false));
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    setEdit((s) => ({ ...s, saving: true, error: '' }));
    try {
      const saved = await updateConfigure(edit.key, edit.value);
      setRows((list) => list.map((r) => (r.CKey === saved.CKey ? saved : r)));
      toast(`Đã lưu ${saved.Description}`);
      setEdit(null);
    } catch (err) {
      setEdit((s) => ({ ...s, saving: false, error: err.message }));
    }
  };
  const canEdit = can(perm, 'IsUpdate');

  return (
    <div className="ui-page ui-page-scroll">
      <section className="ui-panel ui-panel-stack">
        <PageHeader title="Cấu hình hệ thống" subtitle={canEdit ? 'Bấm "Sửa" để đổi một giá trị; phần mềm desktop đọc lại khi đăng nhập' : 'Nhóm của bạn chỉ được xem cấu hình hệ thống'}
          actions={<button type="button" className="ui-btn" onClick={load} disabled={loading}><Icon name="refresh" size={16} className={loading ? 'spin' : ''} />Làm mới</button>} />
        {loading && !rows.length ? <Loading /> : GROUPS.map((g) => {
          const list = rows.filter((r) => r.Group === g.key);
          if (!list.length) return null;
          return (
            <div key={g.key} className="ui-section">
              <div className="ui-section-head">
                <h2 className="ui-section-title"><Icon name={g.icon} size={17} /> {g.title}</h2>
                {g.note && <p className="ui-section-note">{g.note}</p>}
              </div>
              <div className="ui-table-wrap">
                <table className="ui-table">
                  <thead><tr><th>Thiết lập</th><th>Giá trị</th><th>Mã khóa</th><th>Cập nhật</th><th aria-label="Thao tác" /></tr></thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={r.CKey}>
                        <td className="cell-strong">{r.Description}</td>
                        <td className="wrap" style={{ minWidth: 320 }}>
                          {edit?.key === r.CKey ? (
                            <form onSubmit={save} className="ui-field" style={{ flexDirection: 'row', gap: 6 }}>
                              <input value={edit.value} onChange={(e) => setEdit((s) => ({ ...s, value: e.target.value, error: '' }))} autoFocus
                                className={g.key === 'path' ? 'path-text' : ''} onKeyDown={(e) => { if (e.key === 'Escape') setEdit(null); }} aria-label={r.Description} />
                              <button type="submit" className="ui-btn ui-btn-sm ui-btn-primary" disabled={edit.saving}><Icon name="check" size={14} />Lưu</button>
                              <button type="button" className="ui-btn ui-btn-sm" onClick={() => setEdit(null)}>Hủy</button>
                            </form>
                          ) : <span className={g.key === 'path' ? 'path-text' : ''}>{r.CValue || '—'}</span>}
                          {edit?.key === r.CKey && edit.error && <span className="cell-danger" style={{ fontSize: 12 }}>{edit.error}</span>}
                        </td>
                        <td className="ui-code" translate="no">{r.CKey}</td>
                        <td className="ui-muted">{r.EditWho} · {fmtDateTime(r.EditDate)}</td>
                        <td>
                          <div className="ui-row-actions">
                            <button type="button" className="ui-action-edit" disabled={!canEdit || edit?.key === r.CKey}
                              onClick={() => setEdit({ key: r.CKey, value: r.CValue, saving: false, error: '' })} title="Sửa"><Icon name="edit" size={14} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
