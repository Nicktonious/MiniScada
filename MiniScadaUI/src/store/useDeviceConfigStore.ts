import { create } from 'zustand';
import { initialDevices } from '../data/mockDevices.js';
import {
    fetchDevicesFromApi,
    importDevicesOnBackend,
    updateDeviceConfigOnBackend,
    updateDevicesStateOnBackend,
} from '../services/deviceConfigService.ts';
import { withDeviceConfigEnabled, type IDeviceConfigCompat } from '../utils/deviceAdapter.ts';

export interface IDeviceConfigStoreState {
    /** Список всех конфигураций устройств Modbus */
    readonly devices: readonly IDeviceConfigCompat[];
    /** Флаг выполнения сетевого запроса загрузки/мутации */
    readonly isLoading: boolean;
    /** Непосредственная установка списка устройств (например, при переключении рабочего пространства) */
    readonly setDevices: (devices: readonly IDeviceConfigCompat[]) => void;
    /** Начальная загрузка списка устройств с бэкенда */
    readonly fetchDevices: () => Promise<void>;
    /** Импорт JSON-конфигураций с опциональной полной заменой */
    readonly importConfigs: (
        importedConfigs: readonly IDeviceConfigCompat[],
        replace?: boolean,
    ) => Promise<void>;
    /** Пакетное включение или выключение опроса выбранных устройств */
    readonly setDevicesEnabled: (deviceIds: readonly string[], enabled: boolean) => Promise<void>;
    /** Включение или выключение опроса одного устройства */
    readonly toggleDeviceEnabled: (deviceId: string, enabled: boolean) => Promise<void>;
    /** Сохранение отредактированной конфигурации устройства и его каналов */
    readonly updateDeviceConfig: (
        deviceId: string,
        updatedDevice: IDeviceConfigCompat,
    ) => Promise<void>;
    /** Сброс состояния к моковым данным (для тестов) */
    readonly reset: () => void;
}

/**
 * Глобальное Zustand-хранилище конфигураций устройств Modbus.
 * Устраняет Props Drilling массива `devices` и REST-колбэков через App -> DeviceOverview -> ...
 */
export const useDeviceConfigStore = create<IDeviceConfigStoreState>((set, get) => ({
    devices: [],
    isLoading: false,

    setDevices: (devices) => {
        set({ devices: [...devices] });
    },

    fetchDevices: async () => {
        set({ isLoading: true });
        try {
            const apiDevices = await fetchDevicesFromApi();
            if (apiDevices && apiDevices.length > 0) {
                console.info(
                    `[useDeviceConfigStore] Загружено ${apiDevices.length} устройств из API бэкенда`,
                );
                set({ devices: apiDevices, isLoading: false });
                return;
            }
        } catch (err) {
            console.warn(
                '[useDeviceConfigStore] Бэкенд недоступен для /api/devices, используем локальную конфигурацию:',
                err instanceof Error ? err.message : err,
            );
        }
        set({ isLoading: false });
    },

    importConfigs: async (importedConfigs, replace = false) => {
        set((state) => {
            if (replace) {
                return { devices: [...importedConfigs] };
            }
            const next = [...state.devices];
            const indexById = new Map(next.map((d, idx) => [d.device_id, idx]));
            for (const cfg of importedConfigs) {
                const existingIdx = indexById.get(cfg.device_id);
                if (existingIdx !== undefined) {
                    next[existingIdx] = cfg;
                } else {
                    indexById.set(cfg.device_id, next.length);
                    next.push(cfg);
                }
            }
            return { devices: next };
        });

        try {
            const serverDevices = await importDevicesOnBackend(importedConfigs, replace);
            if (serverDevices) {
                set({ devices: serverDevices });
            }
        } catch (err) {
            console.warn(
                '[useDeviceConfigStore] Не удалось синхронизировать импорт с бэкендом (применено локально):',
                err,
            );
        }
    },

    setDevicesEnabled: async (deviceIds, enabled) => {
        const targetSet = new Set(deviceIds);

        set((state) => ({
            devices: state.devices.map((dev) =>
                targetSet.has(dev.device_id) ? withDeviceConfigEnabled(dev, enabled) : dev,
            ),
        }));

        try {
            const serverDevices = await updateDevicesStateOnBackend(deviceIds, enabled);
            if (serverDevices) {
                set({ devices: serverDevices });
            }
        } catch (err) {
            console.warn(
                '[useDeviceConfigStore] Не удалось синхронизировать статус конфигураций с бэкендом (применено локально):',
                err,
            );
        }
    },

    toggleDeviceEnabled: async (deviceId, enabled) => {
        await get().setDevicesEnabled([deviceId], enabled);
    },

    updateDeviceConfig: async (deviceId, updatedDevice) => {
        set((state) => ({
            devices: state.devices.map((dev) => (dev.device_id === deviceId ? updatedDevice : dev)),
        }));

        const serverDevices = await updateDeviceConfigOnBackend(deviceId, updatedDevice);
        if (serverDevices) {
            set({ devices: serverDevices });
        }
    },

    reset: () => {
        set({ devices: [], isLoading: false });
    },
}));

/**
 * Селектор списка всех конфигураций устройств.
 */
export function useDevices(): readonly IDeviceConfigCompat[] {
    return useDeviceConfigStore((state) => state.devices);
}

/**
 * Атомарный селектор конфигурации конкретного устройства по его `device_id`.
 */
export function useDeviceById(deviceId: string | null | undefined): IDeviceConfigCompat | null {
    return useDeviceConfigStore((state) =>
        deviceId ? (state.devices.find((dev) => dev.device_id === deviceId) ?? null) : null,
    );
}
