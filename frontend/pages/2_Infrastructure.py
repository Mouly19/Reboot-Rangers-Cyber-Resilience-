"""Infrastructure Monitoring page."""

import streamlit as st
from backend.monitor import InfrastructureMonitor

st.header("Infrastructure Monitoring")
monitor = InfrastructureMonitor()
st.dataframe(monitor.list_resources(), use_container_width=True)
