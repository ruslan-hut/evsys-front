/**
 * logTime makes a log record's time readable by Date in every browser. Records
 * carry "YYYY-MM-DD HH:mm:ss" or, in newer payment records, "DD-MM-YYYY
 * HH:mm:ss"; both become "YYYY-MM-DDTHH:mm:ss" (Safari rejects the space).
 * ISO strings pass through unchanged.
 */
export function logTime(s: string | null | undefined): string {
  if (!s) return '';
  return s.replace(/^(\d{2})-(\d{2})-(\d{4}) /, '$3-$2-$1T').replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T');
}

/** logDay is the record's date part, for comparing against a YYYY-MM-DD period. */
export function logDay(s: string | null | undefined): string {
  return logTime(s).slice(0, 10);
}

/** isFaultText flags a log line that reports an error or a fault. */
export function isFaultText(text: string | null | undefined): boolean {
  const t = (text ?? '').toLowerCase();
  return t.includes('error') || t.includes('fault');
}

/** csvCell quotes a value when it holds a comma, quote or line break. */
export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** downloadCsv saves rows as a CSV file. */
export function downloadCsv(filename: string, header: readonly string[], rows: readonly unknown[][]): void {
  const csv = [header.join(','), ...rows.map(r => r.map(csvCell).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
