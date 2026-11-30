// Read-only check of every page of the web: signs in to a factory, then calls the GET routes each menu reads and prints,
// per call, the HTTP status, the time, the rows, the columns and the error. Never writes (no POST / PUT / DELETE other
// than the sign-in), the password and the token are never printed.
//
//   npm run check:menus                 account from CHECK_FACTORY, CHECK_USERNAME, CHECK_PASSWORD (environment or .env)
//   npm run check:menus -- --sample     also the first row of each list
//   CHECK_BASE_URL=http://host:3002/api npm run check:menus
const { port } = require('../config/appConfig'); // loads .env into process.env

const BASE = (process.env.CHECK_BASE_URL || `http://localhost:${port}/api`).replace(/\/$/, '');
const SAMPLE = process.argv.includes('--sample');
const { CHECK_FACTORY: factory, CHECK_USERNAME: username, CHECK_PASSWORD: password = '' } = process.env;

const pad = (n) => String(n).padStart(2, '0');
const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const range = (days) => `from=${day(-days)}&to=${day(0)}`;
const enc = encodeURIComponent;

let token = '';
async function call(path) {
  const started = Date.now();
  try {
    const res = await fetch(BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(180000) });
    const body = await res.json().catch(() => ({ success: false, error: `Không phải JSON (${res.headers.get('content-type')})` }));
    return { status: res.status, ms: Date.now() - started, ok: res.ok && body.success, data: body.data, error: body.error };
  } catch (err) {
    return { status: 0, ms: Date.now() - started, ok: false, error: err.name === 'TimeoutError' ? 'Quá 180 giây' : err.message };
  }
}

// Rows and columns of what a route returns: a list, { columns, rows, total }, or an object of lists / values.
const keysOf = (row) => (row && typeof row === 'object' ? Object.keys(row) : []);
function describe(data) {
  if (Array.isArray(data)) return { text: `${data.length} dòng`, cols: keysOf(data[0]), first: data[0] };
  if (data && Array.isArray(data.rows)) {
    const total = data.total ?? data.rows.length;
    const cols = Array.isArray(data.columns) && data.columns.length ? data.columns.map((c) => c.field || c.name || c.key || c) : keysOf(data.rows[0]);
    return { text: `${total} dòng${data.truncated ? ' (cắt bớt)' : ''}${data.page ? `, trang ${data.page}` : ''}`, cols, first: data.rows[0] };
  }
  if (data && typeof data === 'object') {
    const parts = Object.entries(data).map(([k, v]) => (Array.isArray(v) ? `${k}: ${v.length}` : v && typeof v === 'object' ? `${k}: {…}` : `${k}: ${String(v).slice(0, 40)}`));
    return { text: parts.join(' · '), cols: [], first: null };
  }
  return { text: String(data), cols: [], first: null };
}

const short = (value, max = 220) => { const s = JSON.stringify(value); return s.length > max ? `${s.slice(0, max)}…` : s; };
const results = [];
async function check(menu, label, path) {
  const r = await call(path);
  const d = r.ok ? describe(r.data) : null;
  results.push({ menu, label, ...r });
  const mark = r.ok ? (/^0 dòng/.test(d.text) ? '○' : '✔') : '✘';
  console.log(`  ${mark} ${String(r.status).padEnd(3)} ${String(r.ms).padStart(6)} ms  ${label.padEnd(34)} ${r.ok ? d.text : r.error}`);
  if (r.ok && d.cols.length) console.log(`${' '.repeat(52)}cột: ${d.cols.slice(0, 14).join(', ')}${d.cols.length > 14 ? `, … (+${d.cols.length - 14})` : ''}`);
  if (r.ok && SAMPLE && d.first) console.log(`${' '.repeat(52)}dòng 1: ${short(d.first)}`);
  return r.ok ? r.data : null;
}
const rowsOf = (data) => (Array.isArray(data) ? data : Array.isArray(data?.rows) ? data.rows : []);

// Menus of SSM-APS (navigation/modules.js) and the GET routes their page reads.
const MENUS = [
  { key: 'dashboard', label: 'Tổng quan hệ thống', run: async (m) => { await check(m, 'Tổng quan (7 ngày)', `/dashboard?${range(6)}`); } },
  {
    key: 'dosing-tolerance', perm: 'bbiDosingTolerance', label: 'Dung sai định lượng',
    run: async (m) => {
      await check(m, 'Nhóm cân (DosingGroup)', '/dosing-tolerance/groups');
      for (const o of [1, 2, 3, 4, 5, 6]) await check(m, `Biểu đồ @Option ${o} (30 ngày)`, `/dosing-tolerance/dashboard/${o}?${range(30)}`);
      await check(m, 'Báo cáo @Option 1 (30 ngày)', `/dosing-tolerance/report/1?${range(30)}`);
      await check(m, 'Xuất Excel @Option 1 (7 ngày)', `/export2excel/1?${range(7)}`);
    }
  },
  {
    key: 'production-lots', perm: 'bbiPCSProductionLotReport', label: 'Lô sản xuất PCS',
    run: async (m) => {
      const lots = rowsOf(await check(m, 'Lô sản xuất (7 ngày)', `/production-lots?${range(7)}`));
      if (!lots.length) return;
      const batches = rowsOf(await check(m, `Mẻ của lô ${lots[0].LotNumber}`, `/production-lots/${enc(lots[0].LotNumber)}/batches`));
      if (batches.length) await check(m, `Kiểm tra lỗi mẻ ${batches[0].IdBatch}`, `/production-lots/${enc(lots[0].LotNumber)}/batches/${batches[0].IdBatch}/check`);
    }
  },
  {
    key: 'connections', perm: 'bbiConnectionEquiment', label: 'Kết nối thiết bị',
    run: async (m) => {
      const names = { 2: 'Kết nối', 3: 'Mạng', 4: 'Vận hành', 5: 'Cân định lượng' };
      for (const o of [2, 3, 4, 5]) await check(m, `${names[o]} @Option ${o} (30 ngày)`, `/export2excel/${o}?${range(30)}`);
    }
  },
  { key: 'erp-items', perm: 'bbiERPItems', label: 'Vật tư ERP', run: async (m) => { await check(m, 'Vật tư (trang 1)', '/erp/items?page=1&pageSize=20'); } },
  {
    key: 'erp-recipes', perm: 'bbiERPRecipe', label: 'Công thức ERP',
    run: async (m) => {
      const recipes = rowsOf(await check(m, 'Công thức', '/erp/recipes'));
      if (recipes.length) await check(m, `Chi tiết ${recipes[0].RecipeCode} v${recipes[0].Version}`, `/erp/recipes/${enc(recipes[0].RecipeCode)}/${recipes[0].Version}`);
    }
  },
  { key: 'erp-orders', perm: 'bbiERPProductionOrder', label: 'Lệnh sản xuất ERP', run: async (m) => { await check(m, 'Lệnh sản xuất (30 ngày)', `/erp/orders?${range(30)}`); } },
  {
    key: 'config-data', perm: 'bbiConfigData', label: 'Cấu hình dữ liệu',
    run: async (m) => {
      const kinds = { folders: 'Thư mục (SSMConfigFolder)', backups: 'Sao lưu (SSMConfigData)', checks: 'Kiểm tra (SSMCheckData)', optimizes: 'Tối ưu (SSMConfigOptimize)' };
      for (const [k, label] of Object.entries(kinds)) await check(m, label, `/config/${k}`);
      const servers = rowsOf(await check(m, 'Log server (SSMLogServer)', '/config/log-servers'));
      if (servers.length) await check(m, `Phân vùng log server ${servers[0].IdRow}`, `/config/log-servers/${servers[0].IdRow}/partitions`);
    }
  },
  { key: 'functions', perm: 'bbiListFunctions', label: 'Danh sách chức năng', run: async (m) => { await check(m, 'Chức năng (SSMListFunction)', '/functions'); } },
  { key: 'configure', perm: 'bbiConfigure', label: 'Cấu hình hệ thống', run: async (m) => { await check(m, 'CWConfigure', '/configure'); } },
  {
    key: 'employees', perm: 'bbiEmployee', label: 'Nhân viên',
    run: async (m) => { await check(m, 'Nhân viên (Employee)', '/employees'); await check(m, 'Form thêm nhân viên', '/employees/form'); }
  },
  {
    key: 'users', perm: 'bbiUserList', label: 'Người dùng',
    run: async (m) => {
      await check(m, 'Người dùng (SystemUsers)', '/users');
      const groups = rowsOf(await check(m, 'Nhóm quyền (SystemGroupUser)', '/user-groups'));
      if (groups.length) await check(m, `Quyền của nhóm ${groups[0].Code}`, `/user-groups/${enc(groups[0].Code)}/permissions`);
    }
  },
  { key: 'help', perm: 'bbiHelp', label: 'Hướng dẫn sử dụng', run: async (m) => { await check(m, 'Thông tin file Help.pdf', '/help/manual/info'); } }
];

async function main() {
  if (!factory || !username) {
    console.error('Thiếu tài khoản: đặt CHECK_FACTORY, CHECK_USERNAME, CHECK_PASSWORD trong SSM-API/.env hoặc biến môi trường.');
    process.exit(2);
  }
  console.log(`API ${BASE} · nhà máy ${factory} · người dùng ${username} · ${new Date().toLocaleString('vi-VN')}`);
  const health = await call('/health');
  if (!health.ok) { console.error(`API không chạy: ${health.error}`); process.exit(1); }
  console.log(`Chế độ dữ liệu: ${health.data.mode}`);

  const started = Date.now();
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ factory, username, password })
  }).catch((err) => ({ ok: false, status: 0, json: async () => ({ error: err.message }) }));
  const login = await res.json().catch(() => ({}));
  if (!res.ok || !login.success) { console.error(`Đăng nhập thất bại (${res.status}, ${Date.now() - started} ms): ${login.error}`); process.exit(1); }
  token = login.data.token;
  const u = login.data.user;
  console.log(`Đăng nhập OK (${Date.now() - started} ms): ${u.fullName} · nhóm ${u.groupName} (${u.groupUser}) · nguồn ${u.source} · ${login.data.factory.PlantName}`);

  const perms = (await call('/auth/permissions')).data;
  const visible = new Set(perms?.visible || []);
  for (const menu of MENUS) {
    const shown = !menu.perm || visible.has(menu.perm);
    console.log(`\n■ ${menu.label}${shown ? '' : '  (nhóm không thấy menu này: bỏ qua)'}`);
    if (shown) await menu.run(menu.label);
  }

  const failed = results.filter((r) => !r.ok);
  const empty = results.filter((r) => r.ok && /^0 dòng/.test(describe(r.data).text));
  console.log(`\nTổng: ${results.length} lời gọi · ${results.length - failed.length} OK (${empty.length} không có dòng) · ${failed.length} lỗi`);
  for (const r of failed) console.log(`  ✘ ${r.menu} › ${r.label}: ${r.error}`);
  process.exit(failed.length ? 1 : 0);
}

main();
