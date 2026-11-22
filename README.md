# Self-Healing Infrastructure — Reboot Rangers Cyber Resilience Prototype

Autonomous detection, quarantine, baseline restoration, validation, and fail-closed rollback platform for the Reboot Rangers customer-order portal simulation.

## Environment Setup

1. Copy `.env.example` to `.env` for local runs (`cp .env.example .env`).
2. Configure `GEMINI_API_KEY` only if using optional on-demand AI incident summaries; core detection, quarantine, rebuild, validation, and rollback run 100% deterministically with zero AI token usage.

## Security & Efficiency Controls

- **Zero-Token Deterministic Core**: Detection, decoy filtering, quarantine, baseline restore, and validation run locally in-memory without calling external LLM APIs.
- **Cached & Budgeted AI Briefs**: Optional incident briefs use `gemini-3.1-flash-lite` with compact structural diffs, response caching, cooldowns, and daily token budgets.
- **Control-Plane Hardening**: SHA-256 baseline/policy integrity verification (fail-closed if modified), SHA-256 hash-chained audit logs, strict schema allowlisting, zero OS shell execution, security headers, and anti-DoS rate limiting.

## Architecture

- `frontend/` — Streamlit multi-page console & React/Vite interactive web dashboard
- `backend/` — Detection, decision, quarantine, recovery, validation, rollback, and hash-chained audit logging modules
- `data/` — `infrastructure_events.json`, `approved_baseline.json`, and `action_catalogue.csv`
- `config/` — `settings.py` and `detection_rules.json`
- `logs/` — `audit.log` and `audit.db`
- `tests/` — Unit tests covering detection, recovery, validation, and fail-closed rollback
