import { memo } from 'react';
import type { IChannel } from '../../types';
import { AnalogChannelIndicator, DigitalChannelIndicator } from '../ChannelIndicators';
import { EmptyState } from '../ui';
import styles from './DeviceCard.module.css';

export interface IDeviceChannelsListProps {
    readonly channels: readonly IChannel[];
    readonly isOnline: boolean;
    readonly onOpenEditor: () => void;
}

/**
 * Секция отображения видимых каналов устройства (группы DI, DO, AI и счетчик скрытых каналов).
 */
function DeviceChannelsList({ channels, isOnline, onOpenEditor }: IDeviceChannelsListProps) {
    const visibleChannels = channels.filter((ch) => ch && !ch.hidden);
    const hiddenCount = channels.length - visibleChannels.length;

    const diChannels = visibleChannels.filter((ch) => ch.type === 'DI');
    const doChannels = visibleChannels.filter((ch) => ch.type === 'DO');
    const aiChannels = visibleChannels.filter((ch) => ch.type === 'AI');

    return (
        <div className={styles.channelsSection}>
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

            {doChannels.length > 0 && (
                <div className={styles.group}>
                    <span className={styles.groupTitle}>Дискретные выходы (DO)</span>
                    <div className={styles.indicatorsRow}>
                        {doChannels.map((channel) => (
                            <DigitalChannelIndicator
                                key={channel.channel_id}
                                channel={channel}
                                disabled={!isOnline}
                            />
                        ))}
                    </div>
                </div>
            )}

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
                    <button
                        type="button"
                        className={styles.inlineLinkBtn}
                        onClick={onOpenEditor}
                    >
                        Показать / настроить
                    </button>
                </div>
            )}
        </div>
    );
}

export default memo(DeviceChannelsList);
