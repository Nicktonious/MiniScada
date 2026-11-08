import { apiClient } from '../api/apiClient.ts';
import type { IDigitalTwin } from '../types/digitalTwin.ts';

export interface ITwinsApiResponse {
    readonly count: number;
    readonly imported_count?: number;
    readonly twin?: IDigitalTwin;
    readonly twins: readonly IDigitalTwin[];
}

/**
 * Запрашивает список всех цифровых двойников с бэкенда (`GET /api/twins`).
 */
export async function fetchDigitalTwinsFromApi(): Promise<readonly IDigitalTwin[]> {
    const data = await apiClient.get<ITwinsApiResponse>('/twins');
    if (Array.isArray(data?.twins)) {
        return data.twins;
    }
    throw new Error('Невалидный ответ сервера: отсутствует список twins');
}

/**
 * Пакетно импортирует/сохраняет цифровые двойники на бэкенде (`POST /api/twins/import`).
 */
export async function importDigitalTwinsOnBackend(
    twins: readonly IDigitalTwin[],
    replace = false,
): Promise<readonly IDigitalTwin[]> {
    const data = await apiClient.post<ITwinsApiResponse>('/twins/import', {
        twins,
        replace,
        persist: true,
    });
    if (Array.isArray(data?.twins)) {
        return data.twins;
    }
    throw new Error('Невалидный ответ сервера при импорте двойников');
}

/**
 * Создает или обновляет один цифровой двойник на бэкенде (`PUT /api/twins/<twin_id>`).
 */
export async function upsertDigitalTwinOnBackend(
    twinId: string,
    twin: IDigitalTwin,
): Promise<readonly IDigitalTwin[]> {
    const data = await apiClient.put<ITwinsApiResponse>(
        `/twins/${encodeURIComponent(twinId)}`,
        twin,
    );
    if (Array.isArray(data?.twins)) {
        return data.twins;
    }
    throw new Error(`Невалидный ответ сервера при сохранении двойника '${twinId}'`);
}

/**
 * Удаляет цифровой двойник на бэкенде (`DELETE /api/twins/<twin_id>`).
 */
export async function deleteDigitalTwinOnBackend(twinId: string): Promise<readonly IDigitalTwin[]> {
    const data = await apiClient.delete<ITwinsApiResponse>(`/twins/${encodeURIComponent(twinId)}`);
    if (Array.isArray(data?.twins)) {
        return data.twins;
    }
    throw new Error(`Невалидный ответ сервера при удалении двойника '${twinId}'`);
}
