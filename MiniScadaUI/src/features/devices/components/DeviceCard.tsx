import { memo } from 'react';
import { useDeviceConfigStore } from '../../../store/useDeviceConfigStore';
import { useIsConnected, useIsDeviceOnline } from '../../../store/useTelemetryStore';
import { CHANNEL_TYPE_LABELS, type IChannel, type IDeviceConfig } from '../../../types';
import { cn } from '../../../utils/cn';
import { extractConnectionInfo, isDeviceConfigEnabled } from '../utils/deviceAdapter';
import { getDeviceStatusMeta } from '../../../utils/statusUtils';
import {
    AnalogChannelIndicator,
    Button,
    DigitalChannelIndicator,
    EmptyState,
    StatusBadge,
} from '../../../components/ui';
import DeviceChannelEditor from './DeviceChannelEditor';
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
                <span className={styles.connValue}>{connectionInfo.polling}</span>
            </div>
            {!isConfigEnabled && (
                <div className={styles.connField}>
                    <span className={styles.connLabel}>Статус</span>
                    <span className={styles.disabledNote}>Опрос отключен</span>
                </div>
            )}
        </div>
    );
}

interface DigitalChannelGroupProps {
    readonly title: string;
    readonly channels: readonly IChannel[];
}

function DigitalChannelGroup({ title, channels }: DigitalChannelGroupProps) {
    if (channels.length === 0) return null;

    return (
        <div className={styles.group}>
            <span className={styles.groupTitle}>{title}</span>
            <div className={styles.indicatorsRow}>
                {channels.map((channel) => (
                    <DigitalChannelIndicator
                        key={channel.channel_id}
                        channel={channel}
                    />
                ))}
            </div>
        </div>
    );
}

function DeviceChannelsView({ channels }: { readonly channels: readonly IChannel[] }) {
    const visibleChannels = channels.filter((ch) => ch && !ch.hidden);
    const hiddenCount = channels.length - visibleChannels.length;

    const diChannels = visibleChannels.filter((ch) => ch.type === 'DI');
    const doChannels = visibleChannels.filter((ch) => ch.type === 'DO');
    const aiChannels = visibleChannels.filter((ch) => ch.type === 'AI');

    return (
        <div className={styles.channelsSection}>
            <DigitalChannelGroup
                title={CHANNEL_TYPE_LABELS.DI}
                channels={diChannels}
            />

            <DigitalChannelGroup
                title={CHANNEL_TYPE_LABELS.DO}
                channels={doChannels}
            />

            {aiChannels.length > 0 && (
                <div className={styles.group}>
                    <span className={styles.groupTitle}>{CHANNEL_TYPE_LABELS.AI}</span>
                    <div className={styles.aiList}>
                        {aiChannels.map((channel) => (
                            <AnalogChannelIndicator
                                key={channel.channel_id}
                                channel={channel}
                            />
                        ))}
                    </div>
                </div>
            )}

            {visibleChannels.length === 0 && channels.length === 0 && (
                <EmptyState
                    compact
                    title="Нет сконфигурированных каналов"
                />
            )}

            {visibleChannels.length === 0 && channels.length > 0 && (
                <EmptyState
                    compact
                    title={`Все каналы этого устройства скрыты (${hiddenCount} шт.)`}
                />
            )}

            {hiddenCount > 0 && visibleChannels.length > 0 && (
                <div className={styles.hiddenChannelsFooter}>
                    <span>Скрыто каналов: {hiddenCount}</span>
                </div>
            )}
        </div>
    );
}

/**
 * Карточка Modbus-устройства с выводом информации о подключении,
 * визуализацией каналов и переключением на редактор (DeviceChannelEditor).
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

                    <StatusBadge {...getDeviceStatusMeta(isConfigEnabled, isOnline, isConnected)} />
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
                <DeviceChannelsView channels={allChannels} />
            )}
        </article>
    );
}

export default memo(DeviceCard);
