"""
Паттерн Repository для сохранения и выборки временных рядов телеметрии каналов.
Поддерживает SQLite и спроектирован для совместимости с PostgreSQL (scada_channel_telemetry_history).
"""

from __future__ import annotations

from abc import ABC, abstractmethod
import logging
import sqlite3
import threading
from typing import Any, Callable, List, Optional

from MiniScadaBack.history.models import DataPointDTO

logger = logging.getLogger("MiniScadaBack.HistoryRepository")


class BaseHistoryRepository(ABC):
    """Абстрактный интерфейс репозитория временных рядов телеметрии."""

    @abstractmethod
    def save_batch(self, points: List[DataPointDTO]) -> int:
        """Сохраняет пакет точек телеметрии в базу данных. Возвращает число сохраненных записей."""

    @abstractmethod
    def query_history(
        self,
        device_id: Optional[str] = None,
        channel_id: Optional[str] = None,
        from_time: Optional[str] = None,
        to_time: Optional[str] = None,
        limit: int = 1000,
    ) -> List[DataPointDTO]:
        """Выбирает срез истории телеметрии с фильтрацией по устройству, каналу и временному интервалу."""

    @abstractmethod
    def count_records(self) -> int:
        """Возвращает общее количество сохраненных записей истории."""

    @abstractmethod
    def clear_history(self) -> int:
        """Очищает историю телеметрии."""


class DatabaseHistoryRepository(BaseHistoryRepository):
    """
    Реализация репозитория истории телеметрии в реляционной БД (SQLite / PostgreSQL).
    Обеспечивает транзакционную пакетную вставку через executemany и быстрые выборки по индексам.
    """

    def __init__(
        self,
        dsn_or_path: str = ":memory:",
        connection_factory: Optional[Callable[[], Any]] = None,
    ) -> None:
        self.dsn_or_path = dsn_or_path
        self._lock = threading.RLock()
        self._conn = (
            connection_factory()
            if connection_factory
            else sqlite3.connect(dsn_or_path, check_same_thread=False)
        )
        self._conn.row_factory = sqlite3.Row
        self._ensure_schema()

    def _ensure_schema(self) -> None:
        with self._lock, self._conn:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scada_channel_telemetry_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    recorded_at TIMESTAMP NOT NULL,
                    device_id TEXT NOT NULL,
                    channel_id TEXT NOT NULL,
                    channel_type TEXT NOT NULL,
                    raw_value REAL,
                    eng_value REAL,
                    quality TEXT NOT NULL DEFAULT 'GOOD',
                    unit TEXT
                )
                """
            )
            self._conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_telemetry_history_query
                ON scada_channel_telemetry_history (device_id, channel_id, recorded_at DESC)
                """
            )
            self._conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_telemetry_history_timestamp
                ON scada_channel_telemetry_history (recorded_at)
                """
            )

    def save_batch(self, points: List[DataPointDTO]) -> int:
        if not points:
            return 0

        rows = [
            (
                p.recorded_at,
                p.device_id,
                p.channel_id,
                p.channel_type,
                p.raw_value,
                p.eng_value,
                p.quality,
                p.unit,
            )
            for p in points
        ]

        with self._lock, self._conn:
            self._conn.executemany(
                """
                INSERT INTO scada_channel_telemetry_history (
                    recorded_at, device_id, channel_id, channel_type,
                    raw_value, eng_value, quality, unit
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                rows,
            )

        logger.debug("Сохранено %d точек телеметрии в историю", len(rows))
        return len(rows)

    def query_history(
        self,
        device_id: Optional[str] = None,
        channel_id: Optional[str] = None,
        from_time: Optional[str] = None,
        to_time: Optional[str] = None,
        limit: int = 1000,
    ) -> List[DataPointDTO]:
        conditions: List[str] = []
        params: List[Any] = []

        if device_id:
            conditions.append("device_id = ?")
            params.append(device_id)

        if channel_id:
            conditions.append("channel_id = ?")
            params.append(channel_id)

        if from_time:
            conditions.append("recorded_at >= ?")
            params.append(from_time)

        if to_time:
            conditions.append("recorded_at <= ?")
            params.append(to_time)

        where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
        query = f"""
            SELECT recorded_at, device_id, channel_id, channel_type, raw_value, eng_value, quality, unit
            FROM scada_channel_telemetry_history
            {where_clause}
            ORDER BY recorded_at DESC
            LIMIT ?
        """
        params.append(max(1, min(limit, 10000)))

        with self._lock:
            cursor = self._conn.execute(query, params)
            rows = cursor.fetchall()

        results: List[DataPointDTO] = []
        for r in rows:
            results.append(
                DataPointDTO(
                    recorded_at=str(r["recorded_at"]),
                    device_id=r["device_id"],
                    channel_id=r["channel_id"],
                    channel_type=r["channel_type"],
                    raw_value=float(r["raw_value"]) if r["raw_value"] is not None else None,
                    eng_value=float(r["eng_value"]) if r["eng_value"] is not None else None,
                    quality=r["quality"],
                    unit=r["unit"],
                )
            )
        return results

    def count_records(self) -> int:
        with self._lock:
            cursor = self._conn.execute("SELECT COUNT(*) FROM scada_channel_telemetry_history")
            row = cursor.fetchone()
            return int(row[0]) if row else 0

    def clear_history(self) -> int:
        with self._lock, self._conn:
            cursor = self._conn.execute("DELETE FROM scada_channel_telemetry_history")
            return cursor.rowcount
