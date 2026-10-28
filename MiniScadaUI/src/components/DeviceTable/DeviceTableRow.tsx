import { memo } from 'react';
import { useDeviceConfigStore } from '../../store/useDeviceConfigStore';
import { useIsConnected, useIsDeviceOnline } from '../../store/useTelemetryStore';
import { cn } from '../../utils/cn';
import {
    extractConnectionInfo,
    isDeviceConfigEnabled,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import { useDevicesView } from '../DeviceOverview/DevicesViewContext';
import DeviceStatusBadge from '../DeviceStatusBadge/DeviceStatusBadge';
import KebabMenu, { type IKebabMenuItem } from '../KebabMenu/KebabMenu';
import styles from './DeviceTable.module.css';

export interface IDeviceTableRowProps {
    readonly device: IDeviceConfigCompat;
}

/**
 * Строка таблицы устройства с атомарной подпиской на булев онлайн-статус.
 * Получает обработчики открытия модалки из `useDevicesView()` и переключения активности из `useDeviceConfigStore`.
 */
function DeviceTableRow({ device }: IDeviceTableRowProps) {
    const deviceId = device.device_id;
    const isConnected = useIsConnected();
    const isDeviceOnline = useIsDeviceOnline(deviceId);
    const { openDeviceDetails, openDeviceEdit } = useDevicesView();
    const toggleDeviceEnabled = useDeviceConfigStore((state) => state.toggleDeviceEnabled);

    const isConfigEnabled = isDeviceConfigEnabled(device);
    const isOnline = isConfigEnabled && isDeviceOnline;
    const connectionInfo = extractConnectionInfo(device);

    const channels = Array.isArray(device.channels) ? device.channels : [];
    const totalChannels = channels.length;
    const diCount = channels.filter((c) => c?.type === 'DI').length;
    const doCount = channels.filter((c) => c?.type === 'DO').length;
    const aiCount = channels.filter((c) => c?.type === 'AI').length;
    const hiddenCount = channels.filter((c) => c?.hidden).length;

    const menuItems: IKebabMenuItem[] = [
        { label: 'Подробнее', onClick: () => openDeviceDetails(deviceId) },
        { label: 'Редактировать', onClick: () => openDeviceEdit(deviceId) },
        {
            label: isConfigEnabled ? 'Выключить' : 'Включить',
            variant: isConfigEnabled ? 'danger' : 'success',
            onClick: () => void toggleDeviceEnabled(deviceId, !isConfigEnabled),
        },
    ];

    return (
        <tr className={cn(styles.row, !isConfigEnabled && styles.rowDisabled)}>
            <td className={styles.cellName}>
                <button
                    type="button"
                    className={styles.nameLinkBtn}
                    onClick={() => openDeviceDetails(deviceId)}
                    title="Открыть подробную карточку устройства"
                >
                    {device.name || 'Без названия'}
                </button>
                {device.description && (
                    <span className={styles.deviceDesc}>{device.description}</span>
                )}
            </td>

            <td className={styles.cellEndpoint}>
                <span className={styles.protocolTag}>{connectionInfo.protocol}</span>
                <span className={styles.endpointValue}>{connectionInfo.endpoint}</span>
                <span className={styles.slaveMeta}>Slave #{connectionInfo.slaveId}</span>
            </td>

            <td className={styles.cellId}>
                <code className={styles.idCode}>{deviceId}</code>
            </td>

            <td className={styles.cellChannels}>
                <span className={styles.channelTotal}>{totalChannels}</span>
                {totalChannels > 0 && (
                    <span className={styles.channelBreakdown}>
                        DI:{diCount} • DO:{doCount} • AI:{aiCount}
                        {hiddenCount > 0 ? ` (скр: ${hiddenCount})` : ''}
                    </span>
                )}
            </td>

            <td className={styles.cellStatus}>
                <DeviceStatusBadge
                    isConfigEnabled={isConfigEnabled}
                    isOnline={isOnline}
                    isConnected={isConnected}
                />
            </td>

            <td className={styles.cellActions}>
                <KebabMenu
                    ariaLabel={`Действия для устройства ${device.name || deviceId}`}
                    items={menuItems}
                />
            </td>
        </tr>
    );
}

export default memo(DeviceTableRow);
