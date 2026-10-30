import {
    useAnalogChannelDisplayData,
    useDigitalChannelDisplayData,
} from '../../hooks/useChannelDisplayData';
import type { IChannel } from '../../types';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../../utils/deviceAdapter';
import { StatusBadge } from '../ui';
import styles from './TwinChannelValue.module.css';

interface BindingValueProps {
    readonly channelConfig: IChannel;
    readonly label: string;
}

function AnalogValue({ channelConfig, label }: BindingValueProps) {
    const { valueText, isCommFailure, tooltip } = useAnalogChannelDisplayData({
        channel: channelConfig,
        label,
    });

    return (
        <span
            className={styles.value}
            title={tooltip}
        >
            <span className={isCommFailure ? styles.muted : undefined}>{valueText}</span>
            {isCommFailure && (
                <StatusBadge
                    variant="offline"
                    label="OFFLINE"
                    showDot={false}
                />
            )}
        </span>
    );
}

function DigitalValue({ channelConfig, label }: BindingValueProps) {
    const { isOn, isCommFailure, statusLabel, tooltip } = useDigitalChannelDisplayData({
        channel: channelConfig,
        label,
    });
    const dotClass = isCommFailure ? styles.dotError : isOn ? styles.dotOn : styles.dotOff;

    return (
        <span
            className={styles.value}
            title={tooltip}
        >
            <span className={`${styles.dot} ${dotClass}`} />
            <span className={isCommFailure ? styles.muted : undefined}>{statusLabel}</span>
            {isCommFailure && (
                <StatusBadge
                    variant="offline"
                    label="OFFLINE"
                    showDot={false}
                />
            )}
        </span>
    );
}

export interface TwinChannelValueProps {
    readonly deviceConfig?: IDeviceConfigCompat;
    readonly channelConfig?: IChannel;
    readonly label: string;
}

/**
 * Живое значение привязанного канала двойника. Бейдж показывается только при отклонении
 * от нормы: канал не найден, источник выключен или нет связи.
 */
export function TwinChannelValue({
    deviceConfig,
    channelConfig,
    label,
}: TwinChannelValueProps) {
    if (!channelConfig) {
        return (
            <StatusBadge
                variant="offline"
                label="НЕ НАЙДЕН"
                showDot={false}
            />
        );
    }

    if (!deviceConfig || !isDeviceConfigEnabled(deviceConfig)) {
        return (
            <span
                className={styles.value}
                title="Источник отключен"
            >
                <span className={styles.muted}>—</span>
                <StatusBadge
                    variant="disabled"
                    label="ВЫКЛ"
                    showDot={false}
                />
            </span>
        );
    }

    return channelConfig.type === 'AI' ? (
        <AnalogValue
            channelConfig={channelConfig}
            label={label}
        />
    ) : (
        <DigitalValue
            channelConfig={channelConfig}
            label={label}
        />
    );
}
