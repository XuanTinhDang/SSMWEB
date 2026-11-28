import Icon from './icons';
import { Loading } from './ui';
import { ChartLegend, ChartTable } from './charts';

// Chart panel of the dashboards: GroupControl of the desktop with its "Maximize / Restore" header button (Zooming),
// plus the switch chart / table (every chart has its table view) and the legend of the series.
export default function ChartCard({
  title, subtitle, tools, loading, error, rows, legend = [], view = 'chart', onView, maximized, onMaximize, tableFormat,
  pointLabel, onSelect, className = '', children
}) {
  return (
    <section className={`chart-card ${maximized ? 'maximized' : ''} ${className}`} aria-busy={loading || undefined}>
      <div className="chart-card-head">
        <div>
          <h2 className="chart-card-title">{title}</h2>
          {subtitle && <p className="chart-card-sub">{subtitle}</p>}
        </div>
        <div className="chart-card-tools">
          {tools}
          {onView && (
            <button type="button" className={`icon-btn ${view === 'table' ? 'active' : ''}`} onClick={() => onView(view === 'table' ? 'chart' : 'table')}
              title={view === 'table' ? 'Xem biểu đồ' : 'Xem dạng bảng'} aria-label={view === 'table' ? 'Xem biểu đồ' : 'Xem dạng bảng'}>
              <Icon name={view === 'table' ? 'chart' : 'table'} size={15} />
            </button>
          )}
          {onMaximize && (
            <button type="button" className={`icon-btn ${maximized ? 'active' : ''}`} onClick={onMaximize}
              title={maximized ? 'Thu nhỏ' : 'Phóng to'} aria-label={maximized ? 'Thu nhỏ' : 'Phóng to'}>
              <Icon name={maximized ? 'minimize' : 'maximize'} size={15} />
            </button>
          )}
        </div>
      </div>
      {error ? <div className="ui-alert ui-tone-danger"><Icon name="alert" size={16} />{error}</div>
        : loading && !rows ? <Loading />
          : (
            <>
              {view === 'chart' && <ChartLegend items={legend} />}
              {view === 'table' ? <ChartTable rows={rows || []} format={tableFormat} pointLabel={pointLabel} onSelect={onSelect} /> : children}
            </>
          )}
    </section>
  );
}
