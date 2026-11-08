import { create } from 'zustand';
import {
    deleteDigitalTwinOnBackend,
    fetchDigitalTwinsFromApi,
    importDigitalTwinsOnBackend,
    upsertDigitalTwinOnBackend,
} from '../services/digitalTwinService.ts';
import { getApiErrorMessage } from '../api/apiClient.ts';
import type { IDigitalTwin } from '../types/digitalTwin.ts';

export interface ITwinConfigStoreState {
    /** Список всех конфигураций цифровых двойников */
    readonly twins: readonly IDigitalTwin[];
    /** Флаг выполнения запроса */
    readonly isLoading: boolean;
    /** Текст последней ошибки */
    readonly error: string | null;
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
    /** Сброс состояния (для тестов) */
    readonly reset: () => void;
}

/**
 * Глобальное Zustand-хранилище конфигураций цифровых двойников.
 */
export const useTwinConfigStore = create<ITwinConfigStoreState>((set) => ({
    twins: [],
    isLoading: false,
    error: null,

    setTwins: (twins) => {
        set({ twins: [...twins] });
    },

    fetchTwins: async () => {
        set({ isLoading: true, error: null });
        try {
            const apiTwins = await fetchDigitalTwinsFromApi();
            set({ twins: apiTwins, isLoading: false, error: null });
        } catch (err) {
            const message = getApiErrorMessage(err);
            set({ isLoading: false, error: message });
            throw err;
        }
    },

    importTwins: async (imported, replace = false) => {
        set({ isLoading: true, error: null });
        try {
            const serverTwins = await importDigitalTwinsOnBackend(imported, replace);
            set({ twins: serverTwins, isLoading: false, error: null });
        } catch (err) {
            const message = getApiErrorMessage(err);
            set({ isLoading: false, error: message });
            throw err;
        }
    },

    upsertTwin: async (originalTwinId, updatedTwin) => {
        set({ isLoading: true, error: null });
        try {
            const serverTwins = await upsertDigitalTwinOnBackend(originalTwinId, updatedTwin);
            set({ twins: serverTwins, isLoading: false, error: null });
        } catch (err) {
            const message = getApiErrorMessage(err);
            set({ isLoading: false, error: message });
            throw err;
        }
    },

    deleteTwin: async (twinId) => {
        set({ isLoading: true, error: null });
        try {
            const serverTwins = await deleteDigitalTwinOnBackend(twinId);
            set({ twins: serverTwins, isLoading: false, error: null });
        } catch (err) {
            const message = getApiErrorMessage(err);
            set({ isLoading: false, error: message });
            throw err;
        }
    },

    reset: () => {
        set({ twins: [], isLoading: false, error: null });
    },
}));

/**
 * Селектор списка цифровых двойников.
 */
export function useTwins(): readonly IDigitalTwin[] {
    return useTwinConfigStore((state) => state.twins);
}
