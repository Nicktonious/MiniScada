import type {
    IWorkspace,
    IWorkspaceSavePayload,
    IWorkspaceSummary,
    IWorkspacesApiResponse,
} from '../types/workspace.ts';

function getWorkspacesBaseUrl(): string {
    const envUrl =
        typeof import.meta !== 'undefined' &&
        (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_WORKSPACES_URL;
    if (envUrl) {
        return envUrl.replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
        return `${window.location.origin}/api/workspaces`;
    }
    return 'http://localhost:5001/api/workspaces';
}

/**
 * Запрашивает список всех доступных рабочих пространств с бэкенда (`GET /api/workspaces`).
 */
export async function fetchWorkspacesFromApi(): Promise<readonly IWorkspaceSummary[] | null> {
    try {
        const res = await fetch(getWorkspacesBaseUrl());
        if (!res.ok) {
            return null;
        }
        const data = (await res.json()) as Partial<IWorkspacesApiResponse>;
        if (Array.isArray(data?.workspaces)) {
            return data.workspaces;
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Запрашивает текущее активное рабочее пространство с бэкенда (`GET /api/workspaces/active`).
 */
export async function fetchActiveWorkspaceFromApi(): Promise<IWorkspace | null> {
    try {
        const res = await fetch(`${getWorkspacesBaseUrl()}/active`);
        if (!res.ok) {
            return null;
        }
        const data = (await res.json()) as Partial<IWorkspacesApiResponse>;
        return data.workspace ?? null;
    } catch {
        return null;
    }
}

/**
 * Запрашивает полное рабочее пространство по идентификатору (`GET /api/workspaces/:id`).
 */
export async function fetchWorkspaceByIdFromApi(
    workspaceId: string,
): Promise<IWorkspace | null> {
    try {
        const res = await fetch(`${getWorkspacesBaseUrl()}/${encodeURIComponent(workspaceId)}`);
        if (!res.ok) {
            return null;
        }
        const data = (await res.json()) as Partial<IWorkspacesApiResponse>;
        return data.workspace ?? null;
    } catch {
        return null;
    }
}

/**
 * Создает новое рабочее пространство на бэкенде (`POST /api/workspaces`).
 */
export async function createWorkspaceOnBackend(
    payload: IWorkspaceSavePayload,
): Promise<IWorkspace | null> {
    const res = await fetch(getWorkspacesBaseUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при создании рабочего пространства (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<IWorkspacesApiResponse>;
    return data.workspace ?? null;
}

/**
 * Обновляет существующее рабочее пространство на бэкенде (`PUT /api/workspaces/:id`).
 */
export async function updateWorkspaceOnBackend(
    workspaceId: string,
    payload: IWorkspaceSavePayload,
): Promise<IWorkspace | null> {
    const res = await fetch(`${getWorkspacesBaseUrl()}/${encodeURIComponent(workspaceId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при сохранении рабочего пространства (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<IWorkspacesApiResponse>;
    return data.workspace ?? null;
}

/**
 * Активирует рабочее пространство на бэкенде (`POST /api/workspaces/:id/activate`).
 */
export async function activateWorkspaceOnBackend(
    workspaceId: string,
): Promise<IWorkspace | null> {
    const res = await fetch(
        `${getWorkspacesBaseUrl()}/${encodeURIComponent(workspaceId)}/activate`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
        },
    );

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при активации рабочего пространства (${res.status})`,
        );
    }

    const data = (await res.json()) as Partial<IWorkspacesApiResponse>;
    return data.workspace ?? null;
}

/**
 * Удаляет рабочее пространство по идентификатору (`DELETE /api/workspaces/:id`).
 */
export async function deleteWorkspaceOnBackend(workspaceId: string): Promise<boolean> {
    const res = await fetch(`${getWorkspacesBaseUrl()}/${encodeURIComponent(workspaceId)}`, {
        method: 'DELETE',
    });

    if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
            (errPayload as { error?: string }).error ||
                `Ошибка сервера при удалении рабочего пространства (${res.status})`,
        );
    }

    return true;
}
