import { memo } from 'react';
import { useTwinStatus, type ITwinTelemetrySummary } from '../hooks/useTwinStatus';
import type { IChannel, IDeviceConfig } from '../../../types';
import { TWIN_TYPE_LABELS, type IDigitalTwin } from '../../../types/digitalTwin';
import { pluralizeRu } from '../../../utils/pluralize';
import { isDeviceConfigEnabled } from '../../devices/utils/deviceAdapter';
import { getTwinStatusMeta } from '../../../utils/statusUtils';
import {
    ChannelIndicator,
    KebabMenu,
    StatusBadge,
    type IKebabMenuItem,
} from '../../../components/ui';
import styles from './TwinCard.module.css';

const PREVIEW_TELEMETRY_LIMIT = 3;

interface TwinChannelValueProps {
    readonly deviceConfig?: IDeviceConfig;
    readonly channelConfig?: IChannel;
    readonly label: string;
}

function TwinChannelValue({ deviceConfig, channelConfig, label }: TwinChannelValueProps) {
    const isConfigEnabled = Boolean(deviceConfig && isDeviceConfigEnabled(deviceConfig));

    return (
        <span className={styles.channelValue}>
            <ChannelIndicator
                channel={channelConfig}
                isConfigEnabled={isConfigEnabled}
                label={label}
                showLabel={false}
                showStatusText
                showOfflineBadge
            />
        </span>
    );
}

export interface TwinCardProps {
    readonly twin: IDigitalTwin;
    readonly devicesMap: ReadonlyMap<string, IDeviceConfig>;
    readonly onOpenEdit: (twin: IDigitalTwin) => void;
    readonly onExportTwin: (twin: IDigitalTwin) => void;
    readonly onDeleteTwin: (twin: IDigitalTwin) => void;
}

/**
 * Карточка цифрового двойника DTDL: заголовок, DTMI, живые значения телеметрии и статус.
 */
export function TwinCard({
    twin,
    devicesMap,
    onOpenEdit,
    onExportTwin,
    onDeleteTwin,
}: TwinCardProps) {
    const statusSummary = useTwinStatus(twin, devicesMap);
    const statusBadge = getTwinStatusMeta(statusSummary);

    const menuItems: IKebabMenuItem[] = [
        { label: 'Редактировать', onClick: () => onOpenEdit(twin) },
        { label: 'Экспорт JSON', onClick: () => onExportTwin(twin) },
        {
            label: 'Удалить',
            variant: 'danger',
            dividerBefore: true,
            onClick: () => onDeleteTwin(twin),
        },
    ];

    const telemetryItems = (twin.telemetry || []).map((t) => ({
        name: t.name,
        label: t.label || t.name,
        device_id: t.binding.device_id,
        channel_id: t.binding.channel_id,
        unit: t.unit,
    }));

    const preview = telemetryItems.slice(0, PREVIEW_TELEMETRY_LIMIT);
    const telemetryCount = telemetryItems.length;
    const relationsCount = twin.relationships?.length ?? 0;

    return (
        <article
            className={styles.card}
            onClick={() => onOpenEdit(twin)}
        >
            <header className={styles.header}>
                <h3 className={styles.title}>
                    <button
                        type="button"
                        className={styles.titleButton}
                        onClick={(e) => {
                            e.stopPropagation();
                            onOpenEdit(twin);
                        }}
                    >
                        {twin.name}
                    </button>
                </h3>
                <KebabMenu
                    ariaLabel={`Действия для двойника ${twin.name}`}
                    items={menuItems}
                />
            </header>

            <div className={styles.metaRow}>
                <span className={styles.meta}>
                    {twin.twin_id} · {TWIN_TYPE_LABELS[twin.type] || twin.type}
                </span>
                {twin.dtdl_model_id && (
                    <span className={styles.dtmiBadge} title={`DTMI: ${twin.dtdl_model_id}`}>
                        {twin.dtdl_model_id}
                    </span>
                )}
            </div>

            {twin.description && <p className={styles.description}>{twin.description}</p>}

            {preview.length > 0 && (
                <ul className={styles.values}>
                    {preview.map((item) => {
                        const deviceConfig = devicesMap.get(item.device_id);
                        const channelConfig = deviceConfig?.channels?.find(
                            (c) => c.channel_id === item.channel_id,
                        );
                        const itemKey = `${item.device_id}:${item.channel_id}:${item.name}`;

                        return (
                            <li
                                key={itemKey}
                                className={styles.value}
                            >
                                <span className={styles.valueLabel} title={item.label}>
                                    {item.label}
                                    {item.unit && <span className={styles.unit}>({item.unit})</span>}
                                </span>
                                <TwinChannelValue
                                    deviceConfig={deviceConfig}
                                    channelConfig={channelConfig}
                                    label={item.label}
                                />
                            </li>
                        );
                    })}
                </ul>
            )}

            <footer className={styles.footer}>
                <StatusBadge
                    variant={statusBadge.variant}
                    label={statusBadge.label}
                />

                <span className={styles.counts}>
                    {telemetryCount} {pluralizeRu(telemetryCount, 'канал', 'канала', 'каналов')}
                    {relationsCount > 0 && ` · ${relationsCount} связей`}
                </span>
            </footer>
        </article>
    );
}

export default memo(TwinCard);
