"""
SQLModel сущности и DTO для временных рядов (Time-Series) телеметрии каналов.
Спроектировано строго по схеме Common/sql/002_telemetry_history.sql.
"""

from __future__ import annotations

import datetime
from typing import Any, Dict, List, Optional, Union

from pydantic import computed_field
from sqlalchemy import BigInteger, Column, DateTime, Index, Integer, TypeDecorator
from sqlalchemy.dialects.postgresql import TIMESTAMP
from sqlmodel import Field, SQLModel


class DateTimeUTC(TypeDecorator):
    """
    Кроссплатформенный тип даты и времени с поддержкой часового пояса.
    - В PostgreSQL транслируется в TIMESTAMPTZ (TIMESTAMP WITH TIME ZONE).
    - В SQLite прозрачно сериализует datetime/ISO-строки и десериализует обратно в Python datetime.
    """
    impl = DateTime(timezone=True)
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(TIMESTAMP(timezone=True))
        return dialect.type_descriptor(DateTime(timezone=True))

    def process_bind_param(self, value: Any, dialect: Any) -> Optional[datetime.datetime]:
        if value is None:
            return None
        if isinstance(value, str):
            clean_str = value.replace("Z", "+00:00")
            return datetime.datetime.fromisoformat(clean_str)
        if isinstance(value, (datetime.date, datetime.datetime)):
            if isinstance(value, datetime.date) and not isinstance(value, datetime.datetime):
                return datetime.datetime.combine(value, datetime.time.min, tzinfo=datetime.timezone.utc)
            if value.tzinfo is None:
                return value.replace(tzinfo=datetime.timezone.utc)
            return value
        return value

    def process_result_value(self, value: Any, dialect: Any) -> Optional[datetime.datetime]:
        if value is None:
            return None
        if isinstance(value, str):
            clean_str = value.replace("Z", "+00:00")
            return datetime.datetime.fromisoformat(clean_str)
        return value


# -----------------------------------------------------------------------------
# Базовые схемы (Schemas)
# -----------------------------------------------------------------------------


class TelemetryPointBase(SQLModel):
    """Базовые поля точки среза телеметрии технологического сигнала."""
    device_id: str = Field(
        ...,
        min_length=1,
        index=True,
        description="Идентификатор Modbus TCP устройства",
    )
    channel_id: str = Field(
        ...,
        min_length=1,
        index=True,
        description="Идентификатор канала опроса",
    )
    channel_type: str = Field(
        ...,
        description="Тип канала (AI, DI, DO)",
    )
    raw_value: Optional[float] = Field(
        default=None,
        description="Сырое целочисленное/битовое значение из регистра Modbus",
    )
    eng_value: Optional[float] = Field(
        default=None,
        description="Инженерное физическое или логическое вычисленное значение (y=kx+b)",
    )
    quality: str = Field(
        default="GOOD",
        description="Флаг качества данных (GOOD, COMM_ERROR, CALC_ERROR)",
    )
    unit: Optional[str] = Field(
        default=None,
        description="Инженерная единица измерения (°C, bar, mA...)",
    )


# -----------------------------------------------------------------------------
# Таблица базы данных (ORM Entity)
# -----------------------------------------------------------------------------


class TelemetryHistoryRecord(TelemetryPointBase, table=True):
    """
    Таблица scada_channel_telemetry_history.
    Хранилище временных рядов (Time-Series) для аналитики, трендов и графиков.
    """
    __tablename__ = "scada_channel_telemetry_history"

    id: Optional[int] = Field(
        default=None,
        sa_column=Column(
            BigInteger().with_variant(Integer, "sqlite"),
            primary_key=True,
            autoincrement=True,
        ),
        description="Уникальный суррогатный первичный ключ (BIGSERIAL / AUTOINCREMENT)",
    )
    recorded_at: datetime.datetime = Field(
        sa_column=Column(DateTimeUTC, nullable=False, index=True),
        description="Метка времени фиксации значения (TIMESTAMPTZ)",
    )

    __table_args__ = (
        Index("idx_telemetry_history_query", "device_id", "channel_id", "recorded_at"),
        Index("idx_telemetry_history_timestamp", "recorded_at"),
    )


# -----------------------------------------------------------------------------
# DTO для API и сервисов опроса
# -----------------------------------------------------------------------------


class TelemetryPointCreate(TelemetryPointBase):
    """DTO создания новой точки телеметрии (из очереди ModbusPoller или пакета истории)."""
    recorded_at: Optional[Union[datetime.datetime, str]] = Field(
        default=None,
        description="Метка времени фиксации (если не указана, берется текущее время UTC)",
    )

    @classmethod
    def from_channel_payload(
        cls,
        device_id: str,
        ch_payload: Dict[str, Any],
        default_timestamp: Optional[Union[str, datetime.datetime]] = None,
    ) -> Optional[TelemetryPointCreate]:
        """Фабрика для создания точки телеметрии из словаря среза канала ModbusPoller."""
        if not isinstance(ch_payload, dict):
            return None

        channel_id = str(ch_payload.get("channel_id", "")).strip()
        if not channel_id:
            return None

        ch_type = str(ch_payload.get("type", "AI")).strip()
        ts = ch_payload.get("timestamp") or default_timestamp or datetime.datetime.now(datetime.timezone.utc)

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


class TelemetryPointRead(TelemetryPointBase):
    """DTO чтения точки истории телеметрии из API."""
    id: int
    recorded_at: datetime.datetime


class TelemetryFilter(SQLModel):
    """Параметры фильтрации при выборке исторических трендов."""
    device_id: Optional[str] = Field(default=None, description="Фильтр по устройству")
    channel_id: Optional[str] = Field(default=None, description="Фильтр по каналу")
    from_time: Optional[Union[datetime.datetime, str]] = Field(default=None, description="Начало периода выборки")
    to_time: Optional[Union[datetime.datetime, str]] = Field(default=None, description="Окончание периода выборки")
    limit: int = Field(default=1000, ge=1, le=10000, description="Максимальное количество точек")


class TelemetryHistoryResponse(SQLModel):
    """Ответ API с историческими точками телеметрии."""
    count: int = Field(..., description="Количество возвращенных точек")
    points: List[TelemetryPointRead] = Field(default_factory=list, description="Список точек телеметрии")
