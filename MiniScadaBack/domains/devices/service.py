"""
Сервисный слой управления устройствами Modbus TCP (DeviceService).
Является проекцией поверх активного рабочего пространства (WorkspaceService):
- исключает Dual Write Path, гарантируя сохранение в scada_configs активного пространства;
- управляет статусом опроса опрашиваемых устройств (enabled/disabled);
- мгновенно синхронизирует список опрашиваемых устройств в рантайме поллера.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, List, Optional, Sequence

from MiniScadaBack.domains.devices.models import DeviceConfig, DeviceSummaryRead

if TYPE_CHECKING:
    from MiniScadaBack.domains.workspaces.service import WorkspaceService

logger = logging.getLogger("MiniScadaBack.DeviceService")


class DeviceService:
    """
    Application Service для работы с устройствами Modbus TCP.
    Проецирует операции над устройствами на текущее активное рабочее пространство.
    """

    def __init__(self, workspace_service: WorkspaceService) -> None:
        self.workspace_service = workspace_service

    async def list_devices(self, active_only: bool = False) -> List[DeviceConfig]:
        """
        Возвращает список устройств текущего активного пространства.
        """
        return await self.workspace_service.get_active_devices(active_only=active_only)

    async def list_device_summaries(self) -> List[DeviceSummaryRead]:
        """
        Возвращает краткие сводки об устройствах для таблиц и выпадающих списков.
        """
        devices = await self.list_devices()
        return [
            DeviceSummaryRead(
                device_id=d.device_id,
                name=d.name,
                slave_id=d.slave_id,
                enabled=d.enabled,
                endpoint=f"{d.tcp.host}:{d.tcp.port}",
                channel_count=len(d.channels),
            )
            for d in devices
        ]

    async def get_device(self, device_id: str) -> Optional[DeviceConfig]:
        """
        Загружает конфигурацию конкретного устройства по его строковому ID.
        """
        devices = await self.list_devices()
        for dev in devices:
            if dev.device_id == device_id:
                return dev
        return None

    async def save_device(self, device: DeviceConfig) -> DeviceConfig:
        """
        Создает или обновляет спецификацию устройства в активном рабочем пространстве.
        """
        return await self.workspace_service.save_device_in_active_workspace(device)

    async def import_devices(
        self,
        devices: Sequence[DeviceConfig],
        replace: bool = False,
    ) -> int:
        """
        Пакетный импорт устройств в активное рабочее пространство.
        """
        return await self.workspace_service.import_devices_to_active_workspace(
            devices=devices,
            replace=replace,
        )

    async def set_device_enabled(
        self,
        device_id: str,
        enabled: bool,
    ) -> Optional[DeviceConfig]:
        """
        Включает или выключает опрос одного устройства с мгновенным обновлением поллера.
        """
        return await self.workspace_service.set_device_enabled_in_active_workspace(
            device_id=device_id,
            enabled=enabled,
        )

    async def set_devices_batch_enabled(
        self,
        device_ids: List[str],
        enabled: bool,
    ) -> List[str]:
        """
        Массовое изменение активности опроса списка устройств.
        """
        return await self.workspace_service.set_devices_batch_enabled_in_active_workspace(
            device_ids=device_ids,
            enabled=enabled,
        )
