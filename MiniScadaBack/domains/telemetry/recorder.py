"""
Асинхронный компонент сохранения истории телеметрии (TelemetryHistoryRecorder).
Реализует паттерн Observer:
- подписывается на события обновления телеметрии (EventBus / AsyncEventBus);
- извлекает точки каналов через TelemetryPointCreate.from_channel_payload;
- буферизирует точки в неблокирующей очереди;
- выполняет пакетную запись в БД раз в секунду или при заполнении батча через пул AsyncSession.
"""

from __future__ import annotations

import asyncio
import logging
import queue
import threading
import time
from typing import Any, Callable, Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from MiniScadaBack.domains.telemetry.models import TelemetryPointCreate
from MiniScadaBack.domains.telemetry.repository import TelemetryHistoryRepository

logger = logging.getLogger("MiniScadaBack.TelemetryHistoryRecorder")


class TelemetryHistoryRecorder:
    """
    Фоновый сервис-потребитель (Observer) для записи временных рядов телеметрии.
    Развязывает сетевой цикл опроса Modbus и дисковый I/O базы данных.
    """

    def __init__(
        self,
        session_factory: Callable[[], AsyncSession],
        event_bus: Optional[Any] = None,
        batch_size: int = 50,
        flush_interval_seconds: float = 1.0,
        max_queue_size: int = 10000,
    ) -> None:
        self.session_factory = session_factory
        self.event_bus = event_bus
        self.batch_size = max(1, batch_size)
        self.flush_interval_seconds = max(0.1, float(flush_interval_seconds))

        self._queue: queue.Queue[TelemetryPointCreate] = queue.Queue(maxsize=max_queue_size)
        self._is_running = False
        self._stop_event = threading.Event()
        self._worker_task: Optional[asyncio.Task] = None
        self._lock = threading.RLock()

    @property
    def is_running(self) -> bool:
        """Статус активности фонового воркера."""
        return self._is_running

    @property
    def queue_size(self) -> int:
        """Количество накопленных в очереди точек, ожидающих записи в БД."""
        return self._queue.qsize()

    async def start(self) -> None:
        """
        Запускает асинхронную корутину пакетного сброса и регистрирует слушателя в шине событий.
        """
        with self._lock:
            if self._is_running:
                return
            self._is_running = True
            self._stop_event.clear()

            # Запускаем асинхронную таску в текущем цикле событий
            loop = asyncio.get_running_loop()
            self._worker_task = loop.create_task(self._async_flush_loop(), name="TelemetryHistoryAsyncWorker")

            # Подписка на шину событий
            if self.event_bus and hasattr(self.event_bus, "subscribe_telemetry"):
                self.event_bus.subscribe_telemetry(self.on_telemetry_updated)

            logger.info(
                "TelemetryHistoryRecorder запущен (batch_size=%d, flush_interval=%.1fс)",
                self.batch_size,
                self.flush_interval_seconds,
            )

    async def stop(self) -> None:
        """
        Останавливает воркер, отписывается от шины событий и гарантированно сбрасывает остаток очереди.
        """
        with self._lock:
            if not self._is_running:
                return
            self._is_running = False
            self._stop_event.set()

            if self.event_bus and hasattr(self.event_bus, "unsubscribe_telemetry"):
                try:
                    self.event_bus.unsubscribe_telemetry(self.on_telemetry_updated)
                except Exception as e:
                    logger.debug("Ошибка при отписке от EventBus: %s", e)

        if self._worker_task and not self._worker_task.done():
            self._worker_task.cancel()
            try:
                await self._worker_task
            except asyncio.CancelledError:
                pass

        # Финальный сброс всех оставшихся в очереди точек
        await self.flush_all()
        logger.info("TelemetryHistoryRecorder остановлен, очередь сброшена в БД")

    def on_telemetry_updated(self, sender: Any = None, **kwargs: Any) -> None:
        """
        Слушатель паттерна Observer. Вызывается мгновенно при публикации нового среза телеметрии.
        Извлекает каналы и помещает точки в буфер.
        """
        payload = kwargs.get("data")
        if not isinstance(payload, dict):
            return

        snapshot_ts = payload.get("timestamp")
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
                point = TelemetryPointCreate.from_channel_payload(
                    device_id=dev_id,
                    ch_payload=ch_info,
                    default_timestamp=snapshot_ts,
                )
                if point is not None:
                    try:
                        self._queue.put_nowait(point)
                    except queue.Full:
                        logger.warning("Очередь сохранения истории телеметрии переполнена! Точка отброшена.")

    async def flush_batch(self) -> int:
        """
        Забирает до batch_size точек из очереди и атомарно записывает их в БД.
        """
        batch: List[TelemetryPointCreate] = []
        while len(batch) < self.batch_size and not self._queue.empty():
            try:
                batch.append(self._queue.get_nowait())
                self._queue.task_done()
            except queue.Empty:
                break

        if not batch:
            return 0

        return await self._write_batch(batch)

    async def flush_all(self) -> int:
        """
        Забирает абсолютно все оставшиеся точки из очереди и записывает их в БД.
        """
        total_inserted = 0
        while not self._queue.empty():
            batch: List[TelemetryPointCreate] = []
            while len(batch) < self.batch_size and not self._queue.empty():
                try:
                    batch.append(self._queue.get_nowait())
                    self._queue.task_done()
                except queue.Empty:
                    break
            if batch:
                inserted = await self._write_batch(batch)
                total_inserted += inserted

        return total_inserted

    async def _async_flush_loop(self) -> None:
        """
        Фоновый асинхронный цикл сброса батчей по таймеру и размеру очереди.
        """
        last_flush = time.monotonic()

        while not self._stop_event.is_set():
            try:
                now = time.monotonic()
                q_len = self._queue.qsize()

                if q_len >= self.batch_size or (q_len > 0 and (now - last_flush) >= self.flush_interval_seconds):
                    await self.flush_batch()
                    last_flush = time.monotonic()

                # Неблокирующее ожидание следующей проверки
                await asyncio.sleep(0.1)

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error("Ошибка в фоновом цикле TelemetryHistoryRecorder: %s", e, exc_info=True)
                await asyncio.sleep(1.0)

    async def _write_batch(self, batch: List[TelemetryPointCreate]) -> int:
        """
        Выполняет транзакционную запись пачки в БД через пул сессий.
        """
        try:
            async with self.session_factory() as session:
                repo = TelemetryHistoryRepository(session)
                count = await repo.save_batch(batch)
                await session.commit()
                logger.debug("Сохранено %d точек телеметрии в базу данных", count)
                return count
        except Exception as e:
            logger.error("Ошибка записи пакета телеметрии в базу данных: %s", e)
            return 0
