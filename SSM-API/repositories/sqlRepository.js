// Repository on the SQL Server databases of SSM (DATA_MODE=sql). ctx = { plantId, user } of the session: every query goes
// to the database of the factory of the user (db/index.js), as DataProvider of the desktop after SSMIConnectData.
// Sources of each query are named; "usp_SSMWeb_*" are the procedures the web needs where the desktop has no SQL yet
// (SSM-API/sql/*.sql describes their columns).
const fs = require('fs/promises');
const path = require('path');
const { central, plantDb } = require('../db');
const { md5Variants, encryptMD5 } = require('../lib/security');
const { AppError } = require('../lib/errors');
const { describe } = require('../services/columns');
const { loginSource, maxRows } = require('../config/appConfig');

const db = (ctx) => plantDb(ctx.plantId);
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const str = (v) => (v === null || v === undefined ? '' : String(v).trim());
const missing = (err) => err?.status === 501;
// A value of a chart: a number, or a text of FORMAT() (option 5: '0.#'): "1,234" (thousands) or "97,2" (decimal comma).
const toNumber = (v) => {
  if (typeof v === 'number') return v;
  const n = Number(String(v ?? '').trim().replace(/,(?=\d{3}(?!\d))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
// Groups of scales of DosingGroup, as the tabs of frmSSMDosingTolerance (Scale Macro / Scale LIQ / Scale Micro).
const SCALE_GROUP_NAMES = { 1: 'Cân Macro', 2: 'Cân LIQ', 3: 'Cân Micro' };

// The desktop passes the dates of its DateEdits (00:00 of the day chosen) to the procedures; "to" is the last day.
const spDates = ({ from, to }) => ({ Fromdate: from, ToDate: to });

// Tables of frmSSMConfigData (Model/SSM/Config/Model/*Model.vb).
const CONFIG_TABLES = {
  folders: 'SSMConfigFolder',
  backups: 'SSMConfigData',
  checks: 'SSMCheckData',
  optimizes: 'SSMConfigOptimize',
  'log-servers': 'SSMLogServer'
};
// Columns written by the form of each tab (PostData), the others are filled by the SSM service.
const CONFIG_WRITE = {
  folders: ['FunctionId', 'SourcePath', 'TargetPath', 'Description', 'Actived'],
  backups: ['FunctionId', 'DatabaseName', 'TargetPath', 'IsCompress', 'Actived'],
  checks: ['FunctionId', 'DatabaseName', 'Status'],
  optimizes: ['FunctionId', 'DatabaseName', 'Actived'],
  'log-servers': ['FunctionId', 'PCName', 'TargetPath', 'Status']
};
// Tables written by the SSM service with one row per run: the newest rows only.
const CONFIG_TOP = { checks: 5000, 'log-servers': 5000 };

// CWConfigure keys of frmCW_Configure and frmMain.InitConfigData: caption and group of the page "Cấu hình hệ thống".
const CONFIGURE_CAPTIONS = {
  EQUIP_PATH_ATTACH_FILE: 'Đường dẫn đính kèm file', EQUIP_PATH_PICTURE: 'Hình ảnh thiết bị', TICKET_PATH_PICTURE: 'Hình ảnh báo lỗi thiết bị',
  TICKET_PATH_PICTURE_FINISH_RE: 'Hình ảnh thiết bị sau khi sửa chữa', WO_PATH_PICTURE: 'Hình ảnh thiết bị WO', SIGNATURE_PATH_PICTURE: 'Hình ảnh chữ ký',
  ITEM_PATH_PICTURE: 'Hình ảnh vật tư', HELP_PATH_PDF: 'Đường dẫn file hướng dẫn', EMPLOYEE_PATH_PICTURE: 'Hình ảnh nhân viên',
  FTP_HOST: 'Máy chủ FTP (cập nhật phiên bản)', FTP_PORT: 'Cổng FTP', FTP_USER: 'Tài khoản FTP', FTP_HOST_MAIL: 'Máy chủ mail', WEB_PORT: 'Cổng web SSM',
  APROVERED_QUOTATION: 'Nhóm duyệt báo giá'
};
const configureGroup = (key) => (/PATH|PICTURE|ATTACH/.test(key) ? 'path' : /^(FTP|WEB|MAIL)|_MAIL/.test(key) ? 'ftp' : 'other');

// "Nhân viên" / "Người dùng" (as SWS-API: SystemUserModel.GetListUsers, never the password).
const EMPLOYEE_COLUMNS = 'IdRow, Code, LastName, FirstName, FullName, JobTitle, Department, HandPhone, Email, AddWho, AddDate, EditWho, EditDate';
const USER_SELECT = `
  SELECT u.IdRow, u.UserName, u.EmployeeNo, e.FullName, u.GroupUser, g.Name AS GroupName, u.IsUsed, u.IsActived,
         u.AllowChangeLanguage, u.DefaultLanguage, u.AddWho, u.AddDate, u.EditWho, u.EditDate
  FROM SystemUsers u
  OUTER APPLY (SELECT TOP 1 FullName FROM Employee WHERE Code = u.EmployeeNo) e
  LEFT JOIN SystemGroupUser g ON g.Code = u.GroupUser`;

// Fault of a dosing against the 5% tolerance (frmSSMDialogCheckFaultLOT): 0 OK, 1 out of tolerance, 2 > 20% or missing.
function withFault(row) {
  const target = Number(row.Target) || 0;
  const actual = Number(row.Actual) || 0;
  const dev = row.DeviationPct !== undefined && row.DeviationPct !== null ? Math.abs(Number(row.DeviationPct)) : target ? Math.abs(((actual - target) / target) * 100) : 0;
  const fault = actual === 0 && target > 0 ? 2 : dev > 20 ? 2 : dev > 5 ? 1 : 0;
  return {
    ...row,
    DeviationPct: row.DeviationPct ?? (target ? Math.round(((actual - target) / target) * 10000) / 100 : 0),
    Fault: fault,
    Result: actual === 0 && target > 0 ? 'Thiếu nguyên liệu' : fault === 2 ? 'Lỗi (> 20%)' : fault === 1 ? 'Vượt dung sai' : 'Đạt'
  };
}

const LOT_STATUS = { 0: 'Kế hoạch', 1: 'Đang sản xuất', 2: 'Hoàn tất', 3: 'Có lỗi', 9: 'Đã hủy' };

module.exports = {
  mode: 'sql',

  // ---------- Factories and sign-in ----------

  // SSMIConnectData: usp_SSMGetListFactoryConnect (Groups, PlantId, PlantName) on the central database.
  async listFactories() {
    const [rows] = await central.exec('usp_SSMGetListFactoryConnect');
    return (rows || []).map((r) => ({ PlantId: str(r.PlantId), PlantName: str(r.PlantName), Groups: str(r.Groups) }));
  },

  // frmLogin. The desktop checks a fixed account ([User] WHERE UserCode = 'FS' AND Password = 'i@s') whatever is typed;
  // the web checks what the user types: SystemUsers (password MD5, frmSystemUser_Add) and / or the user table of the PCS
  // ([User]: UserCode, Password, IdGroup = group of SystemPermission, IdUser = employee), as LOGIN_SOURCE says.
  async login(plantId, username, password) {
    const d = plantDb(plantId);
    if (loginSource !== 'pcs') {
      try {
        const [p1, p2, p3] = md5Variants(password);
        const rows = await d.query(
          'SELECT TOP 1 UserName, EmployeeNo, GroupUser, IsUsed, AllowChangeLanguage, DefaultLanguage FROM SystemUsers WHERE UserName = @username AND Pass IN (@p1, @p2, @p3)',
          { username, p1, p2, p3 }
        );
        if (rows.length) {
          const u = rows[0];
          if (!Number(u.IsUsed)) throw new AppError(403, 'Tài khoản đã ngưng sử dụng, liên hệ quản trị hệ thống');
          const [emp] = await d.query('SELECT TOP 1 FullName FROM Employee WHERE Code = @code', { code: str(u.EmployeeNo) }).catch(() => []);
          return {
            source: 'system', userName: str(u.UserName), employeeNo: str(u.EmployeeNo), groupUser: str(u.GroupUser),
            fullName: str(emp?.FullName) || str(u.UserName), allowChangeLanguage: Number(u.AllowChangeLanguage) !== 0,
            defaultLanguage: str(u.DefaultLanguage).toUpperCase() === 'EN' ? 'EN' : 'VN'
          };
        }
      } catch (err) {
        if (!missing(err) || loginSource === 'systemusers') throw err;
      }
    }
    if (loginSource !== 'systemusers') {
      const rows = await d.query('SELECT TOP 1 * FROM [User] WHERE UserCode = @username AND [Password] = @password', { username, password });
      if (rows.length) {
        const u = rows[0];
        return {
          source: 'pcs', userName: str(u.UserCode), employeeNo: str(u.IdUser), groupUser: str(u.IdGroup),
          fullName: str(u.FullName || u.UserName || u.Name) || str(u.UserCode), allowChangeLanguage: true, defaultLanguage: 'VN'
        };
      }
    }
    return null;
  },

  async groupName(ctx, code) {
    const rows = await db(ctx).query('SELECT TOP 1 Name FROM SystemGroupUser WHERE Code = @code', { code }).catch(() => []);
    return str(rows[0]?.Name);
  },

  // SSMFactoryModel.GetInfo: the company of the factory database (header of the printed reports, rptSSMToleranceReport).
  async companyInfo(ctx) {
    const [r] = await db(ctx).query('SELECT TOP 1 [Name], [Address], City AS Address2, PhoneNo, FaxNo, EMail, HomePage FROM StCompanyInformation');
    return Object.fromEntries(['Name', 'Address', 'Address2', 'PhoneNo', 'FaxNo', 'EMail', 'HomePage'].map((k) => [k, str(r?.[k])]));
  },

  // SystemUserModel.ChangePass (frmResetPassword: old password checked first).
  async changePassword(ctx, oldPassword, newPassword) {
    if (ctx.user.source === 'pcs') throw new AppError(400, 'Tài khoản PCS: đổi mật khẩu trên phần mềm PCS');
    const [p1, p2, p3] = md5Variants(oldPassword);
    const ok = await db(ctx).query('SELECT TOP 1 1 AS x FROM SystemUsers WHERE UserName = @u AND Pass IN (@p1, @p2, @p3)', { u: ctx.user.userName, p1, p2, p3 });
    if (!ok.length) throw new AppError(400, 'Mật khẩu hiện tại không đúng', 'oldPassword');
    await db(ctx).query('UPDATE SystemUsers SET Pass = @pass, EditWho = @u, EditDate = GETDATE() WHERE UserName = @u', { u: ctx.user.userName, pass: encryptMD5(newPassword) });
  },

  // SystemPermissionModel.GetListPermissionByGroupUser.
  async groupPermissions(ctx, group) {
    return db(ctx).query('SELECT ObjectName, IsVisible, IsReadonly, IsInsert, IsUpdate, IsDelete, IsPrint FROM SystemPermission WHERE GroupUser = @group', { group });
  },

  // ---------- Dosing tolerance (frmSSMDosingTolerance) ----------

  // SSMDosingToleranceModel.GetListScale. DosingGroup has one row per scale (Name = the scale, IdGroup = its group): the
  // groups are the tabs of "Scale & Silo" (Scale Macro / Scale LIQ / Scale Micro of the desktop, @Para2 = IdGroup).
  async dosingGroups(ctx) {
    const rows = await db(ctx).query('SELECT IdGroup, Name FROM dbo.DosingGroup WHERE Status = 0 ORDER BY IdGroup, Name');
    const groups = new Map();
    for (const r of rows) {
      const id = num(r.IdGroup);
      if (id === null) continue;
      if (!groups.has(id)) groups.set(id, { IdGroup: id, Name: SCALE_GROUP_NAMES[id] || `Nhóm cân ${id}`, Scales: [] });
      groups.get(id).Scales.push(str(r.Name));
    }
    return [...groups.values()];
  },

  // usp_SSMGetDosingToleranceDashboard @Fromdate, @ToDate, @Option, @Para1, @Para2: the rows of Dashboard.*Chart_2D_Fix.
  async dosingDashboard(ctx, option, { from, to, para1, para2 }) {
    const [rows] = await db(ctx).exec('usp_SSMGetDosingToleranceDashboard', { ...spDates({ from, to }), Option: option, Para1: para1 || null, Para2: para2 || null });
    return (rows || []).map((r) => ({
      ...r, SeriesNo: str(r.SeriesNo ?? '1'), SeriesName: str(r.SeriesName), PointNo: str(r.PointNo), PointName: str(r.PointName), Value: toNumber(r.Value)
    }));
  },

  // usp_SSMGetDosingToleranceReport (same @Option as the dashboard; rptSSMToleranceReport: @Para1 = scale, @Para2 = group).
  async dosingReport(ctx, option, { from, to, para1, para2 }) {
    const [rows] = await db(ctx).exec('usp_SSMGetDosingToleranceReport', { ...spDates({ from, to }), Option: option, Para1: para1 || null, Para2: para2 || null });
    const list = rows || [];
    return { columns: describe(list, 'tolerance'), rows: list.slice(0, maxRows), total: list.length, truncated: list.length > maxRows };
  },

  // usp_SSM_Export2Excel @Fromdate, @ToDate, @Option (1 dosings, 2 connections, 3 network, 4 operations, 5 dosing scale).
  async export2excel(ctx, option, { from, to }) {
    const [rows] = await db(ctx).exec('usp_SSM_Export2Excel', { ...spDates({ from, to }), Option: option });
    const list = rows || [];
    return { columns: describe(list, option), rows: list.slice(0, maxRows), total: list.length, truncated: list.length > maxRows };
  },

  // ---------- SSM configuration (frmSSMConfigData) ----------

  async configList(ctx, kind) {
    const table = CONFIG_TABLES[kind];
    const top = CONFIG_TOP[kind] ? `TOP (${CONFIG_TOP[kind]}) ` : '';
    return db(ctx).query(`SELECT ${top}* FROM dbo.${table} ORDER BY IdRow DESC`);
  },

  // CheckCodeIsExist(DatabaseName).
  async configTaken(ctx, kind, field, value, exceptId = 0) {
    const rows = await db(ctx).query(`SELECT TOP 1 IdRow FROM dbo.${CONFIG_TABLES[kind]} WHERE ${field} = @value AND IdRow <> @exceptId`, { value, exceptId });
    return rows.length > 0;
  },

  // PostData: IdRow > 0 = update, else insert with PlanId = the factory of the session.
  async configSave(ctx, kind, id, values, userName) {
    const table = CONFIG_TABLES[kind];
    const cols = CONFIG_WRITE[kind];
    const params = { ...values, id: id || 0, plantId: ctx.plantId, who: userName };
    if (id) {
      const rows = await db(ctx).query(
        `UPDATE dbo.${table} SET ${cols.map((c) => `[${c}] = @${c}`).join(', ')}, UserModified = @who, EditWho = @who, EditDate = GETDATE() WHERE IdRow = @id;
         SELECT * FROM dbo.${table} WHERE IdRow = @id`,
        params
      ).catch(async (err) => {
        // SSMConfigFolder / SSMConfigOptimize have no UserModified column.
        if (err.status !== 501) throw err;
        return db(ctx).query(`UPDATE dbo.${table} SET ${cols.map((c) => `[${c}] = @${c}`).join(', ')}, EditWho = @who, EditDate = GETDATE() WHERE IdRow = @id;
          SELECT * FROM dbo.${table} WHERE IdRow = @id`, params);
      });
      if (!rows.length) throw new AppError(404, 'Không tìm thấy dòng cấu hình');
      return rows[0];
    }
    const insert = (withUser) => db(ctx).query(
      `INSERT INTO dbo.${table}(PlanId, ${cols.map((c) => `[${c}]`).join(', ')}${withUser ? ', UserModified' : ''}, AddWho, AddDate, EditWho, EditDate)
       VALUES(@plantId, ${cols.map((c) => `@${c}`).join(', ')}${withUser ? ', @who' : ''}, @who, GETDATE(), @who, GETDATE());
       SELECT * FROM dbo.${table} WHERE IdRow = CAST(SCOPE_IDENTITY() AS INT)`,
      params
    );
    return (await insert(true).catch((err) => { if (err.status !== 501) throw err; return insert(false); }))[0];
  },

  async configDelete(ctx, kind, id) {
    const rows = await db(ctx).query(`DELETE dbo.${CONFIG_TABLES[kind]} WHERE IdRow = @id; SELECT @@ROWCOUNT AS n`, { id });
    if (!Number(rows[0]?.n)) throw new AppError(404, 'Không tìm thấy dòng cấu hình');
  },

  // SSMLogServerDetail of a row of SSMLogServer (Id = IdRow of the log).
  async partitions(ctx, id) {
    return db(ctx).query('SELECT * FROM dbo.SSMLogServerDetail WHERE Id = @id ORDER BY PartitionName', { id });
  },

  // Last log of each server, with its partitions (dashboard).
  async latestServers(ctx) {
    const logs = await db(ctx).query('SELECT l.* FROM dbo.SSMLogServer l WHERE l.IdRow IN (SELECT MAX(IdRow) FROM dbo.SSMLogServer GROUP BY PCName) ORDER BY l.PCName');
    if (!logs.length) return [];
    const ids = logs.map((l) => Number(l.IdRow)).filter(Number.isFinite);
    const parts = await db(ctx).query(`SELECT * FROM dbo.SSMLogServerDetail WHERE Id IN (${ids.join(',')}) ORDER BY PartitionName`).catch(() => []);
    return logs.map((l) => ({ ...l, partitions: parts.filter((p) => Number(p.Id) === Number(l.IdRow)) }));
  },

  // ---------- List functions (SSMListFunction) ----------

  async functions(ctx) {
    return db(ctx).query('SELECT * FROM dbo.SSMListFunction ORDER BY Code');
  },

  async functionCodeTaken(ctx, code, exceptId = 0) {
    return (await db(ctx).query('SELECT TOP 1 1 AS x FROM dbo.SSMListFunction WHERE Code = @code AND IdRow <> @exceptId', { code, exceptId })).length > 0;
  },

  async functionSave(ctx, id, v, userName) {
    const params = { ...v, id: id || 0, who: userName };
    const rows = id
      ? await db(ctx).query(
        `UPDATE dbo.SSMListFunction SET Code = @Code, Functions = @Functions, FrequencyStandard = @FrequencyStandard, FrequencyPremium = @FrequencyPremium,
           Description = @Description, Actived = @Actived, EditWho = @who, EditDate = GETDATE() WHERE IdRow = @id;
         SELECT * FROM dbo.SSMListFunction WHERE IdRow = @id`, params)
      : await db(ctx).query(
        `INSERT INTO dbo.SSMListFunction(Code, Functions, FrequencyStandard, FrequencyPremium, Description, Actived, AddWho, AddDate, EditWho, EditDate)
         VALUES(@Code, @Functions, @FrequencyStandard, @FrequencyPremium, @Description, @Actived, @who, GETDATE(), @who, GETDATE());
         SELECT * FROM dbo.SSMListFunction WHERE IdRow = CAST(SCOPE_IDENTITY() AS INT)`, params);
    if (!rows.length) throw new AppError(404, 'Không tìm thấy chức năng');
    return rows[0];
  },

  // ---------- System configuration (frmCW_Configure, CWConfigureModel: CWConfigure WHERE Status = 1) ----------

  async configure(ctx) {
    const rows = await db(ctx).query('SELECT IdRow, CKey, CValue, Description, Status FROM CWConfigure WHERE Status = 1 ORDER BY CKey');
    return rows.map((r) => {
      const key = str(r.CKey);
      return { ...r, CKey: key, CValue: str(r.CValue), Description: str(r.Description) || CONFIGURE_CAPTIONS[key] || key, Group: configureGroup(key) };
    });
  },

  async configureUpdate(ctx, key, value) {
    const rows = await db(ctx).query('UPDATE CWConfigure SET CValue = @value WHERE CKey = @key; SELECT IdRow, CKey, CValue, Description, Status FROM CWConfigure WHERE CKey = @key', { key, value });
    if (!rows.length) throw new AppError(404, 'Không tìm thấy khóa cấu hình');
    const r = rows[0];
    return { ...r, CKey: str(r.CKey), CValue: str(r.CValue), Description: str(r.Description) || CONFIGURE_CAPTIONS[str(r.CKey)] || str(r.CKey), Group: configureGroup(str(r.CKey)) };
  },

  // ---------- PCS production lots (frmSSMProductionsLOTReport: no SQL on the desktop yet) ----------

  async lots(ctx, { from, to, item, lot, status }) {
    const [rows] = await db(ctx).exec('usp_SSMWeb_ProductionLots', { FromDate: from, ToDate: to, ItemCode: item || null, LotNumber: lot || null, Status: status === null ? null : status });
    return (rows || []).map((r) => ({ ...r, Status: num(r.Status) ?? 2, StatusName: LOT_STATUS[num(r.Status) ?? 2] }));
  },

  async lotBatches(ctx, lotNumber) {
    const [rows] = await db(ctx).exec('usp_SSMWeb_ProductionBatches', { LotNumber: lotNumber });
    return (rows || []).map((r) => ({ ...r, Faults: num(r.Faults) || 0, StatusName: Number(r.Faults) ? 'Có lỗi' : 'Hoàn tất' }));
  },

  // frmSSMDialogCheckFaultLOT: 1 batch, 2 recipe lines, 3 dosings of the batch.
  async lotCheck(ctx, lotNumber, idBatch) {
    const [batch, formula, actual] = await db(ctx).exec('usp_SSMWeb_CheckFaultBatch', { LotNumber: lotNumber, IdBatch: idBatch });
    if (!batch?.length) throw new AppError(404, 'Không tìm thấy mẻ');
    return { batch: batch[0], formula: formula || [], actual: (actual || []).map(withFault) };
  },

  // ---------- ERP (frmSSMItem, frmSSMRecipe: no SQL on the desktop yet) ----------

  async erpItems(ctx, { code, name, type, page, pageSize }) {
    const [rows] = await db(ctx).exec('usp_SSMWeb_ERPItems', { Code: code || null, Name: name || null, ItemType: type || null });
    const all = rows || [];
    const p = Math.max(1, Math.min(page, Math.ceil(all.length / pageSize) || 1));
    return { rows: all.slice((p - 1) * pageSize, p * pageSize), total: all.length, page: p, pageSize };
  },

  // "Sync Item" / "Sync": the procedure copies the ERP into SSM and returns Count, SyncDate.
  async erpSync(ctx, kind, userName) {
    const [rows] = await db(ctx).exec('usp_SSMWeb_ERPSync', { Kind: kind, UserName: userName });
    return { count: num(rows?.[0]?.Count) || 0, syncDate: rows?.[0]?.SyncDate || new Date() };
  },

  async erpRecipes(ctx, code) {
    const [rows] = await db(ctx).exec('usp_SSMWeb_ERPRecipes', { Code: code || null });
    return rows || [];
  },

  async erpRecipe(ctx, code, version) {
    const [rm, packing] = await db(ctx).exec('usp_SSMWeb_ERPRecipeDetail', { RecipeCode: code, Version: version });
    return { rm: rm || [], packing: packing || [] };
  },

  async erpOrders(ctx, { from, to, status }) {
    const [rows] = await db(ctx).exec('usp_SSMWeb_ERPProductionOrders', { FromDate: from, ToDate: to, Status: status || null });
    return rows || [];
  },

  // ---------- Employees (as SWS-API: EmployeeModel) ----------

  async employees(ctx) {
    return db(ctx).query(`SELECT ${EMPLOYEE_COLUMNS} FROM Employee ORDER BY IdRow DESC`);
  },

  async employeeCodes(ctx) {
    return (await db(ctx).query('SELECT Code FROM Employee')).map((r) => str(r.Code));
  },

  async departments(ctx) {
    const rows = await db(ctx).query("SELECT DISTINCT LTRIM(RTRIM(Department)) AS Department FROM Employee WHERE ISNULL(LTRIM(RTRIM(Department)), '') <> '' ORDER BY 1");
    return rows.map((r) => r.Department);
  },

  async employeeCodeTaken(ctx, code) {
    return (await db(ctx).query('SELECT TOP 1 1 AS x FROM Employee WHERE Code = @code', { code })).length > 0;
  },

  // EmployeeModel.PostDataEmployee (Insert): columns the form does not show get the values of the desktop.
  async insertEmployee(ctx, v, userName) {
    const rows = await db(ctx).query(
      `INSERT INTO Employee(Code, No_2, LastName, FirstName, FullName, Sex, PostingGroup, BirthDate, PlaceOfBirth, Address, City, Status,
         JobTitle, Department, Religion, Race, IDCard, DateOfIssue, PlaceOfIssue, Phone, HandPhone, Email, Picture, AddWho, AddDate, EditWho, EditDate)
       VALUES(@Code, '', @LastName, @FirstName, @FullName, 'M', '', '2000-01-01', '', '', '', '0',
         @JobTitle, @Department, '', '', '', '2000-01-01', '', '', @HandPhone, @Email, '', @userName, GETDATE(), @userName, GETDATE());
       SELECT ${EMPLOYEE_COLUMNS} FROM Employee WHERE IdRow = CAST(SCOPE_IDENTITY() AS INT)`,
      { ...v, userName }
    );
    return rows[0];
  },

  async updateEmployee(ctx, id, v, userName) {
    const rows = await db(ctx).query(
      `UPDATE Employee SET LastName = @LastName, FirstName = @FirstName, FullName = @FullName, JobTitle = @JobTitle, Department = @Department,
         HandPhone = @HandPhone, Email = @Email, EditWho = @userName, EditDate = GETDATE() WHERE IdRow = @id;
       SELECT ${EMPLOYEE_COLUMNS} FROM Employee WHERE IdRow = @id`,
      { ...v, id, userName }
    );
    if (!rows.length) throw new AppError(404, 'Không tìm thấy nhân viên');
    return rows[0];
  },

  // ---------- Users, groups, rights (frmUserRole; SQL as SWS-API) ----------

  async users(ctx) {
    return db(ctx).query(`${USER_SELECT} ORDER BY u.IdRow DESC`);
  },

  async getUserRow(ctx, id) {
    return (await db(ctx).query(`${USER_SELECT} WHERE u.IdRow = @id`, { id }))[0] || null;
  },

  async userNameTaken(ctx, userName, exceptId = 0) {
    return (await db(ctx).query('SELECT TOP 1 1 AS x FROM SystemUsers WHERE UserName = @userName AND IdRow <> @exceptId', { userName, exceptId })).length > 0;
  },

  // frmSystemUser_Add: Pass = coreBase.Security.EncryptMD5, not online.
  async insertUser(ctx, v, userName) {
    const rows = await db(ctx).query(
      `INSERT INTO SystemUsers(UserName, Pass, EmployeeNo, GroupUser, BranchID, IsUsed, IsActived, AddWho, AddDate, EditWho, EditDate, AllowChangeLanguage, DefaultLanguage)
       VALUES(@UserName, @Pass, @EmployeeNo, @GroupUser, '', @IsUsed, 0, @who, GETDATE(), @who, GETDATE(), @AllowChangeLanguage, @DefaultLanguage);
       SELECT CAST(SCOPE_IDENTITY() AS INT) AS IdRow`,
      { ...v, Pass: encryptMD5(v.password), who: userName }
    );
    return this.getUserRow(ctx, rows[0].IdRow);
  },

  async updateUser(ctx, id, v, userName) {
    await db(ctx).query(
      `UPDATE SystemUsers SET UserName = @UserName, ${v.password !== null ? 'Pass = @Pass, ' : ''}EmployeeNo = @EmployeeNo, GroupUser = @GroupUser,
         IsUsed = @IsUsed, AllowChangeLanguage = @AllowChangeLanguage, DefaultLanguage = @DefaultLanguage, EditWho = @who, EditDate = GETDATE()
       WHERE IdRow = @id`,
      { ...v, Pass: v.password !== null ? encryptMD5(v.password) : '', id, who: userName }
    );
    const row = await this.getUserRow(ctx, id);
    if (!row) throw new AppError(404, 'Không tìm thấy người dùng');
    return row;
  },

  async groups(ctx) {
    return db(ctx).query('SELECT g.Code, g.Name, (SELECT COUNT(*) FROM SystemUsers u WHERE u.GroupUser = g.Code) AS Users FROM SystemGroupUser g ORDER BY g.Name');
  },

  async groupExists(ctx, code) {
    return (await db(ctx).query('SELECT TOP 1 1 AS x FROM SystemGroupUser WHERE Code = @code', { code })).length > 0;
  },

  // usp_SystemGroupUser_Insert: the group, then the rights of the group copied (when given).
  async insertGroup(ctx, { Code, Name, CopyFrom }, userName, copyAll) {
    await db(ctx).transaction(async (q) => {
      await q('INSERT INTO SystemGroupUser(Code, Name, AddWho, AddDate, EditWho, EditDate) VALUES(@Code, @Name, @who, GETDATE(), @who, GETDATE())', { Code, Name, who: userName });
      if (copyAll) {
        for (const [name, caption] of copyAll) {
          await q(`INSERT INTO SystemPermission(GroupUser, ObjectName, Caption, IsVisible, IsReadonly, IsInsert, IsUpdate, IsDelete, IsPrint, AddWho, AddDate, EditWho, EditDate)
                   VALUES(@Code, @name, @caption, 1, 0, 1, 1, 1, 1, @who, GETDATE(), @who, GETDATE())`, { Code, name, caption, who: userName });
        }
      } else if (CopyFrom) {
        await q(`INSERT INTO SystemPermission(GroupUser, ObjectName, Caption, IsVisible, IsReadonly, IsInsert, IsUpdate, IsDelete, IsPrint, AddWho, AddDate, EditWho, EditDate)
                 SELECT @Code, ObjectName, Caption, IsVisible, IsReadonly, IsInsert, IsUpdate, IsDelete, IsPrint, @who, GETDATE(), @who, GETDATE()
                 FROM SystemPermission WHERE GroupUser = @CopyFrom`, { Code, CopyFrom, who: userName });
      }
    });
    return (await this.groups(ctx)).find((g) => str(g.Code) === Code);
  },

  async renameGroup(ctx, code, name, userName) {
    await db(ctx).query('UPDATE SystemGroupUser SET Name = @name, EditWho = @who, EditDate = GETDATE() WHERE Code = @code', { code, name, who: userName });
    return (await this.groups(ctx)).find((g) => str(g.Code) === code);
  },

  async groupUserCount(ctx, code) {
    return Number((await db(ctx).query('SELECT COUNT(*) AS n FROM SystemUsers WHERE GroupUser = @code', { code }))[0]?.n || 0);
  },

  // usp_SystemGroupUser_Delete: the group and its rights.
  async deleteGroup(ctx, code) {
    await db(ctx).transaction(async (q) => {
      await q('DELETE FROM SystemPermission WHERE GroupUser = @code', { code });
      await q('DELETE FROM SystemGroupUser WHERE Code = @code', { code });
    });
  },

  // SystemPermissionModel.PostData for each button of one click, in one transaction.
  async savePermissions(ctx, code, rows, userName) {
    await db(ctx).transaction(async (q) => {
      for (const { objectName, caption, flags } of rows) {
        await q(
          `UPDATE SystemPermission SET IsVisible = @IsVisible, IsReadonly = @IsReadonly, IsInsert = @IsInsert, IsUpdate = @IsUpdate,
             IsDelete = @IsDelete, IsPrint = @IsPrint, EditWho = @who, EditDate = GETDATE()
           WHERE GroupUser = @code AND ObjectName = @objectName;
           IF @@ROWCOUNT = 0
             INSERT INTO SystemPermission(GroupUser, ObjectName, Caption, IsVisible, IsReadonly, IsInsert, IsUpdate, IsDelete, IsPrint, AddWho, AddDate, EditWho, EditDate)
             VALUES(@code, @objectName, @caption, @IsVisible, @IsReadonly, @IsInsert, @IsUpdate, @IsDelete, @IsPrint, @who, GETDATE(), @who, GETDATE());`,
          { code, objectName, caption, ...flags, who: userName }
        );
      }
    });
  },

  // ---------- User manual (FrmHelper: HELP_PATH_PDF\Help.pdf) ----------

  async manualFile(ctx) {
    const rows = await db(ctx).query("SELECT TOP 1 CValue FROM CWConfigure WHERE CKey = 'HELP_PATH_PDF' AND ISNULL(CValue, '') <> ''");
    const folder = str(rows[0]?.CValue);
    if (!folder) throw new AppError(404, 'Chưa cấu hình HELP_PATH_PDF (Cấu hình hệ thống)');
    return path.join(folder, 'Help.pdf');
  },

  async manualInfo(ctx) {
    const file = await this.manualFile(ctx);
    try {
      const stat = await fs.stat(file);
      return { available: true, FileName: 'Help.pdf', Size: stat.size, UploadedAt: stat.mtime, UploadedBy: '' };
    } catch {
      return { available: false, FileName: 'Help.pdf' };
    }
  },

  async manualRead(ctx) {
    const file = await this.manualFile(ctx);
    try {
      return await fs.readFile(file);
    } catch {
      throw new AppError(404, 'Chưa có file Help.pdf trong thư mục HELP_PATH_PDF');
    }
  },

  // "Update Manual": the new Help.pdf; the old one is kept as Help_yyyyMMddHHmmss.pdf.
  async manualWrite(ctx, buffer) {
    const file = await this.manualFile(ctx);
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    await fs.rename(file, file.replace(/Help\.pdf$/i, `Help_${stamp}.pdf`)).catch(() => {});
    try {
      await fs.writeFile(file, buffer);
    } catch (err) {
      throw new AppError(500, `Không ghi được Help.pdf vào HELP_PATH_PDF: ${err.code || err.message}`);
    }
    return this.manualInfo(ctx);
  }
};
