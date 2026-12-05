import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { FinancialSnapshot, LanguageCode, Organization } from '../types';
import { formatFullMoney, translations } from '../i18n';
import { isGuestDemoToken } from '../lib/guestDemoData';

interface Props {
  org: Organization;
  lang: LanguageCode;
  token: string;
  onSnapshotImported: (snapshot: FinancialSnapshot) => void;
}

export const ExcelImportPanel: React.FC<Props> = ({
  org,
  lang,
  token,
  onSnapshotImported,
}) => {
  const t = translations[lang];
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ snapshot: FinancialSnapshot; summary: string } | null>(null);

  const parseFile = async (file: File) => {
    setError(null);
    setResult(null);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const workbook = XLSX.read(buf, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        setError('Spreadsheet contains no sheets.');
        return;
      }
      const sheet = workbook.Sheets[firstSheet];
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (jsonRows.length === 0) {
        setError('Spreadsheet contains no data rows.');
        return;
      }
      setHeaders(Object.keys(jsonRows[0]));
      setRows(jsonRows.slice(0, 50));
    } catch {
      setError('Unable to read spreadsheet. Ensure it is a valid .xlsx, .xls, or .csv file.');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) parseFile(file);
  };

  const handleDownloadSample = () => {
    const sampleRows = [
      {
        Report_Date: new Date().toISOString().slice(0, 10),
        Cash_Balance: 16250000,
        Total_Sales_Revenue: 3780000,
        Operating_Expenses_Burn: 1120000,
        Net_Income: 1140000,
        Notes: 'Q4 Treasury & P&L Consolidation',
      },
      {
        Report_Date: '2026-10-01',
        Cash_Balance: 15100000,
        Total_Sales_Revenue: 3450000,
        Operating_Expenses_Burn: 1160000,
        Net_Income: 990000,
        Notes: 'Prior Month Baseline',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Financials');
    XLSX.writeFile(wb, `${org.name.replace(/\s+/g, '_')}_Financial_Report.xlsx`);
  };

  const handleIngest = async () => {
    if (rows.length === 0) return;

    if (isGuestDemoToken(token)) {
      const firstRow = rows[0] || {};
      const numFrom = (keys: string[], fallback: number) => {
        for (const k of keys) {
          const matched = Object.keys(firstRow).find((col) =>
            col.toLowerCase().includes(k.toLowerCase())
          );
          if (matched) {
            const val = Number(String(firstRow[matched]).replace(/[^0-9.-]/g, ''));
            if (Number.isFinite(val) && val !== 0) return val;
          }
        }
        return fallback;
      };
      const guestSnap: FinancialSnapshot = {
        id: `guest-import-${Date.now()}`,
        org_id: org.id,
        liquidity: numFrom(['cash', 'liquid', 'balance'], 5120000),
        monthly_revenue: numFrom(['rev', 'sales', 'income'], 1340000),
        net_profit: numFrom(['profit', 'net', 'ebitda'], 445000),
        burn_rate: numFrom(['burn', 'exp', 'cost'], 515000),
        recorded_date: new Date().toISOString().slice(0, 10),
      };
      const summary =
        lang === 'ar'
          ? `تم تحليل ${rows.length} صفوف محلياً في وضع المعاينة (${fileName}).`
          : lang === 'fr'
            ? `${rows.length} lignes mappées localement en mode aperçu (${fileName}).`
            : `Mapped ${rows.length} rows locally in Guest Preview Mode (${fileName}).`;
      setResult({ snapshot: guestSnap, summary });
      onSnapshotImported(guestSnap);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'import-financials',
          org_id: org.id,
          file_name: fileName,
          headers,
          rows,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'AI mapping failed.');
        setLoading(false);
        return;
      }
      if (data.snapshot) {
        setResult({ snapshot: data.snapshot, summary: data.mapping_summary || '' });
        onSnapshotImported(data.snapshot);
      }
    } catch {
      setError('Network error during spreadsheet AI mapping.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="sovereign-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">{t.importTitle}</h2>
            <p className="mt-1 text-xs text-slate-400">{t.importSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-cyan-300 hover:bg-white/10 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.importSampleBtn}</span>
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${
            dragging
              ? 'border-cyan-400 bg-cyan-500/10'
              : 'border-white/15 bg-[#070B14]/70 hover:border-cyan-500/50'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) parseFile(f);
            }}
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
            <Upload className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-200">{t.importDropLabel}</p>
          {fileName && (
            <div className="mt-2 inline-flex items-center gap-2 text-xs font-mono text-emerald-400">
              <FileSpreadsheet className="h-4 w-4" />
              <span>{fileName} · {rows.length} rows</span>
            </div>
          )}
        </div>

        {headers.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-300">{t.importPreviewTitle}</h3>
              <span className="font-mono text-xs text-slate-400">{headers.join(' · ')}</span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#070B14]">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    {headers.slice(0, 6).map((h) => (
                      <th key={h} className="px-3.5 py-2.5 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 4).map((row, idx) => (
                    <tr key={idx} className="border-b border-white/5 text-slate-200">
                      {headers.slice(0, 6).map((h) => (
                        <td key={h} className="px-3.5 py-2.5 font-mono whitespace-nowrap tabular-nums">
                          {String(row[h] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={handleIngest}
              disabled={loading}
              className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>{loading ? t.importParsing : t.importMappingBtn}</span>
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>{t.importSuccess}</span>
            </div>
            <p className="text-xs text-slate-300">{result.summary}</p>
            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4 font-mono text-xs tabular-nums">
              <div>
                <div className="text-slate-400">{t.availableLiquidity}</div>
                <div className="text-cyan-300 font-semibold">
                  {formatFullMoney(result.snapshot.liquidity, org.currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">{t.monthlyRevenue}</div>
                <div className="text-white font-semibold">
                  {formatFullMoney(result.snapshot.monthly_revenue, org.currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">{t.netProfit}</div>
                <div className="text-emerald-400 font-semibold">
                  {formatFullMoney(result.snapshot.net_profit, org.currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">{t.burnRate}</div>
                <div className="text-white font-semibold">
                  {formatFullMoney(result.snapshot.burn_rate, org.currency)}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
