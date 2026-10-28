import { memo, useState } from 'react';
import { useDeviceConfigStore } from '../../store/useDeviceConfigStore';
import { useIsConnected, useIsDeviceOnline } from '../../store/useTelemetryStore';
import { cn } from '../../utils/cn';
import {
    extractConnectionInfo,
    isDeviceConfigEnabled,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import type { IChannel } from '../../types';
import { useOptionalDevicesView } from '../DeviceOverview/DevicesViewContext';
import DeviceStatusBadge from '../DeviceStatusBadge/DeviceStatusBadge';
import DeviceChannelEditor from './DeviceChannelEditor';
import DeviceChannelsList from './DeviceChannelsList';
import styles from './DeviceCard.module.css';

export interface IDeviceCardProps {
    /** Статическая конфигурация устройства */
    readonly device: IDeviceConfigCompat;
    /** Открыть карточку сразу в режиме редактирования (если рендерится вне DevicesViewProvider) */
    readonly initialEditing?: boolean;
}

/**
 * Карточка Modbus-устройства с выводом информации о подключении,
 * визуализацией каналов (DeviceChannelsList) и редактором (DeviceChannelEditor).
 * Использует `useDeviceConfigStore` для мутаций и `DevicesViewContext` для переключения режима просмотра/редактирования.
 */
function DeviceCard({ device, initialEditing = false }: IDeviceCardProps) {
    const viewCtx = useOptionalDevicesView();
    const [localEditing, setLocalEditing] = useState(initialEditing);

    const isEditing = viewCtx ? viewCtx.activeModal?.mode === 'edit' : localEditing;
    const setEditing = (next: boolean) => {
        if (viewCtx) {
            viewCtx.setModalMode(next ? 'edit' : 'details');
        } else {
            setLocalEditing(next);
        }
    };

    const deviceId = device?.device_id;
    const isConnected = useIsConnected();
    const isDeviceOnline = useIsDeviceOnline(deviceId);
    const toggleDeviceEnabled = useDeviceConfigStore((state) => state.toggleDeviceEnabled);
    const updateDeviceConfig = useDeviceConfigStore((state) => state.updateDeviceConfig);

    if (!device) {
        return null;
    }

    const isConfigEnabled = isDeviceConfigEnabled(device);
    const isOnline = isConfigEnabled && isDeviceOnline;
    const connectionInfo = extractConnectionInfo(device);
    const allChannels: readonly IChannel[] = Array.isArray(device.channels) ? device.channels : [];

    const handleSaveEdits = async (updatedDevice: IDeviceConfigCompat) => {
        await updateDeviceConfig(device.device_id, updatedDevice);
        setEditing(false);
    };

    return (
        <article className={cn(styles.card, !isConfigEnabled && styles.cardDisabled)}>
            <header className={styles.header}>
                <div className={styles.titleArea}>
                    <h3 className={styles.title}>{device.name || 'Без названия'}</h3>
                    <span className={styles.deviceId}>{device.device_id}</span>
                </div>

                <div className={styles.headerControls}>
                    <button
                        type="button"
                        className={cn(styles.editBtn, isEditing && styles.editBtnActive)}
                        onClick={() => setEditing(!isEditing)}
                        title="Переключить режим редактирования каналов"
                    >
                        {isEditing ? '← К просмотру' : 'Редактировать'}
                    </button>

                    <button
                        type="button"
                        className={styles.powerBtn}
                        onClick={() =>
                            void toggleDeviceEnabled(device.device_id, !isConfigEnabled)
                        }
                        title={
                            isConfigEnabled
                                ? 'Выключить опрос этого устройства'
                                : 'Включить опрос этого устройства'
                        }
                    >
                        {isConfigEnabled ? 'Выкл' : 'Вкл'}
                    </button>

                    <DeviceStatusBadge
                        isConfigEnabled={isConfigEnabled}
                        isOnline={isOnline}
                        isConnected={isConnected}
                    />
                </div>
            </header>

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

            {isEditing ? (
                <DeviceChannelEditor
                    device={device}
                    onSave={handleSaveEdits}
                    onCancel={() => setEditing(false)}
                />
            ) : (
                <DeviceChannelsList
                    channels={allChannels}
                    isOnline={isOnline}
                    onOpenEditor={() => setEditing(true)}
                />
            )}
        </article>
    );
}

export default memo(DeviceCard);
