import { apiClient, type ApiErrorResponse } from '../../../api/apiClient.ts';
import type { IWorkspace, IWorkspaceSavePayload, IWorkspaceSummary } from '../../../types/workspace.ts';

function extractWorkspaceDto(data: unknown): IWorkspace | null {
    if (!data || typeof data !== 'object') {
        return null;
    }
    const candidate = 'workspace' in data ? (data as { workspace: unknown }).workspace : data;
    if (candidate && typeof candidate === 'object' && 'workspace_id' in candidate) {
        return candidate as IWorkspace;
    }
    return null;
}

/**
 * Запрашивает список всех доступных рабочих пространств с бэкенда (`GET /api/workspaces`).
 */
export async function fetchWorkspacesFromApi(): Promise<readonly IWorkspaceSummary[]> {
    const data = await apiClient.get<unknown>('/workspaces');
    if (Array.isArray(data)) {
        return data as readonly IWorkspaceSummary[];
    }
    if (
        data &&
        typeof data === 'object' &&
        'workspaces' in data &&
        Array.isArray((data as { workspaces: unknown }).workspaces)
    ) {
        return (data as { workspaces: readonly IWorkspaceSummary[] }).workspaces;
    }
    throw new Error('Невалидный ответ сервера: отсутствует список workspaces');
}

/**
 * Запрашивает текущее активное рабочее пространство с бэкенда (`GET /api/workspaces/active`).
 */
export async function fetchActiveWorkspaceFromApi(): Promise<IWorkspace | null> {
    try {
        const data = await apiClient.get<unknown>('/workspaces/active');
        return extractWorkspaceDto(data);
    } catch (err: unknown) {
        if (
            typeof err === 'object' &&
            err !== null &&
            'status' in err &&
            (err as ApiErrorResponse).status === 404
        ) {
            return null;
        }
        throw err;
    }
}

/**
 * Запрашивает полное рабочее пространство по идентификатору (`GET /api/workspaces/:id`).
 */
export async function fetchWorkspaceByIdFromApi(workspaceId: string): Promise<IWorkspace> {
    const data = await apiClient.get<unknown>(`/workspaces/${encodeURIComponent(workspaceId)}`);
    const ws = extractWorkspaceDto(data);
    if (ws) {
        return ws;
    }
    throw new Error(`Невалидный ответ сервера: рабочее пространство '${workspaceId}' не найдено`);
}

/**
 * Создает новое рабочее пространство на бэкенде (`POST /api/workspaces`).
 */
export async function createWorkspaceOnBackend(
    payload: IWorkspaceSavePayload,
): Promise<IWorkspace> {
    const data = await apiClient.post<unknown>('/workspaces', payload);
    const ws = extractWorkspaceDto(data);
    if (ws) {
        return ws;
    }
    throw new Error('Невалидный ответ сервера при создании рабочего пространства');
}

/**
 * Обновляет существующее рабочее пространство на бэкенде (`PUT /api/workspaces/:id`).
 */
export async function updateWorkspaceOnBackend(
    workspaceId: string,
    payload: IWorkspaceSavePayload,
): Promise<IWorkspace> {
    const data = await apiClient.put<unknown>(
        `/workspaces/${encodeURIComponent(workspaceId)}`,
        payload,
    );
    const ws = extractWorkspaceDto(data);
    if (ws) {
        return ws;
    }
    throw new Error(
        `Невалидный ответ сервера при сохранении рабочего пространства '${workspaceId}'`,
    );
}

/**
 * Активирует рабочее пространство на бэкенде (`POST /api/workspaces/:id/activate`).
 */
export async function activateWorkspaceOnBackend(workspaceId: string): Promise<IWorkspace> {
    const data = await apiClient.post<unknown>(
        `/workspaces/${encodeURIComponent(workspaceId)}/activate`,
    );
    const ws = extractWorkspaceDto(data);
    if (ws) {
        return ws;
    }
    throw new Error(
        `Невалидный ответ сервера при активации рабочего пространства '${workspaceId}'`,
    );
}

/**
 * Удаляет рабочее пространство по идентификатору (`DELETE /api/workspaces/:id`).
 */
export async function deleteWorkspaceOnBackend(workspaceId: string): Promise<boolean> {
    await apiClient.delete<unknown>(`/workspaces/${encodeURIComponent(workspaceId)}`);
    return true;
}
