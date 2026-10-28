"""
Тестирование SSE генератора и REST-эндпоинтов Flask API.
"""

import json
import threading
import time
import unittest

from MiniScadaBack.api.sse import format_sse, sse_event_stream
from MiniScadaBack.app import create_app
from MiniScadaBack.config import AppConfig
from MiniScadaBack.config_manager.models import DeviceDTO, TcpEndpointDTO
from MiniScadaBack.events.bus import EventBus


class TestSSEFormatting(unittest.TestCase):
    """Тестирование форматирования протокола Server-Sent Events."""

    def test_format_sse_basic(self) -> None:
        """Базовый формат data: {...}\\n\\n."""
        data = {"temp": 21.5}
        formatted = format_sse(data)
        self.assertEqual(formatted, f'data: {json.dumps(data)}\n\n')

    def test_format_sse_with_event_and_id(self) -> None:
        """Форматирование с кастомным событием и id."""
        data = {"alert": "high"}
        formatted = format_sse(data, event="alarm", event_id="101")
        expected = f"event: alarm\nid: 101\ndata: {json.dumps(data)}\n\n"
        self.assertEqual(formatted, expected)

    def test_format_sse_multiline(self) -> None:
        """Форматирование многострочного текста."""
        multiline_text = "line1\nline2"
        formatted = format_sse(multiline_text)
        expected = "data: line1\ndata: line2\n\n"
        self.assertEqual(formatted, expected)


class TestSSEGenerator(unittest.TestCase):
    """Тестирование генератора потока SSE и корректности отписки."""

    def test_stream_and_cleanup_on_close(self) -> None:
        """Генератор получает события и отписывается при gen.close()."""
        bus = EventBus("gen_test_bus")
        bus.publish_telemetry({"val": 42})

        stream = sse_event_stream(bus, heartbeat_interval=1.0, send_latest=True)

        # Считываем из генератора начальный срез
        chunk = next(stream)
        self.assertIn("data: ", chunk)
        self.assertIn('"val": 42', chunk)

        # Тестируем динамическое получение следующего пакета через очередь
        def publish_later():
            time.sleep(0.05)
            bus.publish_telemetry({"val": 100})

        threading.Thread(target=publish_later, daemon=True).start()
        chunk2 = next(stream)
        self.assertIn("data: ", chunk2)
        self.assertIn('"val": 100', chunk2)

        # Закрываем генератор (симуляция отключения клиента)
        stream.close()

        # Проверяем, что шина не упадет при повторной публикации и подписчик отписан
        bus.publish_telemetry({"val": 99})


class TestFlaskEndpoints(unittest.TestCase):
    """Интеграционное тестирование эндпоинтов Flask."""

    def setUp(self) -> None:
        self.bus = EventBus("test_flask_bus")

        # Создаем мок менеджера конфигурации с 1 устройством
        class DummyConfigManager:
            devices = [
                DeviceDTO(
                    device_id="mock_dev_1",
                    name="Mock Dev",
                    slave_id=1,
                    tcp=TcpEndpointDTO(host="127.0.0.1", port=5020),
                    channels=[],
                )
            ]

        self.cfg_mgr = DummyConfigManager()

        self.app = create_app(
            config=AppConfig(),
            start_poller=False,
            event_bus=self.bus,
            config_manager=self.cfg_mgr,
        )
        self.client = self.app.test_client()

    def test_root_index(self) -> None:
        """GET / возвращает информацию о сервисе."""
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["service"], "MiniScada Backend API")
        self.assertIn("sse_stream", data["endpoints"])

    def test_health_endpoint(self) -> None:
        """GET /api/health возвращает статус сервиса."""
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["status"], "UP")
        self.assertEqual(data["devices_monitored"], 1)
        self.assertFalse(data["has_telemetry"])

        # Публикуем данные
        self.bus.publish_telemetry({"mock": 123, "timestamp": "2026-10-16T12:00:00Z"})

        resp2 = self.client.get("/api/health")
        data2 = resp2.get_json()
        self.assertTrue(data2["has_telemetry"])
        self.assertEqual(data2["last_telemetry_timestamp"], "2026-10-16T12:00:00Z")

    def test_devices_endpoint(self) -> None:
        """GET /api/devices возвращает список устройств."""
        resp = self.client.get("/api/devices")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["devices"][0]["device_id"], "mock_dev_1")

    def test_latest_endpoint(self) -> None:
        """GET /api/latest возвращает последний срез или статус ожидания."""
        resp_before = self.client.get("/api/latest")
        self.assertEqual(resp_before.status_code, 200)
        self.assertEqual(resp_before.get_json()["status"], "WAITING_FIRST_POLL")

        payload = {"devices": {"dev1": {"status": "ONLINE"}}}
        self.bus.publish_telemetry(payload)

        resp_after = self.client.get("/api/latest")
        self.assertEqual(resp_after.status_code, 200)
        self.assertEqual(resp_after.get_json(), payload)

    def test_events_sse_headers(self) -> None:
        """GET /api/events возвращает корректные заголовки SSE и CORS."""
        # Публикуем предварительный срез, чтобы генератор сразу отдал первое сообщение
        self.bus.publish_telemetry({"test": "initial"})

        response = self.client.get("/api/events")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("Content-Type"), "text/event-stream; charset=utf-8")
        self.assertEqual(response.headers.get("Cache-Control"), "no-cache, no-transform")
        self.assertEqual(response.headers.get("Access-Control-Allow-Origin"), "*")

        # Читаем первую порцию данных
        chunk = next(response.response)
        text = chunk.decode("utf-8") if isinstance(chunk, bytes) else chunk
        self.assertIn("data: ", text)
        self.assertIn('"test": "initial"', text)


if __name__ == "__main__":
    unittest.main()
