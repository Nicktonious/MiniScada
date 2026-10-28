"""
Модуль математических расчетов и декодирования Modbus регистров.
"""

from __future__ import annotations

import struct
from typing import List, Union


def decode_float32(
    registers: List[int],
    byte_order: str = "big",
    word_order: str = "big",
) -> float:
    """
    Распаковывает два 16-битных регистра Modbus в 32-битное число с плавающей точкой IEEE 754.
    
    :param registers: Список из минимум двух 16-битных целых чисел.
    :param byte_order: "big" или "little".
    :param word_order: "big" или "little".
    :return: Число float.
    """
    if len(registers) < 2:
        raise ValueError(f"Для декодирования float32 требуется 2 регистра, получено {len(registers)}")

    w1, w2 = registers[0] & 0xFFFF, registers[1] & 0xFFFF

    if word_order == "little":
        high_word, low_word = w2, w1
    else:
        high_word, low_word = w1, w2

    if byte_order == "little":
        high_word = ((high_word & 0xFF) << 8) | ((high_word >> 8) & 0xFF)
        low_word = ((low_word & 0xFF) << 8) | ((low_word >> 8) & 0xFF)

    b0 = (high_word >> 8) & 0xFF
    b1 = high_word & 0xFF
    b2 = (low_word >> 8) & 0xFF
    b3 = low_word & 0xFF

    raw_bytes = bytes([b0, b1, b2, b3])
    return struct.unpack(">f", raw_bytes)[0]


def calculate_linear(raw_value: Union[int, float], k: float, b: float) -> float:
    """
    Вычисляет инженерное значение по линейной формуле:
    y = k * x + b
    
    :param raw_value: Сырое значение регистра/АЦП (x).
    :param k: Коэффициент наклона / масштабирования (Slope / Gain).
    :param b: Смещение нуля (Zero Offset / Bias).
    :return: Вычисленное физическое значение (y).
    """
    return (k * float(raw_value)) + b
