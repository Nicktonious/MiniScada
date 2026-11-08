import { useMemo } from 'react';
import { isDeviceOnlineState, useIsConnected, useTelemetryStore } from '../store/useTelemetryStore';
import type { IDigitalTwin } from '../types/digitalTwin';
import type { IDeviceConfig } from '../types/config';
import type { IDeviceConfigCompat } from '../utils/deviceAdapter';

export interface ITwinTelemetrySummary {
    /** Общее количество привязанных каналов */
    readonly total: number;
    /** Количество каналов, чьи устройства находятся онлайн и включены */
    readonly onlineCount: number;
    /** Каналы, ссылающиеся на отсутствующие устройства или регистры */
    readonly unresolvedCount: number;
}

/**
 * Агрегированная статистика телеметрии цифрового двойника по всем его привязанным каналам.
 * Возвращает чистую доменную структуру без привязки к UI-компонентам.
 */
export function useTwinStatus(
    twin: IDigitalTwin,
    devicesMap: ReadonlyMap<string, IDeviceConfig | IDeviceConfigCompat>,
): ITwinTelemetrySummary {
    const isConnected = useIsConnected();
    const telemetryDevices = useTelemetryStore((state) => state.devices);

    return useMemo(() => {
        const total = twin.channels.length;
        let onlineCount = 0;
        let unresolvedCount = 0;

        for (const binding of twin.channels) {
            const deviceConfig = devicesMap.get(binding.device_id);
            const channelConfig = deviceConfig?.channels?.find(
                (c) => c.channel_id === binding.channel_id,
            );
            if (!deviceConfig || !channelConfig) {
                unresolvedCount += 1;
                continue;
            }
            const isEnabled = deviceConfig.enabled !== false;
            if (
                isEnabled &&
                isDeviceOnlineState(isConnected, telemetryDevices[binding.device_id])
            ) {
                onlineCount += 1;
            }
        }

        return {
            total,
            onlineCount,
            unresolvedCount,
        };
    }, [twin, devicesMap, isConnected, telemetryDevices]);
}
