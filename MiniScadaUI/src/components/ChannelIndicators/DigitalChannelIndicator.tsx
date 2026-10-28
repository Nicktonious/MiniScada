import { memo } from 'react';
import { useDigitalChannelDisplayData } from '../../hooks/useChannelDisplayData';
import type { IChannel } from '../../types';
import { cn } from '../../utils/cn';
import styles from './ChannelIndicators.module.css';

export interface IDigitalChannelIndicatorProps {
    /** Статическая конфигурация канала (опциональна при использовании на дашборде по ID) */
    readonly channel?: IChannel;
    /** Явный идентификатор канала (если не передан объект channel) */
    readonly channelId?: string;
    /** Пользовательское отображаемое имя канала (например, alias в группе мониторинга) */
    readonly label?: string;
    /** Флаг интерактивного режима (для дискретных выходов DO) */
    readonly interactive?: boolean;
    /** Блокировка интерактивного переключения */
    readonly disabled?: boolean;
    /** Обработчик переключения состояния дискретного выхода (DO) */
    readonly onToggle?: (channelId: string, nextValue: boolean) => void;
}

/**
 * Независимый компонент визуализации дискретного канала (DI / DO).
 * Поддерживает как режим чтения (DI), так и интерактивный режим управления (DO).
 */
function DigitalChannelIndicator({
    channel,
    channelId: explicitChannelId,
    label,
    interactive = false,
    disabled = false,
    onToggle,
}: IDigitalChannelIndicatorProps) {
    const { channelId, displayLabel, isOn, isCommFailure, tooltip, ariaLabel } =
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

    const isInteractive = interactive && typeof onToggle === 'function';
    const isDisabled = disabled || isCommFailure || !channelId;

    const handleToggle = () => {
        if (!isInteractive || isDisabled) return;
        onToggle(channelId, !isOn);
    };

    if (isInteractive) {
        return (
            <button
                type="button"
                className={styles.indicatorButton}
                title={tooltip}
                aria-pressed={isOn}
                disabled={isDisabled}
                onClick={handleToggle}
            >
                <span
                    className={cn(styles.circle, circleClass)}
                    aria-label={ariaLabel}
                />
                <span className={styles.channelId}>{displayLabel}</span>
            </button>
        );
    }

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
