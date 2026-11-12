"""
Пакет config_manager: загрузка, валидация и DTO конфигурации Modbus TCP устройств.
"""

from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.config_manager.models import (
    AICoefficientDTO,
    AICoefficientsDTO,
    ChannelDTO,
    DeviceDTO,
    PhysicalRangeDTO,
    TcpEndpointDTO,
)
from MiniScadaBack.config_manager.repository import (
    BaseConfigRepository,
    JsonFileConfigRepository,
    merge_device_dto_into_raw,
)

__all__ = [
    "ConfigManager",
    "DeviceDTO",
    "ChannelDTO",
    "TcpEndpointDTO",
    "PhysicalRangeDTO",
    "AICoefficientsDTO",
    "AICoefficientDTO",
    "BaseConfigRepository",
    "JsonFileConfigRepository",
    "merge_device_dto_into_raw",
]
