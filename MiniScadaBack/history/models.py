"""
Модели данных (DTO) для подсистемы истории телеметрии (Time-Series).
"""

from __future__ import annotations

import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class DataPointDTO(BaseModel):
    """Точка временного ряда среза телеметрии канала."""
    recorded_at: str = Field(..., description="Метка времени фиксации значения (ISO 8601)")
    device_id: str = Field(..., min_length=1, description="Идентификатор Modbus TCP устройства")
    channel_id: str = Field(..., min_length=1, description="Идентификатор канала")
    channel_type: str = Field(..., description="Тип канала (AI, DI, DO)")
    raw_value: Optional[float] = Field(default=None, description="Сырое целочисленное/битовое значение")
    eng_value: Optional[float] = Field(default=None, description="Вычисленное физическое или дискретное значение")
    quality: str = Field(default="GOOD", description="Качество данных: GOOD, COMM_ERROR, CALC_ERROR")
    unit: Optional[str] = Field(default=None, description="Инженерная единица измерения")

    def to_dict(self) -> Dict[str, Any]:
        return {
            "recorded_at": self.recorded_at,
            "device_id": self.device_id,
            "channel_id": self.channel_id,
            "channel_type": self.channel_type,
            "raw_value": self.raw_value,
            "eng_value": self.eng_value,
            "quality": self.quality,
            "unit": self.unit,
        }

    @classmethod
    def from_channel_payload(
        cls,
        device_id: str,
        ch_payload: Dict[str, Any],
        default_timestamp: Optional[str] = None,
    ) -> Optional[DataPointDTO]:
        """Создает экземпляр DataPointDTO из словаря канала среза опроса ModbusPoller."""
        if not isinstance(ch_payload, dict):
            return None

        channel_id = str(ch_payload.get("channel_id", "")).strip()
        if not channel_id:
            return None

        ch_type = str(ch_payload.get("type", "AI")).strip()
        ts = str(ch_payload.get("timestamp") or default_timestamp or datetime.datetime.now(datetime.timezone.utc).isoformat())

        raw_val = ch_payload.get("raw_value")
        raw_float: Optional[float] = None
        if raw_val is not None:
            try:
                raw_float = float(raw_val)
            except (ValueError, TypeError):
                raw_float = None

        val = ch_payload.get("value")
        eng_float: Optional[float] = None
        if isinstance(val, bool):
            eng_float = 1.0 if val else 0.0
        elif val is not None:
            try:
                eng_float = float(val)
            except (ValueError, TypeError):
                eng_float = None

        quality = str(ch_payload.get("quality", "GOOD")).strip()
        unit = ch_payload.get("unit")
        unit_str = str(unit).strip() if unit is not None else None

        return cls(
            recorded_at=ts,
            device_id=device_id,
            channel_id=channel_id,
            channel_type=ch_type,
            raw_value=raw_float,
            eng_value=eng_float,
            quality=quality,
            unit=unit_str,
        )
