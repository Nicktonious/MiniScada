"""
DTO (Data Transfer Objects) для конфигурации Цифровых двойников (Digital Twins).
Поддерживает как списочный формат привязки каналов (`channels: [...]`),
так и словарный формат (`telemetry: { "<role>": { "device_id": "...", "channel_id": "..." } }`).
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, model_validator


class TwinChannelBindingDTO(BaseModel):
    """Привязка физического канала устройства к цифровому двойнику с дополнительной метаинформацией."""
    role: str = Field(..., min_length=1, description="Логическая роль/ключ параметра в рамках двойника")
    device_id: str = Field(..., min_length=1, description="Идентификатор источника (устройства Modbus)")
    channel_id: str = Field(..., min_length=1, description="Идентификатор канала в источнике")
    label: Optional[str] = Field(default=None, description="Пользовательское название параметра в двойнике")
    meta: Dict[str, str] = Field(default_factory=dict, description="Произвольные метаданные канала (группа, теги, уставки)")


class TwinRelationDTO(BaseModel):
    """Связь цифрового двойника с другим цифровым двойником."""
    relation_type: str = Field(..., min_length=1, description="Тип связи (feeds_into, is_part_of, consumes_from и т.д.)")
    target_twin_id: str = Field(..., min_length=1, description="ID целевого цифрового двойника")


class DigitalTwinDTO(BaseModel):
    """DTO описания цифрового двойника сложного устройства или технологического узла."""
    schema_version: str = Field(default="1.0", description="Версия схемы")
    twin_id: str = Field(..., min_length=1, description="Уникальный идентификатор цифрового двойника")
    name: str = Field(..., min_length=1, description="Отображаемое наименование двойника")
    type: str = Field(default="equipment", description="Тип узла (equipment, tank, warehouse, conveyor, custom)")
    description: Optional[str] = Field(default=None, description="Описание цифрового двойника")
    properties: Dict[str, Any] = Field(default_factory=dict, description="Статические паспортные свойства (Key-Value)")
    channels: List[TwinChannelBindingDTO] = Field(default_factory=list, description="Сгруппированные каналы с метаданными")
    relations: List[TwinRelationDTO] = Field(default_factory=list, description="Связи с другими цифровыми двойниками")

    @model_validator(mode="before")
    @classmethod
    def _normalize_input(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data

        normalized = dict(data)

        # Если передан словарный блок telemetry вместо или вместе с channels
        raw_channels = normalized.get("channels")
        raw_telemetry = normalized.get("telemetry")

        if not isinstance(raw_channels, list) and isinstance(raw_telemetry, dict):
            converted_channels: List[Dict[str, Any]] = []
            for role_key, binding in raw_telemetry.items():
                if isinstance(binding, dict):
                    device_id = str(binding.get("device_id", "")).strip()
                    channel_id = str(binding.get("channel_id", "")).strip()
                    if device_id and channel_id:
                        raw_meta = binding.get("meta")
                        meta_dict = (
                            {str(k): str(v) for k, v in raw_meta.items()}
                            if isinstance(raw_meta, dict)
                            else {}
                        )
                        converted_channels.append({
                            "role": str(binding.get("role") or role_key),
                            "device_id": device_id,
                            "channel_id": channel_id,
                            "label": binding.get("label"),
                            "meta": meta_dict,
                        })
            normalized["channels"] = converted_channels
        elif isinstance(raw_channels, list):
            cleaned_channels: List[Dict[str, Any]] = []
            for idx, item in enumerate(raw_channels):
                if isinstance(item, TwinChannelBindingDTO):
                    cleaned_channels.append(item.model_dump())
                elif isinstance(item, dict):
                    item_copy = dict(item)
                    if not item_copy.get("role"):
                        item_copy["role"] = str(item_copy.get("channel_id") or f"param_{idx + 1}")
                    raw_meta = item_copy.get("meta")
                    if isinstance(raw_meta, dict):
                        item_copy["meta"] = {str(k): str(v) for k, v in raw_meta.items()}
                    else:
                        item_copy["meta"] = {}
                    cleaned_channels.append(item_copy)
            normalized["channels"] = cleaned_channels

        # Валидация на отсутствие самоссылок в relations
        twin_id = str(normalized.get("twin_id", "")).strip()
        raw_relations = normalized.get("relations")
        if isinstance(raw_relations, list) and twin_id:
            filtered_relations = []
            for rel in raw_relations:
                if isinstance(rel, TwinRelationDTO):
                    if rel.target_twin_id != twin_id:
                        filtered_relations.append(rel)
                elif isinstance(rel, dict):
                    if str(rel.get("target_twin_id", "")).strip() != twin_id:
                        filtered_relations.append(rel)
            normalized["relations"] = filtered_relations

        return normalized

    def to_storage_dict(self) -> Dict[str, Any]:
        """Сериализует цифровой двойник в словарь для сохранения в JSON/БД (включая поле telemetry для совместимости)."""
        data = self.model_dump()
        telemetry_map: Dict[str, Dict[str, Any]] = {}
        for ch in self.channels:
            entry: Dict[str, Any] = {
                "device_id": ch.device_id,
                "channel_id": ch.channel_id,
            }
            if ch.label:
                entry["label"] = ch.label
            if ch.meta:
                entry["meta"] = dict(ch.meta)
            telemetry_map[ch.role] = entry
        data["telemetry"] = telemetry_map
        return data
