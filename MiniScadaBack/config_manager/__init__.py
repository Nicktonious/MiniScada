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
from MiniScadaBack.config_manager.twin_models import DigitalTwinDTO, TwinChannelBindingDTO, TwinRelationDTO
from MiniScadaBack.config_manager.twin_repository import (
    BaseTwinRepository,
    DatabaseTwinRepository,
    JsonFileTwinRepository,
    TwinConfigManager,
)
from MiniScadaBack.config_manager.workspace_models import (
    WorkspaceDTO,
    WorkspaceSavePayloadDTO,
    WorkspaceSummaryDTO,
)
from MiniScadaBack.config_manager.workspace_repository import (
    BaseWorkspaceRepository,
    DatabaseWorkspaceRepository,
)
from MiniScadaBack.config_manager.workspace_manager import WorkspaceManager

__all__ = [
    "ConfigManager",
    "DeviceDTO",
    "ChannelDTO",
    "TcpEndpointDTO",
    "PhysicalRangeDTO",
    "AICoefficientsDTO",
    "AICoefficientDTO",
    "DigitalTwinDTO",
    "TwinChannelBindingDTO",
    "TwinRelationDTO",
    "BaseTwinRepository",
    "JsonFileTwinRepository",
    "DatabaseTwinRepository",
    "TwinConfigManager",
    "WorkspaceDTO",
    "WorkspaceSavePayloadDTO",
    "WorkspaceSummaryDTO",
    "BaseWorkspaceRepository",
    "DatabaseWorkspaceRepository",
    "WorkspaceManager",
]
