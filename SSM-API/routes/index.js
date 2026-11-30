const express = require('express');
const jwt = require('jsonwebtoken');
const repo = require('../repositories');
const { authenticate } = require('../middleware/auth');
const { jwtSecret, jwtExpiresIn } = require('../config/appConfig');
const { AppError, fromSqlError } = require('../lib/errors');
const { RIBBON, RIBBON_ITEMS, FLAGS } = require('../services/ribbon');
const { isAdmin, menuRights, requireRight, rightsOf } = require('../services/rights');
const { dashboard } = require('../services/dashboard');
const v = require('../services/validate');
const { version } = require('../package.json');

const router = express.Router();

// { success: true, data } or { success: false, error, field } (as SWS-API).
const handle = (fn) => async (req, res) => {
  try {
    res.json({ success: true, data: await fn(req, res) });
  } catch (raw) {
    const err = fromSqlError(raw);
    const status = err.status || 500;
    if (status >= 500 && status !== 501 && status !== 503) console.error(`[api] ${req.method} ${req.originalUrl}:`, raw);
    res.status(status).json({ success: false, error: status === 500 ? `Lỗi hệ thống: ${err.message}` : err.message, field: err.field });
  }
};

// 'YYYY-MM-DD' -> Date 00:00 (local). Ranges: from / to are the first and the last day (00:00), as the DateEdits of the
// desktop give them to the procedures.
const DAY = 86400000;
function parseDay(value, fallback) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : fallback;
}
const today = (offset = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset); return d; };
function rangeOf(query, defaultDays = 30, maxDays = 400) {
  const to = parseDay(query.to, today());
  const from = parseDay(query.from, new Date(to.getTime() - defaultDays * DAY));
  if (from > to) throw new AppError(400, '"Từ ngày" phải trước "Đến ngày"', 'from');
  if ((to - from) / DAY > maxDays) throw new AppError(400, `Khoảng ngày tối đa ${maxDays} ngày`);
  return { from, to };
}
const option = (value, allowed) => {
  const n = Number(value);
  if (!allowed.includes(n)) throw new AppError(400, `Option ${value} không hợp lệ`);
  return n;
};
const userName = (req) => req.user.userName;

// ---------- Public ----------

router.get('/health', handle(async () => ({ mode: repo.mode, version, time: new Date() })));

// SSMIConnectData: the factories SSM connects to.
router.get('/factories', handle(() => repo.listFactories()));

router.post('/auth/login', handle(async (req) => {
  const factory = v.text(req.body.factory, 50);
  const username = v.text(req.body.username, 50);
  const password = String(req.body.password ?? '');
  if (!factory) throw new AppError(400, 'Chọn nhà máy cần kết nối', 'factory');
  if (!username) throw new AppError(400, 'Nhập tên đăng nhập', 'username');
  const plant = (await repo.listFactories()).find((f) => f.PlantId === factory);
  if (!plant) throw new AppError(400, 'Nhà máy không tồn tại', 'factory');
  const user = await repo.login(plant.PlantId, username, password);
  if (!user) throw new AppError(401, 'Tên đăng nhập hoặc mật khẩu không đúng');
  const session = { ...user, plantId: plant.PlantId, plantName: plant.PlantName, plantGroups: plant.Groups };
  const token = jwt.sign(session, jwtSecret, { expiresIn: jwtExpiresIn });
  return { token, ...(await sessionInfo({ plantId: plant.PlantId, user: session })) };
}));

async function sessionInfo(ctx) {
  const u = ctx.user;
  const groupName = await repo.groupName(ctx, u.groupUser).catch(() => '');
  return {
    user: {
      userName: u.userName, fullName: u.fullName, employeeNo: u.employeeNo, groupUser: u.groupUser, groupName: groupName || u.groupUser,
      allowChangeLanguage: u.allowChangeLanguage !== false, defaultLanguage: u.defaultLanguage || 'VN', source: u.source
    },
    factory: { PlantId: u.plantId, PlantName: u.plantName, Groups: u.plantGroups },
    mode: repo.mode,
    version
  };
}

// ---------- Authenticated ----------

router.use(authenticate);

router.get('/auth/me', handle((req) => sessionInfo(req.ctx)));
router.get('/auth/permissions', handle((req) => menuRights(req)));
// StCompanyInformation of the factory of the session: header of the printed reports (SSMFactoryModel.GetInfo).
router.get('/company-info', handle((req) => repo.companyInfo(req.ctx)));
router.post('/auth/change-password', handle(async (req) => {
  const oldPassword = String(req.body.oldPassword ?? '');
  const newPassword = String(req.body.newPassword ?? '');
  if (!oldPassword.trim()) throw new AppError(400, 'Nhập mật khẩu hiện tại', 'oldPassword');
  if (!newPassword.trim()) throw new AppError(400, 'Nhập mật khẩu mới', 'newPassword');
  if (newPassword.trim() === oldPassword.trim()) throw new AppError(400, 'Mật khẩu mới phải khác mật khẩu hiện tại', 'newPassword');
  await repo.changePassword(req.ctx, oldPassword, newPassword);
  return { changed: true };
}));

// "Tổng quan hệ thống".
router.get('/dashboard', handle((req) => dashboard(req.ctx, rangeOf(req.query, 6))));

// ---------- Dung sai định lượng (bbiDosingTolerance) ----------

router.get('/dosing-tolerance/groups', handle(async (req) => {
  await requireRight(req, 'bbiDosingTolerance');
  return repo.dosingGroups(req.ctx);
}));
router.get('/dosing-tolerance/dashboard/:option', handle(async (req) => {
  await requireRight(req, 'bbiDosingTolerance');
  const opt = option(req.params.option, [1, 2, 3, 4, 5, 6]);
  return repo.dosingDashboard(req.ctx, opt, { ...rangeOf(req.query), para1: v.text(req.query.para1, 100), para2: v.text(req.query.para2, 100) });
}));
router.get('/dosing-tolerance/report/:option', handle(async (req) => {
  await requireRight(req, 'bbiDosingTolerance');
  const opt = option(req.params.option, [1, 2, 3, 4, 5, 6]);
  return repo.dosingReport(req.ctx, opt, { ...rangeOf(req.query), para1: v.text(req.query.para1, 100), para2: v.text(req.query.para2, 100) });
}));

// usp_SSM_Export2Excel: 1 = dosings ("Export Excel" of the dosing tolerance), 2..5 = tabs of "Kết nối thiết bị".
router.get('/export2excel/:option', handle(async (req) => {
  const opt = option(req.params.option, [1, 2, 3, 4, 5]);
  await requireRight(req, opt === 1 ? 'bbiDosingTolerance' : 'bbiConnectionEquiment');
  return repo.export2excel(req.ctx, opt, rangeOf(req.query, 30));
}));

// ---------- Lô sản xuất PCS (bbiPCSProductionLotReport) ----------

router.get('/production-lots', handle(async (req) => {
  await requireRight(req, 'bbiPCSProductionLotReport');
  const status = req.query.status === undefined || req.query.status === '' ? null : Number(req.query.status);
  return repo.lots(req.ctx, { ...rangeOf(req.query, 7), item: v.text(req.query.item, 50), lot: v.text(req.query.lot, 50), status });
}));
router.get('/production-lots/:lot/batches', handle(async (req) => {
  await requireRight(req, 'bbiPCSProductionLotReport');
  return repo.lotBatches(req.ctx, v.text(req.params.lot, 50));
}));
router.get('/production-lots/:lot/batches/:id/check', handle(async (req) => {
  await requireRight(req, 'bbiPCSProductionLotReport');
  const data = await repo.lotCheck(req.ctx, v.text(req.params.lot, 50), Number(req.params.id));
  // Each dosing against the 5% tolerance (both modes compute it here).
  const actual = data.actual.map((row) => {
    const target = Number(row.Target) || 0;
    const actualQty = Number(row.Actual) || 0;
    const dev = row.DeviationPct !== undefined && row.DeviationPct !== null ? Math.abs(Number(row.DeviationPct)) : target ? Math.abs(((actualQty - target) / target) * 100) : 0;
    const lack = target > 0 && actualQty === 0;
    const fault = lack || dev > 20 ? 2 : dev > 5 ? 1 : 0;
    return { ...row, Fault: fault, Result: lack ? 'Thiếu nguyên liệu' : fault === 2 ? 'Lỗi (> 20%)' : fault === 1 ? 'Vượt dung sai' : 'Đạt' };
  });
  return { ...data, actual };
}));

// ---------- ERP ----------

router.get('/erp/items', handle(async (req) => {
  await requireRight(req, 'bbiERPItems');
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 20));
  return repo.erpItems(req.ctx, { code: v.text(req.query.code, 50), name: v.text(req.query.name, 100), type: v.text(req.query.type, 10), page: Math.max(1, Number(req.query.page) || 1), pageSize });
}));
router.post('/erp/items/sync', handle(async (req) => {
  await requireRight(req, 'bbiERPItems', 'IsUpdate', 'đồng bộ vật tư');
  return repo.erpSync(req.ctx, 'items', userName(req));
}));
router.get('/erp/recipes', handle(async (req) => {
  await requireRight(req, 'bbiERPRecipe');
  return repo.erpRecipes(req.ctx, v.text(req.query.code, 50));
}));
router.get('/erp/recipes/:code/:version', handle(async (req) => {
  await requireRight(req, 'bbiERPRecipe');
  return repo.erpRecipe(req.ctx, v.text(req.params.code, 50), Number(req.params.version));
}));
router.post('/erp/recipes/sync', handle(async (req) => {
  await requireRight(req, 'bbiERPRecipe', 'IsUpdate', 'đồng bộ công thức');
  return repo.erpSync(req.ctx, 'recipes', userName(req));
}));
router.get('/erp/orders', handle(async (req) => {
  await requireRight(req, 'bbiERPProductionOrder');
  const rows = await repo.erpOrders(req.ctx, { ...rangeOf(req.query, 30), status: v.text(req.query.status, 5) });
  const q = v.text(req.query.q, 100).toLowerCase();
  return q ? rows.filter((o) => [o.DocNum, o.ItemCode, o.ItemName, o.LotNumber, o.RecipeCode].some((x) => String(x ?? '').toLowerCase().includes(q))) : rows;
}));
router.post('/erp/orders/sync', handle(async (req) => {
  await requireRight(req, 'bbiERPProductionOrder', 'IsUpdate', 'đồng bộ lệnh sản xuất');
  return repo.erpSync(req.ctx, 'orders', userName(req));
}));

// ---------- Cấu hình dữ liệu (bbiConfigData) ----------

router.get('/config/log-servers/:id/partitions', handle(async (req) => {
  await requireRight(req, 'bbiConfigData');
  return repo.partitions(req.ctx, Number(req.params.id));
}));
router.get('/config/:kind', handle(async (req) => {
  await requireRight(req, 'bbiConfigData');
  v.configKind(req.params.kind);
  return repo.configList(req.ctx, req.params.kind);
}));
async function saveConfig(req) {
  const { kind } = req.params;
  const id = req.params.id ? Number(req.params.id) : 0;
  await requireRight(req, 'bbiConfigData', id ? 'IsUpdate' : 'IsInsert', id ? 'sửa cấu hình' : 'thêm cấu hình');
  const def = v.configKind(kind);
  const values = v.configValues(kind, req.body || {});
  if (def.unique && await repo.configTaken(req.ctx, kind, def.unique, values[def.unique], id)) {
    throw new AppError(400, `${values[def.unique]} đã có trong danh sách (CheckCodeIsExist)`, def.unique);
  }
  return repo.configSave(req.ctx, kind, id, values, userName(req));
}
router.post('/config/:kind', handle(saveConfig));
router.put('/config/:kind/:id', handle(saveConfig));
router.delete('/config/:kind/:id', handle(async (req) => {
  await requireRight(req, 'bbiConfigData', 'IsDelete', 'xóa cấu hình');
  v.configKind(req.params.kind);
  await repo.configDelete(req.ctx, req.params.kind, Number(req.params.id));
  return { deleted: true };
}));

// ---------- Danh sách chức năng (bbiListFunctions; also read by "Cấu hình dữ liệu") ----------

router.get('/functions', handle(async (req) => {
  const rights = await rightsOf(req);
  if (!rights.bbiListFunctions?.IsVisible && !rights.bbiConfigData?.IsVisible) await requireRight(req, 'bbiListFunctions');
  return repo.functions(req.ctx);
}));
async function saveFunction(req) {
  const id = req.params.id ? Number(req.params.id) : 0;
  await requireRight(req, 'bbiListFunctions', id ? 'IsUpdate' : 'IsInsert', id ? 'sửa chức năng' : 'thêm chức năng');
  const values = v.functionValues(req.body || {});
  if (await repo.functionCodeTaken(req.ctx, values.Code, id)) throw new AppError(400, `Mã chức năng ${values.Code} đã tồn tại`, 'Code');
  return repo.functionSave(req.ctx, id, values, userName(req));
}
router.post('/functions', handle(saveFunction));
router.put('/functions/:id', handle(saveFunction));

// ---------- Cấu hình hệ thống (bbiConfigure: CWConfigure) ----------

router.get('/configure', handle(async (req) => {
  await requireRight(req, 'bbiConfigure');
  return repo.configure(req.ctx);
}));
router.put('/configure/:key', handle(async (req) => {
  await requireRight(req, 'bbiConfigure', 'IsUpdate', 'sửa cấu hình hệ thống');
  const key = v.text(req.params.key, 100);
  const value = v.text(req.body?.CValue, 1000);
  if (/_PORT$/.test(key) && !/^\d{1,5}$/.test(value)) throw new AppError(400, 'Cổng phải là số', 'CValue');
  return repo.configureUpdate(req.ctx, key, value, userName(req));
}));

// ---------- Nhân viên (bbiEmployee; the list is also read by "Người dùng") ----------

router.get('/employees', handle(async (req) => {
  const rights = await rightsOf(req);
  if (!rights.bbiEmployee?.IsVisible && !rights.bbiUserList?.IsVisible) await requireRight(req, 'bbiEmployee');
  return repo.employees(req.ctx);
}));
router.get('/employees/form', handle(async (req) => {
  await requireRight(req, 'bbiEmployee');
  const codes = await repo.employeeCodes(req.ctx);
  const max = Math.max(0, ...codes.map((c) => (/^E(\d+)$/i.exec(c) ? Number(/^E(\d+)$/i.exec(c)[1]) : 0)));
  return { nextCode: `E${String(max + 1).padStart(4, '0')}`, departments: await repo.departments(req.ctx) };
}));
router.post('/employees', handle(async (req) => {
  await requireRight(req, 'bbiEmployee', 'IsInsert', 'thêm nhân viên');
  const values = v.employeeValues(req.body || {}, true);
  if (await repo.employeeCodeTaken(req.ctx, values.Code)) throw new AppError(400, `Mã nhân viên ${values.Code} đã tồn tại`, 'Code');
  return repo.insertEmployee(req.ctx, values, userName(req));
}));
router.put('/employees/:id', handle(async (req) => {
  await requireRight(req, 'bbiEmployee', 'IsUpdate', 'sửa nhân viên');
  return repo.updateEmployee(req.ctx, Number(req.params.id), v.employeeValues(req.body || {}, false), userName(req));
}));

// ---------- Người dùng (bbiUserList: SystemUsers, SystemGroupUser, SystemPermission) ----------

router.get('/users', handle(async (req) => {
  await requireRight(req, 'bbiUserList');
  return repo.users(req.ctx);
}));
async function saveUser(req) {
  const id = req.params.id ? Number(req.params.id) : 0;
  await requireRight(req, 'bbiUserList', id ? 'IsUpdate' : 'IsInsert', id ? 'sửa người dùng' : 'thêm người dùng');
  const values = v.userValues(req.body || {}, !id);
  if (await repo.userNameTaken(req.ctx, values.UserName, id)) throw new AppError(400, `Tên đăng nhập ${values.UserName} đã tồn tại`, 'UserName');
  if (!await repo.groupExists(req.ctx, values.GroupUser)) throw new AppError(400, 'Chọn nhóm quyền', 'GroupUser');
  if (id) {
    const current = await repo.getUserRow(req.ctx, id);
    if (!current) throw new AppError(404, 'Không tìm thấy người dùng');
    if (current.UserName === userName(req) && (!values.IsUsed || values.GroupUser !== current.GroupUser)) {
      throw new AppError(400, 'Không thể tự khóa hoặc đổi nhóm của chính mình', 'GroupUser');
    }
    return repo.updateUser(req.ctx, id, values, userName(req));
  }
  return repo.insertUser(req.ctx, values, userName(req));
}
router.post('/users', handle(saveUser));
router.put('/users/:id', handle(saveUser));

router.get('/user-groups', handle(async (req) => {
  await requireRight(req, 'bbiUserList');
  return repo.groups(req.ctx);
}));
router.post('/user-groups', handle(async (req) => {
  await requireRight(req, 'bbiUserList', 'IsInsert', 'thêm nhóm quyền');
  const values = v.groupValues(req.body || {}, true);
  if (await repo.groupExists(req.ctx, values.Code)) throw new AppError(400, `Nhóm ${values.Code} đã tồn tại`, 'Code');
  // Copied from an ADMIN group: every button (the ADMIN groups have no rows, they have every right).
  const copyAll = values.CopyFrom && isAdmin({ groupUser: values.CopyFrom }) ? [...RIBBON_ITEMS.entries()] : null;
  return repo.insertGroup(req.ctx, values, userName(req), copyAll);
}));
router.put('/user-groups/:code', handle(async (req) => {
  await requireRight(req, 'bbiUserList', 'IsUpdate', 'sửa nhóm quyền');
  const code = v.text(req.params.code, 50);
  if (!await repo.groupExists(req.ctx, code)) throw new AppError(404, 'Không tìm thấy nhóm quyền');
  return repo.renameGroup(req.ctx, code, v.groupValues({ ...req.body, Code: code }, false).Name, userName(req));
}));
router.delete('/user-groups/:code', handle(async (req) => {
  await requireRight(req, 'bbiUserList', 'IsDelete', 'xóa nhóm quyền');
  const code = v.text(req.params.code, 50);
  if (code === req.user.groupUser) throw new AppError(400, 'Không thể xóa nhóm của bạn');
  if (await repo.groupUserCount(req.ctx, code)) throw new AppError(400, 'Nhóm còn người dùng: chuyển họ sang nhóm khác trước khi xóa');
  await repo.deleteGroup(req.ctx, code);
  return { deleted: true };
}));

// Tree of frmUserRole: pages > groups > buttons with the flags of the group.
router.get('/user-groups/:code/permissions', handle(async (req) => {
  await requireRight(req, 'bbiUserList');
  const code = v.text(req.params.code, 50);
  const all = isAdmin({ groupUser: code });
  const stored = new Map((all ? [] : await repo.groupPermissions(req.ctx, code)).map((r) => [String(r.ObjectName || '').trim(), r]));
  return RIBBON.map((page) => ({
    name: page.name, caption: page.caption,
    groups: page.groups.map((group) => ({
      name: group.name, caption: group.caption,
      items: group.items.map(([name, caption]) => ({ name, caption, ...Object.fromEntries(FLAGS.map((f) => [f, all || Number(stored.get(name)?.[f]) ? 1 : 0])), inherited: '' }))
    }))
  }));
}));
async function savePermissions(req, items) {
  await requireRight(req, 'bbiUserList', 'IsUpdate', 'phân quyền');
  const code = v.text(req.params.code, 50);
  if (!await repo.groupExists(req.ctx, code)) throw new AppError(404, 'Không tìm thấy nhóm quyền');
  if (isAdmin({ groupUser: code })) throw new AppError(400, 'Nhóm quản trị luôn có mọi quyền, không cần phân quyền');
  if (!Array.isArray(items) || !items.length) throw new AppError(400, 'Chưa chọn chức năng');
  const rows = items.map((item) => {
    const objectName = String(item?.name || '');
    const caption = RIBBON_ITEMS.get(objectName);
    if (!caption) throw new AppError(400, `Chức năng ${objectName} không có trong menu`);
    const flags = Object.fromEntries(FLAGS.map((f) => [f, item[f] ? 1 : 0]));
    // Removing "Người dùng" from one's own group would close this page for good: another administrator must do it.
    if (code === req.user.groupUser && objectName === 'bbiUserList' && !flags.IsVisible) throw new AppError(400, 'Không thể tự bỏ quyền "Người dùng" của nhóm mình');
    return { objectName, caption, flags };
  });
  await repo.savePermissions(req.ctx, code, rows, userName(req));
  return { saved: rows.length };
}
router.put('/user-groups/:code/permissions', handle((req) => savePermissions(req, req.body?.items)));
router.put('/user-groups/:code/permissions/:name', handle((req) => savePermissions(req, [{ ...req.body, name: req.params.name }])));

// ---------- Hướng dẫn sử dụng (bbiHelp: HELP_PATH_PDF\Help.pdf) ----------

router.get('/help/manual/info', handle(async (req) => {
  await requireRight(req, 'bbiHelp');
  return repo.manualInfo(req.ctx);
}));
router.get('/help/manual', async (req, res) => {
  try {
    await requireRight(req, 'bbiHelp');
    const buffer = await repo.manualRead(req.ctx);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="Help.pdf"');
    res.setHeader('Cache-Control', 'no-store');
    res.end(buffer);
  } catch (raw) {
    const err = fromSqlError(raw);
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});
// "Update Manual": the PDF as the body (Content-Type application/pdf).
router.post('/help/manual', express.raw({ type: 'application/pdf', limit: '50mb' }), handle(async (req) => {
  await requireRight(req, 'bbiHelp', 'IsUpdate', 'cập nhật tài liệu hướng dẫn');
  const body = req.body;
  if (!Buffer.isBuffer(body) || !body.length) throw new AppError(400, 'Chọn file PDF');
  if (body.subarray(0, 5).toString('latin1') !== '%PDF-') throw new AppError(400, 'Tài liệu hướng dẫn phải là file PDF');
  return repo.manualWrite(req.ctx, body, userName(req));
}));

router.use((req, res) => res.status(404).json({ success: false, error: `Không có chức năng ${req.method} ${req.path}` }));

module.exports = router;
