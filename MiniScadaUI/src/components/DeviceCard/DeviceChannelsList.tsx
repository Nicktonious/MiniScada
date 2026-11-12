import { memo } from 'react';
import { CHANNEL_TYPE_LABELS, type IChannel } from '../../types';
import { AnalogChannelIndicator, DigitalChannelIndicator } from '../ChannelIndicators';
import { EmptyState } from '../ui';
import styles from './DeviceCard.module.css';

export interface IDeviceChannelsListProps {
    readonly channels: readonly IChannel[];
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

/**
 * Секция отображения видимых каналов устройства (группы DI, DO, AI и счетчик скрытых каналов).
 */
export function DeviceChannelsList({ channels }: IDeviceChannelsListProps) {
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

export default memo(DeviceChannelsList);
