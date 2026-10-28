import { memo, useState } from 'react';
import { useDeviceState, useIsConnected, useIsDeviceOnline } from '../../store/useTelemetryStore';
import { cn } from '../../utils/cn';
import {
    extractConnectionInfo,
    isDeviceConfigEnabled,
    type IDeviceConfigCompat,
} from '../../utils/deviceAdapter';
import type { IChannel } from '../../types';
import { AnalogChannelIndicator, DigitalChannelIndicator } from '../ChannelIndicators';
import DeviceChannelEditor from './DeviceChannelEditor';
import styles from './DeviceCard.module.css';

export interface IDeviceCardProps {
    /** Статическая конфигурация устройства */
    readonly device: IDeviceConfigCompat;
    /** Открыть карточку сразу в режиме редактирования каналов */
    readonly initialEditing?: boolean;
    /** Опциональный обработчик переключения дискретного выхода (DO) */
    readonly onChannelToggle?: (channelId: string, nextValue: boolean) => void;
    /** Опциональный обработчик включения/выключения конфигурации устройства */
    readonly onToggleDeviceEnabled?: (deviceId: string, enabled: boolean) => void;
    /** Обработчик сохранения отредактированной конфигурации устройства через REST API */
    readonly onSaveDeviceConfig?: (
        deviceId: string,
        updatedDevice: IDeviceConfigCompat,
    ) => Promise<void> | void;
}

/**
 * Карточка Modbus-устройства с выводом информации о подключении,
 * визуализацией дискретных (DI/DO) и аналоговых (AI) каналов
 * и встроенным режимом редактирования каналов (alias, адрес, единицы измерения, скрытие).
 */
function DeviceCard({
    device,
    initialEditing = false,
    onChannelToggle,
    onToggleDeviceEnabled,
    onSaveDeviceConfig,
}: IDeviceCardProps) {
    const [isEditing, setIsEditing] = useState(initialEditing);
    const deviceId = device?.device_id;

    const isConnected = useIsConnected();
    const isDeviceOnline = useIsDeviceOnline(deviceId);
    const deviceRuntime = useDeviceState(deviceId);

    if (!device) {
        return null;
    }

    const isConfigEnabled = isDeviceConfigEnabled(device);
    const isOnline = isConfigEnabled && isDeviceOnline;
    const connectionInfo = extractConnectionInfo(device, deviceRuntime?.endpoint);

    const allChannels: readonly IChannel[] = Array.isArray(device.channels) ? device.channels : [];
    const visibleChannels = allChannels.filter((ch) => ch && !ch.hidden);
    const hiddenCount = allChannels.length - visibleChannels.length;

    const diChannels = visibleChannels.filter((ch) => ch.type === 'DI');
    const doChannels = visibleChannels.filter((ch) => ch.type === 'DO');
    const aiChannels = visibleChannels.filter((ch) => ch.type === 'AI');

    const isDoInteractive = isConfigEnabled && typeof onChannelToggle === 'function';

    const statusBadgeClass = !isConfigEnabled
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

    const handleSaveEdits = async (updatedDevice: IDeviceConfigCompat) => {
        if (onSaveDeviceConfig) {
            await onSaveDeviceConfig(device.device_id, updatedDevice);
        }
        setIsEditing(false);
    };

    return (
        <article className={cn(styles.card, !isConfigEnabled && styles.cardDisabled)}>
            {/* Шапка карточки */}
            <header className={styles.header}>
                <div className={styles.titleArea}>
                    <h3 className={styles.title}>{device.name || 'Без названия'}</h3>
                    <span className={styles.deviceId}>{device.device_id}</span>
                </div>

                <div className={styles.headerControls}>
                    <button
                        type="button"
                        className={cn(styles.editBtn, isEditing && styles.editBtnActive)}
                        onClick={() => setIsEditing((prev) => !prev)}
                        title="Редактировать alias, адреса, единицы измерения и видимость каналов"
                    >
                        {isEditing ? 'Закрыть' : 'Редактировать'}
                    </button>

                    {typeof onToggleDeviceEnabled === 'function' && (
                        <button
                            type="button"
                            className={styles.powerBtn}
                            onClick={() =>
                                onToggleDeviceEnabled(device.device_id, !isConfigEnabled)
                            }
                            title={
                                isConfigEnabled
                                    ? 'Выключить опрос этого устройства'
                                    : 'Включить опрос этого устройства'
                            }
                        >
                            {isConfigEnabled ? 'Выкл' : 'Вкл'}
                        </button>
                    )}

                    <div
                        className={cn(styles.statusBadge, statusBadgeClass)}
                        title={statusTooltip}
                    >
                        <span
                            className={styles.statusDot}
                            aria-hidden="true"
                        />
                        <span>{statusLabel}</span>
                    </div>
                </div>
            </header>

            {/* Информация о подключении */}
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

            {/* Секция каналов ввода-вывода или форма редактирования */}
            {isEditing ? (
                <DeviceChannelEditor
                    device={device}
                    onSave={handleSaveEdits}
                    onCancel={() => setIsEditing(false)}
                />
            ) : (
                <div className={styles.channelsSection}>
                    {/* Горизонтальный ряд DI */}
                    {diChannels.length > 0 && (
                        <div className={styles.group}>
                            <span className={styles.groupTitle}>Дискретные входы (DI)</span>
                            <div className={styles.indicatorsRow}>
                                {diChannels.map((channel) => (
                                    <DigitalChannelIndicator
                                        key={channel.channel_id}
                                        channel={channel}
                                    />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Горизонтальный ряд DO */}
                    {doChannels.length > 0 && (
                        <div className={styles.group}>
                            <span className={styles.groupTitle}>Дискретные выходы (DO)</span>
                            <div className={styles.indicatorsRow}>
                                {doChannels.map((channel) => (
                                    <DigitalChannelIndicator
                                        key={channel.channel_id}
                                        channel={channel}
                                        interactive={isDoInteractive}
                                        disabled={!isOnline}
                                        onToggle={onChannelToggle}
                                    />
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Текстовый список AI */}
                    {aiChannels.length > 0 && (
                        <div className={styles.group}>
                            <span className={styles.groupTitle}>Аналоговые входы (AI)</span>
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

                    {visibleChannels.length === 0 && allChannels.length === 0 && (
                        <div className={styles.emptyHint}>Нет сконфигурированных каналов</div>
                    )}

                    {visibleChannels.length === 0 && allChannels.length > 0 && (
                        <div className={styles.emptyHint}>
                            Все каналы этого устройства скрыты ({hiddenCount} шт.)
                        </div>
                    )}

                    {hiddenCount > 0 && visibleChannels.length > 0 && (
                        <div className={styles.hiddenChannelsFooter}>
                            <span>Скрыто каналов: {hiddenCount}</span>
                            <button
                                type="button"
                                className={styles.inlineLinkBtn}
                                onClick={() => setIsEditing(true)}
                            >
                                Показать / настроить
                            </button>
                        </div>
                    )}
                </div>
            )}
        </article>
    );
}

export default memo(DeviceCard);
