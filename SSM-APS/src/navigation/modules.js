// Menu of the web application. Items are the buttons of frmMain (ConvertRibbonToFluent turns the ribbon into the
// accordion menu of the desktop), regrouped by the work of the service team:
//   RibbonPage1 "Master data": groups "Report" (Báo cáo), "ERP" and "Master data" (Dữ liệu nền);
//   RibbonPage5 "Security" and RibbonPage2 "Utilities": Hệ thống.
// perm: ObjectName of the button in SystemPermission; the item is shown when the group of the user has IsVisible = 1
// (CodeUnit.HideAccordionElements). Items without perm are shown to everybody. A section without title has no header.
export const MENU = [
  {
    title: '',
    items: [{ key: 'dashboard', label: 'Tổng quan hệ thống', icon: 'dashboard' }]
  },
  {
    title: 'Báo cáo', // RibbonPageGroup6 "Report"
    items: [
      { key: 'dosing-tolerance', label: 'Dung sai định lượng', icon: 'target', perm: 'bbiDosingTolerance', form: 'frmSSMDosingTolerance' },
      { key: 'production-lots', label: 'Lô sản xuất PCS', icon: 'layers', perm: 'bbiPCSProductionLotReport', form: 'frmSSMProductionsLOTReport' },
      { key: 'connections', label: 'Kết nối thiết bị', icon: 'network', perm: 'bbiConnectionEquiment', form: 'frmSSMConnectionEquimentReport' }
    ]
  },
  {
    title: 'ERP', // RibbonPageGroup3 "ERP"
    items: [
      { key: 'erp-items', label: 'Vật tư ERP', icon: 'box', perm: 'bbiERPItems', form: 'frmSSMItem' },
      { key: 'erp-recipes', label: 'Công thức ERP', icon: 'flask', perm: 'bbiERPRecipe', form: 'frmSSMRecipe' },
      { key: 'erp-orders', label: 'Lệnh sản xuất ERP', icon: 'clipboard', perm: 'bbiERPProductionOrder' }
    ]
  },
  {
    title: 'Dữ liệu nền', // RibbonPageGroup8 "Master data"
    items: [
      { key: 'config-data', label: 'Cấu hình dữ liệu', icon: 'database', perm: 'bbiConfigData', form: 'frmSSMConfigData' },
      { key: 'functions', label: 'Danh sách chức năng', icon: 'list', perm: 'bbiListFunctions', form: 'FrmSSMListFunctions' }
    ]
  },
  {
    title: 'Hệ thống', // RibbonPage5 "Security" + RibbonPage2 "Utilities"
    items: [
      { key: 'configure', label: 'Cấu hình hệ thống', icon: 'settings', perm: 'bbiConfigure', form: 'frmCW_Configure' },
      { key: 'employees', label: 'Nhân viên', icon: 'idCard', perm: 'bbiEmployee', form: 'FrmListEmployee' },
      { key: 'users', label: 'Người dùng', icon: 'shield', perm: 'bbiUserList', form: 'frmUserRole' },
      { key: 'help', label: 'Hướng dẫn sử dụng', icon: 'book', perm: 'bbiHelp', form: 'FrmHelper' }
    ]
  }
];

export const PAGES = Object.fromEntries(MENU.flatMap((section) => section.items.map((item) => [
  item.key, { ...item, section: section.title }
])));
export const DEFAULT_PAGE = 'dashboard';

// May the user open this page? permissions: { groupUser, visible: [ObjectName] } (null while loading: everything).
export function canSee(item, permissions) {
  if (!item) return false;
  if (!permissions || !item.perm) return true;
  return permissions.visible.includes(item.perm);
}

// Menu of the user: hidden items removed, then empty sections.
export function menuFor(permissions) {
  return MENU
    .map((section) => ({ ...section, items: section.items.filter((item) => canSee(item, permissions)) }))
    .filter((section) => section.items.length);
}
