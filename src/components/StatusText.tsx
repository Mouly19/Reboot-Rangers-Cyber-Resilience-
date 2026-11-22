import { AlertTriangle, CheckCircle2, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import type { ResourceRecord } from '../types';

export function StatusLabel({ status }: { status: ResourceRecord['status'] }) {
  switch (status) {
    case 'HEALTHY':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Healthy</span>
        </span>
      );
    case 'QUARANTINED':
    case 'REBUILDING':
    case 'VALIDATING':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          <span>
            {status === 'QUARANTINED'
              ? 'Quarantined'
              : status === 'REBUILDING'
                ? 'Rebuilding'
                : 'Validating'}
          </span>
        </span>
      );
    case 'DRIFTED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Drifted</span>
        </span>
      );
    case 'COMPROMISED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Compromised</span>
        </span>
      );
    case 'ESCALATED_ISOLATED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>Escalated · Isolated</span>
        </span>
      );
  }
}

export function SeverityText({ severity }: { severity: string }) {
  if (severity === 'CRITICAL') {
    return <span className="text-xs font-semibold text-red-700 whitespace-nowrap">Critical</span>;
  }
  if (severity === 'HIGH') {
    return <span className="text-xs font-semibold text-amber-700 whitespace-nowrap">High</span>;
  }
  if (severity === 'MEDIUM') {
    return <span className="text-xs font-medium text-amber-700 whitespace-nowrap">Medium</span>;
  }
  return <span className="text-xs font-medium text-slate-500 whitespace-nowrap">None</span>;
}

export function formatUtcTime(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}
