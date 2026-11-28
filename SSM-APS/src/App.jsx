import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from './api/client';
import Sidebar from './navigation/Sidebar';
import { DEFAULT_PAGE, MENU, PAGES, canSee, menuFor } from './navigation/modules';
import Icon from './components/icons';
import { ConfirmDialog, Loading, useToast } from './components/ui';
import LoginPage, { rememberFactory } from './features/auth/LoginPage';
import ChangePasswordDialog from './features/auth/ChangePasswordDialog';
import DashboardPage from './features/dashboard/DashboardPage';
import DosingTolerancePage from './features/dosingTolerance/DosingTolerancePage';
import ProductionLotsPage from './features/productionLots/ProductionLotsPage';
import ConnectionsPage from './features/connections/ConnectionsPage';
import ErpItemsPage from './features/erp/ErpItemsPage';
import ErpRecipesPage from './features/erp/ErpRecipesPage';
import ErpOrdersPage from './features/erp/ErpOrdersPage';
import ConfigDataPage from './features/configData/ConfigDataPage';
import FunctionsPage from './features/functions/FunctionsPage';
import ConfigurePage from './features/configure/ConfigurePage';
import EmployeesPage from './features/employees/EmployeesPage';
import UsersPage from './features/users/UsersPage';
import HelpPage from './features/help/HelpPage';
import { LANGUAGES, getLanguage, hasChosenLanguage, setLanguage } from './i18n';

// Menu themes (navigation/sidebar.css). preview = [sidebar background, item text, active item], as CMMS-APS / SWS-APS.
const THEMES = [
  { key: 'light', label: 'Sáng', preview: ['#ffffff', '#334155', '#2563eb'] },
  { key: 'blue', label: 'Xanh đậm', preview: ['#1e3a8a', '#dbeafe', '#60a5fa'] },
  { key: 'dark', label: 'Tối', preview: ['#0f172a', '#cbd5e1', '#3b82f6'] },
  { key: 'tfs', label: 'Thương hiệu TFS', preview: ['#ffffff', '#18567b', '#d62027'] }
];

const readStorage = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const writeStorage = (key, value) => { try { localStorage.setItem(key, value); } catch { /* blocked */ } };
const pageFromHash = () => {
  const key = window.location.hash.replace(/^#\/?/, '');
  return PAGES[key] ? key : DEFAULT_PAGE;
};

export default function App() {
  const [session, setSession] = useState(null); // { user, factory, mode, version }
  const [checking, setChecking] = useState(Boolean(getToken()));

  const logout = useCallback(() => {
    setToken('');
    setSession(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!getToken()) return;
    api('/auth/me')
      .then((data) => setSession(data))
      .catch(() => setToken(''))
      .finally(() => setChecking(false));
  }, [logout]);

  if (checking) return <Loading text="Đang kiểm tra phiên đăng nhập..." />;
  if (!session) {
    return (
      <LoginPage onLogin={(data, remember) => {
        setToken(data.token, remember);
        // First sign-in in this browser: the language of the user (SystemUsers.DefaultLanguage), as SWS.
        if (!hasChosenLanguage() && data.user?.allowChangeLanguage !== false && data.user?.defaultLanguage === 'EN') { setLanguage('EN'); return; }
        setSession({ user: data.user, factory: data.factory, mode: data.mode, version: data.version });
      }} />
    );
  }
  return <Shell session={session} onLogout={logout} />;
}

function Shell({ session, onLogout }) {
  const toast = useToast();
  const [page, setPage] = useState(pageFromHash);
  const [theme, setTheme] = useState(() => (THEMES.some((t) => t.key === readStorage('ssm_theme')) ? readStorage('ssm_theme') : 'light'));
  const [narrow, setNarrow] = useState(() => readStorage('ssm_sidebar_narrow') === 'true');
  const [mobileOpen, setMobileOpen] = useState(false);
  // Buttons of frmMain the group of the user sees (SystemPermission), with their rights; null until loaded.
  const [permissions, setPermissions] = useState(null);

  useEffect(() => {
    const onHash = () => { setPage(pageFromHash()); setMobileOpen(false); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => writeStorage('ssm_theme', theme), [theme]);
  useEffect(() => writeStorage('ssm_sidebar_narrow', String(narrow)), [narrow]);

  useEffect(() => {
    api('/auth/permissions')
      .then((p) => {
        setPermissions(p);
        // Signed in on a page the group cannot open (address of a previous session): its first page instead. A page
        // opened later by its address still shows "Không có quyền".
        const start = pageFromHash();
        if (!canSee(PAGES[start], p)) {
          const first = menuFor(p)[0]?.items[0];
          if (first) { window.history.replaceState(null, '', `#/${first.key}`); setPage(first.key); }
        }
      })
      .catch((err) => { toast(err.message, 'danger'); setPermissions({ groupUser: session.user?.groupUser || '', visible: [], rights: {} }); });
  }, [session.user, toast]);

  const toggleMenu = () => {
    if (window.matchMedia('(max-width: 900px)').matches) setMobileOpen((v) => !v);
    else setNarrow((v) => !v);
  };

  // Languages of the user (buttons bbiLanguageVN / bbiLanguageEN of the group, SystemUsers.AllowChangeLanguage).
  const languages = useMemo(() => {
    if (!permissions || session.user?.allowChangeLanguage === false) return [];
    return LANGUAGES.filter((l) => /ADMIN/i.test(permissions.groupUser || '') || permissions.visible.includes(l.perm));
  }, [permissions, session.user]);
  useEffect(() => {
    if (!permissions) return;
    if (session.user?.allowChangeLanguage === false) { if (getLanguage() !== 'VN') setLanguage('VN'); return; }
    if (languages.length && !languages.some((l) => l.code === getLanguage())) setLanguage(languages[0].code);
  }, [permissions, languages, session.user]);

  // Right of a button (Untils.PermissionForm: IsInsert / IsUpdate / IsDelete / IsPrint); ADMIN groups have all of them.
  const can = useCallback((perm, flag) => {
    if (!permissions) return false;
    if (/ADMIN/i.test(permissions.groupUser || '')) return true;
    return Boolean(Number(permissions.rights?.[perm]?.[flag]));
  }, [permissions]);

  const meta = PAGES[page];
  const menu = useMemo(() => (permissions ? menuFor(permissions) : MENU), [permissions]);
  const allowed = canSee(meta, permissions);
  const firstPage = menu[0]?.items[0];
  const props = { user: session.user, factory: session.factory, mode: session.mode, can, perm: meta.perm };

  return (
    <div className="app-shell" data-theme={theme}>
      <Sidebar menu={menu} page={page} narrow={narrow} mobileOpen={mobileOpen}
        onNavigate={setPage} onCloseMobile={() => setMobileOpen(false)} />
      <div className="main-panel">
        <header className="topbar">
          <div className="topbar-row">
            <button type="button" className="topbar-toggler" onClick={toggleMenu} aria-label="Thu gọn / mở menu"><Icon name="menu" size={20} /></button>
            <ol className="breadcrumb">
              {meta.section && <li className="crumb">{meta.section}</li>}
              <li className="crumb active">{meta.label}</li>
            </ol>
            <div className="topbar-actions">
              <FactoryChip factory={session.factory} onLogout={onLogout} />
              {session.mode === 'demo' && <span className="mode-pill" title="SSM-API đang chạy dữ liệu mẫu (DATA_MODE=demo)">DEMO</span>}
              <UserMenu session={session} theme={theme} onTheme={setTheme} languages={languages} onLogout={onLogout} />
            </div>
          </div>
        </header>
        <main className="content-shell">
          {!permissions ? <Loading /> : !allowed ? <NoAccess label={meta.label} firstPage={firstPage} onNavigate={setPage} /> : (
            <>
              {page === 'dashboard' && <DashboardPage {...props} canSee={(key) => canSee(PAGES[key], permissions)} />}
              {page === 'dosing-tolerance' && <DosingTolerancePage {...props} />}
              {page === 'production-lots' && <ProductionLotsPage {...props} />}
              {page === 'connections' && <ConnectionsPage {...props} />}
              {page === 'erp-items' && <ErpItemsPage {...props} />}
              {page === 'erp-recipes' && <ErpRecipesPage {...props} />}
              {page === 'erp-orders' && <ErpOrdersPage {...props} />}
              {page === 'config-data' && <ConfigDataPage {...props} />}
              {page === 'functions' && <FunctionsPage {...props} />}
              {page === 'configure' && <ConfigurePage {...props} />}
              {page === 'employees' && <EmployeesPage {...props} />}
              {page === 'users' && <UsersPage {...props} />}
              {page === 'help' && <HelpPage {...props} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

// Page hidden for the group of the user (opened by its address): as the desktop, the user only gets the menu items of
// SystemPermission.
function NoAccess({ label, firstPage, onNavigate }) {
  return (
    <div className="ui-page">
      <section className="ui-panel no-access">
        <Icon name="lock" size={34} strokeWidth={1.5} />
        <h2>Không có quyền mở "{label}"</h2>
        <p>Nhóm người dùng của bạn không được cấp mục này (SystemPermission). Liên hệ quản trị hệ thống nếu cần.</p>
        {firstPage && <a className="ui-btn ui-btn-primary" href={`#/${firstPage.key}`} onClick={() => onNavigate(firstPage.key)}>Về {firstPage.label}</a>}
      </section>
    </div>
  );
}

// Factory the session works on (SSMIConnectData of the desktop), and "Đổi nhà máy" (frmMain.cmbServer): the users and
// the data are those of the database of the factory, so another factory means signing in again, as the desktop does.
function FactoryChip({ factory, onLogout }) {
  const [asking, setAsking] = useState(false);
  if (!factory) return null;
  return (
    <>
      <button type="button" className="factory-chip" onClick={() => setAsking(true)} title="Đổi nhà máy">
        <Icon name="factory" size={16} />
        <span className="factory-chip-name">{factory.PlantName}</span>
        <b translate="no">{factory.PlantId}</b>
        <Icon name="swap" size={14} className="factory-chip-swap" />
      </button>
      {asking && (
        <ConfirmDialog title="Đổi nhà máy" confirmText="Đăng xuất và chọn nhà máy"
          message={`Bạn đang làm việc trên ${factory.PlantName} (${factory.PlantId}). Mỗi nhà máy có cơ sở dữ liệu và tài khoản riêng: để đổi nhà máy, bạn sẽ đăng xuất rồi chọn nhà máy khi đăng nhập lại.`}
          onClose={() => setAsking(false)}
          onConfirm={() => { rememberFactory(''); onLogout(); }} />
      )}
    </>
  );
}

// User menu of the topbar, as CMMS-APS / SWS-APS: avatar, then name, group, factory, version, menu theme, language,
// "Đổi mật khẩu" and "Đăng xuất". Closed by a click outside or Escape.
function UserMenu({ session, theme, onTheme, languages, onLogout }) {
  const { user, version } = session;
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const displayName = user.fullName || user.userName || '';
  const initials = displayName.split(/[\s.]+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase() || 'A';
  const [bg, text, active] = (THEMES.find((t) => t.key === theme) || THEMES[0]).preview;
  return (
    <div className="topbar-user-wrapper" ref={ref}>
      <button type="button" className="topbar-user-card" onClick={() => setOpen((v) => !v)}
        aria-label="Tài khoản" aria-haspopup="true" aria-expanded={open} title={displayName}>
        <span className="topbar-avatar" aria-hidden="true">{initials}</span>
      </button>
      {open && (
        <div className="user-dropdown">
          <div className="user-dropdown-header">
            <span className="topbar-avatar large" aria-hidden="true">{initials}</span>
            <div>
              <strong>{displayName}</strong>
              <p>{user.userName}{user.employeeNo ? ` · ${user.employeeNo}` : ''}</p>
            </div>
          </div>
          <div className="user-menu-rows">
            <div className="user-menu-row">
              <Icon name="shield" size={16} />
              <span>Nhóm quyền</span>
              <strong title={user.groupUser}>{user.groupName || user.groupUser || '—'}</strong>
            </div>
            <div className="user-menu-row">
              <Icon name="factory" size={16} />
              <span>Nhà máy</span>
              <strong title={session.factory?.PlantName}>{session.factory?.PlantId || '—'}</strong>
            </div>
            {version && (
              <div className="user-menu-row">
                <Icon name="info" size={16} />
                <span>Phiên bản</span>
                <strong>SSM Web {version}</strong>
              </div>
            )}
            <label className="user-menu-row">
              <Icon name="palette" size={16} />
              <span>Giao diện menu</span>
              <span className="user-menu-choice">
                {/* Miniature sidebar: three items, the second one active. */}
                <span className="theme-preview" style={{ background: bg }} aria-hidden="true">
                  <i style={{ background: text }} />
                  <i className="active" style={{ background: active }} />
                  <i style={{ background: text }} />
                </span>
                <select value={theme} onChange={(e) => onTheme(e.target.value)}>
                  {THEMES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </span>
            </label>
            {languages.length > 1 && (
              <label className="user-menu-row">
                <Icon name="globe" size={16} />
                <span>Ngôn ngữ</span>
                <span className="user-menu-choice">
                  <select value={getLanguage()} onChange={(e) => setLanguage(e.target.value)} translate="no">
                    {languages.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                  </select>
                </span>
              </label>
            )}
          </div>
          {/* Accounts of the PCS ([User]) change their password in the PCS software. */}
          {user.source !== 'pcs' && (
            <button type="button" className="user-menu-item" onClick={() => { setOpen(false); setChangingPassword(true); }}>
              <Icon name="lock" size={16} />Đổi mật khẩu
            </button>
          )}
          <button type="button" className="user-menu-item danger" onClick={onLogout}><Icon name="logout" size={16} />Đăng xuất</button>
        </div>
      )}
      {changingPassword && (
        <ChangePasswordDialog userName={user.userName} onClose={() => setChangingPassword(false)}
          onChanged={() => toast('Đã đổi mật khẩu. Lần đăng nhập sau hãy dùng mật khẩu mới.')} />
      )}
    </div>
  );
}
