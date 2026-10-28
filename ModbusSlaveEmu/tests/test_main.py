"""
Тесты для модуля main.py эмулятора ModbusSlaveEmu.
"""

import pathlib
import subprocess
import sys
import time
import unittest

from pymodbus.client import ModbusTcpClient

PROJECT_ROOT = pathlib.Path(__file__).resolve().parent.parent.parent


class TestMainEntrypoint(unittest.TestCase):
    """Проверка запуска и работы главной точки входа main.py."""

    def test_help_flag(self) -> None:
        """main.py --help должен выводить справку и возвращать 0."""
        res = subprocess.run(
            [sys.executable, str(PROJECT_ROOT / "ModbusSlaveEmu" / "main.py"), "--help"],
            capture_output=True,
            text=True,
        )
        self.assertEqual(res.returncode, 0)
        self.assertIn("ModbusSlaveEmu", res.stdout)
        self.assertIn("--config-dir", res.stdout)

    def test_invalid_config_dir(self) -> None:
        """main.py с несуществующим каталогом должен возвращать код 1."""
        res = subprocess.run(
            [sys.executable, str(PROJECT_ROOT / "ModbusSlaveEmu" / "main.py"), "--config-dir", "/non/existent/path"],
            capture_output=True,
            text=True,
        )
        self.assertEqual(res.returncode, 1)

    def test_run_and_modbus_tcp_comm(self) -> None:
        """Запуск main.py, проверка доступности по Modbus TCP и корректное завершение."""
        devices_dir = PROJECT_ROOT / "Common" / "devices"
        if not devices_dir.exists():
            self.skipTest(f"Каталог не найден: {devices_dir}")

        proc = subprocess.Popen(
            [
                sys.executable,
                str(PROJECT_ROOT / "ModbusSlaveEmu" / "main.py"),
                "--config-dir", str(devices_dir),
                "--port", "5029",  # используем отдельный тестовый порт
                "--interval-ms", "100",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        try:
            # Ожидаем старта сервера
            time.sleep(1.0)
            client = ModbusTcpClient("127.0.0.1", port=5029)
            connected = client.connect()
            self.assertTrue(connected, "Не удалось подключиться к серверу на порту 5029")

            # Читаем регистр Slave ID 1
            rr = client.read_input_registers(address=0, count=1, device_id=1)
            self.assertFalse(rr.isError())
            self.assertEqual(len(rr.registers), 1)

            client.close()
        finally:
            proc.terminate()
            proc.wait(timeout=3.0)
            self.assertEqual(proc.returncode, 0)


if __name__ == "__main__":
    unittest.main()
