"""
Unit-тесты для компонентов ModbusPoller и калькулятора масштабирования.
"""

import struct
import time
import unittest
from unittest.mock import MagicMock

from MiniScadaBack.config_manager.models import (
    AICoefficientDTO,
    AICoefficientsDTO,
    ChannelDTO,
    DeviceDTO,
    PhysicalRangeDTO,
    TcpEndpointDTO,
)
from MiniScadaBack.events.bus import EventBus
from MiniScadaBack.poller.calculator import calculate_linear, decode_float32
from MiniScadaBack.poller.client_manager import ModbusClientManager
from MiniScadaBack.poller.poller import ModbusPoller
from MiniScadaBack.poller.processor import TelemetryProcessor


class TestPollerCalculator(unittest.TestCase):
    """Тестирование математических вычислений масштабирования."""

    def test_calculate_linear(self) -> None:
        """Проверка y = k * x + b."""
        # y = 1.0 * 100 + 0 = 100.0
        self.assertAlmostEqual(calculate_linear(100, 1.0, 0.0), 100.0)

        # y = 0.05 * 200 + (-2.5) = 10 - 2.5 = 7.5
        self.assertAlmostEqual(calculate_linear(200, 0.05, -2.5), 7.5)

        # y = 0.0 * 50 + 12.34 = 12.34
        self.assertAlmostEqual(calculate_linear(50, 0.0, 12.34), 12.34)

    def test_decode_float32(self) -> None:
        """Проверка декодирования двух 16-битных регистров в float32 IEEE 754."""
        # Кодируем 12.345 в 2 регистра big-endian
        packed = struct.pack(">f", 12.345)
        reg1, reg2 = struct.unpack(">HH", packed)

        decoded = decode_float32([reg1, reg2])
        self.assertAlmostEqual(decoded, 12.345, places=4)

        # Кодируем 1.0 -> 0x3F80, 0x0000 -> [16256, 0]
        self.assertAlmostEqual(decode_float32([16256, 0]), 1.0, places=5)

    def test_decode_float32_insufficient_registers(self) -> None:
        """Проверка обработки некорректного количества регистров."""
        with self.assertRaises(ValueError):
            decode_float32([123])


class TestTelemetryProcessor(unittest.TestCase):
    """Изолированное тестирование процессора обработки данных телеметрии без сети."""

    def setUp(self) -> None:
        self.processor = TelemetryProcessor()
        self.channel_di = ChannelDTO(channel_id="di_1", name="DI 1", type="DI", table="discrete_inputs", address=0)
        self.channel_do = ChannelDTO(channel_id="do_1", name="DO 1", type="DO", table="coils", address=1)
        self.channel_ai = ChannelDTO(
            channel_id="ai_1",
            name="AI 1",
            type="AI",
            table="input_registers",
            address=2,
            unit="mA",
            physical_range=PhysicalRangeDTO(min_val=4.0, max_val=20.0, unit="mA"),
            coefficients=AICoefficientsDTO(
                k=AICoefficientDTO(table="holding_registers", address=10, default_value=0.01),
                b=AICoefficientDTO(table="holding_registers", address=12, default_value=4.0),
            ),
        )

    def test_process_di(self) -> None:
        res = self.processor.process_di(self.channel_di, 1, "2026-10-30T10:00:00Z")
        self.assertEqual(res["channel_id"], "di_1")
        self.assertEqual(res["type"], "DI")
        self.assertEqual(res["raw_value"], 1)
        self.assertEqual(res["value"], True)
        self.assertEqual(res["quality"], "GOOD")

    def test_process_do(self) -> None:
        res = self.processor.process_do(self.channel_do, 0, "2026-10-30T10:00:00Z")
        self.assertEqual(res["channel_id"], "do_1")
        self.assertEqual(res["type"], "DO")
        self.assertEqual(res["raw_value"], 0)
        self.assertEqual(res["value"], False)
        self.assertEqual(res["quality"], "GOOD")

    def test_process_ai_with_defaults(self) -> None:
        # y = 0.01 * 500 + 4.0 = 5.0 + 4.0 = 9.0 mA
        res = self.processor.process_ai(self.channel_ai, 500, timestamp="2026-10-30T10:00:00Z")
        self.assertEqual(res["channel_id"], "ai_1")
        self.assertEqual(res["raw_value"], 500)
        self.assertAlmostEqual(res["value"], 9.0)
        self.assertEqual(res["unit"], "mA")
        self.assertEqual(res["quality"], "GOOD")

    def test_process_ai_with_decoded_registers(self) -> None:
        k_regs = list(struct.unpack(">HH", struct.pack(">f", 0.02)))
        b_regs = list(struct.unpack(">HH", struct.pack(">f", 1.0)))
        # y = 0.02 * 200 + 1.0 = 4.0 + 1.0 = 5.0
        res = self.processor.process_ai(self.channel_ai, 200, k_registers=k_regs, b_registers=b_regs)
        self.assertAlmostEqual(res["k"], 0.02)
        self.assertAlmostEqual(res["b"], 1.0)
        self.assertAlmostEqual(res["value"], 5.0)
        self.assertEqual(res["quality"], "GOOD")

    def test_process_ai_out_of_range(self) -> None:
        # y = 0.01 * 2000 + 4.0 = 24.0 mA (> max_val 20.0 mA)
        res = self.processor.process_ai(self.channel_ai, 2000, check_range=True)
        self.assertEqual(res["quality"], "OUT_OF_RANGE")

    def test_make_failure_channel(self) -> None:
        res = self.processor.make_failure_channel(self.channel_ai, "2026-10-30T10:00:00Z")
        self.assertEqual(res["quality"], "COMM_FAILURE")
        self.assertIsNone(res["value"])
        self.assertIsNone(res["raw_value"])

    def test_determine_device_status(self) -> None:
        # Без ошибок
        st, online = self.processor.determine_device_status(False, 5, 5)
        self.assertEqual(st, "ONLINE")
        self.assertTrue(online)

        # Частичная ошибка (деградация)
        st, online = self.processor.determine_device_status(True, 3, 5)
        self.assertEqual(st, "DEGRADED")
        self.assertFalse(online)

        # Полный отказ
        st, online = self.processor.determine_device_status(True, 0, 5)
        self.assertEqual(st, "COMM_ERROR")
        self.assertFalse(online)


class TestModbusPoller(unittest.TestCase):
    """Тестирование логики опроса и формирования сводного среза телеметрии."""

    def setUp(self) -> None:
        self.bus = EventBus("test_poller_bus")

        # Создаем тестовую конфигурацию одного комбинированного устройства
        self.test_device = DeviceDTO(
            device_id="dev_test",
            name="Test Combo Device",
            slave_id=1,
            tcp=TcpEndpointDTO(host="127.0.0.1", port=5020, timeout_ms=500),
            channels=[
                ChannelDTO(
                    channel_id="di_sensor",
                    name="DI Sensor",
                    type="DI",
                    table="discrete_inputs",
                    address=0,
                ),
                ChannelDTO(
                    channel_id="do_relay",
                    name="DO Relay",
                    type="DO",
                    table="coils",
                    address=10,
                ),
                ChannelDTO(
                    channel_id="ai_pressure",
                    name="AI Pressure",
                    type="AI",
                    table="input_registers",
                    address=5,
                    physical_range=PhysicalRangeDTO(
                        min_val=0.0,
                        max_val=10.0,
                        unit="bar",
                    ),
                    coefficients=AICoefficientsDTO(
                        k=AICoefficientDTO(table="holding_registers", address=100, default_value=1.0),
                        b=AICoefficientDTO(table="holding_registers", address=102, default_value=0.0),
                    ),
                ),
            ],
        )

    def test_poll_cycle_with_mock_client(self) -> None:
        """Проверка чтения DI, DO, AI с расчетом y = kx + b через мок ModbusTcpClient."""
        mock_client = MagicMock()
        mock_client.connected = True

        # Мокируем ответы pymodbus
        # DI
        mock_di_resp = MagicMock()
        mock_di_resp.isError.return_value = False
        mock_di_resp.bits = [True]
        mock_client.read_discrete_inputs.return_value = mock_di_resp

        # DO
        mock_do_resp = MagicMock()
        mock_do_resp.isError.return_value = False
        mock_do_resp.bits = [False]
        mock_client.read_coils.return_value = mock_do_resp

        # AI raw = 1000
        mock_ai_resp = MagicMock()
        mock_ai_resp.isError.return_value = False
        mock_ai_resp.registers = [1000]
        mock_client.read_input_registers.return_value = mock_ai_resp

        # Holding registers: k = 0.01 (0x3C23, 0xD70A), b = 0.5 (0x3F00, 0x0000)
        k_bytes = struct.pack(">f", 0.01)
        k_regs = list(struct.unpack(">HH", k_bytes))
        mock_k_resp = MagicMock()
        mock_k_resp.isError.return_value = False
        mock_k_resp.registers = k_regs

        b_bytes = struct.pack(">f", 0.5)
        b_regs = list(struct.unpack(">HH", b_bytes))
        mock_b_resp = MagicMock()
        mock_b_resp.isError.return_value = False
        mock_b_resp.registers = b_regs

        def hr_side_effect(address, count, device_id):
            if address == 100:
                return mock_k_resp
            elif address == 102:
                return mock_b_resp
            raise ValueError(f"Unexpected address {address}")

        mock_client.read_holding_registers.side_effect = hr_side_effect

        # Мокируем клиент менеджер
        client_mgr = MagicMock(spec=ModbusClientManager)
        client_mgr.get_client.return_value = mock_client

        poller = ModbusPoller(
            devices=[self.test_device],
            event_bus=self.bus,
            interval_seconds=5.0,
            client_manager=client_mgr,
        )

        snapshot = poller.poll_cycle()

        self.assertIn("dev_test", snapshot["devices"])
        dev_res = snapshot["devices"]["dev_test"]
        self.assertEqual(dev_res["status"], "ONLINE")

        channels = dev_res["channels"]

        # 1. DI
        self.assertEqual(channels["di_sensor"]["type"], "DI")
        self.assertEqual(channels["di_sensor"]["raw_value"], 1)
        self.assertEqual(channels["di_sensor"]["value"], True)
        self.assertEqual(channels["di_sensor"]["quality"], "GOOD")

        # 2. DO
        self.assertEqual(channels["do_relay"]["type"], "DO")
        self.assertEqual(channels["do_relay"]["raw_value"], 0)
        self.assertEqual(channels["do_relay"]["value"], False)
        self.assertEqual(channels["do_relay"]["quality"], "GOOD")

        # 3. AI: y = 0.01 * 1000 + 0.5 = 10.5
        self.assertEqual(channels["ai_pressure"]["type"], "AI")
        self.assertEqual(channels["ai_pressure"]["raw_value"], 1000)
        self.assertAlmostEqual(channels["ai_pressure"]["value"], 10.5, places=2)
        self.assertEqual(channels["ai_pressure"]["unit"], "bar")
        self.assertEqual(channels["ai_pressure"]["quality"], "GOOD")

    def test_comm_failure_handling(self) -> None:
        """При разрыве связи статус устройства COMM_ERROR, а качество каналов COMM_FAILURE."""
        client_mgr = MagicMock(spec=ModbusClientManager)
        mock_client = MagicMock()
        mock_client.connected = False
        mock_client.connect.side_effect = ConnectionRefusedError("Connection refused")
        client_mgr.get_client.return_value = mock_client

        poller = ModbusPoller(
            devices=[self.test_device],
            event_bus=self.bus,
            interval_seconds=5.0,
            client_manager=client_mgr,
        )

        snapshot = poller.poll_cycle()
        dev_res = snapshot["devices"]["dev_test"]
        self.assertEqual(dev_res["status"], "COMM_ERROR")
        for ch_key, ch in dev_res["channels"].items():
            self.assertEqual(ch["quality"], "COMM_FAILURE")
            self.assertIsNone(ch["value"])

    def test_poller_thread_lifecycle(self) -> None:
        """Проверка запуска и остановки фонового потока опроса."""
        client_mgr = MagicMock(spec=ModbusClientManager)
        mock_client = MagicMock()
        mock_client.connected = True
        mock_resp = MagicMock()
        mock_resp.isError.return_value = False
        mock_resp.bits = [True]
        mock_resp.registers = [10]
        mock_client.read_discrete_inputs.return_value = mock_resp
        mock_client.read_coils.return_value = mock_resp
        mock_client.read_input_registers.return_value = mock_resp
        mock_client.read_holding_registers.return_value = mock_resp
        client_mgr.get_client.return_value = mock_client

        received = []

        def on_telemetry(sender, **kwargs):
            received.append(kwargs.get("data"))

        self.bus.subscribe_telemetry(on_telemetry)

        # Ставим короткий интервал 0.05с для быстрого тестирования потока
        poller = ModbusPoller(
            devices=[self.test_device],
            event_bus=self.bus,
            interval_seconds=0.05,
            client_manager=client_mgr,
        )

        self.assertFalse(poller.is_running)
        poller.start()
        self.assertTrue(poller.is_running)

        # Ждем 0.15с, должно произойти как минимум 1-2 такта опроса
        time.sleep(0.15)
        poller.stop(timeout=1.0)
        self.assertFalse(poller.is_running)

        self.assertGreaterEqual(len(received), 1)
        self.assertIsNotNone(poller.get_latest_snapshot())


if __name__ == "__main__":
    unittest.main()
