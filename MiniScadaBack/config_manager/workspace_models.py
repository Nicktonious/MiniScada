"""
DTO (Data Transfer Objects) для рабочих пространств (Workspaces).
Рабочее пространство представляет собой именованный набор конфигураций устройств Modbus
и связанных цифровых двойников, сохраняемый в базе данных.
"""

from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator


class WorkspaceSummaryDTO(BaseModel):
    """Краткая сводная информация о рабочем пространстве для списков и карточек выбора."""
    workspace_id: str
    name: str
    description: Optional[str] = None
    is_active: bool = False
    device_count: int = 0
    twin_count: int = 0
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class WorkspaceSavePayloadDTO(BaseModel):
    """Тело запроса на создание или обновление рабочего пространства."""
    workspace_id: Optional[str] = None
    name: str = Field(..., min_length=1, description="Наименование рабочего пространства")
    description: Optional[str] = Field(default=None, description="Описание или назначение конфигурации")
    is_active: bool = Field(default=False, description="Флаг активации после сохранения")
    devices: List[Dict[str, Any]] = Field(default_factory=list, description="Список конфигураций устройств Modbus")
    twins: List[Dict[str, Any]] = Field(default_factory=list, description="Список конфигураций цифровых двойников")
    dashboard: Optional[Dict[str, Any]] = Field(default=None, description="Конфигурация дашборда мониторинга")

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Название рабочего пространства не может быть пустым")
        return trimmed


class WorkspaceDTO(BaseModel):
    """Полное представление рабочего пространства с включенными конфигурациями."""
    workspace_id: str
    name: str
    description: Optional[str] = None
    is_active: bool = False
    devices: List[Dict[str, Any]] = Field(default_factory=list)
    twins: List[Dict[str, Any]] = Field(default_factory=list)
    dashboard: Optional[Dict[str, Any]] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    @classmethod
    def generate_id(cls) -> str:
        """Генерирует уникальный строковый UUID для нового рабочего пространства."""
        return str(uuid.uuid4())

    def to_dict(self) -> Dict[str, Any]:
        """Сериализует объект в словарь для ответов REST API."""
        return {
            "workspace_id": self.workspace_id,
            "name": self.name,
            "description": self.description,
            "is_active": self.is_active,
            "devices": self.devices,
            "twins": self.twins,
            "dashboard": self.dashboard,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }

    def to_summary(self) -> WorkspaceSummaryDTO:
        """Формирует краткую сводку для списков."""
        return WorkspaceSummaryDTO(
            workspace_id=self.workspace_id,
            name=self.name,
            description=self.description,
            is_active=self.is_active,
            device_count=len(self.devices),
            twin_count=len(self.twins),
            created_at=self.created_at,
            updated_at=self.updated_at,
        )
