import { memo } from 'react';
import { StatusBadge, type StatusBadgeVariant } from '../ui';

export interface IDeviceStatusBadgeProps {
    readonly isConfigEnabled: boolean;
    readonly isOnline: boolean;
    readonly isConnected: boolean;
}

/**
 * Статус-бейдж устройства (Online / Offline / Disabled), построенный поверх атомарного `StatusBadge`.
 */
function DeviceStatusBadge({
    isConfigEnabled,
    isOnline,
    isConnected,
}: IDeviceStatusBadgeProps) {
    const variant: StatusBadgeVariant = !isConfigEnabled
        ? 'disabled'
        : isOnline
          ? 'online'
          : 'offline';

    const statusLabel = !isConfigEnabled ? 'Disabled' : isOnline ? 'Online' : 'Offline';

    const statusTooltip = !isConfigEnabled
        ? 'Конфигурация устройства отключена пользователем'
        : !isConnected
          ? 'Потеряна связь с сервером телеметрии'
          : isOnline
            ? 'Устройство на связи'
            : 'Ошибка опроса устройства (Offline)';

    return (
        <StatusBadge
            variant={variant}
            label={statusLabel}
            tooltip={statusTooltip}
        />
    );
}

export default memo(DeviceStatusBadge);
