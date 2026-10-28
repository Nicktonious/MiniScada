"""
Фоновый компонент опроса Modbus TCP устройств (Modbus Poller).
Реализует бесконечный цикл опроса с интервалом в 5 секунд и публикацию в EventBus.
"""

from __future__ import annotations

import datetime
import logging
import threading
import time
from typing import Any, Dict, List, Optional

from MiniScadaBack.config_manager.models import ChannelDTO, DeviceDTO
from MiniScadaBack.events.bus import EventBus, default_event_bus
from MiniScadaBack.poller.calculator import calculate_linear, decode_float32
from MiniScadaBack.poller.client_manager import ModbusClientManager

logger = logging.getLogger("MiniScadaBack.Poller")


class ModbusPoller:
    """
    Компонент опроса (Modbus Poller).
    
    Отдельный фоновый поток, опрашивающий сконфигурированные регистры устройств Modbus TCP
    (DI, DO, AI raw, k, b), вычисляющий y = k*x + b и публикующий сводный срез телеметрии
    в шину событий (EventBus) каждые 5 секунд.
    """

    def __init__(
        self,
        devices: List[DeviceDTO],
        event_bus: Optional[EventBus] = None,
        interval_seconds: float = 5.0,
        client_manager: Optional[ModbusClientManager] = None,
    ) -> None:
        """
        :param devices: Список DTO-описаний опрашиваемых Modbus TCP устройств.
        :param event_bus: Экземпляр шины событий (EventBus).
        :param interval_seconds: Периодичность опроса (строго 5.0 секунд по ТЗ).
        :param client_manager: Опциональный пул TCP-клиентов.
        """
        self.devices = list(devices)
        self.event_bus = event_bus or default_event_bus
        self.interval_seconds = float(interval_seconds)
        self.client_manager = client_manager or ModbusClientManager()

        self._thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        self._is_running = False
        self._lock = threading.RLock()
        self._last_snapshot: Optional[Dict[str, Any]] = None

    @property
    def is_running(self) -> bool:
        """Статус активности фонового потока опроса."""
        return self._is_running

    def start(self) -> None:
        """Запускает фоновый поток опроса."""
        with self._lock:
            if self._is_running:
                logger.warning("ModbusPoller уже запущен")
                return

            self._is_running = True
            self._stop_event.clear()
            self._thread = threading.Thread(
                target=self._worker_loop,
                name="ModbusPollerThread",
                daemon=True,
            )
            self._thread.start()
            logger.info("ModbusPoller успешно запущен (интервал: %.1f с, устройств: %d)", self.interval_seconds, len(self.devices))

    def stop(self, timeout: float = 3.0) -> None:
        """Останавливает фоновый поток опроса и закрывает сетевые сокеты."""
        with self._lock:
            if not self._is_running:
                return

            self._stop_event.set()
            self._is_running = False

        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=timeout)
            self._thread = None

        self.client_manager.close_all()
        logger.info("ModbusPoller остановлен")

    def update_devices(self, devices: List[DeviceDTO]) -> None:
        """
        Горячее обновление списка опрашиваемых устройств в рантайме без перезапуска потока.
        """
        active_devices = [d for d in devices if getattr(d, "enabled", True)]
        active_ids = {d.device_id for d in active_devices}

        with self._lock:
            self.devices = active_devices
            self.client_manager.close_all()

            if self._last_snapshot and isinstance(self._last_snapshot.get("devices"), dict):
                updated_snapshot = {
                    **self._last_snapshot,
                    "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    "devices": {
                        dev_id: dev_data
                        for dev_id, dev_data in self._last_snapshot["devices"].items()
                        if dev_id in active_ids
                    },
                }
                self._last_snapshot = updated_snapshot
                self.event_bus.publish_telemetry(updated_snapshot, sender=self)

        logger.info("ModbusPoller обновил список активных устройств: %d шт.", len(active_devices))

    def _worker_loop(self) -> None:
        """Бесконечный цикл опроса с фиксированным интервалом в 5 секунд."""
        logger.info("Старт фонового цикла опроса устройств")
        while not self._stop_event.is_set():
            cycle_start = time.monotonic()

            try:
                snapshot = self.poll_cycle()
                with self._lock:
                    self._last_snapshot = snapshot

                # Публикация сводного пакета в шину событий (Observer)
                self.event_bus.publish_telemetry(snapshot, sender=self)

            except Exception as e:
                logger.error("Непредвиденная ошибка в цикле опроса: %s", e, exc_info=True)

            elapsed = time.monotonic() - cycle_start
            sleep_duration = max(0.05, self.interval_seconds - elapsed)

            # Ожидание следующего такта с возможностью мгновенного прерывания по stop_event
            if self._stop_event.wait(timeout=sleep_duration):
                break

    def poll_cycle(self) -> Dict[str, Any]:
        """
        Выполняет один такт опроса всех зарегистрированных устройств и каналов.
        Возвращает сводный словарь с результатами.
        """
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        payload: Dict[str, Any] = {
            "timestamp": now_iso,
            "poll_interval_s": self.interval_seconds,
            "devices": {},
        }

        with self._lock:
            current_devices = list(self.devices)

        for dev in current_devices:
            if not getattr(dev, "enabled", True):
                continue
            dev_result = self._poll_single_device(dev, now_iso)
            payload["devices"][dev.device_id] = dev_result

        return payload

    def _poll_single_device(self, dev: DeviceDTO, timestamp: str) -> Dict[str, Any]:
        """Опрашивает каналы одного устройства."""
        dev_entry: Dict[str, Any] = {
            "device_id": dev.device_id,
            "name": dev.name,
            "slave_id": dev.slave_id,
            "endpoint": f"{dev.tcp.host}:{dev.tcp.port}",
            "status": "ONLINE",
            "is_online": True,
            "channels": {},
        }

        client = None
        try:
            client = self.client_manager.get_client(
                host=dev.tcp.host,
                port=dev.tcp.port,
                timeout_ms=dev.tcp.timeout_ms,
            )
            if not client.connected:
                connected = client.connect()
                if not connected and not client.connected:
                    raise ConnectionError(f"Не удалось подключиться к {dev.tcp.host}:{dev.tcp.port}")
        except Exception as e:
            logger.warning("Сетевая ошибка подключения к устройству '%s' (%s:%d): %s", dev.device_id, dev.tcp.host, dev.tcp.port, e)
            self.client_manager.close_client(dev.tcp.host, dev.tcp.port)
            dev_entry["status"] = "COMM_ERROR"
            dev_entry["is_online"] = False
            for ch in dev.channels:
                dev_entry["channels"][ch.channel_id] = self._make_comm_failure_channel(ch, timestamp)
            return dev_entry

        # Опрос каждого канала устройства
        has_channel_error = False
        success_channels = 0
        for ch in dev.channels:
            try:
                ch_result = self._poll_channel(client, dev.slave_id, ch, timestamp)
                dev_entry["channels"][ch.channel_id] = ch_result
                success_channels += 1
            except Exception as e:
                logger.error("Ошибка опроса канала '%s' устройства '%s': %s", ch.channel_id, dev.device_id, e)
                has_channel_error = True
                dev_entry["channels"][ch.channel_id] = self._make_comm_failure_channel(ch, timestamp)

        if has_channel_error:
            # При сбое сетевого обмена закрываем сокет для чистой повторной попытки
            self.client_manager.close_client(dev.tcp.host, dev.tcp.port)
            if success_channels == 0 or len(dev.channels) == 0:
                dev_entry["status"] = "COMM_ERROR"
                dev_entry["is_online"] = False
            else:
                dev_entry["status"] = "DEGRADED"
                dev_entry["is_online"] = False
        else:
            dev_entry["status"] = "ONLINE"
            dev_entry["is_online"] = True

        return dev_entry

    def _poll_channel(self, client: Any, slave_id: int, ch: ChannelDTO, timestamp: str) -> Dict[str, Any]:
        """Опрашивает один канал Modbus (DI, DO или AI)."""
        if ch.type == "DI":
            # Discrete Inputs (FC 02)
            rr = client.read_discrete_inputs(address=ch.address, count=1, device_id=slave_id)
            if rr.isError():
                raise IOError(f"Modbus error reading DI address {ch.address}: {rr}")
            raw_bit = 1 if rr.bits[0] else 0
            return {
                "channel_id": ch.channel_id,
                "name": ch.name,
                "type": "DI",
                "table": "discrete_inputs",
                "address": ch.address,
                "raw_value": raw_bit,
                "value": bool(raw_bit),
                "quality": "GOOD",
                "timestamp": timestamp,
            }

        elif ch.type == "DO":
            # Coils (FC 01)
            rr = client.read_coils(address=ch.address, count=1, device_id=slave_id)
            if rr.isError():
                raise IOError(f"Modbus error reading Coil address {ch.address}: {rr}")
            raw_bit = 1 if rr.bits[0] else 0
            return {
                "channel_id": ch.channel_id,
                "name": ch.name,
                "type": "DO",
                "table": "coils",
                "address": ch.address,
                "raw_value": raw_bit,
                "value": bool(raw_bit),
                "quality": "GOOD",
                "timestamp": timestamp,
            }

        elif ch.type == "AI":
            # 1. Чтение сырого значения из Input Registers (FC 04)
            rr_raw = client.read_input_registers(address=ch.address, count=1, device_id=slave_id)
            if rr_raw.isError():
                raise IOError(f"Modbus error reading Input Register {ch.address}: {rr_raw}")
            raw_x = rr_raw.registers[0]

            # 2. Чтение коэффициентов k и b из Holding Registers (FC 03)
            k_val = ch.coefficients.k.default_value if ch.coefficients else 1.0
            b_val = ch.coefficients.b.default_value if ch.coefficients else 0.0

            if ch.coefficients:
                k_addr = ch.coefficients.k.address
                b_addr = ch.coefficients.b.address

                # Читаем k (float32 = 2 регистра)
                rr_k = client.read_holding_registers(address=k_addr, count=2, device_id=slave_id)
                if not rr_k.isError() and len(rr_k.registers) >= 2:
                    k_val = decode_float32(rr_k.registers)

                # Читаем b (float32 = 2 регистра)
                rr_b = client.read_holding_registers(address=b_addr, count=2, device_id=slave_id)
                if not rr_b.isError() and len(rr_b.registers) >= 2:
                    b_val = decode_float32(rr_b.registers)

            # 3. Вычисление физического значения y = k * x + b
            eng_y = calculate_linear(raw_x, k_val, b_val)
            unit_str = (
                ch.unit
                if ch.unit is not None
                else (ch.physical_range.unit if ch.physical_range else "")
            )

            return {
                "channel_id": ch.channel_id,
                "name": ch.name,
                "alias": ch.alias,
                "type": "AI",
                "table": "input_registers",
                "address": ch.address,
                "raw_value": raw_x,
                "value": round(eng_y, 4),
                "unit": unit_str,
                "k": round(k_val, 6),
                "b": round(b_val, 6),
                "quality": "GOOD",
                "timestamp": timestamp,
            }

        raise ValueError(f"Неизвестный тип канала: {ch.type}")

    def _make_comm_failure_channel(self, ch: ChannelDTO, timestamp: str) -> Dict[str, Any]:
        """Формирует заглушку для канала при ошибке связи."""
        unit_str = (
            ch.unit
            if ch.unit is not None
            else (ch.physical_range.unit if ch.physical_range else "")
        )
        return {
            "channel_id": ch.channel_id,
            "name": ch.name,
            "alias": ch.alias,
            "type": ch.type,
            "address": ch.address,
            "raw_value": None,
            "value": None,
            "unit": unit_str,
            "quality": "COMM_FAILURE",
            "timestamp": timestamp,
        }

    def get_latest_snapshot(self) -> Optional[Dict[str, Any]]:
        """Возвращает последний собранный срез телеметрии."""
        with self._lock:
            return self._last_snapshot.copy() if self._last_snapshot else None
