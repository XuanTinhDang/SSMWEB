// Printed report of "Dung sai định lượng", as rptSSMToleranceReport of the desktop (A4 portrait, Tahoma): the company of
// the factory (StCompanyInformation, logo of the group) and the title, then
//   - the bands (table + doughnut, DosingToleranceChart),
//   - by dosing weight (bars + table, DosingToleranceByRangeDosing),
//   - the last 12 months (stacked bars + table, DosingToleranceByYear),
//   - every scale of every group (doughnut + table), then its silos (stacked bars by 12 silos + table)
//     (DosingToleranceByScale_Master),
//   - dosings over 10% by raw material (bars + the batches, DosingToleranceByCode),
// and on each page "Ngày in" / "Trang x/y" (PageFooter). As the desktop (ShowPreviewDialog) the pages are shown first;
// "In" prints them. The pages are cut here: every block is measured, a table goes on with its header repeated.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../../components/icons';
import { ChartLegend, ColumnChart, DonutChart, keyColor, legendOf, pivot } from '../../components/charts';
import { fmtDate, fmtDateTime, fmtInt, fmtNum, fmtPct } from '../../components/format';
import { bandColor, bandLabel, bandNo, chartRows, getChart, getCompanyInfo, getReport } from './DosingToleranceData';
import logoDH from '../../assets/logo-dh.jpg';
import ssmLogo from '../../assets/ssm-247.png';

const SILOS_PER_CHART = 12; // the desktop cuts the silos of a scale by 10 (SplitByPointNo)
const CHART_HEIGHT = 250;

// The requests, a few at a time; each answer or error is kept (a part that fails prints its error, the others print).
async function runAll(tasks, onStep, limit = 4) {
  const keys = Object.keys(tasks);
  const out = {};
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < keys.length) {
      const key = keys[next];
      next += 1;
      try { out[key] = { value: await tasks[key]() }; } catch (err) { out[key] = { error: err.message }; }
      done += 1;
      onStep(done, keys.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, keys.length) }, worker));
  return out;
}

// Texts of FORMAT() of SQL Server (en-US) in the tables of the report -> the figures of the page (2 decimals).
const sqlNumber = (s) => Number(String(s).replace(/,/g, ''));
function sqlText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return fmtNum(value);
  const s = String(value).trim();
  let m = /^(-?[\d,]*\.?\d+)\s*%\s*\(([\d,]+)\)$/.exec(s); // "97.22 % (135826)"
  if (m) return `${fmtPct(sqlNumber(m[1]))} (${fmtInt(sqlNumber(m[2]))})`;
  m = /^(-?[\d,]*\.?\d+)\s*%$/.exec(s); // "0.83%"
  if (m) return fmtPct(sqlNumber(m[1]));
  return /^-?[\d,]*\.?\d+$/.test(s) ? fmtNum(sqlNumber(s)) : s;
}
const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const monthCaption = (key) => { const m = /^([A-Za-z]{3})-(\d{4})$/.exec(key); return m && MONTHS[m[1]] ? `${String(MONTHS[m[1]]).padStart(2, '0')}/${m[2]}` : key; };
const swatch = (color) => <i className="rpt-swatch" style={{ background: color }} />;

// The blocks of the report, in the order of the desktop. A block: head | title | note | bands | chart | thead | row.
// "keep": stays on the page of the next block (a title with its chart, a table header with its first row).
function buildBlocks({ data, groups, range }) {
  const blocks = [];
  const period = `(${fmtDate(range.from)} - ${fmtDate(range.to)})`;
  const value = (key) => data[key]?.value;
  const error = (key) => data[key]?.error;
  const title = (text) => blocks.push({ type: 'title', text, keep: true });
  const note = (text, tone = '') => blocks.push({ type: 'note', text, tone });
  let tableId = 0;
  const table = (columns, rows, total) => {
    tableId += 1;
    const head = blocks.length;
    blocks.push({ type: 'thead', id: tableId, columns, keep: true });
    rows.forEach((row, i) => blocks.push({ type: 'row', head, columns, row, index: i + 1 }));
    if (total) blocks.push({ type: 'row', head, columns, row: total, total: true });
  };
  const columnsChart = (rows, props) => blocks.push({ type: 'chart', rows, props });

  blocks.push({ type: 'head' });

  // Dung sai định lượng: the bands (usp_SSMGetDosingToleranceDashboard @Option = 1).
  title(`Dung sai định lượng ${period}`);
  if (error('overall')) note(error('overall'), 'danger');
  else blocks.push({ type: 'bands', rows: chartRows('overall', value('overall')) });

  // By dosing weight (@Option = 4): bars, then bands x weights.
  title(`Dung sai theo khoảng định lượng ${period}`);
  if (error('range')) note(error('range'), 'danger');
  else {
    const rows = chartRows('byRange', value('range'));
    columnsChart(rows, { format: fmtInt, axisFormat: fmtNum, legend: legendOf(rows) });
    const { series, points, value: at } = pivot(rows);
    table(
      [{ key: 'no', label: 'STT', width: '7%', align: 'center' }, { key: 'band', label: 'Khoảng dung sai', width: '21%' },
        ...series.map((s) => ({ key: s.no, label: s.name, align: 'right' }))],
      points.map((p) => ({ band: p.name, ...Object.fromEntries(series.map((s) => [s.no, fmtInt(at(s.no, p.no))])) })),
      { band: 'Tổng', ...Object.fromEntries(series.map((s) => [s.no, fmtInt(points.reduce((a, p) => a + at(s.no, p.no), 0))])) }
    );
  }

  // The last 12 months (@Option = 5; usp_SSMGetDosingToleranceReport @Option = 5: "x % (n)" per month, then "Total:").
  title('Dung sai 12 tháng gần nhất');
  if (error('year')) note(error('year'), 'danger');
  else {
    const rows = chartRows('byYear', value('year'));
    columnsChart(rows, { mode: 'stacked', colorOf: bandColor, format: fmtPct, axisFormat: fmtPct, maxValue: 100, legend: legendOf(rows, bandColor) });
  }
  const yearTable = value('yearTable');
  if (!data.yearTable) note('Đang tải bảng số liệu 12 tháng (thủ tục chạy lâu, có thể vài phút)...');
  else if (error('yearTable')) note(error('yearTable'), 'danger');
  else if (yearTable?.rows?.length) {
    const [first, ...months] = yearTable.columns.map((c) => c.key);
    const body = yearTable.rows.filter((r) => !/^total/i.test(String(r[first]).trim()));
    const totals = yearTable.rows.find((r) => /^total/i.test(String(r[first]).trim()));
    table(
      [{ key: 'band', label: 'Khoảng dung sai', width: '13%' }, ...months.map((m) => ({ key: m, label: monthCaption(m), align: 'right', wrap: true }))],
      body.map((r) => ({ band: bandLabel('', r[first]), ...Object.fromEntries(months.map((m) => [m, sqlText(r[m])])) })),
      totals && { band: 'Tổng số lần', ...Object.fromEntries(months.map((m) => [m, sqlText(totals[m])])) }
    );
  }

  // Every scale of every group: its bands (@Option = 2, @Para1 = the scale), then its silos (@Option = 3).
  groups.forEach((g) => (g.Scales || []).forEach((scale) => {
    const label = `${g.Name} · ${scale}`;
    const scaleRows = chartRows('overall', value(`scale|${scale}`) || []);
    const hasBands = scaleRows.some((r) => Number(r.Value) > 0);
    title(`Dung sai theo cân · ${label} ${period}${hasBands || error(`scale|${scale}`) ? '' : ' · Không có dữ liệu'}`);
    if (error(`scale|${scale}`)) note(error(`scale|${scale}`), 'danger');
    else if (hasBands) blocks.push({ type: 'bands', rows: scaleRows });

    const siloRows = chartRows('inSilo', value(`silo|${scale}`) || []);
    const siloTable = value(`siloTable|${scale}`);
    if (!siloRows.length && !siloTable?.rows?.length && !error(`silo|${scale}`)) return;
    title(`Dung sai trong silo · ${label} ${period}`);
    if (error(`silo|${scale}`)) note(error(`silo|${scale}`), 'danger');
    const silos = [...new Set(siloRows.map((r) => r.PointNo))];
    for (let i = 0; i < silos.length; i += SILOS_PER_CHART) {
      const part = new Set(silos.slice(i, i + SILOS_PER_CHART));
      const rows = siloRows.filter((r) => part.has(r.PointNo));
      columnsChart(rows, { mode: 'stacked', colorOf: bandColor, format: fmtPct, axisFormat: fmtPct, maxValue: 100, legend: legendOf(siloRows, bandColor), height: 210 });
    }
    if (error(`siloTable|${scale}`)) note(error(`siloTable|${scale}`), 'danger');
    else if (siloTable?.rows?.length) {
      const keys = siloTable.columns.map((c) => c.key);
      const bands = keys.filter((k) => bandNo({ name: k }));
      table(
        [{ key: 'no', label: 'STT', width: '6%', align: 'center' }, { key: 'Silo', label: 'Silo', width: '12%' },
          ...bands.map((k) => ({ key: k, label: bandLabel('', k), align: 'right' })), ...(keys.includes('Percent') ? [{ key: 'Percent', label: 'Vượt 5%', width: '9%', align: 'right' }] : [])],
        siloTable.rows.map((r) => ({ ...Object.fromEntries(keys.map((k) => [k, k === 'Silo' ? r[k] : sqlText(r[k])])) }))
      );
    }
  }));

  // Dosings over 10% by raw material (@Option = 6), then the batches (usp_SSMGetDosingToleranceReport @Option = 6).
  title(`Số lần lệch quá 10% theo mã nguyên liệu ${period}`);
  if (error('code')) note(error('code'), 'danger');
  else {
    const rows = chartRows('byCode', value('code'));
    if (rows.length) columnsChart(rows, { format: fmtInt, axisFormat: fmtNum, legend: [], colorOfPoint: (p) => keyColor(p.no) });
    else note('Không có lần định lượng nào lệch quá 10%.');
  }
  const codeTable = value('codeTable');
  if (error('codeTable')) note(error('codeTable'), 'danger');
  else if (codeTable?.rows?.length) {
    table(
      [{ key: 'no', label: 'STT', width: '6%', align: 'center' }, { key: 'Plan', label: 'Lệnh / lô', width: '13%' }, { key: 'Code', label: 'Thành phẩm', width: '11%' },
        { key: 'Name', label: 'Tên thành phẩm' }, { key: 'Value', label: 'Số lần', width: '8%', align: 'right' },
        { key: 'DateStart', label: 'Bắt đầu', width: '14%', align: 'center' }, { key: 'DateFinish', label: 'Kết thúc', width: '14%', align: 'center' }],
      codeTable.rows.map((r) => ({ Plan: r.Plan, Code: r.Code, Name: r.Name, Value: fmtInt(r.Value), DateStart: fmtDateTime(r.DateStart), DateFinish: fmtDateTime(r.DateFinish) })),
      { Name: 'Tổng', Value: fmtInt(codeTable.rows.reduce((a, r) => a + (Number(r.Value) || 0), 0)) }
    );
  }
  return blocks;
}

function Colgroup({ columns }) {
  return <colgroup>{columns.map((c) => <col key={c.key} style={c.width ? { width: c.width } : undefined} />)}</colgroup>;
}

// The bands of the factory or of a scale: the table (Tolerance / Times / Percent + Total) and the doughnut.
function Bands({ rows }) {
  const total = rows.reduce((a, r) => a + Number(r.Value), 0);
  return (
    <div className="rpt-bands">
      <table className="rpt-table">
        <colgroup><col style={{ width: '12%' }} /><col /><col style={{ width: '22%' }} /><col style={{ width: '20%' }} /></colgroup>
        <thead><tr><th>STT</th><th>Khoảng dung sai</th><th>Số lần</th><th>Tỷ lệ</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.PointNo}>
              <td className="center">{i + 1}</td>
              <td>{swatch(bandColor({ no: r.PointNo, name: r.PointName }))}{r.PointName}</td>
              <td className="num">{fmtInt(r.Value)}</td>
              <td className="num">{fmtPct(total ? (Number(r.Value) / total) * 100 : 0)}</td>
            </tr>
          ))}
          <tr className="rpt-total"><td /><td>Tổng</td><td className="num">{fmtInt(total)}</td><td className="num">{fmtPct(total ? 100 : 0)}</td></tr>
        </tbody>
      </table>
      <div className="rpt-donut">
        <DonutChart rows={rows} colorOf={bandColor} format={fmtInt} height={176} legend={false} />
      </div>
    </div>
  );
}

function Block({ block, company, factory, range }) {
  switch (block.type) {
    case 'head': return (
      <header className="rpt-head">
        <div className="rpt-company">
          <img src={factory?.Groups === 'DH' ? logoDH : ssmLogo} alt="" />
          <div>
            <strong>{company?.Name || factory?.PlantName}</strong>
            {company?.Address && <span>Địa chỉ: {company.Address}</span>}
            {(company?.PhoneNo || company?.FaxNo) && <span>{company.PhoneNo && <>Điện thoại: {company.PhoneNo}</>}{company.PhoneNo && company.FaxNo && ' · '}{company.FaxNo && <>Fax: {company.FaxNo}</>}</span>}
            {(company?.EMail || company?.HomePage) && <span>{company.EMail && <>Email: {company.EMail}</>}{company.EMail && company.HomePage && ' · '}{company.HomePage && <>Website: {company.HomePage}</>}</span>}
          </div>
        </div>
        <h1>BÁO CÁO DUNG SAI ĐỊNH LƯỢNG</h1>
        <p>Từ ngày {fmtDate(range.from)} đến ngày {fmtDate(range.to)} · {factory?.PlantName} ({factory?.PlantId})</p>
      </header>
    );
    case 'title': return <h2 className="rpt-title">{block.text}</h2>;
    case 'note': return <p className={`rpt-note ${block.tone ? `is-${block.tone}` : ''}`}>{block.text}</p>;
    case 'bands': return <Bands rows={block.rows} />;
    case 'chart': {
      const { legend = [], height = CHART_HEIGHT, ...props } = block.props;
      return (
        <div className="rpt-chart" style={{ height: height + 30 }}>
          <div className="rpt-legend"><ChartLegend items={legend} /></div>
          <ColumnChart rows={block.rows} height={height} {...props} />
        </div>
      );
    }
    case 'thead': return (
      <table className="rpt-table"><Colgroup columns={block.columns} />
        <thead><tr>{block.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
      </table>
    );
    case 'row': return (
      <table className={`rpt-table rpt-row ${block.total ? 'rpt-total' : ''}`}><Colgroup columns={block.columns} />
        <tbody><tr>{block.columns.map((c) => (
          <td key={c.key} className={`${c.align === 'right' ? 'num' : c.align === 'center' ? 'center' : ''} ${c.wrap ? 'wrap' : ''}`}>
            {c.key === 'no' ? (block.total ? '' : block.index) : block.row[c.key] ?? ''}
          </td>
        ))}</tr></tbody>
      </table>
    );
    default: return null;
  }
}

// Blocks -> pages: a block goes to the next page when it does not fit (with the block it keeps), a table row that
// starts a page gets the header of its table again.
function paginate(blocks, heights, limit) {
  const pages = [];
  let page = [];
  let used = 0;
  const close = () => { if (page.length) pages.push(page); page = []; used = 0; };
  blocks.forEach((b, i) => {
    let need = heights[i];
    if (b.keep && i + 1 < blocks.length) {
      need += heights[i + 1];
      if (blocks[i + 1].keep && i + 2 < blocks.length) need += heights[i + 2];
    }
    if (page.length && used + Math.min(need, limit) > limit) close();
    if (b.type === 'row' && page.length === 0) { page.push(b.head); used += heights[b.head]; }
    page.push(i);
    used += heights[i];
  });
  close();
  return pages;
}

export default function DosingToleranceReport({ factory, range, groups, onClose }) {
  const [state, setState] = useState({ loading: true, done: 0, total: 0, data: null });
  // The table of the 12 months (usp_SSMGetDosingToleranceReport @Option = 5) takes from 25 s to minutes: the pages are
  // shown without it, then laid out again when it comes; "In" waits for it.
  const [yearTable, setYearTable] = useState(null);
  const [layout, setLayout] = useState({ blocks: null, pages: null });
  const [printedAt] = useState(() => new Date());
  const measureRef = useRef(null);

  // All the figures of the report, as the desktop reads them for its sub-reports; the table of the 12 months last (run
  // with the others, it slows them all down: the database computes 12 months of dosings).
  useEffect(() => {
    let alive = true;
    const q = { from: range.from, to: range.to };
    const tasks = {
      company: getCompanyInfo,
      overall: () => getChart(1, q),
      range: () => getChart(4, q),
      year: () => getChart(5, {}),
      code: () => getChart(6, q),
      codeTable: () => getReport(6, q)
    };
    groups.forEach((g) => (g.Scales || []).forEach((scale) => {
      tasks[`scale|${scale}`] = () => getChart(2, { ...q, para1: scale });
      tasks[`silo|${scale}`] = () => getChart(3, { ...q, para1: scale, para2: g.IdGroup });
      tasks[`siloTable|${scale}`] = () => getReport(3, { ...q, para1: scale });
    }));
    runAll(tasks, (done, total) => { if (alive) setState((s) => ({ ...s, done, total })); })
      .then((data) => {
        if (!alive) return null;
        setState((s) => ({ ...s, loading: false, data }));
        return getReport(5, q).then((value) => ({ value }), (err) => ({ error: err.message }));
      })
      .then((table) => { if (alive && table) setYearTable(table); });
    return () => { alive = false; };
  }, [range.from, range.to, groups]);

  const blocks = useMemo(
    () => (state.data ? buildBlocks({ data: { ...state.data, yearTable }, groups, range }) : null),
    [state.data, yearTable, groups, range]
  );
  const company = state.data?.company?.value;
  const measuring = blocks && layout.blocks !== blocks;
  const { pages } = layout;
  const complete = Boolean(pages && !measuring && yearTable);

  // Measure every block at the width of the page, then cut the pages (after the fonts are loaded). The pages already
  // shown stay until the new ones are ready.
  useLayoutEffect(() => {
    if (!blocks) return undefined;
    let cancelled = false;
    (document.fonts?.ready || Promise.resolve()).then(() => requestAnimationFrame(() => {
      const root = measureRef.current;
      if (cancelled || !root) return;
      const limit = root.querySelector('.rpt-probe .rpt-body').clientHeight - 6; // printed pages are 0.5 mm shorter
      const heights = [...root.querySelectorAll('.rpt-flow > .rpt-block')].map((el) => el.getBoundingClientRect().height);
      setLayout({ blocks, pages: paginate(blocks, heights, limit) });
    }));
    return () => { cancelled = true; };
  }, [blocks]);
  const shown = layout.blocks;

  // While the preview is open, printing (button or Ctrl+P) prints the pages only.
  useEffect(() => {
    document.body.classList.add('rpt-printing');
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.classList.remove('rpt-printing'); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  const footer = (p, n) => (
    <footer className="rpt-foot">
      <span>Ngày in: {fmtDateTime(printedAt)}</span>
      <span>{factory?.PlantId}</span>
      <span>Trang {p}/{n}</span>
    </footer>
  );

  return createPortal(
    <div className="rpt-preview" role="dialog" aria-modal="true" aria-label="Xem trước bản in">
      <div className="rpt-toolbar">
        <Icon name="printer" size={18} />
        <h2>Xem trước bản in · Dung sai định lượng</h2>
        <span className="rpt-info">
          {state.loading ? <>Đang tải số liệu {state.done}/{state.total || '…'}</>
            : !pages ? 'Đang dàn trang...'
              : <>{pages.length} trang · A4 dọc{!yearTable && <> · đang chờ bảng 12 tháng</>}</>}
        </span>
        <button type="button" className="ui-btn ui-btn-primary" disabled={!complete} onClick={() => window.print()}
          title={complete ? undefined : 'Chờ tải đủ số liệu'}><Icon name="printer" size={16} />In</button>
        <button type="button" className="ui-btn" onClick={onClose}><Icon name="x" size={16} />Đóng</button>
      </div>
      <div className="rpt-scroll">
        {!pages && (
          <div className="rpt-wait"><span className="ui-spinner" />{state.loading ? <>Đang tải số liệu báo cáo {state.done}/{state.total || '…'}</> : 'Đang dàn trang...'}</div>
        )}
        {pages && (
          <div className="rpt-pages">
            {pages.map((items, p) => (
              <section className="rpt-page" key={p}>
                <div className="rpt-body">
                  {items.map((i, k) => <div className="rpt-block" key={k}><Block block={shown[i]} company={company} factory={factory} range={range} /></div>)}
                </div>
                {footer(p + 1, pages.length)}
              </section>
            ))}
          </div>
        )}
      </div>
      {measuring && (
        <div className="rpt-measure" ref={measureRef} aria-hidden="true">
          <section className="rpt-page rpt-probe"><div className="rpt-body" />{footer(1, 1)}</section>
          <div className="rpt-flow">
            {blocks.map((b, i) => <div className="rpt-block" key={i}><Block block={b} company={company} factory={factory} range={range} /></div>)}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
