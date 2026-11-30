// Charts of the desktop dashboards (Dashboard.DoughnutChart_2D_Fix, BarChart_2D_Fix, StackedBarChart_2D_Fix,
// StackedBarChart_Full) drawn in SVG, without a chart library. They read the rows the stored procedures return
// (usp_SSMGetDosingToleranceDashboard ...): { SeriesNo, SeriesName, PointNo, PointName, Value }, one row per series and
// point, as the desktop helpers do. Every mark has a tooltip; a click gives the point (and series) to the page, as the
// ObjectSelected handlers of the desktop (point.Tag = PointNo).
//
// Colours: those of the desktop (Dashboard.customColors: MediumSeaGreen, Yellow, Orange, DarkViolet, Red, DarkRed, then
// Color.Gray), given to the series / points in their order as BarChart_2D_Fix, StackedBarChart_2D_Fix and
// DoughnutChart_2D_Fix do. Yellow is under 3:1 on white: every chart has its table view.
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtNum } from './format';
import { t } from '../i18n';

export const DESKTOP = ['#3cb371', '#ffff00', '#ffa500', '#9400d3', '#ff0000', '#8b0000'];
export const DESKTOP_OTHER = '#808080';
export const desktopColor = (i) => DESKTOP[i] || DESKTOP_OTHER;
export const SINGLE = DESKTOP[0];

// A colour for each item of a chart with too many items for a palette (the raw materials): spread over the hue circle
// from a hash of the key (FNV-1a), so it looks random but a raw material keeps its colour whatever the dates, on the page
// and on paper. Saturation and lightness stay in a band readable on white.
export function keyColor(key) {
  let h = 2166136261;
  for (const ch of String(key ?? '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  h >>>= 0;
  return `hsl(${h % 360}, ${55 + ((h >>> 9) % 25)}%, ${38 + ((h >>> 17) % 15)}%)`;
}

const defaultFormat = (v) => fmtNum(v);

// Rows of a desktop chart -> series and points. Points in the order of the rows; series sorted by SeriesNo, as
// StackedBarChart_2D_Fix does (tblSeries.Sort = "SeriesNo"), in natural order ("2.Tolerance" before "10.x"): a series
// keeps its place in the stack whichever point it first appears in.
const bySeriesNo = (a, b) => a.no.localeCompare(b.no, undefined, { numeric: true });
export function pivot(rows = []) {
  const series = new Map();
  const points = new Map();
  const values = new Map();
  rows.forEach((r) => {
    const s = String(r.SeriesNo ?? '1');
    const p = String(r.PointNo ?? r.PointName ?? '');
    if (!series.has(s)) series.set(s, { no: s, name: r.SeriesName ?? '' });
    if (!points.has(p)) points.set(p, { no: p, name: r.PointName ?? p });
    const k = `${s}\u0000${p}`;
    values.set(k, (values.get(k) || 0) + (Number(r.Value) || 0));
  });
  return { series: [...series.values()].sort(bySeriesNo), points: [...points.values()], value: (s, p) => values.get(`${s}\u0000${p}`) ?? 0 };
}

// Colour of a series: given by the page (colorOf), else the desktop colour of its place (customColors, then gray).
const colorFor = (colorOf, s, i) => (colorOf ? colorOf(s, i) : desktopColor(i));

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

// Clean ticks for a value axis: 0 .. max in about `count` steps of 1 / 2 / 2.5 / 5 x 10^n.
export function niceScale(max, count = 4) {
  if (!(max > 0)) return { top: 1, ticks: [0, 1] };
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const top = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let v = 0; v <= top + step / 1e6; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { top, ticks };
}

// Column with a 4px rounded data end, square at the baseline.
function columnPath(x, y, w, h, r = 4) {
  if (h <= 0 || w <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}A${rr},${rr} 0 0 1 ${x + rr},${y}H${x + w - rr}A${rr},${rr} 0 0 1 ${x + w},${y + rr}V${y + h}Z`;
}

const textWidth = (s, size = 11) => String(s).length * size * 0.56;
const shorten = (s, n = 18) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

// ---------- Tooltip ----------

function useTip() {
  const [tip, setTip] = useState(null);
  const show = (event, content) => {
    const box = event.currentTarget.closest('.viz').getBoundingClientRect();
    setTip({ x: event.clientX - box.left, y: event.clientY - box.top, width: box.width, ...content });
  };
  return [tip, show, () => setTip(null)];
}

function Tip({ tip, format }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x, 90), Math.max(90, tip.width - 90));
  return (
    <div className="viz-tip" style={{ left, top: tip.y }} role="tooltip">
      <strong>{tip.title}</strong>
      {tip.lines.map((l) => (
        <span key={l.label} className={l.active ? 'active' : ''}>
          {l.color && <i style={{ background: l.color }} />}{l.label}<b>{l.text ?? format(l.value)}</b>
        </span>
      ))}
      {tip.hint && <em>{tip.hint}</em>}
    </div>
  );
}

// ---------- Legend and table view ----------

export function ChartLegend({ items }) {
  if (items.length < 2) return null; // one series: the title names it
  return (
    <div className="viz-legend">
      {items.map((i) => <span key={i.key}><i style={{ background: i.color }} />{i.label}</span>)}
    </div>
  );
}

export const legendOf = (rows, colorOf) => pivot(rows).series.map((s, i) => ({ key: s.no, label: s.name, color: colorFor(colorOf, s, i) }));

// Same rows as a table (the accessible view of every chart): points down, series across.
export function ChartTable({ rows, format = defaultFormat, pointLabel = 'Mục', total = true, onSelect }) {
  const { series, points, value } = useMemo(() => pivot(rows), [rows]);
  const withTotal = total && series.length > 1;
  return (
    <div className="ui-table-wrap viz-table">
      <table className="ui-table">
        <thead>
          <tr>
            <th>{pointLabel}</th>
            {series.map((s) => <th key={s.no} className="num">{s.name || 'Giá trị'}</th>)}
            {withTotal && <th className="num">Tổng</th>}
          </tr>
        </thead>
        <tbody>
          {points.length === 0 && <tr><td colSpan={series.length + 2} className="ui-empty">Không có dữ liệu.</td></tr>}
          {points.map((p) => (
            <tr key={p.no} className={onSelect ? 'clickable' : ''} onClick={onSelect ? () => onSelect({ point: p }) : undefined}>
              <td>{p.name}</td>
              {series.map((s) => <td key={s.no} className="num">{format(value(s.no, p.no))}</td>)}
              {withTotal && <td className="num">{format(series.reduce((a, s) => a + value(s.no, p.no), 0))}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Doughnut (DoughnutChart_2D_Fix) ----------
// As the desktop: the series labels "{A}: {V} ({VP:p2})" in two columns beside the doughnut, joined to their slice
// (PieSeriesLabelPosition.TwoColumns, overlapping resolved), the legend under it (BottomOutside, LeftToRight); nothing
// in the hole, unless the page gives centerValue / centerLabel. Too narrow for the labels: the legend only.

const LABEL_WIDTH = 116; // room of a column of labels
const LABEL_STEP = 28; // two lines of a label

// Labels beside the slices: each at the height of the middle of its slice, then moved apart on its side (down, then up
// from the bottom) so that none overlaps.
function placeLabels(arcs, cx, cy, R, height) {
  const items = arcs.map((a) => {
    const mid = (a.a0 + a.a1) / 2;
    return { ...a, mid, side: Math.sin(mid) >= 0 ? 1 : -1, y: cy - (R + 12) * Math.cos(mid) };
  });
  [1, -1].forEach((side) => {
    const list = items.filter((i) => i.side === side).sort((p, q) => p.y - q.y);
    let prev = -Infinity;
    list.forEach((i) => { i.y = Math.max(i.y, prev + LABEL_STEP, 12); prev = i.y; });
    let next = Infinity;
    for (let k = list.length - 1; k >= 0; k -= 1) { list[k].y = Math.min(list[k].y, next - LABEL_STEP, height - LABEL_STEP + 8); next = list[k].y; }
  });
  return items;
}

export function DonutChart({ rows, colorOf, format = defaultFormat, centerLabel, centerValue, onSelect, height = 230, labels = true, legend = true }) {
  const [ref, width] = useWidth();
  const [tip, showTip, hideTip] = useTip();
  const [hover, setHover] = useState(null);
  const points = useMemo(() => rows.map((r, i) => ({
    no: String(r.PointNo ?? i), name: r.PointName, value: Number(r.Value) || 0, color: colorFor(colorOf, { no: String(r.PointNo ?? i), name: r.PointName }, i)
  })), [rows, colorOf]);
  const total = points.reduce((a, p) => a + p.value, 0);
  const share = (v) => (total ? (v / total) * 100 : 0);
  const withLabels = labels && width >= 2 * LABEL_WIDTH + 130;
  const R = Math.max(30, Math.min(height / 2 - 10, withLabels ? (width - 2 * LABEL_WIDTH) / 2 - 30 : width / 2 - 4));
  const r = R * 0.62;
  const cx = width / 2; const cy = height / 2;
  const pt = (radius, a) => `${cx + radius * Math.sin(a)},${cy - radius * Math.cos(a)}`;
  let angle = 0;
  const arcs = points.filter((p) => p.value > 0).map((p) => {
    const a0 = angle;
    const sweep = total ? (p.value / total) * Math.PI * 2 : 0;
    angle += sweep;
    const a1 = Math.min(a0 + sweep, a0 + Math.PI * 2 - 1e-4);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const d = `M${pt(R, a0)}A${R},${R} 0 ${large} 1 ${pt(R, a1)}L${pt(r, a1)}A${r},${r} 0 ${large} 0 ${pt(r, a0)}Z`;
    return { ...p, a0, a1, d };
  });
  const placed = withLabels ? placeLabels(arcs, cx, cy, R, height) : [];
  const tipFor = (e, p) => showTip(e, {
    title: p.name, lines: [{ label: 'Giá trị', value: p.value }, { label: 'Tỷ lệ', text: `${fmtNum(share(p.value))}%` }],
    hint: onSelect ? 'Bấm để xem chi tiết' : ''
  });
  const events = (p) => ({
    className: onSelect ? 'viz-hit' : '',
    onMouseMove: (e) => { setHover(p.no); tipFor(e, p); },
    onMouseLeave: () => { setHover(null); hideTip(); },
    onClick: onSelect ? () => onSelect({ point: p }) : undefined
  });
  return (
    <div className="viz viz-donut" ref={ref}>
      <div className="viz-donut-plot" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img"
            aria-label={points.map((p) => `${t(p.name)}: ${format(p.value)} (${fmtNum(share(p.value))}%)`).join(', ')}>
            {total === 0 && <circle cx={cx} cy={cy} r={(R + r) / 2} fill="none" stroke="var(--viz-grid)" strokeWidth={R - r} />}
            {arcs.map((a) => (
              <path key={a.no} d={a.d} fill={a.color} stroke="var(--viz-surface)" strokeWidth="2" opacity={hover && hover !== a.no ? 0.45 : 1} {...events(a)} />
            ))}
            {placed.map((l) => {
              const x = cx + l.side * (R + 26);
              return (
                <g key={l.no} opacity={hover && hover !== l.no ? 0.45 : 1} {...events(l)}>
                  <polyline className="viz-leader" stroke={l.color}
                    points={`${pt(R + 2, l.mid)} ${cx + l.side * (R + 14)},${l.y} ${x - l.side * 4},${l.y}`} />
                  <text x={x} y={l.y - 3} textAnchor={l.side > 0 ? 'start' : 'end'} className="viz-slice-label">
                    <tspan x={x}>{l.name}</tspan>
                    <tspan x={x} dy="1.2em" className="viz-slice-value">{`${format(l.value)} (${fmtNum(share(l.value))}%)`}</tspan>
                  </text>
                </g>
              );
            })}
            {centerValue !== undefined && <text x={cx} y={cy - 4} textAnchor="middle" className="viz-center-value">{centerValue}</text>}
            {centerLabel !== undefined && <text x={cx} y={cy + 16} textAnchor="middle" className="viz-center-label">{centerLabel}</text>}
          </svg>
        )}
      </div>
      {legend && <ChartLegend items={points.map((p) => ({ key: p.no, label: p.name, color: p.color }))} />}
      <Tip tip={tip} format={format} />
    </div>
  );
}

// ---------- Columns: grouped (BarChart_2D_Fix) or stacked (StackedBarChart_2D_Fix) ----------

// colorOfPoint (one series only): a colour per column instead of the colour of the series.
export function ColumnChart({ rows, mode = 'grouped', colorOf, colorOfPoint, format = defaultFormat, axisFormat, height = 250, onSelect, maxValue, valueLabels = 'auto', pointLabel = '' }) {
  const [ref, width] = useWidth();
  const [tip, showTip, hideTip] = useTip();
  const [hover, setHover] = useState(null);
  const { series, points, value } = useMemo(() => pivot(rows), [rows]);
  const stacked = mode === 'stacked';
  const colors = series.map((s, i) => colorFor(colorOf, s, i));
  const totals = points.map((p) => series.reduce((a, s) => a + value(s.no, p.no), 0));
  const peak = stacked ? Math.max(0, ...totals) : Math.max(0, ...points.flatMap((p) => series.map((s) => value(s.no, p.no))));
  const { top, ticks } = niceScale(maxValue ?? peak);
  const tickText = axisFormat || ((v) => fmtNum(v));

  const left = Math.max(28, ...ticks.map((t) => textWidth(tickText(t)) + 12));
  const plotW = Math.max(0, width - left - 8);
  const band = points.length ? plotW / points.length : 0;
  const labels = points.map((p) => shorten(p.name));
  const rotate = labels.some((l) => textWidth(l) > band * 0.92);
  const bottom = rotate ? Math.min(96, Math.max(...labels.map((l) => textWidth(l))) * 0.72 + 18) : 26;
  const plotH = height - 12 - bottom;
  const y = (v) => 12 + plotH - (top ? (v / top) * plotH : 0);
  const n = stacked ? 1 : Math.max(1, series.length);
  const barW = Math.max(3, Math.min(24, (band * 0.72 - (n - 1) * 2) / n));
  const groupW = n * barW + (n - 1) * 2;
  const showValues = valueLabels === true || (valueLabels === 'auto' && series.length === 1 && points.length <= 12 && barW >= 14);

  const pointTip = (e, p, activeSeries) => showTip(e, {
    title: p.name,
    lines: series.map((s, i) => ({ label: s.name || 'Giá trị', value: value(s.no, p.no), color: series.length > 1 ? colors[i] : null, active: activeSeries === s.no }))
      .concat(stacked && series.length > 1 ? [{ label: 'Tổng', value: series.reduce((a, s) => a + value(s.no, p.no), 0) }] : []),
    hint: onSelect ? 'Bấm để xem chi tiết' : ''
  });

  return (
    <div className="viz" ref={ref}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={pointLabel || 'Biểu đồ cột'}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - 8} y1={y(t)} y2={y(t)} className={t === 0 ? 'viz-baseline' : 'viz-gridline'} />
              <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="viz-tick">{tickText(t)}</text>
            </g>
          ))}
          {points.map((p, pi) => {
            const cx = left + band * pi + band / 2;
            const dim = hover && hover !== p.no;
            const fill = (si) => (colorOfPoint && series.length === 1 ? colorOfPoint(p, pi) : colors[si]);
            let acc = 0;
            return (
              <g key={p.no} opacity={dim ? 0.45 : 1}>
                {series.map((s, si) => {
                  const v = value(s.no, p.no);
                  if (stacked) {
                    const y0 = y(acc); acc += v; const y1 = y(acc);
                    const isTop = !series.slice(si + 1).some((s2) => value(s2.no, p.no) > 0);
                    const h = Math.max(0, y0 - y1 - (acc > v && v > 0 ? 2 : 0));
                    if (v <= 0 || h <= 0) return null;
                    const x = cx - barW / 2;
                    return isTop
                      ? <path key={s.no} d={columnPath(x, y1, barW, h)} fill={fill(si)} />
                      : <rect key={s.no} x={x} y={y1} width={barW} height={h} fill={fill(si)} />;
                  }
                  const x = cx - groupW / 2 + si * (barW + 2);
                  return <path key={s.no} d={columnPath(x, y(v), barW, y(0) - y(v))} fill={fill(si)} />;
                })}
                {showValues && (
                  <text x={cx} y={y(totals[pi]) - 6} textAnchor="middle" className="viz-value">{format(totals[pi])}</text>
                )}
                {/* Hit area bigger than the marks: the whole band of the point. */}
                <rect x={cx - band / 2} y={12} width={band} height={plotH} fill="transparent" className={onSelect ? 'viz-hit' : ''}
                  onMouseMove={(e) => { setHover(p.no); pointTip(e, p); }} onMouseLeave={() => { setHover(null); hideTip(); }}
                  onClick={onSelect ? () => onSelect({ point: p }) : undefined} />
                <text x={cx} y={12 + plotH + 16} textAnchor={rotate ? 'end' : 'middle'} className="viz-tick"
                  transform={rotate ? `rotate(-38 ${cx} ${12 + plotH + 16})` : undefined}>{labels[pi]}</text>
              </g>
            );
          })}
        </svg>
      )}
      <Tip tip={tip} format={format} />
    </div>
  );
}

// ---------- 100% stacked horizontal bars (StackedBarChart_Full) ----------

export function StackedShareBars({ rows, colorOf, format = defaultFormat, onSelect, maxHeight = 320 }) {
  const [tip, showTip, hideTip] = useTip();
  const { series, points, value } = useMemo(() => pivot(rows), [rows]);
  const colors = series.map((s, i) => colorFor(colorOf, s, i));
  return (
    <div className="viz viz-share" style={{ maxHeight }}>
      {points.length === 0 && <p className="ui-section-note">Không có dữ liệu.</p>}
      {points.map((p) => {
        const total = series.reduce((a, s) => a + value(s.no, p.no), 0);
        const parts = series.map((s, i) => ({ s, v: value(s.no, p.no), color: colors[i] })).filter((x) => x.v > 0);
        return (
          <div key={p.no} className={`viz-share-row ${onSelect ? 'viz-hit' : ''}`} onClick={onSelect ? () => onSelect({ point: p }) : undefined}
            onMouseMove={(e) => showTip(e, {
              title: p.name,
              lines: series.map((s, i) => ({ label: s.name, color: colors[i], text: `${format(value(s.no, p.no))} · ${fmtNum(total ? (value(s.no, p.no) / total) * 100 : 0)}%` })),
              hint: onSelect ? 'Bấm để xem chi tiết' : ''
            })}
            onMouseLeave={hideTip}>
            <span className="viz-share-label" title={p.name}>{p.name}</span>
            <span className="viz-share-track" role="img" aria-label={`${p.name}: ${parts.map((x) => `${t(x.s.name)} ${format(x.v)}`).join(', ')}`}>
              {parts.map((x) => <i key={x.s.no} style={{ flexGrow: x.v, background: x.color }} />)}
            </span>
            <span className="viz-share-total">{format(total)}</span>
          </div>
        );
      })}
      <Tip tip={tip} format={format} />
    </div>
  );
}

// ---------- Ranked horizontal bars: one value per row, the length against the largest (a list ordered by the page) ----------

// colorOf(point, index): a colour per row (else color for all).
export function RankBars({ rows, format = defaultFormat, onSelect, maxHeight = 320, color = SINGLE, colorOf, valueLabel = 'Giá trị' }) {
  const [tip, showTip, hideTip] = useTip();
  const { series, points, value } = useMemo(() => pivot(rows), [rows]);
  const items = points.map((p, i) => ({ ...p, v: series.reduce((a, s) => a + value(s.no, p.no), 0), color: colorOf ? colorOf(p, i) : color }));
  const max = Math.max(0, ...items.map((i) => i.v));
  return (
    <div className="viz viz-share" style={{ maxHeight }}>
      {items.length === 0 && <p className="ui-section-note">Không có dữ liệu.</p>}
      {items.map((p) => (
        <div key={p.no} className={`viz-share-row ${onSelect ? 'viz-hit' : ''}`} onClick={onSelect ? () => onSelect({ point: p }) : undefined}
          onMouseMove={(e) => showTip(e, { title: p.name, lines: [{ label: valueLabel, value: p.v, color: p.color }], hint: onSelect ? 'Bấm để xem chi tiết' : '' })}
          onMouseLeave={hideTip}>
          <span className="viz-share-label" title={p.name}>{p.name}</span>
          <span className="viz-share-track viz-rank-track" role="img" aria-label={`${p.name}: ${format(p.v)}`}>
            <i style={{ width: `${max ? (p.v / max) * 100 : 0}%`, background: p.color }} />
          </span>
          <span className="viz-share-total">{format(p.v)}</span>
        </div>
      ))}
      <Tip tip={tip} format={format} />
    </div>
  );
}

// ---------- Meter (server CPU / RAM / disk) ----------

// Severity carried by the fill (accent -> warning -> danger), with the figure and a word, never colour alone.
export function Meter({ label, value, warn = 75, danger = 90, hint }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const level = v >= danger ? 'danger' : v >= warn ? 'warning' : 'ok';
  const word = { ok: 'Bình thường', warning: 'Cao', danger: 'Quá tải' }[level];
  return (
    <div className={`viz-meter is-${level}`}>
      <div className="viz-meter-head">
        <span>{label}</span>
        <b>{fmtNum(v)}%</b>
      </div>
      <span className="viz-meter-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label}>
        <i style={{ width: `${v}%` }} />
      </span>
      <span className="viz-meter-foot">{level !== 'ok' && <em>{word}</em>}{hint}</span>
    </div>
  );
}
