"""
Репозиторий временных рядов (Time-Series) телеметрии каналов.
Спроектировано для эффективной пакетной вставки и аналитических выборок.
"""

from __future__ import annotations

import datetime
import logging
from typing import List, Optional, Sequence, Union

from sqlalchemy import func
from sqlmodel import delete, select
from sqlmodel.ext.asyncio.session import AsyncSession

from MiniScadaBack.domains.telemetry.models import (
    TelemetryFilter,
    TelemetryHistoryRecord,
    TelemetryPointCreate,
)

logger = logging.getLogger("MiniScadaBack.TelemetryRepository")


class TelemetryHistoryRepository:
    """
    Асинхронный репозиторий для таблицы scada_channel_telemetry_history.
    Использует единый AsyncSession для интеграции в Unit of Work.
    """

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def save_batch(
        self,
        points: Sequence[Union[TelemetryPointCreate, TelemetryHistoryRecord]],
    ) -> int:
        """
        Пакетная вставка точек телеметрии в базу данных.
        Автоматически приводит метки времени к UTC.
        """
        if not points:
            return 0

        now_utc = datetime.datetime.now(datetime.timezone.utc)
        records_to_insert: List[TelemetryHistoryRecord] = []

        for p in points:
            if isinstance(p, TelemetryHistoryRecord):
                records_to_insert.append(p)
            else:
                ts = p.recorded_at or now_utc
                if isinstance(ts, str):
                    clean_ts = ts.replace("Z", "+00:00")
                    dt_val = datetime.datetime.fromisoformat(clean_ts)
                else:
                    dt_val = ts

                rec = TelemetryHistoryRecord(
                    recorded_at=dt_val,
                    device_id=p.device_id,
                    channel_id=p.channel_id,
                    channel_type=p.channel_type,
                    raw_value=p.raw_value,
                    eng_value=p.eng_value,
                    quality=p.quality,
                    unit=p.unit,
                )
                records_to_insert.append(rec)

        self.session.add_all(records_to_insert)
        await self.session.flush()
        return len(records_to_insert)

    async def query_history(
        self,
        filters: TelemetryFilter,
    ) -> List[TelemetryHistoryRecord]:
        """
        Выборка среза истории телеметрии с фильтрацией по устройству, каналу и временному диапазону.
        """
        stmt = select(TelemetryHistoryRecord)

        if filters.device_id:
            stmt = stmt.where(TelemetryHistoryRecord.device_id == filters.device_id)

        if filters.channel_id:
            stmt = stmt.where(TelemetryHistoryRecord.channel_id == filters.channel_id)

        if filters.from_time:
            from_dt = (
                datetime.datetime.fromisoformat(filters.from_time.replace("Z", "+00:00").replace(" ", "+"))
                if isinstance(filters.from_time, str)
                else filters.from_time
            )
            stmt = stmt.where(TelemetryHistoryRecord.recorded_at >= from_dt)

        if filters.to_time:
            to_dt = (
                datetime.datetime.fromisoformat(filters.to_time.replace("Z", "+00:00").replace(" ", "+"))
                if isinstance(filters.to_time, str)
                else filters.to_time
            )
            stmt = stmt.where(TelemetryHistoryRecord.recorded_at <= to_dt)

        limit_val = max(1, min(filters.limit, 10000))
        stmt = stmt.order_by(TelemetryHistoryRecord.recorded_at.desc()).limit(limit_val)

        results = (await self.session.exec(stmt)).all()
        return list(results)

    async def count_records(
        self,
        device_id: Optional[str] = None,
        channel_id: Optional[str] = None,
    ) -> int:
        """Подсчет общего количества записей в таблице истории телеметрии."""
        stmt = select(func.count(TelemetryHistoryRecord.id))
        if device_id:
            stmt = stmt.where(TelemetryHistoryRecord.device_id == device_id)
        if channel_id:
            stmt = stmt.where(TelemetryHistoryRecord.channel_id == channel_id)

        count_val = (await self.session.exec(stmt)).one()
        return int(count_val)

    async def clear_history(self) -> int:
        """Очистка всей таблицы истории телеметрии."""
        stmt = delete(TelemetryHistoryRecord)
        res = await self.session.exec(stmt)
        await self.session.flush()
        return res.rowcount or 0
