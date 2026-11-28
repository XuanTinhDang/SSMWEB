import Icon from './icons';
import DataTable from './DataTable';
import { Loading, Modal } from './ui';
import { downloadCsv, fmtInt } from './format';

// Rows behind a point of a chart (FrmSSMDialogShowDataChart: the grid with the caption of the chart and its dates,
// "Export"). The API sends the columns with the rows, so the dialog has no column list of its own.
export default function ReportDialog({ title, subtitle, data, loading, error, rowClass, filename, canExport = true, onClose }) {
  const rows = data?.rows || [];
  return (
    <Modal title={title} subtitle={subtitle} size="xl" onClose={onClose} footer={(
      <>
        {data?.truncated && <span className="ui-muted" style={{ marginRight: 'auto', fontSize: 12 }}>{`Hiện ${fmtInt(rows.length)} dòng mới nhất trên ${fmtInt(data.total)} dòng.`}</span>}
        {canExport && (
          <button type="button" className="ui-btn" disabled={!rows.length} onClick={() => downloadCsv(filename || `${title}.csv`, data.columns, rows)}>
            <Icon name="excel" size={16} />Xuất Excel
          </button>
        )}
        <button type="button" className="ui-btn ui-btn-primary" onClick={onClose}>Đóng</button>
      </>
    )}>
      {error ? <div className="ui-alert ui-tone-danger"><Icon name="alert" size={16} />{error}</div>
        : loading || !data ? <Loading />
          : <DataTable columns={data.columns} rows={rows} rowClass={rowClass} maxHeight="calc(92vh - 210px)" pageSize={200} rowKey={(r, i) => i} />}
    </Modal>
  );
}
