// Repository of the demo mode (DATA_MODE=demo): the same functions as sqlRepository.js on sample data built once per factory
// (data.js, fixed seed). Changes (saves, rights, passwords) last until the API restarts. Sign in admin / admin.
const {
  BANDS, DOSING_GROUPS, FACTORIES, MATERIALS, MATERIAL_BY_CODE, PACKING, SCALE_NAME, WEIGHT_CLASSES, bandOf, buildFactory, weightClassOf
} = require('./data');
const { FLAGS } = require('../../services/ribbon');
const { md5Variants } = require('../../lib/security');
const { AppError } = require('../../lib/errors');

const DAY = 86400000;
const databases = new Map();
const dbOf = (plantId) => {
  const plant = FACTORIES.find((f) => f.PlantId === plantId);
  if (!plant) throw new AppError(400, 'Nhà máy không tồn tại');
  if (!databases.has(plantId)) databases.set(plantId, buildFactory(plant));
  return databases.get(plantId);
};
const data = (ctx) => dbOf(ctx.plantId);

const iso = (ms) => (ms === null || ms === undefined ? null : new Date(ms).toISOString());
const round = (v, digits = 2) => Math.round(v * 10 ** digits) / 10 ** digits;
const lower = (v) => String(v ?? '').trim().toLowerCase();
const now = () => Date.now();
const pct = (part, total) => (total ? round((part / total) * 100, 2) : 0);
// from / to of the routes: 00:00 of the first and of the last day (as the procedures of the desktop).
const span = ({ from, to }) => [from.getTime(), to.getTime() + DAY];
const inSpan = (ms, [a, b]) => ms >= a && ms < b;
const stamp = (row, userName, isNew) => {
  const t = iso(now());
  if (isNew) { row.AddWho = userName; row.AddDate = t; }
  row.EditWho = userName; row.EditDate = t;
  return row;
};
const nextId = (list) => Math.max(0, ...list.map((r) => Number(r.IdRow) || 0)) + 1;

// ---------- Dosings ----------

const dosingRow = (db, d) => {
  const m = MATERIAL_BY_CODE.get(d.item);
  const lot = db.lots[d.lot];
  const batch = db.batchById.get(d.batch);
  return {
    DateTime: iso(d.t), LotNumber: lot.LotNumber, BatchNo: batch?.BatchNo, IdBatch: d.batch, ProductCode: lot.ItemCode,
    ItemCode: m.Code, ItemName: m.Name, Scale: SCALE_NAME.get(m.scale), Silo: m.silo, Target: d.target, Actual: d.actual,
    Deviation: round(d.actual - d.target, 3), DeviationPct: round(d.devPct, 2), Band: bandOf(d.devPct).name
  };
};
const DOSING_COLUMNS = [
  { key: 'DateTime', label: 'Thời gian', type: 'datetime', seconds: true },
  { key: 'LotNumber', label: 'Số lô', type: 'code' },
  { key: 'BatchNo', label: 'Mẻ', type: 'int' },
  { key: 'ItemCode', label: 'Mã nguyên liệu', type: 'code' },
  { key: 'ItemName', label: 'Tên nguyên liệu' },
  { key: 'Scale', label: 'Cân' },
  { key: 'Silo', label: 'Silo' },
  { key: 'Target', label: 'Định mức (kg)', type: 'num' },
  { key: 'Actual', label: 'Thực tế (kg)', type: 'num' },
  { key: 'Deviation', label: 'Sai lệch (kg)', type: 'num' },
  { key: 'DeviationPct', label: 'Sai lệch (%)', type: 'pct' },
  { key: 'Band', label: 'Khoảng dung sai' }
];
const dosingsIn = (db, range) => db.dosings.filter((d) => inSpan(d.t, span(range)));
const groupBy = (list, keyOf) => {
  const map = new Map();
  list.forEach((d) => { const k = keyOf(d); if (k === null) return; if (!map.has(k)) map.set(k, []); map.get(k).push(d); });
  return map;
};
const bandFrom = (para) => BANDS.find((b) => b.range === para || String(b.no) === String(para));

// usp_SSMGetDosingToleranceDashboard, with the names and shapes the procedure of the PCS databases returns (checked on
// DHBD): options 1-3 name the bands "1.Tolerance(0%-5%)" .. "5.Tolerance(>=20%)", option 4 "Tolerance(0% - 5%)" (the
// values of cmbRange), option 5 "Tolerance 0%-5%".
const BAND_CODE = ['1.Tolerance(0%-5%)', '2.Tolerance(5%-10%)', '3.Tolerance(10%-15%)', '4.Tolerance(15%-20%)', '5.Tolerance(>=20%)'];
const BAND_MONTH = ['Tolerance 0%-5%', 'Tolerance 5%-10%', 'Tolerance 10%-15%', 'Tolerance 15%-20%', 'Tolerance >=20%'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const countBands = (ds) => { const n = [0, 0, 0, 0, 0]; ds.forEach((d) => { n[bandOf(d.devPct).no - 1] += 1; }); return n; };

// Option 5 takes no year: the procedure reads the last 12 months (DATEADD(MONTH, -12, GETDATE())), % of each band.
function lastMonthsRows(db) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - 11, 1).getTime();
  const months = groupBy(db.dosings.filter((d) => new Date(d.t).getTime() >= start), (d) => { const t = new Date(d.t); return t.getFullYear() * 100 + t.getMonth() + 1; });
  return [...months.entries()].sort((a, b) => a[0] - b[0]).flatMap(([ym, ds]) => {
    const year = Math.floor(ym / 100); const month = ym % 100; const n = countBands(ds);
    return BANDS.map((b, i) => ({
      SeriesNo: String(b.no), PointNo: `${String(month).padStart(2, '0')}/${year}`, PointName: `${MONTH_NAMES[month - 1]} # ${year}`,
      Value: round((100 * n[i]) / ds.length, 1), SeriesName: BAND_MONTH[i], PeriodMonth: month, PeriodYear: year
    }));
  });
}

// A scale of DOSING_GROUPS by its name (DosingGroup.Name, @Para1 of options 2 and 3) or code.
const scaleCodeOf = (name) => DOSING_GROUPS.flatMap((g) => g.scales).find(([code, n]) => n === name || code === name)?.[0];

function toleranceDashboard(db, option, { from, to, para1, para2 }) {
  if (option === 5) return lastMonthsRows(db);
  const list = dosingsIn(db, { from, to });
  const groupId = Number(para2) || 1;
  const scale = para1 ? scaleCodeOf(para1) : null;
  const inGroup = (d) => MATERIAL_BY_CODE.get(d.item).group === groupId;
  const ofScale = (d) => !para1 || MATERIAL_BY_CODE.get(d.item).scale === scale;
  switch (option) {
    case 1: { // counts per band
      const n = countBands(list);
      return BAND_CODE.map((code, i) => ({ Value: n[i], PointName: code, PointNo: code, SeriesNo: '1', SeriesName: '' }));
    }
    case 2: {
      if (!para2) { // @Para2 NULL: the bands of one scale (@Para1), as a doughnut (report of the scales)
        const ds = list.filter(ofScale);
        const n = countBands(ds);
        return BAND_CODE.map((code, i) => ({ ScaleName: para1 || '', PointName: code, PointNo: code, Value: n[i], '%Tolerance': ds.length ? round((100 * n[i]) / ds.length, 2) : 0 }))
          .filter((r) => r.Value > 0);
      }
      // counts per scale of the group and band
      const group = DOSING_GROUPS.find((g) => g.IdGroup === groupId) || DOSING_GROUPS[0];
      const byScale = groupBy(list.filter(inGroup), (d) => MATERIAL_BY_CODE.get(d.item).scale);
      return group.scales.flatMap(([code, name]) => countBands(byScale.get(code) || [])
        .map((v, i) => ({ PointNo: name, PointName: name, SeriesNo: BAND_CODE[i], SeriesName: BAND_CODE[i], Value: v })).filter((r) => r.Value > 0));
    }
    case 3: { // % of each band per silo of the group (and of one scale, @Para1)
      const bySilo = groupBy(list.filter((d) => inGroup(d) && ofScale(d)), (d) => MATERIAL_BY_CODE.get(d.item).silo);
      return [...bySilo.keys()].sort().flatMap((silo) => {
        const ds = bySilo.get(silo);
        return countBands(ds).map((v, i) => ({ PointNo: silo, PointName: silo, SeriesNo: BAND_CODE[i], SeriesName: BAND_CODE[i], Value: round((100 * v) / ds.length, 2) }))
          .filter((r) => r.Value > 0);
      });
    }
    case 4: { // counts per band (points) and dosing weight (series); @Para2 = one band
      const only = bandFrom(para2);
      return BANDS.filter((b) => !only || b.no === only.no).flatMap((b) => WEIGHT_CLASSES.map((w) => ({
        SeriesNo: String(w.no), SeriesName: w.name, PointName: b.range, PointNo: b.range,
        Value: list.filter((d) => bandOf(d.devPct).no === b.no && weightClassOf(d.target).no === w.no).length
      })));
    }
    case 6: { // dosings over 10% per raw material, most first
      const byItem = groupBy(list.filter((d) => Math.abs(d.devPct) > 10), (d) => d.item);
      return [...byItem.entries()].sort((a, b) => b[1].length - a[1].length).map(([code, ds]) => ({
        SeriesNo: String(MATERIALS.findIndex((m) => m.Code === code) + 1), SeriesName: code, PointNo: code, PointName: `#${code}`, Value: ds.length
      }));
    }
    default: throw new AppError(400, `Option ${option} không hợp lệ`);
  }
}

// usp_SSMGetDosingToleranceReport: the tables of the printed report (rptSSMToleranceReport), with the columns and the
// texts the procedure of the PCS databases returns (FORMAT of SQL Server, en-US): 1 the bands; 2 the bands of one scale
// (@Para1); 3 the bands per silo (@Para1 = a scale); 4 bands x dosing weights (@Para2 = a group of scales); 5 the bands
// per month, last 12 months; 6 the batches with dosings over 10%.
const BAND_REPORT = ['Tolerance(0%-5%)', 'Tolerance(5%-10%)', 'Tolerance(10%-15%)', 'Tolerance(15%-20%)', 'Tolerance(>=20%)'];
const BAND_SILO = ['Tolerance(0% - 5%)', 'Tolerance(5% - 10%)', 'Tolerance(10% - 15%)', 'Tolerance(15% - 20%)', 'Tolerance(>=20%)'];
const BAND_YEAR = ['Tolerance(0% - 5%)', 'Tolerance(5% - 10%)', 'Tolerance(10% - 15%)', 'Tolerance(15% - 20%)', 'Tolerance >20%'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sqlNum = (v) => String(Number(Number(v).toFixed(2))); // FORMAT(x, '###,##0.###') without the grouping
const sqlCount = (n) => n.toLocaleString('en-US'); // FORMAT(n, '###,##0')
const share = (part, total) => (total ? (100 * part) / total : 0);
const TOLERANCE_LABELS = { Tolerance: 'Khoảng dung sai', ToleranceGroup: 'Khoảng dung sai', Value: 'Số lần', Percent: 'Tỷ lệ (%)', Plan: 'Lệnh / lô', Code: 'Thành phẩm', Name: 'Tên thành phẩm', DateStart: 'Bắt đầu', DateFinish: 'Kết thúc', Silo: 'Silo' };
const toleranceColumns = (keys, types = {}) => keys.map((key) => ({ key, label: TOLERANCE_LABELS[key] || key, ...(types[key] ? { type: types[key] } : {}) }));
const result = (columns, rows) => ({ columns, rows, total: rows.length, truncated: false });

function bandTable(ds) {
  const n = countBands(ds);
  return result(toleranceColumns(['Tolerance', 'Value', 'Percent']),
    BAND_REPORT.map((band, i) => ({ Tolerance: band, Value: sqlCount(n[i]), Percent: sqlNum(share(n[i], ds.length)) })));
}

function toleranceReport(db, option, { from, to, para1, para2 }) {
  const list = dosingsIn(db, { from, to });
  const scale = para1 ? scaleCodeOf(para1) : null;
  const ofScale = (d) => !para1 || MATERIAL_BY_CODE.get(d.item).scale === scale;
  switch (option) {
    case 1: return bandTable(list);
    case 2: return bandTable(list.filter(ofScale));
    case 3: {
      const bySilo = groupBy(list.filter(ofScale), (d) => MATERIAL_BY_CODE.get(d.item).silo);
      const rows = [...bySilo.keys()].sort().map((silo) => {
        const ds = bySilo.get(silo); const n = countBands(ds);
        return { Silo: silo, ...Object.fromEntries(BAND_SILO.map((b, i) => [b, `${sqlNum(share(n[i], ds.length))}% (${n[i]})`])), Percent: `${sqlNum(share(ds.length - n[0], ds.length))}%` };
      });
      return result(toleranceColumns(['Silo', ...BAND_SILO, 'Percent']), rows);
    }
    case 4: {
      const inGroup = (d) => !para2 || MATERIAL_BY_CODE.get(d.item).group === Number(para2);
      const ds = list.filter(inGroup);
      const rows = BANDS.map((b) => ({
        Tolerance: b.range,
        ...Object.fromEntries(WEIGHT_CLASSES.map((w) => [w.name, ds.filter((d) => bandOf(d.devPct).no === b.no && weightClassOf(d.target).no === w.no).length]))
      }));
      return result(toleranceColumns(['Tolerance', ...WEIGHT_CLASSES.map((w) => w.name)], Object.fromEntries(WEIGHT_CLASSES.map((w) => [w.name, 'int']))), rows);
    }
    case 5: {
      const months = [...groupBy(lastMonthsRows(db), (r) => `${MONTH_SHORT[r.PeriodMonth - 1]}-${r.PeriodYear}`).keys()];
      const now = new Date(); const start = new Date(now.getFullYear(), now.getMonth() - 11, 1).getTime();
      const byMonth = groupBy(db.dosings.filter((d) => new Date(d.t).getTime() >= start), (d) => { const t = new Date(d.t); return `${MONTH_SHORT[t.getMonth()]}-${t.getFullYear()}`; });
      const rows = BAND_YEAR.map((band, i) => ({
        ToleranceGroup: band,
        ...Object.fromEntries(months.map((m) => { const ds = byMonth.get(m) || []; const n = countBands(ds)[i]; return [m, `${share(n, ds.length).toFixed(2)} % (${n})`]; }))
      }));
      rows.push({ ToleranceGroup: 'Total:', ...Object.fromEntries(months.map((m) => [m, String((byMonth.get(m) || []).length)])) });
      return result(toleranceColumns(['ToleranceGroup', ...months]), rows);
    }
    case 6: {
      const byBatch = groupBy(list.filter((d) => Math.abs(d.devPct) > 10), (d) => d.batch);
      const rows = [...byBatch.entries()].map(([id, ds]) => {
        const batch = db.batchById.get(id); const lot = db.lots[ds[0].lot];
        return { Plan: `${lot.LotNumber}-${batch?.BatchNo ?? ''}`, Code: lot.ItemCode, Name: lot.ItemName, Value: ds.length, DateStart: batch?.StartTime, DateFinish: batch?.EndTime };
      }).sort((a, b) => String(b.DateStart).localeCompare(String(a.DateStart)));
      return result(toleranceColumns(['Plan', 'Code', 'Name', 'Value', 'DateStart', 'DateFinish'], { Value: 'int', DateStart: 'datetime', DateFinish: 'datetime' }), rows);
    }
    default: throw new AppError(400, `Option ${option} không hợp lệ`);
  }
}

// usp_SSM_Export2Excel.
const CONNECTION_COLUMNS = [
  { key: 'EquipName', label: 'Thiết bị' }, { key: 'IpAddress', label: 'Địa chỉ IP' }, { key: 'Location', label: 'Vị trí' },
  { key: 'Disconnect', label: 'Mất kết nối lúc', type: 'datetime', seconds: true }, { key: 'Connected', label: 'Kết nối lại lúc', type: 'datetime', seconds: true },
  { key: 'TotalLost', label: 'Thời gian mất (phút)', type: 'num', total: 'sum' }
];
const NETWORK_COLUMNS = [
  { key: 'Name', label: 'Thiết bị' }, { key: 'IpAddress', label: 'Địa chỉ IP' }, { key: 'Description', label: 'Mô tả', type: 'wrap' },
  { key: 'CountTimesLost', label: 'Số lần mất', type: 'int', total: 'sum' }, { key: 'ConnectionTime', label: 'Kết nối gần nhất', type: 'datetime', seconds: true },
  { key: 'ConnectionLostTime', label: 'Mất kết nối gần nhất', type: 'datetime', seconds: true }, { key: 'DuringTime', label: 'Tổng thời gian mất (phút)', type: 'num', total: 'sum' }
];
const OPERATION_COLUMNS = [
  { key: 'IdRow', label: 'Id', type: 'int' }, { key: 'OperationCode', label: 'Mã thao tác', type: 'code' }, { key: 'OperationName', label: 'Thao tác' },
  { key: 'dateAction', label: 'Thời gian', type: 'datetime', seconds: true }, { key: 'Operations', label: 'Nội dung', type: 'wrap' }, { key: 'Menu', label: 'Màn hình' }
];
const SCALE_COLUMNS = [
  { key: 'Name', label: 'Điểm định lượng' }, { key: 'Value', label: 'Thực tế (kg)', type: 'num', total: 'sum' }, { key: 'DateSave', label: 'Thời gian', type: 'datetime', seconds: true }
];

function export2Excel(db, option, range) {
  const s = span(range);
  if ([3, 4, 5].includes(option) && db.plant.PlantId !== 'DHPRM') return { columns: [], rows: [], total: 0 };
  switch (option) {
    case 1: {
      const list = dosingsIn(db, range);
      const columns = [...DOSING_COLUMNS.slice(0, 3), { key: 'ProductCode', label: 'Thành phẩm' }, ...DOSING_COLUMNS.slice(3)];
      return { columns, rows: list.slice(-20000).map((d) => dosingRow(db, d)), total: list.length };
    }
    case 2: {
      const rows = db.connections.filter((c) => inSpan(c.Disconnect, s)).map((c) => ({
        EquipName: c.EquipName, IpAddress: c.IpAddress, Location: c.Location, Disconnect: iso(c.Disconnect), Connected: iso(c.Connected), TotalLost: round(c.minutes, 1)
      })).reverse();
      return { columns: CONNECTION_COLUMNS, rows, total: rows.length };
    }
    case 3: {
      const map = new Map();
      db.connections.filter((c) => inSpan(c.Disconnect, s)).forEach((c) => {
        const acc = map.get(c.EquipName) || { Name: c.EquipName, IpAddress: c.IpAddress, Description: c.Location, CountTimesLost: 0, ConnectionTime: null, ConnectionLostTime: null, DuringTime: 0 };
        acc.CountTimesLost += 1; acc.DuringTime += c.minutes; acc.ConnectionLostTime = iso(c.Disconnect); acc.ConnectionTime = iso(c.Connected);
        map.set(c.EquipName, acc);
      });
      const rows = [...map.values()].map((r) => ({ ...r, DuringTime: round(r.DuringTime, 0) })).sort((a, b) => b.CountTimesLost - a.CountTimesLost);
      return { columns: NETWORK_COLUMNS, rows, total: rows.length };
    }
    case 4: {
      const rows = db.operations.filter((o) => inSpan(o.dateAction, s)).map((o) => ({ ...o, dateAction: iso(o.dateAction) })).reverse();
      return { columns: OPERATION_COLUMNS, rows, total: rows.length };
    }
    case 5: {
      const list = dosingsIn(db, range);
      const rows = list.slice(-50000).reverse().map((d) => ({ Name: SCALE_NAME.get(MATERIAL_BY_CODE.get(d.item).scale), Value: d.actual, DateSave: iso(d.t) }));
      return { columns: SCALE_COLUMNS, rows, total: list.length };
    }
    default: throw new AppError(400, `Option ${option} không hợp lệ`);
  }
}

const LOT_STATUS = { 0: 'Kế hoạch', 1: 'Đang sản xuất', 2: 'Hoàn tất', 3: 'Có lỗi', 9: 'Đã hủy' };
const CONFIG_LISTS = { folders: 'folders', backups: 'backups', checks: 'checks', optimizes: 'optimizes', 'log-servers': 'logServers' };
const CONFIG_FUNCS = { folders: 'COPY_FOLDER', backups: 'BACKUP_DATA', checks: 'CHECK_DATA', optimizes: 'OPTIMIZE_DATA', 'log-servers': 'LOG_SERVER' };

// A small PDF, so the viewer of "Hướng dẫn sử dụng" has something to show before a manual is uploaded.
function demoManual() {
  const pages = [
    ['SSM - Solution Service Management', 'Huong dan su dung (ban demo)', '', '1. Dang nhap: chon nha may, nhap ten dang nhap va mat khau.',
      '2. Tong quan he thong: dung sai dinh luong, lo san xuat, ket noi thiet bi,', '   may chu, sao luu va dung luong co so du lieu.',
      '3. Bao cao: dung sai dinh luong, lo san xuat PCS, ket noi thiet bi.', '4. ERP: vat tu, cong thuc, lenh san xuat (dong bo tu ERP).'],
    ['Du lieu nen', '', 'Cau hinh du lieu: thu muc, sao luu, kiem tra du lieu, toi uu, log may chu.', 'Danh sach chuc nang: tan suat goi Standard / Premium.',
      '', 'He thong', '', 'Nhan vien, nguoi dung va phan quyen theo nhom (SystemPermission).', 'Tai lieu nay duoc thay bang file PDF that qua nut "Cap nhat tai lieu".']
  ];
  const fontObj = 3 + pages.length * 2;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`];
  pages.forEach((lines, i) => {
    const stream = `BT /F1 13 Tf 56 780 Td 18 TL ${lines.map((l, j) => `${j === 0 ? '/F1 18 Tf ' : j === 1 ? '/F1 13 Tf ' : ''}(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`).join(' ')} ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontObj} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((obj, i) => { const at = pdf.length; pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`; return at; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}
const manualOf = (db) => {
  if (!db.manual) db.manual = { buffer: demoManual(), FileName: 'Help.pdf', UploadedBy: 'admin', UploadedAt: iso(now() - 40 * DAY) };
  return db.manual;
};
const manualInfo = (m) => ({ available: true, FileName: m.FileName, Size: m.buffer.length, UploadedAt: m.UploadedAt, UploadedBy: m.UploadedBy });

const usersOf = (db) => db.users.map(({ password, ...u }) => ({
  ...u, FullName: db.employees.find((e) => e.Code === u.EmployeeNo)?.FullName || '', GroupName: db.groups.find((g) => g.Code === u.GroupUser)?.Name || ''
}));

module.exports = {
  mode: 'demo',

  // ---------- Factories and sign-in ----------

  async listFactories() {
    return FACTORIES.map(({ PlantId, PlantName, Groups }) => ({ PlantId, PlantName, Groups }));
  },

  async login(plantId, username, password) {
    const db = dbOf(plantId);
    const u = db.users.find((x) => lower(x.UserName) === lower(username));
    if (!u || !md5Variants(password).includes(md5Variants(u.password)[0])) return null;
    if (!Number(u.IsUsed)) throw new AppError(403, 'Tài khoản đã ngưng sử dụng, liên hệ quản trị hệ thống');
    u.IsActived = 1;
    const emp = db.employees.find((e) => e.Code === u.EmployeeNo);
    return {
      source: 'system', userName: u.UserName, employeeNo: u.EmployeeNo, groupUser: u.GroupUser, fullName: emp?.FullName || u.UserName,
      allowChangeLanguage: Boolean(Number(u.AllowChangeLanguage)), defaultLanguage: u.DefaultLanguage || 'VN'
    };
  },

  async groupName(ctx, code) {
    return data(ctx).groups.find((g) => g.Code === code)?.Name || '';
  },

  // StCompanyInformation of the factory (header of the printed reports).
  async companyInfo(ctx) {
    const plant = FACTORIES.find((f) => f.PlantId === ctx.plantId) || FACTORIES[0];
    return {
      Name: `Công ty mẫu SSM - ${plant.PlantName}`, Address: 'Lô A1, Khu công nghiệp mẫu, Bình Dương', Address2: 'Bình Dương',
      PhoneNo: '(84) 0274.000.000', FaxNo: '', EMail: 'service@solutionias.com', HomePage: 'www.solutionias.com'
    };
  },

  async changePassword(ctx, oldPassword, newPassword) {
    const u = data(ctx).users.find((x) => x.UserName === ctx.user.userName);
    if (!u || u.password !== String(oldPassword)) throw new AppError(400, 'Mật khẩu hiện tại không đúng', 'oldPassword');
    u.password = String(newPassword);
  },

  async groupPermissions(ctx, group) {
    const rows = [];
    data(ctx).permissions.forEach((flags, key) => {
      const [g, name] = key.split('|');
      if (g === group) rows.push({ ObjectName: name, ...flags });
    });
    return rows;
  },

  // ---------- Dosing tolerance ----------

  async dosingGroups() {
    return DOSING_GROUPS.map(({ IdGroup, Name, scales }) => ({ IdGroup, Name, Scales: scales.map(([, name]) => name) }));
  },
  async dosingDashboard(ctx, option, params) { return toleranceDashboard(data(ctx), option, params); },
  async dosingReport(ctx, option, params) { return toleranceReport(data(ctx), option, params); },
  async export2excel(ctx, option, range) { return export2Excel(data(ctx), option, range); },

  // ---------- SSM configuration ----------

  async configList(ctx, kind) {
    return [...data(ctx)[CONFIG_LISTS[kind]]].sort((a, b) => b.IdRow - a.IdRow);
  },
  async configTaken(ctx, kind, field, value, exceptId = 0) {
    return data(ctx)[CONFIG_LISTS[kind]].some((r) => lower(r[field]) === lower(value) && r.IdRow !== Number(exceptId));
  },
  async configSave(ctx, kind, id, values, userName) {
    const list = data(ctx)[CONFIG_LISTS[kind]];
    let row = id ? list.find((r) => r.IdRow === Number(id)) : null;
    if (id && !row) throw new AppError(404, 'Không tìm thấy dòng cấu hình');
    if (!row) { row = { IdRow: nextId(list), PlanId: ctx.plantId, FunctionId: CONFIG_FUNCS[kind] }; list.push(row); }
    Object.assign(row, values, { UserModified: userName });
    return stamp(row, userName, !id);
  },
  async configDelete(ctx, kind, id) {
    const list = data(ctx)[CONFIG_LISTS[kind]];
    const i = list.findIndex((r) => r.IdRow === Number(id));
    if (i < 0) throw new AppError(404, 'Không tìm thấy dòng cấu hình');
    list.splice(i, 1);
  },
  async partitions(ctx, id) {
    return data(ctx).partitions.filter((p) => p.Id === Number(id));
  },
  async latestServers(ctx) {
    const db = data(ctx);
    const latest = new Map();
    db.logServers.forEach((l) => { const cur = latest.get(l.PCName); if (!cur || cur.IdRow < l.IdRow) latest.set(l.PCName, l); });
    return [...latest.values()].map((l) => ({ ...l, partitions: db.partitions.filter((p) => p.Id === l.IdRow) }));
  },

  // ---------- List functions ----------

  async functions(ctx) { return data(ctx).functions; },
  async functionCodeTaken(ctx, code, exceptId = 0) {
    return data(ctx).functions.some((f) => lower(f.Code) === lower(code) && f.IdRow !== Number(exceptId));
  },
  async functionSave(ctx, id, values, userName) {
    const list = data(ctx).functions;
    let row = id ? list.find((f) => f.IdRow === Number(id)) : null;
    if (id && !row) throw new AppError(404, 'Không tìm thấy chức năng');
    if (!row) { row = { IdRow: nextId(list) }; list.push(row); }
    Object.assign(row, values);
    return stamp(row, userName, !id);
  },

  // ---------- System configuration ----------

  async configure(ctx) { return data(ctx).configure; },
  async configureUpdate(ctx, key, value, userName) {
    const row = data(ctx).configure.find((c) => c.CKey === key);
    if (!row) throw new AppError(404, 'Không tìm thấy khóa cấu hình');
    row.CValue = value;
    return stamp(row, userName, false);
  },

  // ---------- Production lots ----------

  async lots(ctx, { from, to, item, lot, status }) {
    const s = span({ from, to });
    const it = lower(item); const lo = lower(lot);
    return data(ctx).lots
      .filter((l) => inSpan(new Date(l.ProductionDate).getTime(), s))
      .filter((l) => (!it || lower(l.ItemCode).includes(it) || lower(l.ItemName).includes(it)) && (!lo || lower(l.LotNumber).includes(lo)))
      .filter((l) => status === null || l.Status === status)
      .map((l) => ({ ...l, StatusName: LOT_STATUS[l.Status] }))
      .reverse();
  },
  async lotBatches(ctx, lotNumber) {
    return data(ctx).batches.filter((b) => b.LotNumber === lotNumber).map((b) => ({ ...b, StatusName: b.Faults ? 'Có lỗi' : 'Hoàn tất' }));
  },
  async lotCheck(ctx, lotNumber, idBatch) {
    const db = data(ctx);
    const lot = db.lots.find((l) => l.LotNumber === lotNumber);
    const batch = db.batchById.get(Number(idBatch));
    if (!lot || !batch || batch.LotNumber !== lotNumber) throw new AppError(404, 'Không tìm thấy mẻ');
    const recipe = db.recipes.find((r) => r.RecipeCode === lot.RecipeCode && r.Version === lot.Version);
    const formula = recipe.lines.map((line, i) => {
      const m = MATERIAL_BY_CODE.get(line.ItemCode);
      return { LineNum: i + 1, ItemCode: m.Code, ItemName: m.Name, Pct: round(line.Pct * 100, 3), Target: round(line.Pct * recipe.BatchSize, 3), Tolerance: 5, Scale: SCALE_NAME.get(m.scale), Silo: m.silo };
    });
    const actual = db.dosings.filter((d) => d.batch === batch.IdBatch).map((d) => dosingRow(db, d));
    return {
      batch: { IdBatch: batch.IdBatch, BatchNo: batch.BatchNo, LotNumber: lot.LotNumber, Version: lot.Version, RecipeCode: lot.RecipeCode, ItemCode: lot.ItemCode, ItemName: lot.ItemName, StartTime: batch.StartTime, EndTime: batch.EndTime },
      formula, actual
    };
  },

  // ---------- ERP ----------

  async erpItems(ctx, { code, name, type, page, pageSize }) {
    const c = lower(code); const n = lower(name);
    const all = data(ctx).items.filter((i) => (!c || lower(i.Code).includes(c)) && (!n || lower(i.Name).includes(n)) && (!type || i.ItemType === type));
    const p = Math.max(1, Math.min(page, Math.ceil(all.length / pageSize) || 1));
    return { rows: all.slice((p - 1) * pageSize, p * pageSize), total: all.length, page: p, pageSize };
  },
  async erpSync(ctx, kind, userName) {
    const db = data(ctx);
    const t = iso(now());
    if (kind === 'items') db.items.forEach((i) => { i.SyncDate = t; i.SyncWho = userName; });
    if (kind === 'orders') db.orders.forEach((o) => { o.SyncDate = t; });
    if (kind === 'recipes') db.recipeSync = t;
    return { count: { items: db.items.length, recipes: db.recipes.length, orders: db.orders.length }[kind] || 0, syncDate: t };
  },
  async erpRecipes(ctx, code) {
    const c = lower(code);
    const db = data(ctx);
    return db.recipes
      .filter((r) => !c || lower(r.RecipeCode).includes(c) || lower(r.RecipeName).includes(c) || lower(r.ItemCode).includes(c))
      .map(({ lines, packing, ...r }) => ({ ...r, Lines: lines.length, SyncDate: db.recipeSync || null }));
  },
  async erpRecipe(ctx, code, version) {
    const r = data(ctx).recipes.find((x) => x.RecipeCode === code && x.Version === Number(version));
    if (!r) throw new AppError(404, 'Không tìm thấy công thức');
    return {
      rm: r.lines.map((line, i) => {
        const m = MATERIAL_BY_CODE.get(line.ItemCode);
        return { LineNum: i + 1, ItemCode: m.Code, ItemName: m.Name, Pct: round(line.Pct * 100, 3), Qty: round(line.Pct * r.BatchSize, 3), UOM: 'Kg', Scale: SCALE_NAME.get(m.scale), Silo: m.silo };
      }),
      packing: r.packing.map((p, i) => { const pk = PACKING.find((x) => x.Code === p.ItemCode); return { LineNum: i + 1, ItemCode: p.ItemCode, ItemName: pk?.Name, UOM: pk?.UOM, Qty: p.Qty }; })
    };
  },
  async erpOrders(ctx, { from, to, status }) {
    const s = span({ from, to });
    return data(ctx).orders.filter((o) => inSpan(new Date(o.StartDate).getTime(), s) && (!status || o.Status === status)).reverse();
  },

  // ---------- Employees ----------

  async employees(ctx) { return data(ctx).employees; },
  async employeeCodes(ctx) { return data(ctx).employees.map((e) => e.Code); },
  async departments(ctx) { return [...new Set(data(ctx).employees.map((e) => e.Department).filter(Boolean))].sort(); },
  async employeeCodeTaken(ctx, code) { return data(ctx).employees.some((e) => lower(e.Code) === lower(code)); },
  async insertEmployee(ctx, v, userName) {
    const list = data(ctx).employees;
    const row = { IdRow: nextId(list), ...v };
    list.push(row);
    return stamp(row, userName, true);
  },
  async updateEmployee(ctx, id, v, userName) {
    const row = data(ctx).employees.find((e) => e.IdRow === Number(id));
    if (!row) throw new AppError(404, 'Không tìm thấy nhân viên');
    const { Code, ...rest } = v;
    Object.assign(row, rest);
    return stamp(row, userName, false);
  },

  // ---------- Users, groups, rights ----------

  async users(ctx) { return usersOf(data(ctx)); },
  async getUserRow(ctx, id) { return usersOf(data(ctx)).find((u) => u.IdRow === Number(id)) || null; },
  async userNameTaken(ctx, userName, exceptId = 0) {
    return data(ctx).users.some((u) => lower(u.UserName) === lower(userName) && u.IdRow !== Number(exceptId));
  },
  async insertUser(ctx, v, userName) {
    const list = data(ctx).users;
    const { password, ...rest } = v;
    const row = { IdRow: nextId(list), ...rest, IsActived: 0, password };
    list.push(row);
    stamp(row, userName, true);
    return this.getUserRow(ctx, row.IdRow);
  },
  async updateUser(ctx, id, v, userName) {
    const row = data(ctx).users.find((u) => u.IdRow === Number(id));
    if (!row) throw new AppError(404, 'Không tìm thấy người dùng');
    const { password, ...rest } = v;
    Object.assign(row, rest);
    if (password !== null) row.password = password;
    stamp(row, userName, false);
    return this.getUserRow(ctx, row.IdRow);
  },
  async groups(ctx) {
    const db = data(ctx);
    return db.groups.map((g) => ({ ...g, Users: db.users.filter((u) => u.GroupUser === g.Code).length }));
  },
  async groupExists(ctx, code) { return data(ctx).groups.some((g) => g.Code === code); },
  async insertGroup(ctx, { Code, Name, CopyFrom }, userName, copyAll) {
    const db = data(ctx);
    db.groups.push({ Code, Name });
    if (copyAll) copyAll.forEach(([name]) => db.permissions.set(`${Code}|${name}`, Object.fromEntries(FLAGS.map((f) => [f, f === 'IsReadonly' ? 0 : 1]))));
    else if (CopyFrom) {
      [...db.permissions.entries()].filter(([k]) => k.startsWith(`${CopyFrom}|`)).forEach(([k, flags]) => db.permissions.set(`${Code}|${k.split('|')[1]}`, { ...flags }));
    }
    return (await this.groups(ctx)).find((g) => g.Code === Code);
  },
  async renameGroup(ctx, code, name) {
    const g = data(ctx).groups.find((x) => x.Code === code);
    if (g) g.Name = name;
    return (await this.groups(ctx)).find((x) => x.Code === code);
  },
  async groupUserCount(ctx, code) { return data(ctx).users.filter((u) => u.GroupUser === code).length; },
  async deleteGroup(ctx, code) {
    const db = data(ctx);
    db.groups = db.groups.filter((g) => g.Code !== code);
    [...db.permissions.keys()].filter((k) => k.startsWith(`${code}|`)).forEach((k) => db.permissions.delete(k));
  },
  async savePermissions(ctx, code, rows) {
    const db = data(ctx);
    rows.forEach(({ objectName, flags }) => db.permissions.set(`${code}|${objectName}`, { ...flags }));
  },

  // ---------- User manual ----------

  async manualInfo(ctx) { return manualInfo(manualOf(data(ctx))); },
  async manualRead(ctx) { return manualOf(data(ctx)).buffer; },
  async manualWrite(ctx, buffer, userName) {
    const db = data(ctx);
    db.manual = { buffer, FileName: 'Help.pdf', UploadedBy: userName, UploadedAt: iso(now()) };
    return manualInfo(db.manual);
  }
};
