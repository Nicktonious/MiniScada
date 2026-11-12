"""
Пакет MiniScadaBack: асинхронный бэкенд SCADA-системы на базе FastAPI и SQLModel.
"""

from MiniScadaBack.config import AppConfig
from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.events.bus import EventBus
from MiniScadaBack.fastapi_app import app, create_fastapi_app
from MiniScadaBack.poller.poller import ModbusPoller

# Алиас для обратной совместимости
create_app = create_fastapi_app

__all__ = [
    "app",
    "create_fastapi_app",
    "create_app",
    "AppConfig",
    "ConfigManager",
    "EventBus",
    "ModbusPoller",
]
