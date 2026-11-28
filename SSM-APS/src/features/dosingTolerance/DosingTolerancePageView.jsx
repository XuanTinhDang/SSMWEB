import Icon from '../../components/icons';
import ChartCard from '../../components/ChartCard';
import ReportDialog from '../../components/ReportDialog';
import { ColumnChart, DonutChart, StackedShareBars, legendOf } from '../../components/charts';
import { Field, PageHeader, Segmented, Tabs } from '../../components/ui';
import { fmtDateTime, fmtInt, fmtNum, fmtPct, fmtRange } from '../../components/format';
import { CHARTS, RANGES, YEARS, bandColor, rowTone } from './DosingToleranceData';
import ssmLogo from '../../assets/ssm-247.png';

const pct1 = (v) => fmtPct(v, 1);
const pct2 = (v) => fmtPct(v, 2);

export default function DosingTolerancePageView(props) {
  const {
    factory, range, onRange, applied, onApply, tab, onTab, groups, group, onGroup, year, onYear, tolerance, onTolerance,
    charts, views, onView, maximized, onMaximize, onSelect, detail, onCloseDetail, canPrint, exporting, onExport, printing, onPrint
  } = props;
  const groupName = groups.find((g) => g.IdGroup === group)?.Name || '';
  const state = (key) => charts[key] || { loading: true };
  const card = (key, extra = {}) => ({
    title: extra.title || CHARTS[key].title,
    subtitle: extra.subtitle || CHARTS[key].note,
    rows: state(key).rows,
    loading: state(key).loading,
    error: state(key).error,
    view: views[key] || 'chart',
    onView: (v) => onView(key, v),
    maximized: maximized === key,
    onMaximize: printing ? undefined : () => onMaximize(key),
    onSelect: (sel) => onSelect(key, sel),
    ...extra
  });
  const overall = state('overall').rows || [];
  const total = overall.reduce((a, r) => a + Number(r.Value), 0);
  const inTolerance = Number(overall.find((r) => String(r.PointNo) === '1')?.Value || 0);
  const hasMax = (keys) => keys.includes(maximized);

  const master = (
    <div className={`chart-grid ${hasMax(['overall', 'byRange', 'byYear', 'byCode']) ? 'has-max' : ''}`}>
      <ChartCard {...card('overall', { tableFormat: fmtInt, pointLabel: 'Khoảng dung sai' })}>
        <DonutChart rows={overall} colorOf={bandColor} format={fmtInt}
          centerValue={total ? fmtPct((inTolerance / total) * 100, 1) : '—'} centerLabel="đạt ≤ 5%"
          onSelect={(sel) => onSelect('overall', sel)} />
      </ChartCard>

      <ChartCard {...card('byRange', {
        tableFormat: pct1, pointLabel: 'Khối lượng định mức', legend: legendOf(state('byRange').rows || [], bandColor),
        tools: (
          <select value={tolerance} onChange={(e) => onTolerance(e.target.value)} aria-label="Khoảng dung sai">
            {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        ),
        onSelect: (sel) => onSelect('byRange', sel)
      })}>
        <ColumnChart rows={state('byRange').rows || []} mode={tolerance ? 'grouped' : 'stacked'} colorOf={bandColor}
          format={pct1} axisFormat={(v) => `${fmtNum(v, 0)}%`} maxValue={tolerance ? undefined : 100}
          onSelect={(sel) => onSelect('byRange', sel)} pointLabel={CHARTS.byRange.title} />
      </ChartCard>

      <ChartCard {...card('byYear', {
        title: `Dung sai 12 tháng năm ${year}`, tableFormat: pct1, pointLabel: 'Tháng',
        tools: (
          <select value={year} onChange={(e) => onYear(Number(e.target.value))} aria-label="Năm">
            {YEARS.map((y) => <option key={y} value={y}>Năm {y}</option>)}
          </select>
        )
      })}>
        <ColumnChart rows={state('byYear').rows || []} format={pct1} axisFormat={(v) => `${fmtNum(v, 0)}%`} maxValue={100}
          onSelect={(sel) => onSelect('byYear', sel)} pointLabel={`Dung sai 12 tháng năm ${year}`} />
      </ChartCard>

      <ChartCard {...card('byCode', { tableFormat: fmtInt, pointLabel: 'Nguyên liệu', legend: legendOf(state('byCode').rows || [], bandColor) })}>
        <StackedShareBars rows={state('byCode').rows || []} colorOf={bandColor} format={fmtInt}
          maxHeight={maximized === 'byCode' || printing ? 2000 : 300} onSelect={(sel) => onSelect('byCode', sel)} />
      </ChartCard>
    </div>
  );

  const scale = (
    <>
      <div className="no-print">
        <Segmented label="Nhóm cân" value={group} onChange={onGroup}
          options={groups.map((g) => ({ key: g.IdGroup, label: g.Name, icon: 'target' }))} />
      </div>
      <div className={`chart-grid ${hasMax(['byScale', 'inSilo']) ? 'has-max' : ''}`}>
        <ChartCard {...card('byScale', { title: `Dung sai theo cân · ${groupName}`, tableFormat: pct2, pointLabel: 'Cân' })}>
          <ColumnChart rows={state('byScale').rows || []} format={pct2} axisFormat={(v) => `${fmtNum(v, 1)}%`}
            onSelect={(sel) => onSelect('byScale', sel)} pointLabel={`Dung sai theo cân ${groupName}`} />
        </ChartCard>
        <ChartCard {...card('inSilo', { title: `Dung sai trong silo · ${groupName}`, tableFormat: fmtInt, pointLabel: 'Silo', legend: legendOf(state('inSilo').rows || [], bandColor) })}>
          <ColumnChart rows={state('inSilo').rows || []} mode="stacked" colorOf={bandColor} format={fmtInt}
            onSelect={(sel) => onSelect('inSilo', sel)} pointLabel={`Dung sai trong silo ${groupName}`} />
        </ChartCard>
      </div>
    </>
  );

  return (
    <div className="ui-page">
      <section className="ui-panel">
        <PageHeader
          title="Dung sai định lượng"
          subtitle={`${factory?.PlantName || ''} · ${fmtRange(applied)} · bấm vào biểu đồ để xem các lần định lượng`}
          actions={(
            <>
              <button type="button" className="ui-btn" onClick={onPrint} disabled={!canPrint || printing}><Icon name="printer" size={16} />In báo cáo</button>
              <button type="button" className="ui-btn" onClick={onExport} disabled={!canPrint || exporting}>
                <Icon name={exporting ? 'refresh' : 'excel'} size={16} className={exporting ? 'spin' : ''} />Xuất Excel
              </button>
            </>
          )}
          toolbar={(
            <form className="filter-bar" onSubmit={(e) => { e.preventDefault(); onApply(); }}>
              <Field label="Từ ngày"><input type="date" value={range.from} max={range.to} onChange={(e) => onRange({ ...range, from: e.target.value })} /></Field>
              <Field label="Đến ngày"><input type="date" value={range.to} min={range.from} onChange={(e) => onRange({ ...range, to: e.target.value })} /></Field>
              <button type="submit" className="ui-btn ui-btn-primary"><Icon name="search" size={16} />Xem</button>
            </form>
          )}
        />
        <div className="page-body scroll">
          <div className="print-head">
            <div>
              <h1>BÁO CÁO DUNG SAI ĐỊNH LƯỢNG</h1>
              <p>{`${factory?.PlantName} (${factory?.PlantId}) · ${fmtRange(applied)} · In lúc ${fmtDateTime(new Date())}`}</p>
            </div>
            <img src={ssmLogo} alt="" />
          </div>
          <div className="no-print">
            <Tabs value={tab} onChange={onTab} tabs={[
              { key: 'master', label: 'Tổng quan', icon: 'chart' },
              { key: 'scale', label: 'Cân & Silo', icon: 'target' }
            ]} />
          </div>
          {(tab === 'master' || printing) && master}
          {(tab === 'scale' || printing) && scale}
        </div>
      </section>
      {detail && (
        <ReportDialog title={detail.title} subtitle={detail.subtitle} data={detail.data} loading={detail.loading} error={detail.error}
          rowClass={rowTone} canExport={canPrint} filename={`${factory?.PlantId} ${detail.subtitle}.csv`} onClose={onCloseDetail} />
      )}
    </div>
  );
}
