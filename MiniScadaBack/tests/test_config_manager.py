"""
Unit-тесты для компонента ConfigManager.
"""

import json
import pathlib
import tempfile
import unittest

from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.config_manager.models import DeviceDTO


class TestConfigManager(unittest.TestCase):
    """Тестирование загрузки, валидации и фильтрации конфигураций устройств."""

    def setUp(self) -> None:
        self.project_root = pathlib.Path(__file__).resolve().parent.parent.parent
        self.devices_dir = self.project_root / "Common" / "devices"
        self.single_config = self.project_root / "Common" / "device_config.example.json"

    def test_load_from_devices_directory(self) -> None:
        """Проверка загрузки всех Modbus TCP устройств из каталога Common/devices."""
        if not self.devices_dir.exists():
            self.skipTest(f"Каталог не найден: {self.devices_dir}")

        mgr = ConfigManager(self.devices_dir)
        self.assertGreaterEqual(len(mgr.devices), 3)

        device_ids = {d.device_id for d in mgr.devices}
        self.assertIn("io_module_combo_01", device_ids)
        self.assertIn("temp_module_02", device_ids)
        self.assertIn("pump_ctrl_module_03", device_ids)

        for dev in mgr.devices:
            self.assertIsInstance(dev, DeviceDTO)
            self.assertTrue(dev.tcp.host)
            self.assertGreater(dev.tcp.port, 0)
            self.assertGreater(len(dev.channels), 0)

    def test_load_single_example_file(self) -> None:
        """Проверка загрузки одиночного файла конфигурации."""
        if not self.single_config.exists():
            self.skipTest(f"Файл не найден: {self.single_config}")

        mgr = ConfigManager(self.single_config)
        self.assertEqual(len(mgr.devices), 1)
        dev = mgr.devices[0]
        self.assertEqual(dev.device_id, "io_module_combo_01")
        self.assertEqual(dev.tcp.host, "127.0.0.1")
        self.assertEqual(dev.tcp.port, 5020)
        self.assertEqual(dev.slave_id, 1)

        # Проверка канала AI и коэффициентов k/b
        ai_channels = [c for c in dev.channels if c.type == "AI"]
        self.assertEqual(len(ai_channels), 1)
        ai = ai_channels[0]
        self.assertEqual(ai.channel_id, "ai_pipe_pressure")
        self.assertIsNotNone(ai.coefficients)
        self.assertEqual(ai.coefficients.k.address, 100)
        self.assertEqual(ai.coefficients.b.address, 102)

    def test_filter_non_tcp_devices(self) -> None:
        """Проверка фильтрации: устройства не-TCP (например RTU) должны отсеиваться."""
        mixed_configs = [
            {
                "device_id": "tcp_device_1",
                "name": "TCP Device",
                "slave_id": 1,
                "connection": {
                    "type": "tcp",
                    "host": "192.168.1.10",
                    "port": 502,
                },
                "channels": [],
            },
            {
                "device_id": "rtu_device_2",
                "name": "RTU Device",
                "slave_id": 2,
                "connection": {
                    "type": "rtu",
                    "serial_port": "/dev/ttyUSB0",
                    "baudrate": 9600,
                },
                "channels": [],
            },
        ]

        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_path = pathlib.Path(tmp_dir)
            with open(tmp_path / "mixed.json", "w", encoding="utf-8") as f:
                json.dump(mixed_configs, f)

            mgr = ConfigManager(tmp_path)
            self.assertEqual(len(mgr.devices), 1)
            self.assertEqual(mgr.devices[0].device_id, "tcp_device_1")

    def test_file_not_found(self) -> None:
        """Проверка реакции на несуществующий путь."""
        with self.assertRaises(FileNotFoundError):
            ConfigManager("/non/existent/path/config.json")

    def test_invalid_json(self) -> None:
        """Проверка реакции на невалидный JSON."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            bad_file = pathlib.Path(tmp_dir) / "bad.json"
            bad_file.write_text("{ not valid json", encoding="utf-8")

            with self.assertRaises(ValueError):
                ConfigManager(bad_file)


if __name__ == "__main__":
    unittest.main()
