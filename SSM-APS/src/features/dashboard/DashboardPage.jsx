import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import Icon from '../../components/icons';
import RangeFilter from '../../components/RangeFilter';
import { DonutChart, Meter } from '../../components/charts';
import { Loading, PageHeader, StatCard, StatusBadge } from '../../components/ui';
import { daysAgo, fmtAgo, fmtDateTime, fmtInt, fmtMinutes, fmtNum, fmtPct, fmtRange, fmtTime, toInputDate } from '../../components/format';
import { bandColor } from '../dosingTolerance/DosingToleranceData';

// "Tổng quan hệ thống": what the service team checks every day, from the tables the desktop fills: dosings
// (usp_SSMGetDosingToleranceDashboard), lots, equipment connections (usp_SSM_Export2Excel), SSMLogServer (+ Detail),
// SSMConfigData (backups), SSMCheckData (size of the databases) and SSMConfigOptimize.
const getDashboard = (range) => api('/dashboard', { query: range });
const BACKUP_MAX_HOURS = 26; // a daily backup older than this is late

export default function DashboardPage({ factory, canSee }) {
  const [range, setRange] = useState(() => ({ from: toInputDate(daysAgo(6)), to: toInputDate() }));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const seq = useRef(0);

  const load = useCallback(() => {
    const n = ++seq.current;
    setLoading(true);
    getDashboard(range)
      .then((d) => { if (n === seq.current) { setData(d); setError(''); setUpdatedAt(new Date()); } })
      .catch((err) => { if (n === seq.current) setError(err.message); })
      .finally(() => { if (n === seq.current) setLoading(false); });
  }, [range]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);

  const link = (key, label) => (canSee(key) ? <a className="ui-btn ui-btn-sm" href={`#/${key}`}>{label}<Icon name="chevronRight" size={14} /></a> : null);
  const label = fmtRange(range);

  return (
    <div className="ui-page ui-page-scroll">
      <section className="ui-panel ui-panel-stack">
        <PageHeader title="Tổng quan hệ thống"
          subtitle={updatedAt ? `${factory?.PlantName} · số liệu ${label} · cập nhật lúc ${fmtTime(updatedAt)}, tự làm mới mỗi phút` : 'Đang tải...'}
          actions={(
            <>
              <RangeFilter range={range} onRange={setRange} loading={loading} />
              <button type="button" className="ui-btn" onClick={load}><Icon name="refresh" size={16} />Làm mới</button>
            </>
          )} />
        {error && <div className="ui-alert ui-tone-danger"><Icon name="alert" size={16} />{error}</div>}
        {!data ? <Loading /> : <DashboardBody data={data} label={label} link={link} />}
      </section>
    </div>
  );
}

// A part whose source failed (table or procedure missing in this factory database): its reason instead of the figures.
const Unavailable = ({ error }) => <div className="ui-alert ui-tone-warning"><Icon name="info" size={16} />{error}</div>;

function DashboardBody({ data, label, link }) {
  const { dosing, lots, connections, servers, backups, checks } = data;
  const down = connections.down || [];
  const lateBackups = backups.filter((b) => !b.LastModified || b.ageHours > BACKUP_MAX_HOURS);
  const hot = servers.flatMap((s) => [['CPU', s.CPUPercentage], ['RAM', s.RAMPercentage], ['ổ dữ liệu', s.DiskCapacityData], ['ổ hệ thống', s.DiskCapacitySystem]]
    .filter(([, v]) => Number(v) >= 90).map(([what, v]) => `${s.PCName}: ${what} ${fmtPct(v, 0)}`));
  const rateTone = dosing.error ? 'neutral' : dosing.rate >= 95 ? 'success' : dosing.rate >= 90 ? 'warning' : 'danger';
  return (
    <>
      {(lateBackups.length > 0 || hot.length > 0 || down.length > 0) && (
        <div className="summary-chips" role="status">
          {down.length > 0 && <div className="ui-alert ui-tone-danger"><Icon name="unplug" size={16} />Đang mất kết nối: {down.join(', ')}</div>}
          {hot.length > 0 && <div className="ui-alert ui-tone-danger"><Icon name="cpu" size={16} />Máy chủ quá tải: {hot.join(' · ')}</div>}
          {lateBackups.length > 0 && (
            <div className="ui-alert ui-tone-warning"><Icon name="archive" size={16} />Sao lưu trễ hơn {BACKUP_MAX_HOURS} giờ: {lateBackups.map((b) => b.DatabaseName).join(', ')}</div>
          )}
        </div>
      )}

      <div className="ui-stats-grid">
        <StatCard icon="target" tone={rateTone} label="Đạt dung sai ≤ 5%" value={dosing.error ? '—' : fmtPct(dosing.rate, 1)}
          hint={dosing.error ? 'Chưa đọc được dữ liệu định lượng' : `${fmtInt(dosing.inTolerance)} / ${fmtInt(dosing.total)} lần định lượng`} />
        <StatCard icon="layers" tone={lots.error ? 'neutral' : lots.faults ? 'warning' : 'info'} label="Lô sản xuất" value={lots.error ? '—' : fmtInt(lots.total)}
          hint={lots.error ? 'Chưa có dữ liệu lô sản xuất' : `${fmtInt(lots.batches)} mẻ · ${fmtNum(lots.quantity / 1000, 1)} tấn${lots.faults ? ` · ${lots.faults} lô có lỗi` : ''}`} />
        <StatCard icon="unplug" tone={connections.error ? 'neutral' : down.length ? 'danger' : connections.events ? 'warning' : 'success'} label="Lần mất kết nối thiết bị"
          value={connections.error ? '—' : fmtInt(connections.events)} hint={connections.error ? 'Chưa đọc được nhật ký kết nối' : `Tổng ${fmtMinutes(connections.minutes)} mất kết nối`} />
        <StatCard icon="archive" tone={lateBackups.length ? 'warning' : 'success'} label="Sao lưu cơ sở dữ liệu"
          value={`${backups.length - lateBackups.length}/${backups.length}`} hint={`CSDL đã sao lưu trong ${BACKUP_MAX_HOURS} giờ`} />
      </div>

      <div className="dash-grid">
        <div className="ui-section">
          <div className="ui-section-head">
            <h2 className="ui-section-title">{`Dung sai định lượng (${label})`}</h2>
            {link('dosing-tolerance', 'Xem báo cáo')}
          </div>
          {dosing.error ? <Unavailable error={dosing.error} /> : (
            <DonutChart rows={dosing.bands} colorOf={bandColor} format={fmtInt} centerValue={fmtPct(dosing.rate, 1)} centerLabel="đạt ≤ 5%" />
          )}
        </div>
        <div className="ui-section">
          <div className="ui-section-head">
            <h2 className="ui-section-title">Dung sai theo cân</h2>
          </div>
          {/* usp_SSMGetDosingToleranceDashboard @Option = 2 for each group of scales (DosingGroup), the value as the procedure gives it. */}
          {dosing.error ? <Unavailable error={dosing.error} /> : dosing.groupsError ? <Unavailable error={dosing.groupsError} /> : (
            <ol className="rank-list">
              {(dosing.byScale || []).flatMap((g) => (g.error ? [<li key={g.IdGroup}><span className="rank-name">{g.Name}</span><span className="rank-meta">{g.error}</span></li>]
                : g.rows.map((r) => (
                  <li key={`${g.IdGroup}-${r.PointNo}`}>
                    <span className="rank-name">{r.PointName}</span>
                    <span className="rank-meta">{g.Name}{r.Count !== undefined ? ` · ${fmtInt(r.Count)} lần định lượng` : ''}</span>
                    <span className={`rank-value ${/%/.test(r.SeriesName) && r.Value > 5 ? 'cell-danger' : /%/.test(r.SeriesName) && r.Value > 2 ? 'cell-warning' : ''}`}>
                      {/%/.test(r.SeriesName) ? fmtPct(r.Value, 2) : fmtNum(r.Value, 2)}<small>{r.SeriesName}</small>
                    </span>
                  </li>
                ))))}
            </ol>
          )}
        </div>
      </div>

      <div className="ui-section">
        <div className="ui-section-head">
          <h2 className="ui-section-title">Máy chủ</h2>
          <p className="ui-section-note">Lần ghi nhận gần nhất của chức năng "Log server" (SSMLogServer)</p>
        </div>
        {data.serversError && <Unavailable error={data.serversError} />}
        {!data.serversError && servers.length === 0 && <p className="ui-section-note">Chưa có lần ghi nhận nào của chức năng Log server.</p>}
        <div className="dash-grid-3">
          {servers.map((s) => (
            <div key={s.PCName} className="server-card">
              <div className="server-card-head"><Icon name="server" size={18} />{s.PCName}<span>{fmtDateTime(s.PostingDate)}</span></div>
              <Meter label="CPU" value={s.CPUPercentage} />
              <Meter label="RAM" value={s.RAMPercentage} />
              {(s.partitions || []).map((p) => (
                <Meter key={p.PartitionName} label={`Ổ ${p.PartitionName}`} value={p.UsedPercent} warn={80} danger={92}
                  hint={`còn trống ${fmtNum(p.FreeSpace, 0)} / ${fmtNum(p.TotalSize, 0)} GB`} />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="dash-grid">
        <div className="ui-section">
          <div className="ui-section-head">
            <h2 className="ui-section-title">Sao lưu & dung lượng cơ sở dữ liệu</h2>
            {link('config-data', 'Cấu hình dữ liệu')}
          </div>
          {data.backupsError && <Unavailable error={data.backupsError} />}
          <div className="ui-table-wrap">
            <table className="ui-table">
              <thead>
                <tr><th>CSDL</th><th>Sao lưu gần nhất</th><th>Trạng thái</th><th className="num">Data (MB)</th><th className="num">Log (MB)</th><th className="num">Tăng tháng</th></tr>
              </thead>
              <tbody>
                {backups.length === 0 && <tr><td colSpan={6} className="ui-empty">Chưa cấu hình CSDL sao lưu.</td></tr>}
                {backups.map((b) => {
                  const c = checks.find((x) => String(x.DatabaseName || '').trim() === b.DatabaseName);
                  const late = !b.LastModified || b.ageHours > BACKUP_MAX_HOURS;
                  return (
                    <tr key={b.IdRow}>
                      <td className="ui-code">{b.DatabaseName}</td>
                      <td>{b.LastModified ? `${fmtDateTime(b.LastModified)} (${fmtAgo(b.LastModified)})` : 'Chưa sao lưu'}</td>
                      <td><StatusBadge tone={late ? 'warning' : 'success'}>{late ? 'Trễ hạn' : 'Đúng hạn'}</StatusBadge></td>
                      <td className="num">{c ? fmtNum(c.DataFile, 0) : '—'}</td>
                      <td className={`num ${c && c.PercentLog > 40 ? 'cell-warning' : ''}`}>{c ? fmtNum(c.LogFile, 0) : '—'}</td>
                      <td className="num">{c ? fmtPct(c.PercentData, 1) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div className="ui-section">
          <div className="ui-section-head">
            <h2 className="ui-section-title">Thiết bị mất kết nối nhiều nhất</h2>
            {link('connections', 'Xem báo cáo')}
          </div>
          {connections.error ? <Unavailable error={connections.error} /> : connections.top.length === 0 ? <p className="ui-section-note">{`Không có thiết bị nào mất kết nối ${label}.`}</p> : (
            <ol className="rank-list">
              {connections.top.map((e) => (
                <li key={e.EquipName}>
                  <span className="rank-name">{e.EquipName}{e.down && <> · <span className="cell-danger">đang mất kết nối</span></>}</span>
                  <span className="rank-meta">{e.Location ? `${e.Location} · lần cuối ${fmtDateTime(e.last)}` : `lần cuối ${fmtDateTime(e.last)}`}</span>
                  <span className="rank-value">{`${fmtInt(e.count)} lần`}<small>{fmtMinutes(e.minutes)}</small></span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </>
  );
}
