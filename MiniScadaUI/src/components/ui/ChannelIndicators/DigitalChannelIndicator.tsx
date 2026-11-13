import { memo } from 'react';
import { useDigitalChannelDisplayData } from '../../../features/channels';
import type { IChannel } from '../../../types';
import { cn } from '../../../utils/cn';
import { StatusBadge } from '../StatusBadge/StatusBadge';
import styles from './ChannelIndicators.module.css';

export interface IDigitalChannelIndicatorProps {
    /** Статическая конфигурация канала */
    readonly channel?: IChannel;
    /** Явный идентификатор канала (если не передан объект channel) */
    readonly channelId?: string;
    /** Пользовательское отображаемое имя канала */
    readonly label?: string;
    /** Показывать ли подпись наименования канала (по умолчанию true) */
    readonly showLabel?: boolean;
    /** Показывать ли текстовый статус ON/OFF (по умолчанию false при наличии подписи) */
    readonly showStatusText?: boolean;
    /** Показывать ли бейдж OFFLINE при ошибке связи (COMM_FAILURE) */
    readonly showOfflineBadge?: boolean;
    readonly className?: string;
}

/**
 * Компактный компонент визуализации дискретного канала (DI / DO).
 */
export function DigitalChannelIndicator({
    channel,
    channelId: explicitChannelId,
    label,
    showLabel = true,
    showStatusText = false,
    showOfflineBadge = false,
    className,
}: IDigitalChannelIndicatorProps) {
    const { displayLabel, isOn, isCommFailure, statusLabel, tooltip, ariaLabel } =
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
        <span
            className={cn(styles.indicatorItem, className)}
            title={tooltip}
        >
            <span
                className={cn(styles.circle, circleClass)}
                aria-label={ariaLabel}
            />
            {showLabel && <span className={styles.channelId}>{displayLabel}</span>}
            {showStatusText && (
                <span className={cn(styles.channelId, isCommFailure && styles.muted)}>
                    {statusLabel}
                </span>
            )}
            {showOfflineBadge && isCommFailure && (
                <StatusBadge
                    variant="offline"
                    label="OFFLINE"
                    showDot={false}
                />
            )}
        </span>
    );
}

export default memo(DigitalChannelIndicator);
