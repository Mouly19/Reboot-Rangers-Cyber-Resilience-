import { ArrowRight, CheckCircle2, Lock, RefreshCw } from 'lucide-react';
import { StatusLabel } from '../components/StatusText';
import type { SystemState } from '../types';

const PIPELINE_STEPS = [
  { id: 'DETECT', label: '1. Detect' },
  { id: 'QUARANTINE', label: '2. Quarantine & Drain' },
  { id: 'REBUILD', label: '3. Rebuild Baseline' },
  { id: 'VALIDATE', label: '4. Validate Checks' },
  { id: 'RETURN_TO_SERVICE', label: '5. Return / Fail-Closed' },
];

export function RecoveryPage({
  state,
  onRunCycle,
}: {
  state: SystemState;
  onRunCycle: () => void;
}) {
  const remediatedOrActive = state.resources.filter(
    (r) => r.before_snapshot !== null || r.detection.compromised || r.escalated
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Automated Recovery Workflow
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Autonomous state machine executing quarantine, load balancer drain, baseline rebuild, mandatory validation, and fail-closed rollback.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunCycle}
          disabled={state.autonomous_running}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${state.autonomous_running ? 'animate-spin' : ''}`} />
          <span>{state.autonomous_running ? 'Healing Cycle Running...' : 'Run Autonomous Scan'}</span>
        </button>
      </div>

      {/* Pipeline Stage Tracker per Resource */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Live Autonomous Pipeline Executions
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Fail-closed policy active: unvalidated workloads never return to {state.load_balancer_pool}; retries capped at {state.rules.max_recovery_retries}.
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {remediatedOrActive.map((res) => {
            const stageIdx =
              res.pipeline_stage === 'DETECT'
                ? 0
                : res.pipeline_stage === 'QUARANTINE'
                  ? 1
                  : res.pipeline_stage === 'REBUILD'
                    ? 2
                    : res.pipeline_stage === 'VALIDATE'
                      ? 3
                      : 4;

            return (
              <div key={res.resource_id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-semibold text-slate-900">
                        {res.resource_id}
                      </span>
                      <StatusLabel status={res.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{res.event_note}</p>
                  </div>

                  <div className="flex items-center gap-5 text-xs font-mono tabular-nums text-slate-600">
                    <span>
                      Retries: {res.retry_count}/{res.max_retries}
                    </span>
                    <span>
                      ALB Pool: {res.in_load_balancer ? 'IN_POOL' : 'DRAINED'}
                    </span>
                  </div>
                </div>

                {/* 5-step progress track with directional connectors */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  {PIPELINE_STEPS.map((step, idx) => {
                    const isEscalatedStep = idx === 4 && res.escalated;
                    const completed = idx <= stageIdx;
                    return (
                      <div key={step.id} className="flex flex-1 items-center gap-2">
                        <div
                          className={`flex flex-1 items-center justify-between rounded-lg border px-3 py-2.5 text-xs ${
                            isEscalatedStep
                              ? 'border-red-200 bg-red-50 text-red-800 font-medium'
                              : completed
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 font-medium'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                          }`}
                        >
                          <span className="truncate">
                            {isEscalatedStep ? '5. Fail-Closed Isolated' : step.label}
                          </span>
                          {isEscalatedStep ? (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-red-700" />
                          ) : completed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          ) : null}
                        </div>
                        {idx < PIPELINE_STEPS.length - 1 && (
                          <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 sm:block" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {remediatedOrActive.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-500">
              All workloads are operating nominally at baseline.
            </div>
          )}
        </div>
      </div>

      {/* Action Catalogue from CSV */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Approved Mitigation Action Catalogue
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Loaded from <span className="font-mono">data/action_catalogue.csv</span>
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Action ID</th>
                <th className="px-4 py-3">Action Name</th>
                <th className="px-4 py-3">Trigger Condition</th>
                <th className="px-4 py-3">Auto Execute</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-5 py-3">Expected Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.action_catalogue.map((act) => (
                <tr key={act.action_id} className="hover:bg-slate-50/90 transition-colors">
                  <td className="px-5 py-3 font-mono text-xs font-medium text-slate-900">
                    {act.action_id}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-800">{act.action_name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {act.trigger_condition}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {act.auto_execute}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{act.risk_level}</td>
                  <td className="px-5 py-3 text-xs text-slate-600">{act.expected_result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
