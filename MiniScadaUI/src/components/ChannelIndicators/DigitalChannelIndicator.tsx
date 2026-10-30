import { memo } from 'react';
import { useDigitalChannelDisplayData } from '../../hooks/useChannelDisplayData';
import type { IChannel } from '../../types';
import { cn } from '../../utils/cn';
import styles from './ChannelIndicators.module.css';

export interface IDigitalChannelIndicatorProps {
    /** Статическая конфигурация канала */
    readonly channel?: IChannel;
    /** Явный идентификатор канала (если не передан объект channel) */
    readonly channelId?: string;
    /** Пользовательское отображаемое имя канала */
    readonly label?: string;
}

/**
 * Компактный компонент визуализации дискретного канала (DI / DO).
 */
function DigitalChannelIndicator({
    channel,
    channelId: explicitChannelId,
    label,
}: IDigitalChannelIndicatorProps) {
    const { displayLabel, isOn, isCommFailure, tooltip, ariaLabel } =
        useDigitalChannelDisplayData({
            channel,
            channelId: explicitChannelId,
            label,
        });

    const circleClass = isCommFailure
        ? styles.circleError
        : isOn
          ? styles.circleOn
          : styles.circleOff;

    return (
        <div
            className={styles.indicatorItem}
            title={tooltip}
        >
            <span
                className={cn(styles.circle, circleClass)}
                aria-label={ariaLabel}
            />
            <span className={styles.channelId}>{displayLabel}</span>
        </div>
    );
}

export default memo(DigitalChannelIndicator);
