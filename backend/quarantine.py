"""Isolates compromised workloads and removes them from the simulated load balancer."""

from typing import Any, Dict


def quarantine_resource(resource: Dict[str, Any], pool_name: str) -> Dict[str, Any]:
    previous_lb = resource.get("in_load_balancer", True)
    resource["in_load_balancer"] = False
    resource["status"] = "QUARANTINED"
    resource["network_isolated"] = True
    return {
        "resource_id": resource["resource_id"],
        "removed_from_pool": pool_name if previous_lb else "already_drained",
        "network_isolated": True,
        "status": resource["status"],
    }
