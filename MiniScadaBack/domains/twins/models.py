"""
SQLModel сущности и DTO для цифровых двойников (Digital Twins).
Спроектировано строго по схеме Common/digital_twin.schema.json.
"""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional, Union
from sqlmodel import Field, SQLModel

TwinType = Literal["equipment", "tank", "warehouse", "conveyor", "custom"]
RelationType = Literal["feeds_into", "consumes_from", "is_part_of", "depends_on"]
PropertyValue = Union[str, int, float, bool]


class TwinChannelBinding(SQLModel):
    """Привязка свойства цифрового двойника к физическому каналу телеметрии Modbus-устройства."""
    role: str = Field(..., min_length=1, description="Логическая роль параметра в двойнике (например, pressure, level, speed)")
    device_id: str = Field(..., min_length=1, description="Идентификатор устройства Modbus")
    channel_id: str = Field(..., min_length=1, description="Идентификатор канала в устройстве")
    label: Optional[str] = Field(default=None, description="Отображаемое наименование параметра")
    meta: Dict[str, str] = Field(default_factory=dict, description="Дополнительные метаданные канала")


class TwinRelation(SQLModel):
    """Топологическая связь с другим цифровым двойником в графе производства."""
    relation_type: RelationType = Field(
        ...,
        description="Тип связи: feeds_into, consumes_from, is_part_of, depends_on",
    )
    target_twin_id: str = Field(
        ...,
        min_length=1,
        description="ID целевого цифрового двойника",
    )


class DigitalTwinConfig(SQLModel):
    """
    Спецификация конфигурации цифрового двойника.
    Соответствует содержимому config в таблице scada_configs при kind = 'twin'.
    """
    schema_version: str = Field(default="1.0", description="Версия схемы цифрового двойника")
    twin_id: str = Field(
        ...,
        min_length=1,
        regex=r"^[a-zA-Z0-9_-]+$",
        description="Уникальный строковый идентификатор двойника",
    )
    name: str = Field(..., min_length=1, description="Отображаемое наименование двойника")
    type: TwinType = Field(default="equipment", description="Тип технологического узла")
    description: Optional[str] = Field(default=None, description="Подробное описание агрегата")
    properties: Dict[str, PropertyValue] = Field(
        default_factory=dict,
        description="Статические паспортные характеристики (мощность, объем, номинал)",
    )
    channels: List[TwinChannelBinding] = Field(
        default_factory=list,
        description="Привязанные каналы телеметрии",
    )
    relations: List[TwinRelation] = Field(
        default_factory=list,
        description="Связи в топологическом графе с другими двойниками",
    )


# -----------------------------------------------------------------------------
# DTO для API
# -----------------------------------------------------------------------------


class TwinImportPayload(SQLModel):
    """Тело запроса на пакетный импорт конфигураций цифровых двойников."""
    twins: List[DigitalTwinConfig] = Field(..., description="Список спецификаций цифровых двойников")
    replace: bool = Field(default=False, description="Заменять ли существующий список двойников целиком")


class TwinsListResponse(SQLModel):
    """Ответ со списком цифровых двойников."""
    twins: List[DigitalTwinConfig] = Field(default_factory=list, description="Список конфигураций двойников")


class TwinImportResponse(SQLModel):
    """Ответ на операцию импорта цифровых двойников."""
    success: bool
    imported: int
    total: int


class TwinDeleteResponse(SQLModel):
    """Ответ на операцию удаления цифрового двойника."""
    success: bool
    deleted_id: str

