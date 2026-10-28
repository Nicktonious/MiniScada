import { isDeviceOnlineState, useIsConnected, useTelemetryStore } from '../store/useTelemetryStore';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../utils/deviceAdapter';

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
    devices: readonly IDeviceConfigCompat[],
    isConnected: boolean,
    devicesRuntime: Readonly<Record<string, { readonly is_online?: boolean } | undefined>>,
): IDevicesSummary {
    let enabledDevicesCount = 0;
    let onlineDevicesCount = 0;
    let totalChannels = 0;

    for (const dev of devices) {
        if (!dev) continue;
        const isEnabled = isDeviceConfigEnabled(dev);
        if (isEnabled) {
            enabledDevicesCount += 1;
        }

        const runtimeState = devicesRuntime[dev.device_id];
        if (
            isEnabled &&
            isDeviceOnlineState(
                isConnected,
                runtimeState
                    ? {
                          ...runtimeState,
                          device_id: dev.device_id,
                          status: 'connected',
                          is_online: Boolean(runtimeState.is_online),
                      }
                    : undefined,
            )
        ) {
            onlineDevicesCount += 1;
        }
        if (Array.isArray(dev.channels)) {
            totalChannels += dev.channels.length;
        }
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
export function useDevicesSummary(devices: readonly IDeviceConfigCompat[]): IDevicesSummary {
    const isConnected = useIsConnected();
    const devicesRuntime = useTelemetryStore((state) => state.devices);

    return calculateDevicesSummary(devices, isConnected, devicesRuntime);
}
