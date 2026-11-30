// "Tổng quan hệ thống" (web only): what the service team checks every day, built from the sources of the other pages so it
// works the same in both data modes. A source that fails (table or procedure missing in this factory database) leaves
// its part empty with the reason; the other parts are still shown.
const repo = require('../repositories');

const safe = (promise) => promise.then((value) => ({ value })).catch((err) => ({ error: err.message || String(err) }));
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const ms = (v) => (v ? new Date(v).getTime() : 0);
// Tolerance band of a text of usp_SSMGetDosingToleranceDashboard ("1.Tolerance(0%-5%)", "Tolerance(0% - 5%)",
// "5.Tolerance(>=20%)"...): 1 = 0-5% .. 5 = over 20%, 0 = not a band (as bandNo of SSM-APS).
const bandOf = (text) => {
  const s = String(text ?? '');
  const range = /(\d+)\s*%?\s*-\s*\d+\s*%/.exec(s);
  if (range) { const low = Number(range[1]); return low < 5 ? 1 : low < 10 ? 2 : low < 15 ? 3 : low < 20 ? 4 : 5; }
  return /(>|≥)\s*=?\s*20/.test(s) ? 5 : 0;
};
// @Option = 2 (count per scale and band) -> one row per scale: dosings and % within 5%.
function scaleRates(rows) {
  const scales = new Map();
  for (const r of rows) {
    const name = r.PointName || r.PointNo;
    if (!scales.has(name)) scales.set(name, { PointNo: r.PointNo, PointName: name, Count: 0, ok: 0 });
    const s = scales.get(name);
    s.Count += Number(r.Value) || 0;
    if (bandOf(`${r.SeriesNo} ${r.SeriesName}`) === 1) s.ok += Number(r.Value) || 0;
  }
  return [...scales.values()].map(({ ok, ...s }) => ({ ...s, Value: s.Count ? round((100 * ok) / s.Count, 2) : 0 }));
}

async function dashboard(ctx, range) {
  const [bands, groups, connections, servers, backups, checks, optimizes, lots] = await Promise.all([
    safe(repo.dosingDashboard(ctx, 1, range)),
    safe(repo.dosingGroups(ctx)),
    safe(repo.export2excel(ctx, 2, range)),
    safe(repo.latestServers(ctx)),
    safe(repo.configList(ctx, 'backups')),
    safe(repo.configList(ctx, 'checks')),
    safe(repo.configList(ctx, 'optimizes')),
    safe(repo.lots(ctx, { ...range, item: '', lot: '', status: null }))
  ]);

  // usp_SSMGetDosingToleranceDashboard @Option = 1: the bands of the doughnut; the band 0% - 5% is "within tolerance".
  // @Option = 2 for each group of scales (DosingGroup): per scale, the dosings and the % within 5%.
  let dosing = { error: bands.error };
  if (bands.value) {
    const total = bands.value.reduce((a, r) => a + Number(r.Value), 0);
    const inTolerance = bands.value.filter((r) => bandOf(`${r.PointNo} ${r.PointName}`) === 1).reduce((a, r) => a + Number(r.Value), 0);
    const byScale = groups.value
      ? await Promise.all(groups.value.map(async (g) => {
        const r = await safe(repo.dosingDashboard(ctx, 2, { ...range, para1: '', para2: String(g.IdGroup) }));
        return { IdGroup: g.IdGroup, Name: g.Name, rows: scaleRates(r.value || []), error: r.error };
      }))
      : [];
    dosing = { total, inTolerance, rate: total ? round((inTolerance / total) * 100, 2) : 0, bands: bands.value, byScale, groupsError: groups.error };
  }

  // usp_SSM_Export2Excel @Option = 2: one row per loss of connection (EquipName, Location, Disconnect, Connected, TotalLost).
  let conn = { error: connections.error };
  if (connections.value) {
    const rows = connections.value.rows;
    const byEquipment = new Map();
    rows.forEach((r) => {
      const name = String(r.EquipName ?? r.Name ?? '');
      const acc = byEquipment.get(name) || { EquipName: name, Location: r.Location || '', count: 0, minutes: 0, last: 0, down: false };
      acc.count += 1;
      acc.minutes += Number(r.TotalLost) || 0;
      if (ms(r.Disconnect) >= acc.last) { acc.last = ms(r.Disconnect); acc.down = !r.Connected; }
      byEquipment.set(name, acc);
    });
    const list = [...byEquipment.values()];
    conn = {
      events: rows.length,
      minutes: round(list.reduce((a, e) => a + e.minutes, 0), 0),
      down: list.filter((e) => e.down).map((e) => e.EquipName),
      top: list.sort((a, b) => b.count - a.count).slice(0, 5).map((e) => ({ ...e, minutes: round(e.minutes, 0), last: e.last ? new Date(e.last) : null }))
    };
  }

  // Lots of the range (usp_SSMWeb_ProductionLots in DATA_MODE=sql).
  let lotSummary = { error: lots.error };
  if (lots.value) {
    const done = lots.value.filter((l) => Number(l.Status) !== 0);
    lotSummary = {
      total: done.length,
      running: done.filter((l) => Number(l.Status) === 1).length,
      faults: done.filter((l) => Number(l.Status) === 3).length,
      batches: done.reduce((a, l) => a + (Number(l.DoneBatches) || 0), 0),
      quantity: round(done.reduce((a, l) => a + (Number(l.ActualQty) || 0), 0), 0)
    };
  }

  // Last month of each database (SSMCheckData), backups (SSMConfigData) with their age.
  const lastCheck = new Map();
  (checks.value || []).forEach((c) => {
    const key = String(c.DatabaseName || '').trim();
    const cur = lastCheck.get(key);
    if (!cur || Number(cur.Year) * 12 + Number(cur.Month) < Number(c.Year) * 12 + Number(c.Month)) lastCheck.set(key, c);
  });
  const now = Date.now();
  return {
    range,
    dosing,
    lots: lotSummary,
    connections: conn,
    servers: servers.value || [],
    serversError: servers.error,
    backups: (backups.value || []).filter((b) => Number(b.Actived ?? 1)).map((b) => ({
      ...b, DatabaseName: String(b.DatabaseName || '').trim(), ageHours: b.LastModified ? round((now - ms(b.LastModified)) / 3600000, 1) : null
    })),
    backupsError: backups.error,
    checks: [...lastCheck.values()],
    optimizes: (optimizes.value || []).filter((o) => Number(o.Actived ?? 1))
  };
}

module.exports = { dashboard };
