#!/usr/bin/env python3
"""
Главная точка входа эмулятора ведомых устройств Modbus (ModbusSlaveEmu).

Выполняет:
1. Чтение конфигураций устройств из заданной папки (один файл - одно устройство).
2. Валидацию по схеме config.schema.json.
3. Инициализацию менеджера устройств (ModbusSlaveManager) и генераторов псевдослучайных/мат. данных.
4. Гарантированный запуск слушателей сетевых шин Modbus TCP через pymodbus (ModbusBridge).
5. Обработку команд останова (SIGINT / SIGTERM) с корректным освобождением сокетов.
"""

from __future__ import annotations

import argparse
import logging
import os
import pathlib
import signal
import sys
import threading
import time
from typing import Any, Optional

# Обеспечиваем доступность корневых пакетов проекта в sys.path
_CURRENT_DIR = pathlib.Path(__file__).resolve().parent
_PROJECT_ROOT = _CURRENT_DIR.parent
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))

from ModbusSlaveEmu.manager import ModbusSlaveManager
from ModbusSlaveEmu.bridge import ModbusBridge

# Базовые пути по умолчанию
DEFAULT_DEVICES_DIR = _PROJECT_ROOT / "Common" / "devices"
DEFAULT_SINGLE_CONFIG = _PROJECT_ROOT / "Common" / "device_config.example.json"

logger = logging.getLogger("ModbusSlaveEmu.Main")


def setup_logging(verbose: bool = False) -> None:
    """Настройка формата и уровня логирования."""
    log_level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=log_level,
        format="%(asctime)s [%(levelname)s] [%(name)s]: %(message)s",
        handlers=[logging.StreamHandler(sys.stdout)],
    )
    # Подавляем излишний шум pymodbus в не-verbose режиме
    if not verbose:
        logging.getLogger("pymodbus").setLevel(logging.WARNING)


def print_banner(manager: ModbusSlaveManager, bridge: ModbusBridge) -> None:
    """Выводит информационный баннер о запущенных модулях и шинах."""
    devices = manager.get_all_devices()
    endpoints = bridge.list_endpoints()

    print("\n" + "=" * 70)
    print("      MiniScada - Эмулятор ведомых устройств Modbus (ModbusSlaveEmu)      ")
    print("=" * 70)
    print(f"Загружено устройств: {len(devices)}")
    print(f"Период симуляции:   {manager.update_interval_ms} мс")
    print("-" * 70)
    print(f"{'Slave ID':<10} | {'Device ID':<22} | {'Имя модуля':<25} | {'Каналов'}")
    print("-" * 70)
    for dev in devices:
        cfg = dev.config
        ch_count = len(cfg.channels) if cfg.channels else 0
        di_cnt = len([c for c in cfg.channels if c.type == "DI"])
        do_cnt = len([c for c in cfg.channels if c.type == "DO"])
        ai_cnt = len([c for c in cfg.channels if c.type == "AI"])
        ch_info = f"{ch_count} (DI:{di_cnt}, DO:{do_cnt}, AI:{ai_cnt})"
        name_short = (cfg.name[:23] + "..") if len(cfg.name) > 25 else cfg.name
        print(f"#{cfg.slave_id:<9} | {cfg.device_id:<22} | {name_short:<25} | {ch_info}")

    print("-" * 70)
    print("Активные сетевые шины (pymodbus):")
    for ep in endpoints:
        print(f"  * {ep}")
    print("=" * 70)
    print("Эмулятор работает. Для остановки нажмите Ctrl+C...\n")


def audit_request_logger(action: str, slave_id: int, fc: int, addr: int, val: Any) -> None:
    """Callback-функция для логирования сетевых Modbus PDU запросов."""
    fc_names = {
        1: "Read Coils",
        2: "Read Discrete Inputs",
        3: "Read Holding Registers",
        4: "Read Input Registers",
        5: "Write Single Coil",
        6: "Write Single Register",
        15: "Write Multiple Coils",
        16: "Write Multiple Registers",
    }
    fc_label = fc_names.get(fc, f"FC {fc:02d}")
    logger.debug("[PDU Audit] %s -> Slave #%d, %s, Addr: %d, Data: %s", action, slave_id, fc_label, addr, val)


def main() -> int:
    """Основная функция запуска эмулятора."""
    default_dir = DEFAULT_DEVICES_DIR if DEFAULT_DEVICES_DIR.exists() else DEFAULT_SINGLE_CONFIG.parent

    parser = argparse.ArgumentParser(
        description="ModbusSlaveEmu: Эмулятор ведомых устройств Modbus TCP/RTU с генерацией синтетических данных."
    )
    parser.add_argument(
        "-c", "--config-dir",
        default=os.getenv("MODBUS_CONFIG_DIR", str(default_dir)),
        help=f"Путь к папке с конфигурациями устройств (*.json). По умолчанию: {default_dir}",
    )
    parser.add_argument(
        "-a", "--aux-dir",
        default=os.getenv("MODBUS_AUX_DIR", None),
        help="Опциональный путь к каталогу вспомогательных математических профилей симуляции.",
    )
    parser.add_argument(
        "-i", "--interval-ms",
        type=int,
        default=int(os.getenv("MODBUS_UPDATE_INTERVAL_MS", "300")),
        help="Интервал обновления синтетических сигналов в миллисекундах (по умолчанию 300 мс).",
    )
    parser.add_argument(
        "-H", "--host",
        default=os.getenv("MODBUS_OVERRIDE_HOST", None),
        help="Переопределить хост привязки для Modbus TCP (например, 0.0.0.0 или 127.0.0.1).",
    )
    parser.add_argument(
        "-p", "--port",
        type=int,
        default=int(os.getenv("MODBUS_OVERRIDE_PORT", "0")) or None,
        help="Переопределить порт привязки для Modbus TCP (например, 5020).",
    )
    parser.add_argument(
        "-v", "--verbose",
        action="store_true",
        default=os.getenv("MODBUS_VERBOSE", "false").lower() in ("true", "1", "yes"),
        help="Включить подробный вывод отладки и PDU-аудит запросов в консоль.",
    )

    args = parser.parse_args()

    setup_logging(verbose=args.verbose)
    config_path = pathlib.Path(args.config_dir).resolve()

    logger.info("Запуск ModbusSlaveEmu с конфигурацией из: %s", config_path)

    if not config_path.exists():
        logger.error("Указанный путь к конфигурации не существует: %s", config_path)
        return 1

    # 1. Инициализация менеджера устройств
    try:
        manager = ModbusSlaveManager(
            config_dir=config_path,
            aux_config_dir=args.aux_dir,
            update_interval_ms=args.interval_ms,
        )
    except Exception as e:
        logger.error("Критическая ошибка инициализации ModbusSlaveManager: %s", e, exc_info=True)
        return 1

    devices = manager.get_all_devices()
    if not devices:
        logger.error("В папке %s не обнаружено ни одного валидного файла конфигурации устройства!", config_path)
        return 1

    # 2. Переопределение хоста / порта Modbus TCP при необходимости
    if args.host or args.port:
        for dev in devices:
            if dev.config.connection and dev.config.connection.tcp:
                if args.host:
                    dev.config.connection.tcp.host = args.host
                if args.port:
                    dev.config.connection.tcp.port = args.port
        logger.info("Параметры TCP переопределены: host=%s, port=%s", args.host, args.port)

    # 3. Проверка поддержки Modbus TCP
    tcp_devices = [
        d for d in devices
        if d.config.connection and str(getattr(d.config.connection, "type", "")).lower().endswith("tcp")
    ]
    if not tcp_devices:
        logger.warning(
            "Внимание: Среди загруженных устройств (%d) нет ни одного с типом подключения Modbus TCP!",
            len(devices)
        )
    else:
        logger.info("Обнаружено %d устройств с поддержкой Modbus TCP", len(tcp_devices))

    # 4. Инициализация и запуск сетевого шлюза ModbusBridge
    on_request_cb = audit_request_logger if args.verbose else None
    bridge = manager.bridge(auto_start=False, on_request=on_request_cb)

    # Событие завершения для безопасного ожидания
    shutdown_event = threading.Event()

    def handle_signal(sig, frame):
        sig_name = "SIGINT" if sig == signal.SIGINT else "SIGTERM"
        logger.info("Получен сигнал %s, остановка эмулятора...", sig_name)
        shutdown_event.set()

    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    try:
        bridge.start()
        print_banner(manager, bridge)

        # Главный поток ожидает сигнала завершения
        while not shutdown_event.is_set():
            time.sleep(0.5)

    except KeyboardInterrupt:
        logger.info("Остановка по прерыванию клавиатуры (Ctrl+C)...")
    finally:
        logger.info("Освобождение сетевых ресурсов и остановка сервисов...")
        bridge.stop(timeout=2.0)
        manager.stop(timeout=2.0)
        logger.info("ModbusSlaveEmu успешно остановлен.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
