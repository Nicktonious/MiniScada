import { memo } from 'react';
import { cn } from '../../utils/cn';
import styles from './DeviceStatusBadge.module.css';

export interface IDeviceStatusBadgeProps {
    readonly isConfigEnabled: boolean;
    readonly isOnline: boolean;
    readonly isConnected: boolean;
}

/**
 * Единый бейдж статуса устройства (Online / Offline / Disabled) с подсказкой причины состояния.
 */
function DeviceStatusBadge({ isConfigEnabled, isOnline, isConnected }: IDeviceStatusBadgeProps) {
    const statusClass = !isConfigEnabled
        ? styles.statusDisabled
        : isOnline
          ? styles.statusOnline
          : styles.statusOffline;

    const statusLabel = !isConfigEnabled ? 'Disabled' : isOnline ? 'Online' : 'Offline';

    const statusTooltip = !isConfigEnabled
        ? 'Опрос устройства отключен в конфигурации'
        : !isConnected
          ? 'Связь с сервером SCADA потеряна'
          : isOnline
            ? 'Устройство отвечает на запросы'
            : 'Связь с устройством потеряна (таймаут Modbus)';

    return (
        <span
            className={cn(styles.statusBadge, statusClass)}
            title={statusTooltip}
        >
            <span
                className={styles.statusDot}
                aria-hidden="true"
            />
            <span>{statusLabel}</span>
        </span>
    );
}

export default memo(DeviceStatusBadge);
