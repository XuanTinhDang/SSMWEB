import Icon from '../../components/icons';
import ChartCard from '../../components/ChartCard';
import ReportDialog from '../../components/ReportDialog';
import { ColumnChart, DonutChart, RankBars, keyColor, legendOf } from '../../components/charts';
import { Field, PageHeader, Segmented, Tabs } from '../../components/ui';
import { fmtInt, fmtNum, fmtPct, fmtRange } from '../../components/format';
import { CHARTS, RANGES, bandColor, rowTone } from './DosingToleranceData';

export default function DosingTolerancePageView(props) {
  const {
    factory, range, onRange, applied, onApply, tab, onTab, groups, group, onGroup, tolerance, onTolerance,
    charts, views, onView, maximized, onMaximize, onSelect, detail, onCloseDetail, canPrint, exporting, onExport, onPrint
  } = props;
  const current = groups.find((g) => g.IdGroup === group);
  const groupName = current?.Name || '';
  const scales = current?.Scales?.length ? ` (${current.Scales.join(', ')})` : '';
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
    onMaximize: () => onMaximize(key),
    onSelect: (sel) => onSelect(key, sel),
    ...extra
  });
  const rowsOf = (key) => state(key).rows || [];
  const overall = rowsOf('overall');
  const hasMax = (keys) => keys.includes(maximized);

  // As the desktop: doughnut (DoughnutChart_2D_Fix), grouped bars (BarChart_2D_Fix: by range, by scale), stacked bars
  // (StackedBarChart_2D_Fix: in silo); the 12 months are stacked to 100% (shares of the bands), the raw materials ranked.
  const master = (
    <div className={`chart-grid ${hasMax(['overall', 'byRange', 'byYear', 'byCode']) ? 'has-max' : ''}`}>
      <ChartCard {...card('overall', { tableFormat: fmtInt, pointLabel: 'Khoảng dung sai' })}>
        <DonutChart rows={overall} colorOf={bandColor} format={fmtInt} onSelect={(sel) => onSelect('overall', sel)} />
      </ChartCard>

      <ChartCard {...card('byRange', {
        tableFormat: fmtInt, pointLabel: 'Khoảng dung sai', legend: legendOf(rowsOf('byRange')),
        tools: (
          <select value={tolerance} onChange={(e) => onTolerance(e.target.value)} aria-label="Khoảng dung sai">
            {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        ),
        onSelect: (sel) => onSelect('byRange', sel)
      })}>
        <ColumnChart rows={rowsOf('byRange')} format={fmtInt} axisFormat={fmtNum}
          onSelect={(sel) => onSelect('byRange', sel)} pointLabel={CHARTS.byRange.title} />
      </ChartCard>

      <ChartCard {...card('byYear', { tableFormat: fmtPct, pointLabel: 'Tháng', legend: legendOf(rowsOf('byYear'), bandColor) })}>
        <ColumnChart rows={rowsOf('byYear')} mode="stacked" colorOf={bandColor} format={fmtPct} axisFormat={fmtPct} maxValue={100}
          onSelect={(sel) => onSelect('byYear', sel)} pointLabel={CHARTS.byYear.title} />
      </ChartCard>

      <ChartCard {...card('byCode', { tableFormat: fmtInt, pointLabel: 'Mã nguyên liệu' })}>
        <RankBars rows={rowsOf('byCode')} format={fmtInt} colorOf={(p) => keyColor(p.no)} valueLabel="Số lần lệch > 10%"
          maxHeight={maximized === 'byCode' ? 2000 : 300} onSelect={(sel) => onSelect('byCode', sel)} />
      </ChartCard>
    </div>
  );

  const scale = (
    <>
      <div>
        <Segmented label="Nhóm cân" value={group} onChange={onGroup}
          options={groups.map((g) => ({ key: g.IdGroup, label: g.Name, icon: 'target' }))} />
      </div>
      <div className={`chart-grid ${hasMax(['byScale', 'inSilo']) ? 'has-max' : ''}`}>
        <ChartCard {...card('byScale', {
          title: `Dung sai theo cân · ${groupName}`, subtitle: `${CHARTS.byScale.note}${scales}`, className: 'span-2',
          tableFormat: fmtInt, pointLabel: 'Cân', legend: legendOf(rowsOf('byScale'), bandColor)
        })}>
          <ColumnChart rows={rowsOf('byScale')} colorOf={bandColor} format={fmtInt} axisFormat={fmtNum}
            onSelect={(sel) => onSelect('byScale', sel)} pointLabel={`Dung sai theo cân ${groupName}`} />
        </ChartCard>
        <ChartCard {...card('inSilo', {
          title: `Dung sai trong silo · ${groupName}`, className: 'span-2',
          tableFormat: fmtPct, pointLabel: 'Silo', legend: legendOf(rowsOf('inSilo'), bandColor)
        })}>
          <ColumnChart rows={rowsOf('inSilo')} mode="stacked" colorOf={bandColor} format={fmtPct} axisFormat={fmtPct} maxValue={100}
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
          subtitle={`${factory?.PlantName || ''} · ${fmtRange(applied)} · bấm vào biểu đồ để xem số liệu chi tiết`}
          actions={(
            <>
              <button type="button" className="ui-btn" onClick={onPrint} disabled={!canPrint || !groups.length}><Icon name="printer" size={16} />In báo cáo</button>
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
          <Tabs value={tab} onChange={onTab} tabs={[
            { key: 'master', label: 'Tổng quan', icon: 'chart' },
            { key: 'scale', label: 'Cân & Silo', icon: 'target' }
          ]} />
          {tab === 'master' ? master : scale}
        </div>
      </section>
      {detail && (
        <ReportDialog title={detail.title} subtitle={detail.subtitle} data={detail.data} loading={detail.loading} error={detail.error}
          rowClass={rowTone} canExport={canPrint} filename={`${factory?.PlantId} ${detail.subtitle}.csv`} onClose={onCloseDetail} />
      )}
    </div>
  );
}
