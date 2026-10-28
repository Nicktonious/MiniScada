import {
    TWIN_RELATION_LABELS,
    TWIN_TYPE_LABELS,
    type IDigitalTwin,
    type ITwinChannelBinding,
} from '../../types/digitalTwin';
import { isDeviceConfigEnabled, type IDeviceConfigCompat } from '../../utils/deviceAdapter';
import type { IChannel } from '../../types';
import {
    useAnalogChannelDisplayData,
    useDigitalChannelDisplayData,
} from '../../hooks/useChannelDisplayData';
import styles from './TwinModal.module.css';

interface TwinLiveChannelRowProps {
    readonly binding: ITwinChannelBinding;
    readonly deviceConfig?: IDeviceConfigCompat;
    readonly channelConfig?: IChannel;
}

function TwinAnalogBindingValue({
    channelConfig,
    label,
    isConfigEnabled,
}: {
    readonly channelConfig: IChannel;
    readonly label?: string;
    readonly isConfigEnabled: boolean;
}) {
    const { valueText, isCommFailure, tooltip } = useAnalogChannelDisplayData({
        channel: channelConfig,
        label,
    });

    if (!isConfigEnabled) {
        return (
            <div
                className={styles.liveValueBox}
                title="Источник отключен"
            >
                <span className={styles.valueMuted}>—</span>
                <span className={`${styles.qualityPill} ${styles.qualityOffline}`}>ВЫКЛ</span>
            </div>
        );
    }

    return (
        <div
            className={styles.liveValueBox}
            title={tooltip}
        >
            <span className={`${styles.valueMono} ${isCommFailure ? styles.valueMuted : ''}`}>
                {valueText}
            </span>
            <span
                className={`${styles.qualityPill} ${
                    isCommFailure ? styles.qualityOffline : styles.qualityOk
                }`}
            >
                {isCommFailure ? 'OFFLINE' : 'ONLINE'}
            </span>
        </div>
    );
}

function TwinDigitalBindingValue({
    channelConfig,
    label,
    isConfigEnabled,
}: {
    readonly channelConfig: IChannel;
    readonly label?: string;
    readonly isConfigEnabled: boolean;
}) {
    const { isOn, isCommFailure, statusLabel, tooltip } = useDigitalChannelDisplayData({
        channel: channelConfig,
        label,
    });

    if (!isConfigEnabled) {
        return (
            <div
                className={styles.liveValueBox}
                title="Источник отключен"
            >
                <span className={styles.valueMuted}>—</span>
                <span className={`${styles.qualityPill} ${styles.qualityOffline}`}>ВЫКЛ</span>
            </div>
        );
    }

    return (
        <div
            className={styles.liveValueBox}
            title={tooltip}
        >
            <span
                className={`${styles.digitalDot} ${
                    isCommFailure ? styles.dotError : isOn ? styles.dotOn : styles.dotOff
                }`}
            />
            <span className={`${styles.valueMono} ${isCommFailure ? styles.valueMuted : ''}`}>
                {statusLabel}
            </span>
            <span
                className={`${styles.qualityPill} ${
                    isCommFailure ? styles.qualityOffline : styles.qualityOk
                }`}
            >
                {isCommFailure ? 'OFFLINE' : 'ONLINE'}
            </span>
        </div>
    );
}

function TwinLiveChannelRow({ binding, deviceConfig, channelConfig }: TwinLiveChannelRowProps) {
    const metaEntries = Object.entries(binding.meta || {});
    const isConfigEnabled = deviceConfig ? isDeviceConfigEnabled(deviceConfig) : false;

    const displayTitle =
        binding.label || channelConfig?.alias || channelConfig?.name || binding.role;

    return (
        <div className={styles.channelBindingCard}>
            <div className={styles.channelBindingInfo}>
                <div className={styles.channelBindingTitleRow}>
                    <code className={styles.roleBadge}>{binding.role}</code>
                    <span className={styles.channelBindingLabel}>{displayTitle}</span>
                    {channelConfig && (
                        <span
                            className={`${styles.channelTypeBadge} ${
                                channelConfig.type === 'AI'
                                    ? styles.typeAI
                                    : channelConfig.type === 'DI'
                                      ? styles.typeDI
                                      : styles.typeDO
                            }`}
                        >
                            {channelConfig.type}
                        </span>
                    )}
                </div>

                <div className={styles.channelSourceLine}>
                    <span>
                        Источник: <strong>{deviceConfig?.name || binding.device_id}</strong> (
                        <code>{binding.device_id}</code> &rarr; <code>{binding.channel_id}</code>)
                    </span>
                    {!channelConfig && (
                        <span className={styles.missingSourceAlert}>
                            Канал отсутствует в загруженных источниках
                        </span>
                    )}
                </div>

                {metaEntries.length > 0 && (
                    <div className={styles.channelMetaTags}>
                        {metaEntries.map(([k, v]) => (
                            <span
                                key={k}
                                className={styles.channelMetaTag}
                            >
                                <span className={styles.metaKey}>{k}:</span> {v}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            <div className={styles.channelBindingTelemetry}>
                {!channelConfig ? (
                    <span className={`${styles.qualityPill} ${styles.qualityOffline}`}>
                        НЕ НАЙДЕН
                    </span>
                ) : channelConfig.type === 'AI' ? (
                    <TwinAnalogBindingValue
                        channelConfig={channelConfig}
                        label={displayTitle}
                        isConfigEnabled={isConfigEnabled}
                    />
                ) : (
                    <TwinDigitalBindingValue
                        channelConfig={channelConfig}
                        label={displayTitle}
                        isConfigEnabled={isConfigEnabled}
                    />
                )}
            </div>
        </div>
    );
}

export interface TwinCardProps {
    readonly twin: IDigitalTwin;
    readonly devices: readonly IDeviceConfigCompat[];
    readonly onSwitchToEdit: () => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
}

export default function TwinCard({ twin, devices, onSwitchToEdit, onExportTwin }: TwinCardProps) {
    const devicesMap = new Map<string, IDeviceConfigCompat>(devices.map((d) => [d.device_id, d]));

    const propEntries = Object.entries(twin.properties || {});
    const relations = twin.relations || [];

    return (
        <div className={styles.cardBody}>
            <div className={styles.passportSection}>
                <div className={styles.passportHeader}>
                    <div>
                        <div className={styles.passportBadges}>
                            <span className={styles.typePill}>
                                {TWIN_TYPE_LABELS[twin.type] || twin.type}
                            </span>
                            <code className={styles.twinIdCode}>ID: {twin.twin_id}</code>
                        </div>
                        <h3 className={styles.twinTitle}>{twin.name}</h3>
                        {twin.description && (
                            <p className={styles.twinDescription}>{twin.description}</p>
                        )}
                    </div>

                    <div className={styles.cardToolbar}>
                        <button
                            type="button"
                            className={styles.btnOutline}
                            onClick={() => onExportTwin(twin)}
                        >
                            Экспорт JSON
                        </button>
                        <button
                            type="button"
                            className={styles.btnPrimary}
                            onClick={onSwitchToEdit}
                        >
                            Редактировать двойник
                        </button>
                    </div>
                </div>

                <div className={styles.metaGrid}>
                    <div className={styles.metaBox}>
                        <h4 className={styles.sectionSubTitle}>
                            Метаданные и свойства двойника ({propEntries.length})
                        </h4>
                        {propEntries.length === 0 ? (
                            <p className={styles.emptyHint}>Статические свойства не заданы</p>
                        ) : (
                            <dl className={styles.propsList}>
                                {propEntries.map(([key, val]) => (
                                    <div
                                        key={key}
                                        className={styles.propRow}
                                    >
                                        <dt>{key}</dt>
                                        <dd>{String(val)}</dd>
                                    </div>
                                ))}
                            </dl>
                        )}
                    </div>

                    <div className={styles.metaBox}>
                        <h4 className={styles.sectionSubTitle}>
                            Технологические связи ({relations.length})
                        </h4>
                        {relations.length === 0 ? (
                            <p className={styles.emptyHint}>
                                Связи с другими цифровыми двойниками не указаны
                            </p>
                        ) : (
                            <ul className={styles.relationsList}>
                                {relations.map((rel, idx) => (
                                    <li
                                        key={`${rel.relation_type}-${rel.target_twin_id}-${idx}`}
                                        className={styles.relationItem}
                                    >
                                        <span className={styles.relationType}>
                                            {TWIN_RELATION_LABELS[rel.relation_type] ||
                                                rel.relation_type}
                                        </span>
                                        <span className={styles.relationArrow}>&rarr;</span>
                                        <code className={styles.relationTarget}>
                                            {rel.target_twin_id}
                                        </code>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </div>

            <div className={styles.channelsSection}>
                <div className={styles.channelsSectionHeader}>
                    <h4 className={styles.sectionSubTitle}>
                        Сгруппированные каналы и живая телеметрия ({twin.channels.length})
                    </h4>
                </div>

                {twin.channels.length === 0 ? (
                    <div className={styles.emptyChannelsBox}>
                        К этому цифровому двойнику пока не привязано ни одного канала. Нажмите
                        «Редактировать двойник», чтобы добавить каналы.
                    </div>
                ) : (
                    <div className={styles.channelBindingsList}>
                        {twin.channels.map((binding, idx) => {
                            const devCfg = devicesMap.get(binding.device_id);
                            const chCfg = devCfg?.channels?.find(
                                (c) => c.channel_id === binding.channel_id,
                            );
                            return (
                                <TwinLiveChannelRow
                                    key={`${binding.role}-${binding.device_id}-${binding.channel_id}-${idx}`}
                                    binding={binding}
                                    deviceConfig={devCfg}
                                    channelConfig={chCfg}
                                />
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
