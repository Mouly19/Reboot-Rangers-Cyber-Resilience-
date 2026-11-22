"""Threat Detection page."""

import streamlit as st
from backend.data_loader import load_baseline, load_detection_rules
from backend.detection_engine import evaluate_resource
from backend.monitor import InfrastructureMonitor

st.header("Threat Detection")
monitor = InfrastructureMonitor()
baseline = load_baseline()
rules = load_detection_rules()

for res in monitor.list_resources():
    ev = evaluate_resource(res, baseline, rules)
    if ev["compromised"]:
        st.error(f"{res['resource_id']} — Severity: {ev['severity']}")
        st.json(ev["findings"])
    elif ev.get("decoy_note"):
        st.info(f"{res['resource_id']} — {ev['decoy_note']}")
