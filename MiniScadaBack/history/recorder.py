"""
Компонент сохранения истории телеметрии (TelemetryHistoryRecorder).
Реализует паттерн Observer: подписывается на EventBus (событие telemetry_updated),
извлекает срезы каналов и выполняет пакетную асинхронную запись в базу данных
через неблокирующую очередь, не задерживая цикл опроса ModbusPoller.
"""

from __future__ import annotations

import logging
import queue
import threading
import time
from typing import Any, Dict, List, Optional

from MiniScadaBack.events.bus import EventBus
from MiniScadaBack.history.models import DataPointDTO
from MiniScadaBack.history.repository import BaseHistoryRepository

logger = logging.getLogger("MiniScadaBack.HistoryRecorder")


class TelemetryHistoryRecorder:
    """
    Наблюдатель (Observer) за событиями обновления телеметрии.
    """

    def __init__(
        self,
        repository: BaseHistoryRepository,
        event_bus: EventBus,
        batch_size: int = 50,
        flush_interval_seconds: float = 1.0,
    ) -> None:
        self.repository = repository
        self.event_bus = event_bus
        self.batch_size = max(1, batch_size)
        self.flush_interval_seconds = max(0.1, float(flush_interval_seconds))

        self._queue: queue.Queue[DataPointDTO] = queue.Queue(maxsize=10000)
        self._stop_event = threading.Event()
        self._worker_thread: Optional[threading.Thread] = None
        self._is_running = False
        self._lock = threading.RLock()

    @property
    def is_running(self) -> bool:
        return self._is_running

    def start(self) -> None:
        """Запускает рабочий поток пакетной записи и подписывается на EventBus."""
        with self._lock:
            if self._is_running:
                return
            self._stop_event.clear()
            self._is_running = True

            # Запуск фонового воркера сброса буфера в БД
            self._worker_thread = threading.Thread(
                target=self._flush_loop,
                name="TelemetryHistoryFlushWorker",
                daemon=True,
            )
            self._worker_thread.start()

            # Подписка на поток телеметрии (Observer)
            self.event_bus.subscribe_telemetry(self.on_telemetry_updated)
            logger.info(
                "TelemetryHistoryRecorder успешно запущен (batch_size=%d, flush_interval=%.1fs)",
                self.batch_size,
                self.flush_interval_seconds,
            )

    def stop(self, timeout: float = 2.0) -> None:
        """Отписывается от событий, дозаписывает остаток очереди и останавливает поток."""
        with self._lock:
            if not self._is_running:
                return
            self._is_running = False

            # Отписываемся от событий шины
            try:
                self.event_bus.unsubscribe_telemetry(self.on_telemetry_updated)
            except Exception as err:
                logger.warning("Ошибка при отписке TelemetryHistoryRecorder от EventBus: %s", err)

            self._stop_event.set()

        if self._worker_thread and self._worker_thread.is_alive():
            self._worker_thread.join(timeout=timeout)

        # Финальный сброс оставшихся в очереди точек
        self._flush_pending_batch()
        logger.info("TelemetryHistoryRecorder остановлен")

    def on_telemetry_updated(self, sender: Any = None, **kwargs: Any) -> None:
        """
        Колбэк-слушатель паттерна Observer, вызываемый EventBus при появлении нового среза.
        Работает быстро: парсит точки каналов и помещает их в неблокирующую очередь.
        """
        payload = kwargs.get("data")
        if not isinstance(payload, dict):
            return

        snapshot_timestamp = payload.get("timestamp")
        devices_dict = payload.get("devices")
        if not isinstance(devices_dict, dict):
            return

        for dev_id, dev_data in devices_dict.items():
            if not isinstance(dev_data, dict):
                continue
            channels_dict = dev_data.get("channels")
            if not isinstance(channels_dict, dict):
                continue

            for ch_id, ch_info in channels_dict.items():
                if not isinstance(ch_info, dict):
                    continue
                point = DataPointDTO.from_channel_payload(
                    device_id=dev_id,
                    ch_payload=ch_info,
                    default_timestamp=snapshot_timestamp,
                )
                if point is not None:
                    try:
                        self._queue.put_nowait(point)
                    except queue.Full:
                        logger.warning("Очередь сохранения истории телеметрии переполнена! Точка отброшена.")

    def _flush_loop(self) -> None:
        """Фоновый цикл накопления и пакетного сохранения в БД."""
        batch: List[DataPointDTO] = []
        last_flush = time.monotonic()

        while not self._stop_event.is_set():
            timeout = max(0.05, self.flush_interval_seconds - (time.monotonic() - last_flush))
            try:
                point = self._queue.get(timeout=timeout)
                batch.append(point)
                self._queue.task_done()
            except queue.Empty:
                pass

            now = time.monotonic()
            if len(batch) >= self.batch_size or (batch and (now - last_flush) >= self.flush_interval_seconds):
                self._write_batch(batch)
                batch.clear()
                last_flush = now

        # Завершающий сброс накопленного пакета
        if batch:
            self._write_batch(batch)

    def _flush_pending_batch(self) -> None:
        """Выгружает все остающиеся в очереди записи."""
        batch: List[DataPointDTO] = []
        while not self._queue.empty():
            try:
                batch.append(self._queue.get_nowait())
                self._queue.task_done()
            except queue.Empty:
                break
        if batch:
            self._write_batch(batch)

    def _write_batch(self, batch: List[DataPointDTO]) -> None:
        try:
            self.repository.save_batch(batch)
        except Exception as err:
            logger.error("Ошибка при сохранении пакета точек телеметрии в БД: %s", err)
