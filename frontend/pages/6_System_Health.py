"""System Health before/after comparison page."""

import streamlit as st
from backend.data_loader import load_baseline
from backend.monitor import InfrastructureMonitor

st.header("System Health & Baseline Comparison")
monitor = InfrastructureMonitor()
baseline = load_baseline()
for res in monitor.list_resources():
    expected = baseline["workloads"].get(res["resource_id"], {})
    st.subheader(res["resource_id"])
    col1, col2 = st.columns(2)
    col1.write("Current State")
    col1.json({"image": res["image"], "ports": res["open_ports"], "health": res["health_checks"]})
    col2.write("Approved Baseline")
    col2.json({"image": expected.get("approved_image"), "ports": expected.get("allowed_ports")})
