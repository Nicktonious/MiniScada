import { create } from 'zustand';
import {
    activateWorkspaceOnBackend,
    createWorkspaceOnBackend,
    deleteWorkspaceOnBackend,
    fetchActiveWorkspaceFromApi,
    fetchWorkspacesFromApi,
    updateWorkspaceOnBackend,
} from '../features/workspaces/services/workspaceService.ts';
import { getApiErrorMessage } from '../api/apiClient.ts';
import type { IWorkspace, IWorkspaceSavePayload, IWorkspaceSummary } from '../types/workspace.ts';
import { useDeviceConfigStore } from './useDeviceConfigStore.ts';
import { useTwinConfigStore } from './useTwinConfigStore.ts';
import { useDashboardStore } from './useDashboardStore.ts';

export interface ISaveWorkspaceOptions {
    readonly name: string;
    readonly description?: string;
    readonly asNew?: boolean;
}

export interface IWorkspaceStoreState {
    /** Текущее активное рабочее пространство (null — черновик без сохранения) */
    readonly activeWorkspace: IWorkspaceSummary | null;
    /** Список всех доступных рабочих пространств в БД */
    readonly workspaces: readonly IWorkspaceSummary[];
    /** Флаг выполнения запроса */
    readonly isLoading: boolean;
    /** Текст последней ошибки */
    readonly error: string | null;

    /** Загрузка списка всех рабочих пространств */
    readonly fetchWorkspaces: () => Promise<readonly IWorkspaceSummary[]>;
    /** Загрузка текущего активного рабочего пространства с бэкенда */
    readonly fetchActiveWorkspace: () => Promise<IWorkspace | null>;
    /** Сохранение текущей конфигурации: обновление существующего или сохранение как нового */
    readonly saveWorkspace: (options: ISaveWorkspaceOptions) => Promise<IWorkspace>;
    /** Переключение на другое рабочее пространство */
    readonly activateWorkspace: (workspaceId: string) => Promise<void>;
    /** Удаление рабочего пространства */
    readonly deleteWorkspace: (workspaceId: string) => Promise<void>;
    /** Сброс состояния (для тестов) */
    readonly reset: () => void;
}

/**
 * Преобразует полное рабочее пространство в краткую сводку IWorkspaceSummary.
 */
export function toWorkspaceSummary(ws: IWorkspace): IWorkspaceSummary {
    // TODO: add zod/typebox validation
    return {
        workspace_id: ws.workspace_id,
        name: ws.name,
        description: ws.description,
        is_active: ws.is_active,
        device_count: ws.devices.length,
        twin_count: ws.twins.length,
        created_at: ws.created_at,
        updated_at: ws.updated_at,
    };
}

/**
 * Применяет конфигурации устройств, цифровых двойников и дашборда в соответствующие Zustand-сторы.
 */
export function applyWorkspaceConfigs(ws: IWorkspace): void {
    // TODO: add zod/typebox validation
    useDeviceConfigStore.getState().setDevices(ws.devices);
    useTwinConfigStore.getState().setTwins(ws.twins);
    useDashboardStore.getState().setDashboard(ws.dashboard ?? null);
}

/**
 * Агрегирует текущие конфигурации из Zustand-сторов в полезную нагрузку сохранения рабочего пространства.
 */
export function collectWorkspacePayload(options: ISaveWorkspaceOptions): IWorkspaceSavePayload {
    return {
        name: options.name.trim(),
        description: options.description?.trim(),
        is_active: true,
        devices: useDeviceConfigStore.getState().devices,
        twins: useTwinConfigStore.getState().twins,
        dashboard: useDashboardStore.getState().getDashboardConfig(),
    };
}

/**
 * Обертка для асинхронных операций стора, управляющая флагами isLoading и error.
 */
async function runWithLoading<T>(
    set: (
        partial:
            | Partial<IWorkspaceStoreState>
            | ((state: IWorkspaceStoreState) => Partial<IWorkspaceStoreState>),
    ) => void,
    action: () => Promise<T>,
): Promise<T> {
    set({ isLoading: true, error: null });
    try {
        const result = await action();
        set({ isLoading: false, error: null });
        return result;
    } catch (err) {
        const message = getApiErrorMessage(err);
        set({ isLoading: false, error: message });
        throw err;
    }
}

export const useWorkspaceStore = create<IWorkspaceStoreState>((set, get) => ({
    activeWorkspace: null,
    workspaces: [],
    isLoading: false,
    error: null,

    fetchWorkspaces: async () => {
        return runWithLoading(set, async () => {
            // TODO: add zod/typebox validation
            const apiWorkspaces = await fetchWorkspacesFromApi();
            set({ workspaces: apiWorkspaces });
            return apiWorkspaces;
        });
    },

    fetchActiveWorkspace: async () => {
        return runWithLoading(set, async () => {
            // TODO: add zod/typebox validation
            const active = await fetchActiveWorkspaceFromApi();
            if (active) {
                applyWorkspaceConfigs(active);
                const summary = toWorkspaceSummary(active);
                set({ activeWorkspace: summary });
                return active;
            }
            set({ activeWorkspace: null });
            return null;
        });
    },

    saveWorkspace: async (options) => {
        return runWithLoading(set, async () => {
            const state = get();
            const shouldUpdateExisting = Boolean(state.activeWorkspace) && !options.asNew;
            const payload = collectWorkspacePayload(options);

            // TODO: add zod/typebox validation
            const savedWorkspace =
                shouldUpdateExisting && state.activeWorkspace
                    ? await updateWorkspaceOnBackend(state.activeWorkspace.workspace_id, payload)
                    : await createWorkspaceOnBackend(payload);

            const summary = toWorkspaceSummary(savedWorkspace);

            set((prev) => {
                const exists = prev.workspaces.some((w) => w.workspace_id === summary.workspace_id);
                const updated = prev.workspaces.map((w) =>
                    w.workspace_id === summary.workspace_id ? summary : { ...w, is_active: false },
                );
                return {
                    activeWorkspace: summary,
                    workspaces: exists ? updated : [...updated, summary],
                };
            });

            return savedWorkspace;
        });
    },

    activateWorkspace: async (workspaceId: string) => {
        return runWithLoading(set, async () => {
            // TODO: add zod/typebox validation
            const activated = await activateWorkspaceOnBackend(workspaceId);
            applyWorkspaceConfigs(activated);
            const summary = toWorkspaceSummary(activated);

            set((prev) => ({
                activeWorkspace: summary,
                workspaces: prev.workspaces.map((w) => ({
                    ...w,
                    is_active: w.workspace_id === workspaceId,
                })),
            }));
        });
    },

    deleteWorkspace: async (workspaceId: string) => {
        return runWithLoading(set, async () => {
            await deleteWorkspaceOnBackend(workspaceId);
            set((prev) => ({
                workspaces: prev.workspaces.filter((w) => w.workspace_id !== workspaceId),
                activeWorkspace:
                    prev.activeWorkspace?.workspace_id === workspaceId
                        ? null
                        : prev.activeWorkspace,
            }));
        });
    },

    reset: () => {
        set({
            activeWorkspace: null,
            workspaces: [],
            isLoading: false,
            error: null,
        });
    },
}));

/**
 * Селектор текущего активного рабочего пространства.
 */
export function useActiveWorkspace(): IWorkspaceSummary | null {
    return useWorkspaceStore((state) => state.activeWorkspace);
}
