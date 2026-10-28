import { memo } from 'react';
import { useAnalogChannelDisplayData } from '../../hooks/useChannelDisplayData';
import type { IChannel } from '../../types';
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
}

/**
 * Независимый компонент визуализации аналогового канала (AI).
 * Отображает масштабированное значение в формате: [Label/ID]: [Value] [Unit].
 * Может использоваться как внутри карточки устройства, так и в группах мониторинга.
 */
function AnalogChannelIndicator({ channel, channelId, label, unit }: IAnalogChannelIndicatorProps) {
    const { displayLabel, valueText, tooltip } = useAnalogChannelDisplayData({
        channel,
        channelId,
        label,
        unit,
    });

    return (
        <div
            className={styles.aiItem}
            title={tooltip}
        >
            <span className={styles.aiId}>{displayLabel}:</span>
            <span className={styles.aiText}>{valueText}</span>
        </div>
    );
}

export default memo(AnalogChannelIndicator);
