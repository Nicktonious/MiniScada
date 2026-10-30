import { create } from 'zustand';
import {
    activateWorkspaceOnBackend,
    createWorkspaceOnBackend,
    deleteWorkspaceOnBackend,
    fetchActiveWorkspaceFromApi,
    fetchWorkspacesFromApi,
    updateWorkspaceOnBackend,
} from '../services/workspaceService.ts';
import type { IWorkspace, IWorkspaceSummary } from '../types/workspace.ts';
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

const STORAGE_KEY_WORKSPACES = 'scada_workspaces_cache';
const STORAGE_KEY_ACTIVE_ID = 'scada_active_workspace_id';

function loadCachedWorkspaces(): Map<string, IWorkspace> {
    const map = new Map<string, IWorkspace>();
    if (typeof window === 'undefined' || !window.localStorage) {
        return map;
    }
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY_WORKSPACES);
        if (raw) {
            const list = JSON.parse(raw) as IWorkspace[];
            if (Array.isArray(list)) {
                for (const ws of list) {
                    if (ws && ws.workspace_id) {
                        map.set(ws.workspace_id, ws);
                    }
                }
            }
        }
    } catch {
        // ignore storage errors
    }
    return map;
}

function persistCachedWorkspaces(map: Map<string, IWorkspace>, activeId?: string | null): void {
    if (typeof window === 'undefined' || !window.localStorage) {
        return;
    }
    try {
        const list = Array.from(map.values());
        window.localStorage.setItem(STORAGE_KEY_WORKSPACES, JSON.stringify(list));
        if (activeId !== undefined) {
            if (activeId) {
                window.localStorage.setItem(STORAGE_KEY_ACTIVE_ID, activeId);
            } else {
                window.localStorage.removeItem(STORAGE_KEY_ACTIVE_ID);
            }
        }
    } catch {
        // ignore storage errors
    }
}

// Локальный кэш полных рабочих пространств на случай оффлайн-режима / сбоя бэкенда
let localWorkspaceCache: Map<string, IWorkspace> = loadCachedWorkspaces();

function generateLocalId(): string {
    return `ws_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
}

export const useWorkspaceStore = create<IWorkspaceStoreState>((set, get) => ({
    activeWorkspace: null,
    workspaces: [],
    isLoading: false,
    error: null,

    fetchWorkspaces: async () => {
        set({ isLoading: true, error: null });
        try {
            const apiWorkspaces = await fetchWorkspacesFromApi();
            if (apiWorkspaces) {
                set({ workspaces: apiWorkspaces, isLoading: false });
                return apiWorkspaces;
            }
        } catch (err) {
            console.warn(
                '[useWorkspaceStore] Бэкенд недоступен для /api/workspaces, используем локальный кэш:',
                err,
            );
        }

        // Локальный фоллбек (из памяти или localStorage)
        localWorkspaceCache = loadCachedWorkspaces();
        const localList = Array.from(localWorkspaceCache.values()).map((ws) => ({
            workspace_id: ws.workspace_id,
            name: ws.name,
            description: ws.description,
            is_active: ws.is_active,
            device_count: ws.devices?.length ?? 0,
            twin_count: ws.twins?.length ?? 0,
            created_at: ws.created_at,
            updated_at: ws.updated_at,
        }));
        set({ workspaces: localList, isLoading: false });
        return localList;
    },

    fetchActiveWorkspace: async () => {
        set({ isLoading: true, error: null });
        try {
            const active = await fetchActiveWorkspaceFromApi();
            if (active) {
                // Синхронизируем устройства и двойников в их сторы
                if (Array.isArray(active.devices)) {
                    useDeviceConfigStore.getState().setDevices(active.devices);
                }
                if (Array.isArray(active.twins)) {
                    useTwinConfigStore.getState().setTwins(active.twins);
                }
                useDashboardStore.getState().setDashboard(active.dashboard);

                const summary: IWorkspaceSummary = {
                    workspace_id: active.workspace_id,
                    name: active.name,
                    description: active.description,
                    is_active: true,
                    device_count: active.devices.length,
                    twin_count: active.twins.length,
                    created_at: active.created_at,
                    updated_at: active.updated_at,
                };

                localWorkspaceCache.set(active.workspace_id, active);
                persistCachedWorkspaces(localWorkspaceCache, active.workspace_id);

                set({ activeWorkspace: summary, isLoading: false });
                return active;
            }
        } catch (err) {
            console.warn(
                '[useWorkspaceStore] Бэкенд недоступен для /api/workspaces/active:',
                err,
            );
        }

        // Если активное не найдено на сервере, проверяем локальный кэш / localStorage
        localWorkspaceCache = loadCachedWorkspaces();
        let cachedActiveId: string | null = null;
        if (typeof window !== 'undefined' && window.localStorage) {
            cachedActiveId = window.localStorage.getItem(STORAGE_KEY_ACTIVE_ID);
        }

        const activeLocal =
            (cachedActiveId && localWorkspaceCache.get(cachedActiveId)) ||
            Array.from(localWorkspaceCache.values()).find((w) => w.is_active);

        if (activeLocal) {
            useDeviceConfigStore.getState().setDevices(activeLocal.devices);
            useTwinConfigStore.getState().setTwins(activeLocal.twins);
            useDashboardStore.getState().setDashboard(activeLocal.dashboard);
            const summary: IWorkspaceSummary = {
                workspace_id: activeLocal.workspace_id,
                name: activeLocal.name,
                description: activeLocal.description,
                is_active: true,
                device_count: activeLocal.devices?.length ?? 0,
                twin_count: activeLocal.twins?.length ?? 0,
                created_at: activeLocal.created_at,
                updated_at: activeLocal.updated_at,
            };
            set({ activeWorkspace: summary, isLoading: false });
            return activeLocal;
        }

        set({ isLoading: false });
        return null;
    },

    saveWorkspace: async ({ name, description, asNew = false }) => {
        set({ isLoading: true, error: null });
        const currentDevices = useDeviceConfigStore.getState().devices;
        const currentTwins = useTwinConfigStore.getState().twins;
        const currentDashboard = useDashboardStore.getState().getDashboardConfig();
        const state = get();

        const shouldUpdateExisting = Boolean(state.activeWorkspace) && !asNew;
        const targetId = shouldUpdateExisting && state.activeWorkspace
            ? state.activeWorkspace.workspace_id
            : generateLocalId();

        const payload = {
            name: name.trim(),
            description: description?.trim(),
            is_active: true,
            devices: currentDevices,
            twins: currentTwins,
            dashboard: currentDashboard,
        };

        let savedWorkspace: IWorkspace | null = null;

        try {
            if (shouldUpdateExisting && state.activeWorkspace) {
                savedWorkspace = await updateWorkspaceOnBackend(
                    state.activeWorkspace.workspace_id,
                    payload,
                );
            } else {
                savedWorkspace = await createWorkspaceOnBackend(payload);
            }
        } catch (err) {
            console.warn(
                '[useWorkspaceStore] Бэкенд вернул ошибку при сохранении рабочего пространства (используем локальный режим):',
                err,
            );
        }

        // Формируем результат с поддержкой оффлайн-фоллбека
        const nowIso = new Date().toISOString();
        const finalWorkspace: IWorkspace = savedWorkspace ?? {
            workspace_id: targetId,
            name: payload.name,
            description: payload.description,
            is_active: true,
            device_count: currentDevices.length,
            twin_count: currentTwins.length,
            created_at: shouldUpdateExisting && state.activeWorkspace?.created_at
                ? state.activeWorkspace.created_at
                : nowIso,
            updated_at: nowIso,
            devices: currentDevices,
            twins: currentTwins,
            dashboard: currentDashboard,
        };

        // Обновляем локальный кэш
        localWorkspaceCache.forEach((ws, id) => {
            localWorkspaceCache.set(id, { ...ws, is_active: false });
        });
        localWorkspaceCache.set(finalWorkspace.workspace_id, finalWorkspace);
        persistCachedWorkspaces(localWorkspaceCache, finalWorkspace.workspace_id);

        const summary: IWorkspaceSummary = {
            workspace_id: finalWorkspace.workspace_id,
            name: finalWorkspace.name,
            description: finalWorkspace.description,
            is_active: true,
            device_count: currentDevices.length,
            twin_count: currentTwins.length,
            created_at: finalWorkspace.created_at,
            updated_at: finalWorkspace.updated_at,
        };

        set((prev) => {
            const nextList = prev.workspaces.map((w) =>
                w.workspace_id === summary.workspace_id
                    ? summary
                    : { ...w, is_active: false },
            );
            const exists = nextList.some((w) => w.workspace_id === summary.workspace_id);
            if (!exists) {
                nextList.push(summary);
            }
            return {
                activeWorkspace: summary,
                workspaces: nextList,
                isLoading: false,
            };
        });

        return finalWorkspace;
    },

    activateWorkspace: async (workspaceId: string) => {
        set({ isLoading: true, error: null });
        let activated: IWorkspace | null = null;

        try {
            activated = await activateWorkspaceOnBackend(workspaceId);
        } catch (err) {
            console.warn(
                '[useWorkspaceStore] Бэкенд вернул ошибку при активации (используем локальный кэш):',
                err,
            );
        }

        if (!activated) {
            activated = localWorkspaceCache.get(workspaceId) ?? null;
        }

        if (activated) {
            // Применяем конфигурации устройств и двойников
            useDeviceConfigStore.getState().setDevices(activated.devices);
            useTwinConfigStore.getState().setTwins(activated.twins);
            useDashboardStore.getState().setDashboard(activated.dashboard);

            // Обновляем локальный кэш
            localWorkspaceCache.forEach((ws, id) => {
                localWorkspaceCache.set(id, {
                    ...ws,
                    is_active: id === workspaceId,
                });
            });
            persistCachedWorkspaces(localWorkspaceCache, workspaceId);

            const summary: IWorkspaceSummary = {
                workspace_id: activated.workspace_id,
                name: activated.name,
                description: activated.description,
                is_active: true,
                device_count: activated.devices.length,
                twin_count: activated.twins.length,
                created_at: activated.created_at,
                updated_at: activated.updated_at,
            };

            set((prev) => ({
                activeWorkspace: summary,
                workspaces: prev.workspaces.map((w) => ({
                    ...w,
                    is_active: w.workspace_id === workspaceId,
                })),
                isLoading: false,
            }));
        } else {
            set({
                isLoading: false,
                error: `Рабочее пространство ${workspaceId} не найдено`,
            });
        }
    },

    deleteWorkspace: async (workspaceId: string) => {
        set({ isLoading: true, error: null });
        try {
            await deleteWorkspaceOnBackend(workspaceId);
        } catch (err) {
            console.warn(
                '[useWorkspaceStore] Бэкенд вернул ошибку при удалении (применяем локально):',
                err,
            );
        }

        localWorkspaceCache.delete(workspaceId);
        persistCachedWorkspaces(
            localWorkspaceCache,
            get().activeWorkspace?.workspace_id === workspaceId ? null : undefined,
        );

        set((prev) => {
            const nextList = prev.workspaces.filter((w) => w.workspace_id !== workspaceId);
            const wasActive = prev.activeWorkspace?.workspace_id === workspaceId;
            return {
                workspaces: nextList,
                activeWorkspace: wasActive ? null : prev.activeWorkspace,
                isLoading: false,
            };
        });
    },

    reset: () => {
        localWorkspaceCache = new Map();
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.removeItem(STORAGE_KEY_WORKSPACES);
            window.localStorage.removeItem(STORAGE_KEY_ACTIVE_ID);
        }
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
