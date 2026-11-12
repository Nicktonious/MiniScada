"""
Модуль загрузки, валидации и фильтрации конфигурации устройств Modbus TCP.
Использует паттерн Repository (BaseConfigRepository) для чтения и сохранения в JSON-файл или БД.
"""

from __future__ import annotations

import logging
import pathlib
from typing import Any, Dict, Iterable, List, Optional, Set, Union

from pydantic import ValidationError

from MiniScadaBack.config import AppConfig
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
)

logger = logging.getLogger("MiniScadaBack.ConfigManager")


class ConfigManager:
    """
    Компонент управления конфигурацией (Config Manager).
    
    Загружает конфигурации через репозиторий (JSON-файлы или БД), валидирует их
    через Pydantic, поддерживает динамический импорт, переключение активности
    и полное редактирование параметров устройств и каналов (добавление, удаление,
    смена типа канала, адреса, alias, единицы измерения, скрытие) с сохранением в репозиторий.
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
            cfg = AppConfig()
            self.config_path = cfg.CONFIG_PATH
            self.repository = JsonFileConfigRepository(self.config_path)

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
        Полностью обновляет конфигурацию устройства и список его каналов
        (поддерживает добавление новых каналов, удаление существующих, смену типа DI/DO/AI,
        изменение alias, адресов регистров, единиц измерения, диапазонов, коэффициентов и скрытия)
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

        # Обновление параметров TCP (если переданы)
        new_tcp = existing_dev.tcp
        tcp_patch = None
        if isinstance(update_payload.get("tcp"), dict):
            tcp_patch = update_payload["tcp"]
        elif (
            isinstance(update_payload.get("connection"), dict)
            and isinstance(update_payload["connection"].get("tcp"), dict)
        ):
            tcp_patch = update_payload["connection"]["tcp"]

        if tcp_patch is not None:
            new_tcp = TcpEndpointDTO(
                host=str(tcp_patch.get("host", existing_dev.tcp.host)).strip() or existing_dev.tcp.host,
                port=int(tcp_patch.get("port", existing_dev.tcp.port)),
                timeout_ms=int(tcp_patch.get("timeout_ms", existing_dev.tcp.timeout_ms)),
            )

        # Полное обновление списка каналов (с поддержкой добавления, удаления и смены типа)
        updated_channels: List[ChannelDTO] = list(existing_dev.channels)
        incoming_channels = update_payload.get("channels")

        if isinstance(incoming_channels, list):
            existing_by_id: Dict[str, ChannelDTO] = {
                ch.channel_id: ch for ch in existing_dev.channels
            }
            seen_ids: Set[str] = set()
            next_channels: List[ChannelDTO] = []

            for ch_item in incoming_channels:
                if not isinstance(ch_item, dict):
                    continue
                raw_ch_id = ch_item.get("channel_id")
                if not isinstance(raw_ch_id, str) or not raw_ch_id.strip():
                    raise ValueError("Каждый канал должен иметь непустой строковый 'channel_id'")

                ch_id = raw_ch_id.strip()
                if ch_id in seen_ids:
                    raise ValueError(f"Дублирующийся идентификатор канала: '{ch_id}'")
                seen_ids.add(ch_id)

                prev_ch = existing_by_id.get(ch_id)
                parsed_ch = self._build_or_merge_channel_dto(ch_item, prev_ch)
                next_channels.append(parsed_ch)

            updated_channels = next_channels

        updated_dev = DeviceDTO(
            device_id=existing_dev.device_id,
            name=new_name,
            slave_id=new_slave_id,
            enabled=new_enabled,
            tcp=new_tcp,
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

    @classmethod
    def _build_or_merge_channel_dto(
        cls,
        patch: Dict[str, Any],
        prev_ch: Optional[ChannelDTO] = None,
    ) -> ChannelDTO:
        """
        Создает новый или обновляет существующий ChannelDTO из входного словаря,
        корректно обрабатывая смену типа канала (DI / DO / AI).
        """
        ch_id = str(patch["channel_id"]).strip()
        raw_type = patch.get("type", prev_ch.type if prev_ch else "DI")
        if raw_type not in ("DI", "DO", "AI"):
            raise ValueError(f"Недопустимый тип канала '{raw_type}' для '{ch_id}' (ожидается DI, DO или AI)")
        ch_type = str(raw_type)

        type_changed = prev_ch is not None and prev_ch.type != ch_type

        modbus_patch = patch.get("modbus") if isinstance(patch.get("modbus"), dict) else {}

        # Определение таблицы регистров
        raw_table = patch.get("table") or modbus_patch.get("table")
        if not raw_table and prev_ch is not None and not type_changed:
            raw_table = prev_ch.table

        table_str = str(raw_table or "").strip()
        if ch_type == "DI" and table_str not in ("discrete_inputs", "coils"):
            table_str = "discrete_inputs"
        elif ch_type == "DO" and table_str not in ("coils", "discrete_inputs"):
            table_str = "coils"
        elif ch_type == "AI" and table_str not in ("input_registers", "holding_registers"):
            table_str = "input_registers"

        raw_addr = patch.get(
            "address",
            modbus_patch.get("address", prev_ch.address if prev_ch else 0),
        )
        new_address = int(raw_addr)

        default_name = prev_ch.name if prev_ch else ch_id
        new_name = str(patch.get("name", default_name)).strip() or ch_id

        raw_alias = patch.get("alias", prev_ch.alias if prev_ch else None)
        new_alias = str(raw_alias).strip() if raw_alias is not None and str(raw_alias).strip() else None

        new_hidden = (
            bool(patch["hidden"])
            if "hidden" in patch and isinstance(patch["hidden"], bool)
            else (prev_ch.hidden if prev_ch else False)
        )

        pr_patch = patch.get("physical_range") if isinstance(patch.get("physical_range"), dict) else None
        raw_unit = patch.get(
            "unit",
            pr_patch.get("unit") if pr_patch else (prev_ch.unit if prev_ch else None),
        )
        new_unit = str(raw_unit).strip() if raw_unit is not None else None

        # Для дискретных каналов DI/DO очищаем physical_range и coefficients
        if ch_type in ("DI", "DO"):
            return ChannelDTO(
                channel_id=ch_id,
                name=new_name,
                alias=new_alias,
                type=ch_type,  # type: ignore[arg-type]
                table=table_str,
                address=new_address,
                unit=new_unit or None,
                hidden=new_hidden,
                physical_range=None,
                coefficients=None,
            )

        # Для аналогового канала (AI) формируем physical_range и coefficients
        prev_pr = prev_ch.physical_range if prev_ch else None
        if pr_patch is not None:
            min_val = float(pr_patch.get("min_val", prev_pr.min_val if prev_pr else 0.0))
            max_val = float(pr_patch.get("max_val", prev_pr.max_val if prev_pr else 100.0))
            unit_val = new_unit if new_unit is not None else str(pr_patch.get("unit", prev_pr.unit if prev_pr else ""))
            raw_min = int(pr_patch.get("raw_min", prev_pr.raw_min if prev_pr else 0))
            raw_max = int(pr_patch.get("raw_max", prev_pr.raw_max if prev_pr else 65535))
            new_pr = PhysicalRangeDTO(
                min_val=min_val,
                max_val=max_val,
                unit=unit_val,
                raw_min=raw_min,
                raw_max=raw_max,
            )
        elif prev_pr is not None:
            new_pr = (
                prev_pr.model_copy(update={"unit": new_unit})
                if new_unit is not None
                else prev_pr
            )
        else:
            new_pr = PhysicalRangeDTO(
                min_val=0.0,
                max_val=100.0,
                unit=new_unit or "",
                raw_min=0,
                raw_max=65535,
            )

        coeffs_patch = patch.get("coefficients") if isinstance(patch.get("coefficients"), dict) else None
        prev_coeffs = prev_ch.coefficients if prev_ch else None
        if coeffs_patch is not None and "k" in coeffs_patch and "b" in coeffs_patch:
            k_info = coeffs_patch["k"] if isinstance(coeffs_patch["k"], dict) else {}
            b_info = coeffs_patch["b"] if isinstance(coeffs_patch["b"], dict) else {}
            prev_k = prev_coeffs.k if prev_coeffs else None
            prev_b = prev_coeffs.b if prev_coeffs else None
            new_coeffs = AICoefficientsDTO(
                k=AICoefficientDTO(
                    table=str(k_info.get("table", prev_k.table if prev_k else "holding_registers")),
                    address=int(k_info.get("address", prev_k.address if prev_k else 100)),
                    data_type=str(k_info.get("data_type", prev_k.data_type if prev_k else "float32")),
                    default_value=float(k_info.get("default_value", prev_k.default_value if prev_k else 1.0)),
                ),
                b=AICoefficientDTO(
                    table=str(b_info.get("table", prev_b.table if prev_b else "holding_registers")),
                    address=int(b_info.get("address", prev_b.address if prev_b else 102)),
                    data_type=str(b_info.get("data_type", prev_b.data_type if prev_b else "float32")),
                    default_value=float(b_info.get("default_value", prev_b.default_value if prev_b else 0.0)),
                ),
            )
        elif prev_coeffs is not None:
            new_coeffs = prev_coeffs
        else:
            new_coeffs = AICoefficientsDTO(
                k=AICoefficientDTO(address=100, default_value=1.0),
                b=AICoefficientDTO(address=102, default_value=0.0),
            )

        return ChannelDTO(
            channel_id=ch_id,
            name=new_name,
            alias=new_alias,
            type="AI",
            table=table_str,
            address=new_address,
            unit=new_pr.unit,
            hidden=new_hidden,
            physical_range=new_pr,
            coefficients=new_coeffs,
        )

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
                if not isinstance(ch, dict) or "channel_id" not in ch:
                    continue
                ch_type = ch.get("type")
                if ch_type not in ("DI", "DO", "AI"):
                    continue
                channels_dto.append(cls._build_or_merge_channel_dto(ch, None))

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
