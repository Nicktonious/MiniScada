"""
FastAPI маршруты для управления рабочими пространствами (Workspaces).
Интегрирован с WorkspaceService через внедрение зависимостей (Dependency Injection).
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Path, status

from MiniScadaBack.dependencies import get_workspace_service
from MiniScadaBack.domains.workspaces.models import (
    WorkspaceCreate,
    WorkspaceRead,
    WorkspaceSummaryRead,
    WorkspaceUpdate,
)
from MiniScadaBack.domains.workspaces.service import (
    WorkspaceNotFoundError,
    WorkspaceService,
    WorkspaceValidationError,
)

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.get(
    "",
    response_model=List[WorkspaceSummaryRead],
    summary="Получить список всех рабочих пространств",
    description="Возвращает краткую сводку по всем сохраненным рабочим пространствам со счетчиками устройств и двойников.",
)
@router.get("/", response_model=List[WorkspaceSummaryRead], include_in_schema=False)
async def list_workspaces(
    service: WorkspaceService = Depends(get_workspace_service),
) -> List[WorkspaceSummaryRead]:
    """Возвращает реестр всех рабочих пространств."""
    return await service.list_workspaces()


@router.get(
    "/active",
    response_model=Optional[WorkspaceRead],
    summary="Получить текущее активное рабочее пространство",
    description="Возвращает полное представление активного пространства со всеми вложенными конфигурациями (устройства, двойники, дашборд).",
)
async def get_active_workspace(
    service: WorkspaceService = Depends(get_workspace_service),
) -> Optional[WorkspaceRead]:
    """Возвращает активное рабочее пространство со всеми дочерними конфигурациями."""
    return await service.get_active_workspace()


@router.get(
    "/{workspace_id}",
    response_model=WorkspaceRead,
    summary="Получить рабочее пространство по идентификатору",
    description="Возвращает полную структуру конфигурации указанного рабочего пространства.",
    responses={404: {"description": "Рабочее пространство не найдено"}},
)
async def get_workspace(
    workspace_id: str = Path(..., description="Идентификатор рабочего пространства (UUID или строковый ключ)"),
    service: WorkspaceService = Depends(get_workspace_service),
) -> WorkspaceRead:
    """Возвращает полную спецификацию рабочего пространства."""
    ws = await service.get_workspace(workspace_id)
    if ws is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Рабочее пространство '{workspace_id}' не найдено",
        )
    return ws


@router.post(
    "",
    response_model=WorkspaceRead,
    status_code=status.HTTP_201_CREATED,
    summary="Создать новое рабочее пространство",
    description="Атомарно создает рабочее пространство и сохраняет вложенные конфигурации устройств, двойников и дашборда.",
    responses={400: {"description": "Ошибка валидации схемы или топологии"}},
)
@router.post("/", response_model=WorkspaceRead, status_code=status.HTTP_201_CREATED, include_in_schema=False)
async def create_workspace(
    payload: WorkspaceCreate,
    service: WorkspaceService = Depends(get_workspace_service),
) -> WorkspaceRead:
    """Создает новое рабочее пространство и валидирует его конфигурацию."""
    try:
        return await service.create_workspace(payload)
    except WorkspaceValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.put(
    "/{workspace_id}",
    response_model=WorkspaceRead,
    summary="Обновить существующее рабочее пространство",
    description="Обновляет метаданные рабочего пространства и дочерние конфигурации в единой транзакции.",
    responses={
        400: {"description": "Ошибка валидации конфигурации"},
        404: {"description": "Рабочее пространство не найдено"},
    },
)
async def update_workspace(
    workspace_id: str = Path(..., description="Идентификатор обновляемого пространства"),
    payload: WorkspaceUpdate = ...,
    service: WorkspaceService = Depends(get_workspace_service),
) -> WorkspaceRead:
    """Обновляет параметры пространства и состав его конфигураций."""
    try:
        return await service.update_workspace(workspace_id=workspace_id, data=payload)
    except WorkspaceNotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except WorkspaceValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post(
    "/{workspace_id}/activate",
    response_model=WorkspaceRead,
    summary="Активировать рабочее пространство",
    description="Атомарно активирует указанное рабочее пространство и деактивирует все остальные.",
    responses={404: {"description": "Рабочее пространство не найдено"}},
)
async def activate_workspace(
    workspace_id: str = Path(..., description="Идентификатор активируемого пространства"),
    service: WorkspaceService = Depends(get_workspace_service),
) -> WorkspaceRead:
    """Переключает активное пространство и мгновенно оповещает рантайм."""
    try:
        return await service.activate_workspace(workspace_id=workspace_id)
    except WorkspaceNotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.delete(
    "/{workspace_id}",
    response_model=Dict[str, Any],
    summary="Удалить рабочее пространство",
    description="Удаляет рабочее пространство и каскадно очищает связанные с ним конфигурации.",
    responses={404: {"description": "Рабочее пространство не найдено"}},
)
async def delete_workspace(
    workspace_id: str = Path(..., description="Идентификатор удаляемого пространства"),
    service: WorkspaceService = Depends(get_workspace_service),
) -> Dict[str, Any]:
    """Удаляет указанное рабочее пространство."""
    try:
        success = await service.delete_workspace(workspace_id=workspace_id)
        return {"success": success, "deleted_id": workspace_id}
    except WorkspaceNotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
