import { isDeviceOnlineState, useIsConnected, useTelemetryStore } from '../../../store/useTelemetryStore';
import type { IDeviceConfig } from '../../../types/config';
import { isDeviceConfigEnabled } from '../utils/deviceAdapter';

export interface IDevicesSummary {
    readonly totalDevices: number;
    readonly enabledDevicesCount: number;
    readonly onlineDevicesCount: number;
    readonly totalChannels: number;
}

/**
 * Вычисляет агрегированную статистику по списку устройств (чистая функция).
 */
export function calculateDevicesSummary(
    devices: readonly IDeviceConfig[],
    isConnected: boolean,
    devicesRuntime: Readonly<Record<string, { readonly is_online?: boolean } | undefined>>,
): IDevicesSummary {
    let enabledDevicesCount = 0;
    let onlineDevicesCount = 0;
    let totalChannels = 0;

    for (const dev of devices) {
        const isEnabled = isDeviceConfigEnabled(dev);
        if (isEnabled) {
            enabledDevicesCount += 1;
        }

        const runtimeState = devicesRuntime[dev.device_id];
        if (isEnabled && isDeviceOnlineState(isConnected, runtimeState)) {
            onlineDevicesCount += 1;
        }

        totalChannels += dev.channels.length;
    }

    return {
        totalDevices: devices.length,
        enabledDevicesCount,
        onlineDevicesCount,
        totalChannels,
    };
}

/**
 * Хук получения сводной статистики по сконфигурированным устройствам и их каналам.
 */
export function useDevicesSummary(devices: readonly IDeviceConfig[]): IDevicesSummary {
    const isConnected = useIsConnected();
    const devicesRuntime = useTelemetryStore((state) => state.devices);

    return calculateDevicesSummary(devices, isConnected, devicesRuntime);
}
