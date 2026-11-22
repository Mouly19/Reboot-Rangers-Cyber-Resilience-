import { useState } from 'react';
import { CheckCircle2, Cpu, ShieldAlert } from 'lucide-react';
import { SeverityText, StatusLabel } from '../components/StatusText';
import type {
  DetectionFinding,
  IncidentBriefResult,
  ResourceRecord,
  SystemState,
} from '../types';

function evaluateSnapshotFindings(
  res: ResourceRecord,
  state: SystemState
): DetectionFinding[] {
  const snap = res.before_snapshot;
  const expected = state.baseline[res.resource_id];
  if (!snap || !expected) return res.detection.findings;

  const list: DetectionFinding[] = [];
  const badPorts = snap.open_ports.filter((p) => !expected.allowed_ports.includes(p));
  if (badPorts.length > 0) {
    list.push({
      type: 'unauthorized_port',
      severity: 'HIGH',
      detail: `Unauthorized open ports: ${badPorts.join(', ')}`,
    });
  }
  const badProcs = snap.running_processes.filter((p) => !expected.allowed_processes.includes(p));
  if (badProcs.length > 0) {
    list.push({
      type: 'unauthorized_process',
      severity: 'CRITICAL',
      detail: `Unauthorized processes: ${badProcs.join(', ')}`,
    });
  }
  if (snap.image !== expected.approved_image) {
    list.push({
      type: 'outdated_image',
      severity: 'MEDIUM',
      detail: `Outdated image ${snap.image} (baseline ${expected.approved_image})`,
    });
  }
  if (snap.config_hash !== expected.approved_config_hash) {
    list.push({
      type: 'config_hash_mismatch',
      severity: 'HIGH',
      detail: `Config hash deviated from ${expected.approved_config_hash.slice(0, 20)}...`,
    });
  }
  const badHealth = Object.entries(snap.health_checks).filter(([, v]) => v !== 'PASS');
  if (badHealth.length > 0) {
    list.push({
      type: 'health_check_failure',
      severity: 'HIGH',
      detail: `Failing probes: ${badHealth.map(([k, v]) => `${k}:${v}`).join(', ')}`,
    });
  }
  return list;
}

export function ThreatDetectionPage({ state }: { state: SystemState }) {
  const [briefs, setBriefs] = useState<Record<string, IncidentBriefResult>>({});
  const [briefLoading, setBriefLoading] = useState<Record<string, boolean>>({});
  const [briefError, setBriefError] = useState<Record<string, string>>({});

  const compromisedOrHistorical = state.resources.filter(
    (r) => r.detection.compromised || r.before_snapshot !== null
  );
  const decoyWorkloads = state.resources.filter((r) => r.detection.decoy_note !== null);

  const handleRequestBrief = async (resourceId: string) => {
    setBriefLoading((prev) => ({ ...prev, [resourceId]: true }));
    setBriefError((prev) => ({ ...prev, [resourceId]: '' }));
    try {
      const res = await fetch('/api/ai/incident-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resource_id: resourceId }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error((payload as { error?: string }).error || `HTTP ${res.status}`);
      }
      setBriefs((prev) => ({ ...prev, [resourceId]: payload as IncidentBriefResult }));
    } catch (err) {
      setBriefError((prev) => ({
        ...prev,
        [resourceId]: (err as Error).message,
      }));
    } finally {
      setBriefLoading((prev) => ({ ...prev, [resourceId]: false }));
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Threat Detection
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Deterministic baseline evaluation detects unauthorized processes, suspicious ports, config mismatches, and outdated images with zero AI token overhead.
        </p>
      </div>

      {/* Token & Compute Minimization Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Cpu className="h-3.5 w-3.5" />
            <span>Deterministic Resolutions</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {state.efficiency.deterministic_resolutions}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Handled locally with 0 external API tokens
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">AI Token Budget Consumption</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {state.efficiency.ai_tokens_consumed} / {state.efficiency.ai_daily_token_budget}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500">
            Model: {state.efficiency.ai_model} · Cache hits: {state.efficiency.ai_cache_hits}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Blocked Ports &amp; Signatures</div>
          <div className="mt-2 font-mono text-xs tabular-nums text-slate-800">
            Ports: {state.rules.known_suspicious_ports.join(', ')}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-600 truncate">
            Procs: {state.rules.known_suspicious_processes.join(', ')}
          </div>
        </div>
      </div>

      {/* Detected Compromise & Drift Evidence */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Confirmed Compromise &amp; Baseline Drift Detections
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Optional on-demand AI incident briefs use compact sanitized diffs, response caching, and strict token caps.
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {compromisedOrHistorical.map((res) => {
            const findings = res.detection.compromised
              ? res.detection.findings
              : evaluateSnapshotFindings(res, state);
            const highestSeverity = res.detection.compromised
              ? res.detection.severity
              : findings.some((f) => f.severity === 'CRITICAL')
                ? 'CRITICAL'
                : 'HIGH';
            const brief = briefs[res.resource_id];
            const isLoading = briefLoading[res.resource_id];
            const errMsg = briefError[res.resource_id];

            return (
              <div key={res.resource_id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ShieldAlert className="h-4 w-4 text-red-700" />
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {res.resource_id}
                    </span>
                    <span className="text-xs text-slate-500">·</span>
                    <span className="text-xs text-slate-600">{res.service_name}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-xs text-slate-500">
                      Initial Severity: <SeverityText severity={highestSeverity} />
                    </span>
                    <StatusLabel status={res.status} />
                    <button
                      type="button"
                      onClick={() => void handleRequestBrief(res.resource_id)}
                      disabled={isLoading}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      {isLoading ? 'Generating...' : 'Generate Concise AI Brief'}
                    </button>
                  </div>
                </div>

                {errMsg && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {errMsg}
                  </div>
                )}

                {brief && (
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 font-mono">
                      <span>
                        Brief ({brief.model}) · {brief.cached ? 'Cached (0 tokens)' : `${brief.tokens_used} tokens`}
                      </span>
                    </div>
                    <p className="text-slate-800">
                      <span className="font-semibold">Summary:</span> {brief.summary}
                    </p>
                    <p className="text-slate-700">
                      <span className="font-semibold">Root Cause:</span> {brief.root_cause}
                    </p>
                    <p className="text-slate-700">
                      <span className="font-semibold">Next Action:</span> {brief.recommended_action}
                    </p>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500">
                        <th className="py-2 pr-4 font-medium">Finding Category</th>
                        <th className="py-2 pr-4 font-medium">Severity</th>
                        <th className="py-2 font-medium">Detection Explanation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {findings.map((f, idx) => (
                        <tr key={`${f.type}-${idx}`}>
                          <td className="py-2 pr-4 font-mono text-slate-800">{f.type}</td>
                          <td className="py-2 pr-4">
                            <SeverityText severity={f.severity} />
                          </td>
                          <td className="py-2 text-slate-700">{f.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Decoy Filtering Verification */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Believable Decoy Verification (Zero False Positives)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Workloads exhibiting elevated telemetry spikes that remain compliant with approved baseline images, ports, and processes.
          </p>
        </div>
        <div className="divide-y divide-slate-200">
          {decoyWorkloads.map((res) => (
            <div key={res.resource_id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  <span className="font-mono text-sm font-semibold text-slate-900">
                    {res.resource_id}
                  </span>
                  <span className="text-xs text-slate-500">·</span>
                  <span className="text-xs text-slate-600">{res.service_name}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{res.detection.decoy_note}</p>
              </div>
              <div className="text-right font-mono text-xs text-slate-700">
                Action: LOG_DECOY_NO_OP · Kept in {state.load_balancer_pool}
              </div>
            </div>
          ))}
          {decoyWorkloads.length === 0 && (
            <div className="p-5 text-xs text-slate-500">
              All baseline-compliant workloads are currently operating under normal CPU thresholds.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
