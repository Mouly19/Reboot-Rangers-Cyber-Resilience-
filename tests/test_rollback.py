"""Unit tests for fail-closed rollback and retry escalation."""

from backend.data_loader import load_baseline
from backend.monitor import InfrastructureMonitor
from backend.recovery_engine import restore_from_baseline
from backend.rollback import execute_fail_closed_rollback
from backend.validation import validate_restored_resource


def test_fail_closed_keeps_unvalidated_isolated() -> None:
    monitor = InfrastructureMonitor()
    baseline = load_baseline()
    res = monitor.get_resource("payment-relay-ctr-06")
    res["in_load_balancer"] = False

    restore_from_baseline(res, baseline)
    val = validate_restored_resource(res, baseline)
    assert val["passed"] is False

    rb1 = execute_fail_closed_rollback(res, val, max_retries=2)
    assert res["in_load_balancer"] is False
    assert rb1["escalated"] is False

    rb2 = execute_fail_closed_rollback(res, val, max_retries=2)
    assert res["in_load_balancer"] is False
    assert rb2["escalated"] is True
    assert res["status"] == "ESCALATED_ISOLATED"
