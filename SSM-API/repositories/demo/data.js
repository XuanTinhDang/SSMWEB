const { RIBBON_ITEMS, FLAGS } = require('../../services/ribbon');

// Sample data of the demo mode (DATA_MODE=demo), built once per factory from a fixed seed (same numbers at each reload). Shapes and
// column names follow the tables and stored procedures of the desktop application (SSM_170725_08h46), so the pages
// are written against what SSM-API will return.

// ---------- Random numbers (seeded) ----------

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function rng(seed) {
  let a = hash(String(seed));
  const next = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (min, max) => min + Math.floor(next() * (max - min + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.gauss = () => { const u = 1 - next(); const v = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  next.chance = (p) => next() < p;
  return next;
}

const DAY = 86400000;
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const round = (v, digits = 2) => Math.round(v * 10 ** digits) / 10 ** digits;
const iso = (ms) => new Date(ms).toISOString();
const two = (n) => String(n).padStart(2, '0');

// ---------- Catalogs shared by the factories ----------

// usp_SSMGetListFactoryConnect: PlantId, PlantName, Groups. Only DHPRM has the network / operation / scale logs
// (frmSSMConnectionEquimentReport enables those tabs for PLANT_ID = "DHPRM").
const FACTORIES = [
  { PlantId: 'DHPRM', PlantName: 'Nhà máy Premix DHPRM', Groups: 'PREMIX' },
  { PlantId: 'FM01', PlantName: 'Nhà máy thức ăn chăn nuôi số 1', Groups: 'FEED' },
  { PlantId: 'FM02', PlantName: 'Nhà máy thức ăn chăn nuôi số 2', Groups: 'FEED' },
  { PlantId: 'AQ01', PlantName: 'Nhà máy thức ăn thủy sản', Groups: 'AQUA' }
];

// DosingGroup (Status = 0): the scale tabs of "Scale & Silo" (xtpMacro, xtpLiQuid, xtpMicro; AccessibleName = IdGroup).
const DOSING_GROUPS = [
  { IdGroup: 1, Name: 'Cân Macro', scales: [['M1', 'Cân Macro 1'], ['M2', 'Cân Macro 2']] },
  { IdGroup: 2, Name: 'Cân LIQ', scales: [['L1', 'Cân LIQ 1']] },
  { IdGroup: 3, Name: 'Cân Micro', scales: [['MC1', 'Cân Micro 1'], ['MC2', 'Cân Micro 2']] }
];

// Raw materials: code, name, dosing group, silo / tank, scale.
const MATERIALS = [
  ['RM1001', 'Bắp hạt', 1, 'B101', 'M1'], ['RM1002', 'Khô đậu nành', 1, 'B102', 'M1'], ['RM1003', 'Cám mì', 1, 'B103', 'M1'],
  ['RM1004', 'Cám gạo', 1, 'B104', 'M1'], ['RM1005', 'Bột cá', 1, 'B105', 'M2'], ['RM1006', 'DDGS', 1, 'B106', 'M2'],
  ['RM1007', 'Lúa mì', 1, 'B107', 'M1'], ['RM1008', 'Bột thịt xương', 1, 'B108', 'M2'], ['RM1009', 'Khô dầu cải', 1, 'B109', 'M2'],
  ['RM1010', 'Tấm gạo', 1, 'B110', 'M1'], ['RM1011', 'Bột đá vôi', 1, 'B111', 'M2'], ['RM1012', 'Bột mì', 1, 'B112', 'M2'],
  ['RM2001', 'Dầu nành', 2, 'T201', 'L1'], ['RM2002', 'Rỉ mật', 2, 'T202', 'L1'], ['RM2003', 'Dầu cá', 2, 'T203', 'L1'],
  ['RM2004', 'Choline lỏng 70%', 2, 'T204', 'L1'],
  ['RM3001', 'Premix khoáng', 3, 'B301', 'MC1'], ['RM3002', 'Premix vitamin', 3, 'B302', 'MC1'], ['RM3003', 'Muối', 3, 'B303', 'MC2'],
  ['RM3004', 'L-Lysine HCl', 3, 'B304', 'MC1'], ['RM3005', 'DL-Methionine', 3, 'B305', 'MC1'], ['RM3006', 'L-Threonine', 3, 'B306', 'MC1'],
  ['RM3007', 'DCP 18%', 3, 'B307', 'MC2'], ['RM3008', 'Chất hấp phụ độc tố', 3, 'B308', 'MC2'], ['RM3009', 'Enzyme phytase', 3, 'B309', 'MC1'],
  ['RM3010', 'Men vi sinh', 3, 'B310', 'MC2'], ['RM3011', 'Chất chống mốc', 3, 'B311', 'MC2'], ['RM3012', 'Sắc tố vàng', 3, 'B312', 'MC1']
].map(([Code, Name, group, silo, scale]) => ({ Code, Name, group, silo, scale }));

const PACKING = [
  { Code: 'PK0001', Name: 'Bao PP in sẵn 25 kg', UOM: 'Cái' }, { Code: 'PK0002', Name: 'Bao PP in sẵn 40 kg', UOM: 'Cái' },
  { Code: 'PK0003', Name: 'Chỉ may bao', UOM: 'Cuộn' }, { Code: 'PK0004', Name: 'Tem nhãn sản phẩm', UOM: 'Cái' },
  { Code: 'PK0005', Name: 'Bao jumbo 1 tấn', UOM: 'Cái' }
];

// Finished goods and their recipe: [code, name, bag, macro share], ingredients picked per version.
const PRODUCTS = [
  ['FG5101', 'Heo con tập ăn 551', 'PK0001', ['RM1001', 'RM1002', 'RM1005', 'RM1010', 'RM1012', 'RM1011'], ['RM2001'], ['RM3001', 'RM3002', 'RM3003', 'RM3004', 'RM3005', 'RM3009', 'RM3010']],
  ['FG5202', 'Heo thịt 20-50 kg', 'PK0002', ['RM1001', 'RM1002', 'RM1003', 'RM1004', 'RM1006', 'RM1011'], ['RM2001', 'RM2002'], ['RM3001', 'RM3002', 'RM3003', 'RM3004', 'RM3007', 'RM3008']],
  ['FG5303', 'Heo thịt 50-100 kg', 'PK0002', ['RM1001', 'RM1002', 'RM1003', 'RM1004', 'RM1006', 'RM1009'], ['RM2002'], ['RM3001', 'RM3002', 'RM3003', 'RM3004', 'RM3007', 'RM3011']],
  ['FG6101', 'Gà thịt khởi động', 'PK0001', ['RM1001', 'RM1002', 'RM1005', 'RM1007', 'RM1011'], ['RM2001'], ['RM3001', 'RM3002', 'RM3003', 'RM3005', 'RM3006', 'RM3009', 'RM3012']],
  ['FG6202', 'Gà đẻ trứng', 'PK0002', ['RM1001', 'RM1002', 'RM1004', 'RM1008', 'RM1011'], ['RM2001', 'RM2004'], ['RM3001', 'RM3002', 'RM3003', 'RM3005', 'RM3007', 'RM3012']],
  ['FG7101', 'Vịt thịt', 'PK0002', ['RM1001', 'RM1003', 'RM1006', 'RM1010', 'RM1011'], ['RM2002'], ['RM3001', 'RM3002', 'RM3003', 'RM3004', 'RM3008', 'RM3011']],
  ['FG8101', 'Cá tra 28 đạm', 'PK0005', ['RM1002', 'RM1003', 'RM1005', 'RM1009', 'RM1012'], ['RM2003'], ['RM3001', 'RM3002', 'RM3004', 'RM3005', 'RM3009', 'RM3011']]
].map(([Code, Name, bag, macro, liquid, micro]) => ({ Code, Name, bag, macro, liquid, micro }));

const MATERIAL_BY_CODE = new Map(MATERIALS.map((m) => [m.Code, m]));
const SCALE_NAME = new Map(DOSING_GROUPS.flatMap((g) => g.scales));

// Tolerance bands of the reports (cmbRange of frmSSMDosingTolerance: "Tolerance(0% - 5%)" ...).
const BANDS = [
  { no: 1, name: 'Dung sai 0% - 5%', range: 'Tolerance(0% - 5%)', max: 5 },
  { no: 2, name: 'Dung sai 5% - 10%', range: 'Tolerance(5% - 10%)', max: 10 },
  { no: 3, name: 'Dung sai 10% - 15%', range: 'Tolerance(10% - 15%)', max: 15 },
  { no: 4, name: 'Dung sai 15% - 20%', range: 'Tolerance(15% - 20%)', max: 20 },
  { no: 5, name: 'Dung sai > 20%', range: 'Tolerance(>20%)', max: Infinity }
];
const bandOf = (devPct) => BANDS.find((b) => Math.abs(devPct) <= b.max) || BANDS[4];

// Dosing weight classes of "Dosing tolerance by range dosing" (usp_SSMGetDosingToleranceDashboard @Option = 4).
const WEIGHT_CLASSES = [
  { no: 1, name: '0-5Kg', max: 5 }, { no: 2, name: '5-10Kg', max: 10 }, { no: 3, name: '10-15Kg', max: 15 },
  { no: 4, name: '15-20Kg', max: 20 }, { no: 5, name: '20-30Kg', max: 30 }, { no: 6, name: '>30Kg', max: Infinity }
];
const weightClassOf = (kg) => WEIGHT_CLASSES.find((w) => kg < w.max) || WEIGHT_CLASSES[5];

// SSMListFunction: the service functions and how often each package runs them.
const FUNCTIONS = [
  ['BACKUP_DATA', 'Sao lưu cơ sở dữ liệu', 4, 30, 'Sao lưu các CSDL của nhà máy theo cấu hình "Config backup data"'],
  ['CHECK_DATA', 'Kiểm tra dung lượng dữ liệu', 1, 4, 'Theo dõi dung lượng file data / log của CSDL theo tháng'],
  ['OPTIMIZE_DATA', 'Tối ưu cơ sở dữ liệu', 1, 4, 'Rebuild index, cập nhật thống kê, thu gọn file log'],
  ['LOG_SERVER', 'Ghi nhận tài nguyên máy chủ', 4, 30, 'CPU, RAM, dung lượng ổ đĩa của các máy chủ'],
  ['COPY_FOLDER', 'Sao chép thư mục', 4, 30, 'Sao chép báo cáo, công thức, cấu hình PLC sang máy lưu trữ'],
  ['DOSING_TOLERANCE', 'Phân tích dung sai định lượng', 1, 4, 'Báo cáo dung sai định lượng gửi khách hàng'],
  ['CONNECTION', 'Theo dõi kết nối thiết bị', 4, 30, 'Thống kê mất kết nối PLC, đầu cân, HMI, mạng']
];

const EQUIPMENT = [
  ['PLC S7-1500 Định lượng', '192.168.10.11', 'Tủ điện định lượng', 0.05],
  ['PLC S7-1200 Ép viên 1', '192.168.10.21', 'Khu ép viên', 0.12],
  ['PLC S7-1200 Ép viên 2', '192.168.10.22', 'Khu ép viên', 0.08],
  ['Đầu cân Macro 1', '192.168.10.31', 'Sàn cân tầng 3', 0.1],
  ['Đầu cân Macro 2', '192.168.10.32', 'Sàn cân tầng 3', 0.07],
  ['Đầu cân LIQ 1', '192.168.10.33', 'Khu bồn dầu', 0.15],
  ['Đầu cân Micro 1', '192.168.10.34', 'Phòng cân vi lượng', 0.09],
  ['Đầu cân Micro 2', '192.168.10.35', 'Phòng cân vi lượng', 0.06],
  ['HMI phòng điều khiển', '192.168.10.51', 'Phòng điều khiển', 0.03],
  ['Máy chủ PCS', '192.168.10.5', 'Phòng máy chủ', 0.02],
  ['Switch tầng 3', '192.168.10.253', 'Tủ mạng tầng 3', 0.35],
  ['Máy in tem', '192.168.10.61', 'Khu đóng bao', 0.4],
  ['Cân đóng bao 1', '192.168.10.71', 'Khu đóng bao', 0.2]
].map(([EquipName, IpAddress, Location, rate]) => ({ EquipName, IpAddress, Location, rate }));

const OPERATIONS = [
  ['OP_START_BATCH', 'Bắt đầu mẻ', 'Định lượng'], ['OP_STOP_BATCH', 'Dừng mẻ', 'Định lượng'],
  ['OP_CHANGE_RECIPE', 'Đổi công thức', 'Định lượng'], ['OP_MANUAL_DOSING', 'Định lượng tay', 'Định lượng'],
  ['OP_ACK_ALARM', 'Xác nhận cảnh báo', 'Cảnh báo'], ['OP_CHANGE_SETPOINT', 'Đổi thông số', 'Ép viên'],
  ['OP_START_PELLET', 'Chạy máy ép', 'Ép viên'], ['OP_PRINT_LABEL', 'In tem bao', 'Đóng bao'], ['OP_LOGIN', 'Đăng nhập HMI', 'Hệ thống']
];

const OPERATORS = ['vh.tuan', 'vh.long', 'vh.minh', 'vh.hai'];

// ---------- System: employees, users, groups ----------

const EMPLOYEES = [
  ['E0001', 'Nguyễn Văn', 'An', 'Trưởng phòng kỹ thuật', 'Kỹ thuật', '0903 111 222', 'an.nguyen@tfs-ias.vn'],
  ['E0002', 'Trần Thị', 'Bình', 'Kỹ sư dịch vụ', 'Dịch vụ', '0903 222 333', 'binh.tran@tfs-ias.vn'],
  ['E0003', 'Lê Hoàng', 'Cường', 'Kỹ sư tự động hóa', 'Dịch vụ', '0903 333 444', 'cuong.le@tfs-ias.vn'],
  ['E0004', 'Phạm Minh', 'Dũng', 'Kỹ sư phần mềm', 'Phần mềm', '0903 444 555', 'dung.pham@tfs-ias.vn'],
  ['E0005', 'Võ Thị', 'Hạnh', 'Quản đốc sản xuất', 'Sản xuất', '0903 555 666', ''],
  ['E0006', 'Đặng Quốc', 'Khánh', 'Vận hành định lượng', 'Sản xuất', '0903 666 777', ''],
  ['E0007', 'Bùi Thanh', 'Long', 'Vận hành ép viên', 'Sản xuất', '', ''],
  ['E0008', 'Huỳnh Ngọc', 'Mai', 'Nhân viên QA', 'Chất lượng', '0903 888 999', 'mai.huynh@tfs-ias.vn'],
  ['E0009', 'Ngô Đức', 'Nam', 'Kỹ sư dịch vụ', 'Dịch vụ', '0903 999 000', 'nam.ngo@tfs-ias.vn'],
  ['E0010', 'Đỗ Thị', 'Oanh', 'Kế toán kho', 'Kho', '', '']
];

const GROUPS = [
  { Code: 'GROUPADMIN', Name: 'Quản trị hệ thống' },
  { Code: 'GROUPSERVICE', Name: 'Kỹ sư dịch vụ' },
  { Code: 'GROUPPRODUCTION', Name: 'Sản xuất' },
  { Code: 'GROUPVIEW', Name: 'Chỉ xem báo cáo' }
];

const GROUP_RIGHTS = {
  GROUPSERVICE: { all: [1, 0, 1, 1, 1, 1], hidden: ['bbiUserList'] },
  GROUPPRODUCTION: { all: [1, 1, 0, 0, 0, 1], only: ['bbiDosingTolerance', 'bbiPCSProductionLotReport', 'bbiConnectionEquiment', 'bbiERPItems', 'bbiERPRecipe', 'bbiERPProductionOrder', 'bbiHelp', 'bbiLanguageVN'] },
  GROUPVIEW: { all: [1, 1, 0, 0, 0, 1], only: ['bbiDosingTolerance', 'bbiPCSProductionLotReport', 'bbiConnectionEquiment', 'bbiHelp', 'bbiLanguageVN', 'bbiLanguageEN'] }
};

// ---------- One factory ----------

function buildFactory(plant) {
  const r = rng(`ssm-${plant.PlantId}`);
  const now = Date.now();
  const today = startOfDay(now).getTime();
  const factor = { DHPRM: 0.8, FM01: 1, FM02: 1.25, AQ01: 1.1 }[plant.PlantId] || 1;

  // Recipes (ERP: OITT / ITT1 of the factory), two or three versions per product.
  const recipes = [];
  PRODUCTS.forEach((p, pi) => {
    const versions = r.int(2, 3);
    for (let v = 1; v <= versions; v += 1) {
      const lines = [];
      const macroShare = 0.9 - r() * 0.04;
      const liquidShare = 0.025 + r() * 0.02;
      const microShare = 1 - macroShare - liquidShare;
      const split = (codes, share) => {
        const weights = codes.map(() => 0.4 + r());
        const sum = weights.reduce((a, w) => a + w, 0);
        codes.forEach((code, i) => lines.push({ ItemCode: code, Pct: (weights[i] / sum) * share }));
      };
      split(p.macro, macroShare); split(p.liquid, liquidShare); split(p.micro, microShare);
      recipes.push({
        RecipeCode: `CT${p.Code.slice(2)}`, RecipeName: p.Name, ItemCode: p.Code, Version: v,
        BatchSize: plant.PlantId === 'DHPRM' ? 2000 : 4000, Active: v === versions ? 1 : 0,
        ValidFrom: iso(today - (versions - v + 1) * 120 * DAY - pi * DAY), lines,
        packing: [{ ItemCode: p.bag, Qty: p.bag === 'PK0005' ? 4 : p.bag === 'PK0001' ? 160 : 100 }, { ItemCode: 'PK0003', Qty: 1 }, { ItemCode: 'PK0004', Qty: p.bag === 'PK0005' ? 4 : 100 }]
      });
    }
  });
  const activeRecipe = (product) => recipes.filter((x) => x.ItemCode === product.Code).sort((a, b) => b.Version - a.Version)[0];

  // Lots (PCS) -> batches -> dosings, 420 days back, then two planned lots for tomorrow.
  const badSilo = { DHPRM: 'B307', FM01: 'B307', FM02: 'B105', AQ01: 'B301' }[plant.PlantId];
  const lots = [];
  const batches = [];
  const dosings = [];
  let batchId = 100000;
  for (let day = today - 420 * DAY; day <= today; day += DAY) {
    const d = new Date(day);
    const lotsToday = r.chance(0.35) ? 1 : 2;
    let clock = day + 6 * 3600000 + r.int(0, 40) * 60000;
    for (let l = 1; l <= lotsToday; l += 1) {
      const product = r.pick(PRODUCTS);
      const recipe = activeRecipe(product);
      const planned = r.int(4, 10);
      const isToday = day === today;
      const cancelled = !isToday && r.chance(0.01);
      const done = cancelled ? 0 : isToday ? Math.max(0, Math.min(planned, Math.floor((now - clock) / (14 * 60000)))) : planned;
      const lot = {
        LotNumber: `L${String(d.getFullYear()).slice(2)}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(l)}`,
        ItemCode: product.Code, ItemName: product.Name, RecipeCode: recipe.RecipeCode, Version: recipe.Version,
        ProductionDate: iso(clock), Line: `Line ${((l - 1) % 2) + 1}`, BatchSize: recipe.BatchSize,
        PlannedBatches: planned, DoneBatches: done, PlannedQty: planned * recipe.BatchSize, ActualQty: 0, Faults: 0,
        Status: cancelled ? 9 : isToday && done < planned ? 1 : 2, EndDate: null
      };
      for (let b = 1; b <= done; b += 1) {
        const start = clock + (b - 1) * 14 * 60000;
        const batch = { IdBatch: batchId += 1, LotNumber: lot.LotNumber, BatchNo: b, StartTime: iso(start), EndTime: iso(start + r.int(9, 13) * 60000), Target: 0, Actual: 0, Faults: 0, MaxDev: 0 };
        recipe.lines.forEach((line, li) => {
          const m = MATERIAL_BY_CODE.get(line.ItemCode);
          const target = round(line.Pct * recipe.BatchSize, m.group === 1 ? 1 : 3);
          let sd = { 1: 1.4, 2: 2.4, 3: 3.4 }[m.group] * factor;
          if (target < 5) sd *= 1.5;
          if (m.silo === badSilo) sd *= 2.1;
          let dev = r.gauss() * sd + (m.silo === badSilo ? 1.2 : 0);
          if (r.chance(0.012)) dev *= r.int(3, 6);
          const missing = r.chance(0.0008);
          const actual = missing ? 0 : round(Math.max(0, target * (1 + dev / 100)), m.group === 1 ? 1 : 3);
          const devPct = target ? ((actual - target) / target) * 100 : 0;
          const t = start + (li + 1) * 25000 + r.int(0, 20000);
          dosings.push({ t, lot: lots.length, batch: batch.IdBatch, item: m.Code, target, actual, devPct });
          batch.Target += target; batch.Actual += actual;
          batch.MaxDev = Math.max(batch.MaxDev, Math.abs(devPct));
          if (Math.abs(devPct) > 20) batch.Faults += 1;
        });
        batch.Target = round(batch.Target, 1); batch.Actual = round(batch.Actual, 1);
        batch.DeviationPct = round(((batch.Actual - batch.Target) / batch.Target) * 100, 2);
        batch.Status = batch.Faults ? 3 : 2;
        lot.ActualQty += batch.Actual; lot.Faults += batch.Faults;
        batches.push(batch);
      }
      lot.ActualQty = round(lot.ActualQty, 1);
      if (lot.Status === 2 && lot.Faults) lot.Status = 3;
      if (done) lot.EndDate = batches[batches.length - 1].EndTime;
      lots.push(lot);
      clock += (planned + 1) * 14 * 60000 + r.int(10, 60) * 60000;
    }
  }
  for (let l = 1; l <= 2; l += 1) {
    const product = r.pick(PRODUCTS);
    const recipe = activeRecipe(product);
    const d = new Date(today + DAY);
    const planned = r.int(5, 9);
    lots.push({
      LotNumber: `L${String(d.getFullYear()).slice(2)}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(l)}`, ItemCode: product.Code,
      ItemName: product.Name, RecipeCode: recipe.RecipeCode, Version: recipe.Version, ProductionDate: iso(today + DAY + (6 + l * 3) * 3600000),
      Line: `Line ${l}`, BatchSize: recipe.BatchSize, PlannedBatches: planned, DoneBatches: 0, PlannedQty: planned * recipe.BatchSize,
      ActualQty: 0, Faults: 0, Status: 0, EndDate: null
    });
  }

  // ERP production orders: one per lot of the last 90 days and the planned ones.
  const orders = lots.filter((l) => new Date(l.ProductionDate).getTime() > today - 90 * DAY).map((l, i) => ({
    DocEntry: 5000 + i, DocNum: `PRO${String(26000 + i).padStart(6, '0')}`, ItemCode: l.ItemCode, ItemName: l.ItemName,
    RecipeCode: l.RecipeCode, Version: l.Version, PlannedQty: l.PlannedQty, CompletedQty: l.ActualQty, UOM: 'Kg',
    StartDate: l.ProductionDate, DueDate: iso(startOfDay(l.ProductionDate).getTime() + DAY), LotNumber: l.LotNumber,
    Status: { 0: 'P', 1: 'R', 2: 'L', 3: 'L', 9: 'C' }[l.Status], Warehouse: 'TP01', SyncDate: iso(now - r.int(1, 30) * 60000)
  }));

  // ERP items.
  const syncBase = now - r.int(2, 9) * 3600000;
  const items = [
    ...MATERIALS.map((m) => ({ Code: m.Code, Name: m.Name, UOM: 'Kg', ItemGroup: { 1: 'Nguyên liệu chính', 2: 'Nguyên liệu lỏng', 3: 'Vi lượng & phụ gia' }[m.group], ItemType: 'RM', Active: 1 })),
    ...PRODUCTS.map((p) => ({ Code: p.Code, Name: p.Name, UOM: 'Kg', ItemGroup: 'Thành phẩm', ItemType: 'FG', Active: 1 })),
    ...PACKING.map((p) => ({ Code: p.Code, Name: p.Name, UOM: p.UOM, ItemGroup: 'Bao bì', ItemType: 'PK', Active: 1 })),
    { Code: 'RM1099', Name: 'Bắp hạt nhập khẩu (ngưng dùng)', UOM: 'Kg', ItemGroup: 'Nguyên liệu chính', ItemType: 'RM', Active: 0 }
  ].map((it, i) => ({ IdRow: i + 1, ...it, SyncDate: iso(syncBase), SyncWho: 'ssm.sync' }));

  // Equipment connections (usp_SSM_Export2Excel options 2 / 3), 150 days back.
  const connections = [];
  EQUIPMENT.forEach((e) => {
    for (let day = today - 150 * DAY; day <= today; day += DAY) {
      let n = 0; const p = e.rate * (plant.PlantId === 'DHPRM' ? 1 : 0.7);
      while (r.chance(p / (n + 1)) && n < 4) n += 1;
      for (let k = 0; k < n; k += 1) {
        const lost = day + r.int(0, 86399) * 1000;
        if (lost > now) continue;
        const minutes = Math.max(0.2, Math.exp(r.gauss() * 1.3 + 1.1));
        const back = Math.min(now, lost + minutes * 60000);
        connections.push({ ...e, Disconnect: lost, Connected: back >= now && r.chance(0.5) ? null : back, minutes: (back - lost) / 60000 });
      }
    }
  });
  connections.sort((a, b) => a.Disconnect - b.Disconnect);

  // Operation history of the PCS (option 4), 90 days back.
  const operations = [];
  for (let day = today - 90 * DAY; day <= today; day += DAY) {
    const count = r.int(8, 24);
    for (let k = 0; k < count; k += 1) {
      const t = day + r.int(5 * 3600, 22 * 3600) * 1000;
      if (t > now) continue;
      const [code, name, menu] = r.pick(OPERATIONS);
      const lot = r.pick(lots.slice(-40));
      operations.push({
        dateAction: t, OperationCode: code, OperationName: name, Menu: menu,
        Operations: `${r.pick(OPERATORS)}: ${name.toLowerCase()} ${menu === 'Định lượng' ? `lô ${lot.LotNumber}` : menu === 'Ép viên' ? `máy ép ${r.int(1, 2)}` : ''}`.trim()
      });
    }
  }
  operations.sort((a, b) => a.dateAction - b.dateAction).forEach((o, i) => { o.IdRow = i + 1; });

  // SSM configuration tables of the factory.
  const P = plant.PlantId;
  const who = 'ssm.service';
  const functions = FUNCTIONS.map(([Code, Functions, FrequencyStandard, FrequencyPremium, Description], i) => ({
    IdRow: i + 1, Code, Functions, FrequencyStandard, FrequencyPremium, Description, Actived: 1,
    AddWho: 'admin', AddDate: iso(today - 400 * DAY), EditWho: 'admin', EditDate: iso(today - r.int(10, 200) * DAY)
  }));
  const databases = [`PCS_${P}`, `SCADA_LOG_${P}`, `WMS_${P}`, 'SSM'];
  const backups = databases.map((db, i) => ({
    IdRow: i + 1, PlanId: P, FunctionId: 'BACKUP_DATA', DatabaseName: db, TargetPath: `E:\\Backup\\SQL\\${db}`,
    IsCompress: i === 1 ? 0 : 1, LastModified: iso(i === 2 ? now - (52 + r.int(0, 20)) * 3600000 : today + (1 + i) * 3600000 * 0.5),
    UserModified: who, Actived: i === 3 && P !== 'DHPRM' ? 0 : 1, AddWho: 'admin', AddDate: iso(today - 300 * DAY), EditWho: who, EditDate: iso(today - 20 * DAY)
  }));
  const folders = [
    ['D:\\PCS\\Reports', `\\\\NAS01\\SSM\\${P}\\Reports`, 'Báo cáo PCS xuất hằng ngày'],
    ['D:\\PCS\\Recipes', `\\\\NAS01\\SSM\\${P}\\Recipes`, 'Công thức đã nạp xuống PLC'],
    ['C:\\TIA\\Projects', `\\\\NAS01\\SSM\\${P}\\PLC`, 'Bản sao chương trình PLC'],
    ['D:\\SCADA\\Alarms', `\\\\NAS01\\SSM\\${P}\\Alarms`, 'Lịch sử cảnh báo']
  ].map(([SourcePath, TargetPath, Description], i) => ({
    IdRow: i + 1, PlanId: P, FunctionId: 'COPY_FOLDER', SourcePath, TargetPath, PostingDate: iso(today + (2 + i) * 600000),
    Description, Actived: i === 3 ? 0 : 1, AddWho: 'admin', AddDate: iso(today - 300 * DAY), EditWho: who, EditDate: iso(today - 30 * DAY)
  }));
  const checks = [];
  databases.forEach((db, di) => {
    let data = [5200, 18400, 2600, 900][di] * (0.8 + r() * 0.5);
    let log = data * (0.08 + r() * 0.1);
    for (let m = 11; m >= 0; m -= 1) {
      const d = new Date(new Date(today).getFullYear(), new Date(today).getMonth() - m, 1);
      const dData = data * (0.015 + r() * 0.04); const dLog = log * (r() * 0.5 - 0.2) + (di === 1 && m < 3 ? log * 0.6 : 0);
      checks.push({
        IdRow: checks.length + 1, PlanId: P, FunctionId: 'CHECK_DATA', DatabaseName: db, Year: d.getFullYear(), Month: d.getMonth() + 1,
        DataFile: round(data + dData, 1), LogFile: round(Math.max(64, log + dLog), 1), DeviationData: round(dData, 1), DeviationLog: round(dLog, 1),
        PercentData: round((dData / data) * 100, 2), PercentLog: round((dLog / Math.max(1, log)) * 100, 2), UserModified: who, Status: 1,
        AddWho: who, AddDate: iso(d.getTime() + DAY), EditWho: who, EditDate: iso(d.getTime() + DAY)
      });
      data += dData; log = Math.max(64, log + dLog);
    }
  });
  const optimizes = databases.map((db, i) => ({
    IdRow: i + 1, PlanId: P, FunctionId: 'OPTIMIZE_DATA', DatabaseName: db, Actived: 1, LastModify: iso(today - (i * 9 + 3) * DAY + 2 * 3600000),
    Status: i === 1 ? 0 : 1, AddWho: 'admin', AddDate: iso(today - 300 * DAY), EditWho: who, EditDate: iso(today - 40 * DAY)
  }));
  const pcs = [['PCS-SERVER', 'D:\\SSM\\Logs', 38, 46, 61, 58], ['SCADA-01', 'D:\\SSM\\Logs', 22, 63, 84, 71], ['ERP-GATEWAY', 'C:\\SSM\\Logs', 12, 41, 37, 66]];
  const logServers = [];
  const partitions = [];
  pcs.forEach(([PCName, TargetPath, cpu, ram, diskData, diskSys]) => {
    for (let day = 29; day >= 0; day -= 1) {
      const t = today - day * DAY + 7 * 3600000;
      if (t > now) continue;
      const growth = (29 - day) / 29;
      const row = {
        IdRow: logServers.length + 1, PlanId: P, FunctionId: 'LOG_SERVER', PCName, PostingDate: iso(t), TargetPath,
        RAMPercentage: round(Math.min(99, ram + r.gauss() * 6), 1), CPUPercentage: round(Math.max(2, Math.min(99, cpu + r.gauss() * 9 + (PCName === 'SCADA-01' && day < 2 ? 40 : 0))), 1),
        DiskCapacityData: round(Math.min(99, diskData + growth * 6 + r() * 0.5), 1), DiskCapacitySystem: round(Math.min(99, diskSys + growth * 2), 1),
        UserModified: who, Status: 1, AddWho: who, AddDate: iso(t), EditWho: who, EditDate: iso(t)
      };
      logServers.push(row);
      [['C:', 240, row.DiskCapacitySystem], ['D:', 1800, row.DiskCapacityData], ['E:', 4000, 35 + growth * 3]].forEach(([PartitionName, TotalSize, used]) => {
        partitions.push({ IdRow: partitions.length + 1, Id: row.IdRow, PlantId: P, PartitionName, TotalSize, UsedSpace: round((TotalSize * used) / 100, 1), FreeSpace: round(TotalSize * (1 - used / 100), 1), UsedPercent: round(used, 1) });
      });
    }
  });

  // CWConfigure keys read by frmMain.InitConfigData and edited in frmCW_Configure.
  const configure = [
    ['EQUIP_PATH_ATTACH_FILE', '\\\\NAS01\\SSM\\Attach', 'Đường dẫn đính kèm file', 'path'],
    ['EQUIP_PATH_PICTURE', '\\\\NAS01\\SSM\\Pictures\\Equipment', 'Hình ảnh thiết bị', 'path'],
    ['TICKET_PATH_PICTURE', '\\\\NAS01\\SSM\\Pictures\\Ticket', 'Hình ảnh báo lỗi thiết bị', 'path'],
    ['TICKET_PATH_PICTURE_FINISH_RE', '\\\\NAS01\\SSM\\Pictures\\Repaired', 'Hình ảnh thiết bị sau khi sửa chữa', 'path'],
    ['WO_PATH_PICTURE', '\\\\NAS01\\SSM\\Pictures\\WO', 'Hình ảnh thiết bị WO', 'path'],
    ['SIGNATURE_PATH_PICTURE', '\\\\NAS01\\SSM\\Pictures\\Signature', 'Hình ảnh chữ ký', 'path'],
    ['ITEM_PATH_PICTURE', '\\\\NAS01\\SSM\\Pictures\\Item', 'Hình ảnh vật tư', 'path'],
    ['HELP_PATH_PDF', '\\\\NAS01\\SSM\\Help', 'Đường dẫn file hướng dẫn', 'path'],
    ['EMPLOYEE_PATH_PICTURE', '\\\\NAS01\\SSM\\Pictures\\Employee', 'Hình ảnh nhân viên', 'path'],
    ['FTP_HOST', 'ftp.tfs-ias.vn', 'Máy chủ FTP (cập nhật phiên bản)', 'ftp'],
    ['FTP_PORT', '21', 'Cổng FTP', 'ftp'],
    ['FTP_USER', 'ssm.update', 'Tài khoản FTP', 'ftp'],
    ['FTP_HOST_MAIL', 'mail.tfs-ias.vn', 'Máy chủ mail', 'ftp'],
    ['WEB_PORT', '3002', 'Cổng web SSM', 'ftp'],
    ['APROVERED_QUOTATION', 'GROUPADMIN', 'Nhóm duyệt báo giá', 'other']
  ].map(([CKey, CValue, Description, Group], i) => ({ IdRow: i + 1, CKey, CValue, Description, Group, EditWho: 'admin', EditDate: iso(today - (i + 3) * DAY) }));

  const employees = EMPLOYEES.map(([Code, LastName, FirstName, JobTitle, Department, HandPhone, Email], i) => ({
    IdRow: i + 1, Code, LastName, FirstName, FullName: `${LastName} ${FirstName}`, JobTitle, Department, HandPhone, Email,
    AddWho: 'admin', AddDate: iso(today - (300 - i * 7) * DAY), EditWho: 'admin', EditDate: iso(today - (60 - i * 3) * DAY)
  }));
  const users = [
    ['admin', 'E0001', 'GROUPADMIN', 1, 'admin'], ['binh.tran', 'E0002', 'GROUPSERVICE', 1, '123456'], ['cuong.le', 'E0003', 'GROUPSERVICE', 1, '123456'],
    ['hanh.vo', 'E0005', 'GROUPPRODUCTION', 1, '123456'], ['khanh.dang', 'E0006', 'GROUPPRODUCTION', 1, '123456'],
    ['mai.huynh', 'E0008', 'GROUPVIEW', 1, '123456'], ['oanh.do', 'E0010', 'GROUPVIEW', 0, '123456']
  ].map(([UserName, EmployeeNo, GroupUser, IsUsed, password], i) => ({
    IdRow: i + 1, UserName, EmployeeNo, GroupUser, IsUsed, IsActived: 0, password, AllowChangeLanguage: 1, DefaultLanguage: 'VN',
    AddWho: 'admin', AddDate: iso(today - (280 - i * 11) * DAY), EditWho: 'admin', EditDate: iso(today - (50 - i * 4) * DAY)
  }));
  const groups = GROUPS.map((g) => ({ ...g }));
  const permissions = new Map(); // `${group}|${ObjectName}` -> flags
  Object.entries(GROUP_RIGHTS).forEach(([group, rule]) => {
    RIBBON_ITEMS.forEach((_, name) => {
      const visible = rule.only ? rule.only.includes(name) : !rule.hidden?.includes(name);
      if (!visible) return;
      permissions.set(`${group}|${name}`, Object.fromEntries(FLAGS.map((f, i) => [f, rule.all[i]])));
    });
  });

  return {
    plant, lots, batches, batchById: new Map(batches.map((b) => [b.IdBatch, b])), dosings, recipes, orders, items, connections, operations,
    functions, backups, folders, checks, optimizes, logServers, partitions, configure,
    employees, users, groups, permissions, manual: null
  };
}

module.exports = { rng, startOfDay, FACTORIES, DOSING_GROUPS, MATERIALS, PACKING, PRODUCTS, MATERIAL_BY_CODE, SCALE_NAME, BANDS, bandOf, WEIGHT_CLASSES, weightClassOf, GROUPS, buildFactory };
