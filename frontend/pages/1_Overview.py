"""Overview Dashboard page."""

import streamlit as st

from backend.data_loader import load_baseline, load_detection_rules
from backend.detection_engine import evaluate_resource
from backend.monitor import InfrastructureMonitor
from backend.audit_logger import AuditLogger

st.header("Overview Dashboard")

monitor = InfrastructureMonitor()
baseline = load_baseline()
rules = load_detection_rules()
resources = monitor.list_resources()
evaluations = [evaluate_resource(r, baseline, rules) for r in resources]

total = len(resources)
compromised = sum(1 for e in evaluations if e["compromised"])
healthy = total - compromised

c1, c2, c3 = st.columns(3)
c1.metric("Total Servers", total)
c2.metric("Healthy Servers", healthy)
c3.metric("Compromised / Drifted", compromised)

st.subheader("Recent Audit Incidents")
st.dataframe(AuditLogger().fetch_history()[:10], use_container_width=True)
