/**
 * Глобальное хранилище состояния телеметрии на базе Zustand.
 * Единственный источник истины (Single Source of Truth) для рантайм-данных SCADA.
 */

import { create } from 'zustand';
import type {
    IChannelTelemetry,
    IDeviceRuntimeInfo,
    ITelemetrySnapshot,
    DeviceConnectionStatus,
} from '../types/telemetry.ts';

export interface ITelemetryStoreState {
    /** Статус текущего сетевого подключения к бэкенду по SSE */
    readonly isConnected: boolean;
    /** Карта состояний каналов (ключ - channel_id) */
    readonly channels: Readonly<Record<string, IChannelTelemetry>>;
    /** Карта метаданных и статусов устройств (ключ - device_id) */
    readonly devices: Readonly<Record<string, IDeviceRuntimeInfo>>;
    /** Метка времени последнего пакета опроса */
    readonly lastPollTimestamp: string | null;
    /** Установка статуса подключения */
    readonly setConnectionStatus: (status: boolean) => void;
    /** Обновление телеметрии (канонический формат снимка ModbusPoller) */
    readonly updateTelemetry: (snapshot: ITelemetrySnapshot) => void;
    /** Сброс состояния хранилища (для тестов/очистки) */
    readonly reset: () => void;
}

export const useTelemetryStore = create<ITelemetryStoreState>((set, get) => ({
    isConnected: false,
    channels: {},
    devices: {},
    lastPollTimestamp: null,

    setConnectionStatus: (status: boolean) => {
        const prev = get().isConnected;
        if (prev !== status) {
            console.info(`[useTelemetryStore] Статус связи изменен: ${prev} -> ${status}`);
            set({ isConnected: Boolean(status) });
        }
    },

    updateTelemetry: (snapshot: ITelemetrySnapshot) => {
        // TODO: add zod/typebox validation
        set((state) => {
            const timestamp = snapshot.timestamp ?? state.lastPollTimestamp;
            let nextChannels: Record<string, IChannelTelemetry> = state.channels as Record<
                string,
                IChannelTelemetry
            >;
            let channelsChanged = false;

            let nextDevices: Record<string, IDeviceRuntimeInfo> = state.devices as Record<
                string,
                IDeviceRuntimeInfo
            >;
            let devicesChanged = false;

            let hasChanges = false;

            for (const [deviceId, dev] of Object.entries(snapshot.devices)) {
                const isOnline = Boolean(dev.is_online);
                const status =
                    (dev.status as DeviceConnectionStatus) || (isOnline ? 'ONLINE' : 'OFFLINE');
                const devTimestamp = dev.timestamp ?? timestamp;

                const prevDev = state.devices[deviceId];
                if (
                    !prevDev ||
                    prevDev.is_online !== isOnline ||
                    prevDev.status !== status ||
                    prevDev.last_poll_timestamp !== devTimestamp ||
                    prevDev.name !== dev.name ||
                    prevDev.endpoint !== dev.endpoint
                ) {
                    if (!devicesChanged) {
                        nextDevices = { ...state.devices };
                        devicesChanged = true;
                    }
                    nextDevices[deviceId] = {
                        device_id: deviceId,
                        name: dev.name,
                        status,
                        is_online: isOnline,
                        endpoint: dev.endpoint,
                        last_poll_timestamp: devTimestamp,
                    };
                    hasChanges = true;
                }

                if (dev.channels) {
                    for (const [chId, chData] of Object.entries(dev.channels)) {
                        const prevCh = state.channels[chId];
                        const chValue = chData.value ?? null;
                        const chQuality = chData.quality ?? 'GOOD';
                        const chTs = chData.timestamp ?? devTimestamp;

                        if (
                            !prevCh ||
                            prevCh.value !== chValue ||
                            prevCh.quality !== chQuality ||
                            prevCh.timestamp !== chTs ||
                            prevCh.raw_value !== chData.raw_value ||
                            prevCh.unit !== chData.unit
                        ) {
                            if (!channelsChanged) {
                                nextChannels = { ...state.channels };
                                channelsChanged = true;
                            }
                            nextChannels[chId] = {
                                ...chData,
                                value: chValue,
                            };
                            hasChanges = true;
                        }
                    }
                }
            }

            if (!hasChanges && timestamp === state.lastPollTimestamp) {
                return state;
            }

            return {
                channels: nextChannels,
                devices: nextDevices,
                lastPollTimestamp: timestamp,
            };
        });
    },

    reset: () => {
        set({
            isConnected: false,
            channels: {},
            devices: {},
            lastPollTimestamp: null,
        });
    },
}));

/**
 * Единое бизнес-правило: устройство считается онлайн только при активном соединении с сервером
 * и успешном опросе самого Modbus-устройства.
 */
export function isDeviceOnlineState(
    isConnected: boolean,
    deviceState?: { readonly is_online?: boolean } | null,
): boolean {
    return Boolean(isConnected && deviceState?.is_online);
}

/**
 * Селектор статуса подключения к SSE-серверу.
 */
export function useIsConnected(): boolean {
    return useTelemetryStore((state) => state.isConnected);
}

/**
 * Селектор для атомарной подписки на конкретный канал по ID.
 */
export function useChannelTelemetry(channelId?: string): IChannelTelemetry | undefined {
    return useTelemetryStore((state) => (channelId ? state.channels[channelId] : undefined));
}

/**
 * Селектор для атомарной подписки на статус устройства по ID.
 */
export function useDeviceState(deviceId?: string): IDeviceRuntimeInfo | undefined {
    return useTelemetryStore((state) => (deviceId ? state.devices[deviceId] : undefined));
}

/**
 * Селектор итогового онлайн-статуса конкретного устройства с учетом связи с бэкендом.
 */
export function useIsDeviceOnline(deviceId?: string): boolean {
    return useTelemetryStore((state) =>
        deviceId ? isDeviceOnlineState(state.isConnected, state.devices[deviceId]) : false,
    );
}
