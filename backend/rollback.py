"""Fail-closed rollback and escalation logic when validation fails or retries are exhausted."""

from typing import Any, Dict


def execute_fail_closed_rollback(
    resource: Dict[str, Any],
    validation_result: Dict[str, Any],
    max_retries: int,
) -> Dict[str, Any]:
    resource["retry_count"] = resource.get("retry_count", 0) + 1
    resource["in_load_balancer"] = False
    resource["network_isolated"] = True

    exhausted = resource["retry_count"] >= max_retries
    if exhausted:
        resource["status"] = "ESCALATED_ISOLATED"
        resource["escalated"] = True
        decision = "KEEP_ISOLATED_AND_ESCALATE"
    else:
        resource["status"] = "QUARANTINED_ROLLBACK"
        decision = "KEEP_ISOLATED_RETRY_SCHEDULED"

    failed_checks = [k for k, v in validation_result["checks"].items() if not v]
    return {
        "resource_id": resource["resource_id"],
        "decision": decision,
        "retry_count": resource["retry_count"],
        "max_retries": max_retries,
        "escalated": resource["escalated"],
        "failed_checks": failed_checks,
    }
