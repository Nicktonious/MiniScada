"""
SQLModel сущности и DTO для Modbus TCP устройств и технологических сигналов (каналов).
Спроектировано строго по схеме Common/config.schema.json.
"""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from sqlmodel import Field, SQLModel

ChannelType = Literal["DI", "DO", "AI"]
ModbusTable = Literal["discrete_inputs", "coils", "input_registers", "holding_registers"]


class TcpEndpoint(SQLModel):
    """Параметры сетевого подключения Modbus TCP."""
    host: str = Field(..., min_length=1, description="IP-адрес или доменное имя Modbus TCP сервера")
    port: int = Field(default=502, ge=1, le=65535, description="TCP порт")
    timeout_ms: int = Field(default=2000, ge=50, description="Таймаут ожидания ответа в миллисекундах")


class PhysicalRange(SQLModel):
    """Физический диапазон аналогового датчика (AI)."""
    min_val: float = Field(..., description="Минимальное значение физической величины")
    max_val: float = Field(..., description="Максимальное значение физической величины")
    unit: str = Field(..., description="Инженерная единица измерения (bar, °C, mA, %...)")
    raw_min: int = Field(default=0, description="Минимальный отсчет сырого АЦП / регистра")
    raw_max: int = Field(default=65535, description="Максимальный отсчет сырого АЦП / регистра")


class AICoefficient(SQLModel):
    """Параметры регистра хранения калибровочного коэффициента (k или b)."""
    table: str = Field(default="holding_registers", description="Таблица регистров Modbus")
    address: int = Field(..., ge=0, le=65535, description="0-based начальный адрес Holding Register")
    data_type: str = Field(default="float32", description="Тип данных (float32 занимает 2 регистра)")
    default_value: float = Field(default=0.0, description="Значение по умолчанию")


class AICoefficients(SQLModel):
    """Коэффициенты линейного масштабирования y = k * x + b."""
    k: AICoefficient
    b: AICoefficient


class ChannelConfig(SQLModel):
    """Спецификация отдельного канала ввода-вывода (AI, DI или DO)."""
    channel_id: str = Field(..., min_length=1, description="Уникальный строковый идентификатор канала")
    name: str = Field(..., min_length=1, description="Технологическое наименование сигнала")
    alias: Optional[str] = Field(default=None, description="Пользовательский отображаемый псевдоним")
    type: ChannelType = Field(..., description="Тип канала: DI, DO или AI")
    table: str = Field(..., description="Таблица Modbus (discrete_inputs, coils, input_registers, holding_registers)")
    address: int = Field(..., ge=0, le=65535, description="0-based адрес регистра Modbus")
    unit: Optional[str] = Field(default=None, description="Единица измерения")
    hidden: bool = Field(default=False, description="Флаг скрытия канала в интерфейсе")
    physical_range: Optional[PhysicalRange] = Field(default=None, description="Диапазон для AI")
    coefficients: Optional[AICoefficients] = Field(default=None, description="Коэффициенты y=kx+b для AI")


class DevicePolling(SQLModel):
    """Параметры такта опроса устройства."""
    poll_interval_ms: int = Field(default=5000, ge=100, description="Период опроса устройства в миллисекундах")
    enabled: bool = Field(default=True, description="Флаг активности опроса")


class DeviceConfig(SQLModel):
    """
    Полная спецификация конфигурации устройства Modbus TCP.
    Соответствует содержимому config в таблице scada_configs при kind = 'device'.
    """
    schema_version: str = Field(default="1.0", description="Версия схемы конфигурации")
    device_id: str = Field(
        ...,
        min_length=1,
        regex=r"^[a-zA-Z0-9_-]+$",
        description="Уникальный строковый идентификатор устройства (slug)",
    )
    name: str = Field(..., min_length=1, description="Человекочитаемое наименование устройства")
    description: Optional[str] = Field(default=None, description="Подробное описание модуля или узла")
    slave_id: int = Field(default=1, ge=1, le=247, description="Modbus Unit ID / Slave ID")
    enabled: bool = Field(default=True, description="Флаг включения опроса устройства")
    tcp: TcpEndpoint = Field(..., description="Параметры сетевого подключения Modbus TCP")
    polling: Optional[DevicePolling] = Field(default=None, description="Настройки опроса")
    channels: List[ChannelConfig] = Field(default_factory=list, description="Список каналов устройства")

    @property
    def di_channels(self) -> List[ChannelConfig]:
        """Каналы дискретного ввода (DI)."""
        return [c for c in self.channels if c.type == "DI"]

    @property
    def do_channels(self) -> List[ChannelConfig]:
        """Каналы дискретного вывода (DO)."""
        return [c for c in self.channels if c.type == "DO"]

    @property
    def ai_channels(self) -> List[ChannelConfig]:
        """Каналы аналогового ввода (AI)."""
        return [c for c in self.channels if c.type == "AI"]


# -----------------------------------------------------------------------------
# DTO для API
# -----------------------------------------------------------------------------


class DeviceStatePatch(SQLModel):
    """Тело запроса на включение/выключение опроса устройства."""
    enabled: bool = Field(..., description="Флаг включения опроса устройства")


class DeviceSummaryRead(SQLModel):
    """Краткая сводка об устройстве для списка."""
    device_id: str
    name: str
    slave_id: int
    enabled: bool
    endpoint: str
    channel_count: int


class DeviceBatchStatePatch(SQLModel):
    """Тело запроса на групповое изменение флага активности опрашиваемых устройств."""
    device_ids: List[str] = Field(..., description="Список строковых идентификаторов устройств")
    enabled: bool = Field(..., description="Флаг активности")


class DeviceImportPayload(SQLModel):
    """Тело запроса на пакетный импорт конфигураций устройств."""
    devices: List[DeviceConfig] = Field(..., description="Список полных конфигураций устройств")
    replace: bool = Field(default=False, description="Заменять ли существующий список устройств целиком")


class DevicesListResponse(SQLModel):
    """Ответ со списком конфигураций устройств."""
    devices: List[DeviceConfig] = Field(default_factory=list, description="Список конфигураций устройств")


class DeviceImportResponse(SQLModel):
    """Ответ на операцию импорта конфигураций устройств."""
    success: bool
    imported: int
    total: int

