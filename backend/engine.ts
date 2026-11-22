import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface HealthChecks {
  [key: string]: string;
}

export interface ResourceRecord {
  resource_id: string;
  resource_type: 'VM' | 'Container';
  service_name: string;
  region: string;
  ip_address: string;
  in_load_balancer: boolean;
  image: string;
  config_hash: string;
  open_ports: number[];
  running_processes: string[];
  cpu_percent: number;
  memory_percent: number;
  health_checks: HealthChecks;
  event_note: string;
  simulate_validation_failure?: boolean;
  status:
    | 'HEALTHY'
    | 'COMPROMISED'
    | 'DRIFTED'
    | 'QUARANTINED'
    | 'REBUILDING'
    | 'VALIDATING'
    | 'ESCALATED_ISOLATED';
  network_isolated: boolean;
  retry_count: number;
  max_retries: number;
  escalated: boolean;
  pipeline_stage:
    | 'NOMINAL'
    | 'DETECT'
    | 'QUARANTINE'
    | 'REBUILD'
    | 'VALIDATE'
    | 'RETURN_TO_SERVICE'
    | 'ROLLBACK_ESCALATED';
  before_snapshot: ResourceSnapshot | null;
  validation_results: ValidationResult | null;
  detection: DetectionEvaluation;
}

export interface ResourceSnapshot {
  captured_at: string;
  image: string;
  config_hash: string;
  open_ports: number[];
  running_processes: string[];
  cpu_percent: number;
  memory_percent: number;
  health_checks: HealthChecks;
  in_load_balancer: boolean;
}

export interface DetectionFinding {
  type:
    | 'unauthorized_port'
    | 'unauthorized_process'
    | 'outdated_image'
    | 'config_hash_mismatch'
    | 'health_check_failure';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  detail: string;
}

export interface DetectionEvaluation {
  resource_id: string;
  compromised: boolean;
  severity: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  findings: DetectionFinding[];
  decoy_note: string | null;
}

export interface ValidationResult {
  resource_id: string;
  timestamp: string;
  passed: boolean;
  checks: {
    image_version_match: boolean;
    config_hash_match: boolean;
    unauthorized_ports_absent: boolean;
    unauthorized_processes_absent: boolean;
    health_endpoints_pass: boolean;
  };
}

export interface AuditEntry {
  id: number;
  timestamp: string;
  resource_id: string;
  stage:
    | 'DETECTION'
    | 'DECISION'
    | 'QUARANTINE'
    | 'REBUILD'
    | 'VALIDATION'
    | 'RETURN_TO_SERVICE'
    | 'ROLLBACK'
    | 'SIMULATION'
    | 'SECURITY';
  trigger_reason: string;
  action_taken: string;
  result: string;
  rollback_decision: string;
  details: Record<string, unknown>;
  prev_hash: string;
  entry_hash: string;
}

export interface ActionCatalogueItem {
  action_id: string;
  action_name: string;
  trigger_condition: string;
  approval_required: string;
  auto_execute: string;
  risk_level: string;
  expected_result: string;
}

interface BaselineWorkload {
  resource_type: 'VM' | 'Container';
  service_name: string;
  approved_image: string;
  approved_config_hash: string;
  allowed_ports: number[];
  allowed_processes: string[];
  required_health_checks: string[];
}

interface BaselineFile {
  organization: string;
  environment: string;
  baseline_version: string;
  mandatory_validation_checks: string[];
  workloads: Record<string, BaselineWorkload>;
}

interface DetectionRulesFile {
  max_recovery_retries: number;
  fail_closed_on_validation_error: boolean;
  auto_remediate_severities: string[];
  require_all_checks_before_restore: boolean;
  decoy_cpu_threshold_note: number;
  known_suspicious_processes: string[];
  suspicious_process_keywords?: string[];
  known_suspicious_ports: number[];
}

export interface IncidentBriefResult {
  resource_id: string;
  summary: string;
  root_cause: string;
  recommended_action: string;
  model: string;
  cached: boolean;
  tokens_used: number;
  generated_at: string;
}

const ROOT_DIR = process.cwd();
const DATA_DIR = path.join(ROOT_DIR, 'data');
const CONFIG_DIR = path.join(ROOT_DIR, 'config');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const BASELINE_PATH = path.join(DATA_DIR, 'approved_baseline.json');
const RULES_PATH = path.join(CONFIG_DIR, 'detection_rules.json');
const CATALOGUE_PATH = path.join(DATA_DIR, 'action_catalogue.csv');
const EVENTS_PATH = path.join(DATA_DIR, 'infrastructure_events.json');
const AUDIT_LOG_PATH = path.join(LOGS_DIR, 'audit.log');
const AUDIT_JSON_PATH = path.join(LOGS_DIR, 'audit_history.json');

const GENESIS_HASH = '0'.repeat(64);

function sha256File(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function parseCsv(csvContent: string): ActionCatalogueItem[] {
  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const values = line.split(',');
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });
    return row as unknown as ActionCatalogueItem;
  });
}

const SEVERITY_RANK: Record<string, number> = {
  NONE: 0,
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SelfHealingEngine {
  public simulationId = '';
  public loadBalancerPool = 'xyz-order-portal-alb';
  public baseline!: BaselineFile;
  public rules!: DetectionRulesFile;
  public actionCatalogue: ActionCatalogueItem[] = [];
  public resources: Map<string, ResourceRecord> = new Map();
  public auditLogs: AuditEntry[] = [];
  public autonomousRunning = false;
  public lastCycleAt: string | null = null;

  // Security & Efficiency state
  private expectedHashes = {
    baseline: '',
    rules: '',
    catalogue: '',
  };
  private policyIntegrityValid = true;
  private lastHeadHash = GENESIS_HASH;
  private nextAuditId = 1;
  private cycleGeneration = 0;
  private maxAuditEntries = Math.max(50, Number(process.env.AUDIT_LOG_MAX_ENTRIES || 250));
  private lastInjectByResource = new Map<string, number>();

  // AI Token Minimization metrics
  public deterministicResolutions = 0;
  public aiCallsMade = 0;
  public aiCacheHits = 0;
  public aiTokensConsumed = 0;
  public aiDailyTokenBudget = Math.max(500, Number(process.env.AI_DAILY_TOKEN_BUDGET || 8000));
  public aiCooldownSeconds = Math.max(5, Number(process.env.AI_COOLDOWN_SECONDS || 15));
  public aiCacheTtlMs = Math.max(60, Number(process.env.AI_CACHE_TTL_SECONDS || 3600)) * 1000;
  public lastAiCallAt = 0;
  private aiBriefCache = new Map<string, { expiresAt: number; data: IncidentBriefResult }>();

  constructor() {
    if (!fs.existsSync(LOGS_DIR)) {
      fs.mkdirSync(LOGS_DIR, { recursive: true });
    }
    this.loadConfigsAndReset(true);
    void this.runAutonomousCycle(false);
  }

  public verifyPolicyIntegrity(): {
    valid: boolean;
    baseline_sha256: string;
    rules_sha256: string;
    catalogue_sha256: string;
  } {
    const enforce = (process.env.BASELINE_INTEGRITY_ENFORCED || 'true').toLowerCase() === 'true';
    const currentBaseline = sha256File(BASELINE_PATH);
    const currentRules = sha256File(RULES_PATH);
    const currentCatalogue = sha256File(CATALOGUE_PATH);

    const valid =
      !enforce ||
      (currentBaseline === this.expectedHashes.baseline &&
        currentRules === this.expectedHashes.rules &&
        currentCatalogue === this.expectedHashes.catalogue);

    this.policyIntegrityValid = valid;
    return {
      valid,
      baseline_sha256: currentBaseline.slice(0, 16),
      rules_sha256: currentRules.slice(0, 16),
      catalogue_sha256: currentCatalogue.slice(0, 16),
    };
  }

  private loadConfigsAndReset(clearLogs: boolean) {
    this.expectedHashes = {
      baseline: sha256File(BASELINE_PATH),
      rules: sha256File(RULES_PATH),
      catalogue: sha256File(CATALOGUE_PATH),
    };
    this.policyIntegrityValid = true;

    this.baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf-8')) as BaselineFile;
    this.rules = JSON.parse(fs.readFileSync(RULES_PATH, 'utf-8')) as DetectionRulesFile;
    this.actionCatalogue = parseCsv(fs.readFileSync(CATALOGUE_PATH, 'utf-8'));

    const envMaxRetries = Number(process.env.MAX_RECOVERY_RETRIES);
    if (!Number.isNaN(envMaxRetries) && envMaxRetries > 0 && envMaxRetries <= 5) {
      this.rules.max_recovery_retries = envMaxRetries;
    }

    const eventsRaw = JSON.parse(fs.readFileSync(EVENTS_PATH, 'utf-8'));
    this.simulationId = eventsRaw.simulation_id || 'xyz-sim';
    this.loadBalancerPool = eventsRaw.load_balancer_pool || 'xyz-order-portal-alb';
    this.resources.clear();

    if (clearLogs) {
      this.auditLogs = [];
      this.nextAuditId = 1;
      this.lastHeadHash = GENESIS_HASH;
      this.deterministicResolutions = 0;
      fs.writeFileSync(AUDIT_LOG_PATH, '', 'utf-8');
      fs.writeFileSync(AUDIT_JSON_PATH, '[]', 'utf-8');
    }

    for (const raw of eventsRaw.resources) {
      const baseEval = this.evaluateResourceRaw(raw);
      const record: ResourceRecord = {
        ...raw,
        status: baseEval.compromised
          ? baseEval.severity === 'CRITICAL'
            ? 'COMPROMISED'
            : 'DRIFTED'
          : 'HEALTHY',
        network_isolated: false,
        retry_count: 0,
        max_retries: this.rules.max_recovery_retries,
        escalated: false,
        pipeline_stage: baseEval.compromised ? 'DETECT' : 'NOMINAL',
        before_snapshot: baseEval.compromised ? this.captureSnapshot(raw) : null,
        validation_results: null,
        detection: baseEval,
      };
      this.resources.set(record.resource_id, record);
    }
  }

  private captureSnapshot(res: {
    image: string;
    config_hash: string;
    open_ports: number[];
    running_processes: string[];
    cpu_percent: number;
    memory_percent: number;
    health_checks: HealthChecks;
    in_load_balancer: boolean;
  }): ResourceSnapshot {
    return {
      captured_at: new Date().toISOString(),
      image: res.image,
      config_hash: res.config_hash,
      open_ports: [...res.open_ports],
      running_processes: [...res.running_processes],
      cpu_percent: res.cpu_percent,
      memory_percent: res.memory_percent,
      health_checks: { ...res.health_checks },
      in_load_balancer: res.in_load_balancer,
    };
  }

  public evaluateResourceRaw(res: {
    resource_id: string;
    image: string;
    config_hash: string;
    open_ports: number[];
    running_processes: string[];
    cpu_percent: number;
    health_checks: HealthChecks;
  }): DetectionEvaluation {
    const expected = this.baseline.workloads[res.resource_id];
    const findings: DetectionFinding[] = [];

    const suspiciousPortsCfg = new Set(this.rules.known_suspicious_ports || []);
    const suspiciousProcsCfg = new Set(
      (this.rules.known_suspicious_processes || []).map((p) => p.toLowerCase())
    );
    const suspiciousKeywords = (this.rules.suspicious_process_keywords || []).map((k) =>
      k.toLowerCase()
    );

    const allowedPorts = expected ? new Set(expected.allowed_ports) : null;
    const allowedProcs = expected ? new Set(expected.allowed_processes) : null;

    const unauthorizedPorts = res.open_ports.filter(
      (p) => (allowedPorts && !allowedPorts.has(p)) || suspiciousPortsCfg.has(p)
    );
    if (unauthorizedPorts.length > 0) {
      findings.push({
        type: 'unauthorized_port',
        severity: 'HIGH',
        detail: expected
          ? `Unauthorized/suspicious open ports detected: ${unauthorizedPorts.join(', ')} (allowed: ${expected.allowed_ports.join(', ')})`
          : `Suspicious open ports detected: ${unauthorizedPorts.join(', ')}`,
      });
    }

    const unauthorizedProcs = res.running_processes.filter((p) => {
      const lower = p.toLowerCase();
      const matchesSig =
        suspiciousProcsCfg.has(lower) || suspiciousKeywords.some((kw) => lower.includes(kw));
      const notInAllowed = allowedProcs ? !allowedProcs.has(p) : false;
      return matchesSig || notInAllowed;
    });
    if (unauthorizedProcs.length > 0) {
      findings.push({
        type: 'unauthorized_process',
        severity: 'CRITICAL',
        detail: `Suspicious/unauthorized services active: ${unauthorizedProcs.join(', ')}`,
      });
    }

    if (expected) {
      if (res.image !== expected.approved_image) {
        findings.push({
          type: 'outdated_image',
          severity: 'MEDIUM',
          detail: `Outdated image ${res.image} (approved baseline: ${expected.approved_image})`,
        });
      }

      if (res.config_hash !== expected.approved_config_hash) {
        findings.push({
          type: 'config_hash_mismatch',
          severity: 'HIGH',
          detail: `Config hash ${res.config_hash.slice(0, 18)}... mismatches approved ${expected.approved_config_hash.slice(0, 18)}...`,
        });
      }
    }

    const failingChecks = Object.entries(res.health_checks)
      .filter(([, state]) => state !== 'PASS')
      .map(([name, state]) => `${name}:${state}`);
    if (failingChecks.length > 0) {
      findings.push({
        type: 'health_check_failure',
        severity: 'HIGH',
        detail: `Health checks failing/degraded: ${failingChecks.join(', ')}`,
      });
    }

    let highest: DetectionEvaluation['severity'] = 'NONE';
    for (const f of findings) {
      if (SEVERITY_RANK[f.severity] > SEVERITY_RANK[highest]) {
        highest = f.severity;
      }
    }

    let decoyNote: string | null = null;
    if (findings.length === 0 && res.cpu_percent >= this.rules.decoy_cpu_threshold_note) {
      decoyNote = `High CPU (${res.cpu_percent.toFixed(1)}%) verified as legitimate workload; all baseline invariants intact`;
    }

    return {
      resource_id: res.resource_id,
      compromised: findings.length > 0,
      severity: highest,
      findings,
      decoy_note: decoyNote,
    };
  }

  private static computeEntryHash(
    prevHash: string,
    timestamp: string,
    resourceId: string,
    stage: string,
    actionTaken: string,
    result: string,
    rollbackDecision: string
  ): string {
    const canonical = [
      prevHash,
      timestamp,
      resourceId,
      stage,
      actionTaken,
      result,
      rollbackDecision,
    ].join('|');
    return crypto.createHash('sha256').update(canonical).digest('hex');
  }

  public verifyAuditChain(): { valid: boolean; verified_entries: number; head_hash: string } {
    // Entries are stored newest-first in this.auditLogs; verify oldest -> newest
    const chronological = [...this.auditLogs].reverse();
    let expectedPrev = GENESIS_HASH;

    // If ring buffer rotated older entries out, anchor at the oldest retained prev_hash
    if (chronological.length > 0 && this.nextAuditId - 1 > chronological.length) {
      expectedPrev = chronological[0].prev_hash;
    }

    for (let i = 0; i < chronological.length; i++) {
      const e = chronological[i];
      if (e.prev_hash !== expectedPrev) {
        return { valid: false, verified_entries: i, head_hash: this.lastHeadHash };
      }
      const recomputed = SelfHealingEngine.computeEntryHash(
        e.prev_hash,
        e.timestamp,
        e.resource_id,
        e.stage,
        e.action_taken,
        e.result,
        e.rollback_decision
      );
      if (e.entry_hash !== recomputed) {
        return { valid: false, verified_entries: i, head_hash: this.lastHeadHash };
      }
      expectedPrev = e.entry_hash;
    }

    return {
      valid: true,
      verified_entries: chronological.length,
      head_hash: this.lastHeadHash,
    };
  }

  private recordAudit(
    resourceId: string,
    stage: AuditEntry['stage'],
    triggerReason: string,
    actionTaken: string,
    result: string,
    rollbackDecision = 'NONE',
    details: Record<string, unknown> = {}
  ): AuditEntry {
    const timestamp = new Date().toISOString();
    const prevHash = this.lastHeadHash;
    const entryHash = SelfHealingEngine.computeEntryHash(
      prevHash,
      timestamp,
      resourceId,
      stage,
      actionTaken,
      result,
      rollbackDecision
    );
    this.lastHeadHash = entryHash;

    const entry: AuditEntry = {
      id: this.nextAuditId++,
      timestamp,
      resource_id: resourceId,
      stage,
      trigger_reason: triggerReason,
      action_taken: actionTaken,
      result,
      rollback_decision: rollbackDecision,
      details,
      prev_hash: prevHash,
      entry_hash: entryHash,
    };

    this.auditLogs.unshift(entry);
    if (this.auditLogs.length > this.maxAuditEntries) {
      this.auditLogs.length = this.maxAuditEntries;
    }

    try {
      fs.appendFileSync(AUDIT_LOG_PATH, JSON.stringify(entry) + '\n', 'utf-8');
      fs.writeFileSync(AUDIT_JSON_PATH, JSON.stringify(this.auditLogs, null, 2), 'utf-8');
    } catch {
      // Non-fatal in read-only environments
    }
    return entry;
  }

  public async resetAndReplay(withStageDelays = true) {
    this.cycleGeneration++;
    this.autonomousRunning = false;
    this.loadConfigsAndReset(true);
    this.recordAudit(
      'SYSTEM',
      'SIMULATION',
      'Operator requested clean simulation replay from baseline telemetry',
      'RESET_SIMULATION_STATE',
      'TELEMETRY_RELOADED',
      'NONE',
      { simulation_id: this.simulationId, policy_sha256: this.expectedHashes.baseline.slice(0, 16) }
    );
    await this.runAutonomousCycle(withStageDelays);
  }

  public async injectThreatAndHeal(
    resourceId: string,
    scenario: 'compromise' | 'validation_failure' = 'compromise'
  ) {
    // Strict allowlist validation: prevent arbitrary ID injection or prototype pollution
    if (!Object.prototype.hasOwnProperty.call(this.baseline.workloads, resourceId)) {
      throw new Error(`Invalid resource_id: ${resourceId} is not in approved workload registry`);
    }
    if (scenario !== 'compromise' && scenario !== 'validation_failure') {
      throw new Error('Unsupported simulation scenario');
    }

    const res = this.resources.get(resourceId);
    if (!res) {
      throw new Error(`Resource ${resourceId} not found`);
    }

    // Per-resource cooldown guard against remediation storm / DoS abuse
    const now = Date.now();
    const lastInject = this.lastInjectByResource.get(resourceId) ?? 0;
    if (now - lastInject < 3000) {
      throw new Error(`Cooldown active for ${resourceId}; wait 3 seconds before re-triggering`);
    }
    this.lastInjectByResource.set(resourceId, now);

    res.simulate_validation_failure = scenario === 'validation_failure';
    res.retry_count = 0;
    res.escalated = false;

    res.open_ports = Array.from(new Set([...res.open_ports, 4444, 31337]));
    res.running_processes = Array.from(new Set([...res.running_processes, 'nc_reverse_shell']));
    res.config_hash = 'sha256:injected_tampered_' + Date.now().toString(16);
    res.cpu_percent = 91.4;
    res.memory_percent = 84.2;
    const firstCheck = Object.keys(res.health_checks)[0] || 'http_health';
    res.health_checks = { ...res.health_checks, [firstCheck]: 'FAIL' };
    res.event_note =
      scenario === 'validation_failure'
        ? 'Simulated compromise with persistent post-rebuild integrity failure (tests fail-closed isolation)'
        : 'Simulated runtime compromise: unauthorized port 4444/31337 and reverse shell injected';

    res.detection = this.evaluateResourceRaw(res);
    res.status = 'COMPROMISED';
    res.pipeline_stage = 'DETECT';
    res.before_snapshot = this.captureSnapshot(res);
    res.validation_results = null;

    this.recordAudit(
      resourceId,
      'SIMULATION',
      'Simulated threat event injected into telemetry stream',
      'INJECT_COMPROMISE_EVENT',
      'COMPROMISE_ACTIVE',
      'NONE',
      { scenario }
    );

    void this.runAutonomousCycle(true);
  }

  public async runUploadedTelemetry(rawPayload: unknown, autoHeal = true) {
    if (!rawPayload || typeof rawPayload !== 'object') {
      throw new Error('Uploaded payload must be a JSON object or array of resources');
    }

    const forbiddenKeys = new Set(['__proto__', 'constructor', 'prototype']);
    const hasForbiddenKey = (obj: unknown): boolean => {
      if (!obj || typeof obj !== 'object') return false;
      if (Array.isArray(obj)) return obj.some(hasForbiddenKey);
      for (const k of Object.keys(obj as Record<string, unknown>)) {
        if (forbiddenKeys.has(k)) return true;
        if (hasForbiddenKey((obj as Record<string, unknown>)[k])) return true;
      }
      return false;
    };

    if (hasForbiddenKey(rawPayload)) {
      throw new Error('Rejected payload containing unsafe prototype keys');
    }

    const obj = rawPayload as Record<string, unknown>;
    let rawList: unknown[] = [];
    const listContainerKeys = [
      'resources',
      'events',
      'servers',
      'workloads',
      'nodes',
      'hosts',
      'containers',
      'items',
      'data',
    ];
    if (Array.isArray(rawPayload)) {
      rawList = rawPayload;
    } else {
      const matchedKey = listContainerKeys.find((k) => Array.isArray(obj[k]));
      if (matchedKey) {
        rawList = obj[matchedKey] as unknown[];
      } else if (
        typeof (
          obj.resource_id ??
          obj.id ??
          obj.server_id ??
          obj.host_id ??
          obj.node_id ??
          obj.workload_id ??
          obj.name ??
          obj.hostname
        ) === 'string'
      ) {
        rawList = [obj];
      } else {
        throw new Error(
          'Expected JSON with a "resources" / "events" / "servers" array, an array of objects, or a single resource object'
        );
      }
    }

    if (rawList.length === 0 || rawList.length > 25) {
      throw new Error('Uploaded dataset must contain between 1 and 25 resources');
    }

    const customBaselineObj =
      obj.baseline && typeof obj.baseline === 'object'
        ? ((obj.baseline as Record<string, unknown>).workloads as
            | Record<string, Partial<BaselineWorkload>>
            | undefined)
        : undefined;

    this.cycleGeneration++;
    this.autonomousRunning = false;
    this.loadConfigsAndReset(true);

    const validatedResources: ResourceRecord[] = [];
    const safeIdPattern = /^[a-zA-Z0-9._-]{2,64}$/;

    for (const item of rawList) {
      if (!item || typeof item !== 'object') {
        throw new Error('Each resource entry must be a JSON object');
      }
      const r = item as Record<string, unknown>;
      const rawRid =
        r.resource_id ??
        r.id ??
        r.server_id ??
        r.host_id ??
        r.node_id ??
        r.workload_id ??
        r.name ??
        r.hostname;
      const rid = typeof rawRid === 'string' ? rawRid.trim() : '';
      if (!safeIdPattern.test(rid)) {
        throw new Error(
          `Invalid resource_id "${String(rawRid)}": must be 2-64 alphanumeric, dot, hyphen, or underscore characters`
        );
      }

      const rawType = String(r.resource_type ?? r.type ?? 'VM').toLowerCase();
      const resourceType: 'VM' | 'Container' =
        rawType.includes('container') || rawType === 'pod' ? 'Container' : 'VM';
      const rawServiceName = r.service_name ?? r.service ?? r.role;
      const serviceName =
        typeof rawServiceName === 'string' && rawServiceName.trim()
          ? rawServiceName.trim().slice(0, 80)
          : `Uploaded Workload (${rid})`;

      const rawPortsInput = r.open_ports ?? r.ports ?? r.listening_ports;
      const rawPorts = Array.isArray(rawPortsInput)
        ? rawPortsInput
        : typeof rawPortsInput === 'string'
          ? rawPortsInput.split(',').map((s) => s.trim()).filter(Boolean)
          : [443];
      if (rawPorts.length > 32) {
        throw new Error(`Too many open_ports on ${rid} (max 32)`);
      }
      const openPorts = rawPorts.map((p) => {
        const num = Number(p);
        if (!Number.isInteger(num) || num < 1 || num > 65535) {
          throw new Error(`Invalid port ${String(p)} on ${rid}; must be integer 1..65535`);
        }
        return num;
      });

      const rawProcsInput =
        r.running_processes ??
        r.processes ??
        r.services ??
        r.active_services ??
        r.running_services ??
        r.daemons;
      const rawProcs = Array.isArray(rawProcsInput)
        ? rawProcsInput
        : typeof rawProcsInput === 'string'
          ? rawProcsInput.split(',').map((s) => s.trim()).filter(Boolean)
          : ['systemd', 'app-server'];
      if (rawProcs.length > 32) {
        throw new Error(`Too many running_processes/services on ${rid} (max 32)`);
      }
      const runningProcesses = rawProcs
        .map((p) => String(p).replace(/[<>{}]/g, '').trim().slice(0, 64))
        .filter(Boolean);

      const rawImage = r.image ?? r.container_image ?? r.image_version ?? r.version;
      const image =
        typeof rawImage === 'string' && rawImage.trim()
          ? rawImage.trim().slice(0, 120)
          : 'rebootrangers/custom-svc:1.0.0';

      const rawHash = r.config_hash ?? r.hash ?? r.checksum ?? r.config_checksum;
      const configHash =
        typeof rawHash === 'string' && rawHash.trim()
          ? rawHash.trim().slice(0, 128)
          : 'sha256:approved_custom_baseline_hash';

      const rawCpu = r.cpu_percent ?? r.cpu ?? r.cpu_usage;
      const rawMem = r.memory_percent ?? r.memory ?? r.mem_percent;
      const cpu = Number.isFinite(Number(rawCpu))
        ? Math.min(100, Math.max(0, Number(rawCpu)))
        : 25.0;
      const mem = Number.isFinite(Number(rawMem))
        ? Math.min(100, Math.max(0, Number(rawMem)))
        : 40.0;

      const rawHealthInput = r.health_checks ?? r.health ?? r.health_status ?? r.status;
      const healthChecks: HealthChecks = {};
      if (rawHealthInput && typeof rawHealthInput === 'object' && !Array.isArray(rawHealthInput)) {
        for (const [k, v] of Object.entries(rawHealthInput as Record<string, unknown>).slice(0, 12)) {
          const key = k.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
          if (!key) continue;
          const val = String(v).toUpperCase();
          healthChecks[key] =
            val === 'FAIL' || val === 'FAILED' || val === 'UNHEALTHY' || val === 'ERROR'
              ? 'FAIL'
              : val === 'DEGRADED'
                ? 'DEGRADED'
                : 'PASS';
        }
      } else if (typeof rawHealthInput === 'string') {
        const val = rawHealthInput.toUpperCase();
        healthChecks.http_health =
          val.includes('FAIL') || val.includes('UNHEALTHY') || val.includes('COMPROMIS') || val.includes('ERR')
            ? 'FAIL'
            : val.includes('DEGRAD')
              ? 'DEGRADED'
              : 'PASS';
      }
      if (Object.keys(healthChecks).length === 0) {
        healthChecks.http_health = 'PASS';
      }

      const customBase = customBaselineObj?.[rid];
      if (!this.baseline.workloads[rid] || customBase) {
        this.baseline.workloads[rid] = {
          resource_type: resourceType,
          service_name: serviceName,
          approved_image:
            typeof customBase?.approved_image === 'string'
              ? customBase.approved_image
              : this.baseline.workloads[rid]?.approved_image ?? image,
          approved_config_hash:
            typeof customBase?.approved_config_hash === 'string'
              ? customBase.approved_config_hash
              : this.baseline.workloads[rid]?.approved_config_hash ?? configHash,
          allowed_ports: Array.isArray(customBase?.allowed_ports)
            ? customBase.allowed_ports.map(Number)
            : this.baseline.workloads[rid]?.allowed_ports ?? [80, 443, 8080, 8443],
          allowed_processes: Array.isArray(customBase?.allowed_processes)
            ? customBase.allowed_processes.map(String)
            : this.baseline.workloads[rid]?.allowed_processes ?? [
                'systemd',
                'app-server',
                'nginx',
                'node_exporter',
                'containerd-shim',
                'gunicorn',
                'envoy',
              ],
          required_health_checks: Array.isArray(customBase?.required_health_checks)
            ? customBase.required_health_checks.map(String)
            : this.baseline.workloads[rid]?.required_health_checks ?? Object.keys(healthChecks),
        };
      }

      const baseEval = this.evaluateResourceRaw({
        resource_id: rid,
        image,
        config_hash: configHash,
        open_ports: openPorts,
        running_processes: runningProcesses,
        cpu_percent: cpu,
        health_checks: healthChecks,
      });

      const record: ResourceRecord = {
        resource_id: rid,
        resource_type: resourceType,
        service_name: serviceName,
        region:
          typeof r.region === 'string' && r.region.trim()
            ? r.region.trim().slice(0, 40)
            : 'custom-sandbox-1',
        ip_address:
          typeof r.ip_address === 'string' && r.ip_address.trim()
            ? r.ip_address.trim().slice(0, 45)
            : '10.99.0.10',
        in_load_balancer: r.in_load_balancer !== false,
        image,
        config_hash: configHash,
        open_ports: openPorts,
        running_processes: runningProcesses,
        cpu_percent: cpu,
        memory_percent: mem,
        health_checks: healthChecks,
        event_note:
          typeof r.event_note === 'string' && r.event_note.trim()
            ? r.event_note.trim().slice(0, 180)
            : baseEval.compromised
              ? baseEval.findings.map((f) => f.detail).join('; ')
              : 'Uploaded workload matches safe baseline',
        simulate_validation_failure: Boolean(r.simulate_validation_failure),
        status: baseEval.compromised
          ? baseEval.severity === 'CRITICAL'
            ? 'COMPROMISED'
            : 'DRIFTED'
          : 'HEALTHY',
        network_isolated: false,
        retry_count: 0,
        max_retries: this.rules.max_recovery_retries,
        escalated: false,
        pipeline_stage: baseEval.compromised ? 'DETECT' : 'NOMINAL',
        before_snapshot: baseEval.compromised
          ? this.captureSnapshot({
              image,
              config_hash: configHash,
              open_ports: openPorts,
              running_processes: runningProcesses,
              cpu_percent: cpu,
              memory_percent: mem,
              health_checks: healthChecks,
              in_load_balancer: r.in_load_balancer !== false,
            })
          : null,
        validation_results: null,
        detection: baseEval,
      };
      validatedResources.push(record);
    }

    this.simulationId =
      typeof obj.simulation_id === 'string' && obj.simulation_id.trim()
        ? obj.simulation_id.trim().slice(0, 48)
        : `upload-test-${Date.now().toString(36)}`;

    this.resources.clear();
    for (const rec of validatedResources) {
      this.resources.set(rec.resource_id, rec);
    }

    this.recordAudit(
      'SYSTEM',
      'SIMULATION',
      `User uploaded ${validatedResources.length} custom telemetry workload(s) for self-test`,
      'LOAD_UPLOADED_TELEMETRY',
      autoHeal ? 'AUTO_HEAL_TRIGGERED' : 'DETECTION_INSPECTION_MODE',
      'NONE',
      { uploaded_count: validatedResources.length, simulation_id: this.simulationId, auto_heal: autoHeal }
    );

    if (autoHeal) {
      await this.runAutonomousCycle(false);
    } else {
      for (const rec of this.resources.values()) {
        if (rec.detection.compromised) {
          this.recordAudit(
            rec.resource_id,
            'DETECTION',
            rec.detection.findings.map((f) => f.detail).join('; '),
            'DETECT_COMPROMISE',
            `SEVERITY_${rec.detection.severity}`,
            'NONE',
            { findings: rec.detection.findings }
          );
        }
      }
    }
    return this.getState();
  }

  public async runAutonomousCycle(withDelays = true) {
    if (this.autonomousRunning) return;
    const myGen = ++this.cycleGeneration;
    this.autonomousRunning = true;

    try {
      // Security Gate: Verify baseline & rules integrity before executing any automated action
      const integrity = this.verifyPolicyIntegrity();
      if (!integrity.valid) {
        this.recordAudit(
          'SYSTEM',
          'SECURITY',
          'Approved baseline or detection policy SHA-256 digest changed unexpectedly',
          'HALT_AUTOMATED_RECOVERY',
          'FAIL_CLOSED_POLICY_LOCK',
          'REQUIRE_OPERATOR_SIGNATURE',
          integrity
        );
        return;
      }

      for (const res of this.resources.values()) {
        if (myGen !== this.cycleGeneration) return;

        res.detection = this.evaluateResourceRaw(res);

        if (!res.detection.compromised) {
          if (
            res.detection.decoy_note &&
            !this.auditLogs.some(
              (l) => l.resource_id === res.resource_id && l.action_taken === 'LOG_DECOY_NO_OP'
            )
          ) {
            this.deterministicResolutions++;
            this.recordAudit(
              res.resource_id,
              'DETECTION',
              res.detection.decoy_note,
              'LOG_DECOY_NO_OP',
              'NO_DRIFT_CONFIRMED',
              'NONE',
              { cpu_percent: res.cpu_percent }
            );
          }
          continue;
        }

        if (res.retry_count >= res.max_retries || res.escalated) {
          res.status = 'ESCALATED_ISOLATED';
          res.in_load_balancer = false;
          res.network_isolated = true;
          res.escalated = true;
          res.pipeline_stage = 'ROLLBACK_ESCALATED';
          continue;
        }

        if (!res.before_snapshot) {
          res.before_snapshot = this.captureSnapshot(res);
        }

        res.pipeline_stage = 'DETECT';
        this.recordAudit(
          res.resource_id,
          'DETECTION',
          res.detection.findings.map((f) => f.detail).join('; '),
          'DETECT_COMPROMISE',
          `SEVERITY_${res.detection.severity}`,
          'NONE',
          { findings: res.detection.findings }
        );

        if (withDelays) await sleep(550);
        if (myGen !== this.cycleGeneration) return;

        while (res.retry_count < res.max_retries) {
          if (myGen !== this.cycleGeneration) return;

          res.pipeline_stage = 'QUARANTINE';
          res.status = 'QUARANTINED';
          res.in_load_balancer = false;
          res.network_isolated = true;

          this.recordAudit(
            res.resource_id,
            'QUARANTINE',
            `Confirmed ${res.detection.severity} compromise; automatic isolation triggered`,
            'QUARANTINE_AND_DRAIN',
            `REMOVED_FROM_${this.loadBalancerPool}`,
            'NONE',
            { attempt: res.retry_count + 1, network_isolated: true }
          );

          if (withDelays) await sleep(550);
          if (myGen !== this.cycleGeneration) return;

          res.pipeline_stage = 'REBUILD';
          res.status = 'REBUILDING';
          const expected = this.baseline.workloads[res.resource_id];

          res.image = expected.approved_image;
          res.open_ports = [...expected.allowed_ports];
          res.running_processes = [...expected.allowed_processes];

          if (res.simulate_validation_failure) {
            res.config_hash = 'sha256:corrupt_post_rebuild_mismatch_99e1';
            const nextHealth: HealthChecks = {};
            for (const chk of expected.required_health_checks) {
              nextHealth[chk] = chk === 'webhook_sig' || chk === 'http_health' ? 'FAIL' : 'PASS';
            }
            res.health_checks = nextHealth;
          } else {
            res.config_hash = expected.approved_config_hash;
            res.cpu_percent = Number((22 + Math.random() * 11).toFixed(1));
            res.memory_percent = Number((36 + Math.random() * 10).toFixed(1));
            const nextHealth: HealthChecks = {};
            for (const chk of expected.required_health_checks) {
              nextHealth[chk] = 'PASS';
            }
            res.health_checks = nextHealth;
          }

          this.recordAudit(
            res.resource_id,
            'REBUILD',
            'Quarantined workload terminated and rebuilt from approved baseline artifact',
            'REBUILD_FROM_BASELINE',
            `APPLIED_${expected.approved_image}`,
            'NONE',
            { attempt: res.retry_count + 1, image: res.image }
          );

          if (withDelays) await sleep(550);
          if (myGen !== this.cycleGeneration) return;

          res.pipeline_stage = 'VALIDATE';
          res.status = 'VALIDATING';
          const checks = {
            image_version_match: res.image === expected.approved_image,
            config_hash_match: res.config_hash === expected.approved_config_hash,
            unauthorized_ports_absent: res.open_ports.every((p) =>
              expected.allowed_ports.includes(p)
            ),
            unauthorized_processes_absent: res.running_processes.every((p) =>
              expected.allowed_processes.includes(p)
            ),
            health_endpoints_pass: expected.required_health_checks.every(
              (chk) => res.health_checks[chk] === 'PASS'
            ),
          };
          const passed = Object.values(checks).every(Boolean);

          res.validation_results = {
            resource_id: res.resource_id,
            timestamp: new Date().toISOString(),
            passed,
            checks,
          };
          res.detection = this.evaluateResourceRaw(res);

          this.recordAudit(
            res.resource_id,
            'VALIDATION',
            'Executing 5 mandatory baseline and health validation checks',
            'RUN_MANDATORY_VALIDATION',
            passed ? 'ALL_CHECKS_PASSED' : 'VALIDATION_FAILED',
            passed ? 'NONE' : 'FAIL_CLOSED_DENY_RESTORE',
            { attempt: res.retry_count + 1, checks }
          );

          if (withDelays) await sleep(500);
          if (myGen !== this.cycleGeneration) return;

          if (passed) {
            res.status = 'HEALTHY';
            res.in_load_balancer = true;
            res.network_isolated = false;
            res.pipeline_stage = 'RETURN_TO_SERVICE';
            res.event_note =
              'Restored from approved baseline and validated across all mandatory checks';
            this.deterministicResolutions++;

            this.recordAudit(
              res.resource_id,
              'RETURN_TO_SERVICE',
              'All mandatory validation checks passed',
              'RETURN_TO_SERVICE',
              `REGISTERED_IN_${this.loadBalancerPool}`,
              'NONE',
              { attempt: res.retry_count + 1 }
            );
            break;
          } else {
            res.retry_count += 1;
            res.in_load_balancer = false;
            res.network_isolated = true;
            const exhausted = res.retry_count >= res.max_retries;
            res.escalated = exhausted;
            res.status = exhausted ? 'ESCALATED_ISOLATED' : 'QUARANTINED';
            res.pipeline_stage = exhausted ? 'ROLLBACK_ESCALATED' : 'QUARANTINE';

            const failedChecks = Object.entries(checks)
              .filter(([, v]) => !v)
              .map(([k]) => k);

            this.recordAudit(
              res.resource_id,
              'ROLLBACK',
              `Validation failed (${failedChecks.join(', ')}); attempt ${res.retry_count}/${res.max_retries}`,
              'FAIL_CLOSED_ROLLBACK_AND_ESCALATE',
              exhausted ? 'ISOLATED_AND_ESCALATED' : 'ISOLATED_RETRY_QUEUED',
              exhausted ? 'KEEP_ISOLATED_AND_ESCALATE_SECOPS' : 'KEEP_ISOLATED_RETRY_REBUILD',
              {
                failed_checks: failedChecks,
                retry_count: res.retry_count,
                max_retries: res.max_retries,
              }
            );

            if (exhausted) {
              this.deterministicResolutions++;
              res.event_note =
                'Fail-closed safety active: validation failed after max retries; resource remains isolated from load balancer and escalated';
              break;
            }
            if (withDelays) await sleep(500);
          }
        }
      }
      this.lastCycleAt = new Date().toISOString();
    } finally {
      if (myGen === this.cycleGeneration) {
        this.autonomousRunning = false;
      }
    }
  }

  public getCachedBrief(signature: string): IncidentBriefResult | null {
    const entry = this.aiBriefCache.get(signature);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.aiBriefCache.delete(signature);
      return null;
    }
    this.aiCacheHits++;
    return { ...entry.data, cached: true, tokens_used: 0 };
  }

  public setCachedBrief(signature: string, brief: IncidentBriefResult) {
    this.aiBriefCache.set(signature, {
      expiresAt: Date.now() + this.aiCacheTtlMs,
      data: brief,
    });
  }

  public getCompactIncidentContext(resourceId: string) {
    const res = this.resources.get(resourceId);
    if (!res) return null;
    const expected = this.baseline.workloads[resourceId];
    // Strip raw bulky telemetry; sanitize strings to prevent prompt injection
    const sanitize = (s: string) => s.replace(/[<>{}]/g, '').slice(0, 140);
    return {
      resource_id: res.resource_id,
      type: res.resource_type,
      status: res.status,
      in_lb: res.in_load_balancer,
      retries: `${res.retry_count}/${res.max_retries}`,
      before_image: res.before_snapshot?.image ?? res.image,
      approved_image: expected?.approved_image ?? 'unknown',
      before_ports: res.before_snapshot?.open_ports ?? res.open_ports,
      allowed_ports: expected?.allowed_ports ?? [],
      unexpected_procs: (res.before_snapshot?.running_processes ?? res.running_processes)
        .filter((p) => !(expected?.allowed_processes ?? []).includes(p))
        .map(sanitize),
      failed_validation: res.validation_results
        ? Object.entries(res.validation_results.checks)
            .filter(([, ok]) => !ok)
            .map(([k]) => k)
        : [],
    };
  }

  public getState() {
    const resourceList = Array.from(this.resources.values());
    const total = resourceList.length;
    const healthy = resourceList.filter((r) => r.status === 'HEALTHY').length;
    const isolated = resourceList.filter((r) => r.network_isolated || !r.in_load_balancer).length;
    const escalated = resourceList.filter((r) => r.escalated).length;
    const activeThreats = resourceList.filter(
      (r) =>
        r.detection.compromised && r.status !== 'ESCALATED_ISOLATED' && r.status !== 'QUARANTINED'
    ).length;

    return {
      simulation_id: this.simulationId,
      load_balancer_pool: this.loadBalancerPool,
      baseline_version: this.baseline.baseline_version,
      organization: this.baseline.organization,
      autonomous_running: this.autonomousRunning,
      last_cycle_at: this.lastCycleAt,
      rules: this.rules,
      security: {
        policy_integrity: this.verifyPolicyIntegrity(),
        audit_integrity: this.verifyAuditChain(),
        fail_closed_mode: (process.env.FAIL_CLOSED_MODE || 'true').toLowerCase() === 'true',
        shell_execution_disabled: true,
        policy_valid: this.policyIntegrityValid,
      },
      efficiency: {
        deterministic_first: (process.env.DETERMINISTIC_FIRST || 'true').toLowerCase() === 'true',
        deterministic_resolutions: this.deterministicResolutions,
        ai_calls_made: this.aiCallsMade,
        ai_cache_hits: this.aiCacheHits,
        ai_tokens_consumed: this.aiTokensConsumed,
        ai_daily_token_budget: this.aiDailyTokenBudget,
        ai_model: process.env.AI_MODEL || 'gemini-3.1-flash-lite',
      },
      summary: {
        total_servers: total,
        healthy_servers: healthy,
        isolated_servers: isolated,
        escalated_servers: escalated,
        active_threats: activeThreats,
        recovered_servers: resourceList.filter(
          (r) => r.before_snapshot !== null && r.status === 'HEALTHY'
        ).length,
      },
      resources: resourceList,
      baseline: this.baseline.workloads,
      action_catalogue: this.actionCatalogue,
      audit_logs: this.auditLogs,
    };
  }
}
