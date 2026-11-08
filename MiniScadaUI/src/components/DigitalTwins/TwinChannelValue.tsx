import type { IChannel, IDeviceConfig } from '../../types';
import { isDeviceConfigEnabled } from '../../utils/deviceAdapter';
import { AnalogChannelIndicator, DigitalChannelIndicator } from '../ChannelIndicators';
import { StatusBadge } from '../ui';
import styles from './TwinChannelValue.module.css';

export interface TwinChannelValueProps {
    readonly deviceConfig?: IDeviceConfig;
    readonly channelConfig?: IChannel;
    readonly label: string;
}

/**
 * Живое значение привязанного канала двойника. Бейдж показывается только при отклонении
 * от нормы: канал не найден, источник выключен или нет связи.
 */
export function TwinChannelValue({ deviceConfig, channelConfig, label }: TwinChannelValueProps) {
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

    return (
        <span className={styles.value}>
            {channelConfig.type === 'AI' ? (
                <AnalogChannelIndicator
                    channel={channelConfig}
                    label={label}
                    showLabel={false}
                    showOfflineBadge
                />
            ) : (
                <DigitalChannelIndicator
                    channel={channelConfig}
                    label={label}
                    showLabel={false}
                    showStatusText
                    showOfflineBadge
                />
            )}
        </span>
    );
}

export default TwinChannelValue;
