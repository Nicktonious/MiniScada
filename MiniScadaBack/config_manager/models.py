"""
Внутренние DTO (Data Transfer Objects) для представления конфигурации Modbus TCP устройств.
"""

from __future__ import annotations

from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class TcpEndpointDTO(BaseModel):
    """Параметры сетевого подключения Modbus TCP."""
    host: str = Field(..., description="IP-адрес или hostname Modbus TCP сервера")
    port: int = Field(default=502, ge=1, le=65535, description="Порт Modbus TCP")
    timeout_ms: int = Field(default=2000, ge=50, description="Таймаут сетевого запроса в мс")


class PhysicalRangeDTO(BaseModel):
    """Физический диапазон аналогового датчика."""
    min_val: float = Field(..., description="Минимальное значение физической величины")
    max_val: float = Field(..., description="Максимальное значение физической величины")
    unit: str = Field(..., description="Единица измерения (bar, °C, mA...)")
    raw_min: int = Field(default=0, description="Минимальный отсчет сырого регистра/АЦП")
    raw_max: int = Field(default=65535, description="Максимальный отсчет сырого регистра/АЦП")


class AICoefficientDTO(BaseModel):
    """Параметры регистра калибровочного коэффициента (k или b) в Holding Registers."""
    table: str = Field(default="holding_registers", description="Таблица регистров")
    address: int = Field(..., ge=0, le=65535, description="Начальный 0-based адрес Holding Register")
    data_type: str = Field(default="float32", description="Тип данных (float32 занимает 2 регистра)")
    default_value: float = Field(default=0.0, description="Значение по умолчанию")


class AICoefficientsDTO(BaseModel):
    """Коэффициенты линейного масштабирования y = k * x + b."""
    k: AICoefficientDTO
    b: AICoefficientDTO


class ChannelDTO(BaseModel):
    """DTO описания канала ввода-вывода (DI, DO или AI)."""
    channel_id: str = Field(..., description="Уникальный идентификатор канала")
    name: str = Field(..., description="Название канала")
    alias: Optional[str] = Field(default=None, description="Пользовательское отображаемое имя (псевдоним)")
    type: Literal["DI", "DO", "AI"] = Field(..., description="Тип канала")
    table: str = Field(..., description="Таблица Modbus (discrete_inputs, coils, input_registers)")
    address: int = Field(..., ge=0, le=65535, description="0-based адрес регистра")
    unit: Optional[str] = Field(default=None, description="Единица измерения канала")
    hidden: bool = Field(default=False, description="Флаг скрытия канала в интерфейсе")
    physical_range: Optional[PhysicalRangeDTO] = None
    coefficients: Optional[AICoefficientsDTO] = None


class DeviceDTO(BaseModel):
    """DTO описания Modbus TCP устройства."""
    device_id: str = Field(..., description="Идентификатор устройства")
    name: str = Field(..., description="Название устройства")
    slave_id: int = Field(..., ge=1, le=247, description="Modbus Unit ID / Slave ID")
    enabled: bool = Field(default=True, description="Флаг активности опроса конфигурации устройства")
    tcp: TcpEndpointDTO = Field(..., description="Сетевые параметры Modbus TCP")
    channels: List[ChannelDTO] = Field(default_factory=list, description="Список каналов устройства")

    @property
    def di_channels(self) -> List[ChannelDTO]:
        """Каналы дискретного ввода (DI)."""
        return [c for c in self.channels if c.type == "DI"]

    @property
    def do_channels(self) -> List[ChannelDTO]:
        """Каналы дискретного вывода (DO)."""
        return [c for c in self.channels if c.type == "DO"]

    @property
    def ai_channels(self) -> List[ChannelDTO]:
        """Каналы аналогового ввода (AI)."""
        return [c for c in self.channels if c.type == "AI"]
