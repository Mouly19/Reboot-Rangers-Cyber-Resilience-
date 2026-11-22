"""Rebuilds quarantined resources from the approved baseline artifact."""

from typing import Any, Dict


def restore_from_baseline(resource: Dict[str, Any], baseline: Dict[str, Any]) -> Dict[str, Any]:
    rid = resource["resource_id"]
    expected = baseline["workloads"][rid]

    resource["status"] = "REBUILDING"
    resource["image"] = expected["approved_image"]
    resource["open_ports"] = list(expected["allowed_ports"])
    resource["running_processes"] = list(expected["allowed_processes"])

    if resource.get("simulate_validation_failure"):
        # Preserve simulated persistent integrity failure to verify fail-closed safety
        resource["config_hash"] = "sha256:corrupt_post_rebuild_mismatch"
        resource["health_checks"] = {
            chk: ("FAIL" if chk == "webhook_sig" else "PASS")
            for chk in expected["required_health_checks"]
        }
    else:
        resource["config_hash"] = expected["approved_config_hash"]
        resource["cpu_percent"] = 24.5
        resource["memory_percent"] = 38.2
        resource["health_checks"] = {chk: "PASS" for chk in expected["required_health_checks"]}

    resource["status"] = "REBUILT_PENDING_VALIDATION"
    return {
        "resource_id": rid,
        "restored_image": resource["image"],
        "restored_ports": resource["open_ports"],
        "status": resource["status"],
    }
