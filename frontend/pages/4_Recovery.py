"""Automated Recovery workflow page."""

import streamlit as st
from backend.data_loader import load_action_catalogue

st.header("Automated Recovery Catalogue & Workflow")
st.write("Pipeline: DETECT -> QUARANTINE -> REBUILD/RESTORE -> VALIDATE -> RETURN TO SERVICE")
st.dataframe(load_action_catalogue(), use_container_width=True)
