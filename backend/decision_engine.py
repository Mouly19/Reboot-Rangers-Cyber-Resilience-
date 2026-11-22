"""Determines automated mitigation actions from detection findings and policy rules."""

from typing import Any, Dict


def decide_mitigation(
    resource: Dict[str, Any],
    detection: Dict[str, Any],
    rules: Dict[str, Any],
) -> Dict[str, Any]:
    max_retries = rules.get("max_recovery_retries", 2)

    if not detection["compromised"]:
        if detection.get("decoy_note"):
            return {
                "action": "LOG_DECOY_NO_OP",
                "execute": False,
                "reason": detection["decoy_note"],
            }
        return {
            "action": "NO_ACTION",
            "execute": False,
            "reason": "Resource matches approved baseline",
        }

    if resource.get("retry_count", 0) >= max_retries:
        return {
            "action": "ESCALATE_MANUAL_INTERVENTION",
            "execute": False,
            "reason": f"Retry budget exhausted ({max_retries}/{max_retries}); fail-closed isolation enforced",
        }

    if detection["severity"] in rules.get("auto_remediate_severities", ["CRITICAL", "HIGH"]):
        return {
            "action": "QUARANTINE_AND_RECOVER",
            "execute": True,
            "reason": f"Confirmed {detection['severity']} compromise/drift across {len(detection['findings'])} checks",
        }

    return {
        "action": "QUARANTINE_AND_RECOVER",
        "execute": True,
        "reason": "Baseline drift detected; initiating controlled baseline rebuild",
    }
