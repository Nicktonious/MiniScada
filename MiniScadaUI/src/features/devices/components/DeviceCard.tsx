import { memo } from 'react';
import { useDeviceConfigStore } from '../../../store/useDeviceConfigStore';
import { useIsConnected, useIsDeviceOnline } from '../../../store/useTelemetryStore';
import type { IChannel, IDeviceConfig } from '../../../types';
import { cn } from '../../../utils/cn';
import { extractConnectionInfo, isDeviceConfigEnabled } from '../utils/deviceAdapter';
import DeviceStatusBadge from './DeviceStatusBadge';
import { Button } from '../../../components/ui';
import DeviceChannelEditor from './DeviceChannelEditor';
import DeviceChannelsList from './DeviceChannelsList';
import styles from './DeviceCard.module.css';

export interface IDeviceCardProps {
    /** Статическая конфигурация устройства */
    readonly device: IDeviceConfig;
    /** Активен ли режим редактирования каналов */
    readonly isEditing?: boolean;
    /** Коллбек переключения режима редактирования */
    readonly onToggleEditing?: (isEditing: boolean) => void;
}

interface DeviceConnectionInfoProps {
    readonly connectionInfo: ReturnType<typeof extractConnectionInfo>;
    readonly isConfigEnabled: boolean;
}

function DeviceConnectionInfo({
    connectionInfo,
    isConfigEnabled,
}: DeviceConnectionInfoProps) {
    return (
        <div className={styles.connectionBox}>
            <div className={styles.connField}>
                <span className={styles.connLabel}>Протокол</span>
                <span className={styles.connValue}>{connectionInfo.protocol}</span>
            </div>
            <div className={styles.connField}>
                <span className={styles.connLabel}>Slave ID</span>
                <span className={styles.connValue}>#{connectionInfo.slaveId}</span>
            </div>
            <div className={styles.connField}>
                <span className={styles.connLabel}>Эндпоинт</span>
                <span
                    className={styles.connValue}
                    title={connectionInfo.endpoint}
                >
                    {connectionInfo.endpoint}
                </span>
            </div>
            <div className={styles.connField}>
                <span className={styles.connLabel}>Опрос</span>
                <span className={styles.connValue}>
                    {isConfigEnabled ? connectionInfo.polling : 'Отключен'}
                </span>
            </div>
        </div>
    );
}

/**
 * Карточка Modbus-устройства с выводом информации о подключении,
 * визуализацией каналов (DeviceChannelsList) и редактором (DeviceChannelEditor).
 */
export function DeviceCard({
    device,
    isEditing = false,
    onToggleEditing,
}: IDeviceCardProps) {
    const deviceId = device.device_id;
    const isConnected = useIsConnected();
    const isDeviceOnline = useIsDeviceOnline(deviceId);
    const toggleDeviceEnabled = useDeviceConfigStore((state) => state.toggleDeviceEnabled);
    const updateDeviceConfig = useDeviceConfigStore((state) => state.updateDeviceConfig);

    const isConfigEnabled = isDeviceConfigEnabled(device);
    const isOnline = isConfigEnabled && isDeviceOnline;
    const connectionInfo = extractConnectionInfo(device);
    const allChannels: readonly IChannel[] = device.channels || [];

    const handleSaveEdits = async (updatedDevice: IDeviceConfig) => {
        await updateDeviceConfig(device.device_id, updatedDevice);
        onToggleEditing?.(false);
    };

    return (
        <article className={cn(styles.card, !isConfigEnabled && styles.cardDisabled)}>
            <header className={styles.header}>
                <div className={styles.titleArea}>
                    <h3 className={styles.title}>{device.name || 'Без названия'}</h3>
                    <span className={styles.deviceId}>{device.device_id}</span>
                </div>

                <div className={styles.headerControls}>
                    <Button
                        type="button"
                        variant={isEditing ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() => onToggleEditing?.(!isEditing)}
                        title="Переключить режим редактирования каналов"
                    >
                        {isEditing ? '← К просмотру' : 'Редактировать'}
                    </Button>

                    <Button
                        type="button"
                        variant={isConfigEnabled ? 'danger' : 'secondary'}
                        size="sm"
                        onClick={() => void toggleDeviceEnabled(device.device_id, !isConfigEnabled)}
                        title={
                            isConfigEnabled
                                ? 'Выключить опрос этого устройства'
                                : 'Включить опрос этого устройства'
                        }
                    >
                        {isConfigEnabled ? 'Выкл' : 'Вкл'}
                    </Button>

                    <DeviceStatusBadge
                        isConfigEnabled={isConfigEnabled}
                        isOnline={isOnline}
                        isConnected={isConnected}
                    />
                </div>
            </header>

            <DeviceConnectionInfo
                connectionInfo={connectionInfo}
                isConfigEnabled={isConfigEnabled}
            />

            {isEditing ? (
                <DeviceChannelEditor
                    device={device}
                    onSave={handleSaveEdits}
                    onCancel={() => onToggleEditing?.(false)}
                />
            ) : (
                <DeviceChannelsList channels={allChannels} />
            )}
        </article>
    );
}

export default memo(DeviceCard);
