"""
FastAPI маршруты для управления конфигурациями устройств Modbus TCP (Devices).
Интегрирован с DeviceService как проекция поверх активного пространства.
"""

from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status

from MiniScadaBack.dependencies import get_device_service
from MiniScadaBack.domains.devices.models import (
    DeviceBatchStatePatch,
    DeviceConfig,
    DeviceImportPayload,
    DeviceImportResponse,
    DevicesListResponse,
    DeviceStatePatch,
)
from MiniScadaBack.domains.devices.service import DeviceService
from MiniScadaBack.domains.workspaces.service import (
    NoActiveWorkspaceError,
    WorkspaceValidationError,
)

router = APIRouter(prefix="/devices", tags=["Devices"])


@router.get(
    "",
    response_model=DevicesListResponse,
    summary="Получить список конфигураций устройств",
    description="Возвращает список устройств активного рабочего пространства (с опциональной фильтрацией active_only).",
)
@router.get("/", response_model=DevicesListResponse, include_in_schema=False)
async def list_devices(
    active_only: bool = Query(default=False, description="Возвращать только устройства с включенным опросом"),
    service: DeviceService = Depends(get_device_service),
) -> DevicesListResponse:
    """Возвращает реестр устройств активного пространства."""
    devices = await service.list_devices(active_only=active_only)
    return DevicesListResponse(devices=devices)


@router.get(
    "/{device_id}",
    response_model=DeviceConfig,
    summary="Получить конфигурацию одного устройства",
    description="Возвращает полную конфигурацию устройства по его идентификатору из активного рабочего пространства.",
    responses={404: {"description": "Устройство не найдено"}},
)
async def get_device(
    device_id: str = Path(..., description="Строковый идентификатор устройства"),
    service: DeviceService = Depends(get_device_service),
) -> DeviceConfig:
    """Возвращает конфигурацию устройства по его ID."""
    dev = await service.get_device(device_id)
    if dev is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Устройство '{device_id}' не найдено в активном рабочем пространстве",
        )
    return dev


@router.post(
    "/import",
    response_model=DeviceImportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Импортировать пакет конфигураций устройств",
    description="Пакетно сохраняет конфигурации устройств в активное рабочее пространство.",
    responses={
        400: {"description": "Нет активного пространства или ошибка валидации конфигураций"}
    },
)
async def import_devices(
    payload: DeviceImportPayload,
    replace: bool = Query(default=False, description="Заменить существующие устройства вместо дополнения"),
    service: DeviceService = Depends(get_device_service),
) -> DeviceImportResponse:
    """Пакетный импорт устройств в активное пространство."""
    try:
        imported_count = await service.import_devices(devices=payload.devices, replace=replace)
        all_devices = await service.list_devices()
        return DeviceImportResponse(
            success=True,
            imported=imported_count,
            total=len(all_devices),
        )
    except (NoActiveWorkspaceError, WorkspaceValidationError) as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.patch(
    "/state",
    response_model=Dict[str, Any],
    summary="Групповое включение/выключение опроса устройств",
    description="Массово обновляет статус enabled для переданного списка идентификаторов устройств.",
    responses={400: {"description": "Нет активного пространства"}},
)
async def patch_devices_state(
    payload: DeviceBatchStatePatch,
    service: DeviceService = Depends(get_device_service),
) -> Dict[str, Any]:
    """Массово включает или выключает опрос устройств."""
    try:
        updated = await service.set_devices_batch_enabled(
            device_ids=payload.device_ids,
            enabled=payload.enabled,
        )
        return {"success": True, "updated": updated, "enabled": payload.enabled}
    except NoActiveWorkspaceError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.patch(
    "/{device_id}/state",
    response_model=Dict[str, Any],
    summary="Включить или выключить опрос конкретного устройства",
    description="Обновляет флаг активности опроса для одного устройства.",
    responses={
        400: {"description": "Нет активного пространства"},
        404: {"description": "Устройство не найдено"},
    },
)
async def patch_device_state(
    device_id: str = Path(..., description="Строковый идентификатор устройства"),
    payload: DeviceStatePatch = ...,
    service: DeviceService = Depends(get_device_service),
) -> Dict[str, Any]:
    """Включает или выключает опрос отдельного устройства."""
    try:
        dev = await service.set_device_enabled(device_id=device_id, enabled=payload.enabled)
        if dev is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Устройство '{device_id}' не найдено в активном пространстве",
            )
        return {"success": True, "device_id": device_id, "enabled": dev.enabled}
    except NoActiveWorkspaceError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.put(
    "/{device_id}",
    response_model=DeviceConfig,
    summary="Обновить или создать конфигурацию устройства",
    description="Сохраняет полную спецификацию устройства и его каналов в активное рабочее пространство.",
    responses={
        400: {"description": "Нет активного пространства или ошибка валидации"},
    },
)
async def save_device(
    device_id: str = Path(..., description="Строковый идентификатор устройства"),
    payload: DeviceConfig = ...,
    service: DeviceService = Depends(get_device_service),
) -> DeviceConfig:
    """Сохраняет конфигурацию устройства в активное пространство."""
    try:
        payload.device_id = device_id
        return await service.save_device(payload)
    except (NoActiveWorkspaceError, WorkspaceValidationError) as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
