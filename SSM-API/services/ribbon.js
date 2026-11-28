// Ribbon of frmMain (pages > groups > buttons): the tree of "Người dùng" (frmUserRole.PermissionRibbon) and the
// ObjectName of SystemPermission each page of the web needs (SSM-APS navigation/modules.js).
const RIBBON = [
  {
    name: 'RibbonPage1', caption: 'Dữ liệu (Master data)', groups: [
      { name: 'RibbonPageGroup8', caption: 'Dữ liệu nền', items: [['bbiConfigData', 'Cấu hình dữ liệu'], ['bbiListFunctions', 'Danh sách chức năng']] },
      { name: 'RibbonPageGroup3', caption: 'ERP', items: [['bbiERPItems', 'Vật tư ERP'], ['bbiERPRecipe', 'Công thức ERP'], ['bbiERPProductionOrder', 'Lệnh sản xuất ERP']] },
      { name: 'RibbonPageGroup6', caption: 'Báo cáo', items: [['bbiDosingTolerance', 'Dung sai định lượng'], ['bbiPCSProductionLotReport', 'Lô sản xuất PCS'], ['bbiConnectionEquiment', 'Kết nối thiết bị']] }
    ]
  },
  {
    name: 'RibbonPage5', caption: 'Bảo mật (Security)', groups: [
      { name: 'RibbonPageGroup14', caption: 'Phân quyền', items: [['bbiEmployee', 'Nhân viên'], ['bbiUserList', 'Người dùng']] },
      { name: 'RibbonPageGroup15', caption: 'Cấu hình', items: [['bbiConfigure', 'Cấu hình hệ thống']] }
    ]
  },
  {
    name: 'RibbonPage2', caption: 'Tiện ích (Utilities)', groups: [
      { name: 'RibbonPageGroup12', caption: 'Ngôn ngữ', items: [['bbiLanguageVN', 'VN'], ['bbiLanguageEN', 'EN']] },
      { name: 'RibbonPageGroup7', caption: 'Hướng dẫn sử dụng', items: [['bbiHelp', 'Hướng dẫn']] }
    ]
  }
];
const RIBBON_ITEMS = new Map(RIBBON.flatMap((p) => p.groups.flatMap((g) => g.items)));
const FLAGS = ['IsVisible', 'IsReadonly', 'IsInsert', 'IsUpdate', 'IsDelete', 'IsPrint'];


module.exports = { RIBBON, RIBBON_ITEMS, FLAGS };
