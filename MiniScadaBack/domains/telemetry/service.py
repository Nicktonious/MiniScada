"""
Сервисный слой аналитики и запросов временных рядов (TelemetryQueryService).
Обеспечивает валидацию фильтров времени, агрегацию, прореживание точек для графиков
и формирование типизированных ответов API.
"""

from __future__ import annotations

import datetime
import logging
from typing import Any, Dict, List, Optional, Union

from MiniScadaBack.domains.telemetry.models import (
    TelemetryFilter,
    TelemetryHistoryRecord,
    TelemetryHistoryResponse,
    TelemetryPointRead,
)
from MiniScadaBack.domains.telemetry.repository import TelemetryHistoryRepository

logger = logging.getLogger("MiniScadaBack.TelemetryQueryService")


class TelemetryQueryService:
    """
    Application Service для чтения и аналитики временных рядов телеметрии.
    """

    def __init__(self, repository: TelemetryHistoryRepository) -> None:
        self.repository = repository

    async def query_history(
        self,
        filters: TelemetryFilter,
        downsample_limit: Optional[int] = None,
    ) -> TelemetryHistoryResponse:
        """
        Выборка точек истории с валидацией интервала и опциональным даунсэмплированием.
        """
        records = await self.repository.query_history(filters)

        # Преобразование ORM-записей в DTO чтения
        points: List[TelemetryPointRead] = [
            TelemetryPointRead(
                id=r.id or 0,
                recorded_at=r.recorded_at,
                device_id=r.device_id,
                channel_id=r.channel_id,
                channel_type=r.channel_type,
                raw_value=r.raw_value,
                eng_value=r.eng_value,
                quality=r.quality,
                unit=r.unit,
            )
            for r in records
        ]

        # Опциональное прореживание (Decimation / Downsampling) для UI-графиков
        if downsample_limit and len(points) > downsample_limit:
            points = self._decimate_points(points, target_count=downsample_limit)

        return TelemetryHistoryResponse(
            count=len(points),
            points=points,
        )

    async def get_channel_statistics(
        self,
        device_id: str,
        channel_id: str,
        from_time: Optional[Union[str, datetime.datetime]] = None,
        to_time: Optional[Union[str, datetime.datetime]] = None,
    ) -> Dict[str, Any]:
        """
        Расчет базовой описательной статистики аналогового сигнала за период
        (минимум, максимум, среднее, количество валидных измерений).
        """
        filters = TelemetryFilter(
            device_id=device_id,
            channel_id=channel_id,
            from_time=from_time,
            to_time=to_time,
            limit=10000,
        )
        records = await self.repository.query_history(filters)
        valid_values = [r.eng_value for r in records if r.eng_value is not None and r.quality == "GOOD"]

        if not valid_values:
            return {
                "device_id": device_id,
                "channel_id": channel_id,
                "count": 0,
                "min": None,
                "max": None,
                "avg": None,
            }

        return {
            "device_id": device_id,
            "channel_id": channel_id,
            "count": len(valid_values),
            "min": round(min(valid_values), 4),
            "max": round(max(valid_values), 4),
            "avg": round(sum(valid_values) / len(valid_values), 4),
        }

    @staticmethod
    def _decimate_points(
        points: List[TelemetryPointRead],
        target_count: int,
    ) -> List[TelemetryPointRead]:
        """
        Равномерное прореживание списка точек с сохранением граничных отсчетов.
        """
        if len(points) <= target_count or target_count <= 2:
            return points

        step = (len(points) - 1) / (target_count - 1)
        sampled: List[TelemetryPointRead] = []
        for i in range(target_count):
            index = int(round(i * step))
            sampled.append(points[index])
        return sampled
