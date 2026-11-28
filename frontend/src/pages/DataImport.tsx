import { useState } from 'react';
import { AxiosError } from 'axios';
import { previewImportFile, processImportFile } from '../services/api';

const fields = [
  { id: 'date', label: 'Date', required: true, match: /date/ },
  { id: 'amount', label: 'Amount', required: true, match: /amount|value/ },
  { id: 'type', label: 'Type', required: true, match: /type/ },
  { id: 'description', label: 'Description', match: /desc|particulars/ },
  { id: 'category', label: 'Category', match: /category/ },
  { id: 'vendor_customer', label: 'Vendor or customer', match: /vendor|client|customer|payee/ },
  { id: 'payment_method', label: 'Payment method', match: /payment/ },
  { id: 'department', label: 'Department', match: /department/ },
];
const panel = 'rounded-xl border border-slate-200 bg-white p-4 sm:p-6';
const button = 'rounded-md bg-brand-800 px-4 py-2 text-sm font-medium text-white hover:bg-brand-900 disabled:opacity-50';

interface Preview {
  filename: string;
  columns: string[];
  total_rows: number;
  preview: Record<string, unknown>[];
}

interface ImportReport {
  total_rows: number;
  imported_count: number;
  duplicates_skipped: number;
  duplicate_rows: number[];
  error_count: number;
  errors: string[];
}

export function DataImport() {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<Preview>();
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [report, setReport] = useState<ImportReport>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function showError(reason: unknown, fallback: string) {
    const detail = reason instanceof AxiosError ? reason.response?.data?.detail : undefined;
    setError(typeof detail === 'string' ? detail : fallback);
  }

  async function loadPreview(selected: File) {
    setLoading(true);
    setError('');
    setPreview(undefined);
    setReport(undefined);
    try {
      const result: Preview = await previewImportFile(selected);
      setFile(selected);
      setPreview(result);
      setMapping(Object.fromEntries(fields.map(({ id, match }) => [
        id, result.columns.find(column => match.test(column.toLowerCase())) ?? '',
      ])));
    } catch (reason) {
      setFile(undefined);
      showError(reason, 'Could not preview the file.');
    } finally {
      setLoading(false);
    }
  }

  async function importTransactions() {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      setReport(await processImportFile(file, mapping));
    } catch (reason) {
      showError(reason, 'Could not import transactions. Check the mapping and retry.');
    } finally {
      setLoading(false);
    }
  }

  const mapped = Object.values(mapping).filter(Boolean);
  const duplicateMapping = new Set(mapped).size !== mapped.length;
  const ready = !duplicateMapping && fields.every(field => !field.required || mapping[field.id]);

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6 lg:p-8">
      <section className={panel}>
        <label className="block text-sm font-semibold" htmlFor="transaction-file">Choose a sample CSV or XLSX file</label>
        <p className="my-2 text-sm text-slate-600">Include a date in YYYY-MM-DD format, a positive amount, and a type of Income or Expense for each transaction.</p>
        <input key={report ? 'next' : 'current'} id="transaction-file" type="file" accept=".csv,.xlsx" disabled={loading}
          className="block max-w-full text-sm file:mr-2 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-3 file:py-2"
          onChange={event => { const selected = event.target.files?.[0]; if (selected) void loadPreview(selected); }} />
      </section>

      {loading && <p role="status" className="text-sm text-slate-600">Processing file…</p>}
      {error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}

      {preview && !report && <section className={panel}>
        <h2 className="break-all text-lg font-semibold">{preview.filename}</h2>
        <p className="mt-1 text-sm text-slate-600">{preview.total_rows} rows · Preview shows up to five</p>
        {preview.total_rows > 0 ? <>
          <div className="my-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50"><tr>{preview.columns.map(column => <th key={column} className="whitespace-nowrap p-2">{column}</th>)}</tr></thead>
              <tbody>{preview.preview.map((row, index) => <tr key={index} className="border-b border-slate-100">
                {preview.columns.map(column => <td key={column} className="whitespace-nowrap p-2">{String(row[column] ?? '')}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
          <h3 className="font-semibold">Map file columns</h3>
          <div className="my-3 grid gap-3 sm:grid-cols-2">
            {fields.map(field => <label className="block min-w-0 text-sm" key={field.id}>
              {field.label}{field.required && ' (required)'}
              <select value={mapping[field.id] ?? ''} disabled={loading}
                className="mt-1 block w-full rounded-md border border-slate-200 bg-white p-2"
                onChange={event => setMapping({ ...mapping, [field.id]: event.target.value })}>
                <option value="">Unmapped</option>
                {preview.columns.map(column => <option key={column} value={column}>{column}</option>)}
              </select>
            </label>)}
          </div>
          {duplicateMapping && <p className="mb-3 text-sm text-slate-700">Map each field to a different column.</p>}
          <button className={button} disabled={loading || !ready} onClick={importTransactions}>Import transactions</button>
        </> : <p className="mt-3 text-sm">Choose a file with at least one data row.</p>}
      </section>}

      {report && <section className={panel} aria-labelledby="import-report">
        <h2 id="import-report" className="text-lg font-semibold">Import report</h2>
        <p className="mt-1 text-sm text-slate-600">{report.total_rows} rows checked</p>
        <dl className="my-4 grid gap-2 text-sm sm:grid-cols-3">
          {[['Imported', report.imported_count], ['Duplicates skipped', report.duplicates_skipped], ['Invalid', report.error_count]].map(([label, count]) =>
            <div key={label} className="rounded-md bg-slate-50 p-3"><dt>{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{count}</dd></div>
          )}
        </dl>
        {report.errors.length > 0 && <div className="mt-4 text-sm">
          <h3 className="font-semibold">Rows to correct before re-uploading</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">{report.errors.map(message => <li key={message}>{message}</li>)}</ul>
          {report.error_count > report.errors.length && <p className="mt-2 text-slate-600">Showing the first {report.errors.length} issues.</p>}
        </div>}
        {report.duplicate_rows?.length > 0 && <p className="mt-4 text-sm text-slate-600">Duplicate rows (up to 20) · {report.duplicate_rows.join(', ')}</p>}
      </section>}
    </div>
  );
}
