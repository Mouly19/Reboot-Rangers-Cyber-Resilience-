"""Records all detection, quarantine, recovery, validation, and rollback decisions with SHA-256 hash chaining."""

import hashlib
import json
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List

from config.settings import AUDIT_DB_FILE, AUDIT_HASH_CHAIN_ENABLED, AUDIT_LOG_FILE, LOGS_DIR

GENESIS_HASH = "0" * 64


class AuditLogger:
    def __init__(self) -> None:
        LOGS_DIR.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _init_db(self) -> None:
        with sqlite3.connect(AUDIT_DB_FILE) as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS audit_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    resource_id TEXT NOT NULL,
                    stage TEXT NOT NULL,
                    trigger_reason TEXT NOT NULL,
                    action_taken TEXT NOT NULL,
                    result TEXT NOT NULL,
                    rollback_decision TEXT NOT NULL,
                    details_json TEXT NOT NULL,
                    prev_hash TEXT NOT NULL DEFAULT '',
                    entry_hash TEXT NOT NULL DEFAULT ''
                )
                """
            )
            conn.commit()

    def _last_hash(self) -> str:
        with sqlite3.connect(AUDIT_DB_FILE) as conn:
            row = conn.execute(
                "SELECT entry_hash FROM audit_events ORDER BY id DESC LIMIT 1"
            ).fetchone()
        return row[0] if row and row[0] else GENESIS_HASH

    @staticmethod
    def _compute_hash(
        prev_hash: str,
        ts: str,
        resource_id: str,
        stage: str,
        action_taken: str,
        result: str,
        rollback_decision: str,
    ) -> str:
        canonical = "|".join(
            [prev_hash, ts, resource_id, stage, action_taken, result, rollback_decision]
        )
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def log_event(
        self,
        resource_id: str,
        stage: str,
        trigger_reason: str,
        action_taken: str,
        result: str,
        rollback_decision: str = "NONE",
        details: Dict[str, Any] | None = None,
    ) -> Dict[str, Any]:
        ts = datetime.now(timezone.utc).isoformat()
        payload = details or {}
        prev_hash = self._last_hash() if AUDIT_HASH_CHAIN_ENABLED else ""
        entry_hash = (
            self._compute_hash(
                prev_hash, ts, resource_id, stage, action_taken, result, rollback_decision
            )
            if AUDIT_HASH_CHAIN_ENABLED
            else ""
        )

        entry = {
            "timestamp": ts,
            "resource_id": resource_id,
            "stage": stage,
            "trigger_reason": trigger_reason,
            "action_taken": action_taken,
            "result": result,
            "rollback_decision": rollback_decision,
            "details": payload,
            "prev_hash": prev_hash,
            "entry_hash": entry_hash,
        }

        with AUDIT_LOG_FILE.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(entry) + "\n")

        with sqlite3.connect(AUDIT_DB_FILE) as conn:
            conn.execute(
                """
                INSERT INTO audit_events (
                    timestamp, resource_id, stage, trigger_reason,
                    action_taken, result, rollback_decision, details_json,
                    prev_hash, entry_hash
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ts,
                    resource_id,
                    stage,
                    trigger_reason,
                    action_taken,
                    result,
                    rollback_decision,
                    json.dumps(payload),
                    prev_hash,
                    entry_hash,
                ),
            )
            conn.commit()

        return entry

    def verify_chain(self) -> Dict[str, Any]:
        with sqlite3.connect(AUDIT_DB_FILE) as conn:
            rows = conn.execute(
                """
                SELECT timestamp, resource_id, stage, action_taken,
                       result, rollback_decision, prev_hash, entry_hash
                FROM audit_events
                ORDER BY id ASC
                """
            ).fetchall()

        expected_prev = GENESIS_HASH
        for idx, r in enumerate(rows):
            ts, rid, stage, action, result, rb, prev_h, entry_h = r
            if prev_h != expected_prev:
                return {"valid": False, "verified_entries": idx}
            computed = self._compute_hash(prev_h, ts, rid, stage, action, result, rb)
            if entry_h != computed:
                return {"valid": False, "verified_entries": idx}
            expected_prev = entry_h

        return {"valid": True, "verified_entries": len(rows)}

    def fetch_history(self) -> List[Dict[str, Any]]:
        with sqlite3.connect(AUDIT_DB_FILE) as conn:
            rows = conn.execute(
                """
                SELECT timestamp, resource_id, stage, trigger_reason,
                       action_taken, result, rollback_decision, details_json,
                       prev_hash, entry_hash
                FROM audit_events
                ORDER BY id DESC
                """
            ).fetchall()
        return [
            {
                "timestamp": r[0],
                "resource_id": r[1],
                "stage": r[2],
                "trigger_reason": r[3],
                "action_taken": r[4],
                "result": r[5],
                "rollback_decision": r[6],
                "details": json.loads(r[7]),
                "prev_hash": r[8],
                "entry_hash": r[9],
            }
            for r in rows
        ]
