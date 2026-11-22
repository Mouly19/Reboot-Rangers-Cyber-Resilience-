import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileUp,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { StatusLabel } from '../components/StatusText';
import type { PageId, ResourceRecord, SystemState } from '../types';

const SAMPLE_TEMPLATES = {
  compromised_and_decoy: {
    name: 'Compromised + Decoy Bundle',
    payload: {
      simulation_id: 'self-test-compromise-decoy',
      resources: [
        {
          resource_id: 'order-api-vm-01',
          resource_type: 'VM',
          service_name: 'Customer Order API',
          image: 'xyz/order-api:1.7.0',
          config_hash: 'sha256:tampered_test_9912',
          open_ports: [443, 8080, 4444],
          running_processes: ['systemd', 'order-api', 'nc_reverse_shell'],
          cpu_percent: 91.2,
          memory_percent: 83.5,
          health_checks: { http_health: 'FAIL', db_connectivity: 'PASS', tls_cert: 'PASS' },
          simulate_validation_failure: false,
        },
        {
          resource_id: 'inventory-ctr-04',
          resource_type: 'Container',
          service_name: 'Inventory Sync Worker',
          image: 'xyz/inventory-sync:2.0.4',
          config_hash: 'sha256:3e51b9a6c4f8207d19e3b52a6c40d87f',
          open_ports: [8082],
          running_processes: ['containerd-shim', 'inventory-sync', 'catalog-indexer'],
          cpu_percent: 86.0,
          memory_percent: 62.4,
          health_checks: { http_health: 'PASS', queue_depth: 'PASS' },
          simulate_validation_failure: false,
        },
      ],
    },
  },
  fail_closed_test: {
    name: 'Fail-Closed Unrecoverable Drift',
    payload: {
      simulation_id: 'self-test-fail-closed',
      resources: [
        {
          resource_id: 'payment-relay-ctr-06',
          resource_type: 'Container',
          service_name: 'Payment Webhook Relay',
          image: 'xyz/payment-relay:1.3.0',
          config_hash: 'sha256:corrupt_test_00a1',
          open_ports: [8444, 6667],
          running_processes: ['containerd-shim', 'payment-relay', 'beacon_agent'],
          cpu_percent: 74.0,
          memory_percent: 68.0,
          health_checks: { http_health: 'FAIL', webhook_sig: 'FAIL' },
          simulate_validation_failure: true,
        },
      ],
    },
  },
  custom_new_service: {
    name: 'Brand-New Custom Workload',
    payload: {
      simulation_id: 'self-test-custom-pod',
      resources: [
        {
          resource_id: 'billing-worker-pod-09',
          resource_type: 'Container',
          service_name: 'Billing Ledger Worker',
          image: 'rebootrangers/billing-worker:1.0.0',
          config_hash: 'sha256:custom_billing_hash',
          open_ports: [8080, 31337],
          running_processes: ['systemd', 'app-server', 'xmrig_miner'],
          cpu_percent: 95.4,
          memory_percent: 79.1,
          health_checks: { http_health: 'FAIL' },
          simulate_validation_failure: false,
        },
      ],
    },
  },
};

function getDetectedSuspiciousServices(res: ResourceRecord, state: SystemState): string[] {
  const beforeProcs = res.before_snapshot?.running_processes ?? res.running_processes;
  const expected = state.baseline[res.resource_id];
  const allowed = new Set(expected?.allowed_processes ?? []);
  const sigs = new Set(
    (state.rules.known_suspicious_processes || []).map((p) => p.toLowerCase())
  );
  return beforeProcs.filter(
    (p) => (allowed.size > 0 && !allowed.has(p)) || sigs.has(p.toLowerCase())
  );
}

export function UploadTestPage({
  state,
  onStateUpdated,
  onResetDefault,
  onRunCycle,
  onNavigate,
}: {
  state: SystemState;
  onStateUpdated: (next: SystemState) => void;
  onResetDefault: () => void;
  onRunCycle: () => void;
  onNavigate: (page: PageId) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [jsonText, setJsonText] = useState<string>(
    JSON.stringify(SAMPLE_TEMPLATES.compromised_and_decoy.payload, null, 2)
  );
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [autoHealMode, setAutoHealMode] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResultState, setLastResultState] = useState<SystemState | null>(null);

  // Interactive Custom Workload Builder fields
  const [customId, setCustomId] = useState('custom-orders-pod-07');
  const [customPorts, setCustomPorts] = useState('443, 4444');
  const [customProcs, setCustomProcs] = useState('systemd, app-server, nc_reverse_shell');
  const [customImage, setCustomImage] = useState('rebootrangers/custom-svc:1.0.0');
  const [customHealth, setCustomHealth] = useState<'PASS' | 'FAIL'>('FAIL');
  const [customFailValidation, setCustomFailValidation] = useState(false);

  const handleFileSelect = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > 250 * 1024) {
      setError('File exceeds 250 KB safety limit.');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      setError('Only .json telemetry files are accepted by the verification sandbox.');
      return;
    }
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      setJsonText(JSON.stringify(parsed, null, 2));
      setUploadedFileName(file.name);
    } catch {
      setError(`"${file.name}" is not valid JSON.`);
    }
  };

  const executeUploadPayload = async (parsedPayload: unknown) => {
    setSubmitting(true);
    setError(null);
    try {
      const payloadWithMode =
        Array.isArray(parsedPayload)
          ? { resources: parsedPayload, auto_heal: autoHealMode }
          : typeof parsedPayload === 'object' && parsedPayload !== null
            ? { ...(parsedPayload as Record<string, unknown>), auto_heal: autoHealMode }
            : parsedPayload;

      const res = await fetch('/api/simulation/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadWithMode),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
      }
      const nextState = (data as { state: SystemState }).state;
      setLastResultState(nextState);
      onStateUpdated(nextState);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunJsonUpload = async () => {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setError('JSON syntax error in editor. Fix syntax before running.');
      return;
    }
    await executeUploadPayload(parsed);
  };

  const handleRunCustomBuilder = async () => {
    const ports = customPorts
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0 && n <= 65535);
    const procs = customProcs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      simulation_id: `custom-builder-${Date.now().toString(36)}`,
      resources: [
        {
          resource_id: customId.trim(),
          resource_type: 'Container',
          service_name: `Interactive Test (${customId.trim()})`,
          image: customImage.trim(),
          config_hash: 'sha256:builder_custom_hash',
          open_ports: ports.length > 0 ? ports : [443],
          running_processes: procs.length > 0 ? procs : ['systemd'],
          cpu_percent: customHealth === 'FAIL' ? 89.5 : 32.0,
          memory_percent: 58.2,
          health_checks: { http_health: customHealth },
          simulate_validation_failure: customFailValidation,
        },
      ],
    };
    setJsonText(JSON.stringify(payload, null, 2));
    await executeUploadPayload(payload);
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-infrastructure-events.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewResult = lastResultState ?? state;
  const hasPendingThreats = previewResult.resources.some((r) => r.detection.compromised && !r.escalated);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Upload &amp; Self-Test Sandbox
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload any infrastructure telemetry JSON file or build a custom workload event to verify suspicious service detection, quarantine, rebuild, validation, and fail-closed rollback.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetDefault}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Restore Default Dataset</span>
        </button>
      </div>

      {/* Mode Switch: Auto-Heal Immediately vs Detect Only (Inspect Compromised Services First) */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-3.5">
        <div>
          <div className="text-xs font-semibold text-slate-900">Execution Mode</div>
          <div className="text-xs text-slate-500">
            Choose whether to run the full autonomous healing cycle immediately or pause after detection so you can inspect flagged suspicious services first.
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setAutoHealMode(true)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              autoHealMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Detect &amp; Auto-Heal
          </button>
          <button
            type="button"
            onClick={() => setAutoHealMode(false)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              !autoHealMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Detect Only (Pause Before Healing)
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <ShieldAlert className="h-4 w-4 shrink-0 text-red-700" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left Column: File Upload & JSON Editor */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                1. Upload Telemetry JSON File
              </h2>
              <p className="text-xs text-slate-500">
                Accepts <span className="font-mono">resources / events / servers</span> and <span className="font-mono">running_processes / services</span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Template</span>
            </button>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFileSelect(e.dataTransfer.files?.[0]);
            }}
            className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center"
          >
            <FileUp className="h-6 w-6 text-slate-500" />
            <p className="mt-2 text-xs font-medium text-slate-800">
              {uploadedFileName
                ? `Loaded file: ${uploadedFileName}`
                : 'Drag and drop a .json telemetry file here, or browse'}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileSelect(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Choose JSON File</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-500">Load Quick Test Preset</div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(SAMPLE_TEMPLATES).map(([key, tpl]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setJsonText(JSON.stringify(tpl.payload, null, 2));
                    setUploadedFileName('');
                    setError(null);
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="telemetry-json-editor" className="block text-xs font-medium text-slate-600 mb-1.5">
              Telemetry JSON Payload
            </label>
            <textarea
              id="telemetry-json-editor"
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={12}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleRunJsonUpload()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {submitting
                ? 'Evaluating Telemetry...'
                : autoHealMode
                  ? 'Upload & Run Self-Healing Test'
                  : 'Upload & Run Detection Scan Only'}
            </span>
          </button>
        </div>

        {/* Right Column: Interactive Custom Event Builder */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              2. Interactive Workload Test Builder
            </h2>
            <p className="text-xs text-slate-500">
              Test any suspicious service, port, image, or validation failure directly without writing JSON
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Resource ID</label>
              <input
                type="text"
                value={customId}
                onChange={(e) => setCustomId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Running Image Tag</label>
              <input
                type="text"
                value={customImage}
                onChange={(e) => setCustomImage(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Open Ports (comma-separated, safe default: 80, 443, 8080, 8443)
              </label>
              <input
                type="text"
                value={customPorts}
                onChange={(e) => setCustomPorts(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Running Services / Processes (comma-separated)
              </label>
              <input
                type="text"
                value={customProcs}
                onChange={(e) => setCustomProcs(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Initial HTTP Health</label>
                <select
                  value={customHealth}
                  onChange={(e) => setCustomHealth(e.target.value as 'PASS' | 'FAIL')}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="FAIL">FAIL (Triggers Health Alert)</option>
                  <option value="PASS">PASS</option>
                </select>
              </div>

              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-800">
                  <input
                    type="checkbox"
                    checked={customFailValidation}
                    onChange={(e) => setCustomFailValidation(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900"
                  />
                  <span>Force post-rebuild validation failure (tests fail-closed)</span>
                </label>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleRunCustomBuilder()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-900 bg-white px-4 py-2.5 text-xs font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Test Custom Workload Event</span>
          </button>

          <div className="border-t border-slate-100 pt-3 text-xs text-slate-500">
            Running a test updates the active simulation (<span className="font-mono">{previewResult.simulation_id}</span>) across all dashboard tabs.
          </div>
        </div>
      </div>

      {/* Immediate Self-Test Verification Results */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Live Verification Results ({previewResult.simulation_id})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {previewResult.summary.healthy_servers}/{previewResult.summary.total_servers} healthy ·{' '}
              {previewResult.summary.isolated_servers} fail-closed isolated ·{' '}
              {previewResult.audit_logs.length} hash-chained audit entries
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {hasPendingThreats && (
              <button
                type="button"
                onClick={onRunCycle}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Heal Flagged Threats Now</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('detection')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Threat Detection →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('health')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              Before / After →
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {previewResult.resources.map((res) => {
            const suspiciousSvcs = getDetectedSuspiciousServices(res, previewResult);
            const beforeProcs = res.before_snapshot?.running_processes ?? res.running_processes;
            const beforePorts = res.before_snapshot?.open_ports ?? res.open_ports;

            return (
              <div key={res.resource_id} className="p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {res.resource_id}
                    </span>
                    <StatusLabel status={res.status} />
                  </div>

                  <div className="flex items-center gap-4 font-mono text-xs text-slate-600">
                    <span>Stage: {res.pipeline_stage}</span>
                    <span>
                      ALB:{' '}
                      {res.in_load_balancer ? (
                        <span className="text-emerald-700 font-medium">ACTIVE</span>
                      ) : (
                        <span className="text-red-700 font-semibold">ISOLATED</span>
                      )}
                    </span>
                    <span>
                      Retries: {res.retry_count}/{res.max_retries}
                    </span>
                  </div>
                </div>

                {suspiciousSvcs.length > 0 && (
                  <div className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 font-mono">
                    Suspicious / Unauthorized Services Detected:{' '}
                    <span className="font-semibold text-red-700">{suspiciousSvcs.join(', ')}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 text-xs font-mono sm:grid-cols-2 lg:grid-cols-4 pt-1">
                  <div className="text-slate-600">
                    Before Services:{' '}
                    <span className="text-slate-900">{beforeProcs.join(', ')}</span>
                  </div>
                  <div className="text-slate-600">
                    Current Services:{' '}
                    <span className="text-slate-900">{res.running_processes.join(', ')}</span>
                  </div>
                  <div className="text-slate-600">
                    Ports (Before → Now):{' '}
                    <span className="text-slate-900">
                      [{beforePorts.join(', ')}] → [{res.open_ports.join(', ')}]
                    </span>
                  </div>
                  <div className="text-slate-600 flex items-center gap-1.5">
                    {res.validation_results ? (
                      res.validation_results.passed ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                          <span className="text-emerald-700 font-medium">5/5 Checks Passed</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5 text-red-700 shrink-0" />
                          <span className="text-red-700 font-semibold">
                            Validation Failed (Kept Isolated)
                          </span>
                        </>
                      )
                    ) : res.detection.compromised ? (
                      <span className="text-red-700 font-semibold">
                        Awaiting Remediation ({res.detection.severity})
                      </span>
                    ) : (
                      <span className="text-slate-500">Baseline Compliant</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
