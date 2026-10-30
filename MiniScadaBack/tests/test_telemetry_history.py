"""
Unit и интеграционные тесты для подсистемы истории телеметрии (Time-Series):
- DataPointDTO сериализация и парсинг;
- DatabaseHistoryRepository (SQLite / scada_channel_telemetry_history);
- TelemetryHistoryRecorder (Паттерн Observer через EventBus);
- REST API эндпоинт GET /api/telemetry/history.
"""

from __future__ import annotations

import datetime
import time
import unittest

from MiniScadaBack.app import create_app
from MiniScadaBack.config import AppConfig
from MiniScadaBack.events.bus import EventBus
from MiniScadaBack.history.models import DataPointDTO
from MiniScadaBack.history.recorder import TelemetryHistoryRecorder
from MiniScadaBack.history.repository import DatabaseHistoryRepository


class TestHistoryModelsAndRepository(unittest.TestCase):
    """Тестирование DTO и репозитория временных рядов."""

    def setUp(self) -> None:
        self.repo = DatabaseHistoryRepository(":memory:")

    def test_datapoint_dto_from_channel_payload(self) -> None:
        raw_ch = {
            "channel_id": "ai_pressure",
            "type": "AI",
            "raw_value": 2048,
            "value": 4.52,
            "quality": "GOOD",
            "unit": "bar",
            "timestamp": "2026-10-30T10:00:00Z",
        }
        pt = DataPointDTO.from_channel_payload("dev_01", raw_ch)
        self.assertIsNotNone(pt)
        assert pt is not None
        self.assertEqual(pt.device_id, "dev_01")
        self.assertEqual(pt.channel_id, "ai_pressure")
        self.assertEqual(pt.channel_type, "AI")
        self.assertEqual(pt.raw_value, 2048.0)
        self.assertEqual(pt.eng_value, 4.52)
        self.assertEqual(pt.quality, "GOOD")
        self.assertEqual(pt.unit, "bar")

    def test_datapoint_dto_boolean_value(self) -> None:
        raw_ch = {
            "channel_id": "di_run",
            "type": "DI",
            "raw_value": 1,
            "value": True,
            "quality": "GOOD",
        }
        pt = DataPointDTO.from_channel_payload("dev_01", raw_ch, default_timestamp="2026-10-30T10:00:00Z")
        self.assertIsNotNone(pt)
        assert pt is not None
        self.assertEqual(pt.eng_value, 1.0)

    def test_save_batch_and_query_history(self) -> None:
        pts = [
            DataPointDTO(
                recorded_at="2026-10-30T10:00:00Z",
                device_id="dev_01",
                channel_id="ch_temp",
                channel_type="AI",
                raw_value=100.0,
                eng_value=25.0,
                quality="GOOD",
                unit="°C",
            ),
            DataPointDTO(
                recorded_at="2026-10-30T10:00:05Z",
                device_id="dev_01",
                channel_id="ch_temp",
                channel_type="AI",
                raw_value=105.0,
                eng_value=26.2,
                quality="GOOD",
                unit="°C",
            ),
            DataPointDTO(
                recorded_at="2026-10-30T10:00:10Z",
                device_id="dev_02",
                channel_id="ch_pressure",
                channel_type="AI",
                raw_value=2000.0,
                eng_value=5.0,
                quality="GOOD",
                unit="bar",
            ),
        ]
        inserted = self.repo.save_batch(pts)
        self.assertEqual(inserted, 3)
        self.assertEqual(self.repo.count_records(), 3)

        # Выборка по конкретному каналу
        res_temp = self.repo.query_history(device_id="dev_01", channel_id="ch_temp")
        self.assertEqual(len(res_temp), 2)
        # Сортировка DESC (новые первые)
        self.assertEqual(res_temp[0].recorded_at, "2026-10-30T10:00:05Z")
        self.assertEqual(res_temp[1].recorded_at, "2026-10-30T10:00:00Z")

        # Выборка по временному окну
        res_window = self.repo.query_history(
            from_time="2026-10-30T10:00:02Z",
            to_time="2026-10-30T10:00:08Z",
        )
        self.assertEqual(len(res_window), 1)
        self.assertEqual(res_window[0].channel_id, "ch_temp")

        # Очистка
        cleared = self.repo.clear_history()
        self.assertEqual(cleared, 3)
        self.assertEqual(self.repo.count_records(), 0)


class TestTelemetryHistoryRecorder(unittest.TestCase):
    """Тестирование паттерна Observer в TelemetryHistoryRecorder."""

    def setUp(self) -> None:
        self.bus = EventBus("test_history_bus")
        self.repo = DatabaseHistoryRepository(":memory:")
        self.recorder = TelemetryHistoryRecorder(
            repository=self.repo,
            event_bus=self.bus,
            batch_size=2,
            flush_interval_seconds=0.1,
        )

    def tearDown(self) -> None:
        if self.recorder.is_running:
            self.recorder.stop()

    def test_recorder_observes_event_bus_and_writes_to_db(self) -> None:
        self.recorder.start()
        self.assertTrue(self.recorder.is_running)

        snapshot = {
            "timestamp": "2026-10-30T11:00:00Z",
            "devices": {
                "pump_01": {
                    "status": "ONLINE",
                    "channels": {
                        "pressure": {
                            "channel_id": "pressure",
                            "type": "AI",
                            "raw_value": 500,
                            "value": 2.5,
                            "quality": "GOOD",
                            "unit": "bar",
                        },
                        "state": {
                            "channel_id": "state",
                            "type": "DI",
                            "raw_value": 1,
                            "value": True,
                            "quality": "GOOD",
                        },
                    },
                }
            },
        }

        # Публикуем событие через EventBus (Publisher)
        self.bus.publish_telemetry(snapshot)

        # Ожидаем срабатывания сброса пакета (0.1с + запас)
        time.sleep(0.3)

        records = self.repo.query_history()
        self.assertEqual(len(records), 2)
        ch_ids = {r.channel_id for r in records}
        self.assertIn("pressure", ch_ids)
        self.assertIn("state", ch_ids)

        self.recorder.stop()
        self.assertFalse(self.recorder.is_running)


class TestTelemetryHistoryApi(unittest.TestCase):
    """Тестирование REST API эндпоинта истории телеметрии."""

    def setUp(self) -> None:
        self.bus = EventBus("test_api_bus")
        self.repo = DatabaseHistoryRepository(":memory:")
        self.recorder = TelemetryHistoryRecorder(
            repository=self.repo,
            event_bus=self.bus,
            batch_size=1,
            flush_interval_seconds=0.05,
        )
        self.app = create_app(
            config=AppConfig(),
            start_poller=False,
            event_bus=self.bus,
            history_recorder=self.recorder,
        )
        self.app.testing = True
        self.client = self.app.test_client()

    def test_get_history_empty_and_populated(self) -> None:
        # 1. Пустая история
        resp = self.client.get("/api/telemetry/history")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["count"], 0)
        self.assertEqual(data["points"], [])

        # 2. Добавляем точки напрямую в репозиторий
        self.repo.save_batch([
            DataPointDTO(
                recorded_at="2026-10-30T12:00:00Z",
                device_id="boiler_1",
                channel_id="temp_out",
                channel_type="AI",
                raw_value=1200.0,
                eng_value=85.5,
                quality="GOOD",
                unit="°C",
            ),
            DataPointDTO(
                recorded_at="2026-10-30T12:01:00Z",
                device_id="boiler_1",
                channel_id="temp_out",
                channel_type="AI",
                raw_value=1210.0,
                eng_value=86.2,
                quality="GOOD",
                unit="°C",
            ),
        ])

        # 3. Запрос с фильтрацией по device_id и channel_id
        resp2 = self.client.get("/api/telemetry/history?device_id=boiler_1&channel_id=temp_out")
        self.assertEqual(resp2.status_code, 200)
        data2 = resp2.get_json()
        self.assertEqual(data2["count"], 2)
        self.assertEqual(data2["device_id"], "boiler_1")
        self.assertEqual(data2["channel_id"], "temp_out")
        self.assertEqual(data2["points"][0]["eng_value"], 86.2)


if __name__ == "__main__":
    unittest.main()
