import { create } from 'zustand';
import {
    fetchDevicesFromApi,
    importDevicesOnBackend,
    updateDeviceConfigOnBackend,
    updateDevicesStateOnBackend,
} from '../services/deviceConfigService.ts';
import { getApiErrorMessage } from '../api/apiClient.ts';
import type { IDeviceConfigCompat } from '../utils/deviceAdapter.ts';

export interface IDeviceConfigStoreState {
    /** Список всех конфигураций устройств Modbus */
    readonly devices: readonly IDeviceConfigCompat[];
    /** Флаг выполнения сетевого запроса загрузки/мутации */
    readonly isLoading: boolean;
    /** Текст последней ошибки */
    readonly error: string | null;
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
        set({ devices: [...devices] });
    },

    fetchDevices: async () => {
        set({ isLoading: true, error: null });
        try {
            const apiDevices = await fetchDevicesFromApi();
            set({ devices: apiDevices, isLoading: false, error: null });
        } catch (err) {
            const message = getApiErrorMessage(err);
            set({ isLoading: false, error: message });
            throw err;
        }
    },

    importConfigs: async (importedConfigs, replace = false) => {
        set({ isLoading: true, error: null });
        try {
            const serverDevices = await importDevicesOnBackend(importedConfigs, replace);
            set({ devices: serverDevices, isLoading: false, error: null });
        } catch (err) {
            const message = getApiErrorMessage(err);
            set({ isLoading: false, error: message });
            throw err;
        }
    },

    setDevicesEnabled: async (deviceIds, enabled) => {
        set({ isLoading: true, error: null });
        try {
            const serverDevices = await updateDevicesStateOnBackend(deviceIds, enabled);
            set({ devices: serverDevices, isLoading: false, error: null });
        } catch (err) {
            const message = getApiErrorMessage(err);
            set({ isLoading: false, error: message });
            throw err;
        }
    },

    toggleDeviceEnabled: async (deviceId, enabled) => {
        await get().setDevicesEnabled([deviceId], enabled);
    },

    updateDeviceConfig: async (deviceId, updatedDevice) => {
        set({ isLoading: true, error: null });
        try {
            const serverDevices = await updateDeviceConfigOnBackend(deviceId, updatedDevice);
            set({ devices: serverDevices, isLoading: false, error: null });
        } catch (err) {
            const message = getApiErrorMessage(err);
            set({ isLoading: false, error: message });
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
