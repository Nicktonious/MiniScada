import { useTwinStatus, type ITwinTelemetrySummary } from '../hooks/useTwinStatus';
import type { IDeviceConfig } from '../../../types';
import { TWIN_TYPE_LABELS, type IDigitalTwin } from '../../../types/digitalTwin';
import { pluralizeRu } from '../../../utils/pluralize';
import { KebabMenu, StatusBadge, type IKebabMenuItem, type StatusBadgeVariant } from '../../../components/ui';
import { TwinChannelValue } from './TwinChannelValue';
import styles from './TwinCard.module.css';

const PREVIEW_TELEMETRY_LIMIT = 3;

function resolveTwinStatusBadge(summary: ITwinTelemetrySummary): {
    variant: StatusBadgeVariant;
    label: string;
} {
    if (summary.total === 0) {
        return { variant: 'disabled', label: 'Нет каналов' };
    }
    if (summary.onlineCount === summary.total) {
        return { variant: 'online', label: 'Online' };
    }
    if (summary.onlineCount > 0) {
        return { variant: 'warning', label: `Частично ${summary.onlineCount}/${summary.total}` };
    }
    return { variant: 'offline', label: 'Offline' };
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
    const statusBadge = resolveTwinStatusBadge(statusSummary);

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

    // Потоки DTDL телеметрии датчиков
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
                    tooltip={
                        statusSummary.unresolvedCount > 0
                            ? `Не найдено каналов: ${statusSummary.unresolvedCount}`
                            : undefined
                    }
                />
                <span className={styles.counts}>
                    {telemetryCount} {pluralizeRu(telemetryCount, ['поток', 'потока', 'потоков'])} телеметрии ·{' '}
                    {relationsCount} {pluralizeRu(relationsCount, ['связь', 'связи', 'связей'])}
                </span>
            </footer>
        </article>
    );
}

export default TwinCard;
