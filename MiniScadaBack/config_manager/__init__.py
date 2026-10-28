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

__all__ = [
    "ConfigManager",
    "DeviceDTO",
    "ChannelDTO",
    "TcpEndpointDTO",
    "PhysicalRangeDTO",
    "AICoefficientsDTO",
    "AICoefficientDTO",
]
