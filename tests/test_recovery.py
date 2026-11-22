"""Unit tests for quarantine and baseline recovery."""

from backend.data_loader import load_baseline
from backend.monitor import InfrastructureMonitor
from backend.quarantine import quarantine_resource
from backend.recovery_engine import restore_from_baseline


def test_quarantine_and_restore() -> None:
    monitor = InfrastructureMonitor()
    baseline = load_baseline()
    res = monitor.get_resource("order-api-vm-01")

    q = quarantine_resource(res, monitor.load_balancer_pool)
    assert res["in_load_balancer"] is False
    assert q["status"] == "QUARANTINED"

    restore_from_baseline(res, baseline)
    assert res["image"] == baseline["workloads"]["order-api-vm-01"]["approved_image"]
    assert res["open_ports"] == baseline["workloads"]["order-api-vm-01"]["allowed_ports"]
