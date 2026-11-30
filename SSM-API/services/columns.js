// Columns of the reports whose columns the stored procedure decides (usp_SSM_Export2Excel, usp_SSMGetDosingToleranceReport):
// the column names of the result, with the captions the desktop gives them (frmSSMConnectionEquimentReport) and a type
// for the formatting of the pages (int, num, datetime...).
const LABELS = {
  // usp_SSM_Export2Excel @Option = 2 (Connections equipment)
  EquipName: 'Thiết bị', IpAddress: 'Địa chỉ IP', Location: 'Vị trí', Disconnect: 'Mất kết nối lúc', Connected: 'Kết nối lại lúc',
  TotalLost: 'Thời gian mất (phút)',
  // @Option = 3 (Network status)
  Name: 'Thiết bị', Description: 'Mô tả', CountTimesLost: 'Số lần mất', ConnectionTime: 'Kết nối gần nhất',
  ConnectionLostTime: 'Mất kết nối gần nhất', DuringTime: 'Tổng thời gian mất (phút)',
  // @Option = 4 (Operation history)
  IdRow: 'Id', OperationCode: 'Mã thao tác', OperationName: 'Thao tác', dateAction: 'Thời gian', Operations: 'Nội dung', Menu: 'Màn hình',
  // @Option = 5 (Dosing scale: g.Name, r.Value, r.DateSave)
  Value: 'Thực tế (kg)', DateSave: 'Thời gian',
  // Dosings (demo and usual names of the PCS)
  DateTime: 'Thời gian', LotNumber: 'Số lô', BatchNo: 'Mẻ', IdBatch: 'Id mẻ', ProductCode: 'Thành phẩm', ItemCode: 'Mã nguyên liệu',
  ItemName: 'Tên nguyên liệu', Scale: 'Cân', Silo: 'Silo', Target: 'Định mức (kg)', Actual: 'Thực tế (kg)', Deviation: 'Sai lệch (kg)',
  DeviationPct: 'Sai lệch (%)', Band: 'Khoảng dung sai'
};

// Per report, captions that differ from the common ones. "tolerance": usp_SSMGetDosingToleranceReport, the tables of
// rptSSMToleranceReport (Value = number of dosings; option 6: the batches, Code / Name = the product).
const BY_OPTION = {
  3: { Name: 'Thiết bị' },
  5: { Name: 'Điểm định lượng' },
  tolerance: {
    Tolerance: 'Khoảng dung sai', ToleranceGroup: 'Khoảng dung sai', Value: 'Số lần', Percent: 'Tỷ lệ (%)',
    Plan: 'Lệnh / lô', Code: 'Thành phẩm', Name: 'Tên thành phẩm', DateStart: 'Bắt đầu', DateFinish: 'Kết thúc'
  }
};
const SUMS = new Set(['TotalLost', 'CountTimesLost', 'DuringTime']);

function typeOf(sqlType, name) {
  const t = String(sqlType?.declaration || sqlType?.name || sqlType || '').toLowerCase();
  if (/date|time/.test(t)) return { type: 'datetime', seconds: true };
  if (/^(int|bigint|smallint|tinyint)$/.test(t)) return { type: name === 'IdRow' ? 'int' : 'int' };
  if (/decimal|numeric|float|real|money/.test(t)) return { type: 'num' }; // 2 decimals, as every figure of SSM-APS
  if (t === 'bit') return { type: 'bool' };
  return {};
}

// mssql recordset -> [{ key, label, type... }] in the order of the result.
function describe(recordset, option) {
  const cols = recordset?.columns ? Object.values(recordset.columns).sort((a, b) => a.index - b.index) : [];
  return cols.map((c) => ({
    key: c.name,
    label: BY_OPTION[option]?.[c.name] || LABELS[c.name] || c.name,
    ...typeOf(c.type, c.name),
    ...(SUMS.has(c.name) ? { total: 'sum' } : {})
  }));
}

module.exports = { describe, LABELS };
