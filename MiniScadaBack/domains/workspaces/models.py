"""
SQLModel сущности и DTO для рабочих пространств (Workspaces) и полиморфных конфигураций (ScadaConfig).
Спроектировано строго по схеме Common/sql/001_scada_configs.sql.
"""

from __future__ import annotations

import datetime
import uuid
from typing import Any, Dict, List, Literal, Optional

from sqlalchemy import CheckConstraint, Column, Index
from sqlmodel import Field, SQLModel

from MiniScadaBack.database.session import JSON_VARIANT

ConfigKind = Literal["device", "twin", "dashboard"]


def utc_now_iso() -> str:
    """Возвращает текущую метку времени UTC в формате ISO 8601."""
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


# -----------------------------------------------------------------------------
# Базовые схемы (Schemas)
# -----------------------------------------------------------------------------


class WorkspaceBase(SQLModel):
    """Базовые атрибуты рабочего пространства."""
    name: str = Field(
        ...,
        min_length=1,
        index=True,
        description="Уникальное наименование рабочего пространства",
    )
    description: Optional[str] = Field(
        default=None,
        description="Краткое описание технологического объекта или стенда",
    )
    is_active: bool = Field(
        default=False,
        index=True,
        description="Флаг активности рабочего пространства (активно не более одного)",
    )


# -----------------------------------------------------------------------------
# Таблицы базы данных (ORM Entities)
# -----------------------------------------------------------------------------


class Workspace(WorkspaceBase, table=True):
    """
    Таблица scada_workspaces.
    Именованный контейнер для проектных конфигураций (устройства, двойники, дашборды).
    """
    __tablename__ = "scada_workspaces"

    workspace_id: str = Field(
        default_factory=lambda: str(uuid.uuid4()),
        primary_key=True,
        description="Строковый UUID идентификатор рабочего пространства",
    )
    created_at: str = Field(
        default_factory=utc_now_iso,
        description="Метка времени создания (ISO 8601)",
    )
    updated_at: str = Field(
        default_factory=utc_now_iso,
        description="Метка времени последнего изменения (ISO 8601)",
    )


class ScadaConfig(SQLModel, table=True):
    """
    Таблица scada_configs.
    Единое нормализованное хранилище полиморфных документов конфигураций в JSONB/JSON.
    Составной первичный ключ: (workspace_id, kind, config_id).
    """
    __tablename__ = "scada_configs"

    workspace_id: str = Field(
        primary_key=True,
        foreign_key="scada_workspaces.workspace_id",
        ondelete="CASCADE",
        index=True,
        description="ID родительского рабочего пространства",
    )
    kind: str = Field(
        primary_key=True,
        index=True,
        description="Дискриминатор типа конфигурации ('device', 'twin', 'dashboard')",
    )
    config_id: str = Field(
        primary_key=True,
        description="Идентификатор конкретной сущности (совпадает с device_id, twin_id или 'main')",
    )
    config: Dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSON_VARIANT, nullable=False),
        description="JSON/JSONB документ с полным описанием конфигурации",
    )
    updated_at: str = Field(
        default_factory=utc_now_iso,
        description="Метка времени обновления конфигурации",
    )

    __table_args__ = (
        Index("idx_scada_configs_workspace_kind", "workspace_id", "kind"),
        CheckConstraint("kind IN ('device', 'twin', 'dashboard')", name="check_scada_configs_kind"),
    )


# -----------------------------------------------------------------------------
# DTO для API (Запросы и Ответы)
# -----------------------------------------------------------------------------


class WorkspaceCreate(WorkspaceBase):
    """Тело запроса на создание нового рабочего пространства."""
    workspace_id: Optional[str] = None
    devices: List[Dict[str, Any]] = Field(
        default_factory=list,
        description="Список конфигураций устройств Modbus TCP",
    )
    twins: List[Dict[str, Any]] = Field(
        default_factory=list,
        description="Список конфигураций цифровых двойников",
    )
    dashboard: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Конфигурация дашборда мониторинга сигналов",
    )


class WorkspaceUpdate(SQLModel):
    """Тело запроса на обновление существующего рабочего пространства."""
    name: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None
    devices: Optional[List[Dict[str, Any]]] = None
    twins: Optional[List[Dict[str, Any]]] = None
    dashboard: Optional[Dict[str, Any]] = None


class WorkspaceSummaryRead(WorkspaceBase):
    """Краткая сводка о рабочем пространстве для списков и селекторов."""
    workspace_id: str
    device_count: int = 0
    twin_count: int = 0
    created_at: str
    updated_at: str


class WorkspaceRead(WorkspaceBase):
    """Полное представление рабочего пространства со всеми вложенными конфигурациями."""
    workspace_id: str
    created_at: str
    updated_at: str
    devices: List[Dict[str, Any]] = Field(default_factory=list)
    twins: List[Dict[str, Any]] = Field(default_factory=list)
    dashboard: Optional[Dict[str, Any]] = None
