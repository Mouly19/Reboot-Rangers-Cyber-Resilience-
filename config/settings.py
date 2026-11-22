"""System settings and paths for the Self-Healing Infrastructure engine."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
CONFIG_DIR = BASE_DIR / "config"
LOGS_DIR = BASE_DIR / "logs"

EVENTS_FILE = DATA_DIR / "infrastructure_events.json"
BASELINE_FILE = DATA_DIR / "approved_baseline.json"
ACTION_CATALOGUE_FILE = DATA_DIR / "action_catalogue.csv"
DETECTION_RULES_FILE = CONFIG_DIR / "detection_rules.json"

AUDIT_LOG_FILE = LOGS_DIR / "audit.log"
AUDIT_DB_FILE = LOGS_DIR / "audit.db"

MAX_RECOVERY_RETRIES = int(os.environ.get("MAX_RECOVERY_RETRIES", "2"))
FAIL_CLOSED_MODE = os.environ.get("FAIL_CLOSED_MODE", "true").lower() == "true"
SIMULATION_ONLY = os.environ.get("SIMULATION_ONLY", "true").lower() == "true"
DETERMINISTIC_FIRST = os.environ.get("DETERMINISTIC_FIRST", "true").lower() == "true"
AUDIT_HASH_CHAIN_ENABLED = os.environ.get("AUDIT_HASH_CHAIN_ENABLED", "true").lower() == "true"
BASELINE_INTEGRITY_ENFORCED = os.environ.get("BASELINE_INTEGRITY_ENFORCED", "true").lower() == "true"
