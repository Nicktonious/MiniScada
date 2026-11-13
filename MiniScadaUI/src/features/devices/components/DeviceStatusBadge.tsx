import { memo } from 'react';
import { StatusBadge, type StatusBadgeVariant } from '../../../components/ui';

export interface IDeviceStatusBadgeProps {
    readonly isConfigEnabled: boolean;
    readonly isOnline: boolean;
    readonly isConnected: boolean;
}

/**
 * Чистый маппинг состояния устройства в вариант и лейбл бейджа.
 */
export function getDeviceStatusBadge(
    isConfigEnabled: boolean,
    isOnline: boolean,
): {
    readonly variant: StatusBadgeVariant;
    readonly label: string;
} {
    if (!isConfigEnabled) {
        return { variant: 'disabled', label: 'Отключен' };
    }
    if (isOnline) {
        return { variant: 'online', label: 'Online' };
    }
    return { variant: 'offline', label: 'Offline' };
}

/**
 * Статус-бейдж устройства (Online / Offline / Отключен), построенный поверх атомарного `StatusBadge`.
 */
export function DeviceStatusBadge({ isConfigEnabled, isOnline, isConnected }: IDeviceStatusBadgeProps) {
    const { variant, label: statusLabel } = getDeviceStatusBadge(isConfigEnabled, isOnline);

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
