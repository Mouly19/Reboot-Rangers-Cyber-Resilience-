"""Unit tests for mandatory post-recovery validation."""

from backend.data_loader import load_baseline
from backend.monitor import InfrastructureMonitor
from backend.recovery_engine import restore_from_baseline
from backend.validation import validate_restored_resource


def test_validation_passes_after_clean_restore() -> None:
    monitor = InfrastructureMonitor()
    baseline = load_baseline()
    res = monitor.get_resource("checkout-ctr-02")

    restore_from_baseline(res, baseline)
    result = validate_restored_resource(res, baseline)
    assert result["passed"] is True
    assert res["in_load_balancer"] is True
