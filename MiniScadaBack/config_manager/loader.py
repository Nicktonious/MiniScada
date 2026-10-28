"""
Модуль загрузки, валидации и фильтрации конфигурации устройств Modbus TCP.
"""

from __future__ import annotations

import json
import logging
import pathlib
from typing import Any, Dict, List, Union

from pydantic import ValidationError

from MiniScadaBack.config_manager.models import (
    AICoefficientDTO,
    AICoefficientsDTO,
    ChannelDTO,
    DeviceDTO,
    PhysicalRangeDTO,
    TcpEndpointDTO,
)

logger = logging.getLogger("MiniScadaBack.ConfigManager")


class ConfigManager:
    """
    Компонент управления конфигурацией (Config Manager).
    
    Загружает конфигурационные JSON-файлы, валидирует их структуру через Pydantic,
    фильтрует только устройства с типом подключения Modbus TCP и преобразует их
    во внутренние DTO-объекты.
    """

    def __init__(self, config_path: Union[str, pathlib.Path]) -> None:
        """
        :param config_path: Путь к отдельному JSON-файлу или к каталогу с конфигурациями.
        """
        self.config_path = pathlib.Path(config_path).resolve()
        self._devices: List[DeviceDTO] = []
        self.reload()

    @property
    def devices(self) -> List[DeviceDTO]:
        """Возвращает список валидированных DTO устройств Modbus TCP."""
        return list(self._devices)

    def reload(self) -> List[DeviceDTO]:
        """Перечитывает и валидирует конфигурацию."""
        self._devices = self.load_tcp_devices(self.config_path)
        return self._devices

    @classmethod
    def load_tcp_devices(cls, target_path: Union[str, pathlib.Path]) -> List[DeviceDTO]:
        """
        Парсит файл или каталог с конфигурациями и возвращает только устройства Modbus TCP.
        """
        path = pathlib.Path(target_path).resolve()
        if not path.exists():
            raise FileNotFoundError(f"Путь к конфигурации не существует: {path}")

        raw_configs: List[Dict[str, Any]] = []

        if path.is_file():
            raw_configs.extend(cls._read_json_file(path))
        elif path.is_dir():
            for file_path in sorted(path.glob("*.json")):
                if file_path.name.endswith(".schema.json"):
                    continue
                raw_configs.extend(cls._read_json_file(file_path))

        devices: List[DeviceDTO] = []
        for raw_cfg in raw_configs:
            device_dto = cls._parse_device_config(raw_cfg)
            if device_dto:
                devices.append(device_dto)

        logger.info("Загружено %d Modbus TCP устройств из %s", len(devices), path)
        return devices

    @classmethod
    def _read_json_file(cls, file_path: pathlib.Path) -> List[Dict[str, Any]]:
        """Считывает JSON из файла (поддерживает как единичный объект, так и список)."""
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                return [item for item in data if isinstance(item, dict)]
            elif isinstance(data, dict):
                # Если в JSON есть корневой список "devices"
                if "devices" in data and isinstance(data["devices"], list):
                    return [item for item in data["devices"] if isinstance(item, dict)]
                return [data]
            return []
        except Exception as e:
            logger.error("Ошибка чтения JSON из файла %s: %s", file_path, e)
            raise

    @classmethod
    def _parse_device_config(cls, raw: Dict[str, Any]) -> DeviceDTO | None:
        """
        Парсит словарь конфигурации устройства, отфильтровывая не-TCP устройства
        и валидируя структуру через DTO.
        """
        # Проверяем наличие ключевых полей устройства
        if "device_id" not in raw or "connection" not in raw:
            return None

        conn = raw.get("connection", {})
        conn_type = str(conn.get("type", "")).lower()

        # ФИЛЬТРАЦИЯ: На данном этапе используем только Modbus TCP
        if conn_type != "tcp":
            logger.debug(
                "Устройство '%s' пропущено: тип подключения '%s' (не TCP)",
                raw.get("device_id"),
                conn_type,
            )
            return None

        tcp_info = conn.get("tcp")
        if not tcp_info or not isinstance(tcp_info, dict):
            if "host" in conn:
                tcp_info = conn
            else:
                logger.warning(
                    "Устройство '%s' с типом tcp не содержит валидного блока 'tcp' или параметров подключения",
                    raw.get("device_id"),
                )
                return None

        try:
            tcp_dto = TcpEndpointDTO(
                host=tcp_info["host"],
                port=int(tcp_info.get("port", 502)),
                timeout_ms=int(tcp_info.get("timeout_ms", 2000)),
            )

            channels_dto: List[ChannelDTO] = []
            for ch in raw.get("channels", []):
                modbus_info = ch.get("modbus", {})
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

                table_str = str(modbus_info.get("table", ""))
                # Приведение к каноническим именам таблиц
                if ch_type == "DI" and not table_str:
                    table_str = "discrete_inputs"
                elif ch_type == "DO" and not table_str:
                    table_str = "coils"
                elif ch_type == "AI" and not table_str:
                    table_str = "input_registers"

                ch_dto = ChannelDTO(
                    channel_id=ch["channel_id"],
                    name=ch.get("name", ch["channel_id"]),
                    type=ch_type,
                    table=table_str,
                    address=int(modbus_info.get("address", 0)),
                    physical_range=range_dto,
                    coefficients=coeffs_dto,
                )
                channels_dto.append(ch_dto)

            return DeviceDTO(
                device_id=raw["device_id"],
                name=raw.get("name", raw["device_id"]),
                slave_id=int(raw.get("slave_id", 1)),
                tcp=tcp_dto,
                channels=channels_dto,
            )

        except (ValidationError, KeyError, TypeError, ValueError) as err:
            logger.error("Ошибка валидации конфигурации устройства '%s': %s", raw.get("device_id"), err)
            raise
