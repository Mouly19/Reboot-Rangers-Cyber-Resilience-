import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { StatusLabel, formatUtcTime } from '../components/StatusText';
import type { PageId, SystemState } from '../types';

export function OverviewPage({
  state,
  onNavigate,
}: {
  state: SystemState;
  onNavigate: (page: PageId) => void;
}) {
  const { summary, resources, audit_logs } = state;

  const total = Math.max(1, summary.total_servers);
  const steadyHealthy = Math.max(0, summary.healthy_servers - summary.recovered_servers);
  const recovered = summary.recovered_servers;
  const isolated = summary.isolated_servers;

  const healthyPct = Math.round((summary.healthy_servers / total) * 100);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  const steadyLen = (steadyHealthy / total) * circumference;
  const recoveredLen = (recovered / total) * circumference;
  const isolatedLen = (isolated / total) * circumference;

  const decoyCount = resources.filter((r) => r.detection.decoy_note !== null).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
            Overview Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Autonomous resilience posture for {state.organization} customer-order portal simulation ·{' '}
            <span className="font-mono text-slate-800">{state.simulation_id}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('sandbox')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <span>Open Upload &amp; Self-Test</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Hero Resilience Posture & Health Distribution */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.45fr_1fr] items-stretch">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
          <div>
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">
                Autonomous Self-Healing Pipeline
              </h2>
              <span className="font-mono text-xs text-slate-500">
                Last cycle: {formatUtcTime(state.last_cycle_at)}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 max-w-xl">
              Confirmed compromises and critical baseline drifts are isolated out of{' '}
              <span className="font-mono text-slate-800">{state.load_balancer_pool}</span>, rebuilt
              from <span className="font-mono text-slate-800">{state.baseline_version}</span>, and
              returned to service only when all 5 mandatory checks pass.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {[
              { step: '01', title: 'Detect', sub: 'Signature & drift' },
              { step: '02', title: 'Quarantine', sub: 'Drain from ALB' },
              { step: '03', title: 'Rebuild', sub: 'Clean baseline' },
              { step: '04', title: 'Validate', sub: '5/5 gate checks' },
              { step: '05', title: 'Decide', sub: 'Restore or lock' },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5"
              >
                <div className="font-mono text-[11px] font-medium text-blue-700">{item.step}</div>
                <div className="mt-0.5 text-xs font-semibold text-slate-900">{item.title}</div>
                <div className="mt-0.5 text-[11px] text-slate-500 truncate">{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-6 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span>
              <strong className="font-mono tabular-nums text-slate-900">
                {state.efficiency.deterministic_resolutions}
              </strong>{' '}
              deterministic resolutions (0 AI tokens)
            </span>
            <span>
              <strong className="font-mono tabular-nums text-slate-900">{decoyCount}</strong> benign
              CPU decoy preserved
            </span>
            <span>
              Policy lock:{' '}
              <strong className="font-mono text-emerald-700">
                {state.security.policy_integrity.valid ? 'SHA-256 verified' : 'Locked'}
              </strong>
            </span>
          </div>
        </div>

        {/* SVG Workload Health Distribution Card */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Pool Availability</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {summary.healthy_servers}/{summary.total_servers} active
            </span>
          </div>

          <div className="my-4 flex items-center gap-6">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth="12"
                />
                {steadyLen > 0 && (
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="#16a34a"
                    strokeWidth="12"
                    strokeDasharray={`${steadyLen} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {recoveredLen > 0 && (
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="12"
                    strokeDasharray={`${recoveredLen} ${circumference}`}
                    strokeDashoffset={-steadyLen}
                  />
                )}
                {isolatedLen > 0 && (
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="#dc2626"
                    strokeWidth="12"
                    strokeDasharray={`${isolatedLen} ${circumference}`}
                    strokeDashoffset={-(steadyLen + recoveredLen)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-xl font-semibold tabular-nums text-slate-900">
                  {healthyPct}%
                </span>
                <span className="text-[11px] text-slate-500">Serving</span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600 shrink-0" />
                  <span>Baseline Healthy</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {steadyHealthy}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-xs bg-blue-600 shrink-0" />
                  <span>Auto-Recovered</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {recovered}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-xs bg-red-600 shrink-0" />
                  <span>Fail-Closed Isolated</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900">
                  {isolated}
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Fail-closed guard active</span>
            <button
              type="button"
              onClick={() => onNavigate('health')}
              className="font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Verify Before / After →
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column Metric Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Workloads</span>
            <Server className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {summary.total_servers}
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full bg-slate-800" style={{ width: '100%' }} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Healthy &amp; Serving</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-emerald-700">
            {summary.healthy_servers}
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full bg-emerald-600"
              style={{ width: `${Math.round((summary.healthy_servers / total) * 100)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Auto-Recovered</span>
            <RefreshCw className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-blue-700">
            {summary.recovered_servers}
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full bg-blue-600"
              style={{ width: `${Math.round((summary.recovered_servers / total) * 100)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Isolated / Escalated</span>
            <Activity className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-red-700">
            {summary.isolated_servers}
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full bg-red-600"
              style={{ width: `${Math.round((summary.isolated_servers / total) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Load Balancer Pool & Resource Summary */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Workload &amp; Load Balancer Status
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Pool: <span className="font-mono text-slate-700">{state.load_balancer_pool}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              Baseline <span className="font-mono text-slate-700">{state.baseline_version}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('recovery')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            <span>Inspect recovery pipeline</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Resource</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Load Balancer</th>
                <th className="px-4 py-3">Pipeline Stage</th>
                <th className="px-4 py-3">CPU Load</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {resources.map((res) => (
                <tr key={res.resource_id} className="hover:bg-slate-50/90 transition-colors">
                  <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                    {res.resource_id}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-700">
                    <span>{res.service_name}</span>
                    {res.detection.decoy_note && (
                      <span className="ml-2 font-mono text-[11px] text-blue-700">
                        · Decoy Verified
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">{res.resource_type}</td>
                  <td className="px-4 py-3.5 text-xs">
                    {res.in_load_balancer ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Active in Pool</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>Drained / Isolated</span>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                    {res.pipeline_stage}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full ${
                            res.cpu_percent >= 80 ? 'bg-amber-600' : 'bg-blue-600'
                          }`}
                          style={{ width: `${Math.min(100, Math.round(res.cpu_percent))}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs tabular-nums text-slate-700 w-11 text-right">
                        {res.cpu_percent.toFixed(1)}%
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusLabel status={res.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Incidents & Autonomous Actions */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Autonomous Actions</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Latest detection, quarantine, baseline restoration, validation, and rollback decisions
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('audit')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            <span>View full audit log</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-5 py-3">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {audit_logs.slice(0, 8).map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/90 transition-colors">
                  <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                    {formatUtcTime(entry.timestamp)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900">
                    {entry.resource_id}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{entry.stage}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-800">
                    {entry.action_taken}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-700">{entry.result}</td>
                </tr>
              ))}
              {audit_logs.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-xs text-slate-500">
                    No autonomous events recorded yet. Run an autonomous cycle to populate history.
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
