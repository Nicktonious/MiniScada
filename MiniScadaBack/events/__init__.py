"""
Пакет events: потокобезопасная шина событий (Observer) на базе blinker.
"""

from MiniScadaBack.events.bus import EventBus, EventTypes, default_event_bus

__all__ = ["EventBus", "EventTypes", "default_event_bus"]
