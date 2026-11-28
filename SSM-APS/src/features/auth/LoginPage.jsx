import { useEffect, useState } from 'react';
import LoginPageView from './LoginPageView';
import { getFactories, getHealth, login } from './LoginData';

// Factory chosen last in this browser: the desktop asks for it at each start (SSMIConnectData), the web preselects it.
const FACTORY_KEY = 'ssm_factory';
const readFactory = () => { try { return localStorage.getItem(FACTORY_KEY) || ''; } catch { return ''; } };
export const rememberFactory = (plantId) => { try { localStorage.setItem(FACTORY_KEY, plantId || ''); } catch { /* blocked */ } };

// Sign-in = SSMIConnectData (choose the factory) + frmLogin (user name, password, remember me) in one page.
export default function LoginPage({ onLogin }) {
  const [form, setForm] = useState({ factory: readFactory(), username: '', password: '', remember: true });
  const [factories, setFactories] = useState([]);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [server, setServer] = useState({ status: 'checking', mode: '' }); // checking | ok | error

  const checkServer = () => {
    setServer((s) => ({ ...s, status: 'checking' }));
    Promise.all([getHealth(), getFactories()])
      .then(([h, list]) => {
        setServer({ status: 'ok', mode: h.mode });
        setFactories(list);
        // One factory only, or the remembered one is gone: choose for the user.
        setForm((f) => (list.some((x) => x.PlantId === f.factory) ? f : { ...f, factory: list.length === 1 ? list[0].PlantId : '' }));
      })
      .catch(() => setServer({ status: 'error', mode: '' }));
  };

  useEffect(checkServer, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    // Same order as the desktop: the factory first (SSMIConnectData), then "Username is required".
    if (!form.factory) { setError('Chọn nhà máy cần kết nối'); return; }
    if (!form.username.trim()) { setError('Nhập tên đăng nhập'); return; }
    setBusy(true);
    try {
      const data = await login(form.factory, form.username.trim(), form.password);
      rememberFactory(form.factory);
      onLogin(data, form.remember);
    } catch (err) {
      setError(err.message);
      if (err.message.startsWith('Không kết nối')) checkServer();
    } finally {
      setBusy(false);
    }
  };

  return (
    <LoginPageView
      form={form} factories={factories} onChange={(patch) => { setForm((f) => ({ ...f, ...patch })); setError(''); }}
      showPassword={showPassword} onTogglePassword={() => setShowPassword((v) => !v)}
      capsLock={capsLock} onKeyState={(e) => setCapsLock(Boolean(e.getModifierState?.('CapsLock')))}
      error={error} notice={notice}
      onForgot={() => setError('') || setNotice('Liên hệ quản trị hệ thống (nhóm GROUPADMIN) để đặt lại mật khẩu trong mục Người dùng.')}
      busy={busy} server={server} onRetryServer={checkServer} onSubmit={submit}
    />
  );
}
