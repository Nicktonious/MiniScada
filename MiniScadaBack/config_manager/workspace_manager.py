"""
Менеджер рабочих пространств (WorkspaceManager).
Отвечает за валидацию конфигураций устройств и цифровых двойников,
их сохранение в БД через репозиторий и синхронизацию состояния
в рантайме (ConfigManager, TwinConfigManager, ModbusPoller).
"""

from __future__ import annotations

import logging
import threading
from typing import Any, Callable, Dict, List, Optional, Set

from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.config_manager.models import DeviceDTO
from MiniScadaBack.config_manager.twin_models import DigitalTwinDTO
from MiniScadaBack.config_manager.twin_repository import TwinConfigManager
from MiniScadaBack.config_manager.workspace_models import (
    WorkspaceDTO,
    WorkspaceSavePayloadDTO,
    WorkspaceSummaryDTO,
)
from MiniScadaBack.config_manager.workspace_repository import (
    BaseWorkspaceRepository,
    DatabaseWorkspaceRepository,
)

logger = logging.getLogger("MiniScadaBack.WorkspaceManager")


class WorkspaceManager:
    """
    Высокоуровневый фасад управления рабочими пространствами.
    """

    def __init__(
        self,
        repository: BaseWorkspaceRepository,
        config_manager: Optional[ConfigManager] = None,
        twin_manager: Optional[TwinConfigManager] = None,
        sync_poller_callback: Optional[Callable[[], None]] = None,
    ) -> None:
        self._repository = repository
        self._config_manager = config_manager
        self._twin_manager = twin_manager
        self._sync_poller_callback = sync_poller_callback
        self._lock = threading.RLock()

    @property
    def repository(self) -> BaseWorkspaceRepository:
        return self._repository

    def list_workspaces(self) -> List[WorkspaceSummaryDTO]:
        return self._repository.list_workspaces()

    def get_workspace(self, workspace_id: str) -> Optional[WorkspaceDTO]:
        return self._repository.get_workspace(workspace_id)

    def get_active_workspace(self) -> Optional[WorkspaceDTO]:
        return self._repository.get_active_workspace()

    def validate_workspace_data(
        self,
        devices_raw: List[Dict[str, Any]],
        twins_raw: List[Dict[str, Any]],
    ) -> tuple[List[DeviceDTO], List[DigitalTwinDTO]]:
        """
        Комплексная валидация содержимого рабочего пространства:
        - валидность структуры каждого Modbus TCP устройства;
        - уникальность device_id и уникальность slave_id на одном TCP-порту;
        - валидность структуры цифровых двойников;
        - уникальность twin_id;
        - ссылочная целостность связей (relations) между двойниками;
        - ссылочная целостность привязок каналов (channels) к устройствам пространства.
        """
        # 1. Валидация устройств
        parsed_devices: List[DeviceDTO] = []
        device_ids: Set[str] = set()
        endpoints_seen: Set[tuple[str, int, int]] = set()
        channels_by_device: Dict[str, Set[str]] = {}

        for idx, dev_dict in enumerate(devices_raw):
            if not isinstance(dev_dict, dict):
                raise ValueError(f"Устройство #{idx + 1}: ожидается JSON-объект")

            dto = ConfigManager._parse_device_config(dev_dict)
            if dto is None:
                raise ValueError(f"Устройство #{idx + 1}: не удалось распознать конфигурацию Modbus TCP")

            if dto.device_id in device_ids:
                raise ValueError(f"Дублирующийся идентификатор устройства: '{dto.device_id}'")
            device_ids.add(dto.device_id)

            endpoint_key = (dto.tcp.host, dto.tcp.port, dto.slave_id)
            if endpoint_key in endpoints_seen:
                raise ValueError(
                    f"Конфликт Modbus адреса: slave_id {dto.slave_id} на {dto.tcp.host}:{dto.tcp.port} "
                    f"уже используется другим устройством"
                )
            endpoints_seen.add(endpoint_key)

            channels_by_device[dto.device_id] = {ch.channel_id for ch in dto.channels}
            parsed_devices.append(dto)

        # 2. Валидация цифровых двойников
        parsed_twins: List[DigitalTwinDTO] = []
        twin_ids: Set[str] = set()

        for idx, twin_dict in enumerate(twins_raw):
            if not isinstance(twin_dict, dict):
                raise ValueError(f"Цифровой двойник #{idx + 1}: ожидается JSON-объект")
            try:
                twin_dto = DigitalTwinDTO(**twin_dict)
            except Exception as err:
                raise ValueError(f"Ошибка валидации схемы цифрового двойника #{idx + 1}: {err}")

            if twin_dto.twin_id in twin_ids:
                raise ValueError(f"Дублирующийся идентификатор цифрового двойника: '{twin_dto.twin_id}'")
            twin_ids.add(twin_dto.twin_id)
            parsed_twins.append(twin_dto)

        # 3. Проверка связей двойников
        for twin in parsed_twins:
            for rel in twin.relations:
                if rel.target_twin_id not in twin_ids:
                    raise ValueError(
                        f"Двойник '{twin.twin_id}': связь '{rel.relation_type}' ссылается "
                        f"на несуществующий в этом пространстве двойник '{rel.target_twin_id}'"
                    )

        # 4. Проверка привязок каналов телеметрии
        for twin in parsed_twins:
            for binding in twin.channels:
                if binding.device_id not in channels_by_device:
                    raise ValueError(
                        f"Двойник '{twin.twin_id}': привязка параметра '{binding.role}' ссылается "
                        f"на неизвестное устройство '{binding.device_id}'"
                    )
                dev_channels = channels_by_device[binding.device_id]
                if binding.channel_id not in dev_channels:
                    raise ValueError(
                        f"Двойник '{twin.twin_id}': привязка параметра '{binding.role}' ссылается "
                        f"на несуществующий канал '{binding.channel_id}' в устройстве '{binding.device_id}'"
                    )

        return parsed_devices, parsed_twins

    def save_workspace(
        self,
        payload: WorkspaceSavePayloadDTO,
        as_new: bool = False,
    ) -> WorkspaceDTO:
        """
        Валидирует и сохраняет рабочее пространство.
        При as_new=True всегда создается новая сущность с новым UUID.
        Если is_active=True, переключает текущий рантайм на данное пространство.
        """
        self.validate_workspace_data(payload.devices, payload.twins)

        with self._lock:
            target_id = None if as_new else payload.workspace_id
            if not target_id:
                target_id = WorkspaceDTO.generate_id()

            workspace_dto = WorkspaceDTO(
                workspace_id=target_id,
                name=payload.name,
                description=payload.description,
                is_active=bool(payload.is_active),
                devices=payload.devices,
                twins=payload.twins,
                dashboard=payload.dashboard,
            )

            saved = self._repository.save_workspace(workspace_dto, make_active=payload.is_active)

            if payload.is_active:
                self._apply_to_runtime(saved)

            return saved

    def activate_workspace(self, workspace_id: str) -> Optional[WorkspaceDTO]:
        """
        Активирует рабочее пространство в БД и синхронизирует его с активными ConfigManager,
        TwinConfigManager и ModbusPoller.
        """
        with self._lock:
            activated = self._repository.set_active(workspace_id)
            if not activated:
                return None

            self._apply_to_runtime(activated)
            return activated

    def delete_workspace(self, workspace_id: str) -> bool:
        """
        Удаляет рабочее пространство по его ID.
        """
        with self._lock:
            return self._repository.delete_workspace(workspace_id)

    def _apply_to_runtime(self, workspace: WorkspaceDTO) -> None:
        """
        Загружает устройства и цифровые двойники рабочего пространства в работающие менеджеры.
        """
        if self._config_manager is not None:
            try:
                self._config_manager.import_configs(
                    workspace.devices,
                    replace=True,
                    save_to_disk=False,
                )
                logger.info(
                    "Runtime ConfigManager обновлен из пространства '%s': %d устройств",
                    workspace.name,
                    len(self._config_manager.all_devices),
                )
            except Exception as err:
                logger.error("Ошибка при обновлении ConfigManager из рабочего пространства: %s", err)

        if self._twin_manager is not None:
            try:
                self._twin_manager.import_twins(
                    workspace.twins,
                    replace=True,
                    persist=False,
                )
                logger.info(
                    "Runtime TwinConfigManager обновлен из пространства '%s': %d двойников",
                    workspace.name,
                    len(self._twin_manager.twins),
                )
            except Exception as err:
                logger.error("Ошибка при обновлении TwinConfigManager из рабочего пространства: %s", err)

        if self._sync_poller_callback is not None:
            try:
                self._sync_poller_callback()
            except Exception as err:
                logger.error("Ошибка при вызове колбэка синхронизации поллера: %s", err)
