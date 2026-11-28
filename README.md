# SSM Web - Solution Service Management

Web version of the SSM desktop application (VB.NET + DevExpress 24.2, `SSM247/Code/SSM/SSM_170725_08h46`), built like
CMMS and SWS:

- **SSM-API**: Node.js / Express, SQL Server (`mssql`), JWT login. `DATA_MODE=demo` (sample data, no database) or `sql`.
- **SSM-APS**: React / Vite, same colours and components as CMMS-APS and SWS-APS (`--ui-*` tokens, sidebar themes
  Light / Deep blue / Dark / TFS, VN / EN).

## Run locally

```bash
# Backend: http://localhost:3002
cd SSM-API
npm install
npm start            # DATA_MODE=demo by default: choose a factory, sign in admin / admin

# Frontend: http://localhost:5175 (proxies /api to 3002)
cd SSM-APS
npm install
npm run dev
```

Production: `cd SSM-APS && npm run build`, then `npm start` in SSM-API serves the web and the API on port 3002.
Ports: CMMS 5173 / 3000, SWS 5174 / 3001, SSM **5175 / 3002**.

## Configuration (`SSM-API/.env`, see `.env.example`)

| Key | Meaning |
| --- | --- |
| `DATA_MODE` | `demo` = sample data in memory (each factory its own data, fixed seed; changes last until restart), `sql` = the databases of SSM |
| `DESKTOP_CONFIG_XML` | path of the `config.xml` of the desktop: the central database is read from it (encrypted values, as `frmMain.GetConfigurationInfoLocal`) |
| `CENTRAL_DB_SERVER`, `CENTRAL_DB_PORT` / `CENTRAL_DB_INSTANCE`, `CENTRAL_DB_DATABASE`, `CENTRAL_DB_USER`, `CENTRAL_DB_PASSWORD` | or the central database in plain values (`DataConnection`) |
| `PLANT_SERVER_OVERRIDES` | `DHPRM=host,port;...`: address of a factory database seen from the API server (tunnel, NAT) instead of the one of `SSMConnectionsData` |
| `LOGIN_SOURCE` | `auto` (default) = `SystemUsers` then the user table of the PCS; `systemusers`; `pcs` |
| `ADMIN_GROUPS` | regular expression of the groups with every right (default `ADMIN`) |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | tokens of the sessions: change the secret |
| `REQUEST_TIMEOUT_MS`, `MAX_ROWS` | timeout of the queries (120 s), rows sent at most by a report (50 000) |

Demo accounts (password `123456` except admin): `admin` / `admin` (GROUPADMIN), `binh.tran` (GROUPSERVICE, no "Người dùng"),
`hanh.vo` (GROUPPRODUCTION: reports + ERP, read only), `mai.huynh` (GROUPVIEW: reports only), `oanh.do` (disabled).

## Databases (DATA_MODE=sql)

As the desktop:

1. **Central database** (`DataConnection`, `DataProviderLocal`): `usp_SSMGetListFactoryConnect` lists the factories of the
   sign-in page; `usp_SSMGetListFactoryByPlantId @PlantId, @IsOther = 0` gives the connection of a factory
   (`SSMConnectionsData`: ServerName, DatabaseName, Uid, Pwd encrypted).
2. **One database per factory** (`DataProvider`, the PCS database of the plant): one connection pool per factory, opened at
   the first use. The token of a session holds its `PlantId`: every call works on the database of that factory.

The values of `config.xml` and `SSMConnectionsData` are encrypted by `coreBase.Security.EncryptString`: DES-CBC, key = the 8
first characters of `coreBase.Security.key`, IV `12 34 56 78 90 AB CD EF`, Base64 (`SSM-API/lib/security.js`, checked against
`coreBase.dll`). The factory databases are on the networks of the factories (10.x / 192.168.x): the API server must reach
them (VPN), else the sign-in says "Không kết nối được CSDL của nhà máy".

### Sign-in

The desktop `SystemUserModel.CheckUserLoginIsValidate` runs a fixed query (`[User] WHERE UserCode = 'FS' AND Password = 'i@s'`)
whatever is typed: any user name and password open the desktop. The web checks what the user types:

- `SystemUsers` (`UserName`, `Pass` = `coreBase.Security.EncryptMD5`, upper-case MD5, as `frmSystemUser_Add`), group = `GroupUser`;
- else the user table of the PCS (`[User]`: `UserCode`, `Password`, `IdGroup` = group of `SystemPermission`, `IdUser`).
  These accounts change their password in the PCS software.

The menu and the rights come from `SystemPermission` of the group (`IsVisible`, `IsInsert`, `IsUpdate`, `IsDelete`,
`IsPrint`), checked by the API on every call.

### Sources of each page

| Page | Desktop | SQL of SSM-API |
| --- | --- | --- |
| Tổng quan hệ thống | (web only) | built from the sources below; a source that fails leaves its part with the reason |
| Dung sai định lượng | `frmSSMDosingTolerance` | `usp_SSMGetDosingToleranceDashboard @Fromdate, @ToDate, @Option 1-6, @Para1, @Para2`; scales `DosingGroup WHERE Status = 0`; a click = `usp_SSMGetDosingToleranceReport` with the `@Option` of the chart, `@Para1` = the point, `@Para2` = group / band / month; Excel = `usp_SSM_Export2Excel @Option = 1` |
| Kết nối thiết bị | `frmSSMConnectionEquimentReport` | `usp_SSM_Export2Excel @Option` 3 / 4 / 5 (DHPRM only, as the desktop) and 2 |
| Cấu hình dữ liệu | `frmSSMConfigData` | `SSMConfigFolder`, `SSMConfigData`, `SSMCheckData`, `SSMConfigOptimize`, `SSMLogServer`, `SSMLogServerDetail` (`Model/SSM/Config`) |
| Danh sách chức năng | `FrmSSMListFunctions` | `SSMListFunction` |
| Cấu hình hệ thống | `frmCW_Configure` | `CWConfigure WHERE Status = 1` (`CKey`, `CValue`) |
| Nhân viên, Người dùng | `FrmListEmployee`, `frmUserRole` | `Employee`, `SystemUsers`, `SystemGroupUser`, `SystemPermission` (as SWS-API) |
| Hướng dẫn sử dụng | `FrmHelper` | `HELP_PATH_PDF\Help.pdf` (`CWConfigure`); an update keeps the old file as `Help_<date>.pdf` |
| Lô sản xuất PCS | `frmSSMProductionsLOTReport` (no code) | `usp_SSMWeb_ProductionLots`, `usp_SSMWeb_ProductionBatches`, `usp_SSMWeb_CheckFaultBatch` |
| Vật tư / Công thức / Lệnh sản xuất ERP | `frmSSMItem`, `frmSSMRecipe` (no code), `bbiERPProductionOrder` (no form) | `usp_SSMWeb_ERPItems`, `usp_SSMWeb_ERPRecipes`, `usp_SSMWeb_ERPRecipeDetail`, `usp_SSMWeb_ERPProductionOrders`, `usp_SSMWeb_ERPSync` |

The desktop has no SQL for the lots and the ERP pages, and the schema of the PCS databases is not known here: those
pages call the `usp_SSMWeb_*` procedures. `SSM-API/sql/usp_SSMWeb.sql` creates them with their parameters and, in comments,
the columns the pages read; their body is a `RAISERROR` until the query of the factory is written. Before the script is
run the page says "CSDL nhà máy chưa có thủ tục ...", after it the message of the `RAISERROR`.

The reports whose columns the procedure decides (`usp_SSM_Export2Excel`, `usp_SSMGetDosingToleranceReport`) are sent with
their columns, captioned as the desktop (`SSM-API/services/columns.js`).

## API

Every response is `{ success: true, data }` or `{ success: false, error, field? }`. Bearer token from `POST /api/auth/login`.

`GET /api/health` · `GET /api/factories` · `POST /api/auth/login { factory, username, password }` · `GET /api/auth/me` ·
`GET /api/auth/permissions` · `POST /api/auth/change-password` · `GET /api/dashboard?from&to` ·
`GET /api/dosing-tolerance/groups` · `GET /api/dosing-tolerance/dashboard/:option?from&to&para1&para2` ·
`GET /api/dosing-tolerance/report/:option?from&to&para1&para2` · `GET /api/export2excel/:option?from&to` ·
`GET /api/production-lots?from&to&item&lot&status` · `GET /api/production-lots/:lot/batches` · `GET /api/production-lots/:lot/batches/:id/check` ·
`GET /api/erp/items?code&name&type&page&pageSize` · `GET /api/erp/recipes?code` · `GET /api/erp/recipes/:code/:version` ·
`GET /api/erp/orders?from&to&status&q` · `POST /api/erp/items|recipes|orders/sync` ·
`GET|POST /api/config/:kind` · `PUT|DELETE /api/config/:kind/:id` · `GET /api/config/log-servers/:id/partitions` (kind = `folders`, `backups`, `checks`, `optimizes`, `log-servers`) ·
`GET|POST /api/functions` · `PUT /api/functions/:id` · `GET /api/configure` · `PUT /api/configure/:key` ·
`GET /api/employees` · `GET /api/employees/form` · `POST /api/employees` · `PUT /api/employees/:id` ·
`GET|POST /api/users` · `PUT /api/users/:id` · `GET|POST /api/user-groups` · `PUT|DELETE /api/user-groups/:code` ·
`GET|PUT /api/user-groups/:code/permissions[/:objectName]` ·
`GET /api/help/manual/info` · `GET /api/help/manual` (PDF) · `POST /api/help/manual` (body = the PDF, `Content-Type: application/pdf`)

Dates: `from` / `to` are `YYYY-MM-DD`, the first and the last day; the procedures receive them at 00:00, as from the
DateEdits of the desktop.

## Pages

The menu is the ribbon of `frmMain` (Báo cáo, ERP, Dữ liệu nền, Hệ thống), each item shown when the group of the user has
`IsVisible = 1` on its button. The factory is shown in the topbar; "Đổi nhà máy" (`cmbServer`) signs out, as each factory
has its own database and accounts.

`components/charts.jsx` draws the charts of `Dashboard.vb` (doughnut, bars, stacked bars, 100% stacked bars) in SVG from the
rows of the procedures: `{ SeriesNo, SeriesName, PointNo, PointName, Value }`. Every chart has a tooltip, a table view and
a maximize button. The tolerance bands are one blue ramp (light = within 5%, dark = over 20%), checked for colour
blindness and contrast.

## Ngôn ngữ (VN / EN)

As SWS-APS: the pages are written in Vietnamese; in English `src/i18n` replaces every text shown from `i18n/en.js`
(`EXACT` and `RULES`); `i18n/en-shared.js` holds the entries and rules shared with SWS-APS. Data (names of factories, items,
equipment, employees) is not translated. A new text of the interface needs its English in `en.js`; a text without
Vietnamese accents ("Dung sai 0% - 5%") needs an `EXACT` entry, rules only apply to texts with Vietnamese letters.
