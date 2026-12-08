import { memo } from 'react';
import {
    useAnalogChannelDisplayData,
    useDigitalChannelDisplayData,
} from '../../../hooks/useChannelTelemetryDisplay';
import type { IChannel } from '../../../types';
import { cn } from '../../../utils/cn';
import { StatusBadge } from '../StatusBadge/StatusBadge';
import styles from './ChannelIndicators.module.css';

export interface IAnalogChannelIndicatorProps {
    readonly channel?: IChannel;
    readonly channelId?: string;
    readonly label?: string;
    readonly unit?: string;
    readonly showLabel?: boolean;
    readonly showOfflineBadge?: boolean;
    readonly className?: string;
}

/**
 * Презентационный компонент визуализации аналогового сигнала (AI).
 */
export function AnalogChannelIndicator({
    channel,
    channelId,
    label,
    unit,
    showLabel = true,
    showOfflineBadge = false,
    className,
}: IAnalogChannelIndicatorProps) {
    const { displayLabel, valueText, isCommFailure, tooltip } = useAnalogChannelDisplayData({
        channel,
        channelId,
        label,
        unit,
    });

    return (
        <span
            className={cn(styles.aiItem, !showLabel && styles.valueOnly, className)}
            title={tooltip}
        >
            {showLabel && <span className={styles.aiId}>{displayLabel}:</span>}
            <span className={cn(styles.aiText, isCommFailure && styles.muted)}>{valueText}</span>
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

export const MemoizedAnalogChannelIndicator = memo(AnalogChannelIndicator);

export interface IDigitalChannelIndicatorProps {
    readonly channel?: IChannel;
    readonly channelId?: string;
    readonly label?: string;
    readonly showLabel?: boolean;
    readonly showStatusText?: boolean;
    readonly showOfflineBadge?: boolean;
    readonly className?: string;
}

/**
 * Презентационный компонент визуализации дискретного сигнала (DI / DO).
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

export const MemoizedDigitalChannelIndicator = memo(DigitalChannelIndicator);

export interface IChannelIndicatorProps {
    readonly channel?: IChannel | null;
    readonly isConfigEnabled?: boolean;
    readonly channelId?: string;
    readonly label?: string;
    readonly unit?: string;
    readonly showLabel?: boolean;
    readonly showStatusText?: boolean;
    readonly showOfflineBadge?: boolean;
    readonly className?: string;
}

/**
 * Унифицированный полиморфный индикатор сигнала (AI, DI, DO).
 * Автоматически определяет тип канала, отображает дискретный индикатор
 * или аналоговое значение, и учитывает статус активности источника.
 */
export function ChannelIndicator({
    channel,
    isConfigEnabled = true,
    channelId,
    label,
    unit,
    showLabel = true,
    showStatusText = false,
    showOfflineBadge = false,
    className,
}: IChannelIndicatorProps) {
    if (!channel && !channelId) {
        return (
            <StatusBadge
                variant="offline"
                label="НЕ НАЙДЕН"
                showDot={false}
            />
        );
    }

    if (!isConfigEnabled) {
        return (
            <span
                className={cn(styles.disabledChannel, className)}
                title="Источник отключен или канал скрыт"
            >
                <span className={styles.muted}>—</span>
            </span>
        );
    }

    if (channel?.type === 'AI') {
        return (
            <AnalogChannelIndicator
                channel={channel}
                channelId={channelId}
                label={label}
                unit={unit}
                showLabel={showLabel}
                showOfflineBadge={showOfflineBadge}
                className={className}
            />
        );
    }

    return (
        <DigitalChannelIndicator
            channel={channel ?? undefined}
            channelId={channelId}
            label={label}
            showLabel={showLabel}
            showStatusText={showStatusText}
            showOfflineBadge={showOfflineBadge}
            className={className}
        />
    );
}

export const MemoizedChannelIndicator = memo(ChannelIndicator);

export default {
    Indicator: MemoizedChannelIndicator,
    Analog: MemoizedAnalogChannelIndicator,
    Digital: MemoizedDigitalChannelIndicator,
};
