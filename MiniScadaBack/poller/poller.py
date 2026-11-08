"""
Фоновый компонент опроса Modbus TCP устройств (Modbus Poller).
Отвечает строго за управление фоновым потоком, тактирование опроса и сетевой I/O.
Вся обработка данных вынесена в TelemetryProcessor.
"""

from __future__ import annotations

import datetime
import logging
import threading
import time
from typing import Any, Dict, List, Optional

from MiniScadaBack.config_manager.models import ChannelDTO, DeviceDTO
from MiniScadaBack.events.bus import EventBus, default_event_bus
from MiniScadaBack.poller.client_manager import ModbusClientManager
from MiniScadaBack.poller.processor import TelemetryProcessor

logger = logging.getLogger("MiniScadaBack.Poller")


class ModbusPoller:
    """
    Компонент опроса (Modbus Poller).
    
    Фоновый поток, опрашивающий сетевые сокеты устройств Modbus TCP с заданным интервалом
    и передающий считанные регистры процессору TelemetryProcessor для математического
    масштабирования и формирования среза телеметрии.
    """

    def __init__(
        self,
        devices: List[Any],
        event_bus: Optional[EventBus] = None,
        interval_seconds: float = 5.0,
        client_manager: Optional[ModbusClientManager] = None,
        processor: Optional[TelemetryProcessor] = None,
    ) -> None:
        """
        :param devices: Список конфигураций опрашиваемых Modbus TCP устройств (DeviceDTO или DeviceConfig).
        :param event_bus: Экземпляр шины событий (EventBus).
        :param interval_seconds: Периодичность опроса (строго 5.0 секунд по ТЗ).
        :param client_manager: Опциональный пул TCP-клиентов.
        :param processor: Процессор обработки и масштабирования полученных данных.
        """
        self.devices = list(devices)
        self.event_bus = event_bus or default_event_bus
        self.interval_seconds = float(interval_seconds)
        self.client_manager = client_manager or ModbusClientManager()
        self.processor = processor or TelemetryProcessor()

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
            logger.info(
                "ModbusPoller успешно запущен (интервал: %.1f с, устройств: %d)",
                self.interval_seconds,
                len(self.devices),
            )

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

    def update_devices(self, devices: List[Any]) -> None:
        """
        Горячее обновление списка опрашиваемых устройств в рантайме без перезапуска потока.
        """
        active_devices = [d for d in devices if getattr(d, "enabled", True)]
        active_ids = {d.device_id for d in active_devices}

        with self._lock:
            self.devices = active_devices
            self.client_manager.close_all()

            if self._last_snapshot and isinstance(self._last_snapshot.get("devices"), dict):
                updated_devices = {
                    dev_id: dev_data
                    for dev_id, dev_data in self._last_snapshot["devices"].items()
                    if dev_id in active_ids
                }
                updated_snapshot = self.processor.build_snapshot(
                    devices=updated_devices,
                    interval_seconds=self.interval_seconds,
                    timestamp=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                )
                self._last_snapshot = updated_snapshot
                self.event_bus.publish_telemetry(updated_snapshot, sender=self)

        logger.info("ModbusPoller обновил список активных устройств: %d шт.", len(active_devices))

    def _worker_loop(self) -> None:
        """Бесконечный цикл опроса с фиксированным интервалом."""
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
        Делегирует сборку структуры снимка процессору TelemetryProcessor.
        """
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        devices_payload: Dict[str, Any] = {}

        with self._lock:
            current_devices = list(self.devices)

        for dev in current_devices:
            if not getattr(dev, "enabled", True):
                continue
            dev_result = self._poll_single_device(dev, now_iso)
            devices_payload[dev.device_id] = dev_result

        return self.processor.build_snapshot(
            devices=devices_payload,
            interval_seconds=self.interval_seconds,
            timestamp=now_iso,
        )

    def _poll_single_device(self, dev: Any, timestamp: str) -> Dict[str, Any]:
        """
        Опрашивает каналы одного устройства по Modbus TCP.
        """
        tcp = getattr(dev, "tcp", None)
        host = tcp.host if tcp else "127.0.0.1"
        port = tcp.port if tcp else 502
        timeout_ms = getattr(tcp, "timeout_ms", 2000)

        # 1. Получение клиентского сетевого сокета
        try:
            client = self.client_manager.get_client(
                host=host,
                port=port,
                timeout_ms=timeout_ms,
            )
            if not client.connected:
                connected = client.connect()
                if not connected and not client.connected:
                    raise ConnectionError(f"Не удалось подключиться к {host}:{port}")
        except Exception as e:
            logger.warning("Сетевая ошибка подключения к устройству '%s' (%s:%d): %s", dev.device_id, host, port, e)
            self.client_manager.close_client(host, port)
            failed_channels = {
                ch.channel_id: self.processor.make_failure_channel(ch, timestamp)
                for ch in dev.channels
            }
            return self.processor.build_device_entry(dev, failed_channels, "COMM_ERROR", False)

        # 2. Сетевой опрос каждого канала
        has_channel_error = False
        success_channels = 0
        channels_result: Dict[str, Any] = {}

        for ch in dev.channels:
            try:
                ch_result = self._poll_channel(client, dev.slave_id, ch, timestamp)
                channels_result[ch.channel_id] = ch_result
                success_channels += 1
            except Exception as e:
                logger.error("Ошибка опроса канала '%s' устройства '%s': %s", ch.channel_id, dev.device_id, e)
                has_channel_error = True
                channels_result[ch.channel_id] = self.processor.make_failure_channel(ch, timestamp)

        # 3. При ошибке закрываем сокет для чистой повторной попытки на следующем такте
        if has_channel_error:
            self.client_manager.close_client(host, port)

        status, is_online = self.processor.determine_device_status(
            has_channel_error=has_channel_error,
            success_channels=success_channels,
            total_channels=len(dev.channels),
        )

        return self.processor.build_device_entry(dev, channels_result, status, is_online)

    def _poll_channel(self, client: Any, slave_id: int, ch: Any, timestamp: str) -> Dict[str, Any]:
        """
        Выполняет строго сетевое чтение регистров канала и передает сырые данные
        в TelemetryProcessor для декодирования и масштабирования.
        """
        ch_type = ch.type

        if ch_type == "DI":
            # Discrete Inputs (FC 02)
            rr = client.read_discrete_inputs(address=ch.address, count=1, device_id=slave_id)
            if rr.isError():
                raise IOError(f"Modbus error reading DI address {ch.address}: {rr}")
            raw_bit = 1 if rr.bits[0] else 0
            return self.processor.process_di(ch, raw_bit, timestamp)

        elif ch_type == "DO":
            # Coils (FC 01)
            rr = client.read_coils(address=ch.address, count=1, device_id=slave_id)
            if rr.isError():
                raise IOError(f"Modbus error reading Coil address {ch.address}: {rr}")
            raw_bit = 1 if rr.bits[0] else 0
            return self.processor.process_do(ch, raw_bit, timestamp)

        elif ch_type == "AI":
            # 1. Чтение сырого значения из Input Registers (FC 04)
            rr_raw = client.read_input_registers(address=ch.address, count=1, device_id=slave_id)
            if rr_raw.isError():
                raise IOError(f"Modbus error reading Input Register {ch.address}: {rr_raw}")
            raw_x = rr_raw.registers[0]

            # 2. Чтение регистров калибровочных коэффициентов k и b из Holding Registers (FC 03) при наличии адресов
            k_registers: Optional[List[int]] = None
            b_registers: Optional[List[int]] = None

            coefficients = getattr(ch, "coefficients", None)
            if coefficients:
                k_cfg = getattr(coefficients, "k", None)
                if k_cfg and getattr(k_cfg, "address", None) is not None:
                    rr_k = client.read_holding_registers(address=k_cfg.address, count=2, device_id=slave_id)
                    if not rr_k.isError() and len(rr_k.registers) >= 2:
                        k_registers = rr_k.registers

                b_cfg = getattr(coefficients, "b", None)
                if b_cfg and getattr(b_cfg, "address", None) is not None:
                    rr_b = client.read_holding_registers(address=b_cfg.address, count=2, device_id=slave_id)
                    if not rr_b.isError() and len(rr_b.registers) >= 2:
                        b_registers = rr_b.registers

            # 3. Делегирование математики и форматирования процессору
            return self.processor.process_ai(ch, raw_x, k_registers, b_registers, timestamp)

        raise ValueError(f"Неизвестный тип канала: {ch_type}")

    def _make_comm_failure_channel(self, ch: Any, timestamp: str) -> Dict[str, Any]:
        """Обратная совместимость: делегирует формирование канала-заглушки процессору."""
        return self.processor.make_failure_channel(ch, timestamp)

    def get_latest_snapshot(self) -> Optional[Dict[str, Any]]:
        """Возвращает последний собранный срез телеметрии."""
        with self._lock:
            return self._last_snapshot.copy() if self._last_snapshot else None
