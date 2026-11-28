import Icon from './icons';
import { RANGE_PRESETS, presetOf } from './format';

// "Từ ngày / Đến ngày" and the quick choices, as the dashboards of SWS-APS.
export default function RangeFilter({ range, onRange, loading, presets = RANGE_PRESETS }) {
  const active = presetOf(range);
  return (
    <div className="dash-range" role="group" aria-label="Khoảng ngày">
      <div className="dash-presets">
        {presets.map((p) => (
          <button key={p.key} type="button" className={active === p.key ? 'active' : ''} onClick={() => onRange(p.range())}>{p.label}</button>
        ))}
      </div>
      <label>Từ ngày<input type="date" value={range.from} max={range.to || undefined} onChange={(e) => e.target.value && onRange({ ...range, from: e.target.value })} /></label>
      <label>Đến ngày<input type="date" value={range.to} min={range.from || undefined} onChange={(e) => e.target.value && onRange({ ...range, to: e.target.value })} /></label>
      {loading && <Icon name="refresh" size={15} className="spin ui-muted" />}
    </div>
  );
}
