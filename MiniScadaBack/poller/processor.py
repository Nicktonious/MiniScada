"""
Процессор обработки и валидации полученных данных телеметрии (TelemetryProcessor).
Изолирует математические расчеты, масштабирование (y = kx + b), декодирование
и расчет статусов качества от сетевого ввода-вывода (ModbusPoller).
"""

from __future__ import annotations

import datetime
import logging
from typing import Any, Dict, List, Optional, Tuple, Union

from MiniScadaBack.poller.calculator import calculate_linear, decode_float32

logger = logging.getLogger("MiniScadaBack.TelemetryProcessor")


class TelemetryProcessor:
    """
    Класс обработки данных телеметрии (SRP: Signal Processing & Formatting).
    
    Преобразует сырые отсчеты регистров и битов Modbus в инженерные физические величины,
    контролирует флаги качества каналов (GOOD, COMM_FAILURE, OUT_OF_RANGE)
    и формирует структуру среза телеметрии.
    """

    def __init__(self, check_range: bool = False) -> None:
        self.check_range = check_range

    def process_di(self, ch: Any, raw_bit: Union[int, bool], timestamp: str) -> Dict[str, Any]:
        """
        Обработка дискретного входа (DI).
        """
        bit_val = 1 if raw_bit else 0
        return {
            "channel_id": ch.channel_id,
            "name": ch.name,
            "type": "DI",
            "table": getattr(ch, "table", "discrete_inputs"),
            "address": ch.address,
            "raw_value": bit_val,
            "value": bool(bit_val),
            "quality": "GOOD",
            "timestamp": timestamp,
        }

    def process_do(self, ch: Any, raw_bit: Union[int, bool], timestamp: str) -> Dict[str, Any]:
        """
        Обработка дискретного выхода / катушки (DO).
        """
        bit_val = 1 if raw_bit else 0
        return {
            "channel_id": ch.channel_id,
            "name": ch.name,
            "type": "DO",
            "table": getattr(ch, "table", "coils"),
            "address": ch.address,
            "raw_value": bit_val,
            "value": bool(bit_val),
            "quality": "GOOD",
            "timestamp": timestamp,
        }

    def process_ai(
        self,
        ch: Any,
        raw_register: int,
        k_registers: Optional[List[int]] = None,
        b_registers: Optional[List[int]] = None,
        timestamp: Optional[str] = None,
        check_range: Optional[bool] = None,
    ) -> Dict[str, Any]:
        """
        Обработка аналогового входа (AI):
        - декодирование коэффициентов k и b (float32 IEEE 754) или использование значений по умолчанию;
        - вычисление физического значения по формуле y = k * x + b;
        - форматирование единиц измерения и расчет статуса качества.
        """
        ts = timestamp or datetime.datetime.now(datetime.timezone.utc).isoformat()
        coefficients = getattr(ch, "coefficients", None)

        # 1. Извлечение коэффициента k
        k_val = 1.0
        if coefficients and getattr(coefficients, "k", None):
            k_val = getattr(coefficients.k, "default_value", 1.0)
        if k_registers is not None and len(k_registers) >= 2:
            try:
                k_val = decode_float32(k_registers)
            except Exception as e:
                logger.warning("Ошибка декодирования коэффициента k для канала %s: %s", ch.channel_id, e)

        # 2. Извлечение коэффициента b
        b_val = 0.0
        if coefficients and getattr(coefficients, "b", None):
            b_val = getattr(coefficients.b, "default_value", 0.0)
        if b_registers is not None and len(b_registers) >= 2:
            try:
                b_val = decode_float32(b_registers)
            except Exception as e:
                logger.warning("Ошибка декодирования коэффициента b для канала %s: %s", ch.channel_id, e)

        # 3. Вычисление масштабированного значения: y = k * x + b
        eng_y = calculate_linear(raw_register, k_val, b_val)

        # 4. Определение единицы измерения
        unit_str = getattr(ch, "unit", None)
        if unit_str is None:
            phys_range = getattr(ch, "physical_range", None)
            unit_str = getattr(phys_range, "unit", "") if phys_range else ""

        # 5. Проверка качества данных (GOOD или OUT_OF_RANGE при наличии диапазона)
        quality = "GOOD"
        should_check = self.check_range if check_range is None else check_range
        if should_check:
            phys_range = getattr(ch, "physical_range", None)
            if phys_range and phys_range.min_val is not None and phys_range.max_val is not None:
                if eng_y < phys_range.min_val or eng_y > phys_range.max_val:
                    quality = "OUT_OF_RANGE"

        return {
            "channel_id": ch.channel_id,
            "name": ch.name,
            "alias": getattr(ch, "alias", None),
            "type": "AI",
            "table": getattr(ch, "table", "input_registers"),
            "address": ch.address,
            "raw_value": raw_register,
            "value": round(eng_y, 4),
            "unit": unit_str,
            "k": round(k_val, 6),
            "b": round(b_val, 6),
            "quality": quality,
            "timestamp": ts,
        }

    def make_failure_channel(
        self,
        ch: Any,
        timestamp: str,
        quality: str = "COMM_FAILURE",
    ) -> Dict[str, Any]:
        """
        Формирует канал-заглушку при ошибке связи или сбое чтения.
        """
        unit_str = getattr(ch, "unit", None)
        if unit_str is None:
            phys_range = getattr(ch, "physical_range", None)
            unit_str = getattr(phys_range, "unit", "") if phys_range else ""

        return {
            "channel_id": ch.channel_id,
            "name": ch.name,
            "alias": getattr(ch, "alias", None),
            "type": ch.type,
            "address": ch.address,
            "raw_value": None,
            "value": None,
            "unit": unit_str,
            "quality": quality,
            "timestamp": timestamp,
        }

    def determine_device_status(
        self,
        has_channel_error: bool,
        success_channels: int,
        total_channels: int,
    ) -> Tuple[str, bool]:
        """
        Вычисляет интегральный статус связи устройства и логический флаг is_online:
        - ONLINE: все каналы успешно опрошены;
        - DEGRADED: часть каналов с ошибками, но хотя бы один ответил;
        - COMM_ERROR: ни один канал не ответил или сетевой сбой.
        """
        if has_channel_error:
            if success_channels == 0 or total_channels == 0:
                return "COMM_ERROR", False
            return "DEGRADED", False
        return "ONLINE", True

    def build_device_entry(
        self,
        dev: Any,
        channels: Dict[str, Any],
        status: str,
        is_online: bool,
    ) -> Dict[str, Any]:
        """
        Собирает итоговый словарь состояния устройства для телеметрического среза.
        """
        tcp = getattr(dev, "tcp", None)
        endpoint = f"{tcp.host}:{tcp.port}" if tcp else ""

        return {
            "device_id": dev.device_id,
            "name": dev.name,
            "slave_id": dev.slave_id,
            "endpoint": endpoint,
            "status": status,
            "is_online": is_online,
            "channels": channels,
        }

    def build_snapshot(
        self,
        devices: Dict[str, Any],
        interval_seconds: float,
        timestamp: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Формирует сводный пакет среза телеметрии всех устройств.
        """
        now_ts = timestamp or datetime.datetime.now(datetime.timezone.utc).isoformat()
        return {
            "timestamp": now_ts,
            "poll_interval_s": interval_seconds,
            "devices": devices,
        }
