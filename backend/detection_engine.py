"""Compares live resource telemetry against approved baselines and threat signatures."""

from typing import Any, Dict, List


def evaluate_resource(
    resource: Dict[str, Any],
    baseline: Dict[str, Any],
    rules: Dict[str, Any],
) -> Dict[str, Any]:
    rid = resource["resource_id"]
    expected = baseline["workloads"].get(rid)

    findings: List[Dict[str, str]] = []
    suspicious_ports_cfg = set(rules.get("known_suspicious_ports", []))
    suspicious_procs_cfg = {p.lower() for p in rules.get("known_suspicious_processes", [])}
    suspicious_keywords = [k.lower() for k in rules.get("suspicious_process_keywords", [])]

    open_ports = resource.get("open_ports", [])
    running_procs = resource.get("running_processes", [])

    if expected:
        allowed_ports = set(expected.get("allowed_ports", []))
        allowed_procs = set(expected.get("allowed_processes", []))
        unauthorized_ports = [
            p for p in open_ports if p not in allowed_ports or p in suspicious_ports_cfg
        ]
        unauthorized_procs = [
            p
            for p in running_procs
            if p not in allowed_procs
            or p.lower() in suspicious_procs_cfg
            or any(kw in p.lower() for kw in suspicious_keywords)
        ]
    else:
        unauthorized_ports = [p for p in open_ports if p in suspicious_ports_cfg]
        unauthorized_procs = [
            p
            for p in running_procs
            if p.lower() in suspicious_procs_cfg
            or any(kw in p.lower() for kw in suspicious_keywords)
        ]

    if unauthorized_ports:
        findings.append({
            "type": "unauthorized_port",
            "severity": "HIGH",
            "detail": f"Unauthorized/suspicious open ports detected: {unauthorized_ports}",
        })

    if unauthorized_procs:
        findings.append({
            "type": "unauthorized_process",
            "severity": "CRITICAL",
            "detail": f"Suspicious/unauthorized services running: {unauthorized_procs}",
        })

    if expected:
        if resource.get("image") != expected.get("approved_image"):
            findings.append({
                "type": "outdated_image",
                "severity": "MEDIUM",
                "detail": f"Image mismatch: running {resource.get('image')} vs approved {expected.get('approved_image')}",
            })

        if resource.get("config_hash") != expected.get("approved_config_hash"):
            findings.append({
                "type": "config_hash_mismatch",
                "severity": "HIGH",
                "detail": "Configuration hash deviates from approved cryptographic baseline",
            })

    failing_checks = [
        name for name, state in resource.get("health_checks", {}).items() if state != "PASS"
    ]
    if failing_checks:
        findings.append({
            "type": "health_check_failure",
            "severity": "HIGH",
            "detail": f"Health checks failing or degraded: {failing_checks}",
        })

    severity_rank = {"NONE": 0, "LOW": 1, "MEDIUM": 2, "HIGH": 3, "CRITICAL": 4}
    highest = "NONE"
    for f in findings:
        if severity_rank[f["severity"]] > severity_rank[highest]:
            highest = f["severity"]

    decoy_note = None
    if not findings and resource.get("cpu_percent", 0) >= rules.get("decoy_cpu_threshold_note", 80.0):
        decoy_note = "Elevated CPU telemetry within approved baseline invariants (no drift)"

    return {
        "resource_id": rid,
        "compromised": len(findings) > 0,
        "severity": highest,
        "findings": findings,
        "decoy_note": decoy_note,
    }
