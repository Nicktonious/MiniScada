import { create } from 'zustand';
import { initialDigitalTwins } from '../data/mockDigitalTwins.ts';
import {
    deleteDigitalTwinOnBackend,
    fetchDigitalTwinsFromApi,
    importDigitalTwinsOnBackend,
    upsertDigitalTwinOnBackend,
} from '../services/digitalTwinService.ts';
import type { IDigitalTwin } from '../types/digitalTwin.ts';

export interface ITwinConfigStoreState {
    /** Список всех конфигураций цифровых двойников */
    readonly twins: readonly IDigitalTwin[];
    /** Флаг выполнения запроса */
    readonly isLoading: boolean;
    /** Непосредственная установка списка двойников (например, при переключении рабочего пространства) */
    readonly setTwins: (twins: readonly IDigitalTwin[]) => void;
    /** Загрузка списка цифровых двойников с бэкенда */
    readonly fetchTwins: () => Promise<void>;
    /** Импорт конфигураций цифровых двойников */
    readonly importTwins: (imported: readonly IDigitalTwin[], replace?: boolean) => Promise<void>;
    /** Создание или обновление цифрового двойника */
    readonly upsertTwin: (originalTwinId: string, updatedTwin: IDigitalTwin) => Promise<void>;
    /** Удаление цифрового двойника */
    readonly deleteTwin: (twinId: string) => Promise<void>;
    /** Сброс состояния к моковым данным (для тестов) */
    readonly reset: () => void;
}

/**
 * Глобальное Zustand-хранилище конфигураций цифровых двойников.
 */
export const useTwinConfigStore = create<ITwinConfigStoreState>((set) => ({
    twins: [],
    isLoading: false,

    setTwins: (twins) => {
        set({ twins: [...twins] });
    },

    fetchTwins: async () => {
        set({ isLoading: true });
        try {
            const apiTwins = await fetchDigitalTwinsFromApi();
            if (apiTwins && apiTwins.length > 0) {
                set({ twins: apiTwins, isLoading: false });
                return;
            }
        } catch (err) {
            console.warn(
                '[useTwinConfigStore] Бэкенд недоступен для /api/twins, используем локальный реестр:',
                err instanceof Error ? err.message : err,
            );
        }
        set({ isLoading: false });
    },

    importTwins: async (imported, replace = false) => {
        set((state) => {
            if (replace) {
                return { twins: [...imported] };
            }
            const next = [...state.twins];
            const indexById = new Map(next.map((t, idx) => [t.twin_id, idx]));
            for (const item of imported) {
                const existingIdx = indexById.get(item.twin_id);
                if (existingIdx !== undefined) {
                    next[existingIdx] = item;
                } else {
                    indexById.set(item.twin_id, next.length);
                    next.push(item);
                }
            }
            return { twins: next };
        });

        try {
            const serverTwins = await importDigitalTwinsOnBackend(imported, replace);
            if (serverTwins) {
                set({ twins: serverTwins });
            }
        } catch (err) {
            console.warn(
                '[useTwinConfigStore] Не удалось синхронизировать импорт двойников с бэкендом (сохранено локально):',
                err,
            );
        }
    },

    upsertTwin: async (originalTwinId, updatedTwin) => {
        set((state) => {
            const exists = state.twins.some(
                (t) => t.twin_id === originalTwinId || t.twin_id === updatedTwin.twin_id,
            );
            if (!exists) {
                return { twins: [...state.twins, updatedTwin] };
            }
            return {
                twins: state.twins.map((t) =>
                    t.twin_id === originalTwinId || t.twin_id === updatedTwin.twin_id
                        ? updatedTwin
                        : t,
                ),
            };
        });

        try {
            const serverTwins = await upsertDigitalTwinOnBackend(originalTwinId, updatedTwin);
            if (serverTwins) {
                set({ twins: serverTwins });
            }
        } catch (err) {
            console.warn(
                '[useTwinConfigStore] Не удалось сохранить двойник на бэкенде (сохранено локально):',
                err,
            );
        }
    },

    deleteTwin: async (twinId) => {
        set((state) => ({
            twins: state.twins.filter((t) => t.twin_id !== twinId),
        }));

        try {
            const serverTwins = await deleteDigitalTwinOnBackend(twinId);
            if (serverTwins) {
                set({ twins: serverTwins });
            }
        } catch (err) {
            console.warn(
                '[useTwinConfigStore] Не удалось удалить двойник на бэкенде (удалено локально):',
                err,
            );
        }
    },

    reset: () => {
        set({ twins: [], isLoading: false });
    },
}));

/**
 * Селектор списка цифровых двойников.
 */
export function useTwins(): readonly IDigitalTwin[] {
    return useTwinConfigStore((state) => state.twins);
}
