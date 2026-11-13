import { create } from 'zustand';
import {
    deleteDigitalTwinOnBackend,
    fetchDigitalTwinsFromApi,
    importDigitalTwinsOnBackend,
    upsertDigitalTwinOnBackend,
} from '../features/twins/services/digitalTwinService.ts';
import { getApiErrorMessage } from '../api/apiClient.ts';
import type {
    IDigitalTwin,
    IDTDLTelemetry,
    PropertyScalarValue,
    TwinNodeType,
} from '../types/digitalTwin.ts';

export interface ITwinConfigStoreState {
    /** Список всех конфигураций цифровых двойников */
    readonly twins: readonly IDigitalTwin[];
    /** Флаг выполнения запроса */
    readonly isLoading: boolean;
    /** Текст последней ошибки */
    readonly error: string | null;

    /** Непосредственная установка списка двойников */
    readonly setTwins: (twins: readonly IDigitalTwin[]) => void;
    /** Загрузка списка цифровых двойников с бэкенда */
    readonly fetchTwins: () => Promise<void>;
    /** Импорт конфигураций цифровых двойников */
    readonly importTwins: (imported: readonly IDigitalTwin[], replace?: boolean) => Promise<void>;
    /** Создание или обновление цифрового двойника на сервере */
    readonly upsertTwin: (originalTwinId: string, updatedTwin: IDigitalTwin) => Promise<void>;
    /** Удаление цифрового двойника */
    readonly deleteTwin: (twinId: string) => Promise<void>;

    /** Локальное обновление уставки Desired свойства */
    readonly updateDesiredProperty: (
        twinId: string,
        propName: string,
        value: PropertyScalarValue,
    ) => void;
    /** Локальное добавление потока телеметрии */
    readonly addTelemetryStream: (twinId: string, telemetry: IDTDLTelemetry) => void;
    /** Локальное удаление потока телеметрии */
    readonly removeTelemetryStream: (twinId: string, telemetryName: string) => void;

    /** Сброс состояния (для тестов) */
    readonly reset: () => void;
}

/**
 * Создает заготовку нового DTDL цифрового двойника с DTMI.
 */
export function createDefaultTwin(
    twinId: string,
    name = 'Новый цифровой двойник',
    type: TwinNodeType = 'equipment',
): IDigitalTwin {
    return {
        schema_version: '2.0',
        twin_id: twinId,
        name,
        dtdl_model_id: `dtmi:miniscada:models:${type};2`,
        type,
        telemetry: [],
        properties: {
            desired: {},
            reported: {},
        },
        components: {},
        relationships: [],
    };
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

    updateDesiredProperty: (twinId, propName, value) => {
        set((state) => ({
            twins: state.twins.map((t) => {
                if (t.twin_id !== twinId) return t;
                const existingDesired = t.properties?.desired?.[propName];
                const updatedDesired = {
                    ...t.properties?.desired,
                    [propName]: {
                        value,
                        schema: existingDesired?.schema,
                        unit: existingDesired?.unit,
                    },
                };
                return {
                    ...t,
                    properties: {
                        ...t.properties,
                        desired: updatedDesired,
                    },
                };
            }),
        }));
    },

    addTelemetryStream: (twinId, telemetry) => {
        set((state) => ({
            twins: state.twins.map((t) => {
                if (t.twin_id !== twinId) return t;
                const existing = t.telemetry.filter((tel) => tel.name !== telemetry.name);
                return {
                    ...t,
                    telemetry: [...existing, telemetry],
                };
            }),
        }));
    },

    removeTelemetryStream: (twinId, telemetryName) => {
        set((state) => ({
            twins: state.twins.map((t) => {
                if (t.twin_id !== twinId) return t;
                return {
                    ...t,
                    telemetry: t.telemetry.filter((tel) => tel.name !== telemetryName),
                };
            }),
        }));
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
