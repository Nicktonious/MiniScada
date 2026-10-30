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
from MiniScadaBack.config_manager.twin_repository import TwinConfigManager
from MiniScadaBack.events.bus import EventBus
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
) -> Flask:
    """
    Фабрика создания экземпляра Flask приложения.
    
    :param config: Настройки приложения (AppConfig).
    :param start_poller: Запускать ли фоновый поток ModbusPoller сразу.
    :param event_bus: Опциональный экземпляр EventBus (для внедрения зависимостей в тестах).
    :param config_manager: Опциональный менеджер конфигурации (DI).
    :param poller: Опциональный экземпляр ModbusPoller (DI).
    :param twin_manager: Опциональный менеджер цифровых двойников (DI).
    :return: Сконфигурированное приложение Flask.
    """
    app = Flask(__name__)
    cfg = config or AppConfig()

    # 1. Загрузка конфигурации устройств Modbus
    if config_manager is None:
        try:
            config_manager = ConfigManager(cfg.CONFIG_PATH)
            logger.info(
                "Загружена конфигурация из %s: %d Modbus TCP устройств",
                cfg.CONFIG_PATH,
                len(config_manager.devices),
            )
        except Exception as e:
            logger.error("Ошибка при инициализации ConfigManager: %s", e)
            config_manager = None

    # 1b. Загрузка конфигурации цифровых двойников
    if twin_manager is None:
        try:
            twins_path = getattr(cfg, "TWINS_CONFIG_PATH", None)
            if twins_path is not None:
                twin_manager = TwinConfigManager(
                    twins_path=twins_path,
                    device_catalog=(
                        (lambda: config_manager.all_devices) if config_manager is not None else None
                    ),
                )
                logger.info(
                    "Загружено %d цифровых двойников из %s",
                    len(twin_manager.twins),
                    twins_path,
                )
        except Exception as e:
            logger.error("Ошибка при инициализации TwinConfigManager: %s", e)
            twin_manager = None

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

    # 4. Сохранение зависимостей в конфигурацию приложения (Inversion of Control)
    app.config["SCADA_CONFIG"] = cfg
    app.config["CONFIG_MANAGER"] = config_manager
    app.config["TWIN_MANAGER"] = twin_manager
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
                "latest": "/api/latest",
            },
        })

    # 7. Запуск фонового опроса
    if start_poller and modbus_poller is not None:
        # Предотвращаем повторный запуск в режиме Flask reloader
        if not (app.debug and os.environ.get("WERKZEUG_RUN_MAIN") != "true"):
            modbus_poller.start()

            # Корректная остановка при выходе из процесса
            atexit.register(lambda: modbus_poller.stop(timeout=2.0))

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
