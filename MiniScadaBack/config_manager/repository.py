"""
Паттерн Repository для чтения и сохранения конфигураций устройств Modbus.
Обеспечивает единый интерфейс хранения как для JSON-файлов (JsonFileConfigRepository),
так и для реляционной БД (DatabaseConfigRepository).
"""

from __future__ import annotations

from abc import ABC, abstractmethod
import json
import logging
import os
import pathlib
import sqlite3
import tempfile
from typing import Any, Dict, List, Optional, Union

from MiniScadaBack.config_manager.models import DeviceDTO

logger = logging.getLogger("MiniScadaBack.ConfigRepository")


class BaseConfigRepository(ABC):
    """Абстрактный репозиторий конфигураций устройств."""

    @abstractmethod
    def load_raw_configs(self) -> List[Dict[str, Any]]:
        """Загружает сырые словари конфигураций устройств из хранилища."""

    @abstractmethod
    def save_device(
        self,
        device_dto: DeviceDTO,
        raw_override: Optional[Dict[str, Any]] = None,
    ) -> None:
        """Сохраняет обновленную конфигурацию одного устройства в хранилище."""

    @abstractmethod
    def save_all_devices(
        self,
        devices: List[DeviceDTO],
        raw_items: Optional[List[Dict[str, Any]]] = None,
        replace: bool = False,
    ) -> None:
        """Пакетно сохраняет список конфигураций устройств."""


def merge_device_dto_into_raw(
    existing_raw: Optional[Dict[str, Any]],
    device_dto: DeviceDTO,
) -> Dict[str, Any]:
    """
    Объединяет валидированный DeviceDTO с исходным JSON-словарем устройства
    (сохраняя метаданные схемы, описания и параметры симуляции).
    """
    raw: Dict[str, Any] = dict(existing_raw) if isinstance(existing_raw, dict) else {}
    raw.setdefault("schema_version", "1.0")
    raw["device_id"] = device_dto.device_id
    raw["name"] = device_dto.name
    raw["slave_id"] = device_dto.slave_id
    raw["enabled"] = device_dto.enabled

    # Обновляем секцию polling.enabled
    polling = dict(raw.get("polling")) if isinstance(raw.get("polling"), dict) else {"poll_interval_ms": 500}
    polling["enabled"] = device_dto.enabled
    raw["polling"] = polling

    # Обновляем секцию connection.tcp
    conn = dict(raw.get("connection")) if isinstance(raw.get("connection"), dict) else {"type": "tcp"}
    conn["type"] = "tcp"
    conn["tcp"] = {
        "host": device_dto.tcp.host,
        "port": device_dto.tcp.port,
        "timeout_ms": device_dto.tcp.timeout_ms,
    }
    raw["connection"] = conn

    # Индексируем существующие каналы по channel_id для сохранения simulation / description
    existing_channels_map: Dict[str, Dict[str, Any]] = {}
    if isinstance(raw.get("channels"), list):
        for ch_item in raw["channels"]:
            if isinstance(ch_item, dict) and "channel_id" in ch_item:
                existing_channels_map[str(ch_item["channel_id"])] = ch_item

    merged_channels: List[Dict[str, Any]] = []
    for ch_dto in device_dto.channels:
        prev_ch = dict(existing_channels_map.get(ch_dto.channel_id, {}))
        prev_ch["channel_id"] = ch_dto.channel_id
        prev_ch["name"] = ch_dto.name
        prev_ch["type"] = ch_dto.type

        if ch_dto.alias is not None:
            prev_ch["alias"] = ch_dto.alias
        elif "alias" in prev_ch:
            del prev_ch["alias"]

        prev_ch["hidden"] = bool(ch_dto.hidden)

        modbus_block = dict(prev_ch.get("modbus")) if isinstance(prev_ch.get("modbus"), dict) else {}
        modbus_block["table"] = ch_dto.table
        modbus_block["address"] = ch_dto.address
        prev_ch["modbus"] = modbus_block

        effective_unit = ch_dto.unit
        if effective_unit is not None:
            prev_ch["unit"] = effective_unit

        if ch_dto.type in ("DI", "DO"):
            prev_ch.pop("physical_range", None)
            prev_ch.pop("coefficients", None)
        else:
            if ch_dto.physical_range is not None:
                pr_dict = ch_dto.physical_range.model_dump()
                if effective_unit is not None:
                    pr_dict["unit"] = effective_unit
                prev_ch["physical_range"] = pr_dict
            elif effective_unit is not None and isinstance(prev_ch.get("physical_range"), dict):
                pr_copy = dict(prev_ch["physical_range"])
                pr_copy["unit"] = effective_unit
                prev_ch["physical_range"] = pr_copy

            if ch_dto.coefficients is not None:
                prev_ch["coefficients"] = ch_dto.coefficients.model_dump()

        merged_channels.append(prev_ch)

    raw["channels"] = merged_channels
    return raw


class JsonFileConfigRepository(BaseConfigRepository):
    """
    Файловая реализация репозитория конфигураций устройств (JSON-файлы на диске).
    Поддерживает как одиночный JSON-файл, так и директорию с файлами `*.json`.
    Запись выполняется атомарно через временный файл и `os.replace`.
    """

    def __init__(self, config_path: Union[str, pathlib.Path]) -> None:
        self.config_path = pathlib.Path(config_path).resolve()
        self._device_file_map: Dict[str, pathlib.Path] = {}
        self._raw_by_device_id: Dict[str, Dict[str, Any]] = {}

    def load_raw_configs(self) -> List[Dict[str, Any]]:
        if not self.config_path.exists():
            raise FileNotFoundError(f"Путь к конфигурации не существует: {self.config_path}")

        raw_configs: List[Dict[str, Any]] = []
        self._device_file_map.clear()
        self._raw_by_device_id.clear()

        if self.config_path.is_file():
            items = self._read_json_file(self.config_path)
            for item in items:
                dev_id = item.get("device_id")
                if isinstance(dev_id, str):
                    self._device_file_map[dev_id] = self.config_path
                    self._raw_by_device_id[dev_id] = item
                raw_configs.append(item)
        elif self.config_path.is_dir():
            for file_path in sorted(self.config_path.glob("*.json")):
                if file_path.name.endswith(".schema.json"):
                    continue
                items = self._read_json_file(file_path)
                for item in items:
                    dev_id = item.get("device_id")
                    if isinstance(dev_id, str):
                        self._device_file_map[dev_id] = file_path
                        self._raw_by_device_id[dev_id] = item
                    raw_configs.append(item)

        return raw_configs

    def save_device(
        self,
        device_dto: DeviceDTO,
        raw_override: Optional[Dict[str, Any]] = None,
    ) -> None:
        dev_id = device_dto.device_id
        base_raw = raw_override or self._raw_by_device_id.get(dev_id)
        merged_raw = merge_device_dto_into_raw(base_raw, device_dto)
        self._raw_by_device_id[dev_id] = merged_raw

        if self.config_path.is_dir():
            target_file = self._device_file_map.get(dev_id) or (self.config_path / f"{dev_id}.json")
            self._device_file_map[dev_id] = target_file
            self._write_single_or_multi_file(target_file, dev_id, merged_raw)
        elif self.config_path.is_file():
            self._write_single_or_multi_file(self.config_path, dev_id, merged_raw)

        logger.info("Конфигурация устройства '%s' сохранена в %s", dev_id, self._device_file_map.get(dev_id, self.config_path))

    def save_all_devices(
        self,
        devices: List[DeviceDTO],
        raw_items: Optional[List[Dict[str, Any]]] = None,
        replace: bool = False,
    ) -> None:
        raw_map: Dict[str, Dict[str, Any]] = {}
        if raw_items:
            for item in raw_items:
                if isinstance(item, dict) and isinstance(item.get("device_id"), str):
                    raw_map[item["device_id"]] = item

        for dto in devices:
            self.save_device(dto, raw_override=raw_map.get(dto.device_id))

    def _write_single_or_multi_file(
        self,
        file_path: pathlib.Path,
        device_id: str,
        merged_raw: Dict[str, Any],
    ) -> None:
        """Атомарно обновляет JSON-файл (учитывая, хранится ли в нем один объект или список устройств)."""
        content_to_write: Any = merged_raw

        if file_path.exists():
            try:
                with open(file_path, "r", encoding="utf-8") as f:
                    existing_data = json.load(f)
                if isinstance(existing_data, list):
                    updated_list = []
                    replaced = False
                    for item in existing_data:
                        if isinstance(item, dict) and item.get("device_id") == device_id:
                            updated_list.append(merged_raw)
                            replaced = True
                        else:
                            updated_list.append(item)
                    if not replaced:
                        updated_list.append(merged_raw)
                    content_to_write = updated_list
                elif isinstance(existing_data, dict) and isinstance(existing_data.get("devices"), list):
                    updated_list = []
                    replaced = False
                    for item in existing_data["devices"]:
                        if isinstance(item, dict) and item.get("device_id") == device_id:
                            updated_list.append(merged_raw)
                            replaced = True
                        else:
                            updated_list.append(item)
                    if not replaced:
                        updated_list.append(merged_raw)
                    content_to_write = {**existing_data, "devices": updated_list}
            except Exception as err:
                logger.warning("Не удалось прочитать существующий файл %s перед записью: %s", file_path, err)

        self._atomic_write_json(file_path, content_to_write)

    @staticmethod
    def _atomic_write_json(file_path: pathlib.Path, data: Any) -> None:
        file_path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_path = tempfile.mkstemp(
            dir=str(file_path.parent),
            prefix=f".{file_path.name}.",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
                json.dump(data, tmp_file, ensure_ascii=False, indent=2)
                tmp_file.write("\n")
            os.replace(tmp_path, file_path)
        except Exception:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)
            raise

    @staticmethod
    def _read_json_file(file_path: pathlib.Path) -> List[Dict[str, Any]]:
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                return [item for item in data if isinstance(item, dict)]
            elif isinstance(data, dict):
                if "devices" in data and isinstance(data["devices"], list):
                    return [item for item in data["devices"] if isinstance(item, dict)]
                return [data]
            return []
        except Exception as e:
            logger.error("Ошибка чтения JSON из файла %s: %s", file_path, e)
            raise


class DatabaseConfigRepository(BaseConfigRepository):
    """
    Реализация репозитория конфигураций устройств для хранения в реляционной БД
    (PostgreSQL / SQLite). Хранит конфигурации в таблице `scada_device_configs`
    с поддержкой JSON-сериализации и транзакционного обновления `UPSERT`.
    """

    def __init__(
        self,
        dsn_or_path: str = ":memory:",
        connection_factory: Optional[Any] = None,
    ) -> None:
        self.dsn_or_path = dsn_or_path
        self._conn = connection_factory() if connection_factory else sqlite3.connect(dsn_or_path, check_same_thread=False)
        self._ensure_schema()

    def _ensure_schema(self) -> None:
        with self._conn:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scada_device_configs (
                    device_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    slave_id INTEGER NOT NULL,
                    enabled INTEGER NOT NULL DEFAULT 1,
                    config_json TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """
            )

    def load_raw_configs(self) -> List[Dict[str, Any]]:
        cursor = self._conn.execute(
            "SELECT config_json, enabled FROM scada_device_configs ORDER BY device_id"
        )
        results: List[Dict[str, Any]] = []
        for config_json_str, enabled_int in cursor.fetchall():
            raw = json.loads(config_json_str)
            if isinstance(raw, dict):
                raw["enabled"] = bool(enabled_int)
                results.append(raw)
        return results

    def save_device(
        self,
        device_dto: DeviceDTO,
        raw_override: Optional[Dict[str, Any]] = None,
    ) -> None:
        cursor = self._conn.execute(
            "SELECT config_json FROM scada_device_configs WHERE device_id = ?",
            (device_dto.device_id,),
        )
        row = cursor.fetchone()
        existing_raw = json.loads(row[0]) if row else None
        merged_raw = merge_device_dto_into_raw(raw_override or existing_raw, device_dto)

        with self._conn:
            self._conn.execute(
                """
                INSERT INTO scada_device_configs (device_id, name, slave_id, enabled, config_json, updated_at)
                VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(device_id) DO UPDATE SET
                    name = excluded.name,
                    slave_id = excluded.slave_id,
                    enabled = excluded.enabled,
                    config_json = excluded.config_json,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (
                    device_dto.device_id,
                    device_dto.name,
                    device_dto.slave_id,
                    1 if device_dto.enabled else 0,
                    json.dumps(merged_raw, ensure_ascii=False),
                ),
            )
        logger.info("Конфигурация устройства '%s' сохранена в БД", device_dto.device_id)

    def save_all_devices(
        self,
        devices: List[DeviceDTO],
        raw_items: Optional[List[Dict[str, Any]]] = None,
        replace: bool = False,
    ) -> None:
        if replace:
            with self._conn:
                self._conn.execute("DELETE FROM scada_device_configs")

        raw_map: Dict[str, Dict[str, Any]] = {}
        if raw_items:
            for item in raw_items:
                if isinstance(item, dict) and isinstance(item.get("device_id"), str):
                    raw_map[item["device_id"]] = item

        for dto in devices:
            self.save_device(dto, raw_override=raw_map.get(dto.device_id))
