import { CheckCircle2, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { StatusLabel, formatUtcTime } from '../components/StatusText';
import type { SystemState } from '../types';

export function SystemHealthPage({ state }: { state: SystemState }) {
  const comparedResources = state.resources.filter((r) => r.before_snapshot !== null);
  const failedRecoveries = state.resources.filter(
    (r) => r.escalated || (r.validation_results && !r.validation_results.passed)
  );

  const { security, efficiency } = state;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          System Health &amp; Control-Plane Security
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Before-and-after baseline verification, mandatory validation results, fail-closed isolation checks, and recovery engine integrity guarantees.
        </p>
      </div>

      {/* Control-Plane Security & Efficiency Verification */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Recovery Engine Hardening &amp; Compute Discipline
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div>
            <div className="font-medium text-slate-500">Baseline &amp; Rules Integrity</div>
            <div className="mt-1 font-mono font-semibold text-emerald-700">
              {security.policy_integrity.valid ? 'SHA-256 VERIFIED' : 'LOCKED (MISMATCH)'}
            </div>
            <div className="mt-0.5 font-mono text-slate-500">
              {security.policy_integrity.baseline_sha256}...
            </div>
          </div>

          <div>
            <div className="font-medium text-slate-500">Audit Log Hash Chain</div>
            <div className="mt-1 font-mono font-semibold text-emerald-700">
              {security.audit_integrity.valid ? 'INTACT' : 'BROKEN'} ({security.audit_integrity.verified_entries} entries)
            </div>
            <div className="mt-0.5 font-mono text-slate-500">
              Fail-closed: {security.fail_closed_mode ? 'ENABLED' : 'OFF'}
            </div>
          </div>

          <div>
            <div className="font-medium text-slate-500">OS Command Execution</div>
            <div className="mt-1 font-mono font-semibold text-emerald-700">
              {security.shell_execution_disabled ? 'DISABLED (ZERO SHELL)' : 'ACTIVE'}
            </div>
            <div className="mt-0.5 text-slate-500">
              Allowlisted workload IDs &amp; 16KB body cap
            </div>
          </div>

          <div>
            <div className="font-medium text-slate-500">AI Token Minimization</div>
            <div className="mt-1 font-mono font-semibold tabular-nums text-slate-900">
              {efficiency.ai_tokens_consumed} / {efficiency.ai_daily_token_budget} tokens
            </div>
            <div className="mt-0.5 text-slate-500">
              {efficiency.deterministic_resolutions} deterministic actions (0 tokens)
            </div>
          </div>
        </div>
      </div>

      {/* Failed Recovery / Fail-Closed Safety Proof */}
      {failedRecoveries.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-red-100 bg-red-50/60 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <Lock className="h-4 w-4 text-red-700" />
              <h2 className="text-base font-semibold text-red-900">
                Fail-Closed Isolation &amp; Failed Recovery Attempts
              </h2>
            </div>
            <span className="font-mono text-xs text-red-800">
              Unvalidated workloads remain blocked from load balancer
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {failedRecoveries.map((res) => (
              <div key={res.resource_id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {res.resource_id}
                    </span>
                    <StatusLabel status={res.status} />
                  </div>
                  <div className="font-mono text-xs tabular-nums text-red-700">
                    Retry Budget Exhausted: {res.retry_count}/{res.max_retries} · ALB:{' '}
                    {res.in_load_balancer ? 'ACTIVE' : 'REMOVED'}
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-700">{res.event_note}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Before vs After Comparison & Mandatory Validation Matrix */}
      <div className="space-y-6">
        {comparedResources.map((res) => {
          const before = res.before_snapshot!;
          const checks = res.validation_results?.checks;

          return (
            <div key={res.resource_id} className="rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="font-mono text-base font-semibold text-slate-900">
                      {res.resource_id}
                    </h2>
                    <StatusLabel status={res.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {res.service_name} · Captured before remediation at{' '}
                    <span className="font-mono">{formatUtcTime(before.captured_at)}</span>
                  </p>
                </div>

                {res.validation_results && (
                  <div
                    className={`font-mono text-xs font-semibold ${
                      res.validation_results.passed ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    Validation: {res.validation_results.passed ? '5/5 PASSED' : 'FAILED (FAIL-CLOSED)'}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500">
                      <th className="px-5 py-2.5 w-44">Attribute</th>
                      <th className="px-4 py-2.5">Before Remediation (Compromised)</th>
                      <th className="px-5 py-2.5">After Autonomous Workflow (Current)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono">
                    <tr>
                      <td className="px-5 py-2.5 font-sans font-medium text-slate-600">Image</td>
                      <td className="px-4 py-2.5 text-red-700">{before.image}</td>
                      <td className="px-5 py-2.5 text-emerald-700">{res.image}</td>
                    </tr>
                    <tr>
                      <td className="px-5 py-2.5 font-sans font-medium text-slate-600">
                        Config Hash
                      </td>
                      <td className="px-4 py-2.5 text-red-700 break-all">{before.config_hash}</td>
                      <td
                        className={`px-5 py-2.5 break-all ${
                          res.validation_results?.checks.config_hash_match
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {res.config_hash}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-2.5 font-sans font-medium text-slate-600">Open Ports</td>
                      <td className="px-4 py-2.5 text-red-700">
                        {before.open_ports.join(', ')}
                      </td>
                      <td className="px-5 py-2.5 text-emerald-700">
                        {res.open_ports.join(', ')}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-2.5 font-sans font-medium text-slate-600">Processes</td>
                      <td className="px-4 py-2.5 text-red-700">
                        {before.running_processes.join(', ')}
                      </td>
                      <td className="px-5 py-2.5 text-emerald-700">
                        {res.running_processes.join(', ')}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-5 py-2.5 font-sans font-medium text-slate-600">
                        Load Balancer Pool
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {before.in_load_balancer ? 'IN_POOL (EXPOSED)' : 'REMOVED'}
                      </td>
                      <td
                        className={`px-5 py-2.5 ${
                          res.in_load_balancer ? 'text-emerald-700' : 'text-red-700 font-semibold'
                        }`}
                      >
                        {res.in_load_balancer ? 'RESTORED_TO_POOL' : 'ISOLATED_OUT_OF_POOL'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {checks && (
                <div className="border-t border-slate-200 bg-slate-50/50 px-5 py-3.5">
                  <div className="text-xs font-medium text-slate-600 mb-2">
                    Mandatory Post-Rebuild Validation Checks
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    {Object.entries(checks).map(([checkName, ok]) => (
                      <div
                        key={checkName}
                        className="flex items-center gap-2 text-xs font-mono"
                      >
                        {ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-red-700" />
                        )}
                        <span className={ok ? 'text-slate-700' : 'font-semibold text-red-700'}>
                          {checkName}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
