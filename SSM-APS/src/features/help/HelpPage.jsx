import { useCallback, useEffect, useRef, useState } from 'react';
import { api, fetchFile, upload } from '../../api/client';
import Icon from '../../components/icons';
import { EmptyState, Loading, PageHeader, Tabs, useToast } from '../../components/ui';
import { fmtDateTime, fmtNum } from '../../components/format';
import { MENU } from '../../navigation/modules';

// FrmHelper ("User manual"): the PDF of HELP_PATH_PDF in a viewer (pages, zoom and rotation are those of the PDF viewer
// of the browser), "Dowload user guide", "Update Manual" (needs IsUpdate on bbiHelp). Plus a short guide of each page.
const getInfo = () => api('/help/manual/info');

const GUIDE = {
  dashboard: ['Trang chủ sau khi đăng nhập: các số liệu chính của nhà máy trong khoảng ngày chọn ở góc phải.', 'Cảnh báo đỏ / vàng ở đầu trang: thiết bị đang mất kết nối, máy chủ quá tải (≥ 90%), sao lưu trễ hơn 26 giờ.', 'Bấm "Xem báo cáo" để mở trang chi tiết tương ứng.'],
  'dosing-tolerance': ['Chọn "Từ ngày", "Đến ngày" rồi bấm "Xem" (mặc định: một tháng gần nhất).', 'Tab "Tổng quan": cơ cấu dung sai, theo khoảng định lượng (chọn khoảng dung sai), 12 tháng (chọn năm), theo mã nguyên liệu.', 'Tab "Cân & Silo": chọn nhóm cân Macro / LIQ / Micro để xem dung sai theo cân và theo silo.', 'Bấm vào cột, lát cắt hoặc dòng của biểu đồ để xem các lần định lượng; nút bảng để xem số liệu, nút phóng to để xem một biểu đồ.', '"In báo cáo" in cả hai tab trên khổ A4 ngang; "Xuất Excel" xuất toàn bộ lần định lượng của khoảng ngày.'],
  'production-lots': ['Lọc theo ngày, mã thành phẩm, số lô, trạng thái rồi bấm "Làm mới".', 'Chọn một lô để xem các mẻ; mẻ có lỗi tô đỏ.', 'Chọn mẻ rồi bấm "Kiểm tra lỗi" để so sánh nguyên liệu theo công thức với thực tế định lượng (dung sai 5%).'],
  connections: ['Chọn khoảng ngày (mặc định: tháng hiện tại) rồi bấm "Xem".', 'Nhà máy DHPRM có thêm các tab Trạng thái mạng, Lịch sử thao tác, Cân định lượng; các nhà máy khác chỉ có tab Kết nối thiết bị.', 'Dòng đỏ: thiết bị chưa kết nối lại; dòng vàng: mất kết nối từ 30 phút.', '"Xuất Excel" xuất mỗi tab thành một file.'],
  'erp-items': ['Lọc theo mã, tên, loại rồi bấm "Làm mới"; dùng "Trước" / "Sau" để chuyển trang.', '"Đồng bộ vật tư" lấy lại danh mục từ ERP (cần quyền Sửa).'],
  'erp-recipes': ['Nhập mã công thức hoặc thành phẩm rồi bấm "Làm mới".', 'Chọn một phiên bản để xem nguyên liệu (tỷ lệ, định mức mỗi mẻ, cân, silo) và bao bì.'],
  'erp-orders': ['Lọc theo ngày bắt đầu và trạng thái; ô tìm kiếm lọc ngay trong danh sách.', 'Mỗi lệnh sản xuất gắn với số lô PCS đã sản xuất.'],
  'config-data': ['Mỗi tab là một chức năng dịch vụ: thư mục, sao lưu, kiểm tra dữ liệu, tối ưu, log máy chủ.', 'Bấm một dòng để sửa ở khung bên phải, "Thêm mới" để nhập dòng mới, "Lưu" để ghi.', 'Tab Log máy chủ: chọn một dòng để xem dung lượng từng phân vùng ổ đĩa.'],
  functions: ['Danh sách chức năng dịch vụ và số lần thực hiện của gói Standard / Premium.', '"Thêm chức năng" hoặc nút sửa trên dòng để mở hộp thoại nhập.'],
  configure: ['Đường dẫn lưu trữ dùng chung và thông số FTP / web.', 'Bấm nút sửa trên dòng, nhập giá trị mới rồi "Lưu" (Esc để hủy).'],
  employees: ['Danh sách nhân viên; "Thêm nhân viên" tự gợi ý mã kế tiếp.', 'Người dùng được gắn với nhân viên ở trang Người dùng.'],
  users: ['Tab Tài khoản: thêm / sửa người dùng, nhóm quyền, ngôn ngữ.', 'Tab Nhóm quyền: chọn nhóm rồi đánh dấu Hiện / Chỉ xem / Thêm / Sửa / Xóa / In cho từng chức năng; lưu ngay khi bấm.'],
  help: ['Tài liệu PDF hiển thị bằng trình xem PDF của trình duyệt (chuyển trang, phóng to, xoay, in).', '"Cập nhật tài liệu" thay file PDF cho mọi người dùng (cần quyền Sửa).']
};
const TOPICS = MENU.flatMap((s) => s.items.map((i) => ({ ...i, section: s.title }))).filter((i) => GUIDE[i.key]);

export default function HelpPage({ can, perm }) {
  const toast = useToast();
  const [tab, setTab] = useState('pdf');
  const [info, setInfo] = useState(null);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [topic, setTopic] = useState(TOPICS[0].key);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const i = await getInfo();
      setInfo(i);
      if (i.available) setUrl(await fetchFile('/help/manual'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) { toast('Tài liệu hướng dẫn phải là file PDF', 'danger'); return; }
    setUploading(true);
    try {
      await upload('/help/manual', file);
      toast(`Đã cập nhật tài liệu ${file.name}`);
      await load();
    } catch (err) {
      toast(err.message, 'danger');
    } finally {
      setUploading(false);
    }
  };

  const current = TOPICS.find((t) => t.key === topic);
  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader title="Hướng dẫn sử dụng"
          subtitle={info?.available ? `${info.FileName} · ${fmtNum(info.Size / 1024, 0)} KB · cập nhật ${fmtDateTime(info.UploadedAt)} bởi ${info.UploadedBy}` : 'Tài liệu hướng dẫn sử dụng phần mềm SSM'}
          actions={(
            <>
              {url && <a className="ui-btn" href={url} download={info?.FileName || 'SSM.pdf'}><Icon name="download" size={16} />Tải tài liệu</a>}
              <button type="button" className="ui-btn" onClick={() => fileRef.current?.click()} disabled={uploading || !can(perm, 'IsUpdate')}
                title={can(perm, 'IsUpdate') ? 'Thay file PDF hướng dẫn' : 'Nhóm của bạn không có quyền cập nhật tài liệu'}>
                <Icon name={uploading ? 'refresh' : 'upload'} size={16} className={uploading ? 'spin' : ''} />Cập nhật tài liệu
              </button>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={onFile} />
            </>
          )}
          toolbar={<Tabs value={tab} onChange={setTab} tabs={[{ key: 'pdf', label: 'Tài liệu PDF', icon: 'book' }, { key: 'guide', label: 'Hướng dẫn nhanh', icon: 'info' }]} />} />
        <div className="page-body">
          {tab === 'pdf' && (
            loading ? <Loading /> : error ? <div className="ui-alert ui-tone-danger"><Icon name="alert" size={16} />{error}</div>
              : url ? <iframe className="help-viewer" src={url} title="Tài liệu hướng dẫn sử dụng" />
                : <EmptyState icon="book" title="Chưa có tài liệu hướng dẫn">Quản trị viên có thể tải file PDF lên bằng nút "Cập nhật tài liệu".</EmptyState>
          )}
          {tab === 'guide' && (
            <div className="help-layout">
              <ul className="help-topics pane">
                {TOPICS.map((t) => (
                  <li key={t.key}>
                    <button type="button" className={topic === t.key ? 'active' : ''} onClick={() => setTopic(t.key)}>
                      <Icon name={t.icon} size={16} />{t.label}
                    </button>
                  </li>
                ))}
              </ul>
              <article className="help-article pane">
                <h2>{current.label}</h2>
                <p className="ui-muted">{current.section ? `${current.section} · ` : ''}{current.form ? <>màn hình desktop <code>{current.form}</code></> : 'trang web'}</p>
                <ol>{GUIDE[current.key].map((line) => <li key={line}>{line}</li>)}</ol>
                <p><a className="ui-btn ui-btn-sm" href={`#/${current.key}`}>{`Mở ${current.label}`}<Icon name="chevronRight" size={14} /></a></p>
              </article>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
