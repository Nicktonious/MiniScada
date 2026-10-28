"""
Модуль загрузки, валидации и фильтрации конфигурации устройств Modbus TCP.
Использует паттерн Repository (BaseConfigRepository) для чтения и сохранения в JSON-файл или БД.
"""

from __future__ import annotations

import json
import logging
import pathlib
from typing import Any, Dict, Iterable, List, Optional, Set, Union

from pydantic import ValidationError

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
    DatabaseConfigRepository,
    JsonFileConfigRepository,
)

logger = logging.getLogger("MiniScadaBack.ConfigManager")


class ConfigManager:
    """
    Компонент управления конфигурацией (Config Manager).
    
    Загружает конфигурации через репозиторий (JSON-файлы или БД), валидирует их
    через Pydantic, поддерживает динамический импорт, переключение активности
    и редактирование параметров устройств и каналов с сохранением в репозиторий.
    """

    def __init__(
        self,
        config_path: Optional[Union[str, pathlib.Path]] = None,
        repository: Optional[BaseConfigRepository] = None,
    ) -> None:
        """
        :param config_path: Путь к отдельному JSON-файлу или к каталогу с конфигурациями.
        :param repository: Опциональный экземпляр репозитория (например, DatabaseConfigRepository).
        """
        self.config_path = pathlib.Path(config_path).resolve() if config_path is not None else None
        if repository is not None:
            self.repository: BaseConfigRepository = repository
        elif self.config_path is not None:
            self.repository = JsonFileConfigRepository(self.config_path)
        else:
            self.repository = DatabaseConfigRepository(":memory:")

        self._devices: List[DeviceDTO] = []
        self._disabled_ids: Set[str] = set()
        self.reload()

    @property
    def all_devices(self) -> List[DeviceDTO]:
        """Возвращает полный список всех загруженных DTO устройств (включая отключенные)."""
        return list(self._devices)

    @property
    def devices(self) -> List[DeviceDTO]:
        """Возвращает список активных (enabled=True) DTO устройств Modbus TCP для опроса."""
        return [dev for dev in self._devices if dev.enabled]

    def reload(self) -> List[DeviceDTO]:
        """Перечитывает и валидирует конфигурацию из репозитория с сохранением состояния отключенных устройств."""
        raw_configs = self.repository.load_raw_configs()
        loaded: List[DeviceDTO] = []
        for raw_cfg in raw_configs:
            device_dto = self._parse_device_config(raw_cfg)
            if device_dto is not None:
                if device_dto.device_id in self._disabled_ids:
                    device_dto = device_dto.model_copy(update={"enabled": False})
                loaded.append(device_dto)

        self._devices = loaded
        logger.info(
            "Загружено %d Modbus TCP устройств через %s",
            len(self._devices),
            type(self.repository).__name__,
        )
        return self.devices

    def set_device_enabled(
        self,
        device_id: str,
        enabled: bool,
        persist: bool = False,
    ) -> Optional[DeviceDTO]:
        """Включает или выключает конфигурацию конкретного устройства по его ID."""
        updated = self.set_devices_enabled([device_id], enabled, persist=persist)
        return updated[0] if updated else None

    def set_devices_enabled(
        self,
        device_ids: Iterable[str],
        enabled: bool,
        persist: bool = False,
    ) -> List[DeviceDTO]:
        """Пакетное включение или выключение выбранных конфигураций устройств."""
        target_ids = set(device_ids)
        updated_list: List[DeviceDTO] = []

        for idx, dev in enumerate(self._devices):
            if dev.device_id in target_ids:
                updated_dev = dev.model_copy(update={"enabled": bool(enabled)})
                self._devices[idx] = updated_dev
                updated_list.append(updated_dev)
                if enabled:
                    self._disabled_ids.discard(dev.device_id)
                else:
                    self._disabled_ids.add(dev.device_id)
                if persist:
                    self.repository.save_device(updated_dev)

        logger.info(
            "Статус активности изменен на enabled=%s для %d устройств: %s",
            enabled,
            len(updated_list),
            sorted(target_ids),
        )
        return updated_list

    def update_device(
        self,
        device_id: str,
        update_payload: Dict[str, Any],
        persist: bool = True,
    ) -> Optional[DeviceDTO]:
        """
        Обновляет конфигурацию устройства и его каналов (alias, адреса, единицы измерения, скрытие канала)
        и сохраняет изменения через репозиторий (в JSON-файл или БД).
        """
        target_idx: Optional[int] = None
        existing_dev: Optional[DeviceDTO] = None

        for idx, dev in enumerate(self._devices):
            if dev.device_id == device_id:
                target_idx = idx
                existing_dev = dev
                break

        if existing_dev is None or target_idx is None:
            return None

        new_name = str(update_payload.get("name", existing_dev.name)).strip() or existing_dev.name
        new_slave_id = int(update_payload.get("slave_id", existing_dev.slave_id))
        new_enabled = (
            bool(update_payload["enabled"])
            if isinstance(update_payload.get("enabled"), bool)
            else existing_dev.enabled
        )

        # Обновление каналов (если переданы)
        updated_channels: List[ChannelDTO] = list(existing_dev.channels)
        incoming_channels = update_payload.get("channels")

        if isinstance(incoming_channels, list):
            incoming_by_id: Dict[str, Dict[str, Any]] = {}
            for ch_item in incoming_channels:
                if isinstance(ch_item, dict) and isinstance(ch_item.get("channel_id"), str):
                    incoming_by_id[ch_item["channel_id"]] = ch_item

            next_channels: List[ChannelDTO] = []
            for ch_dto in existing_dev.channels:
                patch = incoming_by_id.get(ch_dto.channel_id)
                if not patch:
                    next_channels.append(ch_dto)
                    continue

                modbus_patch = patch.get("modbus") if isinstance(patch.get("modbus"), dict) else {}
                raw_addr = patch.get("address", modbus_patch.get("address", ch_dto.address))
                new_address = int(raw_addr)

                raw_alias = patch.get("alias", ch_dto.alias)
                new_alias = str(raw_alias).strip() if raw_alias is not None and str(raw_alias).strip() else None

                pr_patch = patch.get("physical_range") if isinstance(patch.get("physical_range"), dict) else {}
                raw_unit = patch.get("unit", pr_patch.get("unit", ch_dto.unit))
                new_unit = str(raw_unit).strip() if raw_unit is not None else ch_dto.unit

                new_hidden = (
                    bool(patch["hidden"])
                    if "hidden" in patch and isinstance(patch["hidden"], bool)
                    else ch_dto.hidden
                )

                new_physical_range = ch_dto.physical_range
                if new_physical_range is not None and new_unit is not None:
                    new_physical_range = new_physical_range.model_copy(update={"unit": new_unit})

                updated_ch = ChannelDTO(
                    channel_id=ch_dto.channel_id,
                    name=str(patch.get("name", ch_dto.name)).strip() or ch_dto.name,
                    alias=new_alias,
                    type=ch_dto.type,
                    table=str(patch.get("table", modbus_patch.get("table", ch_dto.table))),
                    address=new_address,
                    unit=new_unit,
                    hidden=new_hidden,
                    physical_range=new_physical_range,
                    coefficients=ch_dto.coefficients,
                )
                next_channels.append(updated_ch)

            updated_channels = next_channels

        updated_dev = DeviceDTO(
            device_id=existing_dev.device_id,
            name=new_name,
            slave_id=new_slave_id,
            enabled=new_enabled,
            tcp=existing_dev.tcp,
            channels=updated_channels,
        )

        self._devices[target_idx] = updated_dev
        if updated_dev.enabled:
            self._disabled_ids.discard(updated_dev.device_id)
        else:
            self._disabled_ids.add(updated_dev.device_id)

        if persist:
            self.repository.save_device(updated_dev)

        return updated_dev

    def import_configs(
        self,
        raw_payload: Any,
        replace: bool = False,
        save_to_disk: bool = False,
    ) -> List[DeviceDTO]:
        """
        Импортирует (открывает) одну или несколько конфигураций устройств из JSON-структуры.
        Поддерживает как объединение со списком (upsert по device_id), так и полную замену (replace=True).
        """
        raw_items = self._extract_raw_device_dicts(raw_payload)
        if not raw_items:
            raise ValueError("Переданный JSON не содержит ни одного объекта конфигурации устройства")

        imported_dtos: List[DeviceDTO] = []
        for raw_cfg in raw_items:
            dto = self._parse_device_config(raw_cfg)
            if dto is not None:
                imported_dtos.append(dto)

        if not imported_dtos:
            raise ValueError(
                "Ни одно из переданных устройств не является валидной конфигурацией Modbus TCP"
            )

        if replace:
            self._devices = list(imported_dtos)
            self._disabled_ids = {d.device_id for d in self._devices if not d.enabled}
        else:
            existing_by_id = {d.device_id: idx for idx, d in enumerate(self._devices)}
            for dto in imported_dtos:
                if dto.device_id in existing_by_id:
                    self._devices[existing_by_id[dto.device_id]] = dto
                else:
                    existing_by_id[dto.device_id] = len(self._devices)
                    self._devices.append(dto)

                if dto.enabled:
                    self._disabled_ids.discard(dto.device_id)
                else:
                    self._disabled_ids.add(dto.device_id)

        if save_to_disk:
            self.repository.save_all_devices(imported_dtos, raw_items=raw_items, replace=replace)

        logger.info(
            "Импортировано %d конфигураций устройств (replace=%s). Всего устройств: %d (активных: %d)",
            len(imported_dtos),
            replace,
            len(self._devices),
            len(self.devices),
        )
        return imported_dtos

    @classmethod
    def load_tcp_devices(cls, target_path: Union[str, pathlib.Path]) -> List[DeviceDTO]:
        """
        Парсит файл или каталог с конфигурациями и возвращает только устройства Modbus TCP.
        """
        repo = JsonFileConfigRepository(target_path)
        raw_configs = repo.load_raw_configs()

        devices: List[DeviceDTO] = []
        for raw_cfg in raw_configs:
            device_dto = cls._parse_device_config(raw_cfg)
            if device_dto:
                devices.append(device_dto)

        logger.info("Загружено %d Modbus TCP устройств из %s", len(devices), pathlib.Path(target_path).resolve())
        return devices

    @classmethod
    def _extract_raw_device_dicts(cls, data: Any) -> List[Dict[str, Any]]:
        """Нормализует входные JSON-данные (объект, список или словарь с ключом devices) в список словарей."""
        if isinstance(data, list):
            return [item for item in data if isinstance(item, dict)]
        elif isinstance(data, dict):
            if "devices" in data and isinstance(data["devices"], list):
                return [item for item in data["devices"] if isinstance(item, dict)]
            return [data]
        return []

    @classmethod
    def _read_json_file(cls, file_path: pathlib.Path) -> List[Dict[str, Any]]:
        """Считывает JSON из файла (поддерживает как единичный объект, так и список)."""
        return JsonFileConfigRepository._read_json_file(file_path)

    @classmethod
    def _parse_device_config(cls, raw: Dict[str, Any]) -> DeviceDTO | None:
        """
        Парсит словарь конфигурации устройства, отфильтровывая не-TCP устройства
        и валидируя структуру через DTO. Поддерживает как формат Common/config.schema.json,
        так и плоский формат DeviceDTO.
        """
        if "device_id" not in raw:
            return None

        tcp_info: Optional[Dict[str, Any]] = None
        if "connection" in raw and isinstance(raw["connection"], dict):
            conn = raw["connection"]
            conn_type = str(conn.get("type", "")).lower()

            # ФИЛЬТРАЦИЯ: На данном этапе используем только Modbus TCP
            if conn_type != "tcp":
                logger.debug(
                    "Устройство '%s' пропущено: тип подключения '%s' (не TCP)",
                    raw.get("device_id"),
                    conn_type,
                )
                return None

            tcp_candidate = conn.get("tcp")
            if isinstance(tcp_candidate, dict):
                tcp_info = tcp_candidate
            elif "host" in conn:
                tcp_info = conn
        elif "tcp" in raw and isinstance(raw["tcp"], dict):
            tcp_info = raw["tcp"]

        if not tcp_info or "host" not in tcp_info:
            logger.warning(
                "Устройство '%s' не содержит валидного блока параметров подключения TCP",
                raw.get("device_id"),
            )
            return None

        polling_info = raw.get("polling") if isinstance(raw.get("polling"), dict) else {}
        if "enabled" in raw and isinstance(raw["enabled"], bool):
            is_enabled = raw["enabled"]
        elif "enabled" in polling_info and isinstance(polling_info["enabled"], bool):
            is_enabled = polling_info["enabled"]
        else:
            is_enabled = True

        try:
            tcp_dto = TcpEndpointDTO(
                host=tcp_info["host"],
                port=int(tcp_info.get("port", 502)),
                timeout_ms=int(tcp_info.get("timeout_ms", 2000)),
            )

            channels_dto: List[ChannelDTO] = []
            for ch in raw.get("channels", []):
                if not isinstance(ch, dict):
                    continue
                modbus_info = ch.get("modbus", {}) if isinstance(ch.get("modbus"), dict) else {}
                ch_type = ch.get("type")
                if ch_type not in ("DI", "DO", "AI"):
                    continue

                # Обработка physical_range для AI
                range_dto = None
                if "physical_range" in ch and isinstance(ch["physical_range"], dict):
                    pr = ch["physical_range"]
                    range_dto = PhysicalRangeDTO(
                        min_val=float(pr["min_val"]),
                        max_val=float(pr["max_val"]),
                        unit=str(pr.get("unit", "")),
                        raw_min=int(pr.get("raw_min", 0)),
                        raw_max=int(pr.get("raw_max", 65535)),
                    )

                # Обработка коэффициентов k и b для AI
                coeffs_dto = None
                if "coefficients" in ch and isinstance(ch["coefficients"], dict):
                    c_dict = ch["coefficients"]
                    if "k" in c_dict and "b" in c_dict:
                        k_info = c_dict["k"]
                        b_info = c_dict["b"]
                        coeffs_dto = AICoefficientsDTO(
                            k=AICoefficientDTO(
                                table=k_info.get("table", "holding_registers"),
                                address=int(k_info["address"]),
                                data_type=k_info.get("data_type", "float32"),
                                default_value=float(k_info.get("default_value", 0.0)),
                            ),
                            b=AICoefficientDTO(
                                table=b_info.get("table", "holding_registers"),
                                address=int(b_info["address"]),
                                data_type=b_info.get("data_type", "float32"),
                                default_value=float(b_info.get("default_value", 0.0)),
                            ),
                        )

                table_str = str(modbus_info.get("table") or ch.get("table") or "")
                if ch_type == "DI" and not table_str:
                    table_str = "discrete_inputs"
                elif ch_type == "DO" and not table_str:
                    table_str = "coils"
                elif ch_type == "AI" and not table_str:
                    table_str = "input_registers"

                raw_addr = modbus_info.get("address", ch.get("address", 0))
                raw_alias = ch.get("alias")
                alias_str = str(raw_alias).strip() if raw_alias is not None and str(raw_alias).strip() else None

                raw_unit = ch.get("unit")
                if raw_unit is not None:
                    unit_str: Optional[str] = str(raw_unit)
                elif range_dto is not None:
                    unit_str = range_dto.unit
                else:
                    unit_str = None

                if range_dto is not None and unit_str is not None and range_dto.unit != unit_str:
                    range_dto = range_dto.model_copy(update={"unit": unit_str})

                hidden_flag = bool(ch.get("hidden", False))

                ch_dto = ChannelDTO(
                    channel_id=ch["channel_id"],
                    name=ch.get("name", ch["channel_id"]),
                    alias=alias_str,
                    type=ch_type,
                    table=table_str,
                    address=int(raw_addr),
                    unit=unit_str,
                    hidden=hidden_flag,
                    physical_range=range_dto,
                    coefficients=coeffs_dto,
                )
                channels_dto.append(ch_dto)

            return DeviceDTO(
                device_id=raw["device_id"],
                name=raw.get("name", raw["device_id"]),
                slave_id=int(raw.get("slave_id", 1)),
                enabled=is_enabled,
                tcp=tcp_dto,
                channels=channels_dto,
            )

        except (ValidationError, KeyError, TypeError, ValueError) as err:
            logger.error("Ошибка валидации конфигурации устройства '%s': %s", raw.get("device_id"), err)
            raise
