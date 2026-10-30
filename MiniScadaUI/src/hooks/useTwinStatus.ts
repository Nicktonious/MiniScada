import {
    isDeviceOnlineState,
    useIsConnected,
    useTelemetryStore,
} from '../store/useTelemetryStore';
import type { IDigitalTwin } from '../types/digitalTwin';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../utils/deviceAdapter';
import type { StatusBadgeVariant } from '../components/ui';

export interface ITwinStatus {
    readonly variant: StatusBadgeVariant;
    readonly label: string;
    /** Каналы, ссылающиеся на отсутствующие устройства или регистры */
    readonly unresolvedCount: number;
}

/**
 * Агрегированный статус телеметрии цифрового двойника по всем его привязанным каналам.
 */
export function useTwinStatus(
    twin: IDigitalTwin,
    devicesMap: ReadonlyMap<string, IDeviceConfigCompat>,
): ITwinStatus {
    const isConnected = useIsConnected();
    const telemetryDevices = useTelemetryStore((state) => state.devices);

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
        if (
            isDeviceConfigEnabled(deviceConfig) &&
            isDeviceOnlineState(isConnected, telemetryDevices[binding.device_id])
        ) {
            onlineCount += 1;
        }
    }

    if (total === 0) {
        return { variant: 'disabled', label: 'Нет каналов', unresolvedCount };
    }
    if (onlineCount === total) {
        return { variant: 'online', label: 'Online', unresolvedCount };
    }
    if (onlineCount > 0) {
        return { variant: 'warning', label: `Частично ${onlineCount}/${total}`, unresolvedCount };
    }
    return { variant: 'offline', label: 'Offline', unresolvedCount };
}
