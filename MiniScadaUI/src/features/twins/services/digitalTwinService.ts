import { apiClient } from '../../../api/apiClient.ts';
import type { IDigitalTwin, ITwinsGraphData } from '../../../types/digitalTwin.ts';

export interface ITwinsResponse {
    readonly twins: readonly IDigitalTwin[];
}

/**
 * Запрашивает реестр всех цифровых двойников с бэкенда (`GET /api/twins`).
 */
export async function fetchDigitalTwinsFromApi(): Promise<readonly IDigitalTwin[]> {
    const data = await apiClient.get<ITwinsResponse>('/twins');
    return data.twins;
}

/**
 * Запрашивает топологический граф связей цифровых двойников с бэкенда (`GET /api/twins/graph`).
 */
export async function fetchTwinsGraphFromApi(): Promise<ITwinsGraphData> {
    return await apiClient.get<ITwinsGraphData>('/twins/graph');
}

/**
 * Пакетно импортирует цифровые двойники на бэкенде (`POST /api/twins/import`).
 * Сервер возвращает актуальный реестр двойников после импорта.
 */
export async function importDigitalTwinsOnBackend(
    twins: readonly IDigitalTwin[],
    replace = false,
): Promise<readonly IDigitalTwin[]> {
    const data = await apiClient.post<ITwinsResponse>('/twins/import', {
        twins,
        replace,
    });
    return data.twins;
}

/**
 * Создает или обновляет цифровой двойник на бэкенде (`PUT /api/twins/<twin_id>`).
 * Сервер возвращает актуальный реестр двойников после сохранения.
 */
export async function upsertDigitalTwinOnBackend(
    twinId: string,
    twin: IDigitalTwin,
): Promise<readonly IDigitalTwin[]> {
    const data = await apiClient.put<ITwinsResponse>(
        `/twins/${encodeURIComponent(twinId)}`,
        twin,
    );
    return data.twins;
}

/**
 * Удаляет цифровой двойник на бэкенде (`DELETE /api/twins/<twin_id>`).
 * Сервер возвращает актуальный реестр двойников после удаления.
 */
export async function deleteDigitalTwinOnBackend(twinId: string): Promise<readonly IDigitalTwin[]> {
    const data = await apiClient.delete<ITwinsResponse>(`/twins/${encodeURIComponent(twinId)}`);
    return data.twins;
}
