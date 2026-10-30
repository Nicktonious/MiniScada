"""
DTO (Data Transfer Objects) для конфигурации Цифровых двойников (Digital Twins).

Каноничный формат хранения: `channels: [...]` (привязки телеметрии). Устаревший словарный
формат `telemetry: { "<role>": {...} }` принимается только на входе и конвертируется в `channels`;
при сохранении блок `telemetry` не пишется (нет дублирования данных).
"""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional, Union, get_args

from pydantic import BaseModel, Field, field_validator, model_validator

TwinType = Literal["equipment", "tank", "warehouse", "conveyor", "custom"]
RelationType = Literal["feeds_into", "consumes_from", "is_part_of", "depends_on"]

TWIN_TYPES: tuple[str, ...] = get_args(TwinType)
RELATION_TYPES: tuple[str, ...] = get_args(RelationType)

PropertyValue = Union[str, int, float, bool]


class TwinChannelBindingDTO(BaseModel):
    """Привязка физического канала устройства к цифровому двойнику с дополнительной метаинформацией."""
    role: str = Field(..., min_length=1, description="Логическая роль/ключ параметра в рамках двойника")
    device_id: str = Field(..., min_length=1, description="Идентификатор источника (устройства Modbus)")
    channel_id: str = Field(..., min_length=1, description="Идентификатор канала в источнике")
    label: Optional[str] = Field(default=None, description="Пользовательское название параметра в двойнике")
    meta: Dict[str, str] = Field(default_factory=dict, description="Произвольные метаданные канала (группа, теги, уставки)")


class TwinRelationDTO(BaseModel):
    """Связь цифрового двойника с другим цифровым двойником."""
    relation_type: RelationType = Field(..., description="Тип связи: feeds_into, consumes_from, is_part_of, depends_on")
    target_twin_id: str = Field(..., min_length=1, description="ID целевого цифрового двойника")


class DigitalTwinDTO(BaseModel):
    """DTO описания цифрового двойника сложного устройства или технологического узла."""
    schema_version: str = Field(default="1.0", description="Версия схемы")
    twin_id: str = Field(..., min_length=1, pattern=r"^[a-zA-Z0-9_-]+$", description="Уникальный идентификатор цифрового двойника")
    name: str = Field(..., min_length=1, description="Отображаемое наименование двойника")
    type: TwinType = Field(default="equipment", description="Тип узла (equipment, tank, warehouse, conveyor, custom)")
    description: Optional[str] = Field(default=None, description="Описание цифрового двойника")
    properties: Dict[str, PropertyValue] = Field(default_factory=dict, description="Статические паспортные свойства (Key-Value, скалярные значения)")
    channels: List[TwinChannelBindingDTO] = Field(default_factory=list, description="Подключенная телеметрия: каналы с метаданными")
    relations: List[TwinRelationDTO] = Field(default_factory=list, description="Связи с другими цифровыми двойниками")

    @field_validator("twin_id", "name", mode="before")
    @classmethod
    def _strip_strings(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="before")
    @classmethod
    def _normalize_input(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data

        normalized = dict(data)

        # Легаси-вход: словарный блок telemetry вместо списка channels
        raw_channels = normalized.get("channels")
        raw_telemetry = normalized.pop("telemetry", None)

        if not isinstance(raw_channels, list) and isinstance(raw_telemetry, dict):
            converted_channels: List[Dict[str, Any]] = []
            for role_key, binding in raw_telemetry.items():
                if not isinstance(binding, dict):
                    continue
                converted_channels.append({
                    "role": str(binding.get("role") or role_key),
                    "device_id": str(binding.get("device_id", "")).strip(),
                    "channel_id": str(binding.get("channel_id", "")).strip(),
                    "label": binding.get("label"),
                    "meta": binding.get("meta"),
                })
            raw_channels = converted_channels

        if isinstance(raw_channels, list):
            cleaned_channels: List[Any] = []
            for idx, item in enumerate(raw_channels):
                if isinstance(item, TwinChannelBindingDTO):
                    cleaned_channels.append(item.model_dump())
                elif isinstance(item, dict):
                    item_copy = dict(item)
                    if not item_copy.get("role"):
                        item_copy["role"] = str(item_copy.get("channel_id") or f"param_{idx + 1}")
                    raw_meta = item_copy.get("meta")
                    item_copy["meta"] = (
                        {str(k): str(v) for k, v in raw_meta.items()}
                        if isinstance(raw_meta, dict)
                        else {}
                    )
                    cleaned_channels.append(item_copy)
                else:
                    cleaned_channels.append(item)
            normalized["channels"] = cleaned_channels

        return normalized

    @model_validator(mode="after")
    def _validate_integrity(self) -> "DigitalTwinDTO":
        roles = [ch.role for ch in self.channels]
        duplicate_roles = sorted({r for r in roles if roles.count(r) > 1})
        if duplicate_roles:
            raise ValueError(f"Дублирующиеся роли каналов в двойнике '{self.twin_id}': {duplicate_roles}")

        seen_relations: set[tuple[str, str]] = set()
        for rel in self.relations:
            if rel.target_twin_id == self.twin_id:
                raise ValueError(f"Двойник '{self.twin_id}' не может ссылаться сам на себя в relations")
            key = (rel.relation_type, rel.target_twin_id)
            if key in seen_relations:
                raise ValueError(
                    f"Дублирующаяся связь {rel.relation_type} -> {rel.target_twin_id} в двойнике '{self.twin_id}'"
                )
            seen_relations.add(key)

        return self

    def to_storage_dict(self) -> Dict[str, Any]:
        """Сериализует цифровой двойник в каноничный словарь для JSON/JSONB (без дублирующего блока telemetry)."""
        return self.model_dump()
