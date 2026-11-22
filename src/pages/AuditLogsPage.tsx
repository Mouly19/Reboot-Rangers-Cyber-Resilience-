import { useState } from 'react';
import { CheckCircle2, Download, Search, ShieldAlert } from 'lucide-react';
import { formatUtcTime } from '../components/StatusText';
import type { SystemState } from '../types';

const STAGES = [
  'ALL',
  'DETECTION',
  'QUARANTINE',
  'REBUILD',
  'VALIDATION',
  'RETURN_TO_SERVICE',
  'ROLLBACK',
  'SECURITY',
] as const;

export function AuditLogsPage({ state }: { state: SystemState }) {
  const [stageFilter, setStageFilter] = useState<(typeof STAGES)[number]>('ALL');
  const [search, setSearch] = useState('');

  const filtered = state.audit_logs.filter((entry) => {
    if (stageFilter !== 'ALL' && entry.stage !== stageFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.resource_id.toLowerCase().includes(q) ||
      entry.action_taken.toLowerCase().includes(q) ||
      entry.trigger_reason.toLowerCase().includes(q) ||
      entry.result.toLowerCase().includes(q) ||
      entry.rollback_decision.toLowerCase().includes(q)
    );
  });

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reboot-rangers-audit-trail-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chain = state.security.audit_integrity;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Audit Logs &amp; Rollback History
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tamper-evident SHA-256 hash-chained log persisted to{' '}
            <span className="font-mono">logs/audit.log</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadJson}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Audit JSON</span>
        </button>
      </div>

      {/* Hash Chain Integrity Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex items-center gap-2.5 text-xs">
          {chain.valid ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          ) : (
            <ShieldAlert className="h-4 w-4 text-red-700" />
          )}
          <span className="font-medium text-slate-900">
            Audit Hash Chain: {chain.valid ? 'Verified Intact' : 'Tampering Detected'}
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-slate-600">
            {chain.verified_entries} chained entries
          </span>
        </div>
        <div className="font-mono text-xs text-slate-500">
          Head Digest: <span className="text-slate-800">{chain.head_hash.slice(0, 20)}...</span>
        </div>
      </div>

      {/* Stage Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {STAGES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                stageFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'ALL' ? 'All Stages' : st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search resource, trigger, action..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Audit Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Trigger Reason</th>
                <th className="px-4 py-3">Action Performed</th>
                <th className="px-4 py-3">Result</th>
                <th className="px-4 py-3">Rollback Decision</th>
                <th className="px-5 py-3">Entry Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/80 align-top">
                  <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                    {formatUtcTime(entry.timestamp)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                    {entry.resource_id}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {entry.stage}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                    {entry.trigger_reason}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-800 whitespace-nowrap">
                    {entry.action_taken}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono text-xs whitespace-nowrap ${
                      entry.result.includes('FAIL') || entry.result.includes('ISOLATED')
                        ? 'font-semibold text-red-700'
                        : entry.result.includes('PASS') || entry.result.includes('REGISTERED')
                          ? 'font-medium text-emerald-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {entry.result}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {entry.rollback_decision}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {entry.entry_hash ? entry.entry_hash.slice(0, 12) : '—'}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-xs text-slate-500">
                    No audit entries match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
