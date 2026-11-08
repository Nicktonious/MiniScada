"""
Сервисный слой управления цифровыми двойниками (DigitalTwinService).
Является проекцией поверх активного рабочего пространства (WorkspaceService):
- исключает Dual Write Path, гарантируя сохранение в scada_configs активного пространства;
- контролирует ссылочную целостность привязок параметров к реальным каналам Modbus;
- контролирует топологическую связность графа цифровых двойников.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, Any, Dict, List, Optional, Sequence

from MiniScadaBack.domains.twins.models import DigitalTwinConfig

if TYPE_CHECKING:
    from MiniScadaBack.domains.workspaces.service import WorkspaceService

logger = logging.getLogger("MiniScadaBack.DigitalTwinService")


class DigitalTwinService:
    """
    Application Service для работы с цифровыми двойниками (Digital Twins).
    Проецирует операции над двойниками на текущее активное рабочее пространство.
    """

    def __init__(self, workspace_service: WorkspaceService) -> None:
        self.workspace_service = workspace_service

    async def list_twins(self) -> List[DigitalTwinConfig]:
        """
        Возвращает реестр цифровых двойников активного рабочего пространства.
        """
        return await self.workspace_service.get_active_twins()

    async def get_twin(self, twin_id: str) -> Optional[DigitalTwinConfig]:
        """
        Загружает конкретный цифровой двойник по его уникальному строковому ID.
        """
        twins = await self.list_twins()
        for twin in twins:
            if twin.twin_id == twin_id:
                return twin
        return None

    async def save_twin(self, twin: DigitalTwinConfig) -> DigitalTwinConfig:
        """
        Создает или обновляет спецификацию цифрового двойника в активном рабочем пространстве.
        Проводит семантическую валидацию привязок каналов.
        """
        return await self.workspace_service.save_twin_in_active_workspace(twin)

    async def import_twins(
        self,
        twins: Sequence[DigitalTwinConfig],
        replace: bool = False,
    ) -> int:
        """
        Пакетный импорт конфигураций цифровых двойников в активное рабочее пространство.
        """
        return await self.workspace_service.import_twins_to_active_workspace(
            twins=twins,
            replace=replace,
        )

    async def delete_twin(self, twin_id: str) -> bool:
        """
        Удаляет спецификацию цифрового двойника из активного пространства.
        """
        return await self.workspace_service.delete_twin_from_active_workspace(twin_id)

    async def get_twins_graph(self) -> Dict[str, Any]:
        """
        Формирует граф топологических связей цифровых двойников (узлы и ребра)
        для визуализации мнемосхемы и графа в React UI.
        """
        twins = await self.list_twins()
        nodes = []
        edges = []

        for twin in twins:
            nodes.append({
                "id": twin.twin_id,
                "label": twin.name,
                "type": twin.type,
                "channel_count": len(twin.channels),
            })
            for rel in twin.relations:
                edges.append({
                    "source": twin.twin_id,
                    "target": rel.target_twin_id,
                    "relation_type": rel.relation_type,
                })

        return {"nodes": nodes, "edges": edges}
