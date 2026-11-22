"""Resource telemetry monitor tracking live simulated infrastructure state."""

from copy import deepcopy
from typing import Any, Dict, List

from backend.data_loader import load_events


class InfrastructureMonitor:
    def __init__(self) -> None:
        raw = load_events()
        self.simulation_id = raw.get("simulation_id", "xyz-sim")
        self.load_balancer_pool = raw.get("load_balancer_pool", "xyz-order-portal-alb")
        self.resources: Dict[str, Dict[str, Any]] = {}
        for item in raw.get("resources", []):
            rid = item["resource_id"]
            record = deepcopy(item)
            record.setdefault("status", "MONITORING")
            record.setdefault("retry_count", 0)
            record.setdefault("escalated", False)
            self.resources[rid] = record

    def list_resources(self) -> List[Dict[str, Any]]:
        return list(self.resources.values())

    def get_resource(self, resource_id: str) -> Dict[str, Any]:
        return self.resources[resource_id]
