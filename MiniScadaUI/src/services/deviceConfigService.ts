import type { IDeviceConfigCompat } from '../utils/deviceAdapter.ts';

export interface IDevicesApiResponse {
    readonly count: number;
    readonly active_count?: number;
    readonly device?: IDeviceConfigCompat;
    readonly devices: readonly IDeviceConfigCompat[];
}

function getDevicesBaseUrl(): string {
    const envUrl =
        typeof import.meta !== 'undefined' &&
        (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_DEVICES_URL;
    if (envUrl) {
        return envUrl.replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
        return `${window.location.origin}/api/devices`;
    }
    return 'http://localhost:5001/api/devices';
}

/**
 * Запрашивает список всех конфигураций устройств с бэкенда.
 */
export async function fetchDevicesFromApi(): Promise<readonly IDeviceConfigCompat[] | null> {
    const res = await fetch(getDevicesBaseUrl());
    if (!res.ok) {
        return null;
    }
    const data = (await res.json()) as Partial<IDevicesApiResponse>;
    if (Array.isArray(data?.devices)) {
        return data.devices;
    }
    return null;
}

/**
 * Отправляет импортированные JSON-конфигурации устройств на бэкенд (`POST /api/devices/import`).
 */
export async function importDevicesOnBackend(
    devices: readonly IDeviceConfigCompat[],
    replace = false,
): Promise<readonly IDeviceConfigCompat[] | null> {
    const res = await fetch(`${getDevicesBaseUrl()}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ devices, replace }),
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при импорте (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<IDevicesApiResponse>;
    return Array.isArray(data?.devices) ? data.devices : null;
}

/**
 * Пакетно включает или выключает выбранные конфигурации устройств на бэкенде (`PATCH /api/devices/state`).
 */
export async function updateDevicesStateOnBackend(
    deviceIds: readonly string[],
    enabled: boolean,
): Promise<readonly IDeviceConfigCompat[] | null> {
    const res = await fetch(`${getDevicesBaseUrl()}/state`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_ids: deviceIds, enabled }),
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при обновлении статуса (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<IDevicesApiResponse>;
    return Array.isArray(data?.devices) ? data.devices : null;
}

/**
 * Сохраняет отредактированную конфигурацию устройства и его каналов на бэкенде (`PUT /api/devices/<device_id>`).
 */
export async function updateDeviceConfigOnBackend(
    deviceId: string,
    updatedDevice: IDeviceConfigCompat,
): Promise<readonly IDeviceConfigCompat[] | null> {
    const res = await fetch(`${getDevicesBaseUrl()}/${encodeURIComponent(deviceId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedDevice),
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при сохранении устройства (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<IDevicesApiResponse>;
    return Array.isArray(data?.devices) ? data.devices : null;
}
