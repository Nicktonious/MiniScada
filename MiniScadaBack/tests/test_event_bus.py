"""
Unit-тесты для шины событий EventBus (Observer pattern).
"""

import threading
import time
import unittest

from MiniScadaBack.events.bus import EventBus, EventTypes


class TestEventBus(unittest.TestCase):
    """Тестирование функционала потокобезопасной шины событий."""

    def setUp(self) -> None:
        self.bus = EventBus("test_bus")

    def test_single_subscriber(self) -> None:
        """Проверка получения события одним подписчиком."""
        received = []

        def handler(sender, **kwargs):
            received.append(kwargs.get("data"))

        self.bus.subscribe_telemetry(handler)

        test_payload = {"temp": 25.5, "pressure": 1.2}
        self.bus.publish_telemetry(test_payload, sender=self)

        self.assertEqual(len(received), 1)
        self.assertEqual(received[0], test_payload)

    def test_multiple_subscribers(self) -> None:
        """Проверка уведомления нескольких независимых подписчиков."""
        received_a = []
        received_b = []

        def handler_a(sender, **kwargs):
            received_a.append(kwargs.get("data"))

        def handler_b(sender, **kwargs):
            received_b.append(kwargs.get("data"))

        self.bus.subscribe_telemetry(handler_a)
        self.bus.subscribe_telemetry(handler_b)

        self.bus.publish_telemetry({"msg": "first"})
        self.assertEqual(len(received_a), 1)
        self.assertEqual(len(received_b), 1)

        # Отписываем первого подписчика
        self.bus.unsubscribe_telemetry(handler_a)

        self.bus.publish_telemetry({"msg": "second"})
        self.assertEqual(len(received_a), 1)  # Не изменилось
        self.assertEqual(len(received_b), 2)  # Получил второе

    def test_get_last_telemetry(self) -> None:
        """Проверка кэширования последнего среза телеметрии."""
        self.assertIsNone(self.bus.get_last_telemetry())

        first = {"cycle": 1, "value": 100}
        self.bus.publish_telemetry(first)
        self.assertEqual(self.bus.get_last_telemetry(), first)

        second = {"cycle": 2, "value": 200}
        self.bus.publish_telemetry(second)
        self.assertEqual(self.bus.get_last_telemetry(), second)

    def test_subscriber_exception_isolation(self) -> None:
        """Исключение в одном подписчике не должно прерывать остальных подписчиков."""
        normal_received = []

        def faulty_handler(sender, **kwargs):
            raise RuntimeError("Ошибка в подписчике")

        def normal_handler(sender, **kwargs):
            normal_received.append(kwargs.get("data"))

        self.bus.subscribe_telemetry(faulty_handler)
        self.bus.subscribe_telemetry(normal_handler)

        # Публикация не должна выбросить исключение наружу
        self.bus.publish_telemetry({"key": "value"})

        self.assertEqual(len(normal_received), 1)

    def test_concurrent_publishing(self) -> None:
        """Проверка потокобезопасности при конкурентной публикации из разных потоков."""
        count = 50
        received = []
        lock = threading.Lock()

        def handler(sender, **kwargs):
            with lock:
                received.append(kwargs.get("data"))

        self.bus.subscribe_telemetry(handler)

        def worker(thread_id: int):
            for i in range(count):
                self.bus.publish_telemetry({"t": thread_id, "i": i})

        threads = [threading.Thread(target=worker, args=(t,)) for t in range(4)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(len(received), count * 4)


if __name__ == "__main__":
    unittest.main()
