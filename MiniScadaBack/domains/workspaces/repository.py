"""
Единый паттерн Repository для управления рабочими пространствами (Workspaces)
и полиморфными конфигурациями (Devices, Twins, Dashboard).
Устраняет Dual Write Path: все мутации проходят через единый Unit of Work (AsyncSession).
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Generic, List, Optional, Sequence, Type, TypeVar, Union

from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import delete, select
from sqlmodel.ext.asyncio.session import AsyncSession

from MiniScadaBack.domains.devices.models import DeviceConfig
from MiniScadaBack.domains.twins.models import DigitalTwinConfig
from MiniScadaBack.domains.workspaces.models import (
    ScadaConfig,
    Workspace,
    WorkspaceCreate,
    WorkspaceRead,
    WorkspaceSummaryRead,
    WorkspaceUpdate,
    utc_now_iso,
)

logger = logging.getLogger("MiniScadaBack.WorkspaceRepository")

T = TypeVar("T", bound=Union[BaseModel, Dict[str, Any]])


class ScadaConfigRepository(Generic[T]):
    """
    Обобщенный (Generic) репозиторий для полиморфных документов в таблице scada_configs.
    Параметризуется типом модели T (например, DeviceConfig, DigitalTwinConfig или Dict[str, Any])
    и дискриминатором kind ('device', 'twin', 'dashboard').
    """

    def __init__(
        self,
        session: AsyncSession,
        kind: str,
        model_cls: Optional[Type[T]] = None,
    ) -> None:
        self.session = session
        self.kind = kind
        self.model_cls = model_cls

    def _to_dict(self, item: Union[T, Dict[str, Any]]) -> Dict[str, Any]:
        """Преобразует модель или словарь в чистый словарь для сохранения в JSONB/JSON."""
        if isinstance(item, BaseModel):
            return item.model_dump(mode="json")
        return dict(item)

    def _to_model(self, data: Dict[str, Any]) -> T:
        """Валидирует и восстанавливает типизированную модель из словаря БД."""
        if self.model_cls is not None and issubclass(self.model_cls, BaseModel):
            return self.model_cls.model_validate(data)
        return data  # type: ignore

    async def list_by_workspace(self, workspace_id: str) -> List[T]:
        """Возвращает список всех конфигураций заданного kind для указанного рабочего пространства."""
        stmt = (
            select(ScadaConfig)
            .where(
                ScadaConfig.workspace_id == workspace_id,
                ScadaConfig.kind == self.kind,
            )
            .order_by(ScadaConfig.config_id)
        )
        records = (await self.session.exec(stmt)).all()
        return [self._to_model(r.config) for r in records]

    async def get(self, workspace_id: str, config_id: str) -> Optional[T]:
        """Загружает конкретный документ конфигурации по составному ключу (workspace_id, kind, config_id)."""
        stmt = select(ScadaConfig).where(
            ScadaConfig.workspace_id == workspace_id,
            ScadaConfig.kind == self.kind,
            ScadaConfig.config_id == config_id,
        )
        record = (await self.session.exec(stmt)).first()
        return self._to_model(record.config) if record else None

    async def save(
        self,
        workspace_id: str,
        config_id: str,
        item: Union[T, Dict[str, Any]],
    ) -> T:
        """
        Атомарный UPSERT конфигурации. Если запись существует — обновляет config и updated_at,
        иначе вставляет новую запись в scada_configs.
        """
        raw_dict = self._to_dict(item)
        stmt = select(ScadaConfig).where(
            ScadaConfig.workspace_id == workspace_id,
            ScadaConfig.kind == self.kind,
            ScadaConfig.config_id == config_id,
        )
        record = (await self.session.exec(stmt)).first()
        now_ts = utc_now_iso()

        if record:
            record.config = raw_dict
            record.updated_at = now_ts
        else:
            record = ScadaConfig(
                workspace_id=workspace_id,
                kind=self.kind,
                config_id=config_id,
                config=raw_dict,
                updated_at=now_ts,
            )
            self.session.add(record)

        await self.session.flush()
        return self._to_model(record.config)

    async def save_batch(
        self,
        workspace_id: str,
        items: Sequence[Union[T, Dict[str, Any]]],
        id_field: str = "device_id",
        replace: bool = False,
    ) -> List[T]:
        """
        Пакетное сохранение конфигураций.
        :param replace: если True, предварительно удаляет все существующие записи данного kind для пространства.
        """
        if replace:
            await self.delete_all(workspace_id)

        saved_results: List[T] = []
        for item in items:
            raw = self._to_dict(item)
            config_id = str(raw.get(id_field, "")).strip()
            if not config_id:
                raise ValueError(f"Отсутствует обязательное поле '{id_field}' в конфигурации {raw}")
            saved = await self.save(workspace_id, config_id, raw)
            saved_results.append(saved)

        return saved_results

    async def delete(self, workspace_id: str, config_id: str) -> bool:
        """Удаляет одну конфигурацию. Возвращает True, если запись была найдена и удалена."""
        stmt = select(ScadaConfig).where(
            ScadaConfig.workspace_id == workspace_id,
            ScadaConfig.kind == self.kind,
            ScadaConfig.config_id == config_id,
        )
        record = (await self.session.exec(stmt)).first()
        if record:
            await self.session.delete(record)
            await self.session.flush()
            return True
        return False

    async def delete_all(self, workspace_id: str) -> int:
        """Удаляет все конфигурации данного kind для указанного пространства."""
        stmt = delete(ScadaConfig).where(
            ScadaConfig.workspace_id == workspace_id,
            ScadaConfig.kind == self.kind,
        )
        result = await self.session.exec(stmt)
        await self.session.flush()
        return result.rowcount or 0

    async def count_by_workspace(self, workspace_id: str) -> int:
        """Возвращает количество записей данного kind в пространстве."""
        stmt = select(func.count(ScadaConfig.config_id)).where(
            ScadaConfig.workspace_id == workspace_id,
            ScadaConfig.kind == self.kind,
        )
        count_val = (await self.session.exec(stmt)).one()
        return int(count_val)


class WorkspaceRepository:
    """
    Единый репозиторий рабочих пространств и конфигураций MiniScada.
    Обеспечивает транзакционное управление жизненным циклом пространств,
    а также доступ к типизированным коллекциям устройств и цифровых двойников.
    """

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        # Типизированные sub-репозитории для исключения дублирования SQL-кода
        self.devices = ScadaConfigRepository[DeviceConfig](session, kind="device", model_cls=DeviceConfig)
        self.twins = ScadaConfigRepository[DigitalTwinConfig](session, kind="twin", model_cls=DigitalTwinConfig)
        self.dashboards = ScadaConfigRepository[Dict[str, Any]](session, kind="dashboard")

    async def list_workspaces(self) -> List[WorkspaceSummaryRead]:
        """
        Возвращает список всех рабочих пространств с подсчетом количества
        устройств и двойников без проблемы N+1 запросов.
        """
        stmt_ws = select(Workspace).order_by(Workspace.name)
        workspaces = (await self.session.exec(stmt_ws)).all()

        # Агрегируем счетчики сущностей за один группирующий запрос
        stmt_counts = (
            select(
                ScadaConfig.workspace_id,
                ScadaConfig.kind,
                func.count(ScadaConfig.config_id),
            )
            .group_by(ScadaConfig.workspace_id, ScadaConfig.kind)
        )
        counts_res = (await self.session.exec(stmt_counts)).all()

        counts_map: Dict[tuple[str, str], int] = {
            (ws_id, kind): cnt for ws_id, kind, cnt in counts_res
        }

        summaries: List[WorkspaceSummaryRead] = []
        for ws in workspaces:
            summaries.append(
                WorkspaceSummaryRead(
                    workspace_id=ws.workspace_id,
                    name=ws.name,
                    description=ws.description,
                    is_active=ws.is_active,
                    device_count=counts_map.get((ws.workspace_id, "device"), 0),
                    twin_count=counts_map.get((ws.workspace_id, "twin"), 0),
                    created_at=ws.created_at,
                    updated_at=ws.updated_at,
                )
            )
        return summaries

    async def get_workspace(self, workspace_id: str) -> Optional[WorkspaceRead]:
        """
        Загружает полное рабочее пространство с включенными конфигурациями
        устройств, цифровых двойников и дашборда.
        """
        stmt_ws = select(Workspace).where(Workspace.workspace_id == workspace_id)
        ws = (await self.session.exec(stmt_ws)).first()
        if not ws:
            return None

        # Загружаем все связанные полиморфные конфигурации
        stmt_cfg = (
            select(ScadaConfig)
            .where(ScadaConfig.workspace_id == workspace_id)
            .order_by(ScadaConfig.config_id)
        )
        configs = (await self.session.exec(stmt_cfg)).all()

        devices = [c.config for c in configs if c.kind == "device"]
        twins = [c.config for c in configs if c.kind == "twin"]
        dashboard = next((c.config for c in configs if c.kind == "dashboard"), None)

        return WorkspaceRead(
            workspace_id=ws.workspace_id,
            name=ws.name,
            description=ws.description,
            is_active=ws.is_active,
            created_at=ws.created_at,
            updated_at=ws.updated_at,
            devices=devices,
            twins=twins,
            dashboard=dashboard,
        )

    async def get_active_workspace(self) -> Optional[WorkspaceRead]:
        """Возвращает текущее активное рабочее пространство со всеми конфигурациями."""
        stmt = select(Workspace).where(Workspace.is_active == True)  # noqa: E712
        active_ws = (await self.session.exec(stmt)).first()
        if not active_ws:
            return None
        return await self.get_workspace(active_ws.workspace_id)

    async def create_workspace(self, data: WorkspaceCreate) -> WorkspaceRead:
        """
        Атомарно создает новое рабочее пространство и сохраняет все дочерние
        конфигурации устройств, двойников и дашборда.
        """
        if data.is_active:
            # Гарантируем инвариант: активно не более одного рабочего пространства
            await self._deactivate_all_workspaces()

        now_ts = utc_now_iso()
        ws = Workspace(
            workspace_id=data.workspace_id or None,  # Сгенерирует UUID по умолчанию
            name=data.name,
            description=data.description,
            is_active=data.is_active,
            created_at=now_ts,
            updated_at=now_ts,
        )
        self.session.add(ws)
        await self.session.flush()

        # Сохраняем вложенные устройства
        if data.devices:
            await self.devices.save_batch(ws.workspace_id, data.devices, id_field="device_id")

        # Сохраняем вложенных цифровых двойников
        if data.twins:
            await self.twins.save_batch(ws.workspace_id, data.twins, id_field="twin_id")

        # Сохраняем дашборд
        if data.dashboard:
            await self.dashboards.save(ws.workspace_id, "main", data.dashboard)

        full_ws = await self.get_workspace(ws.workspace_id)
        assert full_ws is not None
        return full_ws

    async def update_workspace(
        self,
        workspace_id: str,
        data: WorkspaceUpdate,
    ) -> Optional[WorkspaceRead]:
        """
        Обновляет атрибуты рабочего пространства и его конфигурации в единой транзакции.
        """
        stmt = select(Workspace).where(Workspace.workspace_id == workspace_id)
        ws = (await self.session.exec(stmt)).first()
        if not ws:
            return None

        if data.name is not None:
            ws.name = data.name
        if data.description is not None:
            ws.description = data.description

        if data.is_active is not None:
            if data.is_active:
                await self._deactivate_all_workspaces(exclude_id=workspace_id)
                ws.is_active = True
            else:
                ws.is_active = False

        ws.updated_at = utc_now_iso()
        await self.session.flush()

        # При передаче списков конфигураций выполняем синхронизацию
        if data.devices is not None:
            await self.devices.save_batch(workspace_id, data.devices, id_field="device_id", replace=True)

        if data.twins is not None:
            await self.twins.save_batch(workspace_id, data.twins, id_field="twin_id", replace=True)

        if data.dashboard is not None:
            await self.dashboards.save(workspace_id, "main", data.dashboard)

        return await self.get_workspace(workspace_id)

    async def save_workspace(
        self,
        data: Union[WorkspaceCreate, WorkspaceRead],
        make_active: Optional[bool] = None,
    ) -> WorkspaceRead:
        """
        Универсальный UPSERT рабочего пространства:
        создает новое или полностью обновляет существующее.
        """
        target_ws_id = data.workspace_id
        existing = await self.get_workspace(target_ws_id) if target_ws_id else None

        active_flag = make_active if make_active is not None else data.is_active

        if existing:
            update_dto = WorkspaceUpdate(
                name=data.name,
                description=data.description,
                is_active=active_flag,
                devices=data.devices,
                twins=data.twins,
                dashboard=data.dashboard,
            )
            updated = await self.update_workspace(existing.workspace_id, update_dto)
            assert updated is not None
            return updated
        else:
            create_dto = WorkspaceCreate(
                workspace_id=target_ws_id,
                name=data.name,
                description=data.description,
                is_active=active_flag,
                devices=data.devices,
                twins=data.twins,
                dashboard=data.dashboard,
            )
            return await self.create_workspace(create_dto)

    async def set_active(self, workspace_id: str) -> Optional[WorkspaceRead]:
        """
        Атомарно активирует указанное рабочее пространство, деактивируя все остальные.
        """
        stmt = select(Workspace).where(Workspace.workspace_id == workspace_id)
        ws = (await self.session.exec(stmt)).first()
        if not ws:
            return None

        await self._deactivate_all_workspaces(exclude_id=workspace_id)
        ws.is_active = True
        ws.updated_at = utc_now_iso()
        await self.session.flush()

        return await self.get_workspace(workspace_id)

    async def delete_workspace(self, workspace_id: str) -> bool:
        """
        Удаляет рабочее пространство. Благодаря ON DELETE CASCADE в scada_configs
        все связанные конфигурации удаляются базой данных автоматически.
        """
        stmt = select(Workspace).where(Workspace.workspace_id == workspace_id)
        ws = (await self.session.exec(stmt)).first()
        if not ws:
            return False

        await self.session.delete(ws)
        await self.session.flush()
        return True

    async def _deactivate_all_workspaces(self, exclude_id: Optional[str] = None) -> None:
        """Сбрасывает флаг is_active для всех пространств."""
        stmt = select(Workspace).where(Workspace.is_active == True)  # noqa: E712
        if exclude_id:
            stmt = stmt.where(Workspace.workspace_id != exclude_id)
        active_list = (await self.session.exec(stmt)).all()
        for ws in active_list:
            ws.is_active = False
            ws.updated_at = utc_now_iso()
        await self.session.flush()
