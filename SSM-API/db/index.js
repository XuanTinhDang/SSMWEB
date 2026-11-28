// Connections (DATA_MODE=sql). As the desktop:
//   central database (DataProviderLocal, config.xml): SSMFactory, SSMConnectionsData;
//   one database per factory (DataProvider, frmMain.GetConfigurationInfo): SSMConfig*, SystemPermission, DosingGroup, the
//   usp_SSM* procedures... Its address comes from usp_SSMGetListFactoryByPlantId (@IsOther = 0), values encrypted.
const fs = require('fs');
const sql = require('mssql');
const { centralDb, desktopConfigXml, plantServerOverrides, requestTimeoutMs } = require('../config/appConfig');
const { decryptString } = require('../lib/security');
const { AppError, fromSqlError } = require('../lib/errors');

// "host,port", "host\instance" or "host" (+ "\SQLExpress" when DbVersion = "ex", as frmMain).
function serverConfig(serverText, { instanceDefault } = {}) {
  const [hostPart, portPart] = String(serverText || '').split(',').map((s) => s.trim());
  const [server, instance] = hostPart.split('\\');
  const cfg = { server };
  if (portPart) cfg.port = Number(portPart);
  else if (instance || instanceDefault) cfg.instanceName = instance || instanceDefault;
  return cfg;
}

function poolConfig(target) {
  const cfg = {
    server: target.server,
    database: target.database,
    user: target.user,
    password: target.password,
    connectionTimeout: 15000,
    requestTimeout: requestTimeoutMs,
    pool: { max: 10, min: 0, idleTimeoutMillis: 60000 },
    // DATETIME columns hold the local time of the plant: no UTC conversion.
    options: { encrypt: false, trustServerCertificate: true, useUTC: false }
  };
  // With an instance name the driver asks SQL Server Browser for the port; the port wins when both are known.
  if (target.port) cfg.port = target.port;
  else if (target.instanceName) cfg.options.instanceName = target.instanceName;
  return cfg;
}

function bind(request, params) {
  for (const [name, value] of Object.entries(params || {})) request.input(name, value === undefined ? null : value);
  return request;
}

// query / exec / transaction on a lazily opened pool; SQL errors become readable AppErrors (lib/errors.js).
function makeDb(getConfig, label) {
  let poolPromise = null;
  const getPool = () => {
    if (!poolPromise) {
      poolPromise = Promise.resolve(getConfig()).then((cfg) => new sql.ConnectionPool(poolConfig(cfg)).connect()).catch((err) => {
        poolPromise = null;
        console.warn(`[db] ${label}: ${err.message}`);
        throw fromSqlError(err);
      });
    }
    return poolPromise;
  };
  const run = async (fn) => {
    try {
      return await fn(await getPool());
    } catch (err) {
      throw fromSqlError(err);
    }
  };
  return {
    label,
    async query(text, params) {
      return run(async (pool) => (await bind(pool.request(), params).query(text)).recordset || []);
    },
    // All the result sets with their columns (reports whose columns the procedure decides).
    async queryAll(text, params) {
      return run(async (pool) => (await bind(pool.request(), params).query(text)).recordsets || []);
    },
    // Stored procedure with named inputs; every result set.
    async exec(procedure, params) {
      return run(async (pool) => (await bind(pool.request(), params).execute(procedure)).recordsets || []);
    },
    async transaction(fn) {
      return run(async (pool) => {
        const tx = new sql.Transaction(pool);
        await tx.begin();
        try {
          const q = async (text, params) => (await bind(new sql.Request(tx), params).query(text)).recordset || [];
          const value = await fn(q);
          await tx.commit();
          return value;
        } catch (err) {
          try { await tx.rollback(); } catch { /* already rolled back */ }
          throw err;
        }
      });
    },
    async close() {
      if (!poolPromise) return;
      const p = poolPromise;
      poolPromise = null;
      try { (await p).close(); } catch { /* not open */ }
    }
  };
}

// Central connection: plain values of .env, else the config.xml of the desktop (encrypted as coreBase.Security).
function centralConfig() {
  if (centralDb.server) return { ...centralDb, ...serverConfig(centralDb.server), ...(centralDb.port ? { port: centralDb.port } : {}), ...(centralDb.instanceName ? { instanceName: centralDb.instanceName } : {}) };
  if (!desktopConfigXml) throw new AppError(500, 'Chưa cấu hình CSDL trung tâm (CENTRAL_DB_SERVER hoặc DESKTOP_CONFIG_XML trong .env)');
  const xml = fs.readFileSync(desktopConfigXml, 'utf8');
  const tag = (t) => (new RegExp(`<${t}>([^<]*)</${t}>`).exec(xml) || [])[1]?.trim() || '';
  return {
    ...serverConfig(decryptString(tag('server')), { instanceDefault: tag('dbversion').toLowerCase() === 'ex' ? 'SQLExpress' : undefined }),
    database: decryptString(tag('database')),
    user: decryptString(tag('uid')),
    password: decryptString(tag('pwd'))
  };
}

const central = makeDb(centralConfig, 'central');

const plants = new Map(); // PlantId -> db
async function plantConfig(plantId) {
  const [rows] = await central.exec('usp_SSMGetListFactoryByPlantId', { PlantId: plantId, IsOther: 0 });
  const row = rows?.[0];
  if (!row) throw new AppError(404, `Nhà máy ${plantId} không có kết nối đang dùng (SSMConnectionsData)`);
  const override = plantServerOverrides[String(plantId).toUpperCase()];
  const ex = String(row.DbVersion || '').trim().toLowerCase() === 'ex';
  return {
    ...serverConfig(override || decryptString(row.ServerName), { instanceDefault: ex ? 'SQLExpress' : undefined }),
    database: decryptString(row.DatabaseName),
    user: decryptString(row.Uid),
    password: decryptString(row.Pwd)
  };
}

function plantDb(plantId) {
  const key = String(plantId || '').toUpperCase();
  if (!key) throw new AppError(401, 'Phiên đăng nhập không có nhà máy, hãy đăng nhập lại');
  if (!plants.has(key)) plants.set(key, makeDb(() => plantConfig(plantId), `plant ${key}`));
  return plants.get(key);
}

async function closeAll() {
  await Promise.all([central.close(), ...[...plants.values()].map((p) => p.close())]);
}

module.exports = { sql, central, plantDb, closeAll };
