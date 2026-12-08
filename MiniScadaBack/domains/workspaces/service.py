"""
Сервисный слой управления рабочими пространствами (WorkspaceService).
Главный координатор бизнес-логики:
- управляет транзакционным жизненным циклом рабочих пространств;
- устраняет Dual Write Path: все устройства и двойники мутируются строго через активное пространство;
- координирует рантайм: автоматически обновляет ModbusPoller при любых изменениях устройств;
- проводит семантическую валидацию топологии цифровых двойников и уникальности адресов Modbus.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple, Union

from sqlalchemy.exc import IntegrityError

from MiniScadaBack.domains.devices.models import DeviceConfig
from MiniScadaBack.domains.twins.models import ChannelBinding, DigitalTwinConfig
from MiniScadaBack.domains.workspaces.models import (
    WorkspaceCreate,
    WorkspaceRead,
    WorkspaceSummaryRead,
    WorkspaceUpdate,
)
from MiniScadaBack.domains.workspaces.repository import WorkspaceRepository

logger = logging.getLogger("MiniScadaBack.WorkspaceService")


def extract_all_twin_bindings(twin: DigitalTwinConfig) -> List[Tuple[str, ChannelBinding]]:
    """
    Извлекает все привязки к Modbus-каналам из двойника DTDL:
    - корневая телеметрия (twin.telemetry)
    - свойства reported (twin.properties.reported)
    - телеметрия и свойства вложенных компонентов (twin.components)
    Возвращает список кортежей (path, binding), например ("telemetry.discharge_pressure", binding).
    """
    bindings: List[Tuple[str, ChannelBinding]] = []

    for tel in twin.telemetry:
        if tel.binding:
            bindings.append((f"telemetry.{tel.name}", tel.binding))

    for prop_name, prop in twin.properties.reported.items():
        if prop.binding:
            bindings.append((f"properties.reported.{prop_name}", prop.binding))

    for comp_name, comp in twin.components.items():
        for tel in comp.telemetry:
            if tel.binding:
                bindings.append((f"components.{comp_name}.telemetry.{tel.name}", tel.binding))
        for prop_name, prop in comp.properties.reported.items():
            if prop.binding:
                bindings.append((f"components.{comp_name}.properties.reported.{prop_name}", prop.binding))

    return bindings


class WorkspaceServiceError(Exception):
    """Базовое исключение сервисного слоя рабочих пространств."""
    pass


class NoActiveWorkspaceError(WorkspaceServiceError):
    """Ошибка: в системе отсутствует активное рабочее пространство."""
    pass


class WorkspaceNotFoundError(WorkspaceServiceError):
    """Ошибка: указанное рабочее пространство не найдено."""
    pass


class WorkspaceValidationError(WorkspaceServiceError):
    """Ошибка семантической валидации содержимого рабочего пространства."""
    pass


class WorkspaceService:
    """
    Application Service для рабочих пространств и дочерних проекций (устройства, двойники, дашборд).
    """

    def __init__(
        self,
        repository: WorkspaceRepository,
        poller: Optional[Any] = None,
        event_bus: Optional[Any] = None,
    ) -> None:
        self.repository = repository
        self.poller = poller
        self.event_bus = event_bus

    # -------------------------------------------------------------------------
    # Управление рабочими пространствами (Workspaces CRUD & Lifecycle)
    # -------------------------------------------------------------------------

    async def list_workspaces(self) -> List[WorkspaceSummaryRead]:
        """Возвращает список всех пространств с агрегированными счетчиками сущностей."""
        return await self.repository.list_workspaces()

    async def get_workspace(self, workspace_id: str) -> Optional[WorkspaceRead]:
        """Загружает рабочее пространство со всеми дочерними конфигурациями."""
        return await self.repository.get_workspace(workspace_id)

    async def get_active_workspace(self) -> Optional[WorkspaceRead]:
        """Возвращает текущее активное рабочее пространство или None."""
        return await self.repository.get_active_workspace()

    async def create_workspace(self, data: WorkspaceCreate) -> WorkspaceRead:
        """
        Создает новое рабочее пространство после предварительной семантической валидации.
        Если is_active=True, синхронизирует рантайм поллера.
        """
        self.validate_workspace_contents(data.devices, data.twins, data.dashboard)
        try:
            created = await self.repository.create_workspace(data)
        except IntegrityError as e:
            raise WorkspaceValidationError(f"Конфликт уникальности: имя '{data.name}' или идентификатор уже заняты") from e

        if created.is_active:
            await self._notify_runtime(created)

        logger.info("Создано рабочее пространство '%s' (%s, active=%s)", created.name, created.workspace_id, created.is_active)
        return created

    async def update_workspace(
        self,
        workspace_id: str,
        data: WorkspaceUpdate,
    ) -> WorkspaceRead:
        """
        Обновляет рабочее пространство и его конфигурации.
        Если обновленное пространство активно (или стало активным), оповещает поллер.
        """
        existing = await self.repository.get_workspace(workspace_id)
        if not existing:
            raise WorkspaceNotFoundError(f"Рабочее пространство '{workspace_id}' не найдено")

        # При обновлении наборов устройств/двойников проводим валидацию
        devices_to_check = data.devices if data.devices is not None else existing.devices
        twins_to_check = data.twins if data.twins is not None else existing.twins
        dashboard_to_check = data.dashboard if data.dashboard is not None else existing.dashboard
        self.validate_workspace_contents(devices_to_check, twins_to_check, dashboard_to_check)

        try:
            updated = await self.repository.update_workspace(workspace_id, data)
        except IntegrityError as e:
            raise WorkspaceValidationError(f"Конфликт уникальности при обновлении пространства: {e}") from e

        assert updated is not None

        if updated.is_active:
            await self._notify_runtime(updated)

        logger.info("Обновлено рабочее пространство '%s' (%s)", updated.name, updated.workspace_id)
        return updated

    async def activate_workspace(self, workspace_id: str) -> WorkspaceRead:
        """
        Атомарно активирует указанное пространство, деактивирует остальные
        и мгновенно обновляет устройства в рантайме поллера.
        """
        activated = await self.repository.set_active(workspace_id)
        if not activated:
            raise WorkspaceNotFoundError(f"Рабочее пространство '{workspace_id}' не найдено")

        await self._notify_runtime(activated)
        logger.info("Активировано рабочее пространство '%s' (%s)", activated.name, activated.workspace_id)
        return activated

    async def delete_workspace(self, workspace_id: str) -> bool:
        """
        Удаляет рабочее пространство. Если удаляется активное, очищает поллер.
        """
        active_ws = await self.repository.get_active_workspace()
        was_active = active_ws is not None and active_ws.workspace_id == workspace_id

        deleted = await self.repository.delete_workspace(workspace_id)
        if deleted and was_active:
            if self.poller and hasattr(self.poller, "update_devices"):
                self.poller.update_devices([])
            logger.info("Удалено активное рабочее пространство '%s', устройства поллера сброшены", workspace_id)

        return deleted

    # -------------------------------------------------------------------------
    # Проекция устройств активного пространства (Device Scoped Projection)
    # -------------------------------------------------------------------------

    async def get_active_devices(self, active_only: bool = False) -> List[DeviceConfig]:
        """
        Возвращает список устройств текущего активного рабочего пространства.
        """
        active_ws = await self.get_active_workspace()
        if not active_ws:
            return []

        devices: List[DeviceConfig] = []
        for dev_raw in active_ws.devices:
            dev_model = DeviceConfig.model_validate(dev_raw)
            if not active_only or dev_model.enabled:
                devices.append(dev_model)

        return devices

    async def save_device_in_active_workspace(self, device: DeviceConfig) -> DeviceConfig:
        """
        Сохраняет или обновляет конфигурацию устройства в контексте активного пространства.
        Исключает Dual Write Path: обновляет scada_configs и оповещает поллер.
        """
        active_ws = await self._ensure_active_workspace()

        # Сохраняем устройство через под-репозиторий
        saved_device = await self.repository.devices.save(
            workspace_id=active_ws.workspace_id,
            config_id=device.device_id,
            item=device,
        )

        # Синхронизируем рантайм
        updated_active = await self.get_active_workspace()
        if updated_active:
            await self._notify_runtime(updated_active)

        return saved_device

    async def import_devices_to_active_workspace(
        self,
        devices: Sequence[DeviceConfig],
        replace: bool = False,
    ) -> int:
        """
        Пакетный импорт конфигураций устройств в активное рабочее пространство.
        """
        active_ws = await self._ensure_active_workspace()

        existing_devices = [] if replace else [d for d in active_ws.devices if d.get("device_id") not in {dev.device_id for dev in devices}]
        merged_devices = existing_devices + [dev.model_dump(mode="json") for dev in devices]

        # Валидируем результирующий список
        self.validate_workspace_contents(merged_devices, active_ws.twins)

        await self.repository.devices.save_batch(
            workspace_id=active_ws.workspace_id,
            items=devices,
            id_field="device_id",
            replace=replace,
        )

        updated_active = await self.get_active_workspace()
        if updated_active:
            await self._notify_runtime(updated_active)

        return len(devices)

    async def set_device_enabled_in_active_workspace(
        self,
        device_id: str,
        enabled: bool,
    ) -> Optional[DeviceConfig]:
        """
        Включает или выключает опрос одного устройства в активном пространстве.
        """
        active_ws = await self._ensure_active_workspace()
        dev_dict = await self.repository.devices.get(active_ws.workspace_id, device_id)
        if not dev_dict:
            return None

        dev_model = DeviceConfig.model_validate(dev_dict)
        dev_model.enabled = enabled

        saved = await self.repository.devices.save(
            workspace_id=active_ws.workspace_id,
            config_id=device_id,
            item=dev_model,
        )

        updated_active = await self.get_active_workspace()
        if updated_active:
            await self._notify_runtime(updated_active)

        return saved

    async def set_devices_batch_enabled_in_active_workspace(
        self,
        device_ids: List[str],
        enabled: bool,
    ) -> List[str]:
        """
        Массовое изменение флага активности опроса для переданного списка устройств.
        """
        active_ws = await self._ensure_active_workspace()
        target_ids = set(device_ids)
        updated_ids: List[str] = []

        for dev_raw in active_ws.devices:
            dev_id = dev_raw.get("device_id")
            if dev_id in target_ids:
                dev_model = DeviceConfig.model_validate(dev_raw)
                dev_model.enabled = enabled
                await self.repository.devices.save(active_ws.workspace_id, dev_id, dev_model)
                updated_ids.append(dev_id)

        if updated_ids:
            updated_active = await self.get_active_workspace()
            if updated_active:
                await self._notify_runtime(updated_active)

        return updated_ids

    # -------------------------------------------------------------------------
    # Проекция цифровых двойников активного пространства (Twin Scoped Projection)
    # -------------------------------------------------------------------------

    async def get_active_twins(self) -> List[DigitalTwinConfig]:
        """
        Возвращает реестр цифровых двойников текущего активного рабочего пространства.
        """
        active_ws = await self.get_active_workspace()
        if not active_ws:
            return []

        return [DigitalTwinConfig.model_validate(t) for t in active_ws.twins]

    async def save_twin_in_active_workspace(
        self,
        twin: DigitalTwinConfig,
    ) -> DigitalTwinConfig:
        """
        Создает или обновляет цифровой двойник в активном рабочем пространстве
        с проверкой целостности привязанных каналов.
        """
        active_ws = await self._ensure_active_workspace()

        # Проверяем привязки к устройствам активного пространства
        active_device_channels = {
            dev_raw["device_id"]: {ch["channel_id"] for ch in dev_raw.get("channels", [])}
            for dev_raw in active_ws.devices
            if isinstance(dev_raw, dict) and "device_id" in dev_raw
        }

        bindings = extract_all_twin_bindings(twin)
        for path, binding in bindings:
            if binding.device_id not in active_device_channels:
                raise WorkspaceValidationError(
                    f"Двойник '{twin.twin_id}': привязка '{path}' ссылается "
                    f"на неизвестное в активном пространстве устройство '{binding.device_id}'"
                )
            if binding.channel_id not in active_device_channels[binding.device_id]:
                raise WorkspaceValidationError(
                    f"Двойник '{twin.twin_id}': привязка '{path}' ссылается "
                    f"на несуществующий канал '{binding.channel_id}' в устройстве '{binding.device_id}'"
                )

        saved = await self.repository.twins.save(
            workspace_id=active_ws.workspace_id,
            config_id=twin.twin_id,
            item=twin,
        )
        return saved

    async def import_twins_to_active_workspace(
        self,
        twins: Sequence[DigitalTwinConfig],
        replace: bool = False,
    ) -> int:
        """
        Пакетный импорт спецификаций цифровых двойников в активное рабочее пространство.
        """
        active_ws = await self._ensure_active_workspace()

        existing_twins = [] if replace else [t for t in active_ws.twins if t.get("twin_id") not in {twin.twin_id for twin in twins}]
        merged_twins = existing_twins + [t.model_dump(mode="json") for t in twins]

        self.validate_workspace_contents(active_ws.devices, merged_twins)

        await self.repository.twins.save_batch(
            workspace_id=active_ws.workspace_id,
            items=twins,
            id_field="twin_id",
            replace=replace,
        )
        return len(twins)

    async def delete_twin_from_active_workspace(self, twin_id: str) -> bool:
        """
        Удаляет спецификацию цифрового двойника из активного пространства.
        """
        active_ws = await self._ensure_active_workspace()
        return await self.repository.twins.delete(active_ws.workspace_id, twin_id)

    # -------------------------------------------------------------------------
    # Валидация целостности данных (Semantic & Referential Integrity)
    # -------------------------------------------------------------------------

    def validate_workspace_contents(
        self,
        devices_raw: Sequence[Any],
        twins_raw: Sequence[Any],
        dashboard_raw: Optional[Any] = None,
    ) -> Tuple[List[DeviceConfig], List[DigitalTwinConfig]]:
        """
        Комплексная семантическая валидация:
        - уникальность device_id;
        - уникальность пары (host, port, slave_id) для исключения конфликтов Modbus TCP адресации;
        - уникальность twin_id;
        - ссылочная целостность связей (relations) между двойниками;
        - ссылочная целостность привязок параметров (bindings) к реальным каналам устройств;
        - проверка привязок виджетов дашборда мониторинга к каналам устройств.
        """
        parsed_devices: List[DeviceConfig] = []
        device_ids: Set[str] = set()
        endpoints_seen: Set[Tuple[str, int, int]] = set()
        channels_by_device: Dict[str, Set[str]] = {}

        for idx, dev_item in enumerate(devices_raw):
            try:
                dev = DeviceConfig.model_validate(dev_item)
            except Exception as e:
                raise WorkspaceValidationError(f"Устройство #{idx + 1}: невалидная схема конфигурации: {e}") from e

            if dev.device_id in device_ids:
                raise WorkspaceValidationError(f"Дублирующийся идентификатор устройства: '{dev.device_id}'")
            device_ids.add(dev.device_id)

            endpoint_key = (dev.tcp.host, dev.tcp.port, dev.slave_id)
            if endpoint_key in endpoints_seen:
                raise WorkspaceValidationError(
                    f"Конфликт Modbus адреса: slave_id {dev.slave_id} на {dev.tcp.host}:{dev.tcp.port} "
                    f"уже используется другим устройством"
                )
            endpoints_seen.add(endpoint_key)

            channels_by_device[dev.device_id] = {ch.channel_id for ch in dev.channels}
            parsed_devices.append(dev)

        parsed_twins: List[DigitalTwinConfig] = []
        twin_ids: Set[str] = set()

        for idx, twin_item in enumerate(twins_raw):
            try:
                twin = DigitalTwinConfig.model_validate(twin_item)
            except Exception as e:
                raise WorkspaceValidationError(f"Цифровой двойник #{idx + 1}: невалидная схема конфигурации: {e}") from e

            if twin.twin_id in twin_ids:
                raise WorkspaceValidationError(f"Дублирующийся идентификатор цифрового двойника: '{twin.twin_id}'")
            twin_ids.add(twin.twin_id)
            parsed_twins.append(twin)

        # Проверка связей графа двойников
        for twin in parsed_twins:
            for rel in twin.relationships:
                if rel.target_twin_id not in twin_ids:
                    raise WorkspaceValidationError(
                        f"Двойник '{twin.twin_id}': связь '{rel.name}' ссылается "
                        f"на несуществующий в этом пространстве двойник '{rel.target_twin_id}'"
                    )

        # Проверка привязок каналов телеметрии и свойств
        for twin in parsed_twins:
            bindings = extract_all_twin_bindings(twin)
            for path, binding in bindings:
                if binding.device_id not in channels_by_device:
                    raise WorkspaceValidationError(
                        f"Двойник '{twin.twin_id}': привязка '{path}' ссылается "
                        f"на неизвестное устройство '{binding.device_id}'"
                    )
                dev_channels = channels_by_device[binding.device_id]
                if binding.channel_id not in dev_channels:
                    raise WorkspaceValidationError(
                        f"Двойник '{twin.twin_id}': привязка '{path}' ссылается "
                        f"на несуществующий канал '{binding.channel_id}' в устройстве '{binding.device_id}'"
                    )

        # Проверка виджетов дашборда мониторинга (при наличии)
        if dashboard_raw is not None and isinstance(dashboard_raw, dict):
            charts = dashboard_raw.get("charts")
            if isinstance(charts, list):
                for idx, chart in enumerate(charts):
                    if not isinstance(chart, dict):
                        continue
                    dev_id = chart.get("device_id")
                    ch_id = chart.get("channel_id")
                    if dev_id and dev_id in channels_by_device and ch_id:
                        if ch_id not in channels_by_device[dev_id]:
                            logger.warning(
                                "Виджет дашборда #%d ссылается на отсутствующий канал '%s' в устройстве '%s'",
                                idx + 1,
                                ch_id,
                                dev_id,
                            )

        return parsed_devices, parsed_twins

    # -------------------------------------------------------------------------
    # Синхронизация с рантаймом
    # -------------------------------------------------------------------------

    async def _ensure_active_workspace(self) -> WorkspaceRead:
        """Возвращает активное рабочее пространство или вызывает NoActiveWorkspaceError."""
        active_ws = await self.get_active_workspace()
        if not active_ws:
            raise NoActiveWorkspaceError("В системе отсутствует активное рабочее пространство")
        return active_ws

    async def _notify_runtime(self, workspace: WorkspaceRead) -> None:
        """
        Оповещает рантайм-компоненты (ModbusPoller, EventBus) об изменении
        активного набора опрашиваемых устройств.
        """
        active_devices = [
            DeviceConfig.model_validate(dev_dict)
            for dev_dict in workspace.devices
            if isinstance(dev_dict, dict) and dev_dict.get("enabled", True)
        ]

        if self.poller and hasattr(self.poller, "update_devices"):
            self.poller.update_devices(active_devices)
            logger.info("Рантайм ModbusPoller обновлен из пространства '%s': %d активных устройств", workspace.name, len(active_devices))

        if self.event_bus and hasattr(self.event_bus, "publish"):
            # Публикуем событие смены пространства в шину
            try:
                self.event_bus.publish("workspace_activated", data={"workspace_id": workspace.workspace_id, "name": workspace.name})
            except Exception as e:
                logger.debug("Не удалось отправить событие в шину: %s", e)
