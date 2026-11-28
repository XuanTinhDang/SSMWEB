// Sign-in page in the layout of CMMS-APS / SWS-APS: the "Service 24/7" picture fills the screen, the form stands in a
// frosted-glass card on its light right part (styles/ssm.css); picture on top on narrow screens.
import { LANGUAGES, getLanguage, setLanguage } from '../../i18n';
import Icon from '../../components/icons';
import loginBackground from '../../assets/login-bg.png';
import ssmLogo from '../../assets/ssm-247.png';

const SERVER_TEXT = {
  checking: 'Đang kiểm tra máy chủ...',
  ok: 'Đã kết nối máy chủ',
  error: 'Không kết nối được máy chủ SSM'
};

export default function LoginPageView(props) {
  const { form, factories, onChange, showPassword, onTogglePassword, capsLock, onKeyState, error, notice, onForgot, busy, server, onRetryServer, onSubmit } = props;
  const serverDetail = server.status === 'ok' ? (server.mode === 'demo' ? ' · dữ liệu mẫu' : ' · CSDL SSM') : '';
  return (
    <div className="login-page">
      <div className="login-bg" aria-hidden="true" style={{ backgroundImage: `url(${loginBackground})` }} />
      <div className="login-panel">
        <div className="login-card">
          <div className="login-lang" role="group" aria-label="Ngôn ngữ" translate="no">
            {LANGUAGES.map((l) => (
              <button key={l.code} type="button" className={getLanguage() === l.code ? 'active' : ''} title={l.label}
                aria-pressed={getLanguage() === l.code} onClick={() => setLanguage(l.code)}>{l.code}</button>
            ))}
          </div>
          <div className="login-card-header">
            <img className="login-logo" src={ssmLogo} alt="SSM 24/7 Service" />
            <div>
              <h2>Đăng nhập SSM</h2>
              <p><span translate="no">Solution Service Management</span><span>Dùng tài khoản phần mềm SSM.</span></p>
            </div>
          </div>

          <form className="login-form" onSubmit={onSubmit} noValidate>
            {/* SSMIConnectData: "Select factory" (Id Factory, Factory Name). */}
            <label className="field">
              Nhà máy
              <div className="select-input">
                <Icon name="factory" size={18} />
                <select value={form.factory} onChange={(e) => onChange({ factory: e.target.value })} required
                  disabled={server.status !== 'ok'}>
                  <option value="">{server.status === 'ok' ? 'Chọn nhà máy cần kết nối' : 'Đang tải danh sách nhà máy...'}</option>
                  {factories.map((f) => <option key={f.PlantId} value={f.PlantId}>{f.PlantName} ({f.PlantId})</option>)}
                </select>
              </div>
            </label>

            <label className="field">
              Tên đăng nhập
              <input type="text" value={form.username} onChange={(e) => onChange({ username: e.target.value })}
                autoComplete="username" autoFocus required placeholder="Nhập tên đăng nhập" />
            </label>

            <label className="field">
              Mật khẩu
              <div className="password-input">
                <input type={showPassword ? 'text' : 'password'} value={form.password}
                  onChange={(e) => onChange({ password: e.target.value })} onKeyUp={onKeyState} onKeyDown={onKeyState}
                  autoComplete="current-password" placeholder="Nhập mật khẩu" />
                <button type="button" className="password-toggle" onClick={onTogglePassword} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                </button>
              </div>
              {capsLock && <span className="login-caps"><Icon name="alert" size={14} />Đang bật Caps Lock</span>}
            </label>

            <div className="login-actions">
              <label className="checkbox-row">
                <input type="checkbox" checked={form.remember} onChange={(e) => onChange({ remember: e.target.checked })} />
                Ghi nhớ đăng nhập
              </label>
              <button type="button" className="login-link" onClick={onForgot}>Quên mật khẩu?</button>
            </div>

            {error && <p className="login-error" role="alert">{error}</p>}
            {!error && notice && <p className="login-notice" role="status">{notice}</p>}

            <button className="login-submit" type="submit" disabled={busy}>
              {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>

          {server.mode === 'demo' && (
            <p className="login-notice demo">Chế độ <b>DEMO</b> (SSM-API đang chạy dữ liệu mẫu): đăng nhập <b>admin</b> / <b>admin</b>.</p>
          )}

          <div className="login-footnote">
            <span className={`login-server ${server.status}`} role="status">
              <i />{SERVER_TEXT[server.status]}{serverDetail}
              {server.status === 'error' && <button type="button" onClick={onRetryServer}>Thử lại</button>}
            </span>
            <span>© TFS Solution IAS</span>
          </div>
        </div>
      </div>
    </div>
  );
}
