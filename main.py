"""CLI entrypoint for running the autonomous self-healing infrastructure loop."""

from frontend.dashboard import run_autonomous_cycle

if __name__ == "__main__":
    run_autonomous_cycle()
    print("Self-healing autonomous cycle completed. Audit trail saved to logs/audit.log and logs/audit.db.")
