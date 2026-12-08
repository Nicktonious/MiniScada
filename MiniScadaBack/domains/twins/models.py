"""
SQLModel сущности и DTO для цифровых двойников (Digital Twins) по стандарту DTDL v2/v3.
Спроектировано в строгом соответствии со схемой Common/digital_twin.schema.json.
Включает: Telemetry, Properties (Desired/Reported), Components и Relationships.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Literal, Optional, Union
from pydantic import BaseModel, ConfigDict, Field, field_validator

TwinType = Literal["equipment", "tank", "warehouse", "conveyor", "custom"]
DTDLSchemaType = Literal["double", "float", "integer", "long", "boolean", "string", "dateTime"]
PropertyValue = Union[str, int, float, bool]


class ChannelBinding(BaseModel):
    """Привязка параметра к физическому каналу Modbus-устройства."""
    model_config = ConfigDict(populate_by_name=True)

    device_id: str = Field(..., min_length=1, description="Идентификатор устройства Modbus")
    channel_id: str = Field(..., min_length=1, description="Идентификатор канала в устройстве")


class DTDLTelemetry(BaseModel):
    """
    Телеметрия цифрового двойника по спецификации DTDL (read-only поток временных рядов).
    """
    model_config = ConfigDict(populate_by_name=True)

    name: str = Field(..., min_length=1, description="Программное имя потока телеметрии")
    label: Optional[str] = Field(default=None, description="Отображаемое наименование параметра")
    schema_: DTDLSchemaType = Field(default="double", alias="schema", description="Тип данных схемы DTDL")
    unit: Optional[str] = Field(default=None, description="Инженерная единица измерения величины")
    binding: ChannelBinding = Field(..., description="Привязка к Modbus каналу")

    @property
    def schema(self) -> DTDLSchemaType:
        return self.schema_


class PropertyDesired(BaseModel):
    """
    Желаемое состояние / уставка, заданная оператором или алгоритмом SCADA.
    """
    model_config = ConfigDict(populate_by_name=True)

    value: PropertyValue = Field(..., description="Значение уставки")
    schema_: Optional[DTDLSchemaType] = Field(default=None, alias="schema", description="Тип схемы данных")
    unit: Optional[str] = Field(default=None, description="Единица измерения уставки")

    @property
    def schema(self) -> Optional[DTDLSchemaType]:
        return self.schema_


class PropertyReported(BaseModel):
    """
    Фактически подтвержденное состояние из регистров Modbus или паспортных данных.
    """
    model_config = ConfigDict(populate_by_name=True)

    value: Optional[PropertyValue] = Field(default=None, description="Фактическое значение")
    schema_: Optional[DTDLSchemaType] = Field(default=None, alias="schema", description="Тип схемы данных")
    unit: Optional[str] = Field(default=None, description="Единица измерения")
    binding: Optional[ChannelBinding] = Field(default=None, description="Опциональная привязка к регистру Modbus")
    last_sync: Optional[str] = Field(default=None, description="Метка времени подтверждения (ISO 8601)")

    @property
    def schema(self) -> Optional[DTDLSchemaType]:
        return self.schema_


class TwinProperties(BaseModel):
    """
    Свойства цифрового двойника: разделение на Desired (уставки) и Reported (факт).
    """
    model_config = ConfigDict(populate_by_name=True)

    desired: Dict[str, PropertyDesired] = Field(default_factory=dict, description="Уставки SCADA")
    reported: Dict[str, PropertyReported] = Field(default_factory=dict, description="Фактическое состояние")


class TwinComponent(BaseModel):
    """
    Компонент сложного цифрового двойника (вложенный узел, собираемый из интерфейса).
    """
    model_config = ConfigDict(populate_by_name=True)

    name: str = Field(..., min_length=1, description="Отображаемое имя компонента")
    component_model: str = Field(..., description="DTMI идентификатор интерфейса компонента")
    description: Optional[str] = Field(default=None, description="Описание компонента")
    telemetry: List[DTDLTelemetry] = Field(default_factory=list, description="Потоки телеметрии компонента")
    properties: TwinProperties = Field(default_factory=TwinProperties, description="Свойства компонента")


class TwinRelationship(BaseModel):
    """
    Топологическая связь с другим цифровым двойником в графе производства.
    """
    model_config = ConfigDict(populate_by_name=True)

    name: str = Field(..., min_length=1, description="Имя связи (например: feeds_into, consumes_from, is_part_of, depends_on)")
    target_twin_id: str = Field(..., min_length=1, pattern=r"^[a-zA-Z0-9_-]+$", description="ID целевого цифрового двойника")
    properties: Dict[str, Any] = Field(default_factory=dict, description="Параметры связи (диаметр, пропускная способность и т.д.)")


class DigitalTwinConfig(BaseModel):
    """
    Спецификация цифрового двойника в стандарте DTDL v2.0 (без команд и ивентов).
    Хранится в scada_configs при kind = 'twin'.
    """
    model_config = ConfigDict(populate_by_name=True)

    schema_version: str = Field(default="2.0", description="Версия схемы DTDL (2.0)")
    twin_id: str = Field(
        ...,
        min_length=1,
        pattern=r"^[a-zA-Z0-9_-]+$",
        description="Уникальный строковый идентификатор двойника",
    )
    name: str = Field(..., min_length=1, description="Отображаемое наименование двойника")
    dtdl_model_id: str = Field(
        default="dtmi:miniscada:models:equipment;2",
        description="Digital Twin Model Identifier (DTMI)",
    )
    type: Optional[TwinType] = Field(default="equipment", description="Категория технологического узла")
    description: Optional[str] = Field(default=None, description="Инженерное описание узла")

    telemetry: List[DTDLTelemetry] = Field(
        default_factory=list,
        description="Потоки телеметрии датчиков",
    )
    properties: TwinProperties = Field(
        default_factory=TwinProperties,
        description="Свойства двойника (Desired и Reported)",
    )
    components: Dict[str, TwinComponent] = Field(
        default_factory=dict,
        description="Вложенные компоненты двойника",
    )
    relationships: List[TwinRelationship] = Field(
        default_factory=list,
        description="Связи в графе топологии",
    )

    @field_validator("dtdl_model_id")
    @classmethod
    def validate_dtmi(cls, v: str) -> str:
        pattern = r"^dtmi:[a-zA-Z0-9_:-]+;[0-9]+$"
        if not re.match(pattern, v):
            raise ValueError(f"Невалидный DTMI формат: '{v}'. Ожидается вид 'dtmi:miniscada:category:Model;2'")
        return v


# -----------------------------------------------------------------------------
# DTO для API
# -----------------------------------------------------------------------------


class TwinImportPayload(BaseModel):
    """Тело запроса на пакетный импорт DTDL конфигураций цифровых двойников."""
    twins: List[DigitalTwinConfig] = Field(..., description="Список DTDL-двойников")
    replace: bool = Field(default=False, description="Заменять ли существующий список двойников целиком")


class TwinsResponse(BaseModel):
    """Единый ответ API цифровых двойников: всегда возвращает актуальный массив двойников."""
    twins: List[DigitalTwinConfig] = Field(default_factory=list, description="Список конфигураций DTDL-двойников")


TwinsListResponse = TwinsResponse
