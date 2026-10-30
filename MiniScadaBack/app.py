"""
Основное Flask-приложение и фабрика создания приложения MiniScadaBack.
"""

from __future__ import annotations

import atexit
import logging
import os
import pathlib
import sys
from typing import Optional

# Гарантируем доступность пакета MiniScadaBack при прямом запуске скрипта:
# python ./MiniScadaBack/app.py
_CURRENT_DIR = pathlib.Path(__file__).resolve().parent
_PROJECT_ROOT = _CURRENT_DIR.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from flask import Flask, jsonify
from werkzeug.serving import WSGIRequestHandler

# Включаем протокол HTTP/1.1 для предотвращения отправки 'Connection: close' в SSE потоке
WSGIRequestHandler.protocol_version = "HTTP/1.1"

from MiniScadaBack.api.routes import api_bp
from MiniScadaBack.config import AppConfig
from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.config_manager.twin_repository import DatabaseTwinRepository, TwinConfigManager
from MiniScadaBack.config_manager.workspace_manager import WorkspaceManager
from MiniScadaBack.config_manager.workspace_repository import DatabaseWorkspaceRepository
from MiniScadaBack.events.bus import EventBus
from MiniScadaBack.history.recorder import TelemetryHistoryRecorder
from MiniScadaBack.history.repository import DatabaseHistoryRepository
from MiniScadaBack.poller.poller import ModbusPoller

# Настройка логирования
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] [%(name)s]: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("MiniScadaBack.App")


def create_app(
    config: Optional[AppConfig] = None,
    start_poller: bool = True,
    event_bus: Optional[EventBus] = None,
    config_manager: Optional[ConfigManager] = None,
    poller: Optional[ModbusPoller] = None,
    twin_manager: Optional[TwinConfigManager] = None,
    workspace_manager: Optional[WorkspaceManager] = None,
    history_recorder: Optional[TelemetryHistoryRecorder] = None,
) -> Flask:
    """
    Фабрика создания экземпляра Flask приложения.
    
    :param config: Настройки приложения (AppConfig).
    :param start_poller: Запускать ли фоновый поток ModbusPoller сразу.
    :param event_bus: Опциональный экземпляр EventBus (для внедрения зависимостей в тестах).
    :param config_manager: Опциональный менеджер конфигурации (DI).
    :param poller: Опциональный экземпляр ModbusPoller (DI).
    :param twin_manager: Опциональный менеджер цифровых двойников (DI).
    :param workspace_manager: Опциональный менеджер рабочих пространств (DI).
    :return: Сконфигурированное приложение Flask.
    """
    app = Flask(__name__)
    cfg = config or AppConfig()

    custom_config_manager = config_manager is not None
    custom_twin_manager = twin_manager is not None

    # 1. Менеджер конфигураций устройств Modbus (по умолчанию пустой до явного импорта или активации пространства)
    if config_manager is None:
        try:
            config_manager = ConfigManager()
            logger.info("Инициализирован ConfigManager (ожидание импорта или активации рабочего пространства)")
        except Exception as e:
            logger.error("Ошибка при инициализации ConfigManager: %s", e)
            config_manager = None

    # 1b. Менеджер цифровых двойников (по умолчанию пустой до явного импорта или активации пространства)
    if twin_manager is None:
        try:
            twin_manager = TwinConfigManager(
                repository=DatabaseTwinRepository(":memory:"),
                device_catalog=(
                    (lambda: config_manager.all_devices) if config_manager is not None else None
                ),
            )
            logger.info("Инициализирован TwinConfigManager (ожидание импорта или активации рабочего пространства)")
        except Exception as e:
            logger.error("Ошибка при инициализации TwinConfigManager: %s", e)
            twin_manager = None

    # 1c. Инициализация репозитория и менеджера рабочих пространств
    if workspace_manager is None:
        try:
            db_path = getattr(cfg, "DB_PATH", None)
            if db_path is not None:
                db_path.parent.mkdir(parents=True, exist_ok=True)
                ws_repo = DatabaseWorkspaceRepository(str(db_path))
            else:
                ws_repo = DatabaseWorkspaceRepository(":memory:")

            workspace_manager = WorkspaceManager(
                repository=ws_repo,
                config_manager=config_manager,
                twin_manager=twin_manager,
            )

            # Если в БД уже есть активное рабочее пространство, подгружаем его конфигурации (если менеджеры не заданы явно через DI)
            active_ws = workspace_manager.get_active_workspace()
            if active_ws:
                if not custom_config_manager and config_manager is not None:
                    config_manager.import_configs(active_ws.devices, replace=True, save_to_disk=False)
                if not custom_twin_manager and twin_manager is not None:
                    twin_manager.import_twins(active_ws.twins, replace=True, persist=False)
                logger.info(
                    "Активировано сохраненное рабочее пространство из БД: '%s' (%s)",
                    active_ws.name,
                    active_ws.workspace_id,
                )
        except Exception as e:
            logger.error("Ошибка при инициализации WorkspaceManager: %s", e)
            workspace_manager = None

    # 2. Инициализация шины событий
    bus = event_bus or EventBus("scada_bus")

    # 3. Инициализация фонового поллера Modbus
    modbus_poller = poller
    if modbus_poller is None and config_manager is not None:
        modbus_poller = ModbusPoller(
            devices=config_manager.devices,
            event_bus=bus,
            interval_seconds=cfg.POLL_INTERVAL_SECONDS,
        )

    # 3b. Инициализация подсистемы истории телеметрии (Observer)
    if history_recorder is None:
        try:
            db_path = getattr(cfg, "DB_PATH", None)
            history_repo = (
                DatabaseHistoryRepository(str(db_path))
                if db_path is not None
                else DatabaseHistoryRepository(":memory:")
            )
            history_recorder = TelemetryHistoryRecorder(
                repository=history_repo,
                event_bus=bus,
                batch_size=50,
                flush_interval_seconds=1.0,
            )
        except Exception as e:
            logger.error("Ошибка при инициализации TelemetryHistoryRecorder: %s", e)
            history_recorder = None

    # Привязываем синхронизацию поллера к WorkspaceManager
    if workspace_manager is not None:
        def _sync_poller():
            if modbus_poller is not None and config_manager is not None:
                modbus_poller.update_devices(config_manager.devices)
        workspace_manager._sync_poller_callback = _sync_poller

    # 4. Сохранение зависимостей в конфигурацию приложения (Inversion of Control)
    app.config["SCADA_CONFIG"] = cfg
    app.config["CONFIG_MANAGER"] = config_manager
    app.config["TWIN_MANAGER"] = twin_manager
    app.config["WORKSPACE_MANAGER"] = workspace_manager
    app.config["HISTORY_RECORDER"] = history_recorder
    app.config["HISTORY_REPO"] = history_recorder.repository if history_recorder else None
    app.config["EVENT_BUS"] = bus
    app.config["POLLER"] = modbus_poller

    # 5. Регистрация CORS заголовков для веб-клиентов
    @app.after_request
    def add_cors_headers(response):
        origin = getattr(cfg, "CORS_ORIGIN", "*")
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS, PUT, PATCH, DELETE"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        return response

    # 6. Регистрация контроллеров (API Blueprint)
    app.register_blueprint(api_bp)

    @app.route("/", methods=["GET"])
    def index():
        return jsonify({
            "service": "MiniScada Backend API",
            "version": "1.0.0",
            "poll_interval_s": cfg.POLL_INTERVAL_SECONDS,
            "endpoints": {
                "sse_stream": "/api/events",
                "health": "/api/health",
                "devices": "/api/devices",
                "twins": "/api/twins",
                "workspaces": "/api/workspaces",
                "history": "/api/telemetry/history",
                "latest": "/api/latest",
            },
        })

    # 7. Запуск фонового опроса и сборщика истории
    if start_poller and modbus_poller is not None:
        # Предотвращаем повторный запуск в режиме Flask reloader
        if not (app.debug and os.environ.get("WERKZEUG_RUN_MAIN") != "true"):
            modbus_poller.start()

            # Корректная остановка при выходе из процесса
            atexit.register(lambda: modbus_poller.stop(timeout=2.0))

    if start_poller and history_recorder is not None:
        if not (app.debug and os.environ.get("WERKZEUG_RUN_MAIN") != "true"):
            history_recorder.start()
            atexit.register(lambda: history_recorder.stop(timeout=2.0))

    return app


if __name__ == "__main__":
    app_instance = create_app(start_poller=True)
    cfg = app_instance.config["SCADA_CONFIG"]
    logger.info("Запуск веб-сервера на %s:%d", cfg.HOST, cfg.PORT)
    app_instance.run(
        host=cfg.HOST,
        port=cfg.PORT,
        debug=cfg.DEBUG,
        threaded=True,
    )
