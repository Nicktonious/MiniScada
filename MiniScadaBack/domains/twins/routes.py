"""
FastAPI маршруты для управления конфигурациями цифровых двойников (Digital Twins).
Интегрирован с DigitalTwinService как проекция поверх активного пространства.
"""

from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status

from MiniScadaBack.dependencies import get_twin_service
from MiniScadaBack.domains.twins.models import (
    DigitalTwinConfig,
    TwinImportPayload,
    TwinsResponse,
)
from MiniScadaBack.domains.twins.service import DigitalTwinService
from MiniScadaBack.domains.workspaces.service import (
    NoActiveWorkspaceError,
    WorkspaceValidationError,
)

router = APIRouter(prefix="/twins", tags=["Digital Twins"])


@router.get(
    "",
    response_model=TwinsResponse,
    summary="Получить список цифровых двойников",
    description="Возвращает реестр цифровых двойников активного рабочего пространства.",
)
@router.get("/", response_model=TwinsResponse, include_in_schema=False)
async def list_twins(
    service: DigitalTwinService = Depends(get_twin_service),
) -> TwinsResponse:
    """Возвращает реестр цифровых двойников активного пространства."""
    twins = await service.list_twins()
    return TwinsResponse(twins=twins)


@router.get(
    "/graph",
    response_model=Dict[str, Any],
    summary="Получить граф топологических связей цифровых двойников",
    description="Возвращает узлы (nodes) и связи (edges) между цифровыми двойниками для визуализации в UI.",
)
async def get_twins_graph(
    service: DigitalTwinService = Depends(get_twin_service),
) -> Dict[str, Any]:
    """Возвращает топологический граф двойников."""
    return await service.get_twins_graph()


@router.get(
    "/{twin_id}",
    response_model=DigitalTwinConfig,
    summary="Получить конфигурацию цифрового двойника",
    description="Возвращает полную конфигурацию двойника и его привязок по идентификатору.",
    responses={404: {"description": "Цифровой двойник не найден"}},
)
async def get_twin(
    twin_id: str = Path(..., description="Уникальный строковый идентификатор двойника"),
    service: DigitalTwinService = Depends(get_twin_service),
) -> DigitalTwinConfig:
    """Возвращает конфигурацию конкретного цифрового двойника."""
    twin = await service.get_twin(twin_id)
    if twin is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Цифровой двойник '{twin_id}' не найден в активном пространстве",
        )
    return twin


@router.post(
    "/import",
    response_model=TwinsResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Импортировать пакет цифровых двойников",
    description="Пакетно сохраняет конфигурации цифровых двойников и возвращает актуальный реестр двойников.",
    responses={
        400: {"description": "Нет активного пространства или ошибка валидации топологии/привязок"}
    },
)
async def import_twins(
    payload: TwinImportPayload,
    replace: bool = Query(default=False, description="Заменить существующих двойников вместо дополнения"),
    service: DigitalTwinService = Depends(get_twin_service),
) -> TwinsResponse:
    """Пакетный импорт спецификаций цифровых двойников. Всегда возвращает актуальный список двойников."""
    try:
        await service.import_twins(twins=payload.twins, replace=replace)
        all_twins = await service.list_twins()
        return TwinsResponse(twins=all_twins)
    except (NoActiveWorkspaceError, WorkspaceValidationError) as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.put(
    "/{twin_id}",
    response_model=TwinsResponse,
    summary="Создать или обновить цифровой двойник",
    description="Сохраняет конфигурацию отдельного цифрового двойника и возвращает актуальный реестр двойников.",
    responses={
        400: {"description": "Нет активного пространства или ошибка валидации связей"},
    },
)
async def save_twin(
    twin_id: str = Path(..., description="Уникальный строковый идентификатор двойника"),
    payload: DigitalTwinConfig = ...,
    service: DigitalTwinService = Depends(get_twin_service),
) -> TwinsResponse:
    """Создает или обновляет спецификацию цифрового двойника. Всегда возвращает актуальный список двойников."""
    try:
        payload.twin_id = twin_id
        await service.save_twin(payload)
        all_twins = await service.list_twins()
        return TwinsResponse(twins=all_twins)
    except (NoActiveWorkspaceError, WorkspaceValidationError) as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.delete(
    "/{twin_id}",
    response_model=TwinsResponse,
    summary="Удалить цифровой двойник",
    description="Удаляет спецификацию цифрового двойника и возвращает актуальный реестр двойников.",
    responses={
        400: {"description": "Нет активного пространства"},
        404: {"description": "Цифровой двойник не найден"},
    },
)
async def delete_twin(
    twin_id: str = Path(..., description="Уникальный строковый идентификатор удаляемого двойника"),
    service: DigitalTwinService = Depends(get_twin_service),
) -> TwinsResponse:
    """Удаляет цифровой двойник из активного пространства. Всегда возвращает актуальный список двойников."""
    try:
        deleted = await service.delete_twin(twin_id=twin_id)
        if not deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Цифровой двойник '{twin_id}' не найден в активном пространстве",
            )
        all_twins = await service.list_twins()
        return TwinsResponse(twins=all_twins)
    except NoActiveWorkspaceError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
