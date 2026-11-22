"""Mandatory post-recovery validation checks enforcing fail-closed return-to-service."""

from typing import Any, Dict


def validate_restored_resource(resource: Dict[str, Any], baseline: Dict[str, Any]) -> Dict[str, Any]:
    rid = resource["resource_id"]
    expected = baseline["workloads"][rid]

    checks = {
        "image_version_match": resource.get("image") == expected["approved_image"],
        "config_hash_match": resource.get("config_hash") == expected["approved_config_hash"],
        "unauthorized_ports_absent": set(resource.get("open_ports", [])).issubset(
            set(expected["allowed_ports"])
        ),
        "unauthorized_processes_absent": set(resource.get("running_processes", [])).issubset(
            set(expected["allowed_processes"])
        ),
        "health_endpoints_pass": all(
            resource.get("health_checks", {}).get(chk) == "PASS"
            for chk in expected["required_health_checks"]
        ),
    }

    passed = all(checks.values())
    if passed:
        resource["status"] = "HEALTHY"
        resource["in_load_balancer"] = True
        resource["network_isolated"] = False

    return {
        "resource_id": rid,
        "passed": passed,
        "checks": checks,
    }
