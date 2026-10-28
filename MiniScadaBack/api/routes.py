"""
Маршруты REST API и SSE контроллера для MiniScadaBack.
"""

from __future__ import annotations

import datetime
import logging
from typing import Any, Optional

from flask import Blueprint, Response, current_app, jsonify, request, stream_with_context

from MiniScadaBack.api.sse import sse_event_stream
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


def _resolve_poller() -> Optional[Any]:
    """Извлекает фоновый поллер из контекста Flask приложения."""
    return current_app.config.get("POLLER")


def _sync_poller_with_config(cfg_mgr: Any) -> None:
    """Синхронизирует список активных устройств в поллере после изменения конфигурации."""
    poller = _resolve_poller()
    if poller is not None and hasattr(poller, "update_devices"):
        poller.update_devices(cfg_mgr.devices)


def _serialize_devices_response(cfg_mgr: Any, active_only: bool = False) -> dict[str, Any]:
    """Формирует стандартный ответ со списком устройств и счетчиками."""
    all_devs = getattr(cfg_mgr, "all_devices", cfg_mgr.devices)
    active_devs = cfg_mgr.devices
    target_devs = active_devs if active_only else all_devs
    devices_list = [dev.model_dump() for dev in target_devs]
    return {
        "count": len(devices_list),
        "active_count": len(active_devs),
        "devices": devices_list,
    }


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
    """Возвращает список Modbus TCP устройств и каналов из конфигурации."""
    cfg_mgr = _resolve_config_manager()
    if not cfg_mgr:
        return jsonify({"error": "ConfigManager не инициализирован"}), 503

    active_only = str(request.args.get("active_only", "false")).lower() in ("true", "1", "yes")
    return jsonify(_serialize_devices_response(cfg_mgr, active_only=active_only))


@api_bp.route("/devices/import", methods=["POST"])
def import_devices() -> Response:
    """
    Импортирует (открывает) конфигурации устройств из переданного JSON.
    Поддерживает параметры replace (заменить текущий список) и save (сохранить в каталог конфигов).
    """
    cfg_mgr = _resolve_config_manager()
    if not cfg_mgr or not hasattr(cfg_mgr, "import_configs"):
        return jsonify({"error": "ConfigManager не поддерживает импорт конфигураций"}), 503

    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"error": "Тело запроса должно содержать валидный JSON"}), 400

    replace = False
    save_to_disk = False
    raw_configs: Any = payload

    if isinstance(payload, dict) and "devices" in payload:
        replace = bool(payload.get("replace", False))
        save_to_disk = bool(payload.get("save", False))
        raw_configs = payload["devices"]
    else:
        replace = str(request.args.get("replace", "false")).lower() in ("true", "1", "yes")
        save_to_disk = str(request.args.get("save", "false")).lower() in ("true", "1", "yes")

    try:
        imported = cfg_mgr.import_configs(
            raw_configs,
            replace=replace,
            save_to_disk=save_to_disk,
        )
        _sync_poller_with_config(cfg_mgr)

        response_data = _serialize_devices_response(cfg_mgr)
        response_data["imported_count"] = len(imported)
        return jsonify(response_data), 200
    except (ValueError, KeyError, TypeError) as err:
        return jsonify({"error": str(err)}), 400


@api_bp.route("/devices/state", methods=["PATCH"])
def update_devices_state() -> Response:
    """
    Пакетное включение или выключение выбранных конфигураций устройств.
    Ожидает JSON: { "device_ids": ["id1", "id2"], "enabled": false }
    """
    cfg_mgr = _resolve_config_manager()
    if not cfg_mgr or not hasattr(cfg_mgr, "set_devices_enabled"):
        return jsonify({"error": "ConfigManager не поддерживает изменение статуса устройств"}), 503

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Ожидается JSON-объект с полями device_ids и enabled"}), 400

    device_ids = payload.get("device_ids")
    enabled = payload.get("enabled")

    if not isinstance(device_ids, list) or not isinstance(enabled, bool):
        return jsonify({"error": "Поле 'device_ids' должно быть списком строк, а 'enabled' — булевым значением"}), 400

    updated = cfg_mgr.set_devices_enabled([str(d) for d in device_ids], enabled)
    _sync_poller_with_config(cfg_mgr)

    response_data = _serialize_devices_response(cfg_mgr)
    response_data["updated_count"] = len(updated)
    return jsonify(response_data), 200


@api_bp.route("/devices/<device_id>/state", methods=["PATCH"])
def update_single_device_state(device_id: str) -> Response:
    """
    Включение или выключение одного устройства по его ID.
    Ожидает JSON: { "enabled": false }
    """
    cfg_mgr = _resolve_config_manager()
    if not cfg_mgr or not hasattr(cfg_mgr, "set_device_enabled"):
        return jsonify({"error": "ConfigManager не поддерживает изменение статуса устройств"}), 503

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict) or not isinstance(payload.get("enabled"), bool):
        return jsonify({"error": "Ожидается JSON-объект с булевым полем 'enabled'"}), 400

    updated_dev = cfg_mgr.set_device_enabled(device_id, payload["enabled"])
    if updated_dev is None:
        return jsonify({"error": f"Устройство '{device_id}' не найдено"}), 404

    _sync_poller_with_config(cfg_mgr)

    response_data = _serialize_devices_response(cfg_mgr)
    response_data["device"] = updated_dev.model_dump()
    return jsonify(response_data), 200


@api_bp.route("/devices/<device_id>", methods=["PUT", "PATCH"])
def update_device_config(device_id: str) -> Response:
    """
    Редактирование параметров устройства и его каналов (alias, адреса регистров,
    единицы измерения, скрытие канала) с сохранением через Repository (JSON-файл или БД).
    """
    cfg_mgr = _resolve_config_manager()
    if not cfg_mgr or not hasattr(cfg_mgr, "update_device"):
        return jsonify({"error": "ConfigManager не поддерживает редактирование устройств"}), 503

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Тело запроса должно быть JSON-объектом конфигурации устройства"}), 400

    persist = str(request.args.get("persist", "true")).lower() not in ("false", "0", "no")

    try:
        updated_dev = cfg_mgr.update_device(device_id, payload, persist=persist)
    except Exception as err:
        return jsonify({"error": f"Ошибка валидации параметров устройства: {err}"}), 400

    if updated_dev is None:
        return jsonify({"error": f"Устройство '{device_id}' не найдено"}), 404

    _sync_poller_with_config(cfg_mgr)

    response_data = _serialize_devices_response(cfg_mgr)
    response_data["device"] = updated_dev.model_dump()
    return jsonify(response_data), 200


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


# ---------------------------------------------------------------------------
# Базовый REST API для Цифровых двойников (Digital Twins)
# ---------------------------------------------------------------------------


def _resolve_twin_manager() -> Optional[Any]:
    """Извлекает менеджер конфигураций цифровых двойников из контекста Flask приложения."""
    tm = current_app.config.get("TWIN_MANAGER")
    if tm is not None and hasattr(tm, "twins"):
        return tm
    return None


def _serialize_twins_response(twin_mgr: Any) -> dict[str, Any]:
    """Формирует стандартный ответ со списком цифровых двойников."""
    twins_list = [t.to_storage_dict() for t in twin_mgr.twins]
    return {
        "count": len(twins_list),
        "twins": twins_list,
    }


@api_bp.route("/twins", methods=["GET"])
def list_twins() -> Response:
    """Возвращает список цифровых двойников."""
    twin_mgr = _resolve_twin_manager()
    if not twin_mgr:
        return jsonify({"error": "TwinConfigManager не инициализирован"}), 503
    return jsonify(_serialize_twins_response(twin_mgr)), 200


@api_bp.route("/twins/import", methods=["POST"])
def import_twins() -> Response:
    """
    Пакетный импорт цифровых двойников из переданного JSON.
    Поддерживает параметры replace (заменить текущий список) и persist (сохранить в хранилище).
    """
    twin_mgr = _resolve_twin_manager()
    if not twin_mgr or not hasattr(twin_mgr, "import_twins"):
        return jsonify({"error": "TwinConfigManager не поддерживает импорт"}), 503

    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"error": "Тело запроса должно содержать валидный JSON"}), 400

    replace = False
    persist = True
    raw_twins: Any = payload

    if isinstance(payload, dict) and "twins" in payload:
        replace = bool(payload.get("replace", False))
        persist = bool(payload.get("persist", payload.get("save", True)))
        raw_twins = payload["twins"]
    else:
        replace = str(request.args.get("replace", "false")).lower() in ("true", "1", "yes")
        persist = str(request.args.get("persist", "true")).lower() not in ("false", "0", "no")

    try:
        imported = twin_mgr.import_twins(raw_twins, replace=replace, persist=persist)
        response_data = _serialize_twins_response(twin_mgr)
        response_data["imported_count"] = len(imported)
        return jsonify(response_data), 200
    except Exception as err:
        return jsonify({"error": f"Ошибка импорта цифровых двойников: {err}"}), 400


@api_bp.route("/twins/<twin_id>", methods=["PUT", "PATCH"])
def upsert_twin(twin_id: str) -> Response:
    """Создает или обновляет конфигурацию цифрового двойника с сохранением через Repository."""
    twin_mgr = _resolve_twin_manager()
    if not twin_mgr or not hasattr(twin_mgr, "upsert_twin"):
        return jsonify({"error": "TwinConfigManager не поддерживает сохранение двойников"}), 503

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Тело запроса должно быть JSON-объектом цифрового двойника"}), 400

    persist = str(request.args.get("persist", "true")).lower() not in ("false", "0", "no")

    try:
        saved_twin = twin_mgr.upsert_twin(twin_id, payload, persist=persist)
    except Exception as err:
        return jsonify({"error": f"Ошибка валидации цифрового двойника: {err}"}), 400

    response_data = _serialize_twins_response(twin_mgr)
    response_data["twin"] = saved_twin.to_storage_dict()
    return jsonify(response_data), 200


@api_bp.route("/twins/<twin_id>", methods=["DELETE"])
def delete_twin(twin_id: str) -> Response:
    """Удаляет цифровой двойник по его twin_id."""
    twin_mgr = _resolve_twin_manager()
    if not twin_mgr or not hasattr(twin_mgr, "delete_twin"):
        return jsonify({"error": "TwinConfigManager не поддерживает удаление двойников"}), 503

    persist = str(request.args.get("persist", "true")).lower() not in ("false", "0", "no")
    removed = twin_mgr.delete_twin(twin_id, persist=persist)
    if not removed:
        return jsonify({"error": f"Цифровой двойник '{twin_id}' не найден"}), 404

    response_data = _serialize_twins_response(twin_mgr)
    response_data["deleted_twin_id"] = twin_id
    return jsonify(response_data), 200
