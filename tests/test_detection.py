"""Unit tests for detection_engine.py."""

from backend.data_loader import load_baseline, load_detection_rules
from backend.detection_engine import evaluate_resource
from backend.monitor import InfrastructureMonitor


def test_detects_compromised_and_ignores_decoy() -> None:
    monitor = InfrastructureMonitor()
    baseline = load_baseline()
    rules = load_detection_rules()

    order_api = evaluate_resource(monitor.get_resource("order-api-vm-01"), baseline, rules)
    assert order_api["compromised"] is True
    assert order_api["severity"] == "CRITICAL"

    decoy = evaluate_resource(monitor.get_resource("inventory-ctr-04"), baseline, rules)
    assert decoy["compromised"] is False
    assert decoy["decoy_note"] is not None
