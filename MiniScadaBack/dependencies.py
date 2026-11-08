"""
Модуль внедрения зависимостей (Dependency Injection) для FastAPI приложения MiniScada.
Предоставляет фабрики зависимостей (Depends) для сессий БД, шины событий,
поллера и доменных сервисов.
"""

from __future__ import annotations

from typing import Any, AsyncGenerator, Optional

from fastapi import Depends
from sqlmodel.ext.asyncio.session import AsyncSession

from MiniScadaBack.database.session import get_session
from MiniScadaBack.domains.devices.service import DeviceService
from MiniScadaBack.domains.telemetry.repository import TelemetryHistoryRepository
from MiniScadaBack.domains.telemetry.service import TelemetryQueryService
from MiniScadaBack.domains.twins.service import DigitalTwinService
from MiniScadaBack.domains.workspaces.repository import WorkspaceRepository
from MiniScadaBack.domains.workspaces.service import WorkspaceService
from MiniScadaBack.events.bus import EventBus, default_event_bus

# Глобальная ссылка на ModbusPoller (если инициализирован в процессе)
_runtime_poller: Optional[Any] = None


def set_runtime_poller(poller: Any) -> None:
    """Устанавливает экземпляр активного ModbusPoller для внедрения в рантайм."""
    global _runtime_poller
    _runtime_poller = poller


def get_poller() -> Optional[Any]:
    """FastAPI Dependency: поставщик активного рантайма ModbusPoller."""
    return _runtime_poller


def get_event_bus() -> EventBus:
    """FastAPI Dependency: поставщик шины событий (EventBus)."""
    return default_event_bus


async def get_workspace_service(
    session: AsyncSession = Depends(get_session),
    poller: Optional[Any] = Depends(get_poller),
    event_bus: EventBus = Depends(get_event_bus),
) -> WorkspaceService:
    """
    FastAPI Dependency: фабрика WorkspaceService с привязкой к сессии запроса.
    """
    repo = WorkspaceRepository(session)
    return WorkspaceService(repository=repo, poller=poller, event_bus=event_bus)


async def get_device_service(
    workspace_service: WorkspaceService = Depends(get_workspace_service),
) -> DeviceService:
    """
    FastAPI Dependency: проекция DeviceService поверх активного рабочего пространства.
    """
    return DeviceService(workspace_service=workspace_service)


async def get_twin_service(
    workspace_service: WorkspaceService = Depends(get_workspace_service),
) -> DigitalTwinService:
    """
    FastAPI Dependency: проекция DigitalTwinService поверх активного рабочего пространства.
    """
    return DigitalTwinService(workspace_service=workspace_service)


async def get_telemetry_query_service(
    session: AsyncSession = Depends(get_session),
) -> TelemetryQueryService:
    """
    FastAPI Dependency: фабрика TelemetryQueryService для выборки и аналитики временных рядов.
    """
    repo = TelemetryHistoryRepository(session)
    return TelemetryQueryService(repository=repo)
