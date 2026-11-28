const fs = require('fs');
const path = require('path');

// Minimal .env loader (as SWS-API): KEY=VALUE lines, existing environment variables win.
function loadEnv() {
  const file = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

loadEnv();
const env = process.env;

// "PLANT=host,port;PLANT2=host\instance": the address of a factory database seen from the API server (VPN, tunnel),
// instead of the ServerName of SSMConnectionsData. Credentials and database name still come from SSMConnectionsData.
function parseOverrides(text) {
  return Object.fromEntries(String(text || '').split(';').map((p) => p.trim()).filter(Boolean).map((p) => {
    const i = p.indexOf('=');
    return [p.slice(0, i).trim().toUpperCase(), p.slice(i + 1).trim()];
  }).filter(([k, v]) => k && v));
}

module.exports = {
  port: Number(env.PORT || 3002),
  dataMode: (env.DATA_MODE || 'demo').toLowerCase() === 'sql' ? 'sql' : 'demo',
  jwtSecret: env.JWT_SECRET || 'ssm_change_this_secret',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '12h',
  // Central database of SSM (DataProviderLocal of the desktop: SSMConnectionsData, SSMFactory). Either the config.xml of the
  // desktop (encrypted values, as frmMain.GetConfigurationInfoLocal reads them) or plain values.
  desktopConfigXml: env.DESKTOP_CONFIG_XML || '',
  centralDb: {
    server: env.CENTRAL_DB_SERVER || '',
    port: env.CENTRAL_DB_PORT ? Number(env.CENTRAL_DB_PORT) : undefined,
    instanceName: env.CENTRAL_DB_INSTANCE || undefined,
    database: env.CENTRAL_DB_DATABASE || 'DataConnection',
    user: env.CENTRAL_DB_USER || 'sa',
    password: env.CENTRAL_DB_PASSWORD || ''
  },
  plantServerOverrides: parseOverrides(env.PLANT_SERVER_OVERRIDES),
  // Accounts: SystemUsers (password MD5, frmSystemUser_Add) and / or the user table of the PCS ([User]: UserCode, Password).
  loginSource: ['systemusers', 'pcs'].includes(String(env.LOGIN_SOURCE).toLowerCase()) ? String(env.LOGIN_SOURCE).toLowerCase() : 'auto',
  // Groups with every right (as SWS: a group code containing ADMIN).
  adminGroups: new RegExp(env.ADMIN_GROUPS || 'ADMIN', 'i'),
  requestTimeoutMs: Number(env.REQUEST_TIMEOUT_MS || 120000),
  // Rows sent at most by the reports and exports.
  maxRows: Number(env.MAX_ROWS || 50000)
};
