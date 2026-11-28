import { api } from '../../api/client';

// frmSSMConfigData: five tabs, each one a table of SSM (SSMConfigFolder, SSMConfigData, SSMCheckData, SSMConfigOptimize,
// SSMLogServer) with its list ("List config ...") and its form (Save). Model/SSM/Config/Model/*Model.vb: GetList,
// CheckCodeIsExist(DatabaseName), PostData (IdRow > 0 = update), DeleteData(IdRow).
export const listConfig = (kind) => api(`/config/${kind}`);
export const saveConfig = (kind, id, values) => (id
  ? api(`/config/${kind}/${id}`, { method: 'PUT', body: values })
  : api(`/config/${kind}`, { method: 'POST', body: values }));
export const deleteConfig = (kind, id) => api(`/config/${kind}/${id}`, { method: 'DELETE' });
export const listPartitions = (id) => api(`/config/log-servers/${id}/partitions`); // SSMLogServerDetail
export const listFunctions = () => api('/functions');

const audit = [
  { key: 'EditWho', label: 'Người sửa' },
  { key: 'EditDate', label: 'Ngày sửa', type: 'datetime' }
];
const activeColumn = (key = 'Actived', label = 'Kích hoạt') => ({ key, label, type: 'bool' });

// fields: { key, label, required, type: text | path | checkbox | function }.
export const CONFIG_TABS = [
  {
    key: 'folders', label: 'Thư mục', icon: 'folder', table: 'SSMConfigFolder', title: 'Cấu hình thư mục', list: 'Danh sách thư mục sao chép',
    note: 'Thư mục nguồn được sao chép sang thư mục đích (báo cáo, công thức, chương trình PLC...)',
    columns: [
      { key: 'SourcePath', label: 'Đường dẫn nguồn', className: 'path-text' },
      { key: 'TargetPath', label: 'Đường dẫn đích', className: 'path-text' },
      { key: 'PostingDate', label: 'Sao chép gần nhất', type: 'datetime' },
      { key: 'Description', label: 'Mô tả', type: 'wrap' },
      activeColumn(), { key: 'FunctionId', label: 'Chức năng' }, ...audit
    ],
    fields: [
      { key: 'FunctionId', label: 'Chức năng', type: 'function' },
      { key: 'SourcePath', label: 'Đường dẫn nguồn', required: true, type: 'path' },
      { key: 'TargetPath', label: 'Đường dẫn đích', required: true, type: 'path' },
      { key: 'Description', label: 'Mô tả', type: 'textarea' },
      { key: 'Actived', label: 'Kích hoạt', type: 'checkbox' }
    ],
    empty: { FunctionId: 'COPY_FOLDER', SourcePath: '', TargetPath: '', Description: '', Actived: true }
  },
  {
    key: 'backups', label: 'Sao lưu dữ liệu', icon: 'archive', table: 'SSMConfigData', title: 'Cấu hình sao lưu dữ liệu', list: 'Danh sách CSDL sao lưu',
    note: 'Cơ sở dữ liệu được sao lưu và thư mục chứa file sao lưu',
    columns: [
      { key: 'DatabaseName', label: 'Tên CSDL', type: 'code' },
      { key: 'TargetPath', label: 'Thư mục sao lưu', className: 'path-text' },
      { key: 'IsCompress', label: 'Nén', type: 'bool' },
      { key: 'LastModified', label: 'Sao lưu gần nhất', type: 'datetime' },
      { key: 'UserModified', label: 'Thực hiện bởi' },
      activeColumn(), ...audit
    ],
    fields: [
      { key: 'FunctionId', label: 'Chức năng', type: 'function' },
      { key: 'DatabaseName', label: 'Tên CSDL', required: true },
      { key: 'TargetPath', label: 'Thư mục sao lưu', required: true, type: 'path' },
      { key: 'IsCompress', label: 'Nén file sao lưu', type: 'checkbox' },
      { key: 'Actived', label: 'Kích hoạt', type: 'checkbox' }
    ],
    empty: { FunctionId: 'BACKUP_DATA', DatabaseName: '', TargetPath: '', IsCompress: true, Actived: true }
  },
  {
    key: 'checks', label: 'Kiểm tra dữ liệu', icon: 'database', table: 'SSMCheckData', title: 'Cấu hình kiểm tra dữ liệu', list: 'Dung lượng CSDL theo tháng',
    note: 'Dung lượng file data / log của mỗi CSDL theo tháng và mức tăng so với tháng trước',
    columns: [
      { key: 'DatabaseName', label: 'Tên CSDL', type: 'code' },
      { key: 'Year', label: 'Năm', type: 'text' },
      { key: 'Month', label: 'Tháng', type: 'int' },
      { key: 'DataFile', label: 'Data (MB)', type: 'num', digits: 1 },
      { key: 'LogFile', label: 'Log (MB)', type: 'num', digits: 1 },
      { key: 'DeviationData', label: 'Tăng data (MB)', type: 'num', digits: 1 },
      { key: 'DeviationLog', label: 'Tăng log (MB)', type: 'num', digits: 1 },
      { key: 'PercentData', label: 'Tăng data (%)', type: 'pct', digits: 2 },
      { key: 'PercentLog', label: 'Tăng log (%)', type: 'pct', digits: 2 },
      { key: 'UserModified', label: 'Thực hiện bởi' },
      activeColumn('Status', 'Kích hoạt')
    ],
    fields: [
      { key: 'FunctionId', label: 'Chức năng', type: 'function' },
      { key: 'DatabaseName', label: 'Tên CSDL', required: true },
      { key: 'Status', label: 'Kích hoạt', type: 'checkbox' }
    ],
    empty: { FunctionId: 'CHECK_DATA', DatabaseName: '', Status: true },
    rowClass: (r) => (Number(r.PercentLog) > 40 ? 'row-warning' : '')
  },
  {
    key: 'optimizes', label: 'Tối ưu dữ liệu', icon: 'zap', table: 'SSMConfigOptimize', title: 'Cấu hình tối ưu dữ liệu', list: 'Danh sách CSDL tối ưu',
    note: 'Cơ sở dữ liệu được tối ưu định kỳ (index, thống kê, file log)',
    columns: [
      { key: 'DatabaseName', label: 'Tên CSDL', type: 'code' },
      { key: 'LastModify', label: 'Tối ưu gần nhất', type: 'datetime' },
      { key: 'Status', label: 'Kết quả', render: (r) => (Number(r.Status) ? 'Hoàn tất' : 'Đang chờ'), csv: (r) => (Number(r.Status) ? 'Hoàn tất' : 'Đang chờ') },
      activeColumn(), ...audit
    ],
    fields: [
      { key: 'FunctionId', label: 'Chức năng', type: 'function' },
      { key: 'DatabaseName', label: 'Tên CSDL', required: true },
      { key: 'Actived', label: 'Kích hoạt', type: 'checkbox' }
    ],
    empty: { FunctionId: 'OPTIMIZE_DATA', DatabaseName: '', Actived: true }
  },
  {
    key: 'log-servers', label: 'Log máy chủ', icon: 'server', table: 'SSMLogServer', title: 'Cấu hình log máy chủ', list: 'Danh sách log máy chủ',
    note: 'CPU, RAM, dung lượng ổ đĩa của các máy chủ ghi nhận mỗi ngày; chọn một dòng để xem các phân vùng',
    columns: [
      { key: 'PCName', label: 'Máy chủ', type: 'code' },
      { key: 'PostingDate', label: 'Ghi nhận lúc', type: 'datetime' },
      { key: 'CPUPercentage', label: 'CPU (%)', type: 'num', digits: 1 },
      { key: 'RAMPercentage', label: 'RAM (%)', type: 'num', digits: 1 },
      { key: 'DiskCapacityData', label: 'Ổ dữ liệu (%)', type: 'num', digits: 1 },
      { key: 'DiskCapacitySystem', label: 'Ổ hệ thống (%)', type: 'num', digits: 1 },
      { key: 'TargetPath', label: 'Thư mục log', className: 'path-text' },
      { key: 'UserModified', label: 'Thực hiện bởi' },
      activeColumn('Status', 'Kích hoạt')
    ],
    fields: [
      { key: 'FunctionId', label: 'Chức năng', type: 'function' },
      { key: 'PCName', label: 'Tên máy chủ', required: true },
      { key: 'TargetPath', label: 'Thư mục log', required: true, type: 'path' },
      { key: 'Status', label: 'Kích hoạt', type: 'checkbox' }
    ],
    empty: { FunctionId: 'LOG_SERVER', PCName: '', TargetPath: '', Status: true },
    rowClass: (r) => ([r.CPUPercentage, r.RAMPercentage, r.DiskCapacityData, r.DiskCapacitySystem].some((v) => Number(v) >= 90) ? 'row-danger' : '')
  }
];

export const PARTITION_COLUMNS = [
  { key: 'PartitionName', label: 'Phân vùng', type: 'code' },
  { key: 'TotalSize', label: 'Dung lượng (GB)', type: 'num', digits: 0 },
  { key: 'UsedSpace', label: 'Đã dùng (GB)', type: 'num', digits: 1 },
  { key: 'FreeSpace', label: 'Còn trống (GB)', type: 'num', digits: 1 },
  { key: 'UsedPercent', label: 'Đã dùng (%)', type: 'pct', digits: 1 }
];

export const valuesOf = (tab, row) => Object.fromEntries(tab.fields.map((f) => {
  const v = row?.[f.key] ?? tab.empty[f.key];
  return [f.key, f.type === 'checkbox' ? Boolean(Number(v)) || v === true : v ?? ''];
}));

export function validate(tab, values) {
  const missing = tab.fields.find((f) => f.required && !String(values[f.key] ?? '').trim());
  return missing ? { field: missing.key, message: `${missing.label} không được để trống` } : null;
}
