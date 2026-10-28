"""
Маршруты REST API и SSE контроллера для MiniScadaBack.
"""

from __future__ import annotations

import datetime
import logging
from typing import Optional

from flask import Blueprint, Response, current_app, jsonify, stream_with_context

from MiniScadaBack.api.sse import sse_event_stream
from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.events.bus import EventBus, default_event_bus

logger = logging.getLogger("MiniScadaBack.API")

api_bp = Blueprint("api", __name__, url_prefix="/api")


def _resolve_event_bus() -> EventBus:
    """Извлекает шину событий из контекста Flask приложения."""
    bus = current_app.config.get("EVENT_BUS")
    if isinstance(bus, EventBus):
        return bus
    return default_event_bus


def _resolve_config_manager() -> Optional[Any]:
    """Извлекает менеджер конфигурации из контекста Flask приложения."""
    cm = current_app.config.get("CONFIG_MANAGER")
    if cm is not None and hasattr(cm, "devices"):
        return cm
    return None


@api_bp.route("/events", methods=["GET"])
def sse_events() -> Response:
    """
    SSE эндпоинт (Server-Sent Events) трансляции данных телеметрии.
    
    Подписчик на EventBus. При подключении передает текущий срез и затем
    потоком отправляет обновления каждые 5 секунд при каждом цикле ModbusPoller.
    """
    event_bus = _resolve_event_bus()
    
    response = Response(
        stream_with_context(sse_event_stream(event_bus)),
        mimetype="text/event-stream",
    )
    # Заголовки для предотвращения кэширования и буферизации
    response.headers["Cache-Control"] = "no-cache, no-transform"
    response.headers["Connection"] = "keep-alive"
    response.headers["X-Accel-Buffering"] = "no"
    response.headers["Access-Control-Allow-Origin"] = "*"
    return response


@api_bp.route("/health", methods=["GET"])
def health_check() -> Response:
    """Проверка жизнеспособности сервера и шины данных."""
    event_bus = _resolve_event_bus()
    cfg_mgr = _resolve_config_manager()
    last_telemetry = event_bus.get_last_telemetry()
    
    devices_count = len(cfg_mgr.devices) if cfg_mgr else 0

    return jsonify({
        "status": "UP",
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "devices_monitored": devices_count,
        "has_telemetry": last_telemetry is not None,
        "last_telemetry_timestamp": last_telemetry.get("timestamp") if last_telemetry else None,
    })


@api_bp.route("/devices", methods=["GET"])
def list_devices() -> Response:
    """Возвращает список отфильтрованных Modbus TCP устройств и каналов из конфигурации."""
    cfg_mgr = _resolve_config_manager()
    if not cfg_mgr:
        return jsonify({"error": "ConfigManager не инициализирован"}), 503

    devices_list = [dev.model_dump() for dev in cfg_mgr.devices]
    return jsonify({
        "count": len(devices_list),
        "devices": devices_list,
    })


@api_bp.route("/latest", methods=["GET"])
def get_latest_telemetry() -> Response:
    """Возвращает последний доступный снимок телеметрии в формате JSON."""
    event_bus = _resolve_event_bus()
    last_telemetry = event_bus.get_last_telemetry()
    if last_telemetry is None:
        return jsonify({
            "status": "WAITING_FIRST_POLL",
            "message": "Первый цикл опроса еще не завершился",
        }), 200

    return jsonify(last_telemetry)
