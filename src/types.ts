export interface HealthChecks {
  [key: string]: string;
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

export interface BaselineWorkload {
  resource_type: 'VM' | 'Container';
  service_name: string;
  approved_image: string;
  approved_config_hash: string;
  allowed_ports: number[];
  allowed_processes: string[];
  required_health_checks: string[];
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

export interface SystemState {
  simulation_id: string;
  load_balancer_pool: string;
  baseline_version: string;
  organization: string;
  autonomous_running: boolean;
  last_cycle_at: string | null;
  rules: {
    max_recovery_retries: number;
    fail_closed_on_validation_error: boolean;
    auto_remediate_severities: string[];
    require_all_checks_before_restore: boolean;
    decoy_cpu_threshold_note: number;
    known_suspicious_processes: string[];
    known_suspicious_ports: number[];
  };
  security: {
    policy_integrity: {
      valid: boolean;
      baseline_sha256: string;
      rules_sha256: string;
      catalogue_sha256: string;
    };
    audit_integrity: {
      valid: boolean;
      verified_entries: number;
      head_hash: string;
    };
    fail_closed_mode: boolean;
    shell_execution_disabled: boolean;
    policy_valid: boolean;
  };
  efficiency: {
    deterministic_first: boolean;
    deterministic_resolutions: number;
    ai_calls_made: number;
    ai_cache_hits: number;
    ai_tokens_consumed: number;
    ai_daily_token_budget: number;
    ai_model: string;
  };
  summary: {
    total_servers: number;
    healthy_servers: number;
    isolated_servers: number;
    escalated_servers: number;
    active_threats: number;
    recovered_servers: number;
  };
  resources: ResourceRecord[];
  baseline: Record<string, BaselineWorkload>;
  action_catalogue: ActionCatalogueItem[];
  audit_logs: AuditEntry[];
}

export type PageId =
  | 'overview'
  | 'infrastructure'
  | 'detection'
  | 'recovery'
  | 'audit'
  | 'health'
  | 'sandbox';
