"""
FastAPI маршруты для телеметрии, исторических графиков и потока событий (SSE).
Интегрирован с TelemetryQueryService и EventBus через внедрение зависимостей (DI).
"""

from __future__ import annotations

import asyncio
import datetime
import json
import logging
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse

from MiniScadaBack.events.sse import format_sse
from MiniScadaBack.dependencies import (
    get_event_bus,
    get_poller,
    get_telemetry_query_service,
)
from MiniScadaBack.domains.telemetry.models import (
    TelemetryFilter,
    TelemetryHistoryResponse,
)
from MiniScadaBack.domains.telemetry.service import TelemetryQueryService
from MiniScadaBack.events.bus import EventBus

logger = logging.getLogger("MiniScadaBack.TelemetryRoutes")

router = APIRouter(tags=["Telemetry & Events"])


@router.get(
    "/telemetry/history",
    response_model=TelemetryHistoryResponse,
    summary="Выборка исторических временных рядов телеметрии",
    description="Возвращает массив точек телеметрии с фильтрацией по устройству, каналу, диапазону времени и прореживанием.",
)
async def get_telemetry_history(
    device_id: Optional[str] = Query(default=None, description="Идентификатор Modbus устройства"),
    channel_id: Optional[str] = Query(default=None, description="Идентификатор канала"),
    from_time: Optional[str] = Query(default=None, alias="from", description="Начало периода (ISO 8601)"),
    from_alt: Optional[str] = Query(default=None, alias="from_time", description="Начало периода (ISO 8601, альтернативный ключ)"),
    to_time: Optional[str] = Query(default=None, alias="to", description="Окончание периода (ISO 8601)"),
    to_alt: Optional[str] = Query(default=None, alias="to_time", description="Окончание периода (ISO 8601, альтернативный ключ)"),
    limit: int = Query(default=1000, ge=1, le=10000, description="Максимальное количество точек"),
    downsample_limit: Optional[int] = Query(
        default=None,
        ge=2,
        le=5000,
        description="Опциональный лимит точек после равномерного прореживания для графиков",
    ),
    service: TelemetryQueryService = Depends(get_telemetry_query_service),
) -> TelemetryHistoryResponse:
    """Выполняет фильтрованную выборку исторических точек телеметрии."""
    effective_from = from_time or from_alt
    effective_to = to_time or to_alt
    filters = TelemetryFilter(
        device_id=device_id,
        channel_id=channel_id,
        from_time=effective_from,
        to_time=effective_to,
        limit=limit,
    )
    return await service.query_history(filters=filters, downsample_limit=downsample_limit)


@router.get(
    "/telemetry/statistics",
    response_model=Dict[str, Any],
    summary="Статистика аналогового канала за интервал времени",
    description="Рассчитывает min, max, avg и количество валидных измерений аналогового сигнала.",
)
async def get_channel_statistics(
    device_id: str = Query(..., description="Идентификатор устройства"),
    channel_id: str = Query(..., description="Идентификатор канала"),
    from_time: Optional[str] = Query(default=None, alias="from", description="Начало периода (ISO 8601)"),
    from_alt: Optional[str] = Query(default=None, alias="from_time", description="Начало периода (ISO 8601, альтернативный ключ)"),
    to_time: Optional[str] = Query(default=None, alias="to", description="Окончание периода (ISO 8601)"),
    to_alt: Optional[str] = Query(default=None, alias="to_time", description="Окончание периода (ISO 8601, альтернативный ключ)"),
    service: TelemetryQueryService = Depends(get_telemetry_query_service),
) -> Dict[str, Any]:
    """Возвращает агрегированную описательную статистику канала."""
    return await service.get_channel_statistics(
        device_id=device_id,
        channel_id=channel_id,
        from_time=from_time or from_alt,
        to_time=to_time or to_alt,
    )


@router.get(
    "/latest",
    response_model=Dict[str, Any],
    summary="Получить последний срез телеметрии",
    description="Возвращает последний зафиксированный срез значений всех опрашиваемых каналов из шины событий.",
)
async def get_latest_telemetry(
    event_bus: EventBus = Depends(get_event_bus),
) -> Dict[str, Any]:
    """Возвращает актуальный кэшированный срез телеметрии."""
    last = event_bus.get_last_telemetry()
    if last is not None and isinstance(last, dict) and "timestamp" in last:
        return last
    return {
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "poll_interval_s": 5.0,
        "devices": {},
    }


@router.get(
    "/events",
    summary="Поток телеметрии в реальном времени (Server-Sent Events)",
    description="Устанавливает постоянное HTTP-соединение text/event-stream для передачи срезов телеметрии в React UI.",
    responses={
        200: {
            "content": {"text/event-stream": {}},
            "description": "Бесконечный поток SSE событий телеметрии",
        }
    },
)
async def stream_events(
    event_bus: EventBus = Depends(get_event_bus),
) -> StreamingResponse:
    """Асинхронный генератор потока Server-Sent Events, подключенный к шине событий."""
    loop = asyncio.get_running_loop()
    client_queue: asyncio.Queue[Any] = asyncio.Queue(maxsize=100)

    def on_telemetry(sender: Any = None, **kwargs: Any) -> None:
        data = kwargs.get("data")
        if data is not None:
            try:
                loop.call_soon_threadsafe(client_queue.put_nowait, data)
            except asyncio.QueueFull:
                logger.warning("Очередь SSE клиента переполнена, кадр пропущен")

    event_bus.subscribe_telemetry(on_telemetry)

    async def sse_generator():
        try:
            # Отправляем последний снимок при подключении
            last = event_bus.get_last_telemetry()
            if last is not None:
                yield format_sse(last)
            else:
                yield f": ping - connection established at {datetime.datetime.now(datetime.timezone.utc).isoformat()}\n\n"

            while True:
                try:
                    data = await asyncio.wait_for(client_queue.get(), timeout=15.0)
                    yield format_sse(data)
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        except (asyncio.CancelledError, GeneratorExit):
            pass
        finally:
            event_bus.unsubscribe_telemetry(on_telemetry)

    return StreamingResponse(
        sse_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
            "Access-Control-Allow-Origin": "*",
        },
    )


@router.get(
    "/health",
    response_model=Dict[str, Any],
    summary="Проверка работоспособности сервиса (Health Check)",
    description="Возвращает статус готовности бэкенда и текущее системное время UTC.",
)
async def health_check(
    event_bus: EventBus = Depends(get_event_bus),
    poller: Optional[Any] = Depends(get_poller),
) -> Dict[str, Any]:
    """Легковесный эндпоинт для проверки доступности бэкенда из UI и orchestrator."""
    last_telemetry = event_bus.get_last_telemetry()
    devices_count = len(poller.devices) if poller and hasattr(poller, "devices") else 0
    return {
        "status": "UP",
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "devices_monitored": devices_count,
        "has_telemetry": last_telemetry is not None,
        "last_telemetry_timestamp": last_telemetry.get("timestamp") if last_telemetry else None,
    }
