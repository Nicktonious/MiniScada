"""
Модуль трансляции данных через Server-Sent Events (SSE).
"""

from __future__ import annotations

import json
import logging
import queue
from typing import Any, Generator, List, Optional

from MiniScadaBack.events.bus import EventBus

logger = logging.getLogger("MiniScadaBack.SSE")


def format_sse(
    data: Any,
    event: Optional[str] = None,
    event_id: Optional[str] = None,
) -> str:
    """
    Форматирует полезную нагрузку в стандартизированный поток SSE:
    data: {json_payload}\\n\\n
    
    :param data: Данные (словарь, список или строка).
    :param event: Опциональное имя события SSE (event: name).
    :param event_id: Опциональный идентификатор события (id: 123).
    :return: Форматированная строка сообщения SSE.
    """
    if isinstance(data, (dict, list)):
        payload_str = json.dumps(data, ensure_ascii=False)
    else:
        payload_str = str(data)

    parts: List[str] = []
    if event:
        parts.append(f"event: {event}")
    if event_id:
        parts.append(f"id: {event_id}")

    for line in payload_str.splitlines():
        parts.append(f"data: {line}")

    return "\n".join(parts) + "\n\n"


def sse_event_stream(
    event_bus: EventBus,
    heartbeat_interval: float = 15.0,
    send_latest: bool = True,
    event_name: Optional[str] = None,
) -> Generator[str, None, None]:
    """
    Потоковый генератор Server-Sent Events.
    
    Подписывается на шину событий EventBus, изолирует поток через queue.Queue
    для предотвращения блокировки опроса медленными клиентами, транслирует срез
    телеметрии клиенту и корректно отписывается при разрыве соединения (GeneratorExit).
    
    :param event_bus: Экземпляр шины событий.
    :param heartbeat_interval: Интервал отправки keep-alive комментариев (сек).
    :param send_latest: Отправлять ли сразу последний известный срез при подключении.
    :param event_name: Имя события SSE (None для стандартного onmessage).
    """
    client_queue: queue.Queue[Any] = queue.Queue(maxsize=100)

    def on_telemetry(sender: Any, **kwargs: Any) -> None:
        data = kwargs.get("data")
        if data is not None:
            try:
                client_queue.put_nowait(data)
            except queue.Full:
                logger.warning("Очередь клиента SSE переполнена, старый срез пропущен")

    # Регистрируем подписчика в EventBus
    event_bus.subscribe_telemetry(on_telemetry)
    logger.info("Новый SSE клиент подключен и подписан на телеметрию")

    try:
        # Если есть актуальный кэшированный срез, отправляем его первично
        if send_latest:
            latest = event_bus.get_last_telemetry()
            if latest is not None and client_queue.empty():
                yield format_sse(latest, event=event_name)

        while True:
            try:
                payload = client_queue.get(timeout=heartbeat_interval)
                yield format_sse(payload, event=event_name)
            except queue.Empty:
                # Keep-alive heartbeat предотвращает таймауты прокси и определяет дисконнект
                yield ": keep-alive\n\n"

    except GeneratorExit:
        logger.info("SSE клиент отключился (GeneratorExit)")
    except Exception as e:
        logger.error("Исключение в SSE потоке клиента: %s", e)
    finally:
        # Обязательное освобождение ресурсов и отписка от шины
        event_bus.unsubscribe_telemetry(on_telemetry)
        logger.info("SSE клиент успешно отписан от EventBus, ресурсы освобождены")
