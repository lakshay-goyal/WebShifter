"""Per-tenant daily Pin metrics plus an append/upsert telemetry event feed.

``agent_events`` is the pull feed for platform telemetry (wave B): each row has a
monotonic ``seq`` that changes whenever the row changes, so a consumer stores the last
``seq`` it read and asks for ``after=seq``. Event types: ``pin_published``,
``pin_rate_limited``, ``pin_impression``, ``pin_save``, ``pin_click`` (outbound clicks),
``pin_stale``, ``pin_expired`` and ``live_pin_withdrawn``. Daily metric events are keyed
by (pin, date, metric) and carry the day's count in ``value``.
"""

import hashlib
import json
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

METRIC_EVENTS = {
    "impressions": "pin_impression",
    "saves": "pin_save",
    "outbound_clicks": "pin_click",
}


class SqlitePinAnalyticsRepository:
    def __init__(self, database_path: Path):
        self.database_path = database_path
        database_path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as connection, connection:
            connection.execute("""CREATE TABLE IF NOT EXISTS pin_analytics_daily (
                tenant_id TEXT NOT NULL, pin_id TEXT NOT NULL, provider_pin_id TEXT NOT NULL,
                metric_date TEXT NOT NULL, impressions INTEGER, saves INTEGER,
                outbound_clicks INTEGER, pin_clicks INTEGER, pulled_at TEXT NOT NULL,
                PRIMARY KEY (tenant_id, pin_id, metric_date))""")
            connection.execute("""CREATE TABLE IF NOT EXISTS agent_events (
                seq INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id TEXT NOT NULL,
                event_key TEXT NOT NULL, event_type TEXT NOT NULL, occurred_at TEXT NOT NULL,
                pin_id TEXT, provider_pin_id TEXT, product_id TEXT, value INTEGER,
                payload_json TEXT NOT NULL DEFAULT '{}', UNIQUE (tenant_id, event_key))""")

    def _connect(self):
        connection = sqlite3.connect(self.database_path, timeout=15)
        connection.row_factory = sqlite3.Row
        return connection

    def record_event(
        self,
        tenant_id: str,
        event_type: str,
        occurred_at: datetime | str,
        *,
        key: str | None = None,
        pin_id: str | None = None,
        provider_pin_id: str | None = None,
        product_id: str | None = None,
        value: int | None = None,
        payload: dict | None = None,
    ) -> None:
        occurred = occurred_at.isoformat() if isinstance(occurred_at, datetime) else occurred_at
        event_key = (
            key
            or hashlib.sha256(
                json.dumps([event_type, pin_id, occurred, payload], sort_keys=True).encode()
            ).hexdigest()[:32]
        )
        with closing(self._connect()) as connection, connection:
            self._upsert_event(
                connection,
                tenant_id,
                event_key,
                event_type,
                occurred,
                pin_id,
                provider_pin_id,
                product_id,
                value,
                payload or {},
            )

    @staticmethod
    def _upsert_event(
        connection,
        tenant_id,
        event_key,
        event_type,
        occurred,
        pin_id,
        provider_pin_id,
        product_id,
        value,
        payload,
    ):
        existing = connection.execute(
            "SELECT seq,value,payload_json FROM agent_events WHERE tenant_id=? AND event_key=?",
            (tenant_id, event_key),
        ).fetchone()
        encoded = json.dumps(payload, sort_keys=True)
        if existing and existing["value"] == value and existing["payload_json"] == encoded:
            return
        if existing:
            # Re-insert so a changed value receives a new seq for incremental consumers.
            connection.execute("DELETE FROM agent_events WHERE seq=?", (existing["seq"],))
        connection.execute(
            "INSERT INTO agent_events (tenant_id,event_key,event_type,occurred_at,pin_id,"
            "provider_pin_id,product_id,value,payload_json) VALUES (?,?,?,?,?,?,?,?,?)",
            (
                tenant_id,
                event_key,
                event_type,
                occurred,
                pin_id,
                provider_pin_id,
                product_id,
                value,
                encoded,
            ),
        )

    def save_daily_metrics(
        self, tenant_id: str, pin_id: str, provider_pin_id: str, product_id: str, rows, now
    ) -> int:
        saved = 0
        with closing(self._connect()) as connection, connection:
            for row in rows:
                connection.execute(
                    "INSERT INTO pin_analytics_daily VALUES (?,?,?,?,?,?,?,?,?) "
                    "ON CONFLICT(tenant_id,pin_id,metric_date) DO UPDATE SET "
                    "impressions=excluded.impressions,saves=excluded.saves,"
                    "outbound_clicks=excluded.outbound_clicks,pin_clicks=excluded.pin_clicks,"
                    "pulled_at=excluded.pulled_at",
                    (
                        tenant_id,
                        pin_id,
                        provider_pin_id,
                        row["date"],
                        row["impressions"],
                        row["saves"],
                        row["outbound_clicks"],
                        row["pin_clicks"],
                        now.isoformat(),
                    ),
                )
                for metric, event_type in METRIC_EVENTS.items():
                    if row[metric] is None:
                        continue
                    self._upsert_event(
                        connection,
                        tenant_id,
                        f"{event_type}:{pin_id}:{row['date']}",
                        event_type,
                        f"{row['date']}T00:00:00+00:00",
                        pin_id,
                        provider_pin_id,
                        product_id,
                        row[metric],
                        {"metric_date": row["date"]},
                    )
                saved += 1
        return saved

    def read_analytics_summary(self, tenant_id: str, since: str | None = None) -> dict:
        with closing(self._connect()) as connection:
            clause, parameters = (
                ("AND metric_date>=?", (tenant_id, since)) if since else ("", (tenant_id,))
            )
            per_pin = [
                dict(row)
                for row in connection.execute(
                    "SELECT pin_id,provider_pin_id,SUM(impressions) AS impressions,"
                    "SUM(saves) AS saves,SUM(outbound_clicks) AS outbound_clicks,"
                    "SUM(pin_clicks) AS pin_clicks,MIN(metric_date) AS first_date,"
                    "MAX(metric_date) AS last_date,MAX(pulled_at) AS pulled_at "
                    f"FROM pin_analytics_daily WHERE tenant_id=? {clause} "
                    "GROUP BY pin_id,provider_pin_id ORDER BY impressions DESC LIMIT 500",
                    parameters,
                )
            ]
            daily = [
                dict(row)
                for row in connection.execute(
                    "SELECT metric_date,SUM(impressions) AS impressions,SUM(saves) AS saves,"
                    "SUM(outbound_clicks) AS outbound_clicks FROM pin_analytics_daily "
                    f"WHERE tenant_id=? {clause} GROUP BY metric_date ORDER BY metric_date "
                    "DESC LIMIT 90",
                    parameters,
                )
            ]
        if not per_pin:
            return {
                "coverage": "none",
                "impressions": None,
                "saves": None,
                "outbound_clicks": None,
                "pins": [],
                "daily": [],
                "last_pulled_at": None,
            }

        def total(name):
            values = [item[name] for item in per_pin if item[name] is not None]
            return sum(values) if values else None

        return {
            "coverage": "pinterest_api_organic",
            "impressions": total("impressions"),
            "saves": total("saves"),
            "outbound_clicks": total("outbound_clicks"),
            "pins": per_pin,
            "daily": daily,
            "first_date": min(item["first_date"] for item in per_pin),
            "last_date": max(item["last_date"] for item in per_pin),
            "last_pulled_at": max(item["pulled_at"] for item in per_pin),
        }

    def read_events(self, tenant_id: str, after: int = 0, limit: int = 500) -> dict:
        with closing(self._connect()) as connection:
            rows = [
                {**dict(row), "payload": json.loads(row["payload_json"])}
                for row in connection.execute(
                    "SELECT seq,event_key,event_type,occurred_at,pin_id,provider_pin_id,"
                    "product_id,value,payload_json FROM agent_events WHERE tenant_id=? AND seq>? "
                    "ORDER BY seq LIMIT ?",
                    (tenant_id, after, min(max(limit, 1), 1000)),
                )
            ]
        for row in rows:
            del row["payload_json"]
        return {"events": rows, "next_after": rows[-1]["seq"] if rows else after}
