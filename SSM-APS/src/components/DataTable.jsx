import { useEffect, useMemo, useState } from 'react';
import Icon from './icons';
import { Pager } from './ui';
import { fmtInt, fmtNum, formatValue } from './format';

// Grid of the desktop (GridControl: row indicator with the row number, BestFitColumns, footer with the count and the
// sums, read only) as a table. columns: { key, label, type, digits, render(row), className, total: 'sum' | fn(rows),
// sortable (default true), hint }. type = text | code | wrap | int | num | pct | date | datetime | bool | minutes.
const NUMERIC = new Set(['int', 'num', 'pct', 'minutes']);

const cellClass = (c) => [
  NUMERIC.has(c.type) ? 'num' : '',
  c.type === 'code' ? 'ui-code' : '',
  c.type === 'wrap' ? 'wrap' : '',
  c.className || ''
].filter(Boolean).join(' ');

function compare(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined || a === '') return 1;
  if (b === null || b === undefined || b === '') return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const da = Date.parse(a); const db = Date.parse(b);
  if (typeof a === 'string' && /^\d{4}-\d\d-\d\d/.test(a) && !Number.isNaN(da) && !Number.isNaN(db)) return da - db;
  return String(a).localeCompare(String(b), 'vi', { numeric: true, sensitivity: 'base' });
}

export default function DataTable({
  columns, rows, rowKey = (r, i) => r.IdRow ?? i, selected, onRowClick, rowClass, empty = 'Không có dữ liệu.',
  footer = true, pageSize = 0, indicator = true, maxHeight, caption, stickyFirst = false, startIndex = 0
}) {
  const [sort, setSort] = useState(null); // { key, dir: 1 | -1 }
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [rows]);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    return [...rows].sort((a, b) => compare(a[sort.key], b[sort.key]) * sort.dir);
  }, [rows, sort]);
  const shown = pageSize ? sorted.slice((page - 1) * pageSize, page * pageSize) : sorted;
  const offset = pageSize ? (page - 1) * pageSize : startIndex; // startIndex: rows paged by the API

  const toggleSort = (c) => {
    if (c.sortable === false || !c.key) return;
    setSort((s) => (s?.key !== c.key ? { key: c.key, dir: 1 } : s.dir === 1 ? { key: c.key, dir: -1 } : null));
  };
  const totalOf = (c) => {
    if (typeof c.total === 'function') return c.total(rows);
    const sum = rows.reduce((acc, r) => acc + (Number(r[c.key]) || 0), 0);
    return c.type === 'int' ? fmtInt(sum) : fmtNum(sum, c.digits ?? 2);
  };

  return (
    <div className="ui-grid">
      <div className={`ui-table-wrap ${stickyFirst ? 'sticky-first' : ''}`} style={maxHeight ? { maxHeight, flex: 'none' } : undefined}>
        <table className="ui-table">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {indicator && <th className="ui-row-no" aria-label="STT">#</th>}
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const sortable = c.sortable !== false && c.key;
                return (
                  <th key={c.key || c.label} className={`${cellClass({ ...c, className: '' })} ${sortable ? 'sortable' : ''}`} title={c.hint}
                    aria-sort={active ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}
                    onClick={sortable ? () => toggleSort(c) : undefined}>
                    <span className="th-inner">
                      {c.label}
                      {active && <Icon name="chevronDown" size={13} strokeWidth={2.4} className={sort.dir === 1 ? 'sort-asc' : ''} />}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr><td colSpan={columns.length + (indicator ? 1 : 0)} className="ui-empty">{empty}</td></tr>
            )}
            {shown.map((row, i) => {
              const key = rowKey(row, offset + i);
              const isSelected = selected !== undefined && selected !== null && key === selected;
              return (
                <tr key={key} className={[onRowClick ? 'clickable' : '', isSelected ? 'selected' : '', rowClass?.(row) || ''].filter(Boolean).join(' ')}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(row); } : undefined}
                  tabIndex={onRowClick ? 0 : undefined} aria-selected={onRowClick ? isSelected : undefined}>
                  {indicator && <td className="ui-row-no">{offset + i + 1}</td>}
                  {columns.map((c) => (
                    <td key={c.key || c.label} className={cellClass(c)}>{c.render ? c.render(row) : formatValue(row[c.key], c)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {footer && rows.length > 0 && (
            <tfoot>
              <tr>
                {indicator && <td className="ui-row-no" />}
                {columns.map((c, i) => (
                  <td key={c.key || c.label} className={cellClass(c)}>
                    {c.total ? totalOf(c) : i === 0 ? `${fmtInt(rows.length)} dòng` : ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {pageSize > 0 && rows.length > pageSize && <Pager page={page} pageSize={pageSize} total={rows.length} onPage={setPage} />}
    </div>
  );
}
