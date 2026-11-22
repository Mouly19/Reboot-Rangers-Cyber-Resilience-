"""Streamlit entry dashboard for the Reboot Rangers Self-Healing Infrastructure prototype."""

import streamlit as st

from backend.audit_logger import AuditLogger
from backend.data_loader import load_baseline, load_detection_rules
from backend.decision_engine import decide_mitigation
from backend.detection_engine import evaluate_resource
from backend.monitor import InfrastructureMonitor
from backend.quarantine import quarantine_resource
from backend.recovery_engine import restore_from_baseline
from backend.rollback import execute_fail_closed_rollback
from backend.validation import validate_restored_resource

st.set_page_config(
    page_title="Reboot Rangers — Self-Healing Infrastructure",
    layout="wide",
)


def run_autonomous_cycle() -> None:
    monitor = InfrastructureMonitor()
    baseline = load_baseline()
    rules = load_detection_rules()
    logger = AuditLogger()

    for res in monitor.list_resources():
        detection = evaluate_resource(res, baseline, rules)
        decision = decide_mitigation(res, detection, rules)
        if not decision["execute"]:
            if decision["action"] == "LOG_DECOY_NO_OP":
                logger.log_event(
                    res["resource_id"],
                    "DETECTION",
                    decision["reason"],
                    "LOG_DECOY_NO_OP",
                    "NO_DRIFT_CONFIRMED",
                )
            continue

        quarantine_resource(res, monitor.load_balancer_pool)
        logger.log_event(
            res["resource_id"],
            "QUARANTINE",
            decision["reason"],
            "QUARANTINE_AND_DRAIN",
            "ISOLATED_FROM_ALB",
        )

        restore_from_baseline(res, baseline)
        logger.log_event(
            res["resource_id"],
            "REBUILD",
            "Approved baseline artifact applied",
            "REBUILD_FROM_BASELINE",
            "REBUILT_PENDING_VALIDATION",
        )

        val = validate_restored_resource(res, baseline)
        if val["passed"]:
            logger.log_event(
                res["resource_id"],
                "RETURN_TO_SERVICE",
                "All mandatory validation checks passed",
                "RETURN_TO_SERVICE",
                "HEALTHY",
            )
        else:
            rb = execute_fail_closed_rollback(
                res, val, rules.get("max_recovery_retries", 2)
            )
            logger.log_event(
                res["resource_id"],
                "ROLLBACK",
                f"Failed validation checks: {rb['failed_checks']}",
                "FAIL_CLOSED_ROLLBACK",
                "ISOLATED",
                rollback_decision=rb["decision"],
            )


st.title("Reboot Rangers — Self-Healing Infrastructure")
st.write("Autonomous detection, quarantine, baseline restoration, validation, and fail-closed rollback.")

if st.button("Execute Autonomous Healing Cycle"):
    run_autonomous_cycle()
    st.success("Autonomous cycle completed and recorded to audit trail.")
