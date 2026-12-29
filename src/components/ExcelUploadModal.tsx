import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import { downloadExcelTemplate, type ParsedResult } from '../lib/excelParsers';

interface ExcelUploadModalProps<T extends Record<string, any>> {
  open: boolean;
  title: string;
  subtitle: string;
  templateFilename: string;
  templateSheetName: string;
  templateHeaders: string[];
  templateSampleRow: unknown[];
  preferredSheetHints?: string[];
  previewColumns: Array<{ key: keyof T; label: string }>;
  parseSheet: (rows: Record<string, unknown>[], sheetName: string) => ParsedResult<T>;
  allowMultiSheetImport?: boolean;
  multiSheetFilter?: (sheetName: string) => boolean;
  onImport: (records: T[]) => Promise<void>;
  onClose: () => void;
}

export function ExcelUploadModal<T extends Record<string, any>>({
  open,
  title,
  subtitle,
  templateFilename,
  templateSheetName,
  templateHeaders,
  templateSampleRow,
  preferredSheetHints = [],
  previewColumns,
  parseSheet,
  allowMultiSheetImport = false,
  multiSheetFilter,
  onImport,
  onClose,
}: ExcelUploadModalProps<T>) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [fileName, setFileName] = useState('');
  const [selectedSheet, setSelectedSheet] = useState('');
  const [importAllMatching, setImportAllMatching] = useState(allowMultiSheetImport);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const reset = () => {
    setWorkbook(null);
    setFileName('');
    setSelectedSheet('');
    setError('');
    setProgress(0);
    setImporting(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const loadFile = async (file: File) => {
    setError('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      if (!wb.SheetNames.length) {
        setError('No worksheets found inside this file.');
        return;
      }
      setWorkbook(wb);
      setFileName(file.name);
      const hintMatch = wb.SheetNames.find((sn) =>
        preferredSheetHints.some((h) => sn.toLowerCase().includes(h.toLowerCase())),
      );
      setSelectedSheet(hintMatch || wb.SheetNames[0]);
    } catch {
      setError('Could not read file. Upload a valid .xlsx, .xls, or .csv spreadsheet.');
    }
  };

  const parsed: ParsedResult<T> = useMemo(() => {
    if (!workbook) return { valid: [], skipped: 0 };
    if (allowMultiSheetImport && importAllMatching && multiSheetFilter) {
      const valid: T[] = [];
      let skipped = 0;
      workbook.SheetNames.filter(multiSheetFilter).forEach((sn) => {
        const ws = workbook.Sheets[sn];
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        const res = parseSheet(json, sn);
        valid.push(...res.valid);
        skipped += res.skipped;
      });
      return { valid, skipped };
    }
    if (!selectedSheet || !workbook.Sheets[selectedSheet]) return { valid: [], skipped: 0 };
    const ws = workbook.Sheets[selectedSheet];
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    return parseSheet(json, selectedSheet);
  }, [workbook, selectedSheet, allowMultiSheetImport, importAllMatching, multiSheetFilter, parseSheet]);

  const handleConfirmImport = async () => {
    if (parsed.valid.length === 0) return;
    setImporting(true);
    setProgress(25);
    try {
      await onImport(parsed.valid);
      setProgress(100);
      setTimeout(() => {
        handleClose();
      }, 300);
    } catch {
      setError('Import failed. Verify your permissions and try again.');
      setImporting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 bg-[#0B192C] px-6 py-4 text-white">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            <p className="mt-0.5 text-xs text-slate-300">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Close upload modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="hsse-scroll flex-1 space-y-5 overflow-y-auto p-6 text-xs">
          {/* Template download + Drop zone */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="text-slate-600">
              Need the exact column format? Download the ready-to-use Excel template first.
            </div>
            <button
              type="button"
              onClick={() =>
                downloadExcelTemplate(
                  templateFilename,
                  templateSheetName,
                  templateHeaders,
                  templateSampleRow,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Download Template
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void loadFile(f);
            }}
            className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors ${
              dragging ? 'border-[#0284C7] bg-sky-50/60' : 'border-slate-300 bg-slate-50/50'
            }`}
          >
            <FileSpreadsheet className="h-9 w-9 text-[#0284C7]" />
            <p className="mt-2 text-sm font-medium text-slate-900">
              {fileName || 'Drag and drop your Excel (.xlsx, .xls, .csv) file here'}
            </p>
            <p className="mt-1 text-slate-500">
              Columns map automatically and required formulas calculate before import.
            </p>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-4 py-2 font-medium text-white hover:bg-[#0369A1]"
            >
              <Upload className="h-3.5 w-3.5" />
              Browse Spreadsheet
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void loadFile(f);
              }}
            />
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-800">
              {error}
            </div>
          )}

          {workbook && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  {allowMultiSheetImport && multiSheetFilter && (
                    <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={importAllMatching}
                        onChange={(e) => setImportAllMatching(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Auto-import all matching domain sheets
                    </label>
                  )}
                  {(!allowMultiSheetImport || !importAllMatching) && (
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-700">Worksheet:</span>
                      <select
                        value={selectedSheet}
                        onChange={(e) => setSelectedSheet(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                      >
                        {workbook.SheetNames.map((sn) => (
                          <option key={sn} value={sn}>
                            {sn}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-4 font-data">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {parsed.valid.length} valid
                  </span>
                  <span className="text-slate-500">{parsed.skipped} skipped</span>
                </div>
              </div>

              {parsed.valid.length > 0 && (
                <div className="hsse-scroll max-h-64 overflow-auto rounded-md border border-slate-200">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 bg-slate-50 font-semibold text-slate-600">
                      <tr className="border-b border-slate-200">
                        {previewColumns.map((col) => (
                          <th key={String(col.key)} className="whitespace-nowrap px-3 py-2">
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsed.valid.slice(0, 12).map((row, idx) => (
                        <tr key={idx}>
                          {previewColumns.map((col) => (
                            <td
                              key={String(col.key)}
                              className="max-w-[180px] truncate px-3 py-1.5 text-slate-700"
                            >
                              {String(row[col.key] ?? '—')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {importing && (
                <div className="space-y-1">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-[#0284C7] transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Batch-writing {parsed.valid.length} records to database...
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || parsed.valid.length === 0}
            onClick={() => void handleConfirmImport()}
            className="rounded-md bg-[#0284C7] px-4 py-2 text-xs font-medium text-white hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {importing
              ? 'Importing...'
              : `Import All to Database (${parsed.valid.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
