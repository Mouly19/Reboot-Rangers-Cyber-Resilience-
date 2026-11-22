"""Audit Logs page."""

import streamlit as st
from backend.audit_logger import AuditLogger

st.header("Audit Logs & Rollback History")
st.dataframe(AuditLogger().fetch_history(), use_container_width=True)
