import { apiClient } from '../api/apiClient.ts';
import type { IDeviceConfigCompat } from '../utils/deviceAdapter.ts';

export interface IDevicesApiResponse {
    readonly count: number;
    readonly active_count?: number;
    readonly device?: IDeviceConfigCompat;
    readonly devices: readonly IDeviceConfigCompat[];
}

/**
 * Запрашивает список всех конфигураций устройств с бэкенда (`GET /api/devices`).
 */
export async function fetchDevicesFromApi(): Promise<readonly IDeviceConfigCompat[]> {
    const data = await apiClient.get<IDevicesApiResponse>('/devices');
    if (Array.isArray(data?.devices)) {
        return data.devices;
    }
    throw new Error('Невалидный ответ сервера: отсутствует список devices');
}

/**
 * Отправляет импортированные JSON-конфигурации устройств на бэкенд (`POST /api/devices/import`).
 */
export async function importDevicesOnBackend(
    devices: readonly IDeviceConfigCompat[],
    replace = false,
): Promise<readonly IDeviceConfigCompat[]> {
    const data = await apiClient.post<IDevicesApiResponse>('/devices/import', { devices, replace });
    if (Array.isArray(data?.devices)) {
        return data.devices;
    }
    throw new Error('Невалидный ответ сервера при импорте устройств');
}

/**
 * Пакетно включает или выключает выбранные конфигурации устройств на бэкенде (`PATCH /api/devices/state`).
 */
export async function updateDevicesStateOnBackend(
    deviceIds: readonly string[],
    enabled: boolean,
): Promise<readonly IDeviceConfigCompat[]> {
    const data = await apiClient.patch<IDevicesApiResponse>('/devices/state', {
        device_ids: deviceIds,
        enabled,
    });
    if (Array.isArray(data?.devices)) {
        return data.devices;
    }
    throw new Error('Невалидный ответ сервера при обновлении статуса устройств');
}

/**
 * Сохраняет отредактированную конфигурацию устройства и его каналов на бэкенде (`PUT /api/devices/<device_id>`).
 */
export async function updateDeviceConfigOnBackend(
    deviceId: string,
    updatedDevice: IDeviceConfigCompat,
): Promise<readonly IDeviceConfigCompat[]> {
    const data = await apiClient.put<IDevicesApiResponse>(
        `/devices/${encodeURIComponent(deviceId)}`,
        updatedDevice,
    );
    if (Array.isArray(data?.devices)) {
        return data.devices;
    }
    throw new Error(`Невалидный ответ сервера при сохранении устройства '${deviceId}'`);
}
