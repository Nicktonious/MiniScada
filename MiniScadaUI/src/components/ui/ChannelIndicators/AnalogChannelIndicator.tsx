import { memo } from 'react';
import { useAnalogChannelDisplayData } from '../../../features/channels';
import type { IChannel } from '../../../types';
import { cn } from '../../../utils/cn';
import { StatusBadge } from '../StatusBadge/StatusBadge';
import styles from './ChannelIndicators.module.css';

export interface IAnalogChannelIndicatorProps {
    /** Статическая конфигурация канала (опциональна при использовании на дашборде по ID) */
    readonly channel?: IChannel;
    /** Явный идентификатор канала (если не передан объект channel) */
    readonly channelId?: string;
    /** Пользовательское отображаемое имя канала (например, alias в группе мониторинга) */
    readonly label?: string;
    /** Переопределенная единица измерения */
    readonly unit?: string;
    /** Показывать ли подпись наименования канала (по умолчанию true) */
    readonly showLabel?: boolean;
    /** Показывать ли бейдж OFFLINE при ошибке связи (COMM_FAILURE) */
    readonly showOfflineBadge?: boolean;
    readonly className?: string;
}

/**
 * Независимый компонент визуализации аналогового канала (AI).
 * Отображает масштабированное значение в формате: [Label/ID]: [Value] [Unit].
 * При showLabel=false выводит только значение [Value] [Unit].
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

export default memo(AnalogChannelIndicator);
