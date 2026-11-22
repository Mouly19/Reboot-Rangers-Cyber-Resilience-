"""Loads JSON and CSV datasets for infrastructure telemetry, baselines, and action catalogue."""

import csv
import json
from pathlib import Path
from typing import Any, Dict, List

from config.settings import (
    ACTION_CATALOGUE_FILE,
    BASELINE_FILE,
    DETECTION_RULES_FILE,
    EVENTS_FILE,
)


def load_json(path: Path) -> Dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def load_events() -> Dict[str, Any]:
    return load_json(EVENTS_FILE)


def load_baseline() -> Dict[str, Any]:
    return load_json(BASELINE_FILE)


def load_detection_rules() -> Dict[str, Any]:
    return load_json(DETECTION_RULES_FILE)


def load_action_catalogue() -> List[Dict[str, str]]:
    with ACTION_CATALOGUE_FILE.open("r", encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))
