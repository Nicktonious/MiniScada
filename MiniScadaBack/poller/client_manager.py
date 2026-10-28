"""
Пул TCP-клиентов pymodbus для опроса устройств.
"""

from __future__ import annotations

import logging
import threading
from typing import Dict, Tuple

from pymodbus.client import ModbusTcpClient

logger = logging.getLogger("MiniScadaBack.ClientManager")


class ModbusClientManager:
    """
    Менеджер пула сетевых клиентов Modbus TCP.
    
    Обеспечивает повторное использование одного TCP-соединения для всех устройств,
    находящихся на одном IP-адресе и порту (например, несколько Slave ID на одном сервере).
    """

    def __init__(self) -> None:
        self._clients: Dict[Tuple[str, int], ModbusTcpClient] = {}
        self._lock = threading.RLock()

    def get_client(self, host: str, port: int, timeout_ms: int = 2000) -> ModbusTcpClient:
        """
        Возвращает подключенный экземпляр ModbusTcpClient для пары (host, port).
        """
        key = (host, port)
        with self._lock:
            client = self._clients.get(key)
            timeout_s = max(0.1, timeout_ms / 1000.0)

            if client is None:
                client = ModbusTcpClient(
                    host=host,
                    port=port,
                    timeout=timeout_s,
                    retries=2,
                )
                self._clients[key] = client

            # Проверяем и восстанавливаем соединение при необходимости
            if not client.connected:
                try:
                    client.connect()
                except Exception as e:
                    logger.debug("Попытка подключения к %s:%d не удалась: %s", host, port, e)

            return client

    def close_client(self, host: str, port: int) -> None:
        """Закрывает и удаляет клиентский сокет для (host, port) при сбое связи."""
        key = (host, port)
        with self._lock:
            client = self._clients.pop(key, None)
            if client:
                try:
                    if client.connected:
                        client.close()
                except Exception as e:
                    logger.debug("Ошибка при закрытии клиента %s:%d: %s", host, port, e)

    def close_all(self) -> None:
        """Закрывает все открытые сетевые сокеты."""
        with self._lock:
            for (host, port), client in self._clients.items():
                try:
                    if client.connected:
                        client.close()
                except Exception as e:
                    logger.debug("Ошибка при закрытии клиента %s:%d: %s", host, port, e)
            self._clients.clear()
            logger.info("Все соединения Modbus TCP клиентов закрыты")
