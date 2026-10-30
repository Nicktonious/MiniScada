import { parseDigitalTwinsJsonPayload, type IDigitalTwin } from '../types/digitalTwin.ts';

export interface ITwinsApiResponse {
    readonly count: number;
    readonly imported_count?: number;
    readonly twin?: unknown;
    readonly twins: readonly unknown[];
}

function getTwinsBaseUrl(): string {
    const envUrl =
        typeof import.meta !== 'undefined' &&
        (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_TWINS_URL;
    if (envUrl) {
        return envUrl.replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
        return `${window.location.origin}/api/twins`;
    }
    return 'http://localhost:5001/api/twins';
}

/**
 * Запрашивает список всех цифровых двойников с бэкенда (`GET /api/twins`).
 */
export async function fetchDigitalTwinsFromApi(): Promise<readonly IDigitalTwin[] | null> {
    const res = await fetch(getTwinsBaseUrl());
    if (!res.ok) {
        return null;
    }
    const data = (await res.json()) as Partial<ITwinsApiResponse>;
    if (Array.isArray(data?.twins)) {
        return parseDigitalTwinsJsonPayload(data.twins);
    }
    return null;
}

/**
 * Пакетно импортирует/сохраняет цифровые двойники на бэкенде (`POST /api/twins/import`).
 */
export async function importDigitalTwinsOnBackend(
    twins: readonly IDigitalTwin[],
    replace = false,
): Promise<readonly IDigitalTwin[] | null> {
    const res = await fetch(`${getTwinsBaseUrl()}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ twins, replace, persist: true }),
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при импорте двойников (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<ITwinsApiResponse>;
    return Array.isArray(data?.twins) ? parseDigitalTwinsJsonPayload(data.twins) : null;
}

/**
 * Создает или обновляет один цифровой двойник на бэкенде (`PUT /api/twins/<twin_id>`).
 */
export async function upsertDigitalTwinOnBackend(
    twinId: string,
    twin: IDigitalTwin,
): Promise<readonly IDigitalTwin[] | null> {
    const res = await fetch(`${getTwinsBaseUrl()}/${encodeURIComponent(twinId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(twin),
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при сохранении двойника (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<ITwinsApiResponse>;
    return Array.isArray(data?.twins) ? parseDigitalTwinsJsonPayload(data.twins) : null;
}

/**
 * Удаляет цифровой двойник на бэкенде (`DELETE /api/twins/<twin_id>`).
 */
export async function deleteDigitalTwinOnBackend(
    twinId: string,
): Promise<readonly IDigitalTwin[] | null> {
    const res = await fetch(`${getTwinsBaseUrl()}/${encodeURIComponent(twinId)}`, {
        method: 'DELETE',
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при удалении двойника (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<ITwinsApiResponse>;
    return Array.isArray(data?.twins) ? parseDigitalTwinsJsonPayload(data.twins) : null;
}

/**
 * Скачивает массив или объект цифрового двойника как JSON-файл в браузере.
 */
export function downloadJsonFile(data: unknown, filename: string): void {
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
