import { t } from '../i18n';

// Every figure of the application is rounded to DECIMALS decimals (2), on the pages and in the CSV files: counts stay
// whole (12.222), the others show at most 2 decimals (72,07%, 0,04%, 920,4 kg). One rule for all the data: the pages
// and the columns do not choose their decimals.
export const DECIMALS = 2;
const numberFormat = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: DECIMALS });
export const roundValue = (value) => Math.round(Number(value) * 10 ** DECIMALS) / 10 ** DECIMALS;

const isBlank = (value) => value === null || value === undefined || value === '';

// Numbers as the grids of the desktop (Untils.SetGridColumnIsNumber): grouped, 0..2 decimals.
export const fmtNum = (value) => (isBlank(value) || Number.isNaN(Number(value)) ? '—' : numberFormat.format(Number(value)));
export const fmtInt = (value) => fmtNum(value);
export const fmtPct = (value) => (isBlank(value) ? '—' : `${fmtNum(value)}%`);

// Compact figures for axis ticks and stat tiles: 1.284 / 12,9 N / 4,2 Tr.
export function fmtCompact(value) {
  const n = Number(value) || 0;
  const abs = Math.abs(n);
  if (abs >= 1e6) return `${fmtNum(n / 1e6)} Tr`;
  if (abs >= 1e4) return `${fmtNum(n / 1e3)} N`;
  return fmtNum(n);
}

const two = (n) => String(n).padStart(2, '0');
const toDate = (value) => {
  if (isBlank(value)) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function fmtDate(value) {
  const d = toDate(value);
  return d ? `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}` : '—';
}

// Untils.SetGridColumnDateTimeEdit_24H: dd/MM/yyyy HH:mm:ss (seconds only when asked).
export function fmtDateTime(value, seconds = false) {
  const d = toDate(value);
  if (!d) return '—';
  return `${fmtDate(d)} ${two(d.getHours())}:${two(d.getMinutes())}${seconds ? `:${two(d.getSeconds())}` : ''}`;
}

export function fmtTime(value) {
  const d = toDate(value);
  return d ? `${two(d.getHours())}:${two(d.getMinutes())}` : '—';
}

// Minutes as "1 giờ 25 phút" / "25 phút".
export function fmtMinutes(minutes) {
  if (isBlank(minutes)) return '—';
  const m = Math.max(0, Math.round(Number(minutes)));
  const h = Math.floor(m / 60);
  if (h >= 24) return `${Math.floor(h / 24)} ngày ${h % 24} giờ`;
  return h ? `${h} giờ ${m % 60} phút` : `${m} phút`;
}

export function fmtAgo(value, now = new Date()) {
  const d = toDate(value);
  if (!d) return '—';
  return `${fmtMinutes((now - d) / 60000)} trước`;
}

// Date -> 'YYYY-MM-DD' (local) for <input type="date"> and the query of the API.
export function toInputDate(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export const daysAgo = (n, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() - n); return d; };
export const monthsAgo = (n, from = new Date()) => { const d = new Date(from); d.setMonth(d.getMonth() - n); return d; };
// coreBase.Components.GetBeginOfMonth / GetEndOfMonth.
export const beginOfMonth = (date = new Date()) => new Date(date.getFullYear(), date.getMonth(), 1);
export const endOfMonth = (date = new Date()) => new Date(date.getFullYear(), date.getMonth() + 1, 0);

// Quick choices of a date range (one row above the page, as the dashboards of CMMS / SWS).
export const RANGE_PRESETS = [
  { key: 'today', label: 'Hôm nay', range: () => ({ from: toInputDate(), to: toInputDate() }) },
  { key: '7d', label: '7 ngày', range: () => ({ from: toInputDate(daysAgo(6)), to: toInputDate() }) },
  { key: 'month', label: 'Tháng này', range: () => ({ from: toInputDate(beginOfMonth()), to: toInputDate() }) },
  { key: 'last-month', label: 'Tháng trước', range: () => ({ from: toInputDate(beginOfMonth(monthsAgo(1))), to: toInputDate(endOfMonth(monthsAgo(1))) }) },
  { key: '30d', label: '30 ngày', range: () => ({ from: toInputDate(monthsAgo(1)), to: toInputDate() }) }
];
export const presetOf = (range) => RANGE_PRESETS.find((p) => { const r = p.range(); return r.from === range.from && r.to === range.to; })?.key || '';

export const fmtRange = (range) => (range.from === range.to ? fmtDate(range.from) : `${fmtDate(range.from)} – ${fmtDate(range.to)}`);

// A value of a column, as text for a cell or a CSV file (columns: { key, type }).
export function formatValue(value, column = {}) {
  switch (column.type) {
    case 'int': return fmtInt(value);
    case 'num': return fmtNum(value);
    case 'pct': return fmtPct(value);
    case 'date': return fmtDate(value);
    case 'datetime': return fmtDateTime(value, column.seconds);
    case 'bool': return Number(value) ? 'Có' : 'Không';
    case 'minutes': return fmtMinutes(value);
    default: return isBlank(value) ? '—' : String(value);
  }
}

// Rows -> CSV file download (UTF-8 with BOM so Excel shows Vietnamese correctly), as Untils.ExportData.
export function downloadCsv(filename, columns, rows) {
  const escape = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // In the language of the page: headers and texts of the interface (data unchanged, t() leaves it).
  const text = (v) => (typeof v === 'string' ? t(v) : v);
  const cell = (c, row) => {
    if (c.csv) return c.csv(row);
    const value = row[c.key];
    if (value === null || value === undefined) return '';
    if (['int', 'num', 'pct'].includes(c.type)) return Number.isNaN(Number(value)) ? value : roundValue(value); // numbers (2 decimals): Excel computes with them
    if (['date', 'datetime', 'bool', 'minutes'].includes(c.type)) return formatValue(value, c);
    return value;
  };
  const lines = [columns.map((c) => escape(text(c.label))).join(',')];
  rows.forEach((row) => lines.push(columns.map((c) => escape(text(cell(c, row)))).join(',')));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = t(filename);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Tone of a status badge (ui.css .ui-tone-*).
export const TONES = ['info', 'success', 'warning', 'danger', 'neutral', 'violet'];
