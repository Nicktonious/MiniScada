"""
Сквозной интеграционный тест (End-to-End):
Запуск эмулятора Modbus TCP серверов (ModbusSlaveEmu),
опрос устройств через ModbusPoller, передача через EventBus
и трансляция в SSE эндпоинт Flask.
"""

import asyncio
import pathlib
import time
import unittest

from fastapi.testclient import TestClient

from MiniScadaBack.config import AppConfig
from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.dependencies import get_event_bus, set_runtime_poller
from MiniScadaBack.events.bus import EventBus
from MiniScadaBack.fastapi_app import create_fastapi_app
from MiniScadaBack.poller.poller import ModbusPoller
from ModbusSlaveEmu import ModbusSlaveManager


class TestEndToEndLive(unittest.TestCase):
    """Сквозное тестирование бэкенда в связке с реальным TCP-эмулятором."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.project_root = pathlib.Path(__file__).resolve().parent.parent.parent
        cls.devices_dir = cls.project_root / "Common" / "devices"

        # 1. Запуск эмулятора Modbus TCP на порту 5020 (обслуживает Slave 1, 2, 3)
        cls.manager = ModbusSlaveManager(config_dir=cls.devices_dir, update_interval_ms=100)
        cls.bridge = cls.manager.bridge(auto_start=True)

        # Даем время слушателю Modbus TCP на привязку сокета
        time.sleep(0.5)

    @classmethod
    def tearDownClass(cls) -> None:
        # Корректно останавливаем эмулятор
        if hasattr(cls, "bridge") and cls.bridge:
            cls.bridge.Stop()

    def test_live_polling_and_sse_pipeline(self) -> None:
        """Проверка полного цикла: Modbus TCP -> Poller -> EventBus -> Flask SSE."""
        # 1. Загрузка конфигурации через ConfigManager
        cfg_mgr = ConfigManager(self.devices_dir)
        self.assertEqual(len(cfg_mgr.devices), 3)

        # 2. Инициализация шины событий
        bus = EventBus("live_e2e_bus")

        # 3. Инициализация и запуск ModbusPoller
        poller = ModbusPoller(
            devices=cfg_mgr.devices,
            event_bus=bus,
            interval_seconds=1.0,
        )

        # Выполняем один живой сетевой такт опроса
        snapshot = poller.poll_cycle()
        self.assertIn("devices", snapshot)
        devices = snapshot["devices"]

        # Проверяем Combo модуль (Slave 1)
        self.assertIn("io_module_combo_01", devices)
        combo = devices["io_module_combo_01"]
        self.assertEqual(combo["status"], "ONLINE")
        self.assertEqual(combo["slave_id"], 1)

        combo_channels = combo["channels"]
        # DI
        self.assertIn("di_pump_run_status", combo_channels)
        self.assertEqual(combo_channels["di_pump_run_status"]["quality"], "GOOD")
        self.assertIsInstance(combo_channels["di_pump_run_status"]["value"], bool)

        # DO
        self.assertIn("do_pump_start_relay", combo_channels)
        self.assertEqual(combo_channels["do_pump_start_relay"]["quality"], "GOOD")
        self.assertIsInstance(combo_channels["do_pump_start_relay"]["value"], bool)

        # AI (Давление с расчетом y = kx + b)
        self.assertIn("ai_pipe_pressure", combo_channels)
        ai_p = combo_channels["ai_pipe_pressure"]
        self.assertEqual(ai_p["quality"], "GOOD")
        self.assertEqual(ai_p["unit"], "bar")
        self.assertIsInstance(ai_p["value"], (float, int))
        self.assertIsNotNone(ai_p["raw_value"])
        # Проверяем формулу масштабирования: y = k * raw_value + b
        expected_y = round(ai_p["k"] * ai_p["raw_value"] + ai_p["b"], 4)
        self.assertAlmostEqual(ai_p["value"], expected_y, places=3)

        # Проверяем Модуль температур (Slave 2)
        self.assertIn("temp_module_02", devices)
        temp_dev = devices["temp_module_02"]
        self.assertEqual(temp_dev["status"], "ONLINE")
        self.assertIn("ai_temp_inlet", temp_dev["channels"])
        self.assertEqual(temp_dev["channels"]["ai_temp_inlet"]["quality"], "GOOD")

        # Проверяем Модуль насосов (Slave 3)
        self.assertIn("pump_ctrl_module_03", devices)
        pump_dev = devices["pump_ctrl_module_03"]
        self.assertEqual(pump_dev["status"], "ONLINE")
        self.assertIn("di_pump1_ready", pump_dev["channels"])

        # 4. Проверка FastAPI приложения и эндпоинтов
        fastapi_app = create_fastapi_app()
        fastapi_app.dependency_overrides[get_event_bus] = lambda: bus
        set_runtime_poller(poller)
        client = TestClient(fastapi_app)

        # Публикуем срез в шину
        bus.publish_telemetry(snapshot)

        # Тест GET /api/latest
        latest_resp = client.get("/api/latest")
        self.assertEqual(latest_resp.status_code, 200)
        latest_json = latest_resp.json()
        self.assertIn("devices", latest_json)
        self.assertEqual(latest_json["devices"]["io_module_combo_01"]["status"], "ONLINE")

        # Тест GET /api/health
        health_resp = client.get("/api/health")
        self.assertEqual(health_resp.status_code, 200)
        health_data = health_resp.json()
        self.assertEqual(health_data["status"], "UP")
        self.assertEqual(health_data["devices_monitored"], 3)
        self.assertTrue(health_data["has_telemetry"])

        # 5. Тест потока SSE
        with client.stream("GET", "/api/events") as sse_stream:
            self.assertEqual(sse_stream.status_code, 200)
            chunk = next(sse_stream.iter_text())
            self.assertIn("data: ", chunk)
            self.assertIn("io_module_combo_01", chunk)
            self.assertIn("ONLINE", chunk)


if __name__ == "__main__":
    unittest.main()
