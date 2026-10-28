"""
Unit-тесты для компонента ConfigManager.
"""

import json
import pathlib
import tempfile
import unittest

from MiniScadaBack.config_manager.loader import ConfigManager
from MiniScadaBack.config_manager.models import DeviceDTO
from MiniScadaBack.config_manager.repository import (
    DatabaseConfigRepository,
    JsonFileConfigRepository,
)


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

    def test_set_devices_enabled_and_import_configs(self) -> None:
        """Проверка отключения выбранных устройств и динамического импорта JSON-конфигураций."""
        if not self.single_config.exists():
            self.skipTest(f"Файл не найден: {self.single_config}")

        mgr = ConfigManager(self.single_config)
        self.assertEqual(len(mgr.all_devices), 1)
        self.assertEqual(len(mgr.devices), 1)

        # Выключаем устройство
        mgr.set_devices_enabled(["io_module_combo_01"], False)
        self.assertEqual(len(mgr.all_devices), 1)
        self.assertFalse(mgr.all_devices[0].enabled)
        self.assertEqual(len(mgr.devices), 0)

        # Импортируем новое устройство в режиме добавления (replace=False)
        new_cfg = {
            "device_id": "imported_dev_02",
            "name": "Импортированный модуль",
            "slave_id": 5,
            "connection": {
                "type": "tcp",
                "tcp": {"host": "127.0.0.1", "port": 5020},
            },
            "channels": [
                {
                    "channel_id": "di_imported_1",
                    "name": "DI 1",
                    "type": "DI",
                    "modbus": {"table": "discrete_inputs", "address": 0},
                }
            ],
        }
        imported = mgr.import_configs(new_cfg, replace=False)
        self.assertEqual(len(imported), 1)
        self.assertEqual(len(mgr.all_devices), 2)
        self.assertEqual(len(mgr.devices), 1)
        self.assertEqual(mgr.devices[0].device_id, "imported_dev_02")

        # Импорт с полной заменой списка (replace=True)
        mgr.import_configs([new_cfg], replace=True)
        self.assertEqual(len(mgr.all_devices), 1)
        self.assertEqual(mgr.all_devices[0].device_id, "imported_dev_02")

    def test_update_device_persists_to_json_file_and_db_repository(self) -> None:
        """Проверка сохранения изменений каналов (alias, address, unit, hidden) в JSON-файл и в БД через Repository."""
        if not self.single_config.exists():
            self.skipTest(f"Файл не найден: {self.single_config}")

        # 1. Тестируем JsonFileConfigRepository
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_file = pathlib.Path(tmp_dir) / "device_test.json"
            tmp_file.write_text(self.single_config.read_text(encoding="utf-8"), encoding="utf-8")

            file_repo = JsonFileConfigRepository(tmp_file)
            mgr_file = ConfigManager(repository=file_repo)

            updated = mgr_file.update_device(
                "io_module_combo_01",
                {
                    "channels": [
                        {
                            "channel_id": "di_pump_run_status",
                            "name": "Состояние работы насоса",
                            "type": "DO",
                            "table": "coils",
                            "address": 4,
                        },
                        {
                            "channel_id": "ai_pipe_pressure",
                            "alias": "Давление (Магистраль 1)",
                            "type": "AI",
                            "address": 12,
                            "unit": "MPa",
                            "hidden": True,
                        },
                        {
                            "channel_id": "ai_added_flow",
                            "name": "Расход теплоносителя",
                            "alias": "Расход Q1",
                            "type": "AI",
                            "table": "input_registers",
                            "address": 20,
                            "unit": "m3/h",
                            "physical_range": {"min_val": 0.0, "max_val": 250.0, "unit": "m3/h"},
                        },
                    ]
                },
                persist=True,
            )
            self.assertIsNotNone(updated)
            # Канал do_pump_start_relay был удален, а ai_added_flow добавлен -> итого 3 канала
            self.assertEqual(len(updated.channels), 3)
            ch_ids = [c.channel_id for c in updated.channels]
            self.assertNotIn("do_pump_start_relay", ch_ids)
            self.assertIn("ai_added_flow", ch_ids)

            # Проверка смены типа канала di_pump_run_status -> DO
            changed_ch = [c for c in updated.channels if c.channel_id == "di_pump_run_status"][0]
            self.assertEqual(changed_ch.type, "DO")
            self.assertEqual(changed_ch.table, "coils")
            self.assertEqual(changed_ch.address, 4)

            ai_ch = [c for c in updated.channels if c.channel_id == "ai_pipe_pressure"][0]
            self.assertEqual(ai_ch.alias, "Давление (Магистраль 1)")
            self.assertEqual(ai_ch.address, 12)
            self.assertEqual(ai_ch.unit, "MPa")
            self.assertEqual(ai_ch.physical_range.unit, "MPa")
            self.assertTrue(ai_ch.hidden)

            # Перечитываем с диска в новый экземпляр ConfigManager
            mgr_reloaded = ConfigManager(tmp_file)
            self.assertEqual(len(mgr_reloaded.devices[0].channels), 3)
            ai_reloaded = [
                c for c in mgr_reloaded.devices[0].channels if c.channel_id == "ai_pipe_pressure"
            ][0]
            self.assertEqual(ai_reloaded.alias, "Давление (Магистраль 1)")
            self.assertEqual(ai_reloaded.address, 12)
            self.assertEqual(ai_reloaded.unit, "MPa")
            self.assertTrue(ai_reloaded.hidden)

            added_reloaded = [
                c for c in mgr_reloaded.devices[0].channels if c.channel_id == "ai_added_flow"
            ][0]
            self.assertEqual(added_reloaded.type, "AI")
            self.assertEqual(added_reloaded.address, 20)
            self.assertEqual(added_reloaded.unit, "m3/h")

        # 2. Тестируем DatabaseConfigRepository (SQL)
        db_repo = DatabaseConfigRepository(":memory:")
        mgr_db = ConfigManager(repository=db_repo)
        raw_example = json.loads(self.single_config.read_text(encoding="utf-8"))
        mgr_db.import_configs(raw_example, replace=True, save_to_disk=True)

        mgr_db.update_device(
            "io_module_combo_01",
            {
                "channels": [
                    {
                        "channel_id": "di_pump_run_status",
                        "alias": "Статус насоса №1",
                        "address": 7,
                        "hidden": True,
                    }
                ]
            },
            persist=True,
        )

        # Перезагружаем из БД
        mgr_db.reload()
        di_db = [c for c in mgr_db.devices[0].channels if c.channel_id == "di_pump_run_status"][0]
        self.assertEqual(di_db.alias, "Статус насоса №1")
        self.assertEqual(di_db.address, 7)
        self.assertTrue(di_db.hidden)


if __name__ == "__main__":
    unittest.main()
