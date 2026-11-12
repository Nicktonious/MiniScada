"""
Настройки конфигурации бэкенда MiniScadaBack.
"""

from __future__ import annotations

import os
import pathlib

# Базовые пути проекта
BACKEND_DIR = pathlib.Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
DEFAULT_CONFIG_DIR = PROJECT_ROOT / "Common" / "devices"
DEFAULT_SINGLE_CONFIG = PROJECT_ROOT / "Common" / "device_config.example.json"
DEFAULT_TWINS_CONFIG = PROJECT_ROOT / "Common" / "digital_twins.json"
DEFAULT_DB_PATH = PROJECT_ROOT / "Common" / "scada.db"

class AppConfig:
    """Параметры конфигурации приложения."""
    
    # Путь к файлу базы данных SQLite (или DSN для реляционного хранилища)
    DB_PATH: pathlib.Path = pathlib.Path(
        os.getenv("SCADA_DB_PATH", str(DEFAULT_DB_PATH))
    )

    # Путь к каталогу или файлу с JSON-конфигурациями устройств Modbus
    CONFIG_PATH: pathlib.Path = pathlib.Path(
        os.getenv("SCADA_CONFIG_PATH", str(DEFAULT_CONFIG_DIR if DEFAULT_CONFIG_DIR.exists() else DEFAULT_SINGLE_CONFIG))
    )

    # Путь к файлу конфигураций цифровых двойников
    TWINS_CONFIG_PATH: pathlib.Path = pathlib.Path(
        os.getenv("SCADA_TWINS_CONFIG_PATH", str(DEFAULT_TWINS_CONFIG))
    )
    
    # Интервал опроса Modbus-устройств в секундах (строго 5 секунд согласно ТЗ)
    POLL_INTERVAL_SECONDS: float = float(os.getenv("SCADA_POLL_INTERVAL_SECONDS", "5.0"))
    START_POLLER: bool = os.getenv("SCADA_START_POLLER", "true").lower() in ("true", "1", "yes")

    # Фоновая запись истории телеметрии (TelemetryHistoryRecorder)
    ENABLE_HISTORY_RECORDER: bool = os.getenv("SCADA_ENABLE_HISTORY_RECORDER", "true").lower() in ("true", "1", "yes")
    HISTORY_BATCH_SIZE: int = int(os.getenv("SCADA_HISTORY_BATCH_SIZE", "50"))
    HISTORY_FLUSH_INTERVAL_SECONDS: float = float(os.getenv("SCADA_HISTORY_FLUSH_INTERVAL_SECONDS", "1.0"))
    
    # Параметры веб-сервера Flask
    HOST: str = os.getenv("SCADA_SERVER_HOST", "0.0.0.0")
    PORT: int = int(os.getenv("SCADA_SERVER_PORT", "5001"))
    DEBUG: bool = os.getenv("SCADA_DEBUG", "false").lower() in ("true", "1", "yes")
    
    # CORS разрешенные источники
    CORS_ORIGIN: str = os.getenv("SCADA_CORS_ORIGIN", "*")
