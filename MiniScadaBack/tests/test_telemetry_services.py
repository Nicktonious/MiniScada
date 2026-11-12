"""
Unit-тесты для TelemetryQueryService и TelemetryHistoryRecorder.
"""

from __future__ import annotations

import asyncio
import datetime
import unittest
from unittest.mock import MagicMock

from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel.ext.asyncio.session import AsyncSession

from MiniScadaBack.database.session import init_db
from MiniScadaBack.domains.telemetry import (
    TelemetryFilter,
    TelemetryHistoryRecorder,
    TelemetryHistoryRepository,
    TelemetryPointCreate,
    TelemetryQueryService,
)


class TestTelemetryServices(unittest.IsolatedAsyncioTestCase):
    """Тестирование TelemetryQueryService и TelemetryHistoryRecorder."""

    async def asyncSetUp(self) -> None:
        self.engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
        await init_db(self.engine)

        def session_factory() -> AsyncSession:
            return AsyncSession(self.engine)

        self.session_factory = session_factory
        self.session = session_factory()
        self.repo = TelemetryHistoryRepository(self.session)
        self.query_service = TelemetryQueryService(self.repo)

    async def asyncTearDown(self) -> None:
        await self.session.close()
        await self.engine.dispose()

    async def test_telemetry_query_service_empty(self) -> None:
        """Тест запроса истории и статистики на пустой базе."""
        res = await self.query_service.query_history(TelemetryFilter(device_id="dev1"))
        self.assertEqual(res.count, 0)
        self.assertEqual(len(res.points), 0)

        stats = await self.query_service.get_channel_statistics("dev1", "ch1")
        self.assertEqual(stats["count"], 0)
        self.assertIsNone(stats["min"])
        self.assertIsNone(stats["max"])
        self.assertIsNone(stats["avg"])

    async def test_telemetry_query_service_with_data_and_decimation(self) -> None:
        """Тест запроса истории с фильтрацией и прореживанием (даунсэмплинг)."""
        now = datetime.datetime.now(datetime.timezone.utc)
        points = []
        for i in range(100):
            ts = now + datetime.timedelta(seconds=i)
            points.append(
                TelemetryPointCreate(
                    recorded_at=ts,
                    device_id="dev1",
                    channel_id="temp",
                    channel_type="AI",
                    raw_value=float(i),
                    eng_value=float(i * 2),
                    quality="GOOD",
                    unit="°C",
                )
            )

        # Добавим точку другого канала
        points.append(
            TelemetryPointCreate(
                recorded_at=now,
                device_id="dev1",
                channel_id="pressure",
                channel_type="AI",
                raw_value=10.0,
                eng_value=10.0,
                quality="GOOD",
            )
        )

        await self.repo.save_batch(points)
        await self.session.commit()

        # Запрос по фильтру channel_id="temp" (сортировка по убыванию времени: свежие точки первыми)
        res = await self.query_service.query_history(
            TelemetryFilter(device_id="dev1", channel_id="temp", limit=200)
        )
        self.assertEqual(res.count, 100)
        self.assertEqual(res.points[0].eng_value, 198.0)
        self.assertEqual(res.points[-1].eng_value, 0.0)

        # Тест прореживания (downsample_limit = 10)
        res_downsampled = await self.query_service.query_history(
            TelemetryFilter(device_id="dev1", channel_id="temp", limit=200),
            downsample_limit=10,
        )
        self.assertEqual(res_downsampled.count, 10)
        self.assertEqual(len(res_downsampled.points), 10)
        # Граничные отсчеты должны сохраняться
        self.assertEqual(res_downsampled.points[0].eng_value, 198.0)
        self.assertEqual(res_downsampled.points[-1].eng_value, 0.0)

        # Тест статистики
        stats = await self.query_service.get_channel_statistics("dev1", "temp")
        self.assertEqual(stats["count"], 100)
        self.assertEqual(stats["min"], 0.0)
        self.assertEqual(stats["max"], 198.0)
        self.assertEqual(stats["avg"], 99.0)

    async def test_telemetry_history_recorder_observer_and_flush(self) -> None:
        """Тест Observer и пакетного сброса TelemetryHistoryRecorder."""
        mock_event_bus = MagicMock()
        recorder = TelemetryHistoryRecorder(
            session_factory=self.session_factory,
            event_bus=mock_event_bus,
            batch_size=10,
            flush_interval_seconds=0.2,
        )

        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        payload = {
            "timestamp": now_str,
            "devices": {
                "sensor_node_1": {
                    "channels": {
                        "temperature": {
                            "channel_id": "temperature",
                            "type": "AI",
                            "raw_value": 250,
                            "value": 25.0,
                            "quality": "GOOD",
                            "unit": "°C",
                        },
                        "relay_state": {
                            "channel_id": "relay_state",
                            "type": "DO",
                            "raw_value": 1,
                            "value": 1,
                            "quality": "GOOD",
                        },
                    }
                }
            },
        }

        # Прием телеметрии через обработчик Observer
        recorder.on_telemetry_updated(data=payload)
        self.assertEqual(recorder.queue_size, 2)

        # Ручной сброс батча
        saved = await recorder.flush_batch()
        self.assertEqual(saved, 2)
        self.assertEqual(recorder.queue_size, 0)

        # Проверяем в БД через сессию
        async with self.session_factory() as session:
            repo = TelemetryHistoryRepository(session)
            qs = TelemetryQueryService(repo)
            res = await qs.query_history(TelemetryFilter(device_id="sensor_node_1"))
            self.assertEqual(res.count, 2)
            temp_point = next((p for p in res.points if p.channel_id == "temperature"), None)
            self.assertIsNotNone(temp_point)
            self.assertEqual(temp_point.eng_value, 25.0)
            self.assertEqual(temp_point.unit, "°C")

    async def test_telemetry_history_recorder_lifecycle(self) -> None:
        """Тест запуска и остановки фонового цикла TelemetryHistoryRecorder."""
        mock_event_bus = MagicMock()
        recorder = TelemetryHistoryRecorder(
            session_factory=self.session_factory,
            event_bus=mock_event_bus,
            batch_size=5,
            flush_interval_seconds=0.1,
        )

        await recorder.start()
        self.assertTrue(recorder.is_running)
        mock_event_bus.subscribe_telemetry.assert_called_once_with(recorder.on_telemetry_updated)

        # Отправляем 3 точки
        now_str = datetime.datetime.now(datetime.timezone.utc).isoformat()
        for i in range(3):
            payload = {
                "timestamp": now_str,
                "devices": {
                    "dev_loop": {
                        "channels": {
                            f"ch_{i}": {
                                "channel_id": f"ch_{i}",
                                "type": "AI",
                                "raw_value": i,
                                "value": float(i),
                                "quality": "GOOD",
                            }
                        }
                    }
                },
            }
            recorder.on_telemetry_updated(data=payload)

        # Ждем таймера flush_interval_seconds
        await asyncio.sleep(0.3)
        self.assertEqual(recorder.queue_size, 0)

        # Останавливаем рекордер
        await recorder.stop()
        self.assertFalse(recorder.is_running)
        mock_event_bus.unsubscribe_telemetry.assert_called_once_with(recorder.on_telemetry_updated)

        # Проверяем сохранение в БД
        async with self.session_factory() as session:
            repo = TelemetryHistoryRepository(session)
            qs = TelemetryQueryService(repo)
            res = await qs.query_history(TelemetryFilter(device_id="dev_loop"))
            self.assertEqual(res.count, 3)


if __name__ == "__main__":
    unittest.main()
