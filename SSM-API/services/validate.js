// Checks of the forms, the same in both data modes (the pages check first, the API again).
const { AppError } = require('../lib/errors');

const text = (v, max = 250) => String(v ?? '').trim().slice(0, max);
const flag = (v) => (v === true || Number(v) === 1 || v === '1' ? 1 : 0);

function required(body, fields) {
  for (const [field, label] of fields) {
    if (!text(body[field])) throw new AppError(400, `${label} không được để trống`, field);
  }
}

// frmSSMConfigData: the fields of each tab (Model/SSM/Config/Info/*Info.vb) the form edits.
const CONFIG_KINDS = {
  folders: { required: [['SourcePath', 'Đường dẫn nguồn'], ['TargetPath', 'Đường dẫn đích']], unique: null, func: 'COPY_FOLDER', flags: ['Actived'], texts: ['FunctionId', 'SourcePath', 'TargetPath', 'Description'] },
  backups: { required: [['DatabaseName', 'Tên CSDL'], ['TargetPath', 'Đường dẫn đích']], unique: 'DatabaseName', func: 'BACKUP_DATA', flags: ['IsCompress', 'Actived'], texts: ['FunctionId', 'DatabaseName', 'TargetPath'] },
  checks: { required: [['DatabaseName', 'Tên CSDL']], unique: null, func: 'CHECK_DATA', flags: ['Status'], texts: ['FunctionId', 'DatabaseName'] },
  optimizes: { required: [['DatabaseName', 'Tên CSDL']], unique: 'DatabaseName', func: 'OPTIMIZE_DATA', flags: ['Actived'], texts: ['FunctionId', 'DatabaseName'] },
  'log-servers': { required: [['PCName', 'Tên máy'], ['TargetPath', 'Đường dẫn log']], unique: null, func: 'LOG_SERVER', flags: ['Status'], texts: ['FunctionId', 'PCName', 'TargetPath'] }
};

function configKind(kind) {
  const def = CONFIG_KINDS[kind];
  if (!def) throw new AppError(404, 'Bảng cấu hình không tồn tại');
  return def;
}

function configValues(kind, body) {
  const def = configKind(kind);
  required(body, def.required);
  const values = {};
  def.texts.forEach((f) => { values[f] = text(body[f], f === 'Description' ? 500 : 250); });
  def.flags.forEach((f) => { values[f] = flag(body[f]); });
  if (!values.FunctionId) values.FunctionId = def.func;
  return values;
}

// FrmSSMFunctionAddUpdate.
function functionValues(body) {
  required(body, [['Code', 'Mã chức năng'], ['Functions', 'Tên chức năng']]);
  const values = { Code: text(body.Code, 50).toUpperCase(), Functions: text(body.Functions), Description: text(body.Description, 500), Actived: flag(body.Actived) };
  for (const f of ['FrequencyStandard', 'FrequencyPremium']) {
    const v = text(body[f]);
    if (!/^\d+$/.test(v)) throw new AppError(400, 'Tần suất phải là số nguyên ≥ 0', f);
    values[f] = Number(v);
  }
  return values;
}

// frmEmployee_AddEdit.CheckDataIsValid (as SWS-API).
function employeeValues(body, isNew) {
  if (isNew) required(body, [['Code', 'Mã nhân viên']]);
  required(body, [['LastName', 'Họ'], ['FirstName', 'Tên'], ['Department', 'Bộ phận']]);
  const email = text(body.Email);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(400, 'Email không hợp lệ', 'Email');
  const values = {
    Code: text(body.Code, 20).toUpperCase(), LastName: text(body.LastName, 100), FirstName: text(body.FirstName, 100),
    JobTitle: text(body.JobTitle), Department: text(body.Department), HandPhone: text(body.HandPhone, 50), Email: email
  };
  values.FullName = `${values.LastName} ${values.FirstName}`.trim();
  return values;
}

// frmSystemUser_Add / _Edit.CheckDataIsValid.
function userValues(body, isNew) {
  const UserName = text(body.UserName, 50);
  if (!UserName) throw new AppError(400, 'Nhập tên đăng nhập', 'UserName');
  if (/\s/.test(UserName)) throw new AppError(400, 'Tên đăng nhập không được có khoảng trắng', 'UserName');
  const changePassword = isNew || Boolean(body.ChangePassword);
  if (changePassword && !String(body.Password ?? '').trim()) throw new AppError(400, 'Nhập mật khẩu', 'Password');
  if (!text(body.GroupUser)) throw new AppError(400, 'Chọn nhóm quyền', 'GroupUser');
  return {
    UserName, EmployeeNo: text(body.EmployeeNo, 20), GroupUser: text(body.GroupUser, 50), IsUsed: flag(body.IsUsed),
    AllowChangeLanguage: flag(body.AllowChangeLanguage), DefaultLanguage: body.DefaultLanguage === 'EN' ? 'EN' : 'VN',
    password: changePassword ? String(body.Password) : null
  };
}

function groupValues(body, isNew) {
  const Code = text(body.Code, 50).toUpperCase();
  if (isNew && !Code) throw new AppError(400, 'Nhập mã nhóm', 'Code');
  if (isNew && !/^[A-Za-z0-9._-]+$/.test(Code)) throw new AppError(400, 'Mã nhóm chỉ gồm chữ, số, dấu . _ -', 'Code');
  if (!text(body.Name)) throw new AppError(400, 'Nhập tên nhóm', 'Name');
  return { Code, Name: text(body.Name), CopyFrom: text(body.CopyFrom, 50) };
}

module.exports = { text, flag, required, CONFIG_KINDS, configKind, configValues, functionValues, employeeValues, userValues, groupValues };
