"""
Потокобезопасная шина событий (EventBus) на базе библиотеки blinker.
Реализует паттерн Observer для слабой связности между ModbusPoller и Flask SSE.
"""

from __future__ import annotations

import logging
import threading
from typing import Any, Callable, Dict, List, Optional

import blinker

logger = logging.getLogger("MiniScadaBack.EventBus")


class EventTypes:
    """Имена стандартных событий шины."""
    TELEMETRY_UPDATED = "telemetry_updated"
    DEVICE_STATUS_CHANGED = "device_status_changed"
    POLL_ERROR = "poll_error"


class EventBus:
    """
    Шина событий (Event Emitter / Observer).
    
    Позволяет фоновому циклу опроса (Publisher) публиковать результаты опроса,
    а независимым подписчикам (Subscribers, например SSE-клиентам) асинхронно
    получать обновления без блокировки основного цикла опроса.
    """

    def __init__(self, name: str = "miniscada_events") -> None:
        self.namespace = blinker.Namespace()
        self._lock = threading.RLock()
        self._last_telemetry: Optional[Dict[str, Any]] = None

    def get_signal(self, event_name: str) -> blinker.Signal:
        """Возвращает или создает сигнал по имени события."""
        return self.namespace.signal(event_name)

    def publish(self, event_name: str, sender: Any = None, **kwargs: Any) -> None:
        """
        Публикует событие всем зарегистрированным подписчикам.
        Изолирует ошибки подписчиков: падение одного подписчика не блокирует остальных.
        
        :param event_name: Имя события (например, EventTypes.TELEMETRY_UPDATED).
        :param sender: Источник события (например, экземпляр ModbusPoller).
        :param kwargs: Данные события (data={...}).
        """
        if event_name == EventTypes.TELEMETRY_UPDATED:
            with self._lock:
                self._last_telemetry = kwargs.get("data")

        signal = self.get_signal(event_name)
        import weakref
        for receiver in list(signal.receivers.values()):
            try:
                target = receiver() if isinstance(receiver, weakref.ReferenceType) else receiver
                if callable(target):
                    target(sender, **kwargs)
            except Exception as e:
                logger.error("Ошибка при выполнении подписчика события '%s': %s", event_name, e)

    def subscribe(self, event_name: str, callback: Callable[..., Any], weak: bool = False) -> None:
        """
        Регистрирует функцию-слушателя для указанного события.
        
        :param event_name: Имя события.
        :param callback: Обработчик события: callback(sender, **kwargs).
        :param weak: Использовать ли слабую ссылку (по умолчанию False для надежности).
        """
        signal = self.get_signal(event_name)
        signal.connect(callback, weak=weak)
        logger.debug("Подписчик %s подключен к событию '%s'", callback, event_name)

    def unsubscribe(self, event_name: str, callback: Callable[..., Any]) -> None:
        """
        Отписывает слушателя от события.
        
        :param event_name: Имя события.
        :param callback: Зарегистрированный обработчик.
        """
        signal = self.get_signal(event_name)
        signal.disconnect(callback)
        logger.debug("Подписчик %s отключен от события '%s'", callback, event_name)

    # --- Удобные высокоуровневые методы для телеметрии ---

    def publish_telemetry(self, data: Dict[str, Any], sender: Any = None) -> None:
        """Публикует пакет обновленных данных телеметрии."""
        self.publish(EventTypes.TELEMETRY_UPDATED, sender=sender, data=data)

    def subscribe_telemetry(self, callback: Callable[..., Any]) -> None:
        """Подписывает слушателя на поток телеметрии."""
        self.subscribe(EventTypes.TELEMETRY_UPDATED, callback)

    def unsubscribe_telemetry(self, callback: Callable[..., Any]) -> None:
        """Отписывает слушателя от потока телеметрии."""
        self.unsubscribe(EventTypes.TELEMETRY_UPDATED, callback)

    def get_last_telemetry(self) -> Optional[Dict[str, Any]]:
        """Возвращает последний опубликованный снимок телеметрии (если доступен)."""
        with self._lock:
            return self._last_telemetry.copy() if self._last_telemetry else None


# Глобальный экземпляр шины по умолчанию (может быть переопределен через DI)
default_event_bus = EventBus()
