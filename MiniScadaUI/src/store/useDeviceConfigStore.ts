import { create } from 'zustand';
import {
    fetchDevicesFromApi,
    importDevicesOnBackend,
    updateDeviceConfigOnBackend,
    updateDevicesStateOnBackend,
} from '../features/devices/services/deviceConfigService.ts';
import { getApiErrorMessage } from '../api/apiClient.ts';
import type { IDeviceConfig } from '../types/config.ts';

export interface IDeviceConfigStoreState {
    /** Список всех конфигураций устройств Modbus */
    readonly devices: readonly IDeviceConfig[];
    /** Флаг выполнения сетевого запроса загрузки/мутации */
    readonly isLoading: boolean;
    /** Текст последней ошибки */
    readonly error: string | null;
    /** Непосредственная установка списка устройств (например, при переключении рабочего пространства) */
    readonly setDevices: (devices: readonly IDeviceConfig[]) => void;
    /** Начальная загрузка списка устройств с бэкенда */
    readonly fetchDevices: () => Promise<void>;
    /** Импорт JSON-конфигураций с опциональной полной заменой */
    readonly importConfigs: (
        importedConfigs: readonly IDeviceConfig[],
        replace?: boolean,
    ) => Promise<void>;
    /** Пакетное включение или выключение опроса выбранных устройств */
    readonly setDevicesEnabled: (deviceIds: readonly string[], enabled: boolean) => Promise<void>;
    /** Включение или выключение опроса одного устройства */
    readonly toggleDeviceEnabled: (deviceId: string, enabled: boolean) => Promise<void>;
    /** Сохранение отредактированной конфигурации устройства и его каналов */
    readonly updateDeviceConfig: (
        deviceId: string,
        updatedDevice: IDeviceConfig,
    ) => Promise<void>;
    /** Сброс состояния к начальным данным (для тестов) */
    readonly reset: () => void;
}

/**
 * Глобальное Zustand-хранилище конфигураций устройств Modbus.
 * Устраняет Props Drilling массива `devices` и REST-колбэков через App -> DeviceOverview -> ...
 */
export const useDeviceConfigStore = create<IDeviceConfigStoreState>((set, get) => ({
    devices: [],
    isLoading: false,
    error: null,

    setDevices: (devices) => {
        set({ devices: Array.isArray(devices) ? devices : [] });
    },

    fetchDevices: async () => {
        set({ isLoading: true, error: null });
        try {
            const devices = await fetchDevicesFromApi();
            set({ devices, isLoading: false });
        } catch (err) {
            set({
                error: getApiErrorMessage(err, 'Не удалось загрузить список устройств'),
                isLoading: false,
            });
            throw err;
        }
    },

    importConfigs: async (importedConfigs, replace = false) => {
        set({ isLoading: true, error: null });
        try {
            const devices = await importDevicesOnBackend(importedConfigs, replace);
            set({ devices, isLoading: false });
        } catch (err) {
            set({
                error: getApiErrorMessage(err, 'Не удалось импортировать конфигурации устройств'),
                isLoading: false,
            });
            throw err;
        }
    },

    setDevicesEnabled: async (deviceIds, enabled) => {
        if (!deviceIds || deviceIds.length === 0) return;
        set({ isLoading: true, error: null });
        try {
            const devices = await updateDevicesStateOnBackend(deviceIds, enabled);
            set({ devices, isLoading: false });
        } catch (err) {
            set({
                error: getApiErrorMessage(err, 'Не удалось обновить статус устройств'),
                isLoading: false,
            });
            throw err;
        }
    },

    toggleDeviceEnabled: async (deviceId, enabled) => {
        const currentDev = get().devices.find((d) => d.device_id === deviceId);
        if (!currentDev) return;
        await get().setDevicesEnabled([deviceId], enabled);
    },

    updateDeviceConfig: async (deviceId, updatedDevice) => {
        set({ isLoading: true, error: null });
        try {
            const devices = await updateDeviceConfigOnBackend(deviceId, updatedDevice);
            set({ devices, isLoading: false });
        } catch (err) {
            set({
                error: getApiErrorMessage(err, 'Не удалось обновить конфигурацию устройства'),
                isLoading: false,
            });
            throw err;
        }
    },

    reset: () => {
        set({ devices: [], isLoading: false, error: null });
    },
}));

/**
 * Селектор списка всех конфигураций устройств.
 */
export function useDevices(): readonly IDeviceConfig[] {
    return useDeviceConfigStore((state) => state.devices);
}

/**
 * Атомарный селектор конфигурации конкретного устройства по его `device_id`.
 */
export function useDeviceById(deviceId: string | null | undefined): IDeviceConfig | null {
    return useDeviceConfigStore((state) =>
        deviceId ? (state.devices.find((dev) => dev.device_id === deviceId) ?? null) : null,
    );
}
