"""
Единая точка доступа ко всем SQLModel доменным сущностям, DTO, репозиториям и сервисам MiniScada.
"""

from MiniScadaBack.domains.devices.models import (
    AICoefficient,
    AICoefficients,
    ChannelConfig,
    ChannelType,
    DeviceBatchStatePatch,
    DeviceConfig,
    DeviceImportPayload,
    DeviceImportResponse,
    DevicePolling,
    DevicesListResponse,
    DeviceStatePatch,
    DeviceSummaryRead,
    ModbusTable,
    PhysicalRange,
    TcpEndpoint,
)
from MiniScadaBack.domains.devices.service import DeviceService
from MiniScadaBack.domains.telemetry.models import (
    DateTimeUTC,
    TelemetryFilter,
    TelemetryHistoryRecord,
    TelemetryHistoryResponse,
    TelemetryPointBase,
    TelemetryPointCreate,
    TelemetryPointRead,
)
from MiniScadaBack.domains.telemetry.recorder import TelemetryHistoryRecorder
from MiniScadaBack.domains.telemetry.repository import TelemetryHistoryRepository
from MiniScadaBack.domains.telemetry.service import TelemetryQueryService
from MiniScadaBack.domains.twins.models import (
    ChannelBinding,
    DTDLTelemetry,
    DigitalTwinConfig,
    PropertyDesired,
    PropertyReported,
    PropertyValue,
    TwinComponent,
    TwinImportPayload,
    TwinProperties,
    TwinRelationship,
    TwinsListResponse,
    TwinsResponse,
    TwinType,
)
from MiniScadaBack.domains.twins.service import DigitalTwinService
from MiniScadaBack.domains.workspaces.models import (
    ConfigKind,
    ScadaConfig,
    Workspace,
    WorkspaceBase,
    WorkspaceCreate,
    WorkspaceRead,
    WorkspaceSummaryRead,
    WorkspaceUpdate,
)
from MiniScadaBack.domains.workspaces.repository import (
    ScadaConfigRepository,
    WorkspaceRepository,
)
from MiniScadaBack.domains.workspaces.service import (
    NoActiveWorkspaceError,
    WorkspaceNotFoundError,
    WorkspaceService,
    WorkspaceServiceError,
    WorkspaceValidationError,
)

__all__ = [
    # Workspaces & Configs
    "Workspace",
    "ScadaConfig",
    "WorkspaceBase",
    "WorkspaceCreate",
    "WorkspaceUpdate",
    "WorkspaceRead",
    "WorkspaceSummaryRead",
    "ConfigKind",
    "WorkspaceRepository",
    "ScadaConfigRepository",
    "WorkspaceService",
    "WorkspaceServiceError",
    "NoActiveWorkspaceError",
    "WorkspaceNotFoundError",
    "WorkspaceValidationError",
    # Devices
    "DeviceConfig",
    "ChannelConfig",
    "PhysicalRange",
    "AICoefficients",
    "AICoefficient",
    "TcpEndpoint",
    "DevicePolling",
    "DeviceStatePatch",
    "DeviceBatchStatePatch",
    "DeviceSummaryRead",
    "DeviceImportPayload",
    "DeviceImportResponse",
    "DevicesListResponse",
    "ChannelType",
    "ModbusTable",
    "DeviceService",
    # Digital Twins
    "DigitalTwinConfig",
    "ChannelBinding",
    "DTDLTelemetry",
    "PropertyDesired",
    "PropertyReported",
    "TwinProperties",
    "TwinComponent",
    "TwinRelationship",
    "TwinType",
    "PropertyValue",
    "TwinImportPayload",
    "TwinsListResponse",
    "TwinsResponse",
    "DigitalTwinService",
    # Telemetry
    "DateTimeUTC",
    "TelemetryHistoryRecord",
    "TelemetryPointBase",
    "TelemetryPointCreate",
    "TelemetryPointRead",
    "TelemetryFilter",
    "TelemetryHistoryResponse",
    "TelemetryHistoryRepository",
    "TelemetryQueryService",
    "TelemetryHistoryRecorder",
]
